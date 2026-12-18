import { expect, test } from "@playwright/test";
import { CARDS } from "../../src/game/cards";
import { emptyInventory, upgradeAvailable, upgradeInfo } from "../../src/game/collection";
import { cardRarities } from "../../src/ui/card-collection";

const inventory = emptyInventory();
inventory.wild = { Common: 1, Rare: 345, Epic: 90, Legendary: 15, Champion: 1 };
inventory.copies = { knight: 1, archers: 1, goblins: 2 };
inventory.gems = 100;
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(inventory => {
    const key = "browser-royale.profile.v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      version: 1, seenTutorial: true, sound: false, music: false, gold: 500, inventory,
    }));
  }, inventory);
  await page.goto("/");
  await page.locator('[data-nav="upgrades"]').click();
});

test("each Wild Card balance narrows upgrades to cards that would consume it", async ({ page }) => {
  const visible = page.locator("[data-upgrade]:visible");
  const matches = () => visible.evaluateAll(rows => rows.map(r => r.getAttribute("data-upgrade")).sort());
  const ready = page.locator('[data-upgrade-filter="ready"]');
  await expect(page.locator(".wild-balances button")).toHaveCount(5);
  for (const rarity of cardRarities) {
    const button = page.locator(`[data-wild-filter="${rarity}"]`);
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    const cards = CARDS.filter(c => c.rarity === rarity && upgradeInfo(inventory, c.id).wild > 0);
    expect(await matches()).toEqual(cards.map(c => c.id).sort());
    const affordable = cards.filter(c => upgradeAvailable(upgradeInfo(inventory, c.id), 500));
    await expect(ready).toHaveText("Ready · " + affordable.length);
    await ready.click();
    expect(await matches()).toEqual(affordable.map(c => c.id).sort());
    await page.locator('[data-upgrade-filter="all"]').click();
  }
  await page.locator('[data-wild-filter="Champion"]').click();
  await expect(visible).toHaveCount(CARDS.length);
});

test("search and deck scope survive a quote and spending the final shared Wild Card", async ({ page }) => {
  const common = page.locator('[data-wild-filter="Common"]');
  const deck = page.locator('[data-upgrade-filter="deck"]');
  const search = page.locator("#upgrade-search");
  await common.click();
  await deck.click();
  await search.fill("Knight");
  await expect(page.locator("[data-upgrade]:visible")).toHaveCount(1);
  const buy = page.locator('[data-buy="knight"]');
  await buy.click();
  await expect(page.locator("#upgrade-price")).toContainText("1 Common Wild Card");
  await page.locator("#cancel-upgrade").click();
  await expect(buy).toBeFocused();
  await buy.click();
  await page.locator("#confirm-upgrade").click();
  await expect(page.locator(".road-receipt")).toBeFocused();
  await expect(common).toHaveAttribute("aria-pressed", "true");
  await expect(common).toHaveText("×0");
  await expect(deck).toHaveAttribute("aria-pressed", "true");
  await expect(search).toHaveValue("Knight");
  await expect(page.locator("#wild-hint")).toContainText("No Common Wild Cards left");
  await expect(page.locator("[data-upgrade]:visible")).toHaveCount(0);
  await page.locator("#reset-upgrades").click();
  await expect(search).toHaveValue("");
  await expect(page.locator("[data-upgrade]:visible")).toHaveCount(CARDS.length);
  await expect(page.locator('[data-wild-filter][aria-pressed="true"]')).toHaveCount(0);
});
