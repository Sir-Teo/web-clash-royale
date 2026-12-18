import { expect, test } from "@playwright/test";
import { emptyInventory } from "../../src/game/collection";
import economy from "../../src/game/apk-collection.json" with { type: "json" };

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const bag = emptyInventory();
  bag.levels.knight = 7;
  await page.addInitScript(inventory => {
    const key = "browser-royale.profile.v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      version: 1, seenTutorial: true, music: false, sound: false, inventory,
    }));
  }, bag);
  await page.goto("/");
  await page.locator('[data-nav="upgrades"]').click();
});

test("browse every collection prize with bounded rows, decoded artwork and no automatic claim", async ({ page }) => {
  const list = page.locator("#collection-list");
  await expect(list.locator("li")).toHaveCount(0);
  await page.locator("#collection-rewards summary").click();
  await expect(list.locator(".ready")).toHaveCount(1);
  const picker = page.locator("#collection-range");
  const next = page.locator("#collection-next");
  const prev = page.locator("#collection-prev");
  await expect(prev).toBeDisabled();
  const seen: number[] = [];
  const count = await picker.locator("option").count();
  for (let index = 0; index < count; index++) {
    if (index) await next.click();
    await expect(picker).toHaveValue(String(index));
    const rows = await list.evaluate(async node => {
      await Promise.all(Array.from(node.querySelectorAll("img"), img => img.decode()));
      return Array.from(node.querySelectorAll<HTMLElement>("li"), row => ({
        at: Number(row.dataset.collectionAt),
        art: !!row.querySelector("img, svg image"),
        overflow: row.scrollWidth > row.clientWidth + 1,
        label: row.innerText,
      }));
    });
    expect(rows.length).toBeLessThanOrEqual(10);
    for (const row of rows) {
      expect(row.art).toBe(true);
      expect(row.overflow).toBe(false);
      if (row.at === 50) expect(row.label).toContain("4-Star Magic Lucky Chest");
      if (row.at === 2500) expect(row.label).toContain("5-Star Magic Lucky Chest");
      seen.push(row.at);
    }
  }
  expect(seen).toEqual(economy.track.map(r => r.at));
  await expect(next).toBeDisabled();
  await expect(picker).toBeFocused();
  await prev.click();
  await expect(picker).toHaveValue(String(count - 2));
  await page.locator("#collection-current").click();
  await expect(picker).toHaveValue("0");
  await expect(picker).toBeFocused();
  await expect(list.locator(".ready")).toHaveAttribute("data-collection-at", "20");
});

test("claiming keeps the point range, search and filter and anchors the receipt", async ({ page }) => {
  const search = page.locator("#upgrade-search");
  await search.fill("Knight");
  const deck = page.locator('[data-upgrade-filter="deck"]');
  await deck.click();
  await page.locator("#show-inventory").click();
  await page.locator("#collection-rewards summary").click();
  const picker = page.locator("#collection-range");
  await picker.selectOption("12");
  await page.locator("#claim-collection").click();
  const receipt = page.locator(".collection-prize .road-receipt");
  await expect(receipt).toBeFocused();
  await expect(receipt).toBeInViewport({ ratio: 1 });
  await expect(receipt).toContainText("50 gems");
  await expect(search).toHaveValue("Knight");
  await expect(deck).toHaveAttribute("aria-pressed", "true");
  await expect(picker).toBeVisible();
  await expect(picker).toHaveValue("12");
  await expect(page.locator("#claim-collection")).toBeDisabled();
  await page.setViewportSize({ width: 568, height: 320 });
  await page.locator("#collection-current").click();
  await expect(picker).toBeInViewport({ ratio: 1 });
  await expect(page.locator('[data-collection-at="20"]')).toContainText("Claimed");
  await expect(page.locator('[data-collection-at="30"]')).toContainText("6 more points");
});

test("a completed collection still opens on its final rewards and can review the first page", async ({ page }) => {
  await page.evaluate(count => {
    const key = "browser-royale.profile.v1";
    const save = JSON.parse(localStorage.getItem(key)!);
    save.inventory.collectionClaimed = count;
    localStorage.setItem(key, JSON.stringify(save));
  }, economy.track.length);
  await page.reload();
  await page.locator('[data-nav="upgrades"]').click();
  await expect(page.locator("#claim-collection")).toHaveCount(0);
  await page.locator("#collection-rewards summary").click();
  const last = page.locator('[data-collection-at="2500"]');
  await expect(last).toContainText("Claimed");
  await expect(page.locator("#collection-next")).toBeDisabled();
  await page.locator("#collection-range").selectOption("0");
  await expect(page.locator("#collection-list li.claimed")).toHaveCount(10);
  await page.locator("#collection-current").click();
  await expect(last).toContainText("Claimed");
});
