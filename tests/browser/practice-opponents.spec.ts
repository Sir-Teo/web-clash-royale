import { CURRENT_RULES } from "../../src/game/match-pacing";
import { test, expect, type Page, type Locator } from "@playwright/test";
import sharp from "sharp";
import {
  CARD_MAP,
  PRESETS,
  STARTER_DECK,
  type CardId,
} from "../../src/game/cards";
import { SOLO_OPPONENTS } from "../../src/game/opponents";
import { expectedCards } from "./native-assets";

const key = "browser-royale.profile.v1";
const initial = {
  version: 1,
  name: "Practice Captain",
  gold: 4567,
  trophies: 321,
  best: 400,
  wins: 4,
  battles: 12,
  crowns: 15,
  chests: ["gold"],
  sound: false,
  music: false,
  seenTutorial: true,
  deck: PRESETS[2].deck,
  decks: [STARTER_DECK, PRESETS[1].deck, PRESETS[2].deck],
  activeDeck: 2,
  history: [],
};
const state = (page: Page) =>
  page.evaluate(() => (window as any).__arena?.state);
const saved = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const deck = (root: Locator) =>
  root
    .locator("[data-practice-card]")
    .evaluateAll((cards) =>
      cards.map((card) => (card as HTMLElement).dataset.nativeCard),
    );
const choose = (page: Page) =>
  page.getByRole("combobox", { name: "Practice opponent", exact: true });
const chooseDeck = (page: Page) =>
  page.getByRole("combobox", { name: "Your practice deck", exact: true });
async function resizePractice(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.waitForFunction(
    ({ width, height }) =>
      matchMedia(`(width: ${width}px) and (height: ${height}px)`).matches,
    { width, height },
  );
  await page.evaluate(
    () =>
      new Promise<void>((ready) =>
        requestAnimationFrame(() => requestAnimationFrame(() => ready())),
      ),
  );
}
async function activatePracticeControl(
  page: Page,
  target: Locator,
  touch: boolean,
) {
  const { x, y, width, height } = (await target.boundingBox())!;
  if (touch) await page.touchscreen.tap(x + width / 2, y + height / 2);
  else await page.mouse.click(x + width / 2, y + height / 2);
}
async function open(page: Page) {
  await page.locator(".mode-select").click();
  await page
    .getByRole("button", { name: "Choose a practice opponent", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Choose a practice opponent",
      exact: true,
    }),
  ).toBeVisible();
}
async function finish(page: Page) {
  await page.getByRole("button", { name: "Pause battle", exact: true }).click();
  await page.getByRole("button", { name: "Leave battle", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Practice again", exact: true }),
  ).toBeVisible({ timeout: 20000 });
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(
    ({ key, initial }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(initial));
    },
    { key, initial },
  );
  await page.goto("/");
  await expect
    .poll(async () => (await state(page))?.loadedCards, { timeout: 60000 })
    .toBe(expectedCards);
});

test("compact practice setup keeps the opponent search and match actions on the first screen", async ({
  page,
}, info) => {
  const touch = !!info.project.use.hasTouch;
  const layouts = [];
  await page.emulateMedia({ reducedMotion: "reduce" });
  await resizePractice(page, 320, 300);
  await open(page);
  await page.evaluate(() => document.fonts.ready);
  const panel = page.getByRole("dialog");
  const search = panel.getByRole("searchbox", { name: "Find a matchup" });
  const count = panel.locator("#practice-search-count");
  const start = panel.getByRole("button", { name: "Start practice" });
  const clear = panel.getByRole("button", {
    name: "Clear search",
    exact: true,
  });
  const readLayout = () =>
    panel.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const footer = element.querySelector<HTMLElement>(
        ".practice-footer, .match-details-actions",
      )!;
      const read = (selector: string) => {
        const target = element.querySelector<HTMLElement>(selector)!;
        const rect = target.getBoundingClientRect();
        const style = getComputedStyle(target);
        const outline =
          style.outlineStyle === "none"
            ? 0
            : parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
        return {
          width: rect.width,
          height: rect.height,
          top: rect.top,
          bottom: rect.bottom,
          clearance:
            (footer.contains(target)
              ? box.bottom
              : footer.getBoundingClientRect().top) -
            rect.bottom -
            outline,
          hit: target.contains(
            document.elementFromPoint(
              rect.x + rect.width / 2,
              rect.y + rect.height / 2,
            ),
          ),
        };
      };
      return {
        scroll: element.scrollTop,
        overflow: element.scrollWidth - element.clientWidth,
        panelTop: box.top,
        panelBottom: box.bottom,
        close: read(".close-modal"),
        search: read("#practice-search"),
        count: read("#practice-search-count"),
        clear: read("#clear-practice-search"),
        opponent: read("#practice-opponent"),
        pace: read("#practice-pace"),
        speed: read("#practice-speed"),
        back: read("#practice-back"),
        start: read("#start-practice"),
      };
    });
  for (const [width, height] of [
    [320, 300],
    [320, 568],
    [519, 320],
    [520, 320],
    [568, 320],
    [844, 390],
  ]) {
    await resizePractice(page, width, height);
    const label = `${width}x${height}`;
    const layout = await readLayout();
    layouts.push({ label, ...layout });
    expect.soft(layout.scroll, label).toBe(0);
    expect.soft(layout.overflow, label).toBe(0);
    for (const target of [
      layout.close,
      layout.search,
      layout.opponent,
      layout.back,
      layout.start,
    ]) {
      expect.soft(target.hit, label).toBe(true);
      expect
        .soft(Math.min(target.width, target.height), label)
        .toBeGreaterThanOrEqual(44);
      expect.soft(target.clearance, label).toBeGreaterThanOrEqual(4);
    }
    expect.soft(layout.count.clearance, label).toBeGreaterThanOrEqual(4);
    if (width >= 520) {
      expect.soft(layout.opponent.top, label).toBe(layout.search.top);
      expect.soft(layout.pace.top, label).toBe(layout.speed.top);
      for (const control of [layout.pace, layout.speed]) {
        expect.soft(control.height, label).toBeGreaterThanOrEqual(44);
        expect.soft(control.clearance, label).toBeGreaterThanOrEqual(4);
        expect.soft(control.hit, label).toBe(true);
      }
    } else {
      expect
        .soft(layout.opponent.top, label)
        .toBeGreaterThan(layout.search.bottom);
    }
    await page.screenshot({
      path: info.outputPath(`practice-setup-${label}.png`),
      animations: "disabled",
    });
  }
  await info.attach("practice-first-fold", {
    body: JSON.stringify(layouts, null, 2),
    contentType: "application/json",
  });
  await resizePractice(page, 320, 300);
  await page.keyboard.press("Tab");
  await expect(search).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(choose(page)).toBeFocused();
  expect
    .soft((await readLayout()).opponent.clearance)
    .toBeGreaterThanOrEqual(0);
  await page.keyboard.press("Shift+Tab");
  await expect(search).toBeFocused();
  await search.fill("no matching card trial");
  await expect(count).toContainText("No opponents match");
  await expect(start).toBeDisabled();
  const empty = await readLayout();
  expect.soft(empty.search.clearance).toBeGreaterThanOrEqual(4);
  expect.soft(empty.count.clearance).toBeGreaterThanOrEqual(4);
  expect.soft(empty.clear.hit).toBe(true);
  expect.soft(empty.clear.height).toBeGreaterThanOrEqual(44);
  expect.soft(empty.start.hit).toBe(true);
  await info.attach("practice-no-match", {
    body: JSON.stringify(empty),
    contentType: "application/json",
  });
  await page.screenshot({
    path: info.outputPath("practice-setup-no-match.png"),
    animations: "disabled",
  });
  await activatePracticeControl(page, clear, touch);
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  await expect(start).toBeEnabled();
  const options = await choose(page).locator("option").elementHandles();
  await choose(page).selectOption("8");
  expect(
    await page.evaluate(
      (nodes) => nodes.every((node) => node.isConnected),
      options,
    ),
  ).toBe(true);
  await resizePractice(page, 520, 320);
  await panel
    .getByRole("combobox", { name: "Practice pace" })
    .selectOption("double");
  await panel
    .getByRole("combobox", { name: "Practice speed" })
    .selectOption("2");
  await resizePractice(page, 320, 300);
  await expect(start).toBeEnabled();
  await activatePracticeControl(page, start, touch);
  await expect(page.locator(".competitor.enemy b")).toHaveText(
    SOLO_OPPONENTS[8].name,
  );
  await expect(page.locator(".competitor.enemy div > span")).toContainText(
    "Double elixir",
  );
  expect(await state(page)).toMatchObject({
    enemyDeck: SOLO_OPPONENTS[8].deck,
    speed: 2,
  });
});

test("previews curated and saved opponent decks and returns from card inspection with the same selection", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const before = await saved(page);
  await open(page);
  await expect(chooseDeck(page)).toHaveValue(String(before.activeDeck));
  await expect(chooseDeck(page).locator("option")).toHaveCount(
    3 + SOLO_OPPONENTS.length,
  );
  for (let slot = 0; slot < before.decks.length; slot++) {
    await chooseDeck(page).focus();
    await chooseDeck(page).selectOption(String(slot));
    await expect(chooseDeck(page)).toBeFocused();
    expect(await deck(page.locator('[data-practice-side="yours"]'))).toEqual(
      before.decks[slot],
    );
    const average =
      before.decks[slot].reduce(
        (sum: number, id: CardId) => sum + CARD_MAP[id].cost,
        0,
      ) / 8;
    await expect(
      page.locator('[data-practice-side="yours"] .match-deck-heading > span'),
    ).toContainText(`${average.toFixed(1)} average`);
  }
  await chooseDeck(page).selectOption("0");
  await expect(choose(page).locator("option")).toHaveCount(
    SOLO_OPPONENTS.length + before.decks.length,
  );
  await expect(choose(page).locator("optgroup")).toHaveCount(2);
  await choose(page).focus();
  for (const [index, opponent] of SOLO_OPPONENTS.entries()) {
    await choose(page).selectOption(String(index));
    await expect(choose(page)).toBeFocused();
    await expect(
      page.locator('[data-practice-side="opponent"] .match-deck-heading p'),
    ).toHaveText(opponent.name);
    expect(await deck(page.locator('[data-practice-side="opponent"]'))).toEqual(
      opponent.deck,
    );
    expect(await deck(page.locator('[data-practice-side="yours"]'))).toEqual(
      before.decks[0],
    );
    // Mirror costs one more than whichever other card was played last.
    const prices = opponent.deck.filter(id => id !== "mirror").map(id => CARD_MAP[id].cost);
    const total = prices.reduce((sum, price) => sum + price, 0);
    const expectedAverage = opponent.deck.some(id => id === "mirror")
      ? [Math.min(...prices), Math.max(...prices)].map(price => ((total + price + 1) / 8).toFixed(1)).join("–")
      : (total / 8).toFixed(1);
    await expect(
      page.locator(
        '[data-practice-side="opponent"] .match-deck-heading > span',
      ),
    ).toContainText(`${expectedAverage} average`);
  }
  for (const [slot, expected] of before.decks.entries()) {
    await choose(page).selectOption(String(SOLO_OPPONENTS.length + slot));
    await expect(choose(page)).toBeFocused();
    await expect(
      page.locator('[data-practice-side="opponent"] .match-deck-heading p'),
    ).toHaveText(`Battle deck ${slot + 1}`);
    expect(await deck(page.locator('[data-practice-side="opponent"]'))).toEqual(
      expected,
    );
    expect(await deck(page.locator('[data-practice-side="yours"]'))).toEqual(
      before.decks[0],
    );
  }
  await choose(page).selectOption("8");
  await page.screenshot({
    path: info.outputPath("practice-opponent-picker.png"),
    animations: "disabled",
  });
  for (const side of ["yours", "opponent"]) {
    const card = page.locator(`[data-practice-card="${side}-0"]`);
    const id = (await card.getAttribute("data-native-card")) as CardId;
    await card.scrollIntoViewIfNeeded();
    const scroll = await page
      .getByRole("dialog")
      .evaluate((element) => element.scrollTop);
    await card.click();
    await expect(
      page.getByRole("heading", { name: CARD_MAP[id].name, exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Back to practice decks", exact: true })
      .click();
    await expect(card).toBeFocused();
    await expect(choose(page)).toHaveValue("8");
    await expect(chooseDeck(page)).toHaveValue("0");
    expect(
      await page.getByRole("dialog").evaluate((element) => element.scrollTop),
    ).toBeCloseTo(scroll, 0);
  }
  await page
    .getByRole("button", { name: "Back to battle modes", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Choose a practice opponent",
      exact: true,
    }),
  ).toBeFocused();
  await page
    .getByRole("button", { name: "Choose a practice opponent", exact: true })
    .click();
  await expect(choose(page)).toHaveValue("8");
  await expect(chooseDeck(page)).toHaveValue("0");
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await expect(page.locator(".mode-select")).toBeFocused();
  expect(await saved(page)).toEqual(before);
  expect(errors).toEqual([]);
});

test("returning from an opponent card after rotation keeps the selected matchup and card in view", async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await resizePractice(page, 844, 390);
  const before = await saved(page);
  await open(page);
  await chooseDeck(page).selectOption("0");
  const query = SOLO_OPPONENTS[8].name;
  await page.locator("#practice-search").fill(query);
  await choose(page).selectOption("8");
  const card = page.locator('[data-practice-card="opponent-7"]');
  const panel = page.getByRole("dialog", {
    name: "Choose a practice opponent",
  });
  await panel.evaluate((element) => (element.scrollTop = element.scrollHeight));
  await card.focus();
  await page.mouse.move(0, 0);
  await page.keyboard.press("Shift");
  const art = await panel
    .locator("[data-practice-card] .native-card-art svg")
    .elementHandles();
  expect(art).toHaveLength(16);
  const readGeometry = () =>
    panel.evaluate((element) => ({
      scroll: element.scrollTop,
      box: element.getBoundingClientRect().toJSON(),
      cards: Array.from(
        element.querySelectorAll("[data-practice-card] .native-card-art svg"),
        (svg) => svg.getBoundingClientRect().toJSON(),
      ),
    }));
  const geometry = await readGeometry();
  const backdrop = await page.addStyleTag({
    content: `
      .modal-backdrop { background: #101d2d; backdrop-filter: none; }
      .modal { transform: translateZ(0); }
    `,
  });
  const capture = async (label: string) => {
    // Native SVG portraits can finish rasterizing after the layout settles.
    // Require stable frames independently on each side of the round trip.
    const shot = () => panel.screenshot({
      path: info.outputPath("practice-picker-" + label + ".png"),
      animations: "disabled",
    });
    let pixels = await shot();
    await expect.poll(async () => {
      const previous = pixels;
      pixels = await shot();
      return pixels.equals(previous);
    }, { timeout: 15000 }).toBe(true);
    return sharp(pixels).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  };
  await page.evaluate(() => document.fonts.ready);
  const pixels = await capture("before");
  const original = await card.elementHandle();
  await card.press("Enter");
  await expect(page.locator("#modal-title")).toHaveText(
    CARD_MAP[SOLO_OPPONENTS[8].deck[7]].name,
  );
  await page.locator("#card-back").press("Enter");
  await expect(card).toBeFocused();
  expect(await readGeometry()).toEqual(geometry);
  const after = await capture("after");
  expect(after.info).toEqual(pixels.info);
  let changedPixels = 0;
  let maxChannelDelta = 0;
  for (let i = 0; i < pixels.data.length; i += 4) {
    let delta = 0;
    for (let channel = 0; channel < 4; channel++)
      delta = Math.max(
        delta,
        Math.abs(pixels.data[i + channel] - after.data[i + channel]),
      );
    if (delta) changedPixels++;
    maxChannelDelta = Math.max(maxChannelDelta, delta);
  }
  await info.attach("practice-return-pixels", {
    body: JSON.stringify({
      width: pixels.info.width,
      height: pixels.info.height,
      changedPixels,
      maxChannelDelta,
    }),
    contentType: "application/json",
  });
  // Chromium can round a few clipped SVG edge pixels differently on reattach.
  const webkit = info.project.use.browserName === "webkit";
  // Chromium also rounds the translucent top border by one channel level.
  const limit = maxChannelDelta === 1 ? 64 : 32;
  expect(changedPixels).toBeLessThanOrEqual(webkit ? 0 : limit);
  expect(maxChannelDelta).toBeLessThanOrEqual(webkit ? 0 : 16);
  await backdrop.evaluate((style) => { style.parentNode?.removeChild(style); });
  await card.press("Enter");
  await resizePractice(page, 320, 568);
  await page.locator("#card-back").press("Enter");
  await expect(card).toBeFocused();
  await expect(card).toBeInViewport({ ratio: 0.99 });
  expect(
    await card.evaluate((element, opener) => element === opener, original),
  ).toBe(true);
  expect(
    await page.evaluate(
      (nodes) => nodes.every((node) => node.isConnected),
      art,
    ),
  ).toBe(true);
  const clearance = await card.evaluate((element) => {
    const footer = element
      .closest(".modal")!
      .querySelector(".practice-footer, .match-details-actions")!;
    const style = getComputedStyle(element);
    const outline =
      parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
    return (
      footer.getBoundingClientRect().top -
      element.getBoundingClientRect().bottom -
      outline
    );
  });
  expect(clearance).toBeGreaterThanOrEqual(0);
  await expect(page.locator("#practice-search")).toHaveValue(query);
  await expect(choose(page)).toHaveValue("8");
  await expect(chooseDeck(page)).toHaveValue("0");
  expect(await saved(page)).toEqual(before);
  await page.screenshot({
    path: info.outputPath("practice-opponent-rotated-return.png"),
    animations: "disabled",
  });
});

test("starts the selected practice, saves reward-free replays and repeats the same opponent", async ({
  page,
}) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.locator(".mode-select").click();
  await page.locator('[data-mode="double"]').click();
  const before = await saved(page);
  await open(page);
  await choose(page).selectOption("1");
  await chooseDeck(page).selectOption("0");
  const start = page.getByRole("button", {
    name: "Start practice",
    exact: true,
  });
  await expect(start).toHaveAttribute(
    "aria-describedby",
    /(?:^| )practice-opponent-note(?: |$)/,
  );
  await start.scrollIntoViewIfNeeded();
  if (await page.evaluate(() => navigator.maxTouchPoints > 0))
    await start.tap();
  else {
    await start.focus();
    await start.press("Enter");
  }
  for (let round = 0; round < 2; round++) {
    const opponent = SOLO_OPPONENTS[1];
    await expect(page.locator("#battle-intro")).toHaveAttribute(
      "data-clip",
      "pvp_battle_start_training",
    );
    await expect(page.locator(".competitor.enemy b")).toHaveText(opponent.name);
    await expect(page.locator(".competitor.enemy div > span")).toHaveText(
      `${opponent.style} · Training camp · Practice AI`,
    );
    expect((await state(page)).enemyDeck).toEqual(opponent.deck);
    expect(
      (await state(page)).hand.every((id: CardId) =>
        before.decks[0].includes(id),
      ),
    ).toBe(true);
    await expect
      .poll(async () => (await state(page)).actions, { timeout: 30000 })
      .toBeGreaterThan(0);
    await finish(page);
    await expect(page.locator(".practice-result-note")).toHaveText(
      "Practice AI · no trophies or rewards",
    );
    const after = await saved(page);
    for (const field of [
      "gold",
      "trophies",
      "best",
      "chests",
      "deck",
      "decks",
      "activeDeck",
      "wins",
      "crowns",
    ])
      expect(after[field]).toEqual(before[field]);
    expect(after.battles).toBe(before.battles + round + 1);
    expect(after.history[0]).toMatchObject({
      mode: "training",
      opponent: opponent.name,
      opponentType: "ai",
      playerName: before.name,
      replay: {
        version: CURRENT_RULES,
        rulesFamily: "origin",
        mode: "training",
        deck: before.decks[0],
        enemyDeck: opponent.deck,
      },
    });
    expect(
      after.history[0].replay.actions.some(
        (action: any) => action.team === "red",
      ),
    ).toBe(true);
    if (round === 0)
      await page
        .getByRole("button", { name: "Practice again", exact: true })
        .click();
  }
  await page.getByRole("button", { name: "Watch replay", exact: true }).click();
  expect((await state(page)).enemyDeck).toEqual(SOLO_OPPONENTS[1].deck);
  expect(
    (await state(page)).hand.every((id: CardId) =>
      before.decks[0].includes(id),
    ),
  ).toBe(true);
  await page.locator("#replay-seek").fill("100");
  await expect(page.locator("#replay-play")).toHaveAttribute(
    "aria-label",
    "Restart replay",
  );
  await page.locator("#replay-exit").click();
  await expect(page.locator("#watch-replay")).toBeFocused();
  await page
    .getByRole("button", { name: "Back to arena", exact: true })
    .click();
  await expect(page.locator("#mode-name")).toHaveText("Double elixir");
  await open(page);
  await expect(chooseDeck(page)).toHaveValue(String(before.activeDeck));
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.locator("#battle-button").click();
  await expect(page.locator(".competitor.enemy div > span")).toContainText(
    "AI opponent",
  );
  await expect(page.locator("#battle-intro")).toHaveAttribute(
    "data-clip",
    "pvp_battle_start",
  );
  expect(
    (await state(page)).hand.every((id: CardId) => before.deck.includes(id)),
  ).toBe(true);
  expect(errors).toEqual([]);
});

test("finds a matchup by cards without losing deck choices or starting a hidden opponent", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const before = await saved(page);
  await open(page);
  const search = page.getByRole("searchbox", { name: "Find a matchup" });
  const count = page.locator("#practice-search-count");
  const clear = page.getByRole("button", { name: "Clear search", exact: true });
  const pace = page.getByRole("combobox", {
    name: "Practice pace",
    exact: true,
  });
  const start = page.getByRole("button", {
    name: "Start practice",
    exact: true,
  });
  await expect(count).toHaveText("32 of 32 opponents");
  await expect(clear).toBeHidden();
  await chooseDeck(page).selectOption("1");
  await pace.selectOption("double");
  await choose(page).selectOption("16");
  for (const side of ["yours", "opponent"])
    await page.locator(`[data-practice-card="${side}-0"]`).evaluate((card) => {
      card.setAttribute("data-retained", "yes");
    });
  await search.focus();
  await search.pressSequentially("sparky zap");
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("sparky zap");
  await expect(choose(page)).toHaveValue("16");
  await expect(choose(page).locator("option")).toHaveCount(1);
  await expect(count).toHaveText("1 of 32 opponents");
  for (const side of ["yours", "opponent"])
    await expect(
      page.locator(`[data-practice-card="${side}-0"]`),
    ).toHaveAttribute("data-retained", "yes");
  await expect(chooseDeck(page)).toHaveValue("1");
  await expect(pace).toHaveValue("double");
  await search.fill("sparky graveyard");
  await expect(count).toContainText("No opponents match");
  await expect(choose(page)).toBeDisabled();
  await expect(start).toBeDisabled();
  await expect(page.locator('[data-practice-side="opponent"]')).toHaveCount(0);
  await expect(page.locator('[data-practice-card="yours-0"]')).toHaveAttribute(
    "data-retained",
    "yes",
  );
  await chooseDeck(page).selectOption("2");
  await expect(search).toHaveValue("sparky graveyard");
  await expect(start).toBeDisabled();
  await expect(pace).toHaveValue("double");
  await clear.click();
  await expect(search).toBeFocused();
  await expect(choose(page)).toHaveValue("16");
  await expect(count).toHaveText("32 of 32 opponents");
  await expect(start).toBeEnabled();
  await search.fill('<script>alert("matchup")</script>');
  await expect(start).toBeDisabled();
  await search.fill("SÍEGE x-bow");
  await expect(choose(page)).toHaveValue("9");
  expect(await deck(page.locator('[data-practice-side="opponent"]'))).toEqual(
    SOLO_OPPONENTS[9].deck,
  );
  const card = page.locator('[data-practice-card="opponent-0"]');
  await card.click();
  await page
    .getByRole("button", { name: "Back to practice decks", exact: true })
    .click();
  await expect(card).toBeFocused();
  await expect(search).toHaveValue("SÍEGE x-bow");
  await expect(chooseDeck(page)).toHaveValue("2");
  await expect(pace).toHaveValue("double");
  await page
    .getByRole("button", { name: "Back to battle modes", exact: true })
    .click();
  await page.locator("#choose-practice-opponent").click();
  await expect(search).toHaveValue("SÍEGE x-bow");
  await expect(choose(page)).toHaveValue("9");
  expect(await saved(page)).toEqual(before);
  await search.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: info.outputPath("practice-search.png"),
    animations: "disabled",
  });
  await start.click();
  await expect(page.locator(".competitor.enemy b")).toHaveText(
    SOLO_OPPONENTS[9].name,
  );
  expect((await state(page)).enemyDeck).toEqual(SOLO_OPPONENTS[9].deck);
  expect(
    (await state(page)).hand.every((id: CardId) =>
      before.decks[2].includes(id),
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});

test("practices against a saved opponent deck through inspection, restart and repeat without changing saved loadouts", async ({
  page,
}, info) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  if (info.project.name !== "desktop")
    await page.setViewportSize({ width: 320, height: 740 });
  const before = await saved(page);
  await open(page);
  const search = page.getByRole("searchbox", { name: "Find a matchup" });
  await search.fill("saved");
  await expect(page.locator("#practice-search-count")).toHaveText(
    "3 of 32 opponents",
  );
  await expect(
    choose(page).locator('optgroup[label="AI opponents"]'),
  ).toHaveCount(0);
  await expect(
    choose(page).locator('optgroup[label="Your saved decks"] option'),
  ).toHaveCount(3);
  await chooseDeck(page).selectOption("0");
  await choose(page).selectOption(String(SOLO_OPPONENTS.length + 2));
  await page
    .getByRole("combobox", { name: "Practice pace", exact: true })
    .selectOption("double");
  await search.fill("battle deck 3");
  await expect(choose(page)).toHaveValue(String(SOLO_OPPONENTS.length + 2));
  await expect(page.locator("#practice-search-count")).toHaveText(
    "1 of 32 opponents",
  );
  expect(await deck(page.locator('[data-practice-side="opponent"]'))).toEqual(
    before.decks[2],
  );
  const card = page.locator('[data-practice-card="opponent-0"]');
  if (info.project.name === "desktop") {
    await card.focus();
    await card.press("Enter");
  } else await card.tap();
  await page
    .getByRole("button", { name: "Back to practice decks", exact: true })
    .click();
  await expect(card).toBeFocused();
  await expect(search).toHaveValue("battle deck 3");
  await expect(chooseDeck(page)).toHaveValue("0");
  await expect(choose(page)).toHaveValue(String(SOLO_OPPONENTS.length + 2));
  expect(await saved(page)).toEqual(before);
  await page.screenshot({
    path: info.outputPath("saved-practice-opponent.png"),
    animations: "disabled",
  });
  await page
    .getByRole("button", { name: "Start practice", exact: true })
    .click();
  await expect(page.locator(".competitor.enemy b")).toHaveText("Battle deck 3");
  expect((await state(page)).enemyDeck).toEqual(before.decks[2]);
  expect(
    (await state(page)).hand.every((id: CardId) =>
      before.decks[0].includes(id),
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Pause battle", exact: true }).click();
  await page
    .getByRole("button", { name: "Restart practice", exact: true })
    .click();
  await expect(page.locator(".competitor.enemy b")).toHaveText("Battle deck 3");
  expect((await state(page)).enemyDeck).toEqual(before.decks[2]);
  expect(await saved(page)).toEqual(before);
  await finish(page);
  await page
    .getByRole("button", { name: "Practice again", exact: true })
    .click();
  await expect(page.locator(".competitor.enemy b")).toHaveText("Battle deck 3");
  await finish(page);
  const after = await saved(page);
  expect(after.history).toHaveLength(2);
  expect(after.battles).toBe(before.battles + 2);
  for (const record of after.history) {
    expect(record).toMatchObject({
      practice: true,
      mode: "double",
      opponent: "Battle deck 3",
    });
    expect(record.replay.deck).toEqual(before.decks[0]);
    expect(record.replay.enemyDeck).toEqual(before.decks[2]);
  }
  expect({ ...after, history: [], battles: before.battles }).toMatchObject(
    before,
  );
  expect(errors).toEqual([]);
});

test("keeps practice controls and deck cards usable on narrow and rotated screens", async ({
  page,
}, info) => {
  await open(page);
  await choose(page).selectOption("12");
  for (const viewport of [
    { width: 320, height: 740 },
    { width: 844, height: 390 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await expect
      .poll(() =>
        page
          .getByRole("dialog")
          .evaluate(
            (element) => element.scrollWidth <= element.clientWidth + 1,
          ),
      )
      .toBe(true);
    for (const selector of [
      "#practice-opponent",
      "#practice-pace",
      "#practice-deck",
      "#practice-search",
      "#start-practice",
      "[data-practice-card]",
    ]) {
      for (const control of await page.locator(selector).all()) {
        const bounds = (await control.boundingBox())!;
        expect(bounds.width).toBeGreaterThanOrEqual(44);
        expect(bounds.height).toBeGreaterThanOrEqual(44);
      }
    }
  }
  await page.screenshot({
    path: info.outputPath("practice-opponent-phone.png"),
    animations: "disabled",
  });
});

test("practice towers and both rows of cards line up after rotation and opponent changes", async ({ page }) => {
  await open(page);
  for (const width of [820, 320, 601, 1200]) {
    await resizePractice(page, width, 740);
    await choose(page).selectOption({ index: width === 820 ? 0 : 1 });
    const style = page.locator(".opponent-style");
    if (width === 320) {
      await expect(style).toBeHidden();
      continue;
    }
    await expect(style).toBeVisible();
    for (const part of [".deck-tower", "[data-practice-card$='-0']", "[data-practice-card$='-4']"]) {
      const rows = page.locator("#practice-decks " + part);
      await expect(rows).toHaveCount(2);
      await expect.poll(() => rows.evaluateAll(nodes =>
        Math.abs(nodes[0].getBoundingClientRect().top - nodes[1].getBoundingClientRect().top),
      )).toBeLessThan(1);
    }
  }
});

test("matchup shortcuts track selections and return from camp without rebuilding either deck", async ({page}) => {
  await resizePractice(page, 1024, 768);
  await open(page);
  const start = page.locator("#start-practice");
  await expect(start).toBeInViewport({ratio:1});
  const search = page.locator("#practice-search");
  const rival = page.locator("#jump-opponent-deck");
  await search.fill("no such opponent");
  await expect(rival).toBeDisabled();
  await search.fill("sparky zap");
  await expect(rival).toContainText(SOLO_OPPONENTS[16].name);
  await page.locator("#jump-player-deck").click();
  await expect(chooseDeck(page)).toBeFocused();
  await chooseDeck(page).selectOption("1");
  await expect(page.locator("#jump-player-deck strong")).toHaveText(
    await page.locator('[data-practice-side="yours"] .match-deck-heading p').innerText(),
  );
  const art = await page.locator("[data-practice-card]").elementHandles();
  expect(art).toHaveLength(16);
  const camp = page.locator("#practice-lessons");
  await camp.evaluate(button => button.scrollIntoView({block:"center"}));
  const scroll = await page.locator(".modal").evaluate(panel => panel.scrollTop);
  await camp.click();
  await page.keyboard.press("Escape");
  await expect(camp).toBeFocused();
  expect(await page.locator(".modal").evaluate(panel => panel.scrollTop)).toBe(scroll);
  await camp.click();
  await resizePractice(page, 568, 320);
  await page.locator("#lesson-back").click();
  await expect(camp).toBeFocused();
  await expect(camp).toBeInViewport({ratio:1});
  expect(await page.evaluate(nodes => nodes.every(node => node.isConnected), art)).toBe(true);
  await expect(search).toHaveValue("sparky zap");
  await expect(chooseDeck(page)).toHaveValue("1");
  await expect(choose(page)).toHaveValue("16");

  for (const [width,height] of [[500,300],[568,320],[600,330],[320,568],[1024,768]]) {
    await resizePractice(page,width,height);
    await rival.click();
    await expect(page.locator('[data-practice-card="opponent-0"]')).toBeFocused();
    await expect.poll(() => page.evaluate(() => {
      const top = document.querySelector(".modal-heading")!.getBoundingClientRect().bottom;
      const bottom = document.querySelector(".practice-footer")!.getBoundingClientRect().top;
      return [...document.querySelectorAll('[data-practice-card^="opponent-"]')].filter(card => {
        const r = card.getBoundingClientRect();
        return r.width >= 44 && r.height >= 44 && r.top >= top && r.bottom <= bottom;
      }).length;
    }), {message: String(width)}).toBe(8);
    await page.locator("#jump-practice-setup").click();
    await expect(choose(page)).toBeFocused();
    await expect(start).toBeInViewport({ratio:1});
  }
});
