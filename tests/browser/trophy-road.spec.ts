import { expect, test } from "@playwright/test";
import { emptyInventory } from "../../src/game/collection";
import economy from "../../src/game/apk-collection.json" with { type: "json" };
import ladder from "../../src/game/apk-progression.json" with { type: "json" };

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(inventory => {
    const key = "browser-royale.profile.v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      version: 1, seenTutorial: true, music: false, sound: false,
      gold: 10000, trophies: 4900, best: 4925, inventory,
    }));
  }, emptyInventory());
  await page.goto("/");
  await page.locator("#open-road").click();
});

test("the arena browser covers every automatic and claimable threshold exactly once", async ({ page }) => {
  const picker = page.locator("#road-arena");
  await page.locator("#road-current").click();
  await expect(picker).toHaveValue("14");
  await expect(picker.locator("option")).toHaveCount(32);
  await picker.selectOption("1");
  await expect(page.locator("#road-prev")).toBeDisabled();
  const seen: number[] = [];
  for (const arena of ladder.arenas) {
    if (arena.number > 1) await page.locator("#road-next").click();
    await expect(picker).toHaveValue(String(arena.number));
    await expect(page.locator("#road-selected")).toHaveText(`${arena.number} · ${arena.name}`);
    expect(await page.locator(".road-picker").evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await expect(page.locator(".road-destination h3")).toHaveText(arena.name);
    const room = await page.locator("#road-track li").first().evaluate(row =>
      parseFloat(getComputedStyle(row).scrollMarginTop) - document.querySelector<HTMLElement>(".road-selector")!.offsetHeight);
    expect(room, arena.name).toBeGreaterThanOrEqual(0);
    const rows = await page.locator("#road-track").evaluate(async track => {
      await Promise.all(Array.from(track.querySelectorAll("img"), image => image.decode()));
      return Array.from(track.querySelectorAll<HTMLElement>("[data-threshold]"), row => ({
        at: Number(row.dataset.threshold),
        state: row.className,
        choices: Array.from(row.querySelectorAll<HTMLButtonElement>("[data-claim]"), button => button.dataset.choice),
        overflow: row.scrollWidth > row.clientWidth + 1,
      }));
    });
    for (const row of rows) {
      const reward = economy.rewards.find(r => r.at === row.at);
      const ready = row.at <= 4925;
      expect(row.at).toBeGreaterThanOrEqual(arena.floor);
      expect(row.at).toBeLessThan(arena.upper);
      expect(row.overflow).toBe(false);
      expect(row.state).toBe(!ready ? "locked" : reward ? "ready" : "automatic");
      expect(row.choices).toEqual(reward && ready
        ? reward.alt ? [reward.key, reward.alt] : [reward.key] : []);
      seen.push(row.at);
    }
  }
  await expect(page.locator("#road-next")).toBeDisabled();
  await expect(page.locator("#road-track")).toContainText("5-Star Magic Lucky Chest");
  expect(seen).toEqual([
    ...economy.rewards.map(r => r.at), ...ladder.road.map(r => r.trophies),
  ].sort((a, b) => a - b));
  await page.locator("#road-prev").click();
  await expect(picker).toHaveValue("31");
  await page.locator("#road-current").click();
  await expect(picker).toHaveValue("14");
  await expect(page.locator("#gold")).toHaveText("10,000");
});

test("reward jumps show the complete milestone below the controls without spending", async ({page}) => {
  const save = () => page.evaluate(() => localStorage.getItem("browser-royale.profile.v1"));
  const before = await save();
  const shortcut = page.locator("#road-upcoming");
  await expect(shortcut).toContainText("4,950");
  await expect(shortcut).toContainText("50 more trophies");
  for (const [width,height] of [[320,568],[568,320],[320,300]]) {
    await page.setViewportSize({width,height});
    for (const [button,at] of [["#road-upcoming",4950],["#road-ready",50]] as const) {
      await page.locator(button).click();
      const row = page.locator(`[data-threshold="${at}"]`);
      await expect(row).toBeInViewport({ratio:1});
      const controls = page.locator(height > 540 ? ".road-selector" : ".modal-heading");
      const bottom = await controls.evaluate(el => el.getBoundingClientRect().bottom);
      expect(await row.evaluate(el => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(bottom);
      if (at === 4950) {
        await expect(row).toBeFocused();
        await expect(row).toHaveAttribute("aria-current","step");
      } else await expect(row.locator("[data-claim]").first()).toBeFocused();
    }
  }
  expect(await save()).toEqual(before);
});

test("the next milestone follows the best score across arenas and includes automatic gold", async ({page}) => {
  for (const [best,at,arena] of [[4950,5025,15],[50,75,1]]) {
    await page.evaluate(best => {
      const key = "browser-royale.profile.v1";
      localStorage.setItem(key, JSON.stringify({...JSON.parse(localStorage.getItem(key)!),best,trophies:best-10}));
    },best);
    await page.reload();
    await page.locator("#open-road").click();
    if (at === 5025) {
      await expect(page.locator(".road-preview-art img")).toHaveCount(2);
      await expect(page.locator("#road-upcoming")).toHaveAccessibleName(/Rage or .*Goblin Curse/);
    }
    await page.locator("#road-upcoming").click();
    await expect(page.locator("#road-arena")).toHaveValue(String(arena));
    const row = page.locator('[aria-current="step"]');
    await expect(row).toHaveAttribute("data-threshold",String(at));
    await expect(row).toContainText((at-best+10) + " more trophies");
    if (at === 75) await expect(row).toContainText("400 gold");
  }
});

test("claiming out of order preserves the arena, receipt and earlier choices", async ({ page }) => {
  const picker = page.locator("#road-arena");
  const ready = page.locator("#road-ready");
  const count = economy.rewards.filter(r => r.at <= 4925).length;
  await expect(ready).toContainText(String(count));
  await page.locator('[data-claim="4625"]').click();
  await expect(picker).toHaveValue("14");
  await expect(page.locator(".road-receipt")).toBeFocused();
  await expect(page.locator(".road-receipt")).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".road-receipt")).toContainText("100 × Common");
  await expect(ready).toContainText(String(count - 1));
  await ready.click();
  await expect(picker).toHaveValue("1");
  await expect(page.locator('[data-choice="goblins"]')).toBeFocused();
  await page.locator('[data-choice="spear-goblins"]').click();
  await expect(page.locator('[data-claim="50"]')).toHaveCount(0);
  await page.reload();
  await page.locator("#open-road").click();
  await expect(page.locator('[data-threshold="4625"]')).toHaveClass("claimed");
  await expect(ready).toContainText(String(count - 2));
  await ready.click();
  await expect(page.locator('[data-claim="125"]').first()).toBeFocused();
  const prior = page.locator('[data-threshold="50"]');
  await expect(prior).toContainText("20 × Spear Goblins");
  await expect(prior.locator("img")).toHaveCount(1);
  await expect(page.locator('[data-claim="50"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("#open-road")).toBeFocused();
});

test("every Trophy Road reward can be claimed from the arena browser and stays claimed", async ({ page }) => {
  await page.evaluate(cap => {
    const key = "browser-royale.profile.v1";
    const save = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...save, best: cap, trophies: cap }));
  }, ladder.trophyCap);
  await page.reload();
  await page.locator("#open-road").click();
  await expect(page.locator("#road-upcoming")).toHaveCount(0);
  await expect(page.locator("#road-ready")).toContainText("161");
  // Walk backwards to exercise claims independently of the oldest-ready shortcut.
  for (let arena = 32; arena > 0; arena--) {
    const claimed = await page.evaluate(() => {
      const receipts: number[] = [];
      for (let i = 0; i < 10; i++) {
        const claim = document.querySelector<HTMLButtonElement>("[data-claim]");
        if (!claim) break;
        const at = Number(claim.dataset.claim);
        claim.click();
        if (!document.querySelector(`[data-threshold="${at}"].claimed .road-receipt`))
          throw new Error("No claim receipt at " + at);
        receipts.push(at);
      }
      return receipts;
    });
    const { floor, upper } = ladder.arenas[arena - 1];
    expect(claimed).toEqual(economy.rewards.filter(r => r.at >= floor && r.at < upper).map(r => r.at));
    if (arena > 1) await page.locator("#road-prev").click();
  }
  await expect(page.locator("#road-ready")).toBeDisabled();
  await page.reload();
  await page.locator("#open-road").click();
  await expect(page.locator("#road-ready")).toBeDisabled();
  await expect(page.locator("[data-claim]")).toHaveCount(0);
  await expect(page.locator('[data-threshold="13975"]')).toHaveClass("claimed");
});

test("returning from each road window preserves the browsed arena and control through rotation", async ({page}) => {
  const picker = page.locator("#road-arena");
  await picker.selectOption("23");
  const routes = [
    ["open-lessons", "lesson-back"],
    ["open-shop", "shop-back"],
    ["hero-picker", "hero-back"],
    ["evolution-picker", "evolution-back"],
    ["tower-picker", "tower-back"],
    ["open-inventory", "inventory-back"],
  ];
  for (const [index, [id, back]] of routes.entries()) {
    const control = page.locator("#" + id);
    await control.click();
    await page.setViewportSize(index % 2 ? {width:320,height:568} : {width:568,height:320});
    await page.locator("#" + back).click();
    await expect(picker).toHaveValue("23");
    await expect(control).toBeFocused();
    await expect(control).toBeInViewport({ratio:1});
    await expect.poll(() => control.evaluate(el => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    })).toBe(true);
  }
  await page.locator("#open-shop").click();
  await page.keyboard.press("Escape");
  await page.locator("#open-road").click();
  await expect(picker).toHaveValue("14");
});

test("ranked level changes keep the upgrade query and selected deck filter", async ({page}) => {
  await page.locator("#open-inventory").click();
  const search = page.locator("#upgrade-search");
  await search.fill("knight");
  const deck = page.locator('[data-upgrade-filter="deck"]');
  await deck.click();
  await expect(page.locator('[data-buy="knight"]')).toBeInViewport({ratio: 1});
  const inventory = page.locator("#show-inventory");
  for (const button of [inventory, page.locator("#reset-upgrades")]) {
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await inventory.click();
  const toggle = page.locator("#level-toggle");
  const before = await toggle.getAttribute("aria-pressed");
  await toggle.click();
  await expect(toggle).not.toHaveAttribute("aria-pressed", before!);
  await expect(search).toHaveValue("knight");
  await expect(deck).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-upgrade]:visible")).toHaveCount(1);
  await expect(page.locator('[data-upgrade="knight"]')).toBeVisible();
  await expect(inventory).toHaveAttribute("aria-expanded", "true");
  await expect(toggle).toBeVisible();
  await inventory.click();
  await expect(toggle).toBeHidden();
  await page.locator("#reset-upgrades").click();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
  await expect(page.locator("[data-upgrade]:visible")).toHaveCount(124);
  await expect(inventory).toBeHidden();
  await expect(toggle).toBeVisible();
});

test("compare both cards without claiming and return to the chosen portrait after rotation", async ({ page }) => {
  await page.locator("#road-ready").click();
  const row = page.locator('[data-threshold="50"]');
  const save = () => page.evaluate(() => localStorage.getItem("browser-royale.profile.v1"));
  const before = await save();
  for (const id of ["goblins", "spear-goblins"]) {
    const portrait = row.locator(`[data-road-card="${id}"]`);
    const scroll = await page.locator(".modal").evaluate(panel => panel.scrollTop);
    await portrait.click();
    await expect(page.locator(".offer-preview")).toContainText("0 → 20 copies");
    await expect(page.locator("[data-claim], #equip-preview")).toHaveCount(0);
    if (id === "goblins") {
      await page.keyboard.press("Escape");
      await expect(portrait).toBeFocused();
      expect(await page.locator(".modal").evaluate(panel => panel.scrollTop)).toBe(scroll);
    } else {
      await page.setViewportSize({ width: 568, height: 320 });
      await page.locator("#card-back").click();
    }
    await expect(portrait).toBeFocused();
    await expect(portrait).toBeInViewport();
    await expect(row.locator("[data-claim]")).toHaveCount(2);
    expect(await save()).toBe(before);
  }
  await row.locator('[data-choice="spear-goblins"]').click();
  await expect(row.locator(".road-receipt")).toBeFocused();
  await row.locator("[data-road-card]").click();
  await expect(page.locator(".offer-preview")).toContainText("Claimed");
  await expect(page.locator(".offer-preview")).toContainText("20 copies");
  await expect(page.locator(".offer-preview")).not.toContainText("→");
  await page.keyboard.press("Escape");
  await expect(row.locator("[data-road-card]")).toBeFocused();
  await expect(row.locator("[data-claim]")).toHaveCount(0);
});

test("locked Evolution rewards preview shard progress without granting shards", async ({ page }) => {
  const arena = ladder.arenas.find(a => a.floor <= 5975 && a.upper > 5975)!;
  await page.locator("#road-arena").selectOption(String(arena.number));
  const row = page.locator('[data-threshold="5975"]');
  await row.locator("[data-road-card]").click();
  await expect(page.locator(".offer-preview")).toContainText("0 → 3 shards");
  await page.keyboard.press("Escape");
  await expect(row.locator("[data-road-card]")).toBeFocused();
  await expect(row).toHaveClass("locked");
  await expect(row.locator("[data-claim]")).toHaveCount(0);
});

test("a max-level choice previews the same Crystal payout as the receipt", async ({ page }) => {
  await page.evaluate(level => {
    const key = "browser-royale.profile.v1";
    const saved = JSON.parse(localStorage.getItem(key)!);
    saved.inventory.levels.goblins = level;
    localStorage.setItem(key, JSON.stringify(saved));
  }, economy.upgrades.Common.steps.length);
  await page.reload();
  await page.locator("#open-road").click();
  await page.locator("#road-ready").click();
  const row = page.locator('[data-threshold="50"]');
  await row.locator('[data-road-card="goblins"]').click();
  const payout = 20 * economy.crystals.Common;
  await expect(page.locator(".offer-preview")).toContainText(`Converts to ${payout} Crystals`);
  await page.locator("#card-back").click();
  await row.locator('[data-choice="goblins"]').click();
  await expect(row.locator(".road-receipt")).toContainText(`${payout} × Crystals`);
});
