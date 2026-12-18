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
    const footer = inspection.locator(".match-details-actions");
    await expect(footer).toBeInViewport({ ratio: 1 });
    await inspection.locator(":scope > div:first-child").evaluate(el => el.scrollTop = el.scrollHeight);
    await expect(footer).toBeInViewport({ ratio: 1 });
    await inspection.locator(":scope > div:first-child").evaluate(el => el.scrollTop = 0);
  }
  await page.setViewportSize(original);
}
