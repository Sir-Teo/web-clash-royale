import { expect, test, type Page } from "@playwright/test";

const cards = '[data-nav="cards"]';
const detail = '[data-collection="goblin-demolisher"]';
const windows = [
  ["#open-road"],
  ...["#open-inventory","#open-lessons","#open-shop","#hero-picker","#evolution-picker","#tower-picker"]
    .map(button=>["#open-road",button]),
  [".mode-select"],
  [".mode-select", "#choose-practice-opponent"],
  [".mode-select", "#choose-daily-practice"],
  [cards],
  [cards, "#card-filter"],
  [cards, "#deck-codes"],
  [cards, detail],
  [cards, detail, "#try-card-practice"],
  [cards, detail, "#use-card"],
  [cards, detail, "#use-card", "#compare-swap"],
  [cards, detail, "#try-card-practice", "#compare-trial"],
  ['[data-nav="history"]'],
  ["#arena-settings"],
  ["#how-to-play"],
  ["#about-button"],
  ["#friend-button"],
  ["#share-deck"],
];

async function openWindow(page: Page, path: string[]) {
  // A click can finish while the collection still owns the last focusable button.
  for (const selector of path) {
    await page.locator(selector).click();
    if (selector === detail)
      await expect(page.locator(".card-detail")).toBeVisible();
    if (selector === "#try-card-practice")
      await expect(page.locator(".card-trial")).toBeVisible();
    if (selector === "#use-card")
      await expect(page.locator(".swap-preview")).toBeVisible();
  }
}

async function closeWindow(page: Page, path: string[]) {
  const dialog = page.getByRole("dialog");
  for (const opener of [...path].reverse()) {
    await dialog.locator(".close-modal").click();
    if (!["#card-filter", "#try-card-practice", "#use-card", "#compare-swap", "#compare-trial"].includes(opener)) break;
    await expect(page.locator(opener)).toBeFocused();
  }
  await expect(dialog).toHaveCount(0);
}

test("lobby dialogs keep their controls reachable across phone, tablet and desktop sizes", async ({
  page,
}) => {
  test.setTimeout(90000);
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
    await openWindow(page, path);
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
      await page.evaluate(() => new Promise<void>(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ));
      const problems = await dialog.evaluate((panel) => {
        const errors: string[] = [];
        if (panel.scrollWidth > panel.clientWidth + 1)
          errors.push("horizontal overflow");
        for (const button of panel.querySelectorAll<HTMLElement>(
          "button:not(.swap-preview :disabled), input, select, textarea, a[href], summary",
        )) {
          const r = button.getBoundingClientRect();
          if (r.width && r.height && Math.min(r.width, r.height) < 44)
            errors.push(button.outerHTML.slice(0, 80));
        }
        const heading = panel.querySelector<HTMLElement>(".modal-heading")!;
        if (parseFloat(getComputedStyle(panel).scrollPaddingTop) < heading.offsetHeight)
          errors.push("scroll targets can hide beneath the title");
        const rect = panel.getBoundingClientRect();
        if (
          rect.top < 0 ||
          rect.bottom > innerHeight + 1 ||
          rect.left < 0 ||
          rect.right > innerWidth + 1
        )
          errors.push("outside viewport");
        panel.scrollTop = panel.scrollHeight;
        const close = panel.querySelector<HTMLElement>(".close-modal")!;
        const box = close.getBoundingClientRect();
        if (!close.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)))
          errors.push("close control unreachable after scrolling");
        panel.scrollTop = 0;
        return errors;
      });
      expect
        .soft(problems, path.join(" / ") + " at " + width + "x" + height)
        .toEqual([]);
    }
    await closeWindow(page, path);
  }
});

test("every card opens a readable detail window and returns to the same collection", async ({
  page,
}, info) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        music: false,
        sound: false,
      }),
    ),
  );
  await page.setViewportSize(
    info.project.use.hasTouch
      ? { width: 320, height: 568 }
      : { width: 1024, height: 680 },
  );
  await page.goto("/");
  await page.locator('[data-nav="cards"]').click();
  const search = page.locator("#card-search");
  await page.locator("#find-card").click();
  await expect(search).toBeFocused();
  await expect(search).toBeInViewport({ ratio: 1 });
  await search.fill("boss bandit");
  await page.locator('[data-collection="boss-bandit"]').click();
  await expect(page.locator(".ability-info")).toContainText(
    "1 elixir · 2 uses",
  );
  await page.screenshot({ path: info.outputPath("champion-details.jpg"), animations: "disabled" });
  await page.locator("#card-back").click();
  await expect(search).toHaveValue("boss bandit");
  await page.locator("#clear-collection-filters").click();
  await expect(page.locator("#collection-grid .native-card-ready")).toHaveCount(
    124,
    { timeout: 30000 },
  );
  const errors = await page.evaluate(async () => {
    const grid = document.querySelector("#collection-grid")!;
    const issues: string[] = [];
    const cards = Array.from(
      grid.querySelectorAll<HTMLButtonElement>("[data-collection]"),
    );
    for (const card of cards) {
      // Use the normal click handler without scrolling 124 rows into view.
      card.click();
      const id = card.dataset.collection!;
      const dialog = document.querySelector(".modal")!;
      if (
        dialog.querySelector<HTMLElement>(".detail-art")?.dataset.nativeCard !==
        id
      )
        throw new Error(id);
      if (dialog.scrollWidth > dialog.clientWidth + 1)
        issues.push(id + " overflow");
      for (const el of dialog.querySelectorAll<HTMLElement>(
        ".stat-grid b,.stat-grid small,h2,.ability-info strong",
      )) {
        if (el.scrollWidth > el.clientWidth + 1)
          issues.push(id + " " + el.textContent);
      }
      dialog.querySelector<HTMLButtonElement>("#card-back")!.click();
      if (!grid.isConnected) throw new Error(id + " lost collection");
      await new Promise(requestAnimationFrame);
    }
    return issues;
  });
  expect(errors).toEqual([]);
});

test("rotation keeps the focused action reachable across lobby windows", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() =>
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        music: false,
        sound: false,
      }),
    ),
  );
  await page.goto("/");
  const dialog = page.getByRole("dialog");
  for (const path of windows) {
    await page.setViewportSize({ width: 390, height: 844 });
    await openWindow(page, path);
    const action = dialog
      .locator(
        "button:enabled:visible, input:enabled:visible, textarea:enabled:visible, select:enabled:visible, a[href]:visible",
      )
      .last();
    await action.focus();
    for (const [width, height] of [
      [844, 390],
      [320, 568],
    ]) {
      await page.setViewportSize({ width, height });
      await expect
        .poll(
          () =>
            action.evaluate((el) => {
              const box = el.getBoundingClientRect();
              const panel = el.closest(".modal")!;
              const title = panel
                .querySelector(".modal-heading")!
                .getBoundingClientRect();
              return (
                box.top >= title.bottom - 1 &&
                box.bottom <= panel.getBoundingClientRect().bottom + 1 &&
                document.activeElement === el &&
                el.contains(
                  document.elementFromPoint(
                    box.x + box.width / 2,
                    box.y + box.height / 2,
                  ),
                )
              );
            }),
          { message: path.join(" / ") + " at " + width + "x" + height },
        )
        .toBe(true);
    }
    await closeWindow(page, path);
  }
});
