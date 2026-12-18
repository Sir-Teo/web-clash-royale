import { expect, test, type Page } from "@playwright/test";
import { STARTER_DECK, PRESETS } from "../../src/game/cards";

const key = "browser-royale.profile.v1";
const saved = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const initial = {
  version: 1,
  seenTutorial: true,
  music: false,
  sound: false,
  activeDeck: 0,
  deck: STARTER_DECK,
  decks: [STARTER_DECK, PRESETS[1].deck, PRESETS[2].deck],
};

test.use({ serviceWorkers: "block" });
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(
    ({ key, initial }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(initial));
    },
    { key, initial },
  );
  await page.goto("/");
  await page.locator('[data-nav="cards"]').click();
});

test("copy previews survive inspection, rotation and dismissal without editing a slot", async ({
  page,
}) => {
  const open = page.locator("#copy-saved-deck");
  await page.locator('[data-edit-slot="3"]').click();
  await page.locator("#card-search").fill("archers");
  await open.click();
  await expect(page.locator("[data-copy-slot]")).toHaveCount(2);
  await page.locator('[data-copy-slot="2"]').click();
  const existing = page.locator("#copy-existing [data-copy-card]");
  await expect(existing).toHaveCount(8);
  expect(
    await existing.evaluateAll((nodes) =>
      nodes.map((n) => n.getAttribute("data-native-card")),
    ),
  ).toEqual(initial.decks[2]);
  await expect(page.locator(".copy-removed")).toHaveCount(
    initial.decks[2].filter((id) => !initial.deck.includes(id)).length,
  );
  for (const [width, height] of [
    [320, 300],
    [390, 400],
    [320, 568],
    [320, 700],
    [390, 844],
    [568, 320],
    [844, 300],
    [844, 390],
    [1024, 768],
  ]) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(
        () =>
          page.locator(".modal").evaluate((el) => {
            const controls = [...el.querySelectorAll("button")].filter(
              (b) => b.offsetWidth,
            );
            return (
              el.scrollWidth <= el.clientWidth + 1 &&
              el.scrollHeight <= el.clientHeight + 1 &&
              controls.every((b) => {
                const r = b.getBoundingClientRect();
                return (
                  Math.min(r.width, r.height) >= 44 &&
                  b.contains(
                    document.elementFromPoint(
                      r.x + r.width / 2,
                      r.y + r.height / 2,
                    ),
                  )
                );
              })
            );
          }),
        { message: width + "x" + height },
      )
      .toBe(true);
  }
  await existing.last().click();
  await expect(page.locator("#card-back")).toHaveText("Back to deck copy");
  await page.setViewportSize({ width: 320, height: 300 });
  await page.keyboard.press("Escape");
  await expect(existing.last()).toBeFocused();
  await expect(page.locator("#copy-confirm")).toHaveText("Copy to Deck 3");
  await page.locator(".close-modal").click();
  await expect(open).toBeFocused();
  await expect(page.locator('[data-edit-slot="3"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#card-search")).toHaveValue("archers");
  expect(await saved(page)).toEqual(initial);
});

test("deck copies keep the original, support undo and redo, and reject identical targets", async ({
  page,
}) => {
  const open = page.locator("#copy-saved-deck");
  const grid = await page.locator("#collection-grid").elementHandle();
  await open.click();
  await page.locator('[data-copy-slot="1"]').click();
  await page.locator("#copy-confirm").click();
  await expect(page.locator("#deck-undo")).toBeFocused();
  expect(await grid!.evaluate((e) => e.isConnected)).toBe(true);
  const duplicated = [initial.deck, initial.deck, initial.decks[2]];
  expect(await saved(page)).toMatchObject({
    activeDeck: 1,
    deck: initial.deck,
    decks: duplicated,
  });
  await page.locator("#deck-undo").click();
  expect(await saved(page)).toMatchObject(initial);
  await page.locator("#deck-redo").click();
  await open.click();
  await page.locator('[data-copy-slot="0"]').click();
  await expect(page.locator("#copy-difference")).toHaveText(
    "Already identical",
  );
  await expect(page.locator("#copy-confirm")).toBeDisabled();
  await page.locator("#copy-cancel").click();
  await page.locator('[data-edit-slot="0"]').press("Alt+ArrowRight");
  await open.click();
  await page.locator('[data-copy-slot="0"]').click();
  await expect(page.locator("#copy-difference")).toHaveText("Order changes");
  await expect(page.locator("#copy-confirm")).toBeEnabled();
  await page.reload();
  const current = await saved(page);
  expect(current.activeDeck).toBe(1);
  expect(current.decks[0]).toEqual(initial.deck);
  expect(current.decks[1].slice(0, 2)).toEqual([
    initial.deck[1],
    initial.deck[0],
  ]);
});

test("a destination changed in another tab cannot be overwritten by an old preview", async ({
  page,
  context,
}) => {
  await page.locator("#copy-saved-deck").click();
  await page.locator('[data-copy-slot="1"]').click();
  const other = await context.newPage();
  await other.goto("/");
  await other.locator('[data-nav="cards"]').click();
  await other.locator('[data-builder-deck="1"]').click();
  await other.locator('[data-edit-slot="0"]').press("Alt+ArrowRight");
  await other.locator('[data-builder-deck="0"]').click();
  const latest = await saved(other);
  expect(latest.decks[1]).not.toEqual(initial.decks[1]);
  await page.locator("#copy-confirm").click();
  await expect(page.locator("#deck-edit-status")).toContainText(
    "changed in another tab",
  );
  await expect(page.locator("#deck-undo")).toBeDisabled();
  expect(await saved(page)).toEqual(latest);
});
