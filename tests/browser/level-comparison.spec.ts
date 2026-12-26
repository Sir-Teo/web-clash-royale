import { expect, test, type Page } from "@playwright/test";
import { emptyInventory } from "../../src/game/collection";

const key = "browser-royale.profile.v1";
const saved = (page: Page) =>
  page.evaluate((k) => localStorage.getItem(k), key);

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const inventory = emptyInventory();
  inventory.copies.knight = inventory.wild.Common = 1;
  inventory.tower.Princess = 2;
  inventory.levels.archers = 15;
  await page.addInitScript(
    ({ key, inventory }) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          music: false,
          sound: false,
          useLevels: true,
          gold: 25,
          inventory,
        }),
      ),
    { key, inventory },
  );
  await page.goto("/");
});

test("Hero comparison follows the preview and leaves the actual upgrade and deck unchanged", async ({
  page,
}) => {
  await page.locator('[data-nav="cards"]').click();
  await page.locator("#card-search").fill("knight");
  const entry = page.locator('[data-collection="knight"]');
  await entry.click();
  await page.locator("#preview-hero").click();
  await expect(page.locator(".ability-info")).toContainText("Shield · 200");
  const before = await saved(page);
  const open = page.locator("#compare-levels");
  await open.click();
  const select = page.getByLabel("Compare with level");
  await expect(select).toHaveValue("2");
  await expect(page.locator(".level-subject img")).toHaveAttribute(
    "src",
    /portrait-hero-knight/,
  );
  const shield = page.getByRole("row", { name: /Shield/ });
  await expect(shield.locator("td")).toHaveText(["200", "220", "+20"]);
  const next = page.getByRole("button", { name: "Next level" });
  const initialTop = (await next.boundingBox())!.y;
  await next.click();
  const costs = page.locator(".level-costs");
  await expect(costs).toContainText("25 gold");
  await expect(costs).toContainText("100 gems");
  await expect(costs).toContainText("Within your balance");
  expect((await next.boundingBox())!.y).toBeCloseTo(initialTop, 0);
  await costs.locator("summary").click();
  await expect(costs.locator("tbody tr")).toHaveCount(2);
  await select.selectOption("16");
  await expect(costs.locator("tbody tr")).toHaveCount(15);
  await expect(costs).toContainText("Can reach Lv. 3");
  await expect(page.getByRole("button", { name: "Next level" })).toBeDisabled();
  for (const [width, height] of [
    [568, 300],
    [320, 300],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height });
    expect(
      await page
        .locator(".modal")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  await select.selectOption("11");
  await expect(shield.locator("td")).toHaveText(["200", "512", "+312"]);
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await expect(page.locator("#preview-hero")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator("#card-upgrade").click();
  await expect(page.locator("#upgrade-price")).toHaveText(
    "5 gold · 1 copy · 1 Common Wild Card",
  );
  await page.locator("#cancel-upgrade").click();
  await page.locator("#card-back").click();
  await expect(entry).toBeFocused();
  await expect(page.locator("#card-search")).toHaveValue("knight");
  expect(await saved(page)).toBe(before);
});

test("maxed cards compare down to tournament and base without offering upgrades", async ({
  page,
}) => {
  await page.locator('[data-nav="cards"]').click();
  await page.locator('[data-collection="archers"]').click();
  await page.locator("#preview-evo").click();
  await page.locator("#compare-levels").click();
  const select = page.getByLabel("Compare with level");
  await expect(select).toHaveValue("11");
  await expect(page.locator(".level-subject")).toContainText(
    "Evolution · Lv. 16",
  );
  await expect(page.locator(".level-report")).toContainText("Lower level");
  await select.selectOption("2");
  const prev = page.getByRole("button", { name: "Previous level" });
  await prev.focus();
  await page.keyboard.press("Enter");
  await expect(select).toBeFocused();
  await expect(select).toHaveValue("1");
  await expect(prev).toBeDisabled();
  await expect(page.locator(".level-costs")).toHaveCount(0);
  await page.locator("[data-dismiss-back]").click();
  await expect(page.locator("#compare-levels")).toBeFocused();
  await expect(page.locator("#card-upgrade")).toHaveCount(0);
});

test("tower comparison cannot use wild cards or gems and restores the expanded troop", async ({
  page,
}) => {
  await page.locator('[data-nav="upgrades"]').click();
  await page.locator(".inventory-towers summary").click();
  await page.locator('[data-inventory-tower="princess"]').click();
  const before = await saved(page);
  const open = page.locator('[data-compare-tower="princess"]');
  await open.click();
  await expect(page.locator(".level-report")).toContainText("1,311");
  await page.getByLabel("Compare with level").selectOption("3");
  await expect(page.locator(".level-costs")).toContainText("Short by 4 copies");
  await expect(page.locator(".level-costs")).not.toContainText(/wild|gems/i);
  await page.setViewportSize({ width: 568, height: 300 });
  await page.locator(".close-modal").click();
  await expect(open).toBeFocused();
  await expect(open).toBeInViewport();
  await expect(page.locator("#tower-info-princess")).toHaveAttribute(
    "open",
    "",
  );
  expect(await saved(page)).toBe(before);
});
