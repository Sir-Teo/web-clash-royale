import { CURRENT_RULES } from "../../src/game/match-pacing";
import { test, expect, type Page } from "@playwright/test";
import sharp from "sharp";
import { STARTER_DECK, PRESETS } from "../../src/game/cards";
import { expectedCards } from "./native-assets";
const key = "browser-royale.profile.v1";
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
const code = "BRA-DECK-1:" + shared.join(",");
const saved = (page: Page) =>
  page.evaluate((key) => localStorage.getItem(key), key);
test("repeated adoption of a shared code preserves the original deck Undo", async ({
  page,
}) => {
  const before = JSON.parse((await saved(page))!);
  await open(page);
  await preview(page);
  await page.locator("#code-deck-slot").selectOption("1");
  await page.locator("#use-code-deck").click();
  expect(JSON.parse((await saved(page))!).activeDeck).toBe(1);
  await page.locator("#use-code-deck").click();
  await page.locator("#undo-code-deck").click();
  expect(JSON.parse((await saved(page))!)).toEqual(before);
});
test("repeated adoption retries storage while retaining the original Undo", async ({
  page,
}) => {
  const before = JSON.parse((await saved(page))!);
  await open(page);
  await preview(page);
  await page.locator("#code-deck-slot").selectOption("1");
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    (window as any).__restoreDeckStorage = () =>
      Object.defineProperty(Storage.prototype, "setItem", {
        configurable: true,
        writable: true,
        value: original,
      });
    Object.defineProperty(Storage.prototype, "setItem", {
      configurable: true,
      writable: true,
      value() {
        throw new DOMException("Blocked", "QuotaExceededError");
      },
    });
  });
  await page.locator("#use-code-deck").click();
  await expect(page.locator(".deck-code-notice")).toContainText(
    "selected for this session",
  );
  expect(JSON.parse((await saved(page))!)).toEqual(before);
  await page.evaluate(() => (window as any).__restoreDeckStorage());
  await page.locator("#use-code-deck").click();
  await expect(page.locator(".deck-code-notice")).toContainText(
    "selected and saved",
  );
  expect(JSON.parse((await saved(page))!).activeDeck).toBe(1);
  await page.locator("#undo-code-deck").click();
  expect(JSON.parse((await saved(page))!)).toEqual(before);
});
async function open(page: Page) {
  await page
    .getByRole("button", { name: `Cards ${expectedCards}`, exact: true })
    .click();
  await page.getByRole("button", { name: "Deck codes", exact: true }).click();
}
async function preview(page: Page) {
  await page.getByLabel("PASTE A SHARED DECK CODE", { exact: true }).fill(code);
  await page.getByRole("button", { name: "Preview deck", exact: true }).click();
  await expect(page.locator("[data-code-card]")).toHaveCount(8);
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(
    ({ key, deck, decks }) => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            (window as any).__copiedDeck = text;
          },
        },
      });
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

test("copies only the active deck, previews without mutation, selects a slot, undoes and persists", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const before = JSON.parse((await saved(page))!);
  await open(page);
  await page
    .getByRole("button", { name: "Copy deck code", exact: true })
    .click();
  await expect(page.locator("#deck-code-copy-status")).toHaveText(
    "Deck code copied.",
  );
  expect(await page.evaluate(() => (window as any).__copiedDeck)).toBe(
    "BRA-DECK-1:" + before.deck.join(","),
  );
  expect(JSON.parse((await saved(page))!)).toEqual(before);
  await preview(page);
  expect(
    await page
      .locator("[data-code-card]")
      .evaluateAll((els) =>
        els.map((e) => (e as HTMLElement).dataset.codeCard),
      ),
  ).toEqual(shared);
  await page
    .getByLabel("Destination battle deck", { exact: true })
    .selectOption("1");
  await page.locator("[data-code-card]").first().click();
  await page
    .getByRole("button", { name: "Back to deck codes", exact: true })
    .click();
  await expect(
    page.getByLabel("Destination battle deck", { exact: true }),
  ).toHaveValue("1");
  expect(JSON.parse((await saved(page))!)).toEqual(before);
  await page
    .getByRole("button", { name: "Use this deck", exact: true })
    .scrollIntoViewIfNeeded();
  await page.evaluate(async () => {
    const files = new Set(
      [
        ...document.querySelectorAll<SVGImageElement>(
          "#shared-deck-preview image",
        ),
      ].map((e) => e.href.baseVal),
    );
    await Promise.all(
      [...files].map((src) => {
        const image = new Image();
        image.src = src;
        return image.decode();
      }),
    );
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
  await page.screenshot({
    path: info.outputPath("deck-code-preview.png"),
    fullPage: false,
    animations: "disabled",
  });
  await page
    .getByRole("button", { name: "Use this deck", exact: true })
    .click();
  await expect(page.locator(".deck-code-notice")).toContainText(
    "Battle deck 2 selected and saved.",
  );
  let current = JSON.parse((await saved(page))!);
  expect(current.deck).toEqual(shared);
  expect(current.activeDeck).toBe(1);
  expect(current.decks[0]).toEqual(before.decks[0]);
  expect(current.decks[2]).toEqual(before.decks[2]);
  expect(current.gold).toBe(before.gold);
  expect(current.history).toEqual(before.history);
  await page
    .getByRole("button", { name: "Undo deck change", exact: true })
    .click();
  expect(JSON.parse((await saved(page))!)).toEqual(before);
  await page
    .getByRole("button", { name: "Use this deck", exact: true })
    .click();
  await page.reload();
  await expect
    .poll(
      () =>
        page
          .locator("#deck-preview [data-card-info]")
          .evaluateAll((els) =>
            els.map((e) => (e as HTMLElement).dataset.cardInfo),
          ),
      { timeout: 15000 },
    )
    .toEqual(shared);
  current = JSON.parse((await saved(page))!);
  expect(current.trophies).toBe(before.trophies);
  expect(current.chests).toEqual(before.chests);
  expect(errors).toEqual([]);
});

test("rejects invalid codes, hides stale previews and keeps phone controls and focus usable", async ({
  page,
}, info) => {
  const before = await saved(page);
  await open(page);
  const input = page.getByLabel("PASTE A SHARED DECK CODE", { exact: true });
  for (const value of [
    "CR1.not-a-deck",
    "BRA-DECK-1:" + Array(8).fill("knight").join(","),
    "BRA-DECK-1:constructor," + shared.slice(1).join(","),
  ]) {
    await input.fill(value);
    await page
      .getByRole("button", { name: "Preview deck", exact: true })
      .click();
    await expect(page.getByRole("alert")).toBeVisible();
    expect(await saved(page)).toBe(before);
  }
  await preview(page);
  await input.fill("invalid");
  await expect(
    page.getByRole("button", { name: "Use this deck", exact: true }),
  ).not.toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Practice against this deck",
      exact: true,
    }),
  ).not.toBeVisible();
  expect(await saved(page)).toBe(before);
  await preview(page);
  const close = page.getByRole("button", { name: "Close dialog", exact: true }),
    back = page.getByRole("button", {
      name: "Back to deck builder",
      exact: true,
    });
  await close.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(back).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  if (info.project.name !== "desktop")
    await page.setViewportSize({ width: 320, height: 740 });
  const use = page.getByRole("button", { name: "Use this deck", exact: true });
  const practice = page.getByRole("button", {
    name: "Practice against this deck",
    exact: true,
  });
  await practice.scrollIntoViewIfNeeded();
  expect((await practice.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await use.scrollIntoViewIfNeeded();
  expect((await use.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  if (info.project.name !== "desktop") {
    await page.setViewportSize({ width: 844, height: 390 });
    await back.scrollIntoViewIfNeeded();
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      await back.evaluate((e) => {
        const b = e.getBoundingClientRect(),
          d = e.closest(".modal")!.getBoundingClientRect();
        return Math.min(b.bottom, d.bottom) - Math.max(b.top, d.top);
      }),
    ).toBeGreaterThanOrEqual(44);
  }
  await back.click();
  await expect(
    page.getByRole("heading", {
      name: "Build your winning eight",
      exact: true,
    }),
  ).toBeVisible();
  expect(await saved(page)).toBe(before);
});

test("offers manual selection when clipboard APIs are unavailable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 300 });
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw new DOMException("Denied", "NotAllowedError");
        },
      },
    });
    document.execCommand = () => false;
  });
  const before = await saved(page);
  await open(page);
  await page
    .getByRole("button", { name: "Copy deck code", exact: true })
    .click();
  const status = page.locator("#deck-code-copy-status");
  await expect(status).toHaveText("Select and copy the code above.");
  const text = page.getByLabel("YOUR CURRENT DECK", { exact: true });
  await expect(text).toBeFocused();
  await expect(text).toBeInViewport({ ratio: 1 });
  await expect(status).toBeInViewport({ ratio: 1 });
  expect(
    await text.evaluate((e) => {
      const t = e as HTMLTextAreaElement;
      return [t.selectionStart, t.selectionEnd, t.value.length];
    }),
  ).toEqual([
    0,
    (await text.inputValue()).length,
    (await text.inputValue()).length,
  ]);
  expect(await saved(page)).toBe(before);
});

test("validating a code reveals the error or the deck before its adoption action", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 300 });
  const before = await saved(page);
  await open(page);
  const input = page.locator("#shared-deck-code");
  const submit = page.getByRole("button", {
    name: "Preview deck",
    exact: true,
  });
  await input.fill("not a deck code");
  await submit.evaluate((button) => button.scrollIntoView({ block: "end" }));
  await submit.press("Enter");
  const error = page.getByRole("alert");
  await expect(error).toBeInViewport({ ratio: 0.99 });
  await expect(submit).toBeFocused();
  await expect(submit).toBeInViewport({ ratio: 0.99 });
  await expect(input).toHaveAccessibleDescription(/starting with BRA-DECK-1/);
  await page.screenshot({
    path: info.outputPath("compact-code-error.png"),
    animations: "disabled",
  });
  await input.fill(code);
  await expect(input).not.toHaveAttribute("aria-invalid", "true");
  await submit.press("Enter");
  const heading = page.getByRole("heading", {
    name: "Shared deck",
    exact: true,
  });
  const cards = page.locator("[data-code-card]");
  await expect(heading).toBeInViewport({ ratio: 0.99 });
  await expect(cards.first()).toBeFocused();
  await expect(cards.first()).toBeInViewport({ ratio: 0.99 });
  await expect(page.locator("#use-code-deck")).not.toBeInViewport();
  await page.screenshot({
    path: info.outputPath("compact-shared-code-preview.png"),
    animations: "disabled",
  });
  await page.keyboard.press("Tab");
  await expect(cards.nth(1)).toBeFocused();
  expect(await saved(page)).toBe(before);
});

test("previewing without adoption returns to the original builder at the same scroll position", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const before = await saved(page);
  await page.locator('[data-nav="cards"]').click();
  const dialog = page.getByRole("dialog");
  const opener = page.locator("#deck-codes");
  const original = await opener.elementHandle();
  await page.locator("#card-search").fill("ice spirit");
  await expect(
    dialog.locator("[data-edit-slot].native-card-ready"),
  ).toHaveCount(8);
  await expect(
    dialog.locator("[data-collection].native-card-ready"),
  ).toHaveCount(1);
  await page.mouse.move(0, 0);
  await page.keyboard.press("Shift+Tab");
  await expect(opener).toBeFocused();
  await opener.evaluate((button) => button.scrollIntoView({ block: "center" }));
  await dialog.evaluate(() => document.fonts.ready.then(() => undefined));
  const capture = async (label: string) =>
    sharp(
      await dialog.screenshot({
        path: info.outputPath(`builder-${label}-code.png`),
        animations: "disabled",
        style:
          ".modal-backdrop { background: #0b1521 !important; backdrop-filter: none !important; }",
      }),
    )
      .ensureAlpha()
      .raw()
      .toBuffer();
  const reference = await capture("before");
  const scroll = await dialog.evaluate((element) => element.scrollTop);
  expect(scroll).toBeGreaterThan(0);
  await opener.press("Enter");
  await preview(page);
  await page.mouse.move(0, 0);
  await page.locator("#deck-code-back").press("Enter");
  await expect(opener).toBeFocused();
  await expect(opener).toBeInViewport({ ratio: 0.99 });
  expect(await dialog.evaluate((element) => element.scrollTop)).toBe(scroll);
  expect(
    await opener.evaluate((element, node) => element === node, original),
  ).toBe(true);
  // Chromium can round antialiased corner pixels one channel value
  // differently when compositing the dialog a second time.
  const after = await capture("after");
  expect(after.length).toBe(reference.length);
  let changed = 0;
  for (let i = 0; i < after.length; i++) {
    if (after[i] === reference[i]) continue;
    expect(Math.abs(after[i] - reference[i])).toBe(1);
    changed++;
  }
  expect(changed).toBeLessThanOrEqual(8);
  await opener.press("Enter");
  await page.setViewportSize({ width: 320, height: 568 });
  await page.locator("#deck-code-back").press("Enter");
  await expect(opener).toBeFocused();
  await expect(opener).toBeInViewport({ ratio: 0.99 });
  const outline = await opener.evaluate((button) => {
    const style = getComputedStyle(button);
    const outset =
      parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
    const bounds = button.getBoundingClientRect();
    return button.matches(":focus-visible")
      ? { right: bounds.right + outset, bottom: bounds.bottom + outset }
      : null;
  });
  expect(outline).not.toBeNull();
  const note = (await page.locator(".builder-sharing p").boundingBox())!;
  const footer = (await page.locator(".builder-footer").boundingBox())!;
  expect(outline!.right).toBeLessThanOrEqual(note.x);
  expect(outline!.bottom).toBeLessThanOrEqual(footer.y);
  await expect(page.locator("#card-search")).toHaveValue("ice spirit");
  expect(await saved(page)).toBe(before);
  await page.screenshot({
    path: info.outputPath("builder-return-after-rotation.png"),
    animations: "disabled",
  });
});

test("keeps adoption and Undo available when browser storage refuses writes", async ({
  page,
}) => {
  const before = await saved(page);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Full", "QuotaExceededError");
    };
  });
  await open(page);
  await preview(page);
  await page
    .getByRole("button", { name: "Use this deck", exact: true })
    .click();
  await expect(page.locator(".deck-code-notice")).toContainText(
    "selected for this session",
  );
  await expect(
    page.getByLabel("YOUR CURRENT DECK", { exact: true }),
  ).toHaveValue(code);
  expect(await saved(page)).toBe(before);
  await page
    .getByRole("button", { name: "Undo deck change", exact: true })
    .click();
  await expect(page.locator(".deck-code-notice")).toContainText(
    "restored for this session",
  );
  expect(await saved(page)).toBe(before);
  await expect(
    page.getByLabel("YOUR CURRENT DECK", { exact: true }),
  ).toHaveValue("BRA-DECK-1:" + JSON.parse(before!).deck.join(","));
});

test("practices the shared code with the active deck, repeats it and preserves saved decks and rewards", async ({
  page,
}, info) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const state = () => page.evaluate(() => (window as any).__arena?.state);
  await expect
    .poll(async () => (await state())?.loadedCards, { timeout: 60000 })
    .toBe(expectedCards);
  await page.locator(".mode-select").click();
  await page.locator('[data-mode="double"]').click();
  const before = JSON.parse((await saved(page))!);
  await open(page);
  await preview(page);
  await page
    .getByLabel("Destination battle deck", { exact: true })
    .selectOption("2");
  await page.locator('[data-code-card="hog-rider"]').click();
  await page
    .getByRole("button", { name: "Back to deck codes", exact: true })
    .click();
  const practice = page.getByRole("button", {
    name: "Practice against this deck",
    exact: true,
  });
  await expect(practice).toHaveAttribute(
    "aria-describedby",
    "practice-code-note",
  );
  await expect(page.locator("#practice-code-note")).toContainText(
    "against your active battle deck. No trophies or rewards.",
  );
  expect(JSON.parse((await saved(page))!)).toEqual(before);
  await practice.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: info.outputPath("practice-shared-code.png"),
    animations: "disabled",
  });
  if (await page.evaluate(() => navigator.maxTouchPoints > 0))
    await practice.tap();
  else {
    await practice.focus();
    await practice.press("Enter");
  }
  for (let round = 0; round < 2; round++) {
    await expect(page.locator("#battle-intro")).toHaveAttribute(
      "data-clip",
      "pvp_battle_start_training",
    );
    await expect(page.locator(".competitor.enemy b")).toHaveText("Shared deck");
    await expect(page.locator(".competitor.enemy div > span")).toHaveText(
      "Deck code · Training camp · Practice AI",
    );
    expect((await state()).enemyDeck).toEqual(shared);
    expect(
      (await state()).hand.every((id: string) => before.deck.includes(id)),
    ).toBe(true);
    await expect
      .poll(async () => (await state()).actions, { timeout: 30000 })
      .toBeGreaterThan(0);
    await page
      .getByRole("button", { name: "Pause battle", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Leave battle", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Practice again", exact: true }),
    ).toBeVisible({ timeout: 20000 });
    await expect(page.locator(".practice-result-note")).toHaveText(
      "Practice AI · no trophies or rewards",
    );
    const after = JSON.parse((await saved(page))!);
    for (const field of [
      "deck",
      "decks",
      "activeDeck",
      "gold",
      "trophies",
      "best",
      "chests",
      "wins",
      "crowns",
    ])
      expect(after[field]).toEqual(before[field]);
    expect(after.battles).toBe(before.battles + round + 1);
    expect(after.history[0]).toMatchObject({
      mode: "training",
      opponent: "Shared deck",
      opponentType: "ai",
      playerName: before.name,
      replay: {
        version: CURRENT_RULES,
        rulesFamily: "origin",
        mode: "training",
        deck: before.deck,
        enemyDeck: shared,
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
  expect((await state()).enemyDeck).toEqual(shared);
  await page.locator("#replay-seek").fill("100");
  await expect(page.locator("#replay-play")).toHaveAttribute(
    "aria-label",
    "Restart replay",
  );
  await page.locator("#replay-exit").click();
  await expect(page.locator("#watch-replay")).toBeFocused();
  await page.locator("#return-home").click();
  await expect(page.locator("#mode-name")).toHaveText("Double elixir");
  await open(page);
  await expect(page.locator("#current-deck-code")).toHaveValue(
    "BRA-DECK-1:" + before.deck.join(","),
  );
  await expect(
    page.getByRole("button", {
      name: "Practice against this deck",
      exact: true,
    }),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});
