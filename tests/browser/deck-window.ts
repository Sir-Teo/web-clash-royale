import { expect, type Page } from "@playwright/test";

export async function checkDeckWindow(page: Page, count: number) {
  const original = page.viewportSize()!;
  for (const size of [{ width: 320, height: 568 }, { width: 568, height: 320 }]) {
    await page.setViewportSize(size);
    const inspection = page.locator(".deck-inspection");
    await expect.poll(() => inspection.evaluate(root => {
      const scroller = root.firstElementChild!;
      const bounds = scroller.getBoundingClientRect();
      const cards = [...root.querySelectorAll(".game-card")];
      return cards.filter(card => {
        const r = card.getBoundingClientRect();
        return r.width >= 44 && r.height >= 44 && r.top >= bounds.top - 1 &&
          r.bottom <= bounds.bottom + 1 && r.left >= bounds.left && r.right <= bounds.right;
      }).length;
    })).toBe(count);
    const scroller = inspection.locator(":scope > div:first-child");
    const actions = inspection.locator(".match-details-actions button");
    await expect(actions).toHaveCount(count === 8 ? 2 : 1);
    for (const bottom of [false, true]) {
      await scroller.evaluate((el, end) => el.scrollTop = end ? el.scrollHeight : 0, bottom);
      for (const action of await actions.all()) {
        await expect(action).toBeInViewport({ ratio: 1 });
        const box = (await action.boundingBox())!;
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      }
    }
    await scroller.evaluate(el => el.scrollTop = 0);
  }
  await page.setViewportSize(original);
}
