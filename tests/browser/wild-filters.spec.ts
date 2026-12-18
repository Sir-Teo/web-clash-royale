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

test("inspect a filtered card, cancel or upgrade in place and return to updated results", async ({ page }) => {
  const ready = page.locator('[data-upgrade-filter="ready"]');
  const common = page.locator('[data-wild-filter="Common"]');
  const knight = page.locator('[data-inspect-upgrade="knight"]');
  const mastery = page.locator('[data-upgrade="knight"] details');
  await ready.click();
  await common.click();
  await mastery.locator("summary").click();
  await knight.click();
  await expect(page.locator(".ranked-stats")).toContainText("Collection · Level 1");
  await expect(page.locator("#card-upgrade")).toContainText("1 wild");
  await expect(page.locator("#use-card, #try-card-practice")).toHaveCount(0);
  await page.locator("#card-upgrade").click();
  await page.locator("#cancel-upgrade").click();
  await expect(page.locator("#card-upgrade")).toBeFocused();
  await page.setViewportSize({ width: 568, height: 320 });
  await page.keyboard.press("Escape");
  await expect(knight).toBeFocused();
  await expect(knight).toBeInViewport();
  await expect(mastery).toHaveJSProperty("open", true);
  await knight.click();
  await page.locator("#card-upgrade").click();
  await page.locator("#confirm-upgrade").click();
  await expect(page.locator(".ranked-stats")).toContainText("Collection · Level 2");
  await expect(page.locator(".card-upgrade [role=status]")).toBeFocused();
  await page.locator("#card-back").click();
  await expect(common).toBeFocused();
  await expect(common).toHaveText("×0");
  await expect(page.locator("[data-upgrade]:visible")).toHaveCount(0);
  await expect(ready).toHaveText("Ready · 0");
  await page.locator("#reset-upgrades").click();
  await expect(page.locator('[data-upgrade="knight"]')).toContainText("Knight · Lv. 2");
});

test("a card still matching the search regains focus and mastery after a level change", async ({ page }) => {
  await page.locator("#upgrade-search").fill("Knight");
  const knight = page.locator('[data-inspect-upgrade="knight"]');
  const mastery = page.locator('[data-upgrade="knight"] details');
  await mastery.locator("summary").click();
  await knight.click();
  await page.locator("#card-upgrade").click();
  await page.locator("#confirm-upgrade").click();
  await expect(page.locator(".card-upgrade [role=status]")).toBeFocused();
  await page.locator(".close-modal").click();
  await expect(knight).toBeFocused();
  await expect(mastery).toHaveJSProperty("open", true);
  await expect(page.locator("#upgrade-search")).toHaveValue("Knight");
  await expect(page.locator('[data-upgrade="knight"]')).toContainText("0/4 copies");
  await expect(page.locator('[data-buy="archers"]')).toContainText("gems");
});

test("every upgrade portrait opens the matching collection level and restores the original list", async ({ page }) => {
  const portraits = page.locator("[data-inspect-upgrade]");
  await expect(portraits).toHaveCount(CARDS.length);
  // Resolve the details module once before walking the list with native clicks.
  await portraits.first().click();
  await page.locator("#card-back").click();
  const levels = Object.fromEntries(CARDS.map(c => [c.id, upgradeInfo(inventory, c.id).level]));
  const problems = await page.evaluate(async levels => {
    const list = document.querySelector(".upgrade-list")!;
    const issues: string[] = [];
    for (const button of list.querySelectorAll<HTMLButtonElement>("[data-inspect-upgrade]")) {
      const id = button.dataset.inspectUpgrade!;
      const image = button.querySelector("img")!;
      image.loading = "eager";
      await image.decode();
      button.click();
      const panel = document.querySelector(".modal")!;
      if (panel.querySelector<HTMLElement>(".detail-art")?.dataset.nativeCard !== id ||
          panel.querySelector(".ranked-stats strong")?.textContent !== "Collection · Level " + levels[id])
        issues.push(id + " details");
      if (panel.scrollWidth > panel.clientWidth + 1) issues.push(id + " overflow");
      panel.querySelector<HTMLButtonElement>("#card-back")!.click();
      if (!list.isConnected || document.activeElement !== button) issues.push(id + " return");
      await new Promise(requestAnimationFrame);
    }
    return issues;
  }, levels);
  expect(problems).toEqual([]);
});
