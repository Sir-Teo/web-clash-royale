import { waitForOpening } from "./battle-ready";
import { test, expect } from "@playwright/test";
import { CARDS, STARTER_DECK } from "../../src/game/cards";
import { waitForMatchArt } from "./native-assets";

const deck = ["miner", ...STARTER_DECK.filter((id) => id !== "arrows")];

test("Miner renders and deploys from the desktop and phone hand", async ({ page }, info) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript((savedDeck) => {
    localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
      version: 1, sound: false, seenTutorial: true, deck: savedDeck,
    }));
  }, deck);
  await page.goto("/");
  const state = () => page.evaluate(() => (window as any).__arena?.state);
  await expect.poll(async () => (await state())?.loadedCards, { timeout: 60000 }).toBe(CARDS.length);
  await waitForMatchArt(page);
  await page.locator('#deck-preview [data-card-info="miner"]').click();
  await expect(page.locator(".detail-art.native-card-ready text")).toHaveText(["3", "Miner", "Level 11"]);
  await expect(page.locator('[data-card-stat="Tunnel speed"] b')).toHaveText("10.83 tiles/s");
  await expect(page.locator('[data-card-stat="Deploy time"] b')).toHaveText("1 s");
  await expect(page.locator('[data-card-stat="Attack windup"] b')).toHaveText("0.5 s");
  await page.screenshot({ path: info.outputPath("miner-hand-details.png"), animations: "disabled" });
  expect(await page.locator("[data-card-stat]").evaluateAll(rows =>
    rows.every(row => row.scrollWidth <= row.clientWidth + 1),
  )).toBe(true);
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator("#battle-button").click();
  await waitForOpening(page);
  const before = await state();
  const slot = before.hand.indexOf("miner");
  expect(slot).toBeGreaterThanOrEqual(0);
  await page.locator(`#hand [data-slot="${slot}"]`).click();
  await expect(page.locator("#hand-caption")).toContainText("Miner · 3 elixir · Deploy on either half");
  await expect(page.locator("#deploy-hint")).toHaveText("Miner · Deploy on either half");
  const point = await page.evaluate(() => (window as any).__arena.project(4, 8));
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
  await expect.poll(async () => (await state()).actions).toBeGreaterThan(before.actions);
  await expect.poll(async () => (await state()).units.filter((e: any) => e.team === "blue" && e.card === "miner" && e.hp > 0).length).toBe(1);
  await page.screenshot({ path: info.outputPath("miner-deployed.png"), fullPage: true });
  expect(errors).toEqual([]);
});
