import { expect, test } from "@playwright/test";
import { waitForOpening } from "./battle-ready";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        music: false,
        sound: false,
        useLevels: true,
        inventory: {
          bank: 0,
          gems: 100,
          prestige: 0,
          claimed: [],
          tower: {},
          wins: {},
          copies: {},
          levels: { goblinstein: 1 },
          wild: {},
          shards: {},
        },
      }),
    ),
  );
  await page.goto("/");
  await page.locator('[data-nav="cards"]').click();
});

test("Champion timings and level damage fit compact windows and follow the selected form", async ({
  page,
}, info) => {
  const preview = page.locator(".ability-preview");
  await page.locator('[data-collection="goblinstein"]').click();
  await expect(preview).toContainText("Trigger · 0.05 s");
  await expect(preview).toContainText("Cast · 0.933 s");
  await expect(preview).toContainText("Level 12");
  await expect(preview.locator("b")).toHaveText(["103", "25"]);
  await expect(page.locator(".ranked-stats")).toContainText(
    "Link per tower hit",
  );
  const initial = page.viewportSize()!;
  for (const [width, height] of [
    [initial.width, initial.height],
    [320, 568],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    await preview.evaluate((el) => el.scrollIntoView({ block: "center" }));
    expect(
      await preview.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
    await expect(page.locator("#card-back")).toBeInViewport();
    if (width === initial.width)
      await page
        .locator(".modal")
        .screenshot({ path: info.outputPath("link.png") });
  }
  await page.locator("#card-back").click();
  await page.locator('[data-collection="knight"]').click();
  await page.locator("#preview-hero").click();
  await expect(preview).toContainText("Trigger · 0.15 s");
  await page.locator("#preview-evo").click();
  await expect(preview).toHaveCount(0);
});

test("Getaway Grenade counts down then allows exactly one more use", async ({
  page,
}, info) => {
  await page.locator('[data-collection="boss-bandit"]').click();
  await expect(page.locator(".ability-preview")).toContainText("second use");
  await page.locator("#try-card-practice").click();
  await page.locator("[data-trial-slot]").first().click();
  await page.evaluate(() => {
    Math.random = () => 0;
  });
  await page.locator("#start-practice").click();
  await waitForOpening(page);
  await page.locator('#hand [data-native-card="boss-bandit"]').click();
  const point = await page.evaluate(() =>
    (window as any).__arena.project(4, 22),
  );
  await page.mouse.click(point.x, point.y);
  const button = page.locator('[data-ability="boss-bandit"]');
  await expect(button).toHaveAttribute("data-charges", "2");
  await expect(button).toBeEnabled({ timeout: 18000 });
  await button.click();
  await expect(button).toHaveAttribute("data-phase", "cooldown", {
    timeout: 10000,
  });
  await expect(button).toBeDisabled();
  await expect(button).toHaveAccessibleName(/Next use/);
  await page.screenshot({ path: info.outputPath("cooldown.png") });
  await expect(button).toHaveAttribute("data-charges", "1", { timeout: 15000 });
  await expect(button.locator("b")).toHaveText("1");
  await expect(button).toBeEnabled({ timeout: 15000 });
  await button.click();
  await expect(
    page.locator('[data-active-ability="boss-bandit"]'),
  ).toBeVisible();
  await expect(button).toHaveCount(0);
  await expect(page.locator("[data-active-ability]")).toHaveCount(0, {
    timeout: 10000,
  });
  await expect(button).toHaveCount(0);
});

test("pausing freezes protection and undo restores its activation button", async ({
  page,
}, info) => {
  await page.locator('[data-collection="monk"]').click();
  await page.locator("#try-card-practice").click();
  await page.locator("[data-trial-slot]").first().click();
  await page.evaluate(() => {
    Math.random = () => 0;
  });
  await page.locator("#start-practice").click();
  await waitForOpening(page);
  await page.locator('#hand [data-native-card="monk"]').click();
  const point = await page.evaluate(() =>
    (window as any).__arena.project(4, 22),
  );
  await page.mouse.click(point.x, point.y);
  const button = page.locator('[data-ability="monk"]');
  await expect(button).toBeEnabled({ timeout: 18000 });
  await button.click();
  const effect = page.locator('[data-active-ability="monk"]');
  await expect(effect).toHaveAccessibleName(/Protected/, { timeout: 10000 });
  await expect(button).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("protection.png") });
  await page.locator("#pause-button").click();
  await expect(page.locator("#resume-button")).toBeVisible();
  const timer = await effect.locator("b").innerText();
  await page.locator("#practice-mark").click();
  await expect(effect.locator("b")).toHaveText(timer);
  await page.locator("#practice-undo").click();
  await expect(effect).toHaveCount(0);
  await expect(button).toBeDisabled();
  await page.locator("#resume-button").click();
  await expect(button).toBeEnabled();
});
