import { test, expect, type Page } from "@playwright/test";
import { STARTER_DECK, PRESETS } from "../../src/game/cards";
import {
  encodeArenaDeckLink,
  encodeGameDeckLink,
  encodeDeckCode,
} from "../../src/game/deck-code";

const key = "browser-royale.profile.v1";
const saved = (page: Page) =>
  page.evaluate((key) => localStorage.getItem(key), key);
const sample = PRESETS[1].deck;
const order = (page: Page) =>
  page
    .locator("[data-code-card]")
    .evaluateAll((cards) => cards.map((c) => c.getAttribute("data-code-card")));

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript((key) => {
    if (!localStorage.getItem(key))
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          music: false,
          sound: false,
          hero: "giant",
          evolution: "archers",
        }),
      );
  }, key);
  await page.goto("/");
});

test("share formats copy only the deck and keep manual selection on clipboard denial", async ({
  page,
}) => {
  const before = await saved(page);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          (window as any).copied = text;
        },
      },
      configurable: true,
    });
  });
  await page.locator("#share-deck").click();
  const format = page.getByLabel("Share format");
  const copy = page.locator("#copy-battle-deck-code");
  const field = page.locator("#battle-deck-code-value");
  for (const [kind, value] of [
    ["arena", encodeArenaDeckLink(STARTER_DECK, page.url())],
    ["game", encodeGameDeckLink(STARTER_DECK)],
    ["code", encodeDeckCode(STARTER_DECK)],
  ]) {
    await format.selectOption(kind);
    await expect(field).toHaveValue(value);
    await expect(page.locator("#battle-code-status")).toBeEmpty();
    await copy.click();
    await expect
      .poll(() => page.evaluate(() => (window as any).copied))
      .toBe(value);
  }
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
    document.execCommand = () => false;
  });
  await format.selectOption("game");
  await page.setViewportSize({ width: 320, height: 300 });
  await copy.click();
  await expect(field).toBeFocused();
  await expect(page.locator("#battle-code-status")).toHaveText(
    "Select and copy the link above.",
  );
  expect(
    await field.evaluate((el: HTMLTextAreaElement) =>
      el.value.slice(el.selectionStart, el.selectionEnd),
    ),
  ).toBe(encodeGameDeckLink(STARTER_DECK));
  for (const control of [
    format,
    field,
    copy,
    page.locator("#battle-code-back"),
  ])
    await expect(control).toBeInViewport({ ratio: 1 });
  expect(await saved(page)).toBe(before);
});

test("a browser deck link opens a preview once without applying or resending it", async ({
  page,
  context,
}) => {
  const before = await saved(page);
  const link = encodeArenaDeckLink(sample, page.url());
  const recipient = await context.newPage();
  await recipient.goto(link);
  await expect(recipient.locator("[data-code-card]").first()).toBeFocused();
  expect(await order(recipient)).toEqual(sample);
  expect(await saved(recipient)).toBe(before);
  expect(new URL(recipient.url()).hash).toBe("");
  await recipient.reload();
  await expect(recipient.locator("#share-deck")).toBeVisible();
  await expect(recipient.locator(".modal")).toHaveCount(0);
  await recipient.goto(link);
  await expect(recipient.locator("#shared-deck-preview")).toBeVisible();
  await recipient.locator("#deck-code-back").click();
  await expect(recipient.locator("#collection-grid")).toBeVisible();
  expect(await saved(recipient)).toBe(before);
});

test("a pasted game link previews, inspects and adopts cards without changing solo forms", async ({
  page,
}) => {
  const before = await saved(page);
  await page.locator('[data-nav="cards"]').click();
  await page.locator("#deck-codes").click();
  await page.locator("#deck-share-format").selectOption("game");
  const field = page.locator("#shared-deck-code");
  const submit = page.locator("#deck-code-form button");
  const link =
    encodeGameDeckLink(sample) + "&slots=1;0;0;0;0;0;0;0&tt=159000001";
  await field.fill(link);
  await submit.click();
  expect(await order(page)).toEqual(sample);
  await expect(page.locator("#deck-share-format")).toHaveValue("game");
  await page.setViewportSize({ width: 844, height: 390 });
  const cards = page.locator("[data-code-card]");
  await expect
    .poll(() =>
      cards.evaluateAll(
        (els) => new Set(els.map((el) => el.getBoundingClientRect().top)).size,
      ),
    )
    .toBe(1);
  await cards.last().click();
  await expect(page.locator("#card-back")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(cards.last()).toBeFocused();
  expect(await saved(page)).toBe(before);
  await page.locator("#code-deck-slot").selectOption("2");
  await page.locator("#use-code-deck").click();
  expect(JSON.parse((await saved(page))!)).toMatchObject({
    deck: sample,
    activeDeck: 2,
    hero: "giant",
    evolution: "archers",
  });
  await expect(page.locator("#current-deck-code")).toHaveValue(
    encodeGameDeckLink(sample),
  );
  await field.fill(link.replace("link.clashroyale.com", "example.org"));
  await submit.click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.locator("#use-code-deck")).toBeHidden();
  await page.locator("#undo-code-deck").click();
  await expect(page.locator(".deck-code-notice")).toContainText(
    "Previous decks restored",
  );
  expect(JSON.parse((await saved(page))!).deck).toEqual(STARTER_DECK);
});
