import { expect, test } from "@playwright/test";
import { waitForOpening } from "./battle-ready";

test("the battle button reflects a locked form when switching modes", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        sound: false,
        music: false,
        evolution: "knight",
        useLevels: true,
      }),
    );
  });
  await page.goto("/");
  const button = page.locator("#battle-button");
  const notice = page.locator("#battle-form-note");
  const knight = page.locator('#deck-preview [data-card-info="knight"]');
  await expect(knight).toHaveAttribute("data-card-level", "1");
  await expect(button).toHaveAccessibleName("Battle");
  await expect(notice).toHaveText("Evo locked · 0/6");
  await expect(button).toHaveAccessibleDescription("Evo locked · 0/6");
  for (const size of [
    { width: 320, height: 568 },
    { width: 844, height: 390 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(size);
    await expect(notice).toBeVisible();
    await expect
      .poll(() =>
        button.evaluate((b) => {
          const box = b.getBoundingClientRect();
          const note = b.querySelector("small")!.getBoundingClientRect();
          return (
            note.left >= box.left &&
            note.right <= box.right &&
            note.top >= box.top &&
            note.bottom <= box.bottom
          );
        }),
      )
      .toBe(true);
  }
  await page.locator(".mode-select").click();
  await page.locator('[data-mode="training"]').click();
  await expect(notice).toBeHidden();
  await expect(knight).toHaveAttribute("data-card-level", "11");
  await expect(button).not.toHaveAttribute("aria-describedby");
  await page.locator(".mode-select").click();
  await page.locator('[data-mode="classic"]').click();
  await expect(knight).toHaveAttribute("data-card-level", "1");
  await expect(notice).toBeVisible();
  await page.locator('[data-deck="1"]').click();
  const hasKnight = await page
    .locator('#deck-preview [data-card-info="knight"]')
    .count();
  expect(await notice.isVisible()).toBe(!!hasKnight);
});

test("an unrestricted deck can still be shared with another browser", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        sound: false,
        music: false,
        deck: [
          "archer-queen",
          "monk",
          "boss-bandit",
          "giant",
          "knight",
          "fireball",
          "arrows",
          "goblins",
        ],
      }),
    );
  });
  await page.goto("/");
  await page.locator("#share-deck").click();
  const format = page.getByLabel("Share format");
  const copy = page.locator("#copy-battle-deck-code");
  const link = page.locator("#battle-deck-code-value");
  await format.selectOption("game");
  await expect(copy).toBeDisabled();
  await expect(link).toHaveValue("");
  await expect(page.locator("#battle-code-status")).toContainText(
    "3 Champions",
  );
  await format.selectOption("arena");
  await expect(copy).toBeEnabled();
  await expect(link).toHaveValue(/#deck=.*archer-queen.*monk.*boss-bandit/);
  await expect(page.locator("#battle-code-status")).toBeEmpty();
});

test("a shared deck with three Champions plays as practice without changing trophies", async ({
  page,
}) => {
  test.setTimeout(180000);
  const key = "browser-royale.profile.v1";
  const deck = [
    "monk",
    "archer-queen",
    "boss-bandit",
    "knight",
    "giant",
    "fireball",
    "arrows",
    "goblins",
  ];
  await page.addInitScript((key) => {
    localStorage.setItem(
      key,
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        sound: false,
        music: false,
        trophies: 350,
        best: 350,
        useLevels: true,
      }),
    );
  }, key);
  await page.goto("/");
  await page.locator('[data-nav="cards"]').click();
  await page.locator("#deck-codes").click();
  await page.locator("#shared-deck-code").fill("BRA-DECK-1:" + deck.join(","));
  await page.locator("#deck-code-form button").click();
  await expect(
    page.locator("#shared-deck-preview .deck-practice-note"),
  ).toContainText("two Champions");
  await page.locator("#use-code-deck").click();
  await page.locator("#deck-code-back").click();
  await expect(
    page.locator("#builder-editor .deck-practice-note"),
  ).toContainText("without trophies");
  await page.locator(".close-modal").click();
  await expect(page.locator("#battle-button")).toHaveAccessibleDescription(
    "Practice · No trophies",
  );
  await expect(
    page.locator('#deck-preview [data-card-info="knight"]'),
  ).toHaveAttribute("data-card-level", "11");
  await page.locator("#battle-button").click();
  await waitForOpening(page, 90000);
  await page.locator("#pause-button").click();
  await page.locator("#surrender-button").click();
  await expect(page.locator(".practice-result-note")).toContainText(
    "no trophies or rewards",
    { timeout: 30000 },
  );
  const saved = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!),
    key,
  );
  expect(saved.trophies).toBe(350);
  expect(saved.deck).toEqual(deck);
  expect(saved.history[0].practice).toBe(true);
  expect(saved.history[0].replay.deck).toEqual(deck);
  expect(saved.history[0].replay.levels).toBeUndefined();
});
