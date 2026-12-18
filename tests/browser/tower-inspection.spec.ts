import { expect, test } from "@playwright/test";
import { emptyInventory } from "../../src/game/collection";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const inventory = emptyInventory();
  inventory.tower = { Princess: 2, cannoneer: 1, duchess: 2, chef: 1 };
  await page.addInitScript(inventory => {
    localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
      version: 1, seenTutorial: true, sound: false, music: false, gold: 500, inventory,
    }));
  }, inventory);
  await page.goto("/");
  await page.locator('[data-nav="upgrades"]').click();
  await page.locator("#upgrade-search").fill("knight");
  await page.locator("#show-inventory").click();
  await page.locator(".inventory-towers summary").click();
});

test("all tower balances open the right stats and return to the filtered inventory", async ({ page }) => {
  await expect(page.locator("[data-inventory-tower]")).toHaveCount(4);
  for (const id of ["chef", "duchess", "cannoneer", "princess"]) {
    const entry = page.locator(`[data-inventory-tower="${id}"]`);
    await expect(entry).toContainText(id === "chef" || id === "cannoneer" ? "1/" : "2/");
    await entry.click();
    const info = page.locator("#tower-info-"+id);
    await expect(info.locator("summary")).toBeFocused();
    await expect(info.locator(".tower-next")).toBeInViewport();
    const portrait = page.locator(`[data-tower-stats="${id}"] .offer-inspect`);
    await expect.poll(async () => (await portrait.boundingBox())!.y -
      await page.locator(".modal-heading").evaluate(el => el.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(0);
    await page.keyboard.press("Escape");
    await expect(entry).toBeFocused();
    await expect(page.locator("#upgrade-search")).toHaveValue("knight");
  }
});

test("tower inspection survives rotation, spending and equipping", async ({ page }) => {
  const entry = page.locator('[data-inventory-tower="princess"]');
  await entry.click();
  await page.locator("#opponent-tower").selectOption("duchess");
  await page.locator(".tower-matchup button").last().click();
  await expect(page.locator("#tower-info-duchess")).toContainText("daggers");
  await expect(page.locator("#tower-info-duchess")).toContainText("4,500 more gold");
  await expect(page.locator('[data-tower-upgrade="duchess"]')).toBeDisabled();
  await page.locator('[data-tower-stats="princess"] .offer-inspect').click();
  await expect(page.locator("#tower-info-princess .tower-next")).toContainText("1,311 HP · 47 damage");
  const upgrade = page.locator('[data-tower-upgrade="princess"]');
  await upgrade.click();
  await page.setViewportSize({ width: 568, height: 300 });
  await expect(upgrade).toBeInViewport();
  await upgrade.click();
  await expect(page.locator("#tower-info-princess")).toHaveAttribute("open", "");
  await expect(page.locator("#tower-info-princess")).toContainText("more copies");
  await page.locator("#tower-back").click();
  await expect(entry).toBeFocused();
  await expect(entry).toContainText("Lv. 2");
  await expect(entry.locator("progress")).toHaveAttribute("value", "0");
  await expect(page.locator("#upgrade-search")).toHaveValue("knight");
  await page.locator('[data-inventory-tower="chef"]').click();
  await page.locator('[data-tower="chef"]').click();
  await expect(page.locator(".inventory-towers summary")).toContainText("Royal Chef equipped");
});
