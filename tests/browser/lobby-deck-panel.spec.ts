import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  CARD_MAP,
  PRESETS,
  STARTER_DECK,
  type CardId,
} from "../../src/game/cards";
import sharp from "sharp";

const portrait = { width: 320, height: 568 };
const short = { width: 320, height: 300 };
const narrowLandscape = { width: 568, height: 320 };
const landscape = { width: 844, height: 390 };
const beforeStrip = { width: 445, height: 320 };
const atStrip = { width: 446, height: 320 };
const key = "browser-royale.profile.v1";
const panel = (page: Page) => page.locator(".deck-panel");
const cards = (page: Page) => page.locator("#deck-preview [data-card-info]");
const savedProfile = (page: Page) =>
  page.evaluate((key) => localStorage.getItem(key), key);

async function settled(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

async function resize(page: Page, size: { width: number; height: number }) {
  await page.setViewportSize(size);
  await expect
    .poll(() =>
      page.evaluate(
        ({ width, height }) =>
          matchMedia(`(width: ${width}px) and (height: ${height}px)`).matches,
        size,
      ),
    )
    .toBe(true);
  await settled(page);
}

const visibleAboveNav = (control: Locator) =>
  control.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const nav = document.querySelector(".primary-nav")!;
    const bottom =
      getComputedStyle(nav).position === "fixed"
        ? nav.getBoundingClientRect().top
        : document.documentElement.clientHeight;
    return (
      box.top >= 0 &&
      box.bottom <= bottom &&
      element.contains(
        document.elementFromPoint(
          box.x + box.width / 2,
          box.y + box.height / 2,
        ),
      )
    );
  });

async function activate(page: Page, control: Locator, touch: boolean) {
  await expect.poll(() => visibleAboveNav(control)).toBe(true);
  const box = (await control.boundingBox())!;
  const point = [box.x + box.width / 2, box.y + box.height / 2] as const;
  if (touch) await page.touchscreen.tap(...point);
  else await page.mouse.click(...point);
}

async function scrollToPanel(page: Page) {
  await panel(page).evaluate((element) =>
    element.scrollIntoView({ block: "start" }),
  );
  await settled(page);
}

test.use({ serviceWorkers: "block", reducedMotion: "reduce" });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(
    ({ key, decks }) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          sound: false,
          music: false,
          decks,
          deck: decks[0],
          activeDeck: 0,
        }),
      );
    },
    { key, decks: [[...STARTER_DECK], PRESETS[1].deck, PRESETS[2].deck] },
  );
  await page.setViewportSize(portrait);
  await page.goto("/");
  await expect(page.locator("#deck-preview .native-card-ready")).toHaveCount(
    8,
    { timeout: 30000 },
  );
  await page.evaluate(() => document.fonts.ready);
});

test("the compact lobby deck keeps readable controls and undistorted artwork", async ({
  page,
}, info) => {
  const layouts = [];
  for (const size of [
    portrait,
    narrowLandscape,
    landscape,
    { width: 721, height: 390 },
    beforeStrip,
    atStrip,
    short,
  ]) {
    await resize(page, size);
    await scrollToPanel(page);
    const layout = await panel(page).evaluate((element) => {
      const rect = (selector: string) =>
        element.querySelector(selector)!.getBoundingClientRect();
      const bounds = element.getBoundingClientRect();
      const nav = document.querySelector(".primary-nav")!;
      const cutoff =
        getComputedStyle(nav).position === "fixed"
          ? nav.getBoundingClientRect().top
          : document.documentElement.clientHeight;
      const buttons = [...element.querySelectorAll("button")].map((button) => {
        const { width, height, bottom, left, right, y } =
          button.getBoundingClientRect();
        return { width, height, bottom, left, right, y };
      });
      const art = [
        ...element.querySelectorAll<SVGSVGElement>(".native-card-art > svg"),
      ].map((svg) => {
        const { a, b, c, d } = svg.getScreenCTM()!;
        return Math.hypot(a, b) / Math.hypot(c, d);
      });
      const preset = rect(".deck-tabs > span");
      const selector = rect("[data-deck]");
      return {
        panel: { height: bounds.height, width: bounds.width, y: bounds.y },
        cutoff,
        buttons,
        art,
        columns: getComputedStyle(
          element.querySelector(".deck-grid")!,
        ).gridTemplateColumns.split(" ").length,
        presetSharesRow:
          preset.top >= selector.top && preset.bottom <= selector.bottom,
        deckNameSize: parseFloat(
          getComputedStyle(element.querySelector(".deck-tabs > span")!)
            .fontSize,
        ),
        summarySize: parseFloat(
          getComputedStyle(element.querySelector(".deck-summary")!).fontSize,
        ),
        actionHeight:
          Math.max(rect("#edit-deck").bottom, rect("#share-deck").bottom) -
          Math.min(rect("#edit-deck").top, rect("#share-deck").top),
        overflow:
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      };
    });
    const name = `${size.width}x${size.height}`;
    layouts.push({ size, ...layout });
    if (size === portrait || size === narrowLandscape || size === landscape)
      await page.screenshot({
        path: info.outputPath(`deck-panel-${name}.png`),
        animations: "disabled",
      });
    expect.soft(layout.overflow, name).toBe(0);
    expect.soft(layout.summarySize, name).toBeGreaterThanOrEqual(11);
    expect.soft(layout.deckNameSize, name).toBeGreaterThanOrEqual(11);
    expect.soft(layout.actionHeight, name).toBeLessThanOrEqual(44);
    const strip = size === narrowLandscape || size === atStrip;
    expect.soft(layout.columns, name).toBe(strip ? 8 : 4);
    if (strip) expect.soft(layout.presetSharesRow, name).toBe(true);
    expect.soft(layout.art, name).toHaveLength(8);
    for (const ratio of layout.art) expect.soft(ratio, name).toBeCloseTo(1, 4);
    for (const button of layout.buttons) {
      expect
        .soft(Math.min(button.width, button.height), name)
        .toBeGreaterThanOrEqual(44);
      expect.soft(button.left, name).toBeGreaterThanOrEqual(0);
      expect.soft(button.right, name).toBeLessThanOrEqual(size.width);
    }
    if (size === short || size === beforeStrip) {
      const share = page.locator("#share-deck");
      await share.evaluate((element) =>
        element.scrollIntoView({ block: "nearest" }),
      );
      await expect
        .poll(() => visibleAboveNav(share), { message: name })
        .toBe(true);
    } else {
      expect
        .soft(layout.panel.y + layout.panel.height, name)
        .toBeLessThanOrEqual(layout.cutoff - 8);
    }
  }
  await info.attach("deck-panel-layouts", {
    body: JSON.stringify(layouts, null, 2),
    contentType: "application/json",
  });
});

test("lobby deck dialogs restore the actual opener and clear the navigation after rotation", async ({
  page,
}, info) => {
  const touch = Boolean(info.project.use.hasTouch);
  const dialog = page.getByRole("dialog");
  const card = cards(page).last();
  const id = (await card.getAttribute("data-card-info")) as CardId;
  const saved = await savedProfile(page);
  await resize(page, landscape);
  await card.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await activate(page, card, touch);
  await expect(dialog).toHaveAccessibleName(CARD_MAP[id].name);
  await dialog.getByRole("button", { name: "Open deck builder" }).click();
  await expect(dialog).toHaveAccessibleName("Build your winning eight");
  await resize(page, short);
  await page.keyboard.press("Escape");
  await expect.soft(card).toBeFocused();
  await expect.soft.poll(() => visibleAboveNav(card)).toBe(true);

  for (const [selector, name] of [
    ["#edit-deck", "Build your winning eight"],
    ["#share-deck", "Battle deck 1 code"],
  ] as const) {
    const opener = page.locator(selector);
    await opener.evaluate((element) =>
      element.scrollIntoView({ block: "center" }),
    );
    await activate(page, opener, touch);
    await expect(dialog).toHaveAccessibleName(name);
    await resize(page, landscape);
    await resize(page, portrait);
    await page.keyboard.press("Escape");
    await expect.soft(opener).toBeFocused();
    await expect.soft.poll(() => visibleAboveNav(opener)).toBe(true);
  }
  const share = page.locator("#share-deck");
  await page.mouse.move(0, 0);
  const capture = async (label: string) => {
    await scrollToPanel(page);
    const png = await panel(page).screenshot({
      path: info.outputPath(`deck-panel-portrait-${label}.png`),
      animations: "disabled",
    });
    return sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  };
  const before = await capture("before");
  await share.press("Enter");
  await expect(dialog).toHaveAccessibleName("Battle deck 1 code");
  await resize(page, landscape);
  await resize(page, portrait);
  await page.keyboard.press("Escape");
  await expect(share).toBeFocused();
  await expect.poll(() => visibleAboveNav(share)).toBe(true);
  const after = await capture("after");
  expect(after.info).toEqual(before.info);
  expect(after.data.equals(before.data)).toBe(true);
  expect(await savedProfile(page)).toBe(saved);
});

test("saved deck selectors retain their nodes and expose the active deck", async ({
  page,
}) => {
  const slots = page.getByRole("group", { name: "Saved battle decks" });
  const first = slots.getByRole("button", {
    name: "Battle deck 1",
    pressed: true,
  });
  const second = slots.getByRole("button", { name: "Battle deck 2" });
  const original = await second.elementHandle();
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await second.press("Enter");
  await expect(second).toBeFocused();
  await expect(second).toHaveAttribute("aria-pressed", "true");
  await expect(slots.getByRole("button", { pressed: true })).toHaveCount(1);
  expect(
    await original!.evaluate((element) => element === document.activeElement),
  ).toBe(true);
  await expect(cards(page).first()).toHaveAttribute(
    "data-card-info",
    PRESETS[1].deck[0],
  );
  expect(JSON.parse((await savedProfile(page))!)).toMatchObject({
    activeDeck: 1,
    deck: PRESETS[1].deck,
  });
  const art = await cards(page).first().locator("svg").elementHandle();
  await second.press("Enter");
  expect(await art!.evaluate((element) => element.isConnected)).toBe(true);
});
