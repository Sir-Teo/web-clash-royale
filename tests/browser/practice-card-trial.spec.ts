import { expectDialogPixels } from "./dialog-pixels";
import { test, expect, type Page, type Locator } from "@playwright/test";
import sharp from "sharp";
import { STARTER_DECK, PRESETS } from "../../src/game/cards";
import type { Profile } from "../../src/game/profile";
import { emptyInventory } from "../../src/game/collection";
import { expectedCards } from "./native-assets";

test.use({ serviceWorkers: "block" });
const key = "browser-royale.profile.v1";
const initial: Profile = {
  version: 1,
  name: "Trial Captain",
  gold: 2345,
  trophies: 123,
  best: 123,
  wins: 3,
  battles: 4,
  crowns: 5,
  chests: ["gold"],
  seenTutorial: true,
  sound: false,
  music: false,
  emotesMuted: false,
  activeDeck: 0,
  deck: [...STARTER_DECK],
  decks: [[...STARTER_DECK], [...PRESETS[1].deck], [...PRESETS[2].deck]],
  history: [],
};
const saved = (page: Page) =>
  page.evaluate((key) => localStorage.getItem(key), key);
const ids = (cards: Locator) =>
  cards.evaluateAll((cards) =>
    cards.map((card) => (card as HTMLElement).dataset.nativeCard),
  );
async function activate(page: Page, button: Locator) {
  if (await page.evaluate(() => navigator.maxTouchPoints > 0))
    await button.tap();
  else {
    await button.focus();
    await button.press("Enter");
  }
}
test.beforeEach(async ({ page }, info) => {
  await page.addInitScript(
    ({ key, initial }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(initial));
    },
    { key, initial },
  );
  if (info.project.name !== "desktop")
    await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/");
  await expect
    .poll(
      () => page.evaluate(() => (window as any).__arena?.state.loadedCards),
      { timeout: 60000 },
    )
    .toBe(expectedCards);
});

test("the compact card trial fits all replacement slots and restores its original pixels", async ({
  page,
}, info) => {
  const short = { width: 320, height: 300 };
  const landscape = { width: 568, height: 320 };
  async function resize(size: typeof short) {
    await page.setViewportSize(size);
    await page.waitForFunction(
      ({ width, height }) =>
        matchMedia(`(width: ${width}px) and (height: ${height}px)`).matches,
      size,
    );
    await page.evaluate(
      () =>
        new Promise<void>((ready) =>
          requestAnimationFrame(() => requestAnimationFrame(() => ready())),
        ),
    );
  }
  await resize(short);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const before = await saved(page);
  await activate(page, page.locator('[data-nav="cards"]'));
  await page.locator("#card-search").fill("Three Musketeers");
  await activate(page, page.locator('[data-collection="three-musketeers"]'));
  await activate(page, page.locator("#try-card-practice"));
  const picker = page.getByRole("dialog");
  const slots = picker.locator("[data-trial-slot]");
  const back = picker.getByRole("button", { name: "Back to card details" });
  await expect(slots.and(page.locator(".native-card-ready"))).toHaveCount(8);
  await page.evaluate(() => document.fonts.ready);
  const sizes = [
    short,
    { width: 320, height: 568 },
    { width: 457, height: 300 },
    { width: 458, height: 300 },
    landscape,
    { width: 844, height: 390 },
  ];
  const measurements = [];
  for (const size of sizes) {
    await resize(size);
    const layout = await picker.evaluate((panel) => {
      const bounds = panel.getBoundingClientRect();
      const note = panel
        .querySelector("#card-trial-note")!
        .getBoundingClientRect();
      const close = panel
        .querySelector(".close-modal")!
        .getBoundingClientRect();
      const back = panel
        .querySelector("#card-trial-back")!
        .getBoundingClientRect();
      const controls = [
        ...panel.querySelectorAll(
          "[data-trial-slot], .close-modal, #card-trial-back",
        ),
      ].map((control) => {
        const box = control.getBoundingClientRect();
        return {
          width: box.width,
          height: box.height,
          hit: control.contains(
            document.elementFromPoint(
              box.x + box.width / 2,
              box.y + box.height / 2,
            ),
          ),
        };
      });
      const cards = [
        ...panel.querySelectorAll<HTMLButtonElement>("[data-trial-slot]"),
      ].map((card) => {
        const box = card.getBoundingClientRect();
        const { a, b, c, d } = card.querySelector("svg")!.getScreenCTM()!;
        return {
          top: box.top,
          bottom: box.bottom,
          scale: Math.hypot(a, b) / Math.hypot(c, d),
        };
      });
      return {
        scroll: panel.scrollTop,
        overflow: panel.scrollWidth - panel.clientWidth,
        verticalScroll: panel.scrollHeight - panel.clientHeight,
        headerClearance:
          note.top -
          Math.max(
            close.bottom,
            panel.querySelector("h2")!.getBoundingClientRect().bottom,
          ),
        noteClearance: cards[0].top - note.bottom,
        cardRows: new Set(cards.map(({ top }) => top)).size,
        backClearance:
          back.top - Math.max(...cards.map(({ bottom }) => bottom)),
        footerClearance: bounds.bottom - back.bottom,
        controls,
        cards,
      };
    });
    measurements.push({ size, ...layout });
    const label = `${size.width}x${size.height}`;
    await page.screenshot({
      path: info.outputPath(`card-trial-${label}.png`),
      animations: "disabled",
    });
    expect.soft(layout.scroll, label).toBe(0);
    expect.soft(layout.overflow, label).toBe(0);
    expect.soft(layout.verticalScroll, label).toBe(0);
    expect.soft(layout.headerClearance, label).toBeGreaterThanOrEqual(4);
    expect.soft(layout.noteClearance, label).toBeGreaterThanOrEqual(5);
    expect.soft(layout.cardRows, label).toBe(size.width < 458 ? 2 : 1);
    expect.soft(layout.backClearance, label).toBeGreaterThanOrEqual(8);
    expect.soft(layout.footerClearance, label).toBeGreaterThanOrEqual(5);
    for (const { width, height, hit } of layout.controls) {
      expect.soft(Math.min(width, height), label).toBeGreaterThanOrEqual(44);
      expect.soft(hit, label).toBe(true);
    }
    for (const { scale } of layout.cards)
      expect.soft(scale, label).toBeCloseTo(1, 4);
  }
  await info.attach("card-trial-layouts", {
    body: JSON.stringify(measurements, null, 2),
    contentType: "application/json",
  });

  await resize(short);
  const last = slots.last();
  await page.mouse.move(0, 0);
  await picker.getByRole("button", { name: "Close dialog" }).focus();
  await page.keyboard.press("Shift+Tab");
  await expect(back).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator("#compare-trial")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(last).toBeFocused();
  const art = await slots.locator("svg").elementHandles();
  const pose = () =>
    picker.evaluate((panel) => ({
      scroll: panel.scrollTop,
      boxes: [
        panel,
        ...panel.querySelectorAll(
          "h2, #card-trial-note, [data-trial-slot], #card-trial-back",
        ),
      ].map((element) => element.getBoundingClientRect().toJSON()),
    }));
  const capture = async (label: string) =>
    sharp(
      await picker.screenshot({
        path: info.outputPath(`card-trial-${label}.png`),
        animations: "disabled",
        style: `
          .modal-backdrop { background: #101d2d !important; backdrop-filter: none !important; }
          .modal { transform: translateZ(0); }
        `,
      }),
    )
      .ensureAlpha()
      .raw()
      .toBuffer();
  const initialPose = await pose();
  const initialPixels = await capture("before");
  await last.press("Enter");
  await expect(
    page.locator('[data-practice-side="yours"] [data-practice-card]').last(),
  ).toHaveAttribute("data-native-card", "three-musketeers");
  await page.getByRole("button", { name: "Back to card trial" }).press("Enter");
  await expect(last).toBeFocused();
  expect(await pose()).toEqual(initialPose);
  expectDialogPixels(initialPixels, await capture("after"), 50);
  expect(await picker.evaluate((panel) => panel.scrollTop)).toBe(0);

  const { x, y, width, height } = (await last.boundingBox())!;
  if (info.project.use.hasTouch)
    await page.touchscreen.tap(x + width / 2, y + height / 2);
  else await page.mouse.click(x + width / 2, y + height / 2);
  await expect(page.locator("#practice-deck")).toHaveValue("previous");
  await resize(landscape);
  await page.getByRole("button", { name: "Back to card trial" }).press("Enter");
  await expect(last).toBeFocused();
  expect(await ids(slots)).toEqual(STARTER_DECK);
  expect(
    await page.evaluate(
      (nodes) => nodes.every((node) => node.isConnected),
      art,
    ),
  ).toBe(true);
  const rotated = (await last.boundingBox())!;
  const footer = (await back.boundingBox())!;
  expect(rotated.y + rotated.height + 5).toBeLessThanOrEqual(footer.y);
  await page.keyboard.press("Tab");
  await expect(page.locator("#compare-trial")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(back).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#try-card-practice")).toBeFocused();
  expect(await saved(page)).toBe(before);
});

test("a new card uses a temporary replacement and retains navigation, practice choices and captured decks", async ({
  page,
}, info) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const before = await saved(page);
  await activate(page, page.locator('[data-nav="cards"]'));
  await page.locator("#card-search").fill("miner");
  await activate(page, page.locator('[data-collection="miner"]'));
  const trial = page.locator("#try-card-practice");
  expect((await trial.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await activate(page, trial);
  expect(await ids(page.locator("[data-trial-slot]"))).toEqual(STARTER_DECK);
  await page.screenshot({
    path: info.outputPath("card-trial-replacement.png"),
    animations: "disabled",
  });
  await activate(page, page.locator('[data-trial-slot="0"]'));
  await expect(page.locator("#practice-deck")).toHaveValue("previous");
  await expect(
    page.locator('#practice-deck optgroup[label="Card trial"] option'),
  ).toHaveCount(1);
  expect(
    await ids(
      page.locator('[data-practice-side="yours"] [data-practice-card]'),
    ),
  ).toEqual(["miner", ...STARTER_DECK.slice(1)]);
  await page.locator("#practice-pace").selectOption("double");
  await page.locator("#practice-speed").selectOption("0.5");
  await page.locator("#practice-back").click();
  await expect(page.locator('[data-trial-slot="0"]')).toBeFocused();
  expect(await ids(page.locator("[data-trial-slot]"))).toEqual(STARTER_DECK);
  await page.locator("#card-trial-back").click();
  await expect(trial).toBeFocused();
  await page.locator("#card-back").click();
  await expect(page.locator("#card-search")).toHaveValue("miner");
  await expect(page.locator('[data-collection="miner"]')).toBeFocused();
  expect(await saved(page)).toBe(before);

  await activate(page, page.locator('[data-collection="miner"]'));
  await activate(page, trial);
  await activate(page, page.locator('[data-trial-slot="1"]'));
  const expected = [...STARTER_DECK];
  expected[1] = "miner";
  expect(
    await ids(
      page.locator('[data-practice-side="yours"] [data-practice-card]'),
    ),
  ).toEqual(expected);
  expect(
    await ids(
      page.locator('[data-practice-side="opponent"] [data-practice-card]'),
    ),
  ).toEqual(STARTER_DECK);
  await expect(page.locator("#practice-pace")).toHaveValue("double");
  await expect(page.locator("#practice-speed")).toHaveValue("0.5");
  expect(await saved(page)).toBe(before);
  await page.locator("#start-practice").click();
  await page.getByRole("button", { name: "Pause battle", exact: true }).click();
  await page.locator("#inspect-battle-deck").click();
  expect(await ids(page.locator("[data-battle-card]"))).toEqual(expected);
  await activate(page, page.locator('[data-battle-card="1"]'));
  await expect(
    page.getByRole("dialog", { name: "Miner", exact: true }),
  ).toBeVisible();
  await expect(trial).toHaveCount(0);
  await page.locator("#card-back").click();
  await page.locator("#battle-deck-back").click();
  await page.locator("#surrender-button").click();
  await expect(page.locator("#rematch")).toBeVisible({ timeout: 30000 });
  const after = JSON.parse((await saved(page))!);
  expect(after.decks).toEqual(initial.decks);
  expect(after.deck).toEqual(initial.deck);
  expect(after.activeDeck).toBe(0);
  expect(after.gold).toBe(initial.gold);
  expect(after.trophies).toBe(initial.trophies);
  expect(after.chests).toEqual(initial.chests);
  expect(after.battles).toBe(initial.battles + 1);
  expect(after.history).toHaveLength(1);
  expect(after.history[0].practice).toBe(true);
  expect(after.history[0].mode).toBe("double");
  expect(after.history[0].replay.deck).toEqual(expected);
  expect(after.history[0].replay.enemyDeck).toEqual(STARTER_DECK);
  await page.locator("#change-practice-matchup").click();
  await expect(page.locator("#practice-deck")).toHaveValue("previous");
  await expect(
    page.locator('#practice-deck optgroup[label="Card trial"] option'),
  ).toHaveCount(1);
  expect(
    await ids(
      page.locator('[data-practice-side="yours"] [data-practice-card]'),
    ),
  ).toEqual(expected);
  expect(errors).toEqual([]);
});

test("a card already in the active deck opens practice directly and returns to its collection inspector", async ({
  page,
}) => {
  const before = await saved(page);
  await activate(page, page.locator('[data-nav="cards"]'));
  await page.locator("#card-search").fill("knight");
  await activate(page, page.locator('[data-collection="knight"]'));
  await activate(page, page.locator("#try-card-practice"));
  await expect(page.locator("[data-trial-slot]")).toHaveCount(0);
  await expect(page.locator("#practice-deck")).toHaveValue("previous");
  expect(
    await ids(
      page.locator('[data-practice-side="yours"] [data-practice-card]'),
    ),
  ).toEqual(STARTER_DECK);
  await expect(page.locator("#practice-back")).toHaveText(
    "Back to card details",
  );
  await page.locator("#practice-back").click();
  await expect(page.locator("#try-card-practice")).toBeFocused();
  await page.locator("#card-back").click();
  await expect(page.locator("#card-search")).toHaveValue("knight");
  await expect(page.locator('[data-collection="knight"]')).toBeFocused();
  expect(await saved(page)).toBe(before);
});

test("Mirror previews the same elixir ranges for practice and saved swaps across rotation", async ({page}) => {
  const before = await saved(page);
  await page.locator('[data-nav="cards"]').click();
  await page.locator("#card-search").fill("Mirror");
  await page.locator('[data-collection="mirror"]').click();
  const costs = ["3.5–3.9", "3.5–3.9", "3.3–3.5", "3.4–3.8", "3.4–3.8", "3.4–3.8", "3.5–3.9", "3.8–4.0"];
  for (const [open, cancel] of [["#try-card-practice", "#card-trial-back"], ["#use-card", "#cancel-swap"]]) {
    await page.locator(open).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.locator(".replacement-cost")).toHaveText(costs.map(cost => "New average elixir cost " + cost));
    for (const [width,height] of [[320,300],[457,300],[458,300],[568,320],[768,541],[320,568]]) {
      await page.setViewportSize({width,height});
      await expect.poll(() => dialog.evaluate((panel, cancel) => {
        const buttons = panel.querySelectorAll(".replacement-grid button, .replacement-cost, " + cancel);
        return panel.scrollHeight <= panel.clientHeight + 1 && [...buttons].every(el => {
          const r = el.getBoundingClientRect();
          return el.scrollWidth <= el.clientWidth + 1 && r.width >= 44 &&
            el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        });
      },cancel), {message: open + " at " + width + "x" + height}).toBe(true);
    }
    if (open === "#try-card-practice") {
      await page.locator("#trial-cost-2").click();
      await expect(page.locator('[data-practice-side="yours"] [data-practice-card]').nth(2)).toHaveAttribute("data-native-card","mirror");
      await page.locator("#practice-back").click();
      await expect(page.locator('[data-trial-slot="2"]')).toBeFocused();
    }
    await page.locator(cancel).click();
    await expect(page.locator(open)).toBeFocused();
    expect(await saved(page)).toEqual(before);
  }
});

test("comparison previews all eight swaps without changing the deck, then saves one undoable replacement", async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  await page.locator('[data-nav="cards"]').click();
  await page.locator("#card-search").fill("Mirror");
  await page.locator('[data-collection="mirror"]').click();
  const before = await saved(page);
  await page.locator("#use-card").click();
  const opener = page.locator("#compare-swap");
  await activate(page, opener);
  const pair = page.locator("#compare-pair .game-card");
  const apply = page.locator("#compare-apply");
  await expect(page.locator("#compare-stats")).toContainText("Variable");
  await expect(page.locator("#compare-impact")).toContainText("3.5 → 3.5–3.9 avg");
  const incoming = await pair.last().elementHandle();
  for (const [i, card] of STARTER_DECK.entries()) {
    await expect(page.locator("#compare-slot")).toHaveValue(String(i));
    expect(await ids(pair)).toEqual([card, "mirror"]);
    expect(await incoming!.evaluate(el => el.isConnected)).toBe(true);
    await page.locator("#next-slot").click();
  }
  await expect(page.locator("#compare-slot")).toHaveValue("0");
  await page.locator("#previous-slot").click();
  await expect(page.locator("#compare-slot")).toHaveValue("7");
  await page.locator("#compare-slot").selectOption("2");
  await expect(page.locator("#compare-impact")).toContainText("3.5 → 3.3–3.5 avg");
  await pair.first().click();
  await expect(page.locator("#modal-title")).toHaveText("Giant");
  await page.keyboard.press("Escape");
  await expect(pair.first()).toBeFocused();
  await expect(page.locator("#compare-slot")).toHaveValue("2");
  await page.locator(".close-modal").click();
  await expect(opener).toBeFocused();
  expect(await saved(page)).toBe(before);
  await opener.click();
  await page.locator("#compare-slot").selectOption("2");
  await apply.click();
  const after = [...STARTER_DECK];
  after[2] = "mirror";
  expect(JSON.parse((await saved(page))!).deck).toEqual(after);
  await page.locator("#deck-undo").click();
  expect(JSON.parse((await saved(page))!).deck).toEqual(STARTER_DECK);
});

test("trial comparison retains the chosen slot through rotation and practice setup", async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  const before = await saved(page);
  await page.locator('[data-nav="cards"]').click();
  await page.locator("#card-search").fill("Three Musketeers");
  await page.locator('[data-collection="three-musketeers"]').click();
  await page.locator("#try-card-practice").click();
  await page.locator("#compare-trial").click();
  await page.locator("#compare-slot").selectOption("5");
  const apply = page.locator("#compare-apply");
  await expect(page.locator("#compare-impact")).toContainText("Practice only · 3.5 → 4.1 avg");
  await expect(page.locator("#compare-impact")).toContainText("7 troops · 1 spell · 0 buildings");
  for (const [width,height] of [[320,300],[568,320],[320,568],[768,541]]) {
    await page.setViewportSize({width,height});
    for (const control of [apply, page.locator("#compare-back"), page.locator("#compare-slot"), page.locator("#compare-pair .game-card").last()])
      await expect(control).toBeInViewport({ratio:1});
    await expect.poll(() => page.locator(".modal").evaluate(el => el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    await expect.poll(() => page.locator("#compare-impact strong").evaluate(el =>
      el.getBoundingClientRect().bottom - document.querySelector(".compare-footer")!.getBoundingClientRect().top)).toBeLessThanOrEqual(0);
  }
  await apply.click();
  await expect(page.locator('[data-practice-side="yours"] [data-practice-card]').nth(5)).toHaveAttribute("data-native-card","three-musketeers");
  await page.locator("#practice-back").click();
  await expect(apply).toBeFocused();
  await expect(page.locator("#compare-slot")).toHaveValue("5");
  await page.locator("#compare-back").click();
  await expect(page.locator("#compare-trial")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#try-card-practice")).toBeFocused();
  expect(await saved(page)).toBe(before);
});

test("saved comparisons use collection levels and trials stay at tournament level", async ({page}) => {
  const inventory = emptyInventory();
  inventory.levels = { knight: 3, miner: 1 };
  await page.evaluate(({key, initial, inventory}) => {
    localStorage.setItem(key, JSON.stringify({...initial, useLevels:true, inventory}));
  }, {key, initial, inventory});
  await page.reload();
  await page.locator('[data-nav="cards"]').click();
  await page.locator("#card-search").fill("Miner");
  await page.locator('[data-collection="miner"]').click();
  await page.locator("#use-card").click();
  await page.locator("#compare-swap").click();
  const pair = page.locator("#compare-pair .game-card");
  await expect(pair.first()).toHaveAttribute("data-card-level","4");
  await expect(pair.last()).toHaveAttribute("data-card-level","10");
  await pair.last().click();
  await expect(page.locator(".ranked-stats")).toContainText("Ranked · Level 10");
  await page.locator("#card-back").click();
  await page.locator("#compare-back").click();
  await page.locator("#cancel-swap").click();
  await page.locator("#try-card-practice").click();
  await page.locator("#compare-trial").click();
  await expect(pair.first()).toHaveAttribute("data-card-level","11");
  await expect(pair.last()).toHaveAttribute("data-card-level","11");
});
