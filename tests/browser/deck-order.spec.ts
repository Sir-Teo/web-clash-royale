import { test, expect, type Page, type Locator } from "@playwright/test";
import { STARTER_DECK, PRESETS } from "../../src/game/cards";
const key = "browser-royale.profile.v1";
const saved = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const order = (page: Page) =>
  page
    .locator("[data-edit-slot]")
    .evaluateAll((buttons) =>
      buttons.map((button) => (button as HTMLElement).dataset.nativeCard),
    );
async function open(page: Page) {
  await page.locator('[data-nav="cards"]').click();
}
async function activate(page: Page, control: Locator) {
  if (await page.evaluate(() => navigator.maxTouchPoints > 0))
    await control.tap();
  else await control.click();
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(
    ({ key, deck, decks }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(
          key,
          JSON.stringify({
            version: 1,
            name: "Deck King",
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
            deck,
            decks,
            activeDeck: 0,
            history: [],
          }),
        );
    },
    {
      key,
      deck: STARTER_DECK,
      decks: [STARTER_DECK, PRESETS[1].deck, PRESETS[2].deck],
    },
  );
  await page.goto("/");
  await page.waitForFunction(() => !!(window as any).__arena);
});

test("keyboard deck order persists through codes, reload and a recorded battle", async ({
  page,
}) => {
  const before = await saved(page);
  const expected = [...before.deck.slice(1), before.deck[0]];
  await open(page);
  await expect(page.locator("#deck-move-earlier")).toBeDisabled();
  await expect(page.locator("#deck-move-later")).toBeDisabled();
  await page.locator('[data-edit-slot="2"]').click();
  const other = page.locator('[data-edit-slot="5"]');
  await other.focus();
  await expect(other).toHaveAccessibleDescription(/Deck slot 6 of 8/);
  await page.locator('[data-edit-slot="0"]').focus();
  await expect(
    page.locator('[data-edit-slot="0"]'),
  ).toHaveAccessibleDescription(/Deck slot 1 of 8/);
  await page.keyboard.press("Alt+ArrowLeft");
  expect(await saved(page)).toEqual(before);
  for (let i = 0; i < 7; i++) await page.keyboard.press("Alt+ArrowRight");
  expect(await order(page)).toEqual(expected);
  const selected = page.locator('[data-edit-slot="7"]');
  await expect(selected).toBeFocused();
  await expect(selected).toHaveAttribute("aria-pressed", "true");
  await expect(selected).toHaveAttribute("aria-describedby", /deck-slot-7/);
  await expect(selected).toHaveAttribute("data-native-card", before.deck[0]);
  await expect(page.locator("#deck-move-later")).toBeDisabled();
  const changed = await saved(page);
  expect(changed).toEqual({
    ...before,
    deck: expected,
    decks: [expected, ...before.decks.slice(1)],
  });
  await page.keyboard.press("Alt+ArrowRight");
  expect(await saved(page)).toEqual(changed);
  await page.locator("#deck-codes").click();
  await expect(page.locator("#current-deck-code")).toHaveValue(
    "BRA-DECK-1:" + expected.join(","),
  );
  await page.keyboard.press("Escape");
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__arena);
  await open(page);
  expect(await order(page)).toEqual(expected);
  await page.locator("#deck-done").click();
  await page.locator("#battle-button").click();
  await page.locator("#pause-button").click();
  await page.locator("#surrender-button").click();
  await expect.poll(async () => (await saved(page)).history.length).toBe(1);
  expect((await saved(page)).history[0].replay.deck).toEqual(expected);
});

test("Earlier and Later fit touch screens, follow the selected card and isolate saved slots", async ({
  page,
}, info) => {
  if (info.project.name !== "desktop")
    await page.setViewportSize({ width: 320, height: 568 });
  const before = await saved(page);
  await page.locator('[data-deck="1"]').click();
  await open(page);
  await activate(page, page.locator('[data-edit-slot="3"]'));
  await activate(page, page.locator("#deck-move-later"));
  let expected = [...before.decks[1]];
  [expected[3], expected[4]] = [expected[4], expected[3]];
  expect(await order(page)).toEqual(expected);
  await expect(page.locator("#deck-move-later")).toBeFocused();
  await expect(page.locator("#toast")).not.toHaveClass(/visible/);
  await expect(page.locator("#deck-order-position")).toContainText(
    "Slot 5 of 8",
  );
  await expect(page.locator('[data-edit-slot="4"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  for (const id of ["#deck-move-earlier", "#deck-move-later"]) {
    const control = page.locator(id);
    await control.scrollIntoViewIfNeeded();
    const box = (await control.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
  if (info.project.name !== "mobile")
    await page.screenshot({
      path: info.outputPath("deck-order.png"),
      animations: "disabled",
    });
  await activate(page, page.locator("#deck-move-earlier"));
  expect(await order(page)).toEqual(before.decks[1]);
  await page.locator('[data-filter="spell"]').click();
  await page.locator("#card-search").fill("arrows");
  await activate(page, page.locator("#deck-move-earlier"));
  expected = [...before.decks[1]];
  [expected[2], expected[3]] = [expected[3], expected[2]];
  await expect(page.locator("#card-search")).toHaveValue("arrows");
  await expect(page.locator('[data-filter="spell"]')).toHaveClass(/active/);
  await activate(page, page.locator('[data-collection="arrows"]'));
  expected[2] = "arrows";
  expect(await order(page)).toEqual(expected);
  const changed = await saved(page);
  expect(changed.activeDeck).toBe(1);
  expect(changed.deck).toEqual(expected);
  expect(changed.decks).toEqual([before.decks[0], expected, before.decks[2]]);
  await page.locator('[data-edit-slot="6"]').click();
  await activate(page, page.locator("#deck-move-later"));
  await expect(page.locator('[data-edit-slot="7"]')).toBeFocused();
  await expect(page.locator("#deck-move-later")).toBeDisabled();
  expect(new Set(await order(page)).size).toBe(8);
});

test("deck order remains usable and exportable when browser storage refuses writes", async ({
  page,
}) => {
  const before = await saved(page);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new Error("Storage unavailable");
    };
  });
  await open(page);
  await page.locator('[data-edit-slot="1"]').click();
  await page.locator("#deck-move-earlier").click();
  const expected = [...before.deck];
  [expected[0], expected[1]] = [expected[1], expected[0]];
  expect(await order(page)).toEqual(expected);
  await expect(page.locator('[data-edit-slot="0"]')).toBeFocused();
  await expect(page.locator("#deck-order-save")).toContainText(
    "for this session",
  );
  await expect(
    page.locator('[data-edit-slot="0"]'),
  ).toHaveAccessibleDescription(/Deck slot 1 of 8/);
  await expect(
    page.locator('[data-edit-slot="0"]'),
  ).toHaveAccessibleDescription(/for this session/);
  expect(await saved(page)).toEqual(before);
  await page.locator("#deck-codes").click();
  await expect(page.locator("#current-deck-code")).toHaveValue(
    "BRA-DECK-1:" + expected.join(","),
  );
});

test("undo and redo traverse builder edits while native text undo stays in the search field", async ({
  page,
}) => {
  const before = await saved(page);
  await open(page);
  await expect(page.locator("#deck-undo")).toBeDisabled();
  await expect(page.locator("#deck-redo")).toBeDisabled();
  await page.locator('[data-edit-slot="0"]').focus();
  await page.keyboard.press("Alt+ArrowRight");
  const moved = [...before.deck];
  [moved[0], moved[1]] = [moved[1], moved[0]];
  await page.locator('[data-filter="spell"]').click();
  await page.locator("#collection-cost").selectOption("4");
  await page.locator("#collection-order").selectOption("name");
  await page.locator("#card-search").fill("freeze");
  await activate(page, page.locator('[data-collection="freeze"]'));
  const replaced = [...moved];
  replaced[1] = "freeze";
  expect(await order(page)).toEqual(replaced);
  await activate(page, page.locator("#deck-undo"));
  expect(await order(page)).toEqual(moved);
  await expect(page.locator("#collection-grid")).toHaveAttribute(
    "data-collection-mode",
    "inspect",
  );
  await expect(page.locator("#deck-undo")).toBeFocused();
  await activate(page, page.locator("#deck-redo"));
  expect(await order(page)).toEqual(replaced);
  await expect(page.locator("#deck-undo")).toBeFocused();
  await page.keyboard.down("Control");
  await page.keyboard.down("z");
  await page.keyboard.down("z");
  await page.keyboard.up("z");
  await page.keyboard.up("Control");
  expect(await order(page)).toEqual(moved);
  await page.keyboard.press("Meta+z");
  expect(await order(page)).toEqual(before.deck);
  await expect(page.locator('[data-edit-slot="0"]')).toBeFocused();
  await page.keyboard.press("Meta+Shift+z");
  expect(await order(page)).toEqual(moved);
  await page.keyboard.press("Control+y");
  expect(await order(page)).toEqual(replaced);
  await expect(page.locator("#card-search")).toHaveValue("freeze");
  await expect(page.locator("#collection-cost")).toHaveValue("4");
  await expect(page.locator("#collection-order")).toHaveValue("name");
  const changed = await saved(page);
  expect(changed).toEqual({
    ...before,
    deck: replaced,
    decks: [replaced, ...before.decks.slice(1)],
  });
  await page.locator("#card-search").fill("");
  await page.locator("#card-search").pressSequentially("wizard");
  await page.keyboard.press(
    process.platform === "darwin" ? "Meta+z" : "Control+z",
  );
  await expect(page.locator("#card-search")).not.toHaveValue("wizard");
  expect(await saved(page)).toEqual(changed);
  await expect(page.locator("#deck-undo")).toBeEnabled();
  await page.keyboard.press("Escape");
  await open(page);
  await expect(page.locator("#deck-undo")).toBeDisabled();
  await expect(page.locator("#deck-redo")).toBeDisabled();
  await page.locator("#deck-done").click();
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__arena);
  await open(page);
  expect(await order(page)).toEqual(replaced);
  await expect(page.locator("#deck-undo")).toBeDisabled();
});

test("undo and redo controls fit phones and survive inspection, code viewing and unavailable storage", async ({
  page,
}, info) => {
  if (info.project.name !== "desktop")
    await page.setViewportSize({ width: 320, height: 568 });
  await page.locator('[data-deck="1"]').click();
  const before = await saved(page);
  await open(page);
  await activate(page, page.locator('[data-edit-slot="3"]'));
  await page.locator('[data-filter="spell"]').click();
  await page.locator("#collection-cost").selectOption("4");
  await page.locator("#collection-order").selectOption("name");
  await activate(page, page.locator('[data-collection="poison"]'));
  const expected = [...before.deck];
  expected[3] = "poison";
  const changed = {
    ...before,
    deck: expected,
    decks: [before.decks[0], expected, before.decks[2]],
  };
  expect(await saved(page)).toEqual(changed);
  await activate(page, page.locator("#deck-undo"));
  expect(await saved(page)).toEqual(before);
  await expect(page.locator("#deck-redo")).toBeFocused();
  await activate(page, page.locator("#deck-redo"));
  expect(await saved(page)).toEqual(changed);
  await activate(page, page.locator('[data-collection="poison"]'));
  await page.locator("#card-back").click();
  await expect(page.locator("#deck-undo")).toBeEnabled();
  await page.locator("#deck-codes").click();
  await expect(page.locator("#current-deck-code")).toHaveValue(
    "BRA-DECK-1:" + expected.join(","),
  );
  await page.locator("#deck-code-back").click();
  await expect(page.locator("#deck-undo")).toBeEnabled();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new Error("Storage unavailable");
    };
  });
  await activate(page, page.locator("#deck-undo"));
  expect(await order(page)).toEqual(before.deck);
  expect(await saved(page)).toEqual(changed);
  await expect(page.locator("#deck-order-save")).toContainText(
    "for this session",
  );
  await activate(page, page.locator("#deck-redo"));
  expect(await order(page)).toEqual(expected);
  expect(await saved(page)).toEqual(changed);
  await expect(page.locator("#collection-cost")).toHaveValue("4");
  await expect(page.locator("#collection-order")).toHaveValue("name");
  await page
    .locator(".builder-history")
    .evaluate((e) => e.scrollIntoView({ block: "center" }));
  const footer = (await page.locator(".builder-footer").boundingBox())!;
  for (const id of ["#deck-undo", "#deck-redo"]) {
    const box = (await page.locator(id).boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(footer.y);
  }
  if (info.project.name !== "mobile")
    await page.screenshot({
      path: info.outputPath("deck-edit-history.png"),
      animations: "disabled",
    });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
  ).toBe(false);
});

test("an adopted deck invalidates older builder undo without changing foreign saved slots", async ({
  page,
}) => {
  await open(page);
  await page.locator('[data-edit-slot="0"]').focus();
  await page.keyboard.press("Alt+ArrowRight");
  const edited = await saved(page);
  await page.locator("#deck-codes").click();
  const shared = [
    "rocket",
    "rage",
    "hog-rider",
    "musketeer",
    "cannon",
    "skeletons",
    "goblins",
    "zap",
  ];
  await page
    .locator("#shared-deck-code")
    .fill("BRA-DECK-1:" + shared.join(","));
  await page.getByRole("button", { name: "Preview deck", exact: true }).click();
  await page.locator("#code-deck-slot").selectOption("2");
  await page.locator("#use-code-deck").click();
  const adopted = await saved(page);
  expect(adopted).toEqual({
    ...edited,
    activeDeck: 2,
    deck: shared,
    decks: [edited.decks[0], edited.decks[1], shared],
  });
  await page.locator("#deck-code-back").click();
  await expect(page.locator("#deck-codes")).toBeFocused();
  await expect(page.locator("#deck-codes")).toBeInViewport({ ratio: 0.99 });
  await expect(page.locator("#deck-undo")).toBeDisabled();
  await expect(page.locator("#deck-redo")).toBeDisabled();
  await expect(page.locator("#deck-edit-status")).toContainText(
    "Earlier edits are no longer available",
  );
  await page.keyboard.press("Control+z");
  expect(await saved(page)).toEqual(adopted);
  await page.locator('[data-edit-slot="0"]').focus();
  await page.keyboard.press("Alt+ArrowRight");
  await activate(page, page.locator("#deck-undo"));
  expect(await saved(page)).toEqual(adopted);
});

test("switch decks inside Cards, preview a replacement, cancel and undo across decks", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const original = await saved(page);
  await open(page);
  const second = page.locator('[data-builder-deck="1"]');
  await activate(page, second);
  await expect(second).toHaveAttribute("aria-pressed", "true");
  expect(await order(page)).toEqual(original.decks[1]);
  const search = page.locator("#card-search");
  await search.fill("Mighty Miner");
  const card = page.locator('[data-collection="mighty-miner"]');
  await activate(page, card);
  const use = page.locator("#use-card");
  await activate(page, use);
  await expect(page.locator("[data-replace-slot]")).toHaveCount(8);
  await expect(page.locator("#swap-0")).toContainText("New average elixir cost");
  await activate(page, page.locator("#cancel-swap"));
  await expect(use).toBeFocused();
  expect((await saved(page)).decks).toEqual(original.decks);
  await activate(page, use);
  await page.setViewportSize({ width: 568, height: 320 });
  const swap = page.getByRole("dialog");
  await expect.poll(() => swap.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
  const preview = (await page.locator("#swap-3").innerText()).trim().split(" ").at(-1)!;
  await activate(page, page.locator('[data-replace-slot="3"]'));
  await expect(page.locator(".builder-top")).toContainText(preview + " average");
  await page.setViewportSize({ width: 320, height: 568 });
  const changed = [...original.decks[1]];
  changed[3] = "mighty-miner";
  expect(await order(page)).toEqual(changed);
  await expect(search).toHaveValue("Mighty Miner");
  await activate(page, card);
  await expect(page.locator("#card-back")).toBeVisible();
  await expect(use).toHaveCount(0);
  await activate(page, page.locator("#card-back"));
  const undo = page.locator("#deck-undo");
  await activate(page, undo);
  expect(await order(page)).toEqual(original.decks[1]);
  await activate(page, undo);
  expect(await order(page)).toEqual(original.deck);
  const redo = page.locator("#deck-redo");
  await activate(page, redo);
  await activate(page, redo);
  await page.locator("#deck-done").click();
  await page.reload();
  await open(page);
  await expect(second).toHaveAttribute("aria-pressed", "true");
  expect(await order(page)).toEqual(changed);
  expect((await saved(page)).decks).toEqual([original.deck, changed, original.decks[2]]);
});

async function centers(page: Page) {
  return page.locator("[data-edit-slot]").evaluateAll((cards) =>
    cards.map((card) => {
      const rect = card.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    }),
  );
}

test("drag previews a multi-slot move, cancels cleanly and records a single edit", async ({
  page,
}) => {
  await open(page);
  const before = await saved(page);
  const positions = await centers(page);
  const start = positions[7],
    end = positions[1];
  const drag = async () => {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 6 });
    await expect(page.locator(".builder-deck .lifted")).toHaveAttribute(
      "data-edit-slot",
      "7",
    );
    expect(await saved(page)).toEqual(before);
  };
  await drag();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.locator(".builder-deck")).toBeVisible();
  await expect(page.locator(".builder-deck .lifted")).toHaveCount(0);
  await drag();
  await page.mouse.move(2, 2);
  await page.mouse.up();
  await expect(page.locator("[data-edit-slot][aria-pressed=true]")).toHaveCount(
    0,
  );
  await drag();
  await page.mouse.up();
  const expected = [...before.deck];
  expected.splice(1, 0, expected.pop());
  expect(await order(page)).toEqual(expected);
  await expect(page.locator('[data-edit-slot="1"]')).toBeFocused();
  expect((await saved(page)).decks).toEqual([
    expected,
    ...before.decks.slice(1),
  ]);
  await activate(page, page.locator("#deck-undo"));
  expect(await saved(page)).toEqual(before);
  await expect(page.locator("#deck-undo")).toBeDisabled();
  await activate(page, page.locator("#deck-redo"));
  expect(await order(page)).toEqual(expected);
  await page.reload();
  await open(page);
  expect(await order(page)).toEqual(expected);
});

test("a drag cannot overwrite a newer saved deck", async ({ page }) => {
  await open(page);
  const before = await saved(page);
  const positions = await centers(page);
  await page.mouse.move(positions[1].x, positions[1].y);
  await page.mouse.down();
  await page.mouse.move(positions[4].x, positions[4].y, { steps: 4 });
  const next = { ...before, activeDeck: 1, deck: before.decks[1] };
  await page.evaluate(
    ({ key, next }) => localStorage.setItem(key, JSON.stringify(next)),
    { key, next },
  );
  await page.mouse.up();
  await expect(page.locator("#deck-edit-status")).toContainText(
    "changed in another tab",
  );
  expect(await order(page)).toEqual(next.deck);
  expect(await saved(page)).toEqual(next);
});

test("a touch hold moves between rows and a quick swipe scrolls without editing", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "mobile", "Chromium touch dispatch");
  await open(page);
  const before = await saved(page);
  const slots = await centers(page);
  const cdp = await page.context().newCDPSession(page);
  const touch = (
    type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel",
    slot?: number,
  ) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: slot === undefined ? [] : [slots[slot]],
    });
  await touch("touchStart", 0);
  await expect(page.locator(".lifted")).toBeVisible();
  await touch("touchMove", 6);
  await touch("touchCancel");
  await expect(page.locator(".lifted")).toHaveCount(0);
  expect(await saved(page)).toEqual(before);
  await touch("touchStart", 0);
  await expect(page.locator(".lifted")).toBeVisible();
  await touch("touchMove", 6);
  expect(await saved(page)).toEqual(before);
  await touch("touchEnd");
  const expected = [...before.deck];
  expected.splice(6, 0, expected.shift());
  await expect.poll(() => order(page)).toEqual(expected);
  await touch("touchStart", 6);
  await touch("touchMove", 2);
  await touch("touchEnd");
  await expect
    .poll(() => page.locator(".modal").evaluate((e) => e.scrollTop))
    .toBeGreaterThan(0);
  expect((await saved(page)).deck).toEqual(expected);
});

test("slot Info keeps selection, search, equipped form and edit history", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page);
  const info = page.locator("#deck-card-info");
  await expect(info).toBeHidden();
  await activate(page, page.locator('[data-edit-slot="0"]'));
  await expect(info).toBeInViewport({ ratio: 1 });
  await activate(page, page.locator("#deck-move-later"));
  await page.locator("#card-search").fill("goblins");
  const grid = await page.locator("#collection-grid").elementHandle();
  const before = await saved(page);
  await activate(page, info);
  await expect(page.getByRole("heading", { name: "Knight", exact: true })).toBeVisible();
  await expect(page.locator("#use-card")).toHaveCount(0);
  await activate(page, page.locator("#preview-evo"));
  await expect(page.locator("#try-card-practice")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(info).toBeFocused();
  expect(await saved(page)).toEqual(before);
  await activate(page, info);
  await activate(page, page.locator("#preview-evo"));
  await activate(page, page.locator("#equip-preview"));
  await page.setViewportSize({ width: 568, height: 320 });
  await activate(page, page.locator("#card-back"));
  await expect(info).toBeFocused();
  await expect(info).toBeInViewport({ ratio: 1 });
  await expect(page.locator("#card-search")).toHaveValue("goblins");
  expect(await grid!.evaluate(el => el.isConnected)).toBe(true);
  const selected = page.locator('[data-edit-slot="1"]');
  await expect(selected).toHaveAttribute("aria-pressed", "true");
  await expect(selected).toHaveAttribute("data-card-form", "evo");
  await activate(page, page.locator("#deck-undo"));
  expect(await order(page)).toEqual(STARTER_DECK);
  expect((await saved(page)).evolution).toBe("knight");
});

test("dragging through a gutter keeps the nearest slot as the drop target", async ({ page }) => {
  await open(page);
  const slots = await centers(page);
  const first = await page.locator('[data-edit-slot="0"]').boundingBox();
  const second = await page.locator('[data-edit-slot="1"]').boundingBox();
  const gap = second!.x - first!.x - first!.width;
  expect(gap).toBeGreaterThan(4);
  await page.mouse.move(slots[3].x, slots[3].y);
  await page.mouse.down();
  await page.mouse.move(second!.x - 2, slots[1].y, { steps: 5 });
  await expect(page.locator(".lifted")).toHaveCount(1);
  await expect(page.locator(".outside-deck")).toHaveCount(0);
  await page.mouse.up();
  const expected = [...STARTER_DECK];
  expected.splice(1, 0, ...expected.splice(3, 1));
  expect(await order(page)).toEqual(expected);
});
