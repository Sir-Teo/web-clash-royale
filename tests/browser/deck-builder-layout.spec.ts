import { expect, test, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import { CARDS, STARTER_DECK } from "../../src/game/cards";

const short = { width: 320, height: 300 };
const portrait = { width: 320, height: 568 };
const narrowLandscape = { width: 568, height: 320 };
const landscape = { width: 844, height: 390 };
const key = "browser-royale.profile.v1";
const dialog = (page: Page) =>
  page.getByRole("dialog", { name: "Build your winning eight" });
const slots = (page: Page) => dialog(page).locator("[data-edit-slot]");

async function resize(page: Page, size: { width: number; height: number }) {
  await page.setViewportSize(size);
  await page.waitForFunction(
    ({ width, height }) =>
      matchMedia(`(width: ${width}px) and (height: ${height}px)`).matches,
    size,
  );
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

function unobscured(control: Locator) {
  return control.evaluate((element) => {
    const panel = element.closest(".modal")!;
    const footer = panel.querySelector(".builder-footer")!;
    const box = element.getBoundingClientRect();
    const bounds = panel.getBoundingClientRect();
    const top = Math.max(0, bounds.top);
    const bottom = Math.min(
      bounds.bottom,
      footer.contains(element)
        ? document.documentElement.clientHeight
        : footer.getBoundingClientRect().top,
    );
    return (
      box.top >= top &&
      box.bottom <= bottom &&
      element.contains(
        document.elementFromPoint(
          box.x + box.width / 2,
          box.y + box.height / 2,
        ),
      )
    );
  });
}

test.use({ serviceWorkers: "block", reducedMotion: "reduce" });
test.beforeEach(async ({ page }) => {
  await page.setViewportSize(short);
  await page.addInitScript(
    ({ key, deck }) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          sound: false,
          music: false,
          deck,
        }),
      ),
    { key, deck: ["elite-barbarians", ...STARTER_DECK.slice(1)] },
  );
  await page.goto("/");
  await page.locator('[data-nav="cards"]').press("Enter");
  await expect(slots(page).and(page.locator(".native-card-ready"))).toHaveCount(
    8,
    { timeout: 30000 },
  );
  await page.evaluate(() => document.fonts.ready);
});

test("the compact builder shows its deck and Done before scrolling", async ({
  page,
}, info) => {
  const layouts = [];
  for (const size of [short, portrait, narrowLandscape, landscape]) {
    await resize(page, size);
    const view = dialog(page);
    const layout = await view.evaluate((element) => {
      const rect = (selector: string) =>
        element.querySelector(selector)!.getBoundingClientRect();
      const bounds = element.getBoundingClientRect();
      const outline = rect(".builder-deck");
      const footer = rect(".builder-footer");
      return {
        scroll: element.scrollTop,
        overflow: element.scrollWidth - element.clientWidth,
        closeHeight: rect(".close-modal").height,
        doneHeight: rect("#deck-done").height,
        hintSize: parseFloat(
          getComputedStyle(element.querySelector("#builder-hint")!).fontSize,
        ),
        deckBottom: outline.bottom,
        footerTop: footer.top,
        footerHeight: footer.height,
        doneBottom: rect("#deck-done").bottom,
        panelBottom: bounds.bottom,
        buttons: [...element.querySelectorAll("[data-edit-slot]")].map(
          (slot) => {
            const box = slot.getBoundingClientRect();
            const svg = slot.querySelector("svg")!;
            const { a, b, c, d } = svg.getScreenCTM()!;
            return {
              width: box.width,
              height: box.height,
              artScale: Math.hypot(a, b) / Math.hypot(c, d),
            };
          },
        ),
      };
    });
    const name = `${size.width}x${size.height}`;
    layouts.push({ size, ...layout });
    await page.screenshot({
      path: info.outputPath(`builder-${name}.png`),
      animations: "disabled",
    });
    expect.soft(layout.scroll, name).toBe(0);
    expect.soft(layout.overflow, name).toBe(0);
    expect.soft(layout.closeHeight, name).toBeGreaterThanOrEqual(44);
    expect.soft(layout.doneHeight, name).toBeGreaterThanOrEqual(44);
    expect.soft(layout.hintSize, name).toBeGreaterThanOrEqual(11);
    expect
      .soft(layout.deckBottom, name)
      .toBeLessThanOrEqual(layout.footerTop - 5);
    expect
      .soft(layout.doneBottom, name)
      .toBeLessThanOrEqual(layout.panelBottom - 4);
    for (const button of layout.buttons) {
      expect
        .soft(Math.min(button.width, button.height), name)
        .toBeGreaterThanOrEqual(44);
      expect.soft(button.artScale, name).toBeCloseTo(1, 4);
    }
    expect.soft(await unobscured(view.locator("#deck-done")), name).toBe(true);
    expect.soft(await unobscured(slots(page).last()), name).toBe(true);

    if (size === short) {
      const first = slots(page).first();
      await first.press("Enter");
      await expect(first).toHaveAttribute("aria-pressed", "true");
      const clearance = await first.evaluate((element) => {
        const heading = element.closest(".modal")!.querySelector("h2")!;
        const style = getComputedStyle(element);
        const outline =
          parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
        return (
          element.getBoundingClientRect().top -
          outline -
          heading.getBoundingClientRect().bottom
        );
      });
      expect(clearance).toBeGreaterThanOrEqual(0);
      expect(await unobscured(first)).toBe(true);
      await page.screenshot({
        path: info.outputPath("builder-320x300-selected.png"),
        animations: "disabled",
      });
      await first.press("Enter");
      await expect(first).toHaveAttribute("aria-pressed", "false");
    }

    for (const selector of [
      "#deck-codes",
      "#card-search",
      '[data-filter="building"]',
      "#collection-cost",
      "#collection-order",
    ]) {
      const control = view.locator(selector);
      if (selector === "#card-search") await page.keyboard.press("Tab");
      else await control.evaluate((element: HTMLElement) => element.focus());
      await expect(control).toBeFocused();
      const box = (await control.boundingBox())!;
      expect
        .soft(box.height, `${name}: ${selector}`)
        .toBeGreaterThanOrEqual(44);
      await expect.soft
        .poll(() => unobscured(control), { message: `${name}: ${selector}` })
        .toBe(true);
      if (size === short && selector === "#card-search") {
        const searchBounds = await control.evaluate((element) => {
          const label = element.closest("label")!;
          const { bottom } = element.getBoundingClientRect();
          const footer = element
            .closest(".modal")!
            .querySelector(".builder-footer")!;
          const style = getComputedStyle(label);
          const outline =
            parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
          return {
            bottom,
            outlineBottom: label.getBoundingClientRect().bottom + outline,
            footerTop: footer.getBoundingClientRect().top,
          };
        });
        expect
          .soft(searchBounds.outlineBottom)
          .toBeLessThanOrEqual(searchBounds.footerTop);
        await info.attach("short-search-focus", {
          body: JSON.stringify(searchBounds),
          contentType: "application/json",
        });
        await page.screenshot({
          path: info.outputPath("builder-320x300-search.png"),
          animations: "disabled",
        });
      }
    }
    await view.locator(".close-modal").evaluate((element: HTMLElement) => {
      element.focus({ preventScroll: true });
      element.closest(".modal")!.scrollTop = 0;
    });
  }
  await info.attach("builder-layouts", {
    body: JSON.stringify(layouts, null, 2),
    contentType: "application/json",
  });
  const done = dialog(page).locator("#deck-done");
  await expect.poll(() => unobscured(done)).toBe(true);
  const { x, y, width, height } = (await done.boundingBox())!;
  if (info.project.use.hasTouch)
    await page.touchscreen.tap(x + width / 2, y + height / 2);
  else await page.mouse.click(x + width / 2, y + height / 2);
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator('[data-nav="cards"]')).toBeFocused();
});

test("toggling replacement keeps filters, native cards and the original builder pixels", async ({
  page,
}, info) => {
  await resize(page, narrowLandscape);
  const view = dialog(page);
  const slot = slots(page).first();
  const select = view.locator("#collection-order");
  await select.selectOption("rarity");
  const card = view.locator('[data-collection="freeze"]');
  await expect(view.locator("[data-collection].native-card-ready")).toHaveCount(
    CARDS.length,
  );
  const original = {
    grid: await view.locator("#collection-grid").elementHandle(),
    slot: await slot.locator("svg").elementHandle(),
  };
  const art = await view
    .locator("#collection-grid")
    .evaluateHandle((grid) =>
      Array.from(
        grid.querySelectorAll("[data-collection] .native-card-art svg"),
      ),
    );
  const capture = async (label: string) =>
    sharp(
      await view.screenshot({
        path: info.outputPath(`builder-replacement-${label}.png`),
        animations: "disabled",
        style:
          ".modal-backdrop { background: #0b1521 !important; backdrop-filter: none !important; }",
      }),
    )
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
  await page.mouse.move(0, 0);
  await slot.focus();
  await view.evaluate((element) => (element.scrollTop = 0));
  const before = await capture("before");
  const saved = await page.evaluate((key) => localStorage.getItem(key), key);
  const footer = view.locator(".builder-footer");
  const footerHeight = (await footer.boundingBox())!.height;
  for (let i = 0; i < 2; i++) {
    await slot.press("Enter");
    await expect(slot).toBeFocused();
    await expect(slot).toHaveAttribute("aria-pressed", "true");
    await expect(view.locator("#deck-move-later")).toBeEnabled();
    await expect(view.locator("#builder-hint")).toContainText(
      "Elite Barbarians",
    );
    await expect(view.locator("#collection-grid")).toHaveAttribute(
      "data-collection-mode",
      "replace",
    );
    expect((await footer.boundingBox())!.height).toBe(footerHeight);
    const last = slots(page).last();
    await last.press("Enter");
    await expect(last).toBeFocused();
    await expect(last).toHaveAttribute("aria-pressed", "true");
    await expect(slot).toHaveAttribute("aria-pressed", "false");
    await expect(view.locator("#deck-move-later")).toBeDisabled();
    await expect(view.locator("#deck-move-earlier")).toBeEnabled();
    await last.press("Enter");
    await expect(last).toHaveAttribute("aria-pressed", "false");
    await expect(view.locator("#collection-grid")).toHaveAttribute(
      "data-collection-mode",
      "inspect",
    );
  }
  await expect(select).toHaveValue("rarity");
  await expect(view.locator("[data-collection]")).toHaveCount(CARDS.length);
  expect(
    await art.evaluate((svgs) => svgs.filter((svg) => svg.isConnected).length),
  ).toBe(CARDS.length);
  for (const [label, node] of Object.entries(original))
    expect
      .soft(await node!.evaluate((element) => element.isConnected), label)
      .toBe(true);
  expect.soft(await view.evaluate((element) => element.scrollTop)).toBe(0);
  await slot.focus();
  const after = await capture("after");
  expect(after.info).toEqual(before.info);
  expect(after.data.equals(before.data)).toBe(true);
  await card.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Freeze", exact: true }),
  ).toBeVisible();
  await resize(page, short);
  await page.getByRole("button", { name: "Back to collection" }).press("Enter");
  await expect(card).toBeFocused();
  await expect.poll(() => unobscured(card)).toBe(true);
  await expect.poll(() => unobscured(view.locator("#deck-done"))).toBe(true);
  await expect(select).toHaveValue("rarity");
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
    saved,
  );
});

test("changing the solo tower keeps the active edit, filters, scroll, and undo history", async ({ page }) => {
  await resize(page, portrait);
  const tower = page.locator("#builder-tower");
  await expect(tower).toContainText("Tower Princess");
  await expect(tower).toContainText("Lv. 11");
  await page.locator('[data-builder-deck="1"]').click();
  await slots(page).nth(3).click();
  await page.locator("#card-search").fill("giant");
  await tower.scrollIntoViewIfNeeded();
  const before = await dialog(page).evaluate(view => view.scrollTop);
  const original = await dialog(page).elementHandle();
  await tower.click();
  await page.locator("#opponent-tower").selectOption("chef");
  await page.locator('[data-tower="duchess"]').click();
  await expect(tower).toBeFocused();
  await expect(tower).toContainText("Dagger Duchess");
  await expect(tower).toContainText("Lv. 11");
  expect(await original!.evaluate(node => node.isConnected)).toBe(true);
  expect(await dialog(page).evaluate(view => view.scrollTop)).toBe(before);
  await expect(page.locator("#card-search")).toHaveValue("giant");
  await expect(slots(page).nth(3)).toHaveAttribute("aria-pressed", "true");
  await tower.click();
  await expect(page.locator("#opponent-tower")).toHaveValue("chef");
  await resize(page, narrowLandscape);
  await page.keyboard.press("Escape");
  await expect(tower).toBeFocused();
  await expect.poll(() => unobscured(tower)).toBe(true);
  await page.locator("#deck-undo").click();
  await expect(page.locator('[data-builder-deck="0"]')).toHaveAttribute("aria-pressed", "true");
  await expect(tower).toContainText("Dagger Duchess");
  await tower.click();
  await page.locator(".close-modal").click();
  await expect(tower).toBeFocused();
  await page.locator("#deck-done").click();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).towerTroop, key)).toBe("duchess");
});

test("long equipped names stay readable above the footer when the deck rotates", async ({ page }) => {
  for (const [kind,id] of [["hero","barbarian-barrel"], ["evolution","elite-barbarians"]]) {
    await resize(page, portrait);
    const button = page.locator("#builder-" + kind);
    await button.click();
    await resize(page, narrowLandscape);
    await page.locator(`[data-${kind}="${id}"]`).click();
    await expect(button).toBeFocused();
    await expect.poll(() => unobscured(button)).toBe(true);
    await expect(button).toContainText(kind === "hero" ? "Outside deck" : "0/6 · Practice");
  }
  for (const size of [portrait, short, narrowLandscape, landscape]) {
    await resize(page, size);
    const errors = await dialog(page).evaluate(panel => {
      const bad = panel.scrollWidth > panel.clientWidth + 1 ? ["panel"] : [];
      for (const button of panel.querySelectorAll<HTMLButtonElement>(".builder-top button")) {
        if (button.scrollWidth > button.clientWidth + 1 || button.offsetHeight < 44) bad.push(button.id);
      }
      return bad;
    });
    expect(errors).toEqual([]);
  }
});
