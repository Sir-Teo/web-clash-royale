import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { Replay } from "../../src/game/engine";

test.use({
  storageState: { cookies: [], origins: [] },
  serviceWorkers: "block",
});
const key = "browser-royale.profile.v1";
const replay: Replay = JSON.parse(
  readFileSync("tests/fixtures/combat-v2-replay.json", "utf8"),
).replay;
const state = (page: Page) =>
  page.evaluate(() => (window as any).__arena.state);
const profile = (page: Page) =>
  page.evaluate((key) => localStorage.getItem(key), key);

test("a cold replay jump keeps the old position, accepts cancellation and publishes only the last destination", async ({
  page,
}, info) => {
  test.setTimeout(120000);
  if (info.project.name !== "desktop")
    await page.setViewportSize({ width: 320, height: 740 });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(
    ({ key, replay }) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          sound: false,
          music: false,
          history: [
            {
              id: 1,
              date: "2026-10-22T12:00:00Z",
              mode: replay.mode,
              winner: "red",
              crowns: [0, 3],
              replay,
            },
          ],
        }),
      );
    },
    { key, replay },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Battle log", exact: true }).click();
  const before = await profile(page);
  // Simulate a busy tab with no idle time to build checkpoints.
  await page.evaluate(() => {
    window.requestIdleCallback = () => 1;
  });
  await page.locator('[data-replay="0"]').click();
  await page.locator("#replay-play").click();
  const slider = page.locator("#replay-seek");
  await slider.fill("1");
  await page.waitForFunction(
    () => !(window as any).__arena.state.frameLoopRunning,
  );
  await page.locator("#replay-speed").click();
  const cancel = page.locator("#cancel-replay-seek");
  const original = await state(page);
  expect(original.time).toBeCloseTo(1.8, 9);
  // Hold only the initial task so the test can inspect a mid-jump screen
  // regardless of processor speed. Leave native scheduling in place afterward.
  async function hold() {
    await slider.evaluate((input: HTMLInputElement) => {
      const schedule = window.setTimeout;
      try {
        window.setTimeout = ((fn: () => void, delay: number) => {
          if (delay !== 0) return schedule(fn, delay);
          window.addEventListener("release-jump", () => schedule(fn, 0), {
            once: true,
          });
          return 0;
        }) as typeof window.setTimeout;
        input.value = "100";
        input.dispatchEvent(new Event("input", { bubbles: true }));
      } finally {
        window.setTimeout = schedule;
      }
    });
    await expect(slider).toHaveAttribute("aria-busy", "true");
    await expect(cancel).toBeVisible();
  }
  const release = () =>
    page.evaluate(() => window.dispatchEvent(new Event("release-jump")));
  await hold();
  await expect(cancel).toContainText("Seeking 3:00");
  await expect(page.locator("#replay-clock")).toHaveText("3:00 / 3:00");
  const loading = await state(page);
  expect(loading.time).toBe(original.time);
  expect(loading.units).toEqual(original.units);
  await page.screenshot({
    path: info.outputPath("jump-pending.png"),
    animations: "disabled",
  });
  await cancel.click();
  await expect(slider).not.toHaveAttribute("aria-busy", "true");
  await expect(slider).toHaveValue("1");
  await release();
  await page.waitForTimeout(100);
  expect((await state(page)).time).toBe(original.time);
  await hold();
  await page.locator("#replay-back").click();
  await expect(cancel).toContainText("Seeking 2:50");
  await slider.press("Escape");
  await expect(cancel).toBeHidden();
  await release();
  await page.waitForTimeout(100);
  expect((await state(page)).time).toBe(original.time);
  await hold();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await release();
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(cancel).toBeHidden();
  await expect(slider).toHaveValue("1");
  expect((await state(page)).time).toBe(original.time);
  await hold();
  await page.locator("#replay-side").click();
  await slider.fill("75");
  await slider.press("ArrowRight");
  await expect(cancel).toContainText("Seeking 2:15");
  await release();
  await expect(slider).not.toHaveAttribute("aria-busy", "true", {
    timeout: 15000,
  });
  const arrived = await state(page);
  expect(Math.round(arrived.time * 30)).toBe(4051);
  expect(arrived.paused).toBe(true);
  expect(arrived.speed).toBe(2);
  await expect(page.locator("#replay-side")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.waitForFunction(
    () => !(window as any).__arena.state.frameLoopRunning,
  );
  await page.screenshot({ path: info.outputPath("jump-complete.png") });
  // A prepared position is available immediately. A fresh jump can still
  // yield to a newer command, including a transition back to the lobby.
  const warm = await slider.evaluate((el: HTMLInputElement) => {
    el.value = "50";
    el.dispatchEvent(new Event("input", { bubbles: true }));
    return {
      time: (window as any).__arena.time,
      busy: el.hasAttribute("aria-busy"),
    };
  });
  expect(warm).toEqual({ time: 90, busy: false });
  await hold();
  await page.locator("#replay-exit").click();
  await release();
  await page.waitForTimeout(200);
  expect((await state(page)).screen).toBe("lobby");
  await expect(cancel).toBeHidden();
  expect(await profile(page)).toBe(before);
  expect(errors).toEqual([]);
});
