import { test, expect } from "@playwright/test";
import { CARDS } from "../../src/game/cards";

test.use({ serviceWorkers: "block", viewport: { width: 320, height: 568 } });
const key = "browser-royale.profile.v1";
test.beforeEach(async ({ page }) => {
  await page.addInitScript(key => {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify({
      version: 1, seenTutorial: true, sound: false, music: false, gold: 500,
      inventory: { bank: 0, gems: 100, prestige: 0, claimed: [], tower: {}, wins: {},
        copies: { knight: 1, archers: 1 }, levels: {}, wild: { Common: 1 }, shards: {} },
    }));
  }, key);
  await page.goto("/");
  await page.locator('[data-nav="cards"]').click();
});

test("combine filter choices, rotate, cancel and clear while retaining the same card art", async ({page}) => {
  const filter = page.locator("#card-filter");
  const bush = page.locator('[data-collection="suspicious-bush"]');
  const card = await bush.elementHandle();
  await page.locator("#find-card").click();
  await filter.click();
  await page.getByRole("button", {name:"Goblin", exact:true}).click();
  const apply = page.locator("#filter-apply");
  await expect(apply).toHaveText("Show 14 cards");
  for (const size of [{width:568,height:320}, {width:320,height:568}]) {
    await page.setViewportSize(size);
    for (const control of [apply, page.locator("#filter-reset"), page.locator("#filter-cancel")]) {
      await expect(control).toBeInViewport({ratio:1});
      expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await expect(page.locator('[data-choice="goblin"]')).toHaveAttribute("aria-pressed", "true");
  }
  await apply.click();
  await expect(page.locator("[data-collection]")).toHaveCount(14);
  await expect(page.locator("#active-card-filters")).toHaveText("Goblin");
  expect(await card!.evaluate(el => el.isConnected)).toBe(true);
  await filter.click();
  await page.locator('[data-choice="Champion"]').click();
  await expect(apply).toHaveText("Show 1 card");
  await page.keyboard.press("Escape");
  await expect(filter).toBeFocused();
  await expect(page.locator("[data-collection]")).toHaveCount(14);
  await filter.click();
  await page.locator('[data-choice="Champion"]').click();
  await apply.click();
  await expect(page.locator("[data-collection]")).toHaveAttribute("data-collection","goblinstein");
  await page.locator("#clear-collection-filters").click();
  await expect(page.locator("[data-collection]")).toHaveCount(CARDS.length);
  expect(await card!.evaluate(el => el.isConnected)).toBe(true);
  for (const [order, label] of [["arena","Arena 1"],["level","Owned Lv."],["evolution","Evolution"],["hero","Hero"]]) {
    await page.locator("#collection-order").selectOption(order);
    await expect(page.locator(".sort-label").first()).toContainText(label === "Hero" ? /Hero|Champion/ : label);
    expect(await card!.evaluate(el => el.isConnected)).toBe(true);
  }
  await page.locator("#collection-order").selectOption("name");
  await expect(page.locator(".sort-label")).toHaveCount(0);
});

test("spending the last Wild Card refreshes all upgrade matches on return", async ({page}) => {
  await page.locator("#card-filter").click();
  await page.locator('[data-choice="upgrade"]').click();
  await page.locator("#filter-apply").click();
  await expect(page.locator("[data-collection]")).toHaveCount(2);
  await page.locator('[data-collection="knight"]').click();
  await page.locator("#card-upgrade").click();
  await page.locator("#confirm-upgrade").click();
  await page.locator("#card-back").click();
  await expect(page.locator("[data-collection]")).toHaveCount(0);
  await expect(page.locator("#clear-collection-filters")).toBeFocused();
  await page.locator("#clear-collection-filters").click();
  await expect(page.locator("#copies-archers")).toHaveAttribute("data-ready","false");
  await page.locator("#collection-order").selectOption("level");
  await expect(page.locator('[data-collection="knight"] ~ .sort-label')).toHaveText("Owned Lv. 2");
});

test("deck edits retain collection artwork, input and scroll while updating hidden membership badges", async ({page}) => {
  // Compact portrait uses a single scrolling dialog. Wider layouts scroll
  // the collection separately, so exercise both layouts in the same edit.
  await page.setViewportSize({width:844,height:390});
  const grid = page.locator("#collection-grid");
  await expect(grid.locator(".native-card-ready")).toHaveCount(CARDS.length, {timeout:30000});
  const original = await grid.evaluateHandle(el => ({
    grid: el,
    search: document.querySelector("#card-search"),
    art: [...el.querySelectorAll(".native-card-art svg")],
  }));
  const scroll = await grid.evaluate(el => {
    el.scrollTop = 96;
    return el.scrollTop;
  });
  expect(scroll).toBeGreaterThan(0);
  const retained = async () => {
    expect(await original.evaluate(({grid,search,art}) =>
      grid.isConnected && search?.isConnected && art.length > 0 && art.every(svg => svg.isConnected),
    )).toBe(true);
    expect(await grid.evaluate(el => el.scrollTop)).toBe(scroll);
    const decks = await page.evaluate(() => {
      const ids = (query:string) => [...document.querySelectorAll<HTMLElement>(query)].map(el => el.dataset.nativeCard).sort();
      return [ids("[data-edit-slot]"), ids("[data-collection].in-deck")];
    });
    expect(decks[0]).toEqual(decks[1]);
  };
  await page.locator('[data-builder-deck="1"]').click();
  await retained();
  await page.locator('[data-edit-slot="0"]').press("Alt+ArrowRight");
  await retained();
  await page.locator("#deck-undo").click();
  await retained();
  await page.locator("#deck-redo").click();
  await retained();
  await page.setViewportSize({width:320,height:568});
  await page.locator("#card-search").fill("knight");
  await page.locator('[data-builder-deck="0"]').click();
  await page.locator('[data-edit-slot="0"]').click();
  await page.locator("#card-search").fill("freeze");
  await page.locator('[data-collection="freeze"]').click();
  await expect(page.locator('[data-edit-slot="0"]')).toBeFocused();
  await page.locator("#clear-collection-filters").click();
  await expect(page.locator('[data-collection="freeze"] ~ .collection-card-label b')).toHaveText("IN DECK");
  await expect(page.locator('[data-collection="knight"] ~ .collection-card-label b')).toHaveCount(0);
});

test("tower spending updates upgrade results without losing the builder", async ({page}) => {
  await page.evaluate(key => {
    const profile = JSON.parse(localStorage.getItem(key)!);
    profile.gold = 5;
    profile.inventory.tower = { Princess: 2 };
    localStorage.setItem(key, JSON.stringify(profile));
  }, key);
  await page.reload();
  await page.locator('[data-nav="cards"]').click();
  await page.locator("#card-filter").click();
  await page.locator('[data-choice="upgrade"]').click();
  await page.locator("#filter-apply").click();
  await expect(page.locator("[data-collection]")).toHaveCount(2);
  const tower = page.locator("#builder-tower");
  await tower.click();
  const purchase = page.locator('[data-tower-upgrade="princess"]');
  await purchase.click();
  await purchase.click();
  await page.locator("#tower-back").click();
  await expect(tower).toBeFocused();
  await expect(page.locator("[data-collection]")).toHaveCount(0);
  await page.locator("#clear-collection-filters").click();
  await expect(page.locator("#copies-knight")).toHaveAttribute("data-ready", "false");
});
