import { expect, test } from "@playwright/test";

const cards = '[data-nav="cards"]';
const detail = '[data-collection="goblin-demolisher"]';
const windows = [
  [".mode-select"],
  [".mode-select", "#choose-practice-opponent"],
  [".mode-select", "#choose-daily-practice"],
  [cards],
  [cards, "#deck-codes"],
  [cards, detail],
  [cards, detail, "#try-card-practice"],
  ['[data-nav="history"]'],
  ["#arena-settings"],
  ["#how-to-play"],
  ["#about-button"],
  ["#friend-button"],
];

test("lobby dialogs keep their controls reachable across phone, tablet and desktop sizes", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() =>
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        name: "WWWWWWWWWWWWWWWWWW",
        music: false,
        sound: false,
      }),
    ),
  );
  await page.goto("/");
  const desktop = { width: 1440, height: 900 };
  for (const [width, height] of [
    [721, 541],
    [768, 1024],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    for (const button of await page
      .locator("#deck-tabs button, #about-button")
      .all()) {
      const box = await button.boundingBox();
      expect(Math.min(box!.height, box!.width)).toBeGreaterThanOrEqual(44);
    }
  }
  for (const path of windows) {
    await page.setViewportSize(desktop);
    for (const selector of path) {
      await page.locator(selector).click();
      if (selector === detail)
        await expect(page.locator(".card-detail")).toBeVisible();
      if (selector === "#try-card-practice")
        await expect(page.locator(".card-trial")).toBeVisible();
    }
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAccessibleName(/\S/);
    for (const [width, height] of [
      [1440, 900],
      [768, 1024],
      [721, 541],
      [844, 390],
      [390, 844],
      [320, 568],
      [568, 320],
      [320, 300],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => new Promise(requestAnimationFrame));
      const problems = await dialog.evaluate((panel) => {
        const errors: string[] = [];
        if (panel.scrollWidth > panel.clientWidth + 1)
          errors.push("horizontal overflow");
        for (const button of panel.querySelectorAll<HTMLElement>(
          ".close-modal, #card-search, [data-filter]",
        )) {
          const r = button.getBoundingClientRect();
          if (Math.min(r.width, r.height) < 44)
            errors.push(button.outerHTML.slice(0, 80));
        }
        const rect = panel.getBoundingClientRect();
        if (
          rect.top < 0 ||
          rect.bottom > innerHeight + 1 ||
          rect.left < 0 ||
          rect.right > innerWidth + 1
        )
          errors.push("outside viewport");
        return errors;
      });
      expect
        .soft(problems, path.join(" / ") + " at " + width + "x" + height)
        .toEqual([]);
    }
    await dialog.locator(".close-modal").click();
    await expect(dialog).toHaveCount(0);
  }
});
