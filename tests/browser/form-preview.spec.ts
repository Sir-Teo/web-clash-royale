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
    await expect(button).toHaveClass(/native-card-ready/, { timeout: 30000 });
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

test("builder form controls keep filters, active edits and both sets of portraits in sync", async ({page}) => {
  const hero = page.locator("#builder-hero");
  const evolution = page.locator("#builder-evolution");
  await expect(hero).toContainText("Giant");
  await expect(evolution).toContainText("0/6 · Practice");
  await page.locator('[data-edit-slot="2"]').click();
  const search = page.locator("#card-search");
  await search.fill("knight");
  const grid = await page.locator("#collection-grid").elementHandle();
  await hero.click();
  await page.locator('[data-hero="knight"]').click();
  await expect(hero).toBeFocused();
  await expect(hero).toContainText("Knight");
  await expect(search).toHaveValue("knight");
  await expect(page.locator('[data-edit-slot="2"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-collection="knight"]')).toHaveAttribute("data-card-form","hero");
  await evolution.click();
  await expect(page.locator("#conflict-knight")).toContainText("Removes this card’s Hero");
  await page.locator('[data-evolution="knight"]').click();
  await expect(evolution).toBeFocused();
  await expect(evolution).toContainText("Knight");
  await expect(hero).toContainText("Choose");
  await search.clear();
  for (const [id, form] of [["giant",""],["archers",""],["knight","evo"]]) {
    await expect(page.locator(`[data-collection="${id}"]`)).toHaveAttribute("data-card-form",form);
    await expect(page.locator(`[data-edit-slot][data-native-card="${id}"]`)).toHaveAttribute("data-card-form",form);
  }
  await evolution.click();
  await page.locator('[data-evolution="knight"]').click();
  await expect(evolution).toContainText("Choose");
  await hero.click();
  await page.keyboard.press("Escape");
  await expect(hero).toBeFocused();
  expect(await grid!.evaluate(el => el.isConnected)).toBe(true);
});

test("a stale form picker cannot remove another tab’s newly equipped Hero", async ({page,context}) => {
  await page.locator("#builder-hero").click();
  const newer = await context.newPage();
  await newer.goto("/");
  await newer.locator('[data-nav="cards"]').click();
  await newer.locator("#builder-hero").click();
  await newer.locator('[data-hero="knight"]').click();
  await expect(newer.locator("#builder-hero")).toContainText("Knight");
  await page.bringToFront();
  await page.locator('[data-hero="giant"]').click();
  await expect(page.locator(".road-receipt")).toContainText("Forms changed in another tab");
  await page.locator("#hero-back").click();
  await expect(page.locator("#builder-hero")).toContainText("Knight");
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).hero, key)).toBe("knight");
});

test("form actions stay clear of the pinned controls while comparing forms", async ({page}) => {
  await page.locator('[data-collection="knight"]').click();
  for (const [width, height] of [[320,568], [568,320], [844,390], [1024,680]]) {
    await page.setViewportSize({width,height});
    for (const form of ["hero", "evo"]) {
      const button = page.locator("#preview-" + form);
      await button.click();
      await expect(button).toBeFocused();
      await expect.poll(() => page.locator(".form-preview").evaluate(section => {
        const top = document.querySelector(".modal-heading")!.getBoundingClientRect().bottom;
        const bottom = document.querySelector(".card-detail-footer")!.getBoundingClientRect().top;
        return [...section.querySelectorAll("button")].every(el => {
          const r = el.getBoundingClientRect();
          return r.top >= top && r.bottom <= bottom &&
            el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        });
      }), {message: form + " controls at " + width + "x" + height}).toBe(true);
    }
  }
});

test("compare from the Hero picker and return through search and the active deck edit", async ({ page }) => {
  await page.locator('[data-edit-slot="2"]').click();
  await page.locator("#card-search").fill("goblin");
  await page.locator("#builder-hero").click();
  const deck = page.locator('[data-form-filter="deck"]');
  await deck.click();
  const search = page.locator("#form-search");
  await search.fill("taunt");
  const portrait = page.locator('[data-inspect-form="knight"]');
  await portrait.click();
  await expect(page.locator("#preview-hero")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".ability-info")).toContainText("Shield · 512");
  await expect(page.locator("#form-notes")).toContainText("Replaces Giant");
  await page.locator("#preview-evo").click();
  await expect(page.locator("#form-notes")).toContainText("Replaces Archers");
  await expect(page.locator("#use-card")).toHaveCount(0);
  await page.locator("#try-card-practice").click();
  await expect(page.locator('[data-practice-side="yours"] [data-native-card="knight"]')).toHaveAttribute("data-card-form", "evo");
  await page.locator("#practice-back").click();
  await expect(page.locator("#try-card-practice")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(portrait).toBeFocused();
  await expect(page.locator(".form-summary")).toContainText("Giant");
  await portrait.click();
  await page.locator("#equip-preview").click();
  await expect(page.locator("#preview-hero")).toHaveAccessibleName("Hero, equipped");
  await page.setViewportSize({width: 568, height: 320});
  await page.locator(".close-modal").click();
  await expect(portrait).toBeFocused();
  await expect(portrait).toBeInViewport();
  await expect(search).toHaveValue("taunt");
  await expect(deck).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".form-summary")).toContainText("Knight");
  await page.locator("#hero-back").click();
  await expect(page.locator("#builder-hero")).toContainText("Knight");
  await expect(page.locator("#card-search")).toHaveValue("goblin");
  await expect(page.locator('[data-edit-slot="2"]')).toHaveAttribute("aria-pressed", "true");
});

test("all 63 picker portraits open the selected form and return without changing ownership", async ({ page }) => {
  await page.keyboard.press("Escape");
  await page.locator("#open-road").click();
  const saved = () => page.evaluate(k => localStorage.getItem(k), key);
  const before = await saved();
  for (const [kind, form, count] of [["hero","hero",18], ["evolution","evo",45]] as const) {
    await page.locator("#" + kind + "-picker").click();
    const buttons = page.locator("[data-inspect-form]");
    await expect(buttons).toHaveCount(count);
    await buttons.first().click();
    await page.locator("#card-back").click();
    const issues = await page.evaluate(async form => {
      const errors: string[] = [];
      for (const portrait of document.querySelectorAll<HTMLButtonElement>("[data-inspect-form]")) {
        const id = portrait.dataset.inspectForm!;
        await portrait.querySelector("img")!.decode();
        portrait.click();
        const panel = document.querySelector(".modal")!;
        const art = panel.querySelector<HTMLElement>(".detail-art")!;
        if (art.dataset.nativeCard !== id || art.dataset.cardForm !== form ||
            !panel.querySelector(".ability-info") || panel.scrollWidth > panel.clientWidth + 1)
          errors.push(id + " details");
        panel.querySelector<HTMLButtonElement>("#card-back")!.click();
        if (document.activeElement !== portrait) errors.push(id + " focus");
        await new Promise(requestAnimationFrame);
      }
      return errors;
    }, form);
    expect(issues).toEqual([]);
    await page.locator("#" + kind + "-back").click();
  }
  expect(await saved()).toBe(before);
});

test("shard inventory distinguishes ranked and practice forms and keeps search through equipping", async ({page}) => {
  await page.evaluate(key => {
    const profile = JSON.parse(localStorage.getItem(key)!);
    profile.inventory = {
      bank: 0, gems: 100, prestige: 0, claimed: [], tower: {}, wins: {}, copies: {}, levels: {}, wild: {},
      shards: { archers: 6, knight: 3, barbarians: 12, "archer-queen": 6 },
    };
    localStorage.setItem(key, JSON.stringify(profile));
  }, key);
  await page.reload();
  await page.locator('[data-nav="upgrades"]').click();
  const search = page.locator("#upgrade-search");
  await search.fill("knight");
  await page.locator("#show-inventory").click();
  const shards = page.locator(".inventory-shards");
  await shards.locator("summary").click();
  await expect(shards.locator("button")).toHaveCount(3);
  await expect(shards).toContainText("Evolution unavailable");
  await expect(shards.locator('[data-shard-card="archer-queen"]')).toHaveCount(0);
  await expect(shards.locator("button").first()).toContainText("Archers · Equipped");
  await expect(shards.locator('[data-shard-card="archers"]')).toContainText("Ranked unlocked");
  await expect(shards.locator('[data-shard-card="barbarians"]')).toContainText("12 shards");
  const knight = shards.locator('[data-shard-card="knight"]');
  await expect(knight.locator("progress")).toHaveAttribute("value","3");
  await knight.click();
  await expect(page.locator("#form-notes")).toContainText("3/6 shards");
  await expect(page.locator("#form-notes")).toContainText("Replaces Archers");
  await page.locator("#equip-preview").click();
  await page.locator("#card-back").click();
  await expect(knight).toBeFocused();
  await expect(knight).toBeInViewport();
  await expect(shards.locator("button").first()).toContainText("Knight · Equipped");
  await expect(search).toHaveValue("knight");
  await expect(page.locator('[data-inspect-upgrade="knight"] img')).toHaveAttribute("src", /portrait-evo-knight/);
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!),key);
  expect(saved.evolution).toBe("knight");
  expect(saved.inventory.shards.knight).toBe(3);
});

test("a stale comparison keeps a newer Hero and refreshes the original filtered picker", async ({page,context}) => {
  await page.locator("#builder-hero").click();
  await page.locator("#form-search").fill("taunt");
  const portrait = page.locator('[data-inspect-form="knight"]');
  await portrait.click();
  await expect(page.locator("#form-notes")).toContainText("Replaces Giant");
  const newer = await context.newPage();
  await newer.goto("/");
  await newer.locator("#open-road").click();
  await newer.locator("#hero-picker").click();
  await newer.locator('[data-hero="bowler"]').click();
  await expect(newer.locator("#hero-picker")).toContainText("Bowler");
  await page.bringToFront();
  await page.locator("#equip-preview").click();
  await expect(page.locator(".form-preview [role=status]")).toContainText("Forms changed in another tab");
  await expect(page.locator("#form-notes")).toContainText("Replaces Bowler");
  await page.locator("#card-back").click();
  await expect(portrait).toBeFocused();
  await expect(page.locator("#form-search")).toHaveValue("taunt");
  await expect(page.locator(".form-summary")).toContainText("Bowler");
  await page.locator("#hero-back").click();
  await expect(page.locator("#builder-hero")).toContainText("Bowler");
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k)!).hero,key)).toBe("bowler");
});
