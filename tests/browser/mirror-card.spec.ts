import { waitForOpening } from "./battle-ready";
import { test, expect } from "@playwright/test";
import { CARDS, STARTER_DECK } from "../../src/game/cards";

const deck = ["mirror", "skeletons", ...STARTER_DECK.slice(0, 6)];
// Skeletons opens with Mirror next in the queue.
const seed = 36;

test("Mirror shows its changing cost and repeats a troop on desktop and phone", async ({
  page,
}, info) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript((deck) => {
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({ version: 1, sound: false, seenTutorial: true, deck }),
    );
  }, deck);
  await page.goto("/");
  const state = () => page.evaluate(() => (window as any).__arena?.state);
  await expect
    .poll(async () => (await state())?.loadedCards, { timeout: 60000 })
    .toBe(CARDS.length);
  await page.locator('#deck-preview [data-card-info="mirror"]').click();
  await expect(page.locator(".detail-art.native-card-ready text")).toHaveText([
    "1",
    "Mirror",
    "Level 11",
  ]);
  await expect(page.locator('[data-card-stat="Copied card level"] b')).toHaveText("12");
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.evaluate((seed) => {
    Math.random = () => (seed - 1) / 2147483646;
  }, seed);
  await page.locator("#battle-button").click();
  await waitForOpening(page);
  const skeletonHP = async () => (await state()).units
    .filter((e: { team: string; card: string }) => e.team === "blue" && e.card === "skeletons")
    .map((e: { hp: number }) => e.hp);
  const before = await state();
  expect(before.hand).not.toContain("mirror");
  const skeletonSlot = before.hand.indexOf("skeletons");
  await expect(page.locator(".next-card-picture")).toHaveAttribute("data-native-card", "mirror");
  expect(skeletonSlot).toBeGreaterThanOrEqual(0);
  const mirror = page.locator('#hand [data-native-card="mirror"]');
  await expect(page.locator("#next-card-cost")).toHaveText("?");
  const tap = async (x: number, y: number) => {
    const point = await page.evaluate(
      ({ x, y }) => (window as any).__arena.project(x, y),
      { x, y },
    );
    if (await page.evaluate(() => navigator.maxTouchPoints > 0))
      await page.touchscreen.tap(point.x, point.y);
    else await page.mouse.click(point.x, point.y);
  };
  await page.locator(`#hand [data-slot="${skeletonSlot}"]`).click();
  await tap(4, 22);
  await expect.poll(skeletonHP).toEqual([81, 81, 81]);
  await expect(mirror).toBeDisabled();
  const originalMirror = await mirror.elementHandle();
  await expect(mirror).toBeEnabled();
  expect(
    await mirror.evaluate(
      (element, original) => element === original,
      originalMirror,
    ),
  ).toBe(true);
  await expect(mirror.locator(".cost")).toHaveText("2");
  await expect(mirror.locator(".native-card-art text")).toContainText("2");
  await expect(mirror).toHaveAttribute("data-mirror-card", "skeletons");
  await expect(mirror.locator(".mirror-reflection")).toHaveAttribute(
    "href",
    /portrait-skeletons\.webp$/,
  );
  const currentMirrorArt = await mirror
    .locator(".native-card-art > svg")
    .elementHandle();
  await mirror.click();
  await expect(page.locator("#hand-caption")).toContainText(
    "Mirror → Skeletons · 2 elixir · Deploy on your side or opened territory",
  );
  await page.screenshot({
    path: info.outputPath("mirror-selected.png"),
    fullPage: true,
  });
  await page.keyboard.press("Escape");
  await expect(mirror).toHaveAttribute("aria-pressed", "false");
  await expect(mirror.locator(".native-card-art text")).toContainText("2");
  await expect(mirror.locator(".mirror-reflection")).toHaveAttribute(
    "href",
    /portrait-skeletons\.webp$/,
  );
  expect(
    await mirror
      .locator(".native-card-art > svg")
      .evaluate((svg, original) => svg === original, currentMirrorArt),
  ).toBe(true);
  const box = (await mirror.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, page.viewportSize()!.height - 4);
  const floating = page.locator("#drag-card");
  await expect(floating).toBeVisible();
  const feedback = page.locator(".placement-feedback");
  await expect(feedback).toBeHidden();
  await expect(floating.locator(".native-card-art text")).toContainText("2");
  await expect(floating.locator(".mirror-reflection")).toHaveAttribute("href", /portrait-skeletons\.webp$/);
  await page.screenshot({ path: info.outputPath("mirror-drag.png") });
  const point = await page.evaluate(() => (window as any).__arena.project(5, 22));
  await page.mouse.move(point.x, point.y);
  await expect(floating).toBeHidden();
  await expect(feedback).toContainText("Level 12");
  await expect(feedback).toHaveAttribute("data-cost", "2");
  await page.mouse.move(box.x + box.width / 2, page.viewportSize()!.height - 4);
  await expect(floating).toBeVisible();
  await expect(feedback).toBeHidden();
  await page.mouse.move(point.x, point.y);
  await page.mouse.up();
  // The opponent can kill the originals while the selected card is captured.
  // Verify all three new level-12 bodies independently of both armies' totals.
  await expect(mirror).toHaveCount(0);
  await expect.poll(async () => (await skeletonHP()).filter((hp: number) => hp === 89)).toHaveLength(3);
  await page.screenshot({
    path: info.outputPath("mirror-battle.png"),
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
