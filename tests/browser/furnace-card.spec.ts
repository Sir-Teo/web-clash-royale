import { decodeAudioFiles, observeCombatAudio, playedCombatAudio } from "./audio-helpers";
import sounds from "../../src/game/apk-audio.json" with { type: "json" };
import { test, expect } from "@playwright/test";
import { CARDS, STARTER_DECK } from "../../src/game/cards";
import { archivedBuildings, expectedEffects, waitForMatchArt } from "./native-assets";

test("Archived Furnace animates and releases a half-second-spaced Fire Spirit pair", async ({ page }, info) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/tests/fixtures/combat.html");
  await page.locator("#scenario").selectOption("furnace");
  await expect(page.locator("#status")).toContainText(`${expectedEffects} effects`, { timeout: 60000 });
  await expect(page.locator("#status")).toContainText(`${archivedBuildings} buildings loaded`);
  const furnace = async () => JSON.parse(
    (await page.locator("#destruction").getAttribute("data-furnace"))!,
  );
  expect((await furnace()).spirits).toBe(0);
  await page.screenshot({ path: info.outputPath("furnace-idle.png"), fullPage: true });
  await page.locator("#step").click();
  await expect.poll(async () => (await furnace()).spirits).toBe(1);
  expect((await furnace()).index).toBe(1);
  await page.screenshot({ path: info.outputPath("furnace-first-spirit.png"), fullPage: true });
  for (let i = 0; i < 5; i++) await page.locator("#step").click();
  await expect.poll(async () => (await furnace()).spirits).toBe(2);
  await page.screenshot({ path: info.outputPath("furnace-pair.png"), fullPage: true });
  await page.locator("#second").click();
  await page.locator("#second").click();
  await page.screenshot({ path: info.outputPath("furnace-spirits-moving.png"), fullPage: true });
  const width = await page.evaluate(() => ({ viewport: innerWidth, content: document.body.scrollWidth }));
  expect(width.content).toBeLessThanOrEqual(width.viewport);
  expect(errors).toEqual([]);
});

const deck = ["furnace", ...STARTER_DECK.filter((id) => id !== "arrows")];
test("Furnace can be selected and placed by touch or mouse", async ({ page }, info) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const huts: string[] = [];
  page.on("request", req => {
    if (req.url().includes("/assets/buildings/furnace")) huts.push(req.url());
  });
  await observeCombatAudio(page);
  await page.addInitScript((chosen) => {
    localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
      version: 1, sound: true, seenTutorial: true, deck: chosen,
    }));
  }, deck);
  await page.goto("/");
  const state = () => page.evaluate(() => (window as any).__arena?.state);
  await expect.poll(async () => (await state())?.loadedCards, { timeout: 60000 })
    .toBe(CARDS.length);
  await waitForMatchArt(page);
  await page.locator('#deck-preview [data-card-info="furnace"]').click();
  await expect(page.locator(".detail-art.native-card-ready text"))
    .toHaveText(["4", "Furnace", "Level 11"]);
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator("#battle-button").click();
  await expect.poll(async () => (await state())?.intro.blocking, { timeout: 60000 })
    .toBe(false);
  const before = await state();
  const slot = before.hand.indexOf("furnace");
  expect(slot).toBeGreaterThanOrEqual(0);
  await page.locator(`#hand [data-slot="${slot}"]`).click();
  const point = await page.evaluate(() => (window as any).__arena.project(9, 22));
  if (await page.evaluate(() => navigator.maxTouchPoints > 0))
    await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
  await expect.poll(async () => (await state()).actions).toBeGreaterThan(before.actions);
  await expect.poll(async () => (await state()).units.some(
    (entity: any) => entity.team === "blue" && entity.card === "furnace" && entity.hp > 0,
  )).toBe(true);
  await expect.poll(async () => (await playedCombatAudio(page)).map(entry => entry.path))
    .toContain("/assets/audio/apk_card_rare_furnace_deploy.ogg");
  expect(huts).toEqual([]);
  await page.screenshot({ path: info.outputPath("furnace-battle.png"), fullPage: true });
  const width = await page.evaluate(() => ({ viewport: innerWidth, content: document.body.scrollWidth }));
  expect(width.content).toBeLessThanOrEqual(width.viewport);
  expect(errors).toEqual([]);
});

test("the imported sound bank samples decode in Web Audio", async ({ page }) => {
  await page.goto("/");
  const files = Object.values(sounds).flatMap(bank => Object.values(bank).flat());
  const decoded = await decodeAudioFiles(page, files.map(name => "/assets/audio/" + name + ".ogg"));
  expect(decoded).toHaveLength(16);
  for (const sample of decoded) expect(sample.duration).toBeGreaterThan(0.1);
});
