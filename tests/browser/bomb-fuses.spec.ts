import { expect, test } from "@playwright/test";
import type { Replay } from "../../src/game/engine";

const replay: Replay = {
  rulesFamily: "origin",
  version: 138,
  seed: 2,
  mode: "seven",
  deck: [
    "bomb-tower",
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
    "bomb-tower",
    "knight",
    "bomber",
    "minions",
    "fireball",
    "mini-pekka",
    "arrows",
  ],
  actions: [
    { tick: 84, card: "bomb-tower", team: "blue", x: 7, y: 18 },
    { tick: 84, card: "bomb-tower", team: "red", x: 7, y: 14 },
  ],
  duration: 600,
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

test("Opposing bombs count down across replay seeks and side changes", async ({
  page,
}, info) => {
  await page.getByRole("button", { name: "Battle log", exact: true }).click();
  await page.locator("[data-replay]").click();
  await page.getByRole("button", { name: "Pause replay", exact: true }).click();
  const seek = async (percent: number) => {
    await page.locator("#replay-seek").fill(String(percent));
    await expect
      .poll(() => page.evaluate(() => (window as any).__arena.state.time))
      .toBeCloseTo(percent * 0.2, 4);
  };
  const markers = page.locator(".bomb-fuse");
  const blue = page.locator('.bomb-fuse[data-team="blue"]');
  const red = page.locator('.bomb-fuse[data-team="red"]');
  await seek(60);
  await expect(markers).toHaveCount(0);
  await seek(61);
  await expect(markers).toHaveCount(2);
  await expect(blue).toHaveAccessibleName(
    "Blue bomb, 222 damage in 2.9 s, 3 tile radius",
  );
  await expect(red).toHaveText("2.9");
  const before = await blue.boundingBox();
  expect(before!.width).toBeGreaterThan(50);
  expect(before!.width).toBeGreaterThan(before!.height);
  expect((await red.boundingBox())!.y).toBeLessThan(before!.y);
  await page.screenshot({ path: info.outputPath("bombs.png") });
  await seek(72);
  await expect(blue).toHaveClass(/urgent/);
  await expect(blue).toHaveText("0.7");
  await page.locator("#replay-side").click();
  await expect
    .poll(async () => (await blue.boundingBox())?.x ?? 0)
    .toBeGreaterThan(before!.x);
  await expect(red).toHaveText("0.7");
  const numbers = await markers
    .locator("span")
    .evaluateAll((nodes) => nodes.map((el) => el.getBoundingClientRect().top));
  expect(Math.abs(numbers[1] - numbers[0])).toBeGreaterThanOrEqual(16);
  await page.screenshot({ path: info.outputPath("urgent.png") });
  await seek(76);
  await expect(markers).toHaveCount(0);
  await seek(65);
  await expect(blue).toHaveText("2.1");
  await expect(blue).not.toHaveClass(/urgent/);
  await seek(30);
  await expect(markers).toHaveCount(0);
});

test("Impact stats and evolved barrel thresholds fit the card window", async ({
  page,
}, info) => {
  if (info.project.name === "mobile")
    await page.setViewportSize({ width: 320, height: 568 });
  await page.locator('[data-nav="cards"]').click();
  const stat = (name: string) => page.locator(`[data-card-stat="${name}"] b`);
  for (const [id, row, value] of [
    ["giant-skeleton", "Death bomb damage", "688"],
    ["phoenix", "Death damage", "163"],
    ["golem", "Golemite death damage", "99"],
    ["lumberjack", "Bottle Crown Tower damage", "46"],
    ["skeleton-barrel", "Damage per drop", "163"],
  ]) {
    await page.locator(`[data-collection="${id}"]`).click();
    await expect(stat(row)).toHaveText(value);
    await expect(page.locator(".ranked-stats")).toContainText(row);
    if (id === "skeleton-barrel") {
      await expect(stat("Drops")).toHaveText("1");
      await page.locator("#preview-evo").click();
      await expect(stat("First drop")).toHaveText("75% HP");
      await expect(stat("Hitpoints")).toHaveText("665");
      await expect(stat("Drops")).toHaveText("2");
      await stat("First drop").evaluate((el) =>
        el.scrollIntoView({ block: "center" }),
      );
      await page.screenshot({ path: info.outputPath("drops.png") });
    }
    expect(
      await page
        .locator(".modal")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await page.locator("#compare-levels").click();
    await page
      .getByRole("combobox", { name: "Compare with level" })
      .selectOption("11");
    const report = page.getByRole("table", { name: "Stat comparison" });
    await expect(
      report
        .getByRole("row", { name: new RegExp("^" + row + " ") })
        .locator("td")
        .nth(1),
    ).toHaveText(value);
    await page.locator("[data-dismiss-back]").click();
    await page.locator("#card-back").click();
  }
});
