import { expect, test, type Page } from "@playwright/test";

const key = "browser-royale.profile.v1";
const saved = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key);

async function start(page: Page, useLevels = true) {
  await page.setViewportSize({width: 320, height: 568});
  await page.addInitScript(({key, useLevels}) => {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify({
      version: 1, seenTutorial: true, sound: false, music: false, gold: 500, useLevels,
      inventory: { bank: 0, gems: 100, prestige: 0, claimed: [], tower: {}, wins: {},
        copies: { knight: 1, archers: 1 }, levels: {}, wild: { Common: 1 }, shards: {} },
    }));
  }, {key, useLevels});
  await page.goto("/");
}

test("inspect, cancel, upgrade and return to the same filtered collection", async ({page}) => {
  await start(page);
  await page.locator('[data-nav="cards"]').click();
  const grid = await page.locator("#collection-grid").elementHandle();
  const archers = page.locator("#copies-archers");
  await expect(archers).toHaveAttribute("data-ready","true");
  await expect(archers).toHaveAccessibleName(/Upgrade ready with 1 Wild Card/);
  await page.locator("#card-search").fill("knight");
  const knight = page.locator('[data-collection="knight"]');
  await knight.click();
  const buy = page.locator("#card-upgrade");
  await expect(buy).toContainText("5 gold + 1 wild");
  await expect(buy).toHaveAttribute("data-payment","gold");
  await expect(buy).toHaveCSS("border-image-source", /upgrade-button.*webp/);
  const before = await saved(page);
  await buy.click();
  await expect(page.locator("#upgrade-price")).toHaveText("5 gold · 1 copy · 1 Common Wild Card");
  await expect(page.locator(".upgrade-balance")).toContainText("0 Common Wild Cards");
  for (const [width,height] of [[320,568],[568,320],[320,300]]) {
    await page.setViewportSize({width,height});
    if (width === 568) {
      const footer = await page.locator(".upgrade-decisions").evaluate(el => el.getBoundingClientRect().top);
      for (const selector of [".upgrade-mode",".upgrade-rewards"]) {
        expect(await page.locator(selector).evaluate(el => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(footer);
      }
    }
    for (const selector of [".upgrade-decisions strong","#confirm-upgrade","#cancel-upgrade"]) {
      await expect(page.locator(selector)).toBeInViewport({ratio:1});
    }
  }
  await page.keyboard.press("Escape");
  await expect(buy).toBeFocused();
  expect(await saved(page)).toEqual(before);
  await buy.click();
  await page.locator("#confirm-upgrade").click();
  await expect(page.locator(".card-upgrade [role=status]")).toContainText("level 2 · 495 gold · 100 gems");
  await expect(buy).toHaveAttribute("data-payment","gems");
  await expect(page.locator(".ranked-stats")).toContainText("759");
  await expect(page.locator(".detail-art")).toHaveAttribute("data-card-level","2");
  await page.locator("#card-back").click();
  await expect(knight).toBeFocused();
  await expect(page.locator("#card-search")).toHaveValue("knight");
  expect(await grid!.evaluate(el => el.isConnected)).toBe(true);
  for (const card of [knight,page.locator('[data-edit-slot="0"]')]) {
    await expect(card).toHaveAttribute("data-card-level","2");
    await expect(card).toHaveAccessibleName(/level 2/);
  }
  await expect(page.locator("#copies-knight")).toHaveText("0/4");
  await page.locator("#card-search").clear();
  await expect(archers).toHaveAttribute("data-ready","false");
  await expect(archers).toHaveText("1/2");
  expect(await saved(page)).toMatchObject({gold:495, inventory:{wild:{Common:0},copies:{knight:0},levels:{knight:1},prestige:4}});
  await page.reload();
  await expect(page.locator('#deck-preview [data-card-info="knight"]')).toHaveAttribute("data-card-level","2");
});

test("lobby upgrade quotes reject changed balances and keep tournament stats at level 11", async ({page,context}) => {
  await start(page,false);
  await page.setViewportSize({width:1200,height:800});
  await page.locator('#deck-preview [data-card-info="knight"]').click();
  const buy = page.locator("#card-upgrade");
  await buy.click();
  const newer = await context.newPage();
  await newer.goto("/");
  await newer.locator('[data-nav="cards"]').click();
  await newer.locator('[data-collection="knight"]').click();
  await newer.locator("#card-upgrade").click();
  await newer.locator("#confirm-upgrade").click();
  const latest = await saved(newer);
  await page.bringToFront();
  await page.locator("#confirm-upgrade").click();
  await expect(page.locator(".card-upgrade [role=status]")).toContainText("Progress changed");
  expect(await saved(page)).toEqual(latest);
  await expect(buy).toContainText("20 gold + 100 gems");
  await buy.click();
  await expect(page.locator("#confirm-upgrade")).toHaveAttribute("data-payment","gems");
  await expect(page.locator(".upgrade-decisions")).toContainText("20 gold · 100 gems");
  await page.locator("#confirm-upgrade").click();
  await expect(page.locator(".card-upgrade")).toContainText("Collection Lv. 3");
  await expect(page.locator(".detail-art")).toHaveAttribute("data-card-level","11");
  await expect(buy).toBeDisabled();
  expect(await saved(page)).toMatchObject({gold:475,inventory:{gems:0,levels:{knight:2}}});
});

test("every collection card opens a compact upgrade quote and cancels without spending", async ({page}) => {
  test.setTimeout(120000);
  await page.setViewportSize({width:320,height:300});
  await page.addInitScript(key => localStorage.setItem(key, JSON.stringify({
    version:1, seenTutorial:true, sound:false, music:false, gold:1000000, useLevels:true,
    inventory:{gems:1000000, bank:0, prestige:0, claimed:[], copies:{}, levels:{}, wild:{}, shards:{}, wins:{}, tower:{}},
  })),key);
  await page.goto("/");
  await page.locator('[data-nav="cards"]').click();
  await page.locator('[data-collection="knight"]').click();
  await page.locator("#card-back").click();
  const before = await saved(page);
  await page.evaluate(() => document.fonts.ready);
  const report = await page.evaluate(async () => {
    const cards = [...document.querySelectorAll<HTMLButtonElement>("[data-collection]")];
    const errors: string[] = [];
    for (const card of cards) {
      card.click();
      const id = card.dataset.collection!;
      const buy = document.querySelector<HTMLButtonElement>("#card-upgrade")!;
      if (buy.disabled) throw new Error(id + " disabled");
      buy.click();
      await new Promise(requestAnimationFrame);
      const panel = document.querySelector<HTMLElement>(".modal")!;
      if (panel.scrollWidth > panel.clientWidth + 1) errors.push(id + " overflow");
      const heading = panel.querySelector(".modal-heading")!.getBoundingClientRect();
      for (const selector of [".upgrade-decisions strong","#confirm-upgrade","#cancel-upgrade"]) {
        const el = panel.querySelector(selector)!;
        const r = el.getBoundingClientRect();
        if (r.top < heading.bottom || r.bottom > panel.getBoundingClientRect().bottom ||
            !el.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2)))
          errors.push(id + " clipped " + selector);
      }
      panel.querySelector<HTMLButtonElement>("#cancel-upgrade")!.click();
      if (document.activeElement !== buy) errors.push(id + " focus");
      document.querySelector<HTMLButtonElement>("#card-back")!.click();
    }
    return {count:cards.length,errors};
  });
  expect(report).toEqual({count:124,errors:[]});
  expect(await saved(page)).toEqual(before);
});

test("the final card upgrade shows its Crystal conversion and retires the upgrade action", async ({page}) => {
  await page.setViewportSize({width:320,height:300});
  await page.addInitScript(key => localStorage.setItem(key, JSON.stringify({
    version:1, seenTutorial:true, sound:false, music:false, gold:120000, useLevels:true,
    inventory:{gems:0, bank:0, prestige:0, claimed:[], copies:{knight:7505}, levels:{knight:14},
      wild:{}, shards:{}, wins:{}, tower:{}, crystals:3},
  })),key);
  await page.goto("/");
  await page.locator('[data-nav="cards"]').click();
  await page.locator('[data-collection="knight"]').click();
  await page.locator("#card-upgrade").click();
  await expect(page.locator(".upgrade-card-heading")).toContainText("Max level · +4 bonus collection points");
  await expect(page.locator("#upgrade-price")).toHaveText("120,000 gold · 7,500 copies");
  await expect(page.locator(".upgrade-balance")).toContainText("8 Crystals");
  await page.locator("#confirm-upgrade").click();
  await expect(page.locator(".card-upgrade")).toContainText("Max level");
  await expect(page.locator("#card-upgrade")).toHaveCount(0);
  await expect(page.locator(".card-upgrade [role=status]")).toContainText("+5 Crystals");
  await page.locator("#card-back").click();
  await expect(page.locator("#copies-knight")).toHaveText("Max");
  expect(await saved(page)).toMatchObject({gold:0,inventory:{crystals:8,copies:{knight:0},levels:{knight:15}}});
});

test("unaffordable upgrades show the stat gain and exact shortfall without spending", async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  await page.addInitScript(key => localStorage.setItem(key, JSON.stringify({
    version:1, seenTutorial:true, sound:false, music:false, gold:3,
    inventory:{gems:20, bank:0, prestige:0, claimed:[], copies:{knight:1}, levels:{knight:1},
      wild:{Common:1}, shards:{}, wins:{}, tower:{}},
  })),key);
  await page.goto("/");
  const before = await saved(page);
  await page.locator('[data-nav="upgrades"]').click();
  await page.locator("#upgrade-search").fill("knight");
  const entry = page.locator('[data-buy="knight"]');
  await expect(entry).toHaveAttribute("data-payment","preview");
  await expect(entry).toContainText("Preview");
  await entry.click();
  await expect(page.locator("#upgrade-price")).toHaveText("20 gold · 1 copy · 1 Common Wild Card · 50 gems");
  await expect(page.locator(".upgrade-shortfall")).toHaveText("Short by 17 gold and 30 gems");
  await expect(page.locator(".upgrade-stats")).toContainText("759 → 835");
  await expect(page.locator(".upgrade-resource.short")).toHaveCount(2);
  await expect(page.locator(".upgrade-balance")).toContainText("0 Common Wild Cards");
  await expect(page.locator("#confirm-upgrade")).toHaveCount(0);
  for (const [width,height] of [[320,568],[568,320],[320,300]]) {
    await page.setViewportSize({width,height});
    const panel = page.getByRole("dialog");
    await panel.evaluate(el=>el.scrollTop=el.scrollHeight);
    expect(await panel.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    for (const selector of ["#upgrade-price",".upgrade-shortfall","#cancel-upgrade"])
      await expect(page.locator(selector)).toBeInViewport({ratio:1});
  }
  await page.keyboard.press("Escape");
  await expect(entry).toBeFocused();
  await expect(page.locator("#upgrade-search")).toHaveValue("knight");
  await page.locator(".close-modal").click();
  await page.locator('[data-nav="cards"]').click();
  await page.locator('[data-collection="knight"]').click();
  await expect(page.locator("#card-upgrade")).toBeDisabled();
  await page.locator("#preview-upgrade").click();
  await expect(page.locator("#confirm-upgrade")).toHaveCount(0);
  await expect(page.locator(".upgrade-shortfall")).toHaveText("Short by 17 gold and 30 gems");
  await page.locator("#cancel-upgrade").click();
  await expect(page.locator("#preview-upgrade")).toBeFocused();
  expect(await saved(page)).toEqual(before);
});

test("an upgrade receipt follows the sorted card or the remaining Ready results", async ({page}) => {
  await start(page);
  await page.locator('[data-nav="upgrades"]').click();
  const row = page.locator('[data-upgrade="knight"]');
  const receipt = page.locator(".road-receipt");
  await row.locator("summary").click();
  await row.locator("[data-buy]").click();
  await page.setViewportSize({width:568,height:320});
  await page.locator("#confirm-upgrade").click();
  await expect(receipt).toBeFocused();
  await expect(receipt).toBeInViewport({ratio:1});
  await expect(row.locator(".road-receipt")).toContainText("Knight · Upgraded to level 2 · 495 gold · 100 gems");
  await expect(row.locator("details[open] .mastery-task").first()).toBeVisible();
  await page.locator(".close-modal").click();
  await page.evaluate(key=>{
    const state=JSON.parse(localStorage.getItem(key)!);
    state.inventory.copies.knight=4;
    localStorage.setItem(key,JSON.stringify(state));
  },key);
  await page.reload();
  await page.locator('[data-nav="upgrades"]').click();
  await page.locator('[data-upgrade-filter="ready"]').click();
  await row.locator("[data-buy]").click();
  await page.locator("#confirm-upgrade").click();
  await expect(row).toBeHidden();
  await expect(receipt).toBeFocused();
  await expect(receipt).toBeInViewport({ratio:1});
  await expect(page.locator(".search-status + .road-receipt")).toContainText("Knight · Upgraded to level 3");
  expect((await saved(page)).gold).toBe(475);
});

test("changed copy and Wild Card balances reject a stale upgrade with the same gem price", async ({page}) => {
  await start(page);
  // Live updates require a complete save. The short startup fixture only
  // supports recovery during page load, so persist it through the game first.
  await page.locator("#arena-settings").click();
  await page.getByRole("button",{name:"Save settings",exact:true}).click();
  await page.locator('[data-nav="upgrades"]').click();
  await page.locator("#upgrade-search").fill("knight");
  const row = page.locator('[data-upgrade="knight"]');
  await row.locator("[data-buy]").click();
  await expect(page.locator("#upgrade-price")).toContainText("1 Common Wild Card");
  const newer = await saved(page);
  newer.inventory.copies.knight = 2;
  newer.inventory.wild.Common = 0;
  await page.evaluate(({key,newer})=>localStorage.setItem(key, JSON.stringify(newer)),{key,newer});
  await page.locator("#confirm-upgrade").click();
  const warning = row.locator(".upgrade-warning");
  await expect(warning).toContainText("Progress changed");
  await expect(warning).toBeFocused();
  await expect(warning).toBeInViewport({ratio:1});
  await expect(row.locator("[data-buy]")).toHaveText("Upgrade · 5 gold");
  expect(await saved(page)).toEqual(newer);
});

test("healing previews follow the selected form and leave the collection unchanged", async ({ page }, info) => {
  await start(page);
  if (info.project.name === "desktop") await page.setViewportSize({ width: 1200, height: 800 });
  await page.locator('[data-nav="cards"]').click();
  const before = await saved(page);
  const ranked = page.locator(".ranked-stats");
  const quote = page.locator(".upgrade-stats");
  const inspect = async (id: string, name: string) => {
    await page.locator("#card-search").fill(name);
    await page.locator(`[data-collection="${id}"]`).click();
  };
  const preview = async () => {
    await page.locator("#preview-upgrade, #card-upgrade:enabled").click();
    await expect(quote).toBeVisible();
    expect(await page.locator(".modal").evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  };
  await inspect("heal", "Heal Spirit");
  await expect(ranked).toContainText("Total healing188");
  await expect(page.locator('[data-card-stat="Total healing"] b')).toHaveText("396");
  await preview();
  await expect(quote).toContainText("Total healing188 → 204");
  await page.locator("#cancel-upgrade").click();
  await page.locator("#card-back").click();

  await inspect("bats", "Bats");
  await expect(ranked).not.toContainText("Healing cap");
  await page.locator("#preview-evo").click();
  await expect(ranked).toContainText("Preview · Level 1");
  await expect(ranked).toContainText("Healing per pulse15");
  await expect(page.locator('[data-card-stat="Healing per pulse"] b')).toHaveText("38");
  await ranked.scrollIntoViewIfNeeded();
  await page.screenshot({path:info.outputPath("evolved-bats.png")});
  await preview();
  await expect(quote).toContainText("Healing per pulse15 → 16");
  await expect(page.locator("#upgrade-form-note")).toBeInViewport({ratio:1});
  await expect(page.locator("#confirm-upgrade")).toHaveAccessibleDescription(/Ranked Evolution needs 6 more shards/);
  await page.screenshot({path:info.outputPath("upgrade.png")});
  await page.locator("#cancel-upgrade").click();
  await page.locator("#preview-base").click();
  await expect(ranked).not.toContainText("Healing per pulse");
  await expect(page.locator('[data-card-stat="Healing cap"]')).toHaveCount(0);
  expect(await saved(page)).toEqual(before);
});

test("wind previews follow the active form, level and timing without saving", async ({ page }, info) => {
  await start(page);
  if (info.project.name === "desktop") await page.setViewportSize({ width: 1200, height: 800 });
  await page.locator('[data-nav="cards"]').click();
  const before = await saved(page);
  const open = async (id: string) => {
    await page.locator("#card-search").fill(id);
    await page.locator(`[data-collection="${id}"]`).click();
  };
  const preview = page.locator(".wind-preview");
  const check = async (id: string, hits: number, radius: number, level: number) => {
    await expect(preview).toHaveAttribute("data-wind", id);
    await expect(preview.locator(".wind-track i")).toHaveCount(hits);
    await expect(preview).toContainText(`Radius · ${radius} tiles`);
    await expect(preview).toContainText(`Lv. ${level}`);
    await preview.evaluate(el => el.scrollIntoView({ block: "center" }));
    await expect(preview).toBeInViewport({ ratio: 1 });
    expect(await page.locator(".modal").evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: info.outputPath(id + ".png"), animations: "disabled" });
  };
  await open("wizard");
  await page.locator("#preview-hero").click();
  await check("wizard", 3, 4, 3);
  await expect(preview).toContainText("First hit on impact · Every 0.2 s for 0.5 s");
  await expect(preview).toContainText("Shot adds 123 damage within 1.5 tiles");
  await expect(preview.locator(".wind-damage b")).toHaveText("= 60");
  await page.locator("#preview-evo").click();
  await expect(preview).toHaveCount(0);
  await expect(page.locator(".ranked-stats")).toContainText("Shield blast133");
  await expect(page.locator(".ranked-stats")).not.toContainText("Vortex per hit");
  await page.locator("#card-back").click();

  await open("valkyrie");
  await page.locator("#preview-evo").click();
  await check("valkyrie", 2, 5, 3);
  await expect(preview).toContainText("First hit at 0.05 s · Every 0.4 s for 0.5 s");
  await expect(preview.locator(".wind-damage b")).toHaveText(["= 38", "= 10"]);
  await page.locator("#preview-upgrade, #card-upgrade:enabled").click();
  await expect(page.locator(".upgrade-stats")).toContainText("Whirlwind per hit19 → 21");
  await page.locator("#cancel-upgrade").click();
  await page.locator("#card-back").click();

  await open("tornado");
  await check("tornado", 2, 5.5, 6);
  await expect(preview.locator(".wind-damage b")).toHaveText(["= 106", "= 28"]);
  await page.locator("#card-back").click();
  expect(await saved(page)).toEqual(before);
});

test("Inferno previews compare timed locks with retained Evolution damage", async ({page}, info) => {
  await start(page);
  if (info.project.name === "desktop") await page.setViewportSize({width:1200,height:800});
  await page.locator('[data-nav="cards"]').click();
  await page.locator("#card-search").fill("inferno");
  const before = await saved(page);
  await page.locator('[data-collection="inferno-dragon"]').click();
  const preview = page.locator(".beam-preview");
  await expect(preview.locator("dt")).toHaveText(["0–2 s", "2–4 s", "4 s+"]);
  await expect(preview.locator("b")).toHaveText(["29","99","349"]);
  await page.locator("#preview-evo").click();
  await expect(preview.locator("dt")).toHaveText(["Hits 1–4","Hits 5–9","Hits 10–49","Hit 50+"]);
  await expect(preview.locator("b")).toHaveText(["29","99","349","698"]);
  await expect(preview).toContainText("7 s");
  await expect(page.locator('[data-card-stat="Stage 4 damage"] b')).toHaveText("844");
  await expect(page.locator(".card-rule-note")).not.toContainText("changing targets resets");
  await preview.evaluate(el=>el.scrollIntoView({block:"center"}));
  await expect(preview).toBeInViewport({ratio:1});
  expect(await page.locator(".modal").evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({path:info.outputPath("tank.png"), animations:"disabled"});
  await page.locator("#compare-levels").click();
  await page.getByLabel("Compare with level").selectOption("11");
  await expect(page.getByRole("row",{name:/Stage 4 damage/}).locator("td")).toHaveText(["698","844","+146"]);
  await page.keyboard.press("Escape");
  await page.locator("#preview-base").click();
  await expect(page.locator('[data-card-stat="Stage 4 damage"]')).toHaveCount(0);
  await page.locator("#card-back").click();
  await page.locator('[data-collection="inferno-tower"]').click();
  await expect(preview.locator("b")).toHaveText(["20","75","400"]);
  await page.locator("#card-back").click();
  expect(await saved(page)).toEqual(before);
});
