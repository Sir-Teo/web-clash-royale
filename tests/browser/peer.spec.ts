import { expectedCards, expectedAnimations, expectedBuildings, expectedEffects } from "./native-assets";
import {
  test,
  expect as baseExpect,
  webkit,
  chromium,
  devices,
  type Page,
} from "@playwright/test";
import { CARD_MAP, CARDS, STARTER_DECK } from "../../src/game/cards";
import { readFileSync } from "node:fs";
import { observeCombatAudio, playedCombatAudio } from "./audio-helpers";
const nativeAudio = JSON.parse(
  readFileSync("src/game/combat-audio-data.json", "utf8"),
);
const expect = baseExpect.configure({ timeout: 15000 });
test.use({ serviceWorkers: "block", actionTimeout: 20000 });
const state = (page: Page) =>
  page.evaluate(() => (window as any).__arena?.state ?? {});
async function init(page: Page, name: string, sound = false) {
  await page.addInitScript(
    ({ name, sound }) =>
      localStorage.setItem(
        "browser-royale.profile.v1",
        JSON.stringify({
          version: 1,
          name,
          sound,
          music: false,
          seenTutorial: true,
        }),
      ),
    { name, sound },
  );
  await page.goto("/");
  // The lobby markup arrives before asynchronous native asset construction.
  // Wait for that work before starting pointer actions on a busy software GPU.
  await expect
    .poll(
      async () => {
        const ready = await state(page);
        return [
          ready.loadedEffects,
          ready.loadedAnimations,
          ready.loadedBuildings,
          ready.loadedCards,
        ];
      },
      { timeout: 120000 },
    )
    .toEqual([expectedEffects, expectedAnimations, expectedBuildings, CARDS.length]);
  await expect(page.locator("#friend-button")).toBeVisible({ timeout: 120000 });
  await page.locator("#friend-button").click();
}
async function deploy(page: Page, x = 4, y = 22, keyboard = false) {
  await expect
    .poll(async () => (await state(page)).intro.blocking, { timeout: 60000 })
    .toBe(false);
  const before = await state(page);
  const slot = before.hand.findIndex(
    (id: keyof typeof CARD_MAP) =>
      CARD_MAP[id].cost <= before.elixir && CARD_MAP[id].kind === "troop",
  );
  expect(slot).toBeGreaterThanOrEqual(0);
  for (let attempt = 0; attempt < 2; attempt++) {
    await expect(page.locator("#connection-status")).toContainText("FRIENDLY", {
      timeout: 30000,
    });
    if (keyboard) {
      await page.keyboard.press(String(slot + 1));
      const point = (await state(page)).placement.point;
      for (const [delta, negative, positive] of [
        [x - point.x, "ArrowLeft", "ArrowRight"],
        [y - point.y, "ArrowUp", "ArrowDown"],
      ] as const) {
        const key = delta < 0 ? negative : positive;
        const coarse = Math.floor(Math.abs(delta) / 2);
        for (let i = 0; i < coarse; i++)
          await page.keyboard.press(`Shift+${key}`);
        for (let i = 0; i < (Math.abs(delta) - coarse * 2) * 2; i++)
          await page.keyboard.press(key);
      }
      await page.keyboard.press("Enter");
    } else {
      await page.locator(`[data-slot="${slot}"]`).click();
      const point = await page.evaluate(
        ({ x, y }) => (window as any).__arena.project(x, y),
        { x, y },
      );
      if (await page.evaluate(() => navigator.maxTouchPoints > 0))
        await page.touchscreen.tap(point.x, point.y);
      else await page.mouse.click(point.x, point.y);
    }
    try {
      await expect
        .poll(async () => (await state(page)).actions, { timeout: 10000 })
        .toBeGreaterThan(before.actions);
      return before.hand[slot];
    } catch (error) {
      // A transient WebRTC disconnect pauses the battle and drops that input.
      // Wait for the browser's own reconnect state, then try the same card once.
      if ((await state(page)).actions > before.actions)
        return before.hand[slot];
      if (attempt) throw error;
    }
  }
  return before.hand[slot];
}
test("static browsers exchange invites, fight, pause together and replay without a game server", async ({
  page,
  browser,
  browserName,
}, info) => {
  test.setTimeout(360000);
  const crossBrowser =
    process.env.ARENA_CROSS_BROWSER === "1"
      ? await (browserName === "webkit" ? chromium : webkit).launch({
          args:
            browserName === "webkit"
              ? [
                  "--enable-webgl",
                  "--use-gl=angle",
                  "--use-angle=swiftshader",
                  "--enable-unsafe-swiftshader",
                  // Container WebKit cannot resolve masked local ICE names.
                  "--disable-features=WebRtcHideLocalIpsWithMdns",
                ]
              : [],
        })
      : undefined;
  const context = await (crossBrowser ?? browser).newContext({
    ...info.project.use,
    ...(crossBrowser ? devices["iPhone 13"] : {}),
    baseURL: process.env.ARENA_LIVE_URL ?? "http://127.0.0.1:5188",
    serviceWorkers: "block",
  } as any);
  const friend = await context.newPage();
  context.setDefaultTimeout(20000);
  const errors: string[] = [];
  const backendRequests: string[] = [];
  for (const p of [page, friend]) {
    await observeCombatAudio(p);
    p.on("pageerror", (error) => errors.push(error.message));
    p.on("websocket", (socket) => {
      if (new URL(socket.url()).pathname === "/battle")
        backendRequests.push(socket.url());
    });
    p.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/"))
        backendRequests.push(request.url());
    });
  }
  try {
    await init(page, "Blue King", true);
    await init(friend, "Red King", true);
    await page
      .getByRole("button", { name: "Create an invite", exact: true })
      .click();
    await expect(page.locator("#peer-share")).toBeVisible({ timeout: 20000 });
    const invite = await page.locator("#peer-share").inputValue();
    expect(invite).toContain("CR1.");
    await friend.locator("#peer-invite").fill(invite);
    await friend
      .getByRole("button", { name: "Join friend", exact: true })
      .click();
    await expect(friend.locator("#peer-share")).toBeVisible({ timeout: 20000 });
    const reply = await friend.locator("#peer-share").inputValue();
    await page.locator("#peer-reply").fill(reply);
    await page
      .getByRole("button", { name: "Connect friend", exact: true })
      .click();
    for (const p of [page, friend]) {
      await expect(p.locator(".room-players")).toContainText("Red King", {
        timeout: 30000,
      });
      await expect(p.locator(".room-players")).toContainText("Blue King");
    }
    await page.screenshot({
      path: `docs/screenshots/${info.project.name}-peer-room.png`,
      animations: "disabled",
    });
    // Friends may press Ready at the same moment. Room status packets must
    // update the modal without replacing either button mid-click.
    await Promise.all([
      page.getByRole("button", { name: "Ready for battle", exact: true }).click(),
      friend.getByRole("button", { name: "Ready for battle", exact: true }).click(),
    ]);
    for (const p of [page, friend]) {
      await expect
        .poll(async () => (await state(p)).multiplayer?.phase)
        .toBe("playing");
      expect((await state(p)).multiplayer.transport).toBe("peer");
    }
    const deployed = await deploy(page, 4, 18);
    await deploy(friend, 4, 18, true);
    await expect.poll(async () => (await state(page)).actions).toBe(2);
    await expect.poll(async () => (await state(friend)).actions).toBe(2);
    const deploymentGroup =
      nativeAudio.profiles[deployed].spawn.components[0].sound;
    const deploymentFiles = nativeAudio.sounds[deploymentGroup]
      .filter((voice: any) => voice.file)
      .map((voice: any) => `/assets/audio/${voice.file}.ogg`);
    for (const p of [page, friend])
      await expect
        .poll(
          async () =>
            (await playedCombatAudio(p, deploymentFiles)).some(
              (entry: any) => entry.outcome === "playing",
            ),
          { timeout: 15000 },
        )
        .toBe(true);
    for (const p of [page, friend])
      await expect
        .poll(
          async () =>
            (
              await playedCombatAudio(p, [
                "/assets/audio/archer_tower_fire_05.ogg",
              ])
            ).some((entry: any) => entry.outcome === "playing"),
          { timeout: 30000 },
        )
        .toBe(true);
    await friend
      .getByRole("button", { name: "King emotes", exact: true })
      .click();
    await friend
      .getByRole("button", { name: "Send Good luck!", exact: true })
      .click();
    await expect
      .poll(async () => (await state(page)).emotes.red?.kind)
      .toBe("good-luck");
    await expect
      .poll(async () => (await state(friend)).emotes.blue?.kind)
      .toBe("good-luck");
    await page.screenshot({
      path: `docs/screenshots/${info.project.name}-peer-battle.png`,
    });
    // Visibility hooks exercise a real data-channel notification and host pause.
    await friend.evaluate(() => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(page.locator("#connection-status")).toContainText(
      "Battle paused",
    );
    const pausedTime = (await state(page)).time;
    await page.waitForTimeout(500);
    expect((await state(page)).time).toBe(pausedTime);
    await friend.evaluate(() => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value: false,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(page.locator("#connection-status")).toContainText("FRIENDLY");
    await expect
      .poll(async () => (await state(friend)).time)
      .toBeGreaterThan(pausedTime);
    await friend.getByRole("button", { name: "Battle options" }).click();
    await friend.locator("#online-surrender").click();
    await expect.poll(async () => (await state(page)).winner).toBe("blue");
    await expect.poll(async () => (await state(friend)).winner).toBe("red");
    await expect(
      friend.getByRole("button", { name: "Watch replay", exact: true }),
    ).toBeVisible({ timeout: 20000 });
    for (const p of [page, friend]) {
      await expect
        .poll(() =>
          p.evaluate(
            () =>
              JSON.parse(localStorage.getItem("browser-royale.profile.v1")!)
                .history[0]?.opponentType,
          ),
        )
        .toBe("friend");
      const record = await p.evaluate(
        () =>
          JSON.parse(localStorage.getItem("browser-royale.profile.v1")!)
            .history[0],
      );
      expect(record.replay.enemyDeck).toEqual(STARTER_DECK);
    }
    await friend
      .getByRole("button", { name: "Watch replay", exact: true })
      .click();
    await expect.poll(async () => (await state(friend)).screen).toBe("replay");
    await expect(friend.locator(".competitor.enemy div > span")).toHaveText(
      "Friendly battle replay",
    );
    expect(backendRequests).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
    await crossBrowser?.close();
  }
});

test("compact invite and reply errors stay beside the focused action", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 300 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await init(page, "King");
  const dialog = page.getByRole("dialog");
  for (const [fieldId, label] of [
    ["peer-invite", "Join friend"],
    ["peer-reply", "Connect friend"],
  ] as const) {
    const field = page.locator(`#${fieldId}`);
    const action = page.getByRole("button", { name: label, exact: true });
    await field.fill("CR1.not-a-valid-invite");
    const original = await field.elementHandle();
    await action.press("Enter");
    const feedback = dialog
      .getByRole("status")
      .filter({ hasText: "incomplete" });
    await expect(feedback).toBeInViewport({ ratio: 0.99 });
    await expect(action).toBeFocused();
    await expect(action).toBeInViewport({ ratio: 0.99 });
    await expect(field).toBeInViewport({ ratio: 0.99 });
    await expect(dialog.locator(`label[for="${fieldId}"]`)).toBeInViewport({
      ratio: 0.99,
    });
    expect(
      await field.evaluate((element, node) => element === node, original),
    ).toBe(true);
    await expect(field).toHaveValue("CR1.not-a-valid-invite");
    await expect(field).toHaveAccessibleDescription(/incomplete/);
    expect(
      await dialog.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath(`${fieldId}-error.png`),
      animations: "disabled",
    });
    await field.fill("CR1.corrected");
    await expect(feedback).toHaveCount(0);
    await expect(field).not.toHaveAccessibleDescription(/incomplete/);
    if (fieldId === "peer-invite") {
      await page.locator("#create-peer").click();
      await expect(page.locator("#peer-share")).toHaveValue(/^CR1\./, {
        timeout: 20000,
      });
    }
  }
});
