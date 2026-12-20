import { expect, test } from "@playwright/test";
import { CARDS } from "../../src/game/cards";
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

test("a maxed roster and Tower Princess can claim the final prize without shards", async ({ page }) => {
  const bag = emptyInventory();
  for (const card of CARDS) bag.levels[card.id] = economy.upgrades[card.rarity].steps.length;
  bag.towerLevels = { princess: economy.upgrades.Common.steps.length };
  bag.collectionClaimed = economy.track.length - 1;
  await page.evaluate(inventory => {
    const key = "browser-royale.profile.v1";
    const save = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...save, inventory }));
  }, bag);
  await page.reload();
  await page.locator('[data-nav="upgrades"]').click();
  await expect(page.locator(".collection-prize")).toContainText("2,500 points");
  await page.locator("#collection-rewards summary").click();
  await expect(page.locator('[data-collection-at="2500"]')).toContainText("Ready to claim");
  await page.locator("#claim-collection").click();
  await expect(page.locator(".collection-prize")).toContainText("All rewards collected");
  await page.reload();
  await page.locator('[data-nav="upgrades"]').click();
  await expect(page.locator("#collection-rewards summary")).toContainText("349 of 349");
  await expect(page.locator("#claim-collection")).toHaveCount(0);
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

test("preview locked cosmetics without claiming or equipping, then return to the same range", async ({ page }) => {
  await page.locator("#collection-rewards summary").click();
  const picker = page.locator("#collection-range");
  const save = () => page.evaluate(() => localStorage.getItem("browser-royale.profile.v1"));
  const before = await save();
  for (const [index, reward] of economy.track.entries()) {
    if (reward.kind !== "skin" && reward.kind !== "banner") continue;
    const range = String(Math.floor(index / 10));
    await picker.selectOption(range);
    const thumb = page.locator(`#collection-list [data-try-style="${reward.key}"]`);
    await thumb.click();
    await expect(page.locator(".style-preview")).toContainText("more points to unlock");
    await expect(page.locator("#style-apply")).toHaveCount(0);
    if (reward.kind === "skin") {
      await expect(page.locator("#modal-title")).toHaveText("True Collector");
      const skin = page.locator(".style-preview img");
      await expect(skin).toHaveAttribute("src", /1057-preview\.png$/);
      await skin.evaluate((img: HTMLImageElement) => img.decode());
      await page.setViewportSize({ width: 568, height: 320 });
      await expect(skin).toBeInViewport({ ratio: 1 });
      await expect(page.locator("#style-back")).toBeInViewport({ ratio: 1 });
      await page.locator("#style-back").click();
    } else {
      await expect(page.locator(".style-sample").last().locator(".collector-preview"))
        .toHaveCSS("background-image", new RegExp(reward.key));
      await page.keyboard.press("Escape");
    }
    await expect(thumb).toBeFocused();
    await expect(thumb).toBeInViewport();
    await expect(picker).toHaveValue(range);
  }
  expect(await save()).toBe(before);
});

test("compare banner layers and equip without replacing mastery panels or the reward list", async ({ page }) => {
  await page.evaluate(count => {
    const key = "browser-royale.profile.v1";
    const save = JSON.parse(localStorage.getItem(key)!);
    save.inventory.collectionClaimed = count;
    save.inventory.equipped = { background: "Chronos1020", foreground: "Chronos1019" };
    localStorage.setItem(key, JSON.stringify(save));
  }, economy.track.length);
  await page.reload();
  await page.locator('[data-nav="upgrades"]').click();
  const mastery = page.locator('[data-upgrade="knight"] .mastery-list');
  await mastery.locator("summary").click();
  const preview = page.locator('.collector-styles [data-try-style="Chronos1024"]');
  await preview.click();
  const samples = page.locator(".style-sample .collector-preview");
  await expect(samples.first()).toHaveCSS("background-image", /Chronos1019.*Chronos1020/);
  await expect(samples.last()).toHaveCSS("background-image", /Chronos1019.*Chronos1024/);
  await page.locator(".close-modal").click();
  await expect(preview).toBeFocused();
  await expect(page.locator("#equipped-banner")).toHaveCSS("background-image", /Chronos1019.*Chronos1020/);
  await preview.click();
  await page.locator("#style-apply").click();
  await expect(preview).toBeFocused();
  await expect(page.locator("#equipped-banner")).toHaveCSS("background-image", /Chronos1019.*Chronos1024/);
  await expect(page.locator('[data-cosmetic="Chronos1020"]')).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator('[data-cosmetic="Chronos1024"]')).toHaveAttribute("aria-pressed", "true");
  await preview.click();
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(page.locator("#style-apply")).toHaveText("Remove");
  await expect(page.locator("#style-apply")).toBeInViewport({ ratio: 1 });
  await expect(samples.first()).toBeInViewport({ ratio: 1 });
  await expect(samples.last()).toBeInViewport({ ratio: 1 });
  await expect(samples.last()).not.toHaveCSS("background-image", /Chronos1024/);
  await page.locator("#style-apply").click();
  await expect(mastery).toHaveJSProperty("open", true);
  await page.locator("#collection-rewards summary").click();
  await page.locator("#collection-range").selectOption("27");
  const tower = page.locator('#collection-list [data-try-style="1057"]');
  await tower.click();
  await page.locator("#style-apply").click();
  await expect(tower).toBeFocused();
  await expect(page.locator('[data-cosmetic="1057"]')).toHaveAttribute("aria-pressed", "true");
  await expect(mastery).toHaveJSProperty("open", true);
  await page.reload();
  await expect(page.locator(".player-card")).toHaveCSS("background-image", /Chronos1019/);
  await expect(page.locator(".player-card")).not.toHaveCSS("background-image", /Chronos1024/);
});

test("a stale preview cannot overwrite another tab's banner", async ({ page }) => {
  await page.evaluate(count => {
    const key = "browser-royale.profile.v1";
    const save = JSON.parse(localStorage.getItem(key)!);
    save.inventory.collectionClaimed = count;
    localStorage.setItem(key, JSON.stringify(save));
  }, economy.track.length);
  await page.reload();
  await page.locator('[data-nav="upgrades"]').click();
  await page.locator('[data-cosmetic="Chronos1020"]').click();
  await page.locator('.collector-styles [data-try-style="Chronos1024"]').click();
  await expect(page.locator("#style-apply")).toHaveText("Equip");
  await page.evaluate(() => {
    const key = "browser-royale.profile.v1";
    const save = JSON.parse(localStorage.getItem(key)!);
    save.inventory.equipped.background = "Chronos1022";
    localStorage.setItem(key, JSON.stringify(save));
  });
  await page.locator("#style-apply").click();
  await expect(page.locator(".road-receipt")).toContainText("Progress changed");
  await expect(page.locator('[data-cosmetic="Chronos1022"]')).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.locator(".player-card")).toHaveCSS("background-image", /Chronos1022/);
});
