import { test, expect, type Page } from "@playwright/test";
import { build } from "esbuild";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import type { Replay, Team } from "../../src/game/engine";
import { riverDuel } from "../fixtures/river-duel";
import { expectedCards } from "./native-assets";

test.use({ serviceWorkers: "block" });
const key = "browser-royale.profile.v1";
const source = JSON.parse(
  readFileSync("tests/fixtures/combat-v4-replay.json", "utf8"),
).replay;
const replay: Replay = {
  ...source,
  version: 5,
  duration: 600,
  actions: source.actions.slice(0, 3),
};
let rules: typeof import("../../src/game/engine");
const state = (page: Page) =>
  page.evaluate(() => (window as any).__arena.state);
test.beforeAll(async ({}, info) => {
  const file = info.outputPath("replay-frame-rules.mjs");
  await build({
    stdin: {
      contents: 'export { Battle } from "./src/game/engine.ts";',
      resolveDir: process.cwd(),
    },
    bundle: true,
    platform: "node",
    format: "esm",
    outfile: file,
  });
  rules = await import(pathToFileURL(file).href);
});
async function openReplay(page: Page, perspective: Team, recording = replay) {
  await page.addInitScript(
    ({ key, replay }) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          name: "Frame Student",
          sound: false,
          music: false,
          seenTutorial: true,
          history: [
            {
              id: 42,
              date: "2026-11-01T00:00:00Z",
              mode: replay.mode,
              winner: "red",
              crowns: [0, 0],
              opponent: "Other King",
              opponentType: "friend",
              replay,
            },
          ],
        }),
      ),
    { key, replay: { ...recording, perspective } },
  );
  await page.goto("/");
  await expect
    .poll(
      () => page.evaluate(() => (window as any).__arena?.state.loadedCards),
      { timeout: 60000 },
    )
    .toBe(expectedCards);
  const raw = await page.evaluate((key) => localStorage.getItem(key), key);
  await page.getByRole("button", { name: "Battle log", exact: true }).click();
  await page.locator("[data-replay]").click();
  if (!(await state(page)).paused) await page.locator("#replay-play").click();
  return raw;
}
for (const perspective of ["blue", "red"] as const) {
  test(`${perspective} replay steps exact frames through commands, keeps view and speed, and protects native controls`, async ({
    page,
  }, info) => {
    test.setTimeout(150000);
    if (info.project.name !== "desktop")
      await page.setViewportSize({ width: 320, height: 740 });
    const raw = await openReplay(page, perspective);
    const canvas = page.locator("#arena-canvas canvas");
    async function check(tick: number, viewed = perspective) {
      const expected = new rules.Battle({ replay });
      while (expected.tick < tick && !expected.winner) expected.step();
      const actual = await state(page);
      expect(actual.time).toBe(expected.time);
      expect(actual.hand).toEqual(expected.players[viewed].hand);
      expect(actual.elixir).toBeCloseTo(expected.players[viewed].elixir, 9);
      expect(actual.actions).toBe(expected.actions.length);
      expect(actual.paused).toBe(true);
      expect(actual.speed).toBe(2);
    }
    await canvas.focus();
    await page.keyboard.press("Home");
    await page.locator("#replay-speed").click();
    await canvas.focus();
    await page.keyboard.press(".");
    await check(1);
    const feedback = page.locator("#replay-frame-feedback");
    await expect(feedback).toHaveAttribute("role", "status");
    await expect(feedback).toHaveAttribute("aria-live", "polite");
    await expect(feedback).toHaveText("Paused at frame 1 of 600.");
    await page.keyboard.down("Period");
    await check(2);
    await page.keyboard.down("Period");
    await check(2);
    await page.keyboard.up("Period");
    await page.keyboard.press(",");
    await check(1);
    const queuedFrame = await page.evaluate(() => {
      const seek = document.querySelector<HTMLInputElement>("#replay-seek")!;
      seek.value = "33.42";
      seek.dispatchEvent(new Event("input", { bubbles: true }));
      document.querySelector<HTMLButtonElement>("#arena-settings")!.click();
      const note = document.querySelector("#replay-frame-note")!.textContent;
      document.querySelector<HTMLButtonElement>("#replay-frame-next")!.click();
      return note;
    });
    expect(queuedFrame).toContain("Frame 200 of 600");
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await check(201);
    await page.locator("#replay-seek").evaluate((input: HTMLInputElement) => {
      input.value = "21.5";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await check(129);
    await canvas.focus();
    await page.keyboard.press("Control+Period");
    await page.keyboard.press("Shift+Period");
    await check(129);
    await page.locator("#arena-settings").click();
    await page.locator("#player-name").fill("");
    await page.locator("#player-name").press(",");
    await page.locator("#player-name").press(".");
    await expect(page.locator("#player-name")).toHaveValue(",.");
    await check(129);
    await expect(page.locator("#replay-frame-note")).toContainText(
      "Frame 129 of 600",
    );
    await page.locator("#replay-frame-next").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(canvas).toBeFocused();
    await check(130);
    await page.locator("#replay-side").click();
    const other: Team = perspective === "blue" ? "red" : "blue";
    await canvas.focus();
    await page.keyboard.press(",");
    await check(129, other);
    await page.locator("#replay-play").click();
    await expect(feedback).toHaveText("");
    await canvas.focus();
    const beforeStep = await canvas.evaluate((canvas) => {
      const time = (window as any).__arena.state.time;
      canvas.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: ".",
          code: "Period",
          bubbles: true,
          cancelable: true,
        }),
      );
      return Math.round(time * 30);
    });
    await check(beforeStep + 1, other);
    await expect(feedback).toHaveText(
      `Paused at frame ${beforeStep + 1} of 600.`,
    );
    await page.keyboard.press("End");
    await expect(feedback).toHaveText("");
    await check(600, other);
    await page.keyboard.press(".");
    await check(600, other);
    await page.locator("#arena-settings").click();
    await expect(page.locator("#replay-frame-next")).toBeDisabled();
    await page.locator("#replay-frame-previous").click();
    await check(599, other);
    await page.keyboard.press("Home");
    await page.locator("#replay-seek").focus();
    await page.keyboard.press(".");
    await check(0, other);
    await page.locator("#arena-settings").click();
    await expect(page.locator("#replay-frame-previous")).toBeDisabled();
    await expect(page.locator("#replay-frame-next")).toBeEnabled();
    await page.locator("#replay-frame-next").scrollIntoViewIfNeeded();
    expect(
      (await page.locator("#replay-frame-next").boundingBox())!.height,
    ).toBeGreaterThanOrEqual(44);
    expect(
      await page
        .getByRole("dialog")
        .evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth + 1),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath("replay-frame-settings.png"),
      animations: "disabled",
    });
    expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
      raw,
    );
  });
}
test("river jumps survive a midair seek, perspective change and rewind", async ({ page }, info) => {
  const game = riverDuel(rules.Battle);
  while (game.tick < 138) game.step();
  const midair = game.entities.filter(e => e.jumpGoal).map(({ card, x, y }) => ({ card, x, y }));
  expect(midair).toHaveLength(2);
  while (game.tick < 240) game.step();
  await openReplay(page, "blue", game.exportReplay());
  const seek = page.locator("#replay-seek");
  const check = async (red: boolean) => {
    await expect.poll(async () => (await state(page)).time).toBe(4.6);
    const { units } = await state(page);
    for (const { card, x, y } of midair) {
      const rider = units.find((e: { card: string }) => e.card === card);
      expect(rider.x).toBeCloseTo(red ? 18 - x : x, 9);
      expect(rider.y).toBeCloseTo(red ? 32 - y : y, 9);
    }
  };
  await seek.fill("57.5");
  await check(false);
  await page.locator("#replay-side").click();
  await check(true);
  await page.screenshot({ path: info.outputPath("opposing-riders.png") });
  await seek.fill("90");
  await expect.poll(async () => (await state(page)).time).toBe(7.2);
  await seek.fill("57.5");
  await check(true);
});

test("Miner spends elixir once when the tunnel starts, including the red replay view", async ({ page }) => {
  const deck: Replay["deck"] = ["miner", "knight", "giant", "goblins", "fireball", "arrows", "archers", "bomber"];
  const makeGame = (seed: number) => new rules.Battle({ ai: false, seed, enemyDeck: deck });
  let game = makeGame(1);
  for (let seed = 2; seed < 100 && !game.players.red.hand.includes("miner"); seed++) game = makeGame(seed);
  while (game.tick < 60) game.step();
  expect(game.play("red", game.players.red.hand.indexOf("miner"), 4, 27).ok).toBe(true);
  while (game.tick < 210) game.step();
  await openReplay(page, "red", game.exportReplay());
  await page.locator("#replay-seek").fill("0");
  await page.locator("#replay-play").click();
  const costs = page.locator("#elixir-hud .elixir-floats text");
  await expect(costs).toHaveText("-3", { timeout: 10000 });
  await expect.poll(async () => (await state(page)).time).toBeGreaterThan(4.5);
  await expect(costs).toHaveCount(0, { timeout: 250 });
});

test("zero-duration replay frame controls retain its final-boundary command", async ({
  page,
}) => {
  const raw = await openReplay(page, "blue", {
    ...replay,
    duration: 0,
    actions: replay.actions.slice(0, 1),
  });
  await page.locator("#arena-settings").click();
  await expect(page.locator("#replay-frame-previous")).toBeDisabled();
  await expect(page.locator("#replay-frame-next")).toBeDisabled();
  await expect(page.locator("#replay-frame-note")).toContainText(
    "Frame 0 of 0",
  );
  await page.keyboard.press("Escape");
  await page.locator("#arena-canvas canvas").focus();
  await page.keyboard.press(".");
  await page.keyboard.press(",");
  expect((await state(page)).time).toBe(0);
  expect((await state(page)).actions).toBe(1);
  expect((await state(page)).paused).toBe(true);
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
    raw,
  );
});

test("the timeline arrow keys advance one tick when 1% is less than a tick", async ({
  page,
}) => {
  await openReplay(page, "blue", { ...replay, duration: 50, actions: [] });
  const slider = page.getByRole("slider", { name: "Replay timeline" });
  await slider.press("Home");
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue("2");
  expect((await state(page)).time).toBeCloseTo(1 / 30, 9);
  await expect(page.locator("#replay-frame-feedback")).toHaveText(
    "Paused at frame 1 of 50.",
  );
  await slider.press("ArrowDown");
  await expect(slider).toHaveValue("0");
  expect((await state(page)).time).toBe(0);
  await slider.press("End");
  await expect(slider).toHaveValue("100");
  await slider.press("ArrowLeft");
  await expect(slider).toHaveValue("98");
  expect((await state(page)).time).toBeCloseTo(49 / 30, 9);
  await expect(page.getByRole("button", { name: "Resume replay" })).toBeVisible();
});

test("Ramp Up keeps each draw's original sweep through seeks and a shared deadline", async ({
  page,
}, info) => {
  const deck = [
    "skeletons", "ice-spirit", "goblins", "spear-goblins",
    "zap", "ice-golem", "bats", "fire-spirits",
  ] as const;
  const match = new rules.Battle({
    seed: 42, mode: "ramp", ai: false, deck: [...deck], enemyDeck: [...deck],
  });
  while (match.tick < 2000) {
    if (match.tick === 1785) expect(match.play("blue", 0, 4, 22).ok).toBe(true);
    if (match.tick === 1800) expect(match.play("blue", 1, 14, 22).ok).toBe(true);
    match.step();
  }
  await openReplay(page, "blue", match.exportReplay());
  const seek = page.locator("#replay-seek");
  const hand = page.locator("#hand");
  const sweeps = () => hand.locator("[data-draw-seconds]").evaluateAll((cards) =>
    cards.map((el) => getComputedStyle(el).getPropertyValue("--draw-sweep").trim()),
  );
  await seek.fill("90.1"); // Tick 1802. Both cards have 13 ticks left.
  await expect.poll(sweeps).toEqual(["156deg", "312deg"]);
  await hand.screenshot({ path: info.outputPath("ramp-draw.png") });
  await seek.fill("90.75");
  await expect.poll(sweeps).toEqual([]);
  await seek.fill("89.5");
  await expect.poll(sweeps).toEqual(["300deg"]);
  await seek.fill("90.1");
  await expect.poll(sweeps).toEqual(["156deg", "312deg"]);
});

for (const [card, seed, tick, base, charged] of [
  ["inferno-tower", 1, 116, "inferno_beam", "inferno_beam_stage2"],
  ["inferno-dragon", 36, 144, "inferno_dragon_beam", "inferno_dragon_beam1"],
] as const) {
  for (const version of [94, 95] as const) {
    test(`${card} renders shield loss and the next pulse under rules ${version}`, async ({ page }, info) => {
      const deck: Replay["deck"] = [
        "inferno-tower", "inferno-dragon", "dark-prince", "golem", "fireball", "musketeer", "bats", "knight",
      ];
      const game = new rules.Battle({ ai: false, seed, deck, enemyDeck: deck });
      expect(game.play("blue", game.players.blue.hand.indexOf(card), 9, 19).ok).toBe(true);
      expect(game.play("red", game.players.red.hand.indexOf("dark-prince"), 9, 11).ok).toBe(true);
      const prince = game.entities.at(-1)!;
      while (game.tick < tick - 1) game.step();
      expect(prince.shield).toBeGreaterThan(0);
      game.step();
      expect(prince.shield).toBe(0);
      const hp = prince.hp;
      while (game.tick < 200) game.step();
      await openReplay(page, "blue", { ...game.exportReplay(), version });
      const check = async (time: number, health: number) => {
        await page.locator("#replay-seek").fill(String(time / 2));
        await expect.poll(async () => {
          const { units, infernoBeams, rulesVersion } = await state(page);
          return [rulesVersion, units.find((e: { card: string }) => e.card === "dark-prince")?.hp,
            infernoBeams[0]?.beam];
        }).toEqual([version, health, version === 94 ? charged : base]);
      };
      await check(tick, hp);
      const pulse = card === "inferno-tower" ? [158, 43] : [120, 35];
      await check(tick + 12, hp - pulse[version - 94]);
      await page.locator("#replay-side").click();
      await check(tick, hp);
      await page.screenshot({ path: info.outputPath(`${card}-shield-${version}.png`) });
    });
  }
}
