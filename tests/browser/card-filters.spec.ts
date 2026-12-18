import { test, expect } from "@playwright/test";
import { CARDS } from "../../src/game/cards";

test.use({ serviceWorkers: "block", viewport: { width: 320, height: 568 } });
const key = "browser-royale.profile.v1";
test.beforeEach(async ({ page }) => {
  await page.addInitScript(key => {
    localStorage.setItem(key, JSON.stringify({
      version: 1, seenTutorial: true, sound: false, music: false, gold: 500,
      inventory: { bank: 0, gems: 100, prestige: 0, claimed: [], tower: {}, wins: {},
        copies: { knight: 1, archers: 1 }, levels: {}, wild: { Common: 1 }, shards: {} },
    }));
  }, key);
  await page.goto("/");
  await page.locator('[data-nav="cards"]').click();
});

test("combine filter choices, rotate, cancel and clear while retaining the same card art", async ({page}) => {
  const filter = page.locator("#card-filter");
  const bush = page.locator('[data-collection="suspicious-bush"]');
  const card = await bush.elementHandle();
  await page.locator("#find-card").click();
  await filter.click();
  await page.getByRole("button", {name:"Goblin", exact:true}).click();
  const apply = page.locator("#filter-apply");
  await expect(apply).toHaveText("Show 14 cards");
  for (const size of [{width:568,height:320}, {width:320,height:568}]) {
    await page.setViewportSize(size);
    for (const control of [apply, page.locator("#filter-reset"), page.locator("#filter-cancel")]) {
      await expect(control).toBeInViewport({ratio:1});
      expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await expect(page.locator('[data-choice="goblin"]')).toHaveAttribute("aria-pressed", "true");
  }
  await apply.click();
  await expect(page.locator("[data-collection]")).toHaveCount(14);
  await expect(page.locator("#active-card-filters")).toHaveText("Goblin");
  expect(await card!.evaluate(el => el.isConnected)).toBe(true);
  await filter.click();
  await page.locator('[data-choice="Champion"]').click();
  await expect(apply).toHaveText("Show 1 card");
  await page.keyboard.press("Escape");
  await expect(filter).toBeFocused();
  await expect(page.locator("[data-collection]")).toHaveCount(14);
  await filter.click();
  await page.locator('[data-choice="Champion"]').click();
  await apply.click();
  await expect(page.locator("[data-collection]")).toHaveAttribute("data-collection","goblinstein");
  await page.locator("#clear-collection-filters").click();
  await expect(page.locator("[data-collection]")).toHaveCount(CARDS.length);
  expect(await card!.evaluate(el => el.isConnected)).toBe(true);
  for (const [order, label] of [["arena","Arena 1"],["level","Owned Lv."],["evolution","Evolution"],["hero","Hero"]]) {
    await page.locator("#collection-order").selectOption(order);
    await expect(page.locator(".sort-label").first()).toContainText(label === "Hero" ? /Hero|Champion/ : label);
    expect(await card!.evaluate(el => el.isConnected)).toBe(true);
  }
  await page.locator("#collection-order").selectOption("name");
  await expect(page.locator(".sort-label")).toHaveCount(0);
});

test("spending the last Wild Card refreshes all upgrade matches on return", async ({page}) => {
  await page.locator("#card-filter").click();
  await page.locator('[data-choice="upgrade"]').click();
  await page.locator("#filter-apply").click();
  await expect(page.locator("[data-collection]")).toHaveCount(2);
  await page.locator('[data-collection="knight"]').click();
  await page.locator("#card-upgrade").click();
  await page.locator("#confirm-upgrade").click();
  await page.locator("#card-back").click();
  await expect(page.locator("[data-collection]")).toHaveCount(0);
  await expect(page.locator("#clear-collection-filters")).toBeFocused();
  await page.locator("#clear-collection-filters").click();
  await expect(page.locator("#copies-archers")).toHaveAttribute("data-ready","false");
  await page.locator("#collection-order").selectOption("level");
  await expect(page.locator('[data-collection="knight"] ~ .sort-label')).toHaveText("Owned Lv. 2");
});
