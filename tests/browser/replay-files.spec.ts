import { test, expect } from "@playwright/test";
import { readFile, readFileSync } from "node:fs";
import { promisify } from "node:util";
import sharp from "sharp";
const read = promisify(readFile);
const replay = JSON.parse(
  readFileSync("tests/fixtures/combat-v4-replay.json", "utf8"),
).replay;
const key = "browser-royale.profile.v1";
const envelope = (red = false) => ({
  format: "browser-royale-replay",
  version: 1,
  playerName: "Sender King",
  match: {
    date: "2026-10-24T12:00:00.000Z",
    mode: replay.mode,
    winner: red ? "blue" : "red",
    crowns: red ? [3, 0] : [0, 3],
    opponent: "Other King",
    opponentType: "friend",
    replay: {
      ...structuredClone(replay),
      version: 5,
      ...(red ? { perspective: "red" } : {}),
    },
  },
});
const file = (data: unknown) => ({
  name: "shared-replay.json",
  mimeType: "application/json",
  buffer: Buffer.from(JSON.stringify(data)),
});
const saved = (page: any) =>
  page.evaluate((key: string) => localStorage.getItem(key), key);
async function open(page: any) {
  await page.getByRole("button", { name: "Battle log", exact: true }).click();
  await expect(page.locator("#open-replay-file")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(
    ({ key, replay }) => {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          name: "Receiver King",
          gold: 777,
          trophies: 123,
          battles: 1,
          sound: false,
          seenTutorial: true,
          history: [
            {
              id: 42,
              date: "2026-10-24T12:00:00.000Z",
              mode: replay.mode,
              winner: "red",
              crowns: [0, 3],
              opponent: "Royal Trainer",
              matchId: "private-room-id",
              replay: { ...replay, version: 5 },
            },
          ],
        }),
      );
    },
    { key, replay },
  );
  await page.goto("/");
  await page.waitForFunction(() => !!(window as any).__arena);
});

test("exports one recording and watches its import without changing local progress", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);
  await page.locator("[data-match-details]").click();
  const downloading = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export replay", exact: true })
    .click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe(
    "browser-arena-replay-2026-10-24T12-00-00.000Z-vs-royal-trainer.json",
  );
  const text = await read((await download.path())!, "utf8"),
    data = JSON.parse(text);
  expect(data.playerName).toBe("Receiver King");
  expect(data.match.replay.version).toBe(5);
  expect(data).not.toHaveProperty("profile");
  expect(data.match).not.toHaveProperty("matchId");
  await page
    .getByRole("button", { name: "Back to battle log", exact: true })
    .click();
  const before = await saved(page);
  await page.locator("#replay-file").setInputFiles({
    name: "my-replay.json",
    mimeType: "application/json",
    buffer: Buffer.from(text),
  });
  await expect(
    page.getByRole("heading", { name: "Shared replay", exact: true }),
  ).toBeVisible();
  await expect(
    page.locator(".shared-replay .match-deck-grid .game-card"),
  ).toHaveCount(16);
  await page.locator("[data-shared-card]").first().click();
  await page
    .getByRole("button", { name: "Back to shared replay", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Shared replay", exact: true }),
  ).toBeVisible();
  expect(await saved(page)).toBe(before);
  await expect
    .poll(() =>
      page
        .locator(".modal-backdrop")
        .evaluate((e) => getComputedStyle(e).opacity),
    )
    .toBe("1");
  await page.evaluate(async () => {
    const files = new Set(
      [
        ...document.querySelectorAll<SVGImageElement>(".shared-replay image"),
      ].map((image) => image.href.baseVal),
    );
    await Promise.all(
      [...files].map((src) => {
        const image = new Image();
        image.src = src;
        return image.decode();
      }),
    );
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
  await page.screenshot({
    path: info.outputPath("shared-replay-preview.png"),
    fullPage: false,
    animations: "disabled",
  });
  await page
    .getByRole("button", { name: "Watch shared replay", exact: true })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: info.outputPath("shared-replay-footer.png"),
    fullPage: false,
    animations: "disabled",
  });
  await page
    .getByRole("button", { name: "Watch shared replay", exact: true })
    .click();
  await expect(page.locator(".match-bottom .player-name")).toHaveText(
    "Receiver King",
  );
  const seek = page.getByRole("slider", { name: "Replay timeline" });
  await seek.focus();
  await seek.press("End");
  await expect
    .poll(() => page.evaluate(() => (window as any).__arena.state.winner))
    .toBe("red");
  await page.locator("#replay-exit").click();
  expect(await saved(page)).toBe(before);
  expect(errors).toEqual([]);
});

test("keeps the shared red-side identity through ending, rewind and restart, then restores the local name", async ({
  page,
}) => {
  const before = await saved(page);
  await open(page);
  await page.locator("#replay-file").setInputFiles(file(envelope(true)));
  await expect(page.locator(".shared-replay-names")).toContainText(
    "Sender King",
  );
  const ids = await page
    .locator(".shared-replay .match-deck-panel")
    .first()
    .locator("[data-native-card]")
    .evaluateAll((els: any[]) => els.map((e) => e.dataset.nativeCard));
  expect(ids).toEqual(replay.enemyDeck);
  await page
    .getByRole("button", { name: "Watch shared replay", exact: true })
    .click();
  await expect(page.locator(".match-bottom .player-name")).toHaveText(
    "Sender King",
  );
  await expect(page.locator(".competitor.enemy b")).toHaveText("Other King");
  const seek = page.getByRole("slider", { name: "Replay timeline" });
  await seek.focus();
  await seek.press("End");
  await expect
    .poll(() => page.evaluate(() => (window as any).__arena.state.winner))
    .toBe("blue");
  await expect(
    page.getByRole("img", { name: /Match over\. Sender King:/ }),
  ).toBeVisible({ timeout: 30000 });
  await expect(
    page.getByRole("button", { name: "Restart replay", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Restart replay", exact: true })
    .click();
  await expect(page.locator(".match-bottom .player-name")).toHaveText(
    "Sender King",
  );
  await seek.focus();
  await seek.press("End");
  await seek.press("Home");
  await expect(page.locator(".match-bottom .player-name")).toHaveText(
    "Sender King",
  );
  await page.locator("#replay-exit").click();
  await expect(page.locator(".player-card .player-name")).toHaveText(
    "Receiver King",
  );
  expect(await saved(page)).toBe(before);
});

test("rejects invalid files in place, permits reselection, escapes names and contains keyboard focus on phones", async ({
  page,
}, info) => {
  const before = await saved(page);
  await open(page);
  const bad = envelope();
  bad.match.replay.deck[0] = "toString";
  await page.locator("#replay-file").setInputFiles(file(bad));
  await expect(page.getByRole("alert")).toContainText("invalid");
  expect(await saved(page)).toBe(before);
  const data = envelope();
  data.playerName = "<b>Sender</b>";
  data.match.opponent = '<img src=x onerror="bad()">';
  await page.locator("#replay-file").setInputFiles(file(data));
  await expect(
    page.getByRole("heading", { name: "Shared replay", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".shared-replay-names")).toContainText(
    "<b>Sender</b>",
  );
  await expect(page.locator(".shared-replay-names img")).toHaveCount(0);
  const close = page.getByRole("button", { name: "Close dialog", exact: true }),
    watch = page.getByRole("button", {
      name: "Watch shared replay",
      exact: true,
    });
  await close.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(watch).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  if (info.project.name !== "desktop")
    await page.setViewportSize({ width: 320, height: 740 });
  await watch.scrollIntoViewIfNeeded();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect((await watch.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  if (info.project.name !== "desktop") {
    await page.setViewportSize({ width: 844, height: 390 });
    await watch.scrollIntoViewIfNeeded();
    await page.evaluate(
      () =>
        new Promise<void>((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r())),
        ),
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      await watch.evaluate((e) => {
        const b = e.getBoundingClientRect(),
          d = e.closest(".modal")!.getBoundingClientRect();
        return Math.min(b.bottom, d.bottom) - Math.max(b.top, d.top);
      }),
    ).toBeGreaterThanOrEqual(44);
  }
  await page
    .getByRole("button", { name: "Back to battle log", exact: true })
    .click();
  expect(await saved(page)).toBe(before);
});

test("shared replay keeps long names, deck controls and keyboard focus usable after rotation", async ({
  page,
}, info) => {
  test.setTimeout(120000);
  const wide = { width: 844, height: 390 };
  const narrow = { width: 320, height: 568 };
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize(wide);
  const before = await saved(page);
  const data = envelope(true);
  data.playerName = "W".repeat(18);
  data.match.opponent = "W".repeat(64);
  await open(page);
  await page.locator("#replay-file").setInputFiles(file(data));
  const dialog = page.getByRole("dialog", { name: "Shared replay" });
  await expect(dialog.locator(".shared-replay-names strong").last()).toHaveText(
    data.match.opponent,
  );
  await expect(dialog.locator(".game-card.native-card-ready")).toHaveCount(16);
  await dialog.locator("#shared-deck-slot").selectOption("1");
  await dialog.locator("#practice-shared-side").selectOption("yours");
  const card = dialog
    .locator(".match-deck-panel")
    .last()
    .locator(".game-card")
    .last();
  const view = await dialog.elementHandle();
  await card.click();
  await page.setViewportSize(narrow);
  await page.locator("#card-back").click();
  await expect(card).toBeFocused();
  await expect(card).toBeInViewport({ ratio: 0.99 });
  expect(
    await dialog.evaluate((element, original) => element === original, view),
  ).toBe(true);
  await expect(dialog.locator("#shared-deck-slot")).toHaveValue("1");
  await expect(dialog.locator("#practice-shared-side")).toHaveValue("yours");
  const share = dialog.getByRole("button", {
    name: "Share opponent deck code",
    exact: true,
  });
  await share.click();
  await page.setViewportSize(wide);
  await page.locator("#battle-code-back").click();
  await expect(share).toBeFocused();
  await expect(share).toBeInViewport({ ratio: 0.99 });
  await page.mouse.move(0, 0);
  await share.press("Tab");
  await share.focus();
  await dialog.evaluate(() => document.fonts.ready.then(() => undefined));
  const capture = async (label: string) =>
    sharp(
      await dialog.screenshot({
        path: info.outputPath(`shared-replay-${label}.png`),
        animations: "disabled",
        // Composite the dialog separately in both captures. Chromium otherwise
        // rounds the translucent top border differently after a layer change.
        style: `
          .modal-backdrop { background: #0b1521 !important; backdrop-filter: none !important; }
          .modal { transform: translateZ(0); }
        `,
      }),
    )
      .ensureAlpha()
      .raw()
      .toBuffer();
  const scroll = await dialog.locator(".recording-scroll").evaluate((element) => element.scrollTop);
  const reference = await capture("before-code");
  await share.press("Enter");
  await page.locator("#battle-code-back").press("Enter");
  await expect(share).toBeFocused();
  expect(await dialog.locator(".recording-scroll").evaluate((element) => element.scrollTop)).toBe(scroll);
  const restored = await capture("after-code");
  expect(restored.length).toBe(reference.length);
  // Chromium rounds translucent edges by one level when rebuilding the layer.
  const maxDifference = restored.reduce(
    (max, value, i) => Math.max(max, Math.abs(value - reference[i])),
    0,
  );
  expect(maxDifference).toBeLessThanOrEqual(1);
  for (const viewport of [narrow, { width: 601, height: 320 }, wide]) {
    await page.setViewportSize(viewport);
    const names = dialog.locator(".shared-replay-names");
    await names.scrollIntoViewIfNeeded();
    await expect(names).toBeInViewport({ ratio: 0.99 });
    expect(
      await dialog.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBe(true);
    await names.screenshot({
      path: info.outputPath(`shared-replay-names-${viewport.width}.png`),
      animations: "disabled",
    });
    const practice = dialog.locator("#practice-shared-replay");
    await practice.scrollIntoViewIfNeeded();
    expect((await practice.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.screenshot({
      path: info.outputPath(`shared-replay-long-names-${viewport.width}.png`),
      animations: "disabled",
    });
  }
  await dialog.locator("#shared-replay-back").click();
  await expect(page.locator("#open-replay-file")).toBeFocused();
  expect(await saved(page)).toBe(before);
});

test("seeking before ending art loads preserves the score and upgrades it when ready", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/assets/ui/ending/ending.json", async (route) => {
    await gate;
    await route.continue();
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  const ending = page.getByRole("img", {
    name: /Match over\. Sender King: 3 crowns\. Other King: 0 crowns/,
  });
  try {
    await open(page);
    await page.locator("#replay-file").setInputFiles(file(envelope(true)));
    await page
      .getByRole("button", { name: "Watch shared replay", exact: true })
      .click();
    await page.getByRole("slider", { name: "Replay timeline" }).press("End");
    await expect
      .poll(() => page.evaluate(() => (window as any).__arena.state.winner))
      .toBe("blue");
    await expect(ending).toBeVisible();
    await expect(ending).toContainText("Sender King");
    await expect(ending.locator("svg")).toHaveCount(0);
  } finally {
    release();
  }
  await expect(ending.locator("svg")).toBeVisible({ timeout: 20000 });
  await page
    .getByRole("button", { name: "Restart replay", exact: true })
    .click();
  await expect(ending).toHaveCount(0);
});
