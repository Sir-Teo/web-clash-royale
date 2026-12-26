import { expect, test, type Page } from "@playwright/test";
import { emptyInventory } from "../../src/game/collection";
import { arenaAt, goldCap } from "../../src/game/progression";

const key = "browser-royale.profile.v1";
const saved = (page: Page) =>
  page.evaluate((k) => localStorage.getItem(k), key);
async function start(page: Page, bag = emptyInventory()) {
  if (test.info().project.name !== "desktop")
    await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(
    ({ key, bag, gold }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(
          key,
          JSON.stringify({
            version: 1,
            seenTutorial: true,
            sound: false,
            music: false,
            inventory: bag,
            gold,
            trophies: 14000,
            best: 14000,
          }),
        );
    },
    { key, bag, gold: goldCap - 7 },
  );
  await page.goto("/");
}
async function review(page: Page) {
  const button = page.getByRole("button", { name: "View rewards" });
  await button.click();
  const receipt = page.getByRole("dialog", { name: "Rewards", exact: true });
  await expect(receipt).toBeVisible();
  await expect(receipt.locator("canvas")).toHaveCount(0);
  await receipt
    .locator("img")
    .evaluateAll((images) =>
      Promise.all(images.map((image) => (image as HTMLImageElement).decode())),
    );
  expect(
    await receipt.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await expect(receipt.locator("#receipt-done")).toBeInViewport({ ratio: 1 });
  return receipt;
}

test("road receipts retain card balances, converted stacks, Lucky spins and shards", async ({
  page,
}, info) => {
  test.setTimeout(150000);
  const bag = emptyInventory();
  bag.levels.cannon = 15;
  bag.copies.guards = 2;
  await start(page, bag);
  await page.locator("#open-road").click();
  const claim = async (at: number) => {
    await page.locator("#road-arena").selectOption(String(arenaAt(at).number));
    await page.locator(`[data-claim="${at}"]`).click();
    return saved(page);
  };
  const before = await claim(2400);
  const receipt = await review(page);
  await expect(receipt.locator("h3")).toHaveText("Giant Chest");
  await expect(receipt.locator(".chest-gold")).toContainText(
    "7 to wallet · 4,153 banked",
  );
  await expect(receipt.locator(".chest-cards li")).toHaveCount(5);
  const done = receipt.locator("#receipt-done");
  const tiles = receipt.locator(".chest-cards button");
  const rows = await tiles.evaluateAll(
    (buttons) =>
      new Set(buttons.map((b) => b.getBoundingClientRect().top)).size,
  );
  expect(rows).toBe(info.project.name === "desktop" ? 1 : 2);
  const lastTile = await tiles.last().boundingBox();
  expect(lastTile!.y + lastTile!.height).toBeLessThanOrEqual(
    (await done.boundingBox())!.y,
  );
  await receipt.screenshot({
    path: info.outputPath("giant.png"),
    animations: "disabled",
  });
  const guards = receipt.locator('[data-reward-id="guards"] button');
  await guards.click();
  await expect(page.locator(".received-balance")).toContainText("2 → 5");
  await page.keyboard.press("Escape");
  await expect(guards).toBeFocused();
  const crystals = receipt.locator('[data-reward-kind="crystals"] button');
  await crystals.click();
  await expect(page.locator(".received-sources")).toContainText("Cannon");
  await page.locator("#stack-back").click();
  await expect(crystals).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator(".review-rewards")).toBeFocused();
  expect(await saved(page)).toBe(before);
  const large = await claim(4150);
  await expect(page.locator(".review-rewards")).toBeInViewport({ ratio: 1 });
  await review(page);
  await expect(tiles).toHaveCount(12);
  await receipt.evaluate((el) => (el.scrollTop = el.scrollHeight));
  const end = await tiles.last().boundingBox();
  expect(end!.y + end!.height).toBeLessThanOrEqual(
    (await done.boundingBox())!.y,
  );
  await tiles.last().click();
  await page.keyboard.press("Escape");
  await expect(tiles.last()).toBeFocused();
  await receipt.screenshot({
    path: info.outputPath("large.png"),
    animations: "disabled",
  });
  await done.click();
  expect(await saved(page)).toBe(large);
  await claim(10175);
  await review(page);
  await expect(receipt.locator(".chest-gold")).toContainText("1,000 banked");
  await expect(receipt.locator(".chest-cards")).toHaveCount(0);
  await receipt.locator("#receipt-done").click();
  const roll = await claim(10325);
  await review(page);
  await receipt.locator("summary").click();
  await expect(receipt.locator(".lucky-history b")).toHaveText([
    "Common",
    "Common",
    "↑ Rare",
    "↑ Epic",
  ]);
  await expect(receipt.locator('[data-reward-id="freeze"] b')).toHaveText(
    "×13",
  );
  await receipt.screenshot({
    path: info.outputPath("lucky.png"),
    animations: "disabled",
  });
  await receipt.locator("#receipt-done").click();
  await review(page);
  await expect(receipt.locator(".lucky-history .raised")).toHaveCount(2);
  await receipt.locator("#receipt-done").click();
  expect(await saved(page)).toBe(roll);
  const last = await claim(12975);
  await review(page);
  await receipt.locator('[data-reward-kind="shards"] button').click();
  await expect(page.getByLabel("Evolution shards")).toContainText("0 → 6");
  await page.locator("#card-back").click();
  await receipt.locator("#receipt-done").click();
  expect(await saved(page)).toBe(last);
  await page.reload();
  await page.locator("#open-road").click();
  await expect(
    page.locator('[data-claim="12975"], .review-rewards'),
  ).toHaveCount(0);
});

test("a wooden training chest returns to the Knight upgrade without replaying a grant", async ({
  page,
}, info) => {
  const bag = emptyInventory();
  bag.lessonChests = [1];
  await start(page, bag);
  await page.locator("#open-road").click();
  await page.locator("#open-lessons").click();
  await page.locator('[data-lesson-chest="1"]').click();
  const before = await saved(page);
  const receipt = await review(page);
  await expect(receipt.locator(".chest-gold")).toContainText(
    "7 to wallet · 11 banked",
  );
  await expect(receipt.locator(".chest-cards li")).toHaveCount(3);
  await page.setViewportSize({ width: 568, height: 320 });
  await receipt.screenshot({
    path: info.outputPath("training.png"),
    animations: "disabled",
  });
  await receipt.locator('[data-reward-id="knight"] button').click();
  await expect(page.locator(".received-balance")).toContainText("0 → 1");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page.locator(".review-rewards")).toBeFocused();
  await expect(page.locator("#lesson-upgrade")).toBeEnabled();
  expect(await saved(page)).toBe(before);
});

test("collection receipts keep the search and the selected reward range", async ({
  page,
}) => {
  const bag = emptyInventory();
  bag.levels = { knight: 14, archers: 14, goblins: 10 };
  bag.collectionClaimed = 3;
  await start(page, bag);
  await page.locator('[data-nav="upgrades"]').click();
  await page.locator("#upgrade-search").fill("archers");
  await page.locator("#show-inventory").click();
  await page.locator("#collection-rewards summary").click();
  await page.locator("#collection-range").selectOption("8");
  await page.locator("#claim-collection").click();
  const before = await saved(page);
  const receipt = await review(page);
  await expect(receipt.locator("h3")).toHaveText("4-Star Magic Lucky Chest");
  await expect(receipt.locator(".lucky-final")).toHaveText("Tier · Legendary");
  await receipt.locator("#receipt-done").click();
  await expect(page.locator("#upgrade-search")).toHaveValue("archers");
  await expect(page.locator("#collection-range")).toHaveValue("8");
  expect(await saved(page)).toBe(before);
});

test("the free shop chest resumes the daily countdown when leaving the receipt", async ({
  page,
}) => {
  await page.clock.install({ time: new Date(21000 * 86400000 + 43200000) });
  await start(page);
  await page.locator("#open-road").click();
  await page.locator("#open-shop").click();
  const free = page.locator('[data-offer="0"]');
  await free.click();
  const before = await saved(page);
  const countdown = page.locator("#shop-countdown");
  const initial = await countdown.textContent();
  const receipt = await review(page);
  await page.clock.fastForward(120000);
  await receipt.locator("#receipt-done").click();
  await expect(countdown).not.toHaveText(initial!);
  await expect(free).toBeDisabled();
  expect(await saved(page)).toBe(before);
});
