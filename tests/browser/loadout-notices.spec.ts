import { expect, test } from "@playwright/test";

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
      }),
    );
  });
  await page.goto("/");
  const button = page.locator("#battle-button");
  const notice = page.locator("#battle-form-note");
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
  await expect(button).not.toHaveAttribute("aria-describedby");
  await page.locator(".mode-select").click();
  await page.locator('[data-mode="classic"]').click();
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
