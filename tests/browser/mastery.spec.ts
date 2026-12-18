import { expect, test, type Page } from "@playwright/test";
import { goldCap } from "../../src/game/progression";

async function start(page: Page, gold = 500) {
  await page.setViewportSize({width: 320, height: 568});
  await page.addInitScript(gold => {
    const key = "browser-royale.profile.v1";
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify({
      version: 1, seenTutorial: true, sound: false, music: false, gold, useLevels: false,
      inventory: { bank: 4100, gems: 100, prestige: 0, claimed: [], tower: {}, wins: { knight: 3 },
        copies: { knight: 2 }, levels: { knight: 6 }, wild: {}, shards: {},
        mastery: { "knight/DealDamage": 45100 } },
    }));
  }, gold);
  await page.goto("/");
}

test("inspect tiers at collection level, collect rewards and return to the same card", async ({page}) => {
  await start(page);
  await page.locator('[data-nav="cards"]').click();
  await page.locator("#card-search").fill("knight");
  const knight = page.locator('[data-collection="knight"]');
  await knight.click();
  await expect(page.locator("#card-upgrade")).toBeDisabled();
  const summary = page.locator(".card-mastery summary");
  await expect(summary).toContainText("2 / 7");
  await summary.click();
  const damage = page.locator('[data-task="DealDamage"]');
  const target = damage.locator(".mastery-target > span:visible");
  await expect(target).toContainText("45,100 / 110,000");
  await expect(page.locator('[data-task="ReceiveHits"] .mastery-lock')).toHaveText("Requires level 10");
  await damage.locator('[data-tier="0"]').click();
  await expect(target).toContainText("Complete");
  const last = damage.locator('[data-tier="2"]');
  await last.click();
  await expect(last).toHaveAttribute("aria-pressed", "true");
  await expect(target).toContainText("45,100 / 170,000");
  for (const form of ["hero", "evo", "base"]) {
    await page.locator("#preview-" + form).click();
    await expect(last).toHaveAttribute("aria-pressed", "true");
    await expect(target).toContainText("45,100 / 170,000");
  }
  await page.locator("#mastery-bank").click();
  await expect(page.locator(".card-upgrade [role=status]")).toContainText("4,100 gold collected · 4,600 gold");
  await expect(page.locator("#card-upgrade")).toBeEnabled();
  await page.locator("#card-back").click();
  await expect(knight).toBeFocused();
  await expect(page.locator("#card-search")).toHaveValue("knight");
});

test("inventory keeps the filter on partial claims and supports keyboard tier inspection", async ({page}) => {
  await start(page, goldCap - 100);
  await page.locator('[data-nav="upgrades"]').click();
  const search = page.locator("#upgrade-search");
  await search.fill("Knight");
  const bank = page.locator("#mastery-bank");
  await expect(bank).toContainText("Collect 100 banked gold");
  await bank.click();
  await expect(bank).toContainText("Gold full · 4,000 banked");
  await expect(bank).toBeDisabled();
  await expect(search).toHaveValue("Knight");
  const details = page.locator('[data-upgrade="knight"] details');
  await details.locator("summary").click();
  await page.setViewportSize({width: 568, height: 320});
  await details.locator('[data-task="DealDamage"] [data-tier="2"]').press("Enter");
  await expect(details.locator('[data-task="DealDamage"] .mastery-target > span:visible')).toContainText("170,000");
  expect(await details.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

test("all 124 mastery panels fit narrow phones and keep full-size tier controls", async ({page}) => {
  await start(page);
  await page.locator('[data-nav="upgrades"]').click();
  const panels = page.locator("[data-upgrade] .mastery-list");
  await expect(panels).toHaveCount(124);
  await panels.evaluateAll(items => {
    for (const item of items) (item as HTMLDetailsElement).open = true;
  });
  const tasks = panels.locator(".mastery-task");
  await expect(tasks).toHaveCount(124 + 274);
  for (const [width,height] of [[320,568],[568,320],[1280,800]]) {
    await page.setViewportSize({width,height});
    const clipped = await tasks.evaluateAll(items => items.filter(item =>
      item.scrollWidth > item.clientWidth + 1 ||
      Array.from(item.querySelectorAll("button")).some(b => b.offsetWidth < 44 || b.offsetHeight < 44)
    ).map(item => [item.closest("[data-upgrade]")?.getAttribute("data-upgrade"), item.getAttribute("data-task")]));
    expect(clipped, "Mastery layout at " + width).toEqual([]);
  }
});
