import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "block" });
test("reward chances follow the saved cycle and arena without committing a Settings draft", async ({ page }) => {
  const key = "browser-royale.profile.v1";
  await page.addInitScript(key => localStorage.setItem(key, JSON.stringify({
    version: 1, name: "Royal", seenTutorial: true, sound: false, music: false,
    chestCursor: 7, chests: ["gold","silver","gold","silver"],
  })), key);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await page.locator("#arena-settings").click();
  const saved = await page.evaluate(key => localStorage.getItem(key), key);
  await page.locator("#player-name").fill("New name");
  const rewards = page.getByRole("button", { name: "View Reward Drop Chances" });
  await rewards.click();
  await expect(page.locator(".reward-cycle section")).toHaveCount(4);
  await expect(page.locator(".reward-cycle section").first()).toContainText("Crown Chest");
  await expect(page.locator(".reward-scroll")).toContainText("Your slots are full");
  await expect(page.locator('[data-reward-chest="star"]')).toContainText("480 gold · 32 cards · 24h");
  await expect(page.locator("[data-reward-tower]")).toHaveCount(1);
  await expect(page.locator("[data-reward-tower]")).toContainText("100%");
  for (const size of [{ width: 320, height: 568 }, { width: 568, height: 320 }]) {
    await page.setViewportSize(size);
    const scroll = page.locator(".reward-scroll");
    await scroll.evaluate(el => el.scrollTop = el.scrollHeight);
    await expect(page.locator("#reward-back")).toBeInViewport({ ratio: 1 });
    await page.locator("#reward-arena").selectOption("20");
    await expect(page.locator("[data-reward-tower]")).toHaveCount(4);
    await expect(page.locator('[data-reward-tower="chef"]')).toContainText("12.5%");
    await expect(scroll).toContainText("Common 5%");
    expect(await scroll.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    expect(await scroll.evaluate(el => el.scrollTop)).toBe(0);
    await page.screenshot({ path: test.info().outputPath(`rewards-${size.width}.png`), animations: "disabled" });
    const chef = page.locator('[data-reward-tower="chef"]');
    await chef.click();
    await expect(page.locator(".received-balance")).toContainText("Arena 20 · 12.5%");
    await expect(page.locator(".received-stats")).toContainText("Level 9");
    await page.locator(".close-modal").click();
    await expect(chef).toBeFocused();
    await expect(chef).toBeInViewport();
    await expect(page.locator("#reward-arena")).toHaveValue("20");
    await page.locator("#reward-arena").selectOption("1");
  }
  await page.keyboard.press("Escape");
  await expect(rewards).toBeFocused();
  await expect(page.locator("#player-name")).toHaveValue("New name");
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(saved);
});
