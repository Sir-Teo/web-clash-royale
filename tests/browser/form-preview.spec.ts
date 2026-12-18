import { expect, test } from "@playwright/test";

const key = "browser-royale.profile.v1";
test.beforeEach(async ({page}) => {
  await page.setViewportSize({width: 320, height: 568});
  await page.addInitScript(key => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      version: 1, seenTutorial: true, music: false, sound: false,
      hero: "giant", evolution: "archers",
    }));
  }, key);
  await page.goto("/");
  await page.locator('[data-nav="cards"]').click();
});

test("comparing forms leaves the deck alone until equipped and refreshes filtered portraits", async ({page}) => {
  const search = page.locator("#card-search");
  const knight = page.locator('[data-collection="knight"]');
  const slot = page.locator('[data-edit-slot="0"]');
  const save = () => page.evaluate(key => localStorage.getItem(key), key);
  const before = await save();
  await search.fill("knight");
  await knight.click();
  await page.locator("#preview-hero").click();
  await expect(page.locator("#form-notes")).toContainText("Replaces Giant");
  await expect(page.locator(".ability-info")).toContainText("Triumphant Taunt");
  await expect(page.locator(".detail-art")).toHaveAttribute("data-card-form", "hero");
  expect(await save()).toBe(before);
  await page.locator("#equip-preview").click();
  await expect(page.locator("#preview-hero")).toHaveAccessibleName("Hero, equipped");
  await page.locator("#preview-evo").click();
  await expect(page.locator("#form-notes")).toContainText("Replaces Archers");
  await expect(page.locator("#form-notes")).toContainText("Removes this card’s Hero");
  await expect(page.locator("#form-notes")).toContainText("0/6 shards");
  await page.locator("#card-back").click();
  await expect(knight).toBeFocused();
  await expect(search).toHaveValue("knight");
  for (const button of [knight,slot]) {
    await expect(button).toHaveAccessibleName(/Knight, Hero/);
    await expect(button.locator('image[href$="portrait-hero-knight.webp"]')).toHaveCount(1);
  }
  await search.clear();
  await expect(page.locator('[data-collection="giant"]')).toHaveAttribute("data-card-form", "");
  await expect(page.locator('[data-collection="archers"]')).toHaveAttribute("data-card-form", "evo");
  await knight.click();
  await page.locator("#preview-evo").click();
  await page.locator("#equip-preview").click();
  await page.locator("#card-back").click();
  await expect(slot).toHaveAttribute("data-card-form", "evo");
  await expect(page.locator('[data-collection="archers"]')).toHaveAttribute("data-card-form", "");
  await page.reload();
  await expect(page.locator('#deck-preview [data-native-card="knight"]')).toHaveAttribute("data-card-form", "evo");
});

test("a temporary Evolution follows the trial into practice and its replay only", async ({page}) => {
  await page.locator('[data-collection="knight"]').click();
  await page.locator("#preview-evo").click();
  await page.locator("#try-card-practice").click();
  const yours = page.locator('[data-practice-side="yours"] [data-native-card="knight"]');
  const opponent = page.locator('[data-practice-side="opponent"] [data-native-card="knight"]');
  await expect(yours).toHaveAttribute("data-card-form", "evo");
  await expect(opponent).toHaveAttribute("data-card-form", "");
  await page.locator("#practice-deck").selectOption("0");
  await expect(yours).toHaveAttribute("data-card-form", "");
  await page.locator("#practice-deck").selectOption("previous");
  await expect(yours).toHaveAttribute("data-card-form", "evo");
  await yours.click();
  await expect(page.locator(".ability-info")).toContainText("2 cycles");
  await expect(page.locator("#equip-preview")).toHaveCount(0);
  await page.locator("#card-back").click();
  await page.locator("#start-practice").click();
  await page.getByRole("button", {name: "Pause battle", exact: true}).click();
  await page.locator("#inspect-battle-deck").click();
  await expect(page.locator('[data-battle-card="0"]')).toHaveAttribute("data-card-form", "evo");
  await page.locator("#battle-deck-back").click();
  await page.locator("#surrender-button").click();
  await expect(page.locator("#rematch")).toBeVisible({timeout: 30000});
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key);
  expect(saved.evolution).toBe("archers");
  expect(saved.hero).toBe("giant");
  expect(saved.history[0].replay.evolution).toBe("knight");
  await page.locator("#change-practice-matchup").click();
  await expect(yours).toHaveAttribute("data-card-form", "evo");
});

test("the form pickers keep trials, search and ranked eligibility separate from equipping", async ({page}) => {
  await page.keyboard.press("Escape");
  await page.locator("#open-road").click();
  await page.locator("#hero-picker").click();
  await expect(page.locator("[data-form-card]").first()).toHaveAttribute("data-form-card", "giant");
  await page.locator('[data-form-filter="deck"]').click();
  await expect(page.locator('[data-form-card="bowler"]')).toBeHidden();
  await page.locator("#form-search").fill("stone swish");
  await expect(page.locator(".search-status")).toContainText("No cards");
  await page.locator('[data-form-filter="all"]').click();
  const trial = page.locator('[data-form-trial="bowler"]');
  await trial.click();
  await expect(page.locator("#card-trial-back")).toHaveText("Back to Heroes");
  await page.locator('[data-trial-slot="1"]').click();
  await expect(page.locator('[data-practice-side="yours"] [data-native-card="bowler"]')).toHaveAttribute("data-card-form", "hero");
  await page.locator("#practice-back").click();
  await page.locator("#card-trial-back").click();
  await expect(trial).toBeFocused();
  await expect(page.locator("#form-search")).toHaveValue("stone swish");
  await page.locator("#hero-back").click();
  await page.locator("#evolution-picker").click();
  await expect(page.locator(".equipped progress")).toHaveAttribute("value", "0");
  await page.locator('[data-form-filter="ranked"]').click();
  await expect(page.locator(".search-status")).toContainText("Collect six shards");
  await page.locator('[data-form-filter="deck"]').click();
  await page.locator('[data-form-trial="knight"]').click();
  await expect(page.locator("#practice-back")).toHaveText("Back to Evolutions");
  await page.locator("#practice-back").click();
  await expect(page.locator('[data-form-filter="deck"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-form-trial="knight"]')).toBeFocused();
  await expect(page.locator(".form-summary")).toContainText("Archers");
});
