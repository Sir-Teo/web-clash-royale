import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { Replay } from "../../src/game/engine";

test.use({
  storageState: { cookies: [], origins: [] },
  serviceWorkers: "block",
});
const source = JSON.parse(
  readFileSync("tests/fixtures/combat-v4-replay.json", "utf8"),
).replay as Replay;
const sample = {
  ...source,
  version: 5,
  duration: 600,
  actions: source.actions.slice(0, 5),
};
const key = "browser-royale.profile.v1";
const state = (page: Page) =>
  page.evaluate(() => (window as any).__arena.state);
const saved = (page: Page) =>
  page.evaluate((key) => localStorage.getItem(key), key);

test("replay study stops exactly at 4×, follows perspective, and leaves recordings untouched", async ({
  page,
}, info) => {
  test.setTimeout(120000);
  if (info.project.name !== "desktop")
    await page.setViewportSize({ width: 320, height: 740 });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    ({ key, replay }) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          music: false,
          sound: false,
          history: [
            {
              id: 42,
              date: "2026-10-22T11:00:00Z",
              mode: replay.mode,
              opponent: "Visitor",
              opponentType: "friend",
              winner: "red",
              crowns: [0, 0],
              replay,
            },
          ],
        }),
      );
    },
    { key, replay: sample },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Battle log", exact: true }).click();
  const initial = await saved(page);
  const open = page.locator('[data-replay="0"]');
  await open.click();
  const play = page.locator("#replay-play");
  const study = page.getByRole("button", { name: "Replay study", exact: true });
  const timeline = page.locator("#replay-seek");
  const notice = page.locator("#study-notice");
  await play.click();
  await timeline.press("Home");
  await page.locator("#replay-speed").click();
  await page.locator("#replay-speed").click();
  expect((await state(page)).speed).toBe(4);
  await expect(study).toBeEnabled();
  expect((await study.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await study.click();
  await expect(page.locator('[data-study="off"]')).toBeFocused();
  await page.screenshot({
    path: info.outputPath("study-options.png"),
    animations: "disabled",
  });
  await page.locator('[data-study="both"]').click();
  await expect(study).toBeFocused();
  await expect(page.locator("#study-markers i")).toHaveCount(5);
  async function next(tick: number, label: string) {
    await play.click();
    await expect(notice).toHaveText(label, { timeout: 15000 });
    await expect(play).toHaveAccessibleName("Resume replay");
    const current = await state(page);
    expect(current.paused).toBe(true);
    expect(current.speed).toBe(4);
    expect(Math.round(current.time * 30)).toBe(tick);
    await page.waitForFunction(
      () => !(window as any).__arena.state.frameLoopRunning,
      null,
      { timeout: 15000 },
    );
    expect((await state(page)).time).toBe(current.time);
  }
  await next(1, "Viewed · Arrows");
  await next(130, "Opponent · Mini P.E.K.K.A");
  await page.screenshot({ path: info.outputPath("study-pause.png") });
  await study.click();
  await page.locator('[data-study="opponent"]').click();
  await expect(page.locator("#study-markers i")).toHaveCount(2);
  await page.locator("#replay-side").click();
  await expect(page.locator("#study-markers i")).toHaveCount(3);
  await next(261, "Opponent · Mini P.E.K.K.A");
  await timeline.press("Home");
  await expect(notice).toBeEmpty();
  await study.click();
  await page.locator('[data-study="viewed"]').click();
  await next(130, "Viewed · Mini P.E.K.K.A");
  await study.click();
  await page.locator('[data-study="off"]').click();
  await expect(page.locator("#study-markers i")).toHaveCount(0);
  await play.click();
  await expect(play).toHaveAccessibleName("Restart replay", { timeout: 20000 });
  await study.click();
  await page.locator('[data-study="both"]').click();
  await next(1, "Opponent · Arrows");
  await page.locator("#replay-exit").click();
  await page.getByRole("button", { name: "Battle log", exact: true }).click();
  await open.click();
  await expect(page.locator("#study-label")).toHaveText("Study");
  await expect(notice).toBeEmpty();
  expect(await saved(page)).toBe(initial);
  expect(errors).toEqual([]);
});
