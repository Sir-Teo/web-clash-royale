import { test, expect } from "@playwright/test";
import bottle from "../../src/game/apk-rage-settings.json" with { type: "json" };
import { expectedEffects } from "./native-assets";
import { waitForCombatScene } from "./combat-ready";

test("Lumberjack drops the native bottle and leaves a friendly Rage area", async ({ page }, info) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/tests/fixtures/combat.html");
  await waitForCombatScene(page);
  await page.locator("#scenario").selectOption("lumberjack");
  await expect(page.locator("#status")).toContainText(`${expectedEffects} effects`, { timeout: 60000 });
  const data = async () => JSON.parse((await page.locator("#destruction").getAttribute("data-lumberjack"))!);
  const time = async () => JSON.parse((await page.locator("#destruction").getAttribute("data-state"))!).time;
  const advance = async () => {
    const before = await time();
    await page.locator("#step").click();
    await expect.poll(time, { timeout: 15000 }).toBeGreaterThan(before + 0.099);
  };
  for (let i = 0; i < 40 && !(await data()).bottles.length; i++) await advance();
  expect((await data()).alive).toBe(false);
  expect((await data()).bottles).toHaveLength(1);
  expect((await data()).visuals[0].sprites.some((sprite: any) => sprite.name === "rage_bottle_fall")).toBe(true);
  await page.screenshot({ path: info.outputPath("lumberjack-bottle.png"), fullPage: true });
  for (let i = 0; i < 10 && !(await data()).areas.length; i++) await advance();
  expect((await data()).bottles).toHaveLength(0);
  expect((await data()).impacts, JSON.stringify(await data())).toBe(1);
  expect((await data()).areas).toHaveLength(1);
  const friends = (await data()).friends;
  expect(friends).toHaveLength(4);
  expect(friends[0]).toMatchObject({ card: "knight", raged: true });
  // The Fireball knocks part of the Minion formation out of the smaller field.
  const minions = friends.filter((e: any) => e.card === "minions");
  expect(minions).toHaveLength(3);
  for (const e of minions)
    expect(e.raged, JSON.stringify(e)).toBe(Math.hypot(e.x - 4, e.y - 21) <= bottle.cards.rage.radius + e.radius);
  expect(new Set(minions.map((e: any) => e.raged))).toEqual(new Set([true, false]));
  expect((await data()).enemies).toEqual([{ card: "knight", raged: false }]);
  await page.screenshot({ path: info.outputPath("lumberjack-rage.png"), fullPage: true });
  for (let i = 0; i < 5; i++) await page.locator("#second").click();
  await expect.poll(async () => (await data()).areas.length).toBe(1);
  await page.locator("#second").click();
  await expect.poll(async () => (await data()).areas.length).toBe(0);
  expect(errors).toEqual([]);
});
