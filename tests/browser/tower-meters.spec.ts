import { expect, test } from "@playwright/test";
import type { Replay } from "../../src/game/engine";

// A legal Giant deployment after the first pancake is ready. The left
// Duchess empties her stock while the other lane remains untouched.
const replay: Replay = {
  rulesFamily: "origin",
  version: 136,
  mode: "classic",
  seed: 2,
  towerTroop: "chef",
  opponentTower: "duchess",
  deck: [
    "knight",
    "archers",
    "giant",
    "musketeer",
    "mini-pekka",
    "fireball",
    "arrows",
    "goblins",
  ],
  enemyDeck: [
    "giant",
    "archers",
    "knight",
    "bomber",
    "minions",
    "fireball",
    "mini-pekka",
    "arrows",
  ],
  actions: [{ tick: 930, team: "blue", card: "giant", x: 4, y: 22 }],
  duration: 1800,
};

test("Chef delivery and independent dagger stocks follow paused replay seeks and side switches", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    (replay) =>
      localStorage.setItem(
        "browser-royale.profile.v1",
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          sound: false,
          music: false,
          history: [
            {
              id: 123,
              date: "2026-10-31T12:00:00.000Z",
              opponent: "Test",
              opponentType: "ai",
              winner: "blue",
              crowns: [0, 0],
              mode: replay.mode,
              replay,
            },
          ],
        }),
      ),
    replay,
  );
  // Hold the health library until all the other models are ready. With no
  // troops in play, its arrival must repaint the existing six tower labels.
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/assets/ui/health/health.json", async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Battle log", exact: true }).click();
  await page.locator("[data-replay]").click();
  await page.getByRole("button", { name: "Pause replay", exact: true }).click();
  const seek = async (percent: number) => {
    await page.locator("#replay-seek").fill(String(percent));
    await expect
      .poll(() => page.evaluate(() => (window as any).__arena.state.time))
      .toBeCloseTo(percent * 0.6, 4);
  };
  const chef = page.locator(".chef-meter");
  const stock = page.locator(".dagger-meter");
  const shot = page.locator(".pancake-throw");
  await seek(5);
  const state = () =>
    page.evaluate(() => {
      const s = (window as any).__arena.state;
      return {
        time: s.time,
        asleep: !s.frameLoopRunning,
        loaded: s.loadedHealth,
        waiting:
          s.matchArt.missingAnimations.length +
          s.matchArt.missingBuildings.length,
        effects: s.loadedEffects > 0,
      };
    });
  try {
    await expect
      .poll(state, { timeout: 30000 })
      .toMatchObject({ asleep: true, waiting: 0, effects: true, loaded: 0 });
    await expect(stock).toHaveCount(2);
    await expect(chef).toHaveText("27s");
  } finally {
    release();
  }
  await expect
    .poll(async () => (await state()).loaded, { timeout: 30000 })
    .toBeGreaterThan(0);
  await expect(page.locator(".native-health-ready")).toHaveCount(6);
  await expect.poll(state).toMatchObject({ time: 3, asleep: true });
  await expect(chef).toHaveAttribute("data-phase", "waiting");
  await expect(chef).toHaveText("27s");
  await expect(
    page.locator(".tower-health.red .dagger-meter[data-count='8']"),
  ).toHaveCount(2);
  await seek(51);
  await expect(chef).toHaveText("Ready");
  await expect(shot).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("ready.png") });
  await seek(54);
  await expect(chef).toHaveAttribute("data-phase", "serving");
  await expect(shot).toBeInViewport();
  await seek(55);
  await expect(shot).toBeInViewport();
  await page.screenshot({ path: info.outputPath("flight.png") });
  await seek(60);
  await expect(chef).toHaveAttribute("data-phase", "cooking");
  await expect(shot).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as any).__arena.state.health.some(
          (h: { name: string }) => h.name === "hp_player_number",
        ),
      ),
    )
    .toBe(true);
  await seek(80);
  await expect(stock).toHaveCount(2);
  await expect(
    page.locator('.tower-health.red[aria-description="0 of 8 daggers"]'),
  ).toHaveCount(1);
  await expect(
    page.locator('.tower-health.red[aria-description="8 of 8 daggers"]'),
  ).toHaveCount(1);
  await page.screenshot({ path: info.outputPath("reload.png") });
  await page.locator("#replay-side").click();
  await expect(
    page.locator(".tower-health.blue .dagger-meter[data-count='0']"),
  ).toHaveCount(1);
  await expect(page.locator(".tower-health.red .chef-meter")).toHaveCount(1);
  await seek(55);
  await expect(
    page.locator(".tower-health.red .pancake-throw"),
  ).toBeInViewport();
  await expect(page.locator(".dagger-meter[data-count='8']")).toHaveCount(2);
  await page.screenshot({ path: info.outputPath("reversed.png") });
  const clearControls = () =>
    expect
      .poll(() =>
        page.evaluate(() => {
          const boxes = (selector: string) =>
            Array.from(document.querySelectorAll(selector), (el) =>
              el.getBoundingClientRect(),
            );
          const controls = boxes(
            ".battle-tools, #opponent-elixir, .match-timer",
          );
          return boxes(".tower-meter").every((b) =>
            controls.every(
              (c) =>
                b.right <= c.left ||
                b.left >= c.right ||
                b.bottom <= c.top ||
                b.top >= c.bottom,
            ),
          );
        }),
      )
      .toBe(true);
  await clearControls();
  if (info.project.name === "mobile") {
    await seek(51);
    for (const [width, height] of [
      [320, 568],
      [568, 320],
      [667, 375],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await expect(chef).toBeInViewport({ ratio: 1 });
      await clearControls();
      await page.screenshot({ path: info.outputPath(`phone-${width}.png`) });
      await page.locator("#replay-side").click();
      await expect(
        page.locator(".tower-health.blue .chef-meter"),
      ).toBeInViewport({ ratio: 1 });
      await clearControls();
      await page.screenshot({ path: info.outputPath(`local-${width}.png`) });
      await page.locator("#replay-side").click();
      await expect(page.locator(".tower-health.red .chef-meter")).toHaveCount(
        1,
      );
    }
  }
  await seek(25);
  await expect(chef).toHaveText("15s");
  await expect(shot).toHaveCount(0);
  await expect(chef).toHaveCount(1);
  expect(errors).toEqual([]);
});
