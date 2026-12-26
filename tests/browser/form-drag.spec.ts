import { expect, test } from "@playwright/test";
import { waitForOpening } from "./battle-ready";

test.use({ serviceWorkers: "block" });

for (const fallback of [false, true]) {
  test(`a Hero keeps its ${fallback ? "fallback" : "native"} portrait from deck to drag and deployment`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
        version: 1, seenTutorial: true, sound: false, music: false, hero: "knight",
      }));
    });
    let release!: () => void;
    const waiting = new Promise<void>(resolve => { release = resolve; });
    if (fallback) {
      await page.addInitScript(() => localStorage.removeItem("browser-royale.artwork"));
      await page.route("**/assets/ui/cards/cards.json", route => route.abort());
      await page.route("**/assets/animations/hero-knight.json", async route => {
        await waiting;
        await route.continue();
      });
    }
    await page.goto("/");
    await page.evaluate(() => { Math.random = () => 0; });
    const art = fallback ? 'img[src$="portrait-hero-knight.webp"]' : 'image[href$="portrait-hero-knight.webp"]';
    await expect(page.locator('#deck-preview [data-native-card="knight"] ' + art)).toHaveCount(1, { timeout: 30000 });
    await page.locator("#battle-button").click();
    await waitForOpening(page);
    const hand = page.locator('#hand [data-native-card="knight"]');
    await expect(hand.locator(art)).toHaveCount(1);
    const box = (await hand.boundingBox())!;
    const x = box.x + box.width / 2;
    await page.mouse.move(x, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, page.viewportSize()!.height - 4);
    const floating = page.locator("#drag-card");
    await expect(floating).toBeVisible();
    await expect(floating.locator(art)).toHaveCount(1);
    const point = await page.evaluate(() => (window as any).__arena.project(9, 22));
    await page.mouse.move(point.x, point.y);
    await expect(floating).toBeHidden();
    const artwork = () => page.evaluate(() => (window as any).__arena.state.placement?.artwork);
    try {
      if (fallback) await expect.poll(artwork, { timeout: 20000 }).toEqual(["knight-0.webp"]);
    } finally {
      release();
    }
    await expect.poll(artwork, { timeout: 20000 }).toEqual(["hero-knight-0.webp"]);
    await page.mouse.up();
    await expect(page.locator('[data-ability="knight"]')).toBeEnabled({ timeout: 15000 });
  });
}

test("fallback deck and collection portraits update when the chosen form changes", async ({page}) => {
  await page.route("**/assets/ui/cards/cards.json", route => route.abort());
  await page.addInitScript(() => localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
    version:1, seenTutorial:true, sound:false, music:false,
  })));
  await page.goto("/");
  await page.locator('[data-nav="cards"]').click();
  const cards = page.locator('[data-edit-slot][data-native-card="knight"], [data-collection="knight"]');
  await page.locator("#builder-hero").click();
  await page.locator('[data-hero="knight"]').click();
  await expect(cards.locator('img[src$="portrait-hero-knight.webp"]')).toHaveCount(2);
  await page.locator("#builder-evolution").click();
  await page.locator('[data-evolution="knight"]').click();
  await expect(cards.locator('img[src$="portrait-evo-knight.webp"]')).toHaveCount(2);
});
