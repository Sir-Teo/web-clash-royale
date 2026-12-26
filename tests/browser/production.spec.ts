import { expect, test } from "@playwright/test";
import type { Replay } from "../../src/game/engine";

const replay: Replay = {
  rulesFamily: "origin",
  version: 137,
  seed: 2,
  mode: "seven",
  deck: [
    "goblin-hut",
    "goblins",
    "spear-goblins",
    "witch",
    "bats",
    "barbarian-hut",
    "elixir-collector",
    "bomber",
  ],
  enemyDeck: [
    "archers",
    "giant",
    "knight",
    "bomber",
    "minions",
    "fireball",
    "mini-pekka",
    "arrows",
  ],
  actions: [
    { tick: 60, card: "goblin-hut", team: "blue", x: 4, y: 20 },
    { tick: 122, card: "barbarian-hut", team: "blue", x: 13, y: 24 },
    { tick: 210, card: "elixir-collector", team: "blue", x: 9, y: 24 },
    { tick: 300, card: "giant", team: "red", x: 4, y: 13 },
  ],
  duration: 1200,
};
test.beforeEach(async ({ page }) => {
  await page.addInitScript((replay) => {
    localStorage.removeItem("browser-royale.artwork");
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        sound: false,
        music: false,
        useLevels: true,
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
    );
  }, replay);
  await page.goto("/");
});

test("Production updates across pauses, expiry and perspective changes", async ({
  page,
}, info) => {
  await page.getByRole("button", { name: "Battle log", exact: true }).click();
  await page.locator("[data-replay]").click();
  await page.getByRole("button", { name: "Pause replay", exact: true }).click();
  const seek = async (percent: number) => {
    await page.locator("#replay-seek").fill(String(percent));
    await expect
      .poll(() => page.evaluate(() => (window as any).__arena.state.time))
      .toBeCloseTo(percent * 0.4, 4);
  };
  const meters = page.locator(".production-meter");
  const hut = page.locator('.production-meter[aria-label*="Goblin Hut"]');
  const collector = page.locator('.production-meter[data-kind="elixir"]');
  await seek(22);
  await expect(meters).toHaveCount(3);
  await expect(hut).toHaveAttribute("data-phase", "idle");
  await expect(collector).toHaveAccessibleName(
    /Blue Elixir Collector, Next elixir in 14/,
  );
  const fill = () =>
    collector
      .locator("span")
      .evaluate((el) => (el as HTMLElement).style.getPropertyValue("--fill"));
  await seek(30);
  await expect(hut).toHaveAttribute("data-phase", "running");
  await expect.poll(fill).toBe("27%");
  await page.screenshot({ path: info.outputPath("field.png") });
  await page.locator("#replay-side").click();
  await expect(collector).toHaveAccessibleName(/Red Elixir Collector/);
  await seek(60);
  await expect(hut).toHaveCount(0);
  await expect(
    page.locator('.production-meter[data-phase="last"]'),
  ).toHaveAttribute("data-final", "+1");
  await expect.poll(fill).toBe("7%");
  await page.screenshot({ path: info.outputPath("reverse.png") });
  await seek(91);
  await expect(meters).toHaveCount(1);
  await seek(22);
  await expect(hut).toHaveAttribute("data-phase", "idle");
  await seek(1);
  await expect(meters).toHaveCount(0);
});

test("Preview compares production at different speeds and survival times", async ({
  page,
}, info) => {
  if (info.project.name === "mobile")
    await page.setViewportSize({ width: 320, height: 568 });
  await page.locator('[data-nav="cards"]').click();
  const preview = page.getByRole("region", { name: "Production preview" });
  const slider = preview.getByRole("slider");
  const speed = preview.getByRole("combobox");
  const amounts = preview.locator("dd");
  for (const [id, totals] of [
    ["barbarian-hut", ["6", "+1", "7"]],
    ["elixir-collector", ["7", "+1", "8"]],
    ["goblin-hut", ["14", "+1", "15"]],
    ["witch", ["20", "+0", "20"]],
    ["night-witch", ["12", "+1", "13"]],
    ["tombstone", ["16", "+4", "20"]],
    ["furnace", ["6", "+0", "6"]],
  ] as const) {
    await page.locator(`[data-collection="${id}"]`).click();
    await expect(amounts).toHaveText([...totals]);
    await expect
      .poll(() =>
        preview
          .locator("img")
          .evaluate((el) => (el as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
    if (id === "elixir-collector") {
      await slider.fill("14.9");
      await expect(amounts).toHaveText(["0", "+1", "1"]);
      await slider.press("ArrowRight");
      await expect(amounts).toHaveText(["1", "+1", "2"]);
      await speed.selectOption("slow");
      await expect(amounts).toHaveText(["0", "+1", "1"]);
      await slider.fill("110");
      await speed.selectOption("rage");
      await expect(amounts).toHaveText(["9", "+1", "10"]);
    } else {
      await expect(page.locator(".ranked-stats")).toContainText(
        "Spawn damage per hit",
      );
    }
    if (id === "furnace") {
      await page.locator("#preview-evo").click();
      await preview.getByRole("checkbox").check();
      await expect(amounts).toHaveText(["13", "+0", "13"]);
    }
    await preview.scrollIntoViewIfNeeded();
    expect(
      await page
        .locator(".modal")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    if (["furnace", "elixir-collector", "barbarian-hut"].includes(id))
      await page.screenshot({ path: info.outputPath(id + ".png") });
    await page.locator("#card-back").click();
  }
});
