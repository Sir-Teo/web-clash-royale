import { expect, test } from "@playwright/test";
import { waitForOpening } from "./battle-ready";

test("Training Camp guides the hand, deployment and first chest", async ({
  page,
}) => {
  test.setTimeout(150000);
  await page.addInitScript(() => {
    const key = "browser-royale.profile.v1";
    if (!localStorage.getItem(key))
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          music: false,
          sound: false,
        }),
      );
  });
  await page.goto("/");
  const open = async () => {
    await page.locator("#open-road").click();
    await page.locator("#open-lessons").click();
  };
  await open();
  const second = page.locator('[data-lesson="2"]');
  await expect(page.locator("[data-lesson]")).toHaveCount(3);
  await expect(second).toBeDisabled();
  await page.locator('[data-lesson="1"]').click();
  await waitForOpening(page);
  await expect(page.locator("#hand-caption")).toContainText("Welcome", {
    timeout: 6000,
  });
  const marker = page.locator("#lesson-target");
  const hand = page.locator(".hand-card.lesson-card:not(.unaffordable)");
  for (let i = 1; i <= 3; i++) {
    await expect(marker).toBeVisible({ timeout: 30000 });
    await expect(hand).toBeEnabled({ timeout: 25000 });
    await hand.click();
    const box = (await marker.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect
      .poll(() => page.evaluate(() => (window as any).__arena.state.actions))
      .toBe(i);
  }
  await expect(marker).toBeHidden();
  await expect(page.locator("#rematch")).toHaveText("Training Camp", {
    timeout: 90000,
  });
  await page.locator("#rematch").click();
  await expect(second).toBeDisabled();
  const chest = page.locator('[data-lesson-chest="1"]');
  await expect(page.locator("#open-road")).toHaveAttribute(
    "aria-label",
    /chest ready/,
  );
  await chest.click();
  await expect(second).toBeDisabled();
  const upgrade = page.locator("#lesson-upgrade");
  await upgrade.click();
  await page.locator("#cancel-upgrade").click();
  await expect(page.locator("#gold")).toHaveText("118");
  await upgrade.click();
  await expect(page.getByRole("dialog")).toContainText("5 gold · 2 copies");
  await page.locator("#confirm-upgrade").click();
  await expect(page.locator("#gold")).toHaveText("113");
  await expect(chest).toHaveCount(0);
  await page.reload();
  await open();
  await expect(chest).toHaveCount(0);
  await expect(second).toBeEnabled();
});

test("second win requests a name before the next claim on a short screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 420 });
  await page.addInitScript(() => {
    const k = "browser-royale.profile.v1";
    if (!localStorage.getItem(k))
      localStorage.setItem(
        k,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          sound: false,
          music: false,
          inventory: {
            gems: 100,
            prestige: 4,
            bank: 0,
            copies: {},
            levels: { knight: 1 },
            wild: {},
            shards: {},
            wins: {},
            tower: {},
            claimed: [],
            lessonChests: [0, Date.now() + 2000],
          },
        }),
      );
  });
  await page.goto("/");
  await page.locator("#open-road").click();
  await expect(page.locator("#open-lessons")).toContainText("Chest ready");
  await page.locator("#open-lessons").click();
  const third = page.locator('[data-lesson="3"]');
  const chest = page.locator('[data-lesson-chest="2"]');
  await expect(third).toBeDisabled();
  await expect(chest).toHaveCount(0);
  await page.locator("#lesson-name").fill("   ");
  await page.locator("#lesson-name-form button").click();
  await expect(chest).toHaveCount(0);
  await page.locator("#lesson-name").fill("Royal Runner");
  await page.locator("#lesson-name-form button").click();
  await expect(third).toBeDisabled();
  await chest.click();
  await expect(third).toBeEnabled();
  await expect(page.locator("#open-road")).not.toHaveAttribute(
    "aria-label",
    /chest ready/,
  );
  await page.reload();
  await expect(page.locator(".player-card .player-name")).toHaveText(
    "Royal Runner",
  );
  await expect(page.locator("#gold")).toHaveText("124");
});
