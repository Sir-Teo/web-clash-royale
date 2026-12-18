import { CARDS } from "../../src/game/cards";
import { emptyInventory } from "../../src/game/collection";
import economy from "../../src/game/apk-collection.json" with { type: "json" };
import { waitForOpening } from "./battle-ready";
import { expect, test } from "@playwright/test";

test("package typefaces, arena progression and a saved chest survive reload", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const key = "browser-royale.profile.v1";
    if (!localStorage.getItem(key))
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          music: false,
          sound: false,
          trophies: 321,
          best: 321,
          gold: 100,
          chests: [{ index: 0, arena: 1, roll: 1 }],
          chestCursor: 1,
        }),
      );
  });
  await page.goto("/");
  await expect(page.locator(".arena-heading h1")).toHaveText("Bone Pit");
  await expect(page.locator(".stadium-art image")).toHaveAttribute(
    "href",
    /arena2\.png$/,
  );
  await expect(page.locator(".stadium-score image")).toHaveAttribute("href", /lobby\/trophy\.webp$/);
  const wallet = page.locator("#open-road");
  await wallet.click();
  const road = page.getByRole("dialog", { name: "Trophy Road" });
  await expect(road).toContainText("Arena 2 · Bone Pit");
  await expect(road).toContainText("Barbarian Bowl unlocks at 600");
  await expect(road).toContainText("Next ranked win · silver chest");
  expect(
    await page.evaluate(async () => {
      await document.fonts.ready;
      return Promise.all(
        ["Clash Text", "Clash Title"].map(async (name) =>
          (await document.fonts.load('16px "' + name + '"')).some(
            (face) => face.status === "loaded",
          ),
        ),
      );
    }),
  ).toEqual([true, true]);
  await page.locator("#road-done").click();
  await expect(wallet).toBeFocused();
  await page.locator('[data-chest="0"]').click();
  await expect(page.locator(".reward-items")).toContainText("+22");
  await expect(page.locator(".chest-cards [data-reward-kind=card]")).toHaveCount(3);
  await page.locator(".chest-cards img").evaluateAll(imgs=>Promise.all(imgs.map(img=>(img as HTMLImageElement).decode())));
  await page.reload();
  await expect(wallet).toContainText("122");
  await expect(page.locator("[data-chest]")).toHaveCount(0);
});

test("long arena names and a full wallet fit a narrow lobby", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() =>
    localStorage.setItem(
      "browser-royale.profile.v1",
      JSON.stringify({
        version: 1,
        seenTutorial: true,
        music: false,
        sound: false,
        gold: 5000000,
        trophies: 13000,
        best: 13000,
      }),
    ),
  );
  await page.goto("/");
  const heading = page.locator(".arena-heading h1");
  await expect(heading).toHaveText("Little Prince's Tavern");
  await page.evaluate(() => document.fonts.ready);
  expect(
    await heading.evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth + 1 &&
        el.getBoundingClientRect().right <
          document.querySelector(".mode-select")!.getBoundingClientRect().left,
    ),
  ).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.locator("#open-road").click();
  await expect(page.locator(".road-details")).toContainText(
    "Spirit Square unlocks at 13,500",
  );
});

test("a Trophy Road choice funds a collection upgrade once across reloads", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => {
    const key = "browser-royale.profile.v1";
    if (!localStorage.getItem(key))
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          sound: false,
          music: false,
          gold: 100,
          trophies: 60,
          best: 60,
        }),
      );
  });
  await page.goto("/");
  await page.locator("#open-road").click();
  await expect(page.locator("[data-claim]")).toHaveCount(2);
  await page.screenshot({
    path: info.outputPath("road.png"),
    animations: "disabled",
  });
  await page.locator('[data-choice="goblins"]').click();
  await expect(page.locator(".road-receipt")).toContainText("20 × Goblins");
  await expect(page.locator("[data-claim]")).toHaveCount(0);
  await page.locator("#open-inventory").click();
  await expect(page.locator("[data-upgrade]")).toHaveCount(124);
  const search = page.locator("#upgrade-search");
  await page.getByRole("dialog").evaluate(panel => { panel.scrollTop = panel.scrollHeight; });
  await page.getByRole("button", { name: "Jump to search" }).click();
  await expect(search).toBeFocused();
  await expect(search).toBeInViewport({ ratio: 1 });
  await search.fill("missing card");
  await expect(page.locator(".search-status")).toContainText("No cards found");
  await expect(page.locator("[data-upgrade]:visible")).toHaveCount(0);
  await search.fill("mini pekka");
  await expect(page.locator('[data-upgrade="mini-pekka"]')).toBeVisible();
  await search.clear();
  await expect(page.locator("[data-upgrade]:visible")).toHaveCount(124);
  await search.fill("goblins");
  const mastery = page.locator('[data-upgrade="goblins"] details');
  await expect(mastery.locator("p")).toHaveCount(0);
  await mastery.locator("summary").click();
  await expect(mastery.locator("p").first()).toBeVisible();
  await page.screenshot({
    path: info.outputPath("upgrades.png"),
    animations: "disabled",
  });
  await page.locator('[data-buy="goblins"]').click();
  const preview = page.locator(".upgrade-stats");
  await expect(preview).toContainText("Hitpoints");
  await expect(preview).toContainText("Damage");
  await expect(page.locator(".upgrade-balance")).toContainText("95 gold");
  await expect(page.locator(".upgrade-balance")).toContainText("18 copies");
  await page.getByRole("dialog").screenshot({path: info.outputPath("upgrade-preview.png"), animations: "disabled"});
  await page.locator("#cancel-upgrade").click();
  await expect(page.locator("#upgrade-search")).toHaveValue("goblins");
  await expect(page.locator('[data-buy="goblins"]')).toBeFocused();
  await expect(mastery.locator("p").first()).toBeVisible();
  await page.locator('[data-buy="goblins"]').click();
  await page.locator("#confirm-upgrade").click();
  await expect(page.locator("#upgrade-search")).toHaveValue("goblins");
  await expect(page.locator(".road-receipt")).toContainText("level 2");
  await page.reload();
  await expect(page.locator("#gold")).toHaveText("95");
  await page.locator("#open-road").click();
  await expect(page.locator("[data-claim]")).toHaveCount(0);
  await page.locator("#open-inventory").click();
  await expect(page.locator('[data-upgrade="goblins"]')).toContainText(
    "18/4 copies",
  );
  await page.setViewportSize({ width: 320, height: 300 });
  expect(
    await page
      .getByRole("dialog")
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
});

test("the equipped tower survives reload and enters the next solo match", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    const k = "browser-royale.profile.v1";
    if (!localStorage.getItem(k))
      localStorage.setItem(
        k,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          sound: false,
          music: false,
        }),
      );
  });
  await page.goto("/");
  await page.locator("#open-road").click();
  await page.locator("#tower-picker").click();
  await expect(page.locator("[data-tower]")).toHaveCount(4);
  await page.locator('[data-tower="cannoneer"]').click();
  await page.reload();
  await page.locator("#battle-button").click();
  await expect(
    page.getByRole("meter", { name: "Blue Cannoneer Tower hitpoints" }),
  ).toHaveCount(2, { timeout: 25000 });
  await waitForOpening(page);
  await page.screenshot({
    path: info.outputPath("cannoneer.png"),
    animations: "disabled",
  });
});

test("Evolution selection survives reload and can be removed", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const k = "browser-royale.profile.v1";
    if (!localStorage.getItem(k))
      localStorage.setItem(
        k,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          sound: false,
          music: false,
        }),
      );
  });
  await page.goto("/");
  await page.locator("#open-road").click();
  await page.locator("#evolution-picker").click();
  await expect(page.locator("[data-evolution]")).toHaveCount(45);
  await page.locator('[data-evolution="archers"]').click();
  await page.reload();
  await page.locator("#open-road").click();
  await expect(page.locator("#evolution-picker")).toContainText("Archers");
  await page.locator("#evolution-picker").click();
  await page.locator('[data-evolution="archers"]').click();
  await expect(page.locator("#evolution-picker")).toContainText("None");
});

test("daily shop confirms purchases and persists claimed slots across reloads", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const key = "browser-royale.profile.v1";
    if (!localStorage.getItem(key))
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          gold: 10000,
          sound: false,
          music: false,
        }),
      );
  });
  await page.goto("/");
  const open = async () => {
    await page.locator("#open-road").click();
    await page.locator("#open-shop").click();
  };
  await open();
  const gift = page.locator('[data-offer="0"]'),
    card = page.locator('[data-offer="1"]');
  await gift.click();
  await expect(gift).toBeDisabled();
  await card.click();
  await expect(card).toContainText("Confirm");
  await expect(card).toBeFocused();
  await expect(card).toBeInViewport({ ratio: 1 });
  await card.click();
  await expect(card).toBeDisabled();
  await page.reload();
  await open();
  await expect(card).toBeDisabled();
  await expect(gift).toBeDisabled();
  await page.locator("#shop-back").click();
  await expect(page.locator("#open-inventory")).toBeVisible();
});

test("daily shop cancels an Epic quote, refreshes at midnight and charges the new price once", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.clock.install({ time: new Date("2026-12-19T23:58:00Z") });
  await page.addInitScript(() => {
    const key = "browser-royale.profile.v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      version: 1, seenTutorial: true, music: false, sound: false,
      best: 4900, trophies: 4900, gold: 10000,
    }));
  });
  await page.goto("/");
  await page.locator("#open-road").click();
  await page.locator("#open-shop").click();
  const epic = page.locator('[data-offer="3"]');
  const sunday = page.locator('[data-offer="6"]');
  const cancel = page.locator("#cancel-offer");
  await expect(sunday).toHaveCount(0);
  await epic.click();
  await expect(epic.locator("..")).toContainText("After purchase");
  await cancel.click();
  await expect(epic).toBeFocused();
  await expect(epic).not.toContainText("Confirm");
  await epic.click();
  await expect(cancel).toBeVisible();
  await page.clock.fastForward(125000);
  await expect(cancel).toHaveCount(0);
  await expect(page.locator(".road-receipt")).toContainText("New daily offers");
  await expect(sunday).toHaveText("Free");
  await expect(page.locator(".bag-balances")).toContainText("10,000 gold");
  const count = Number((await epic.locator("..").locator("strong").innerText()).split(" ")[0]);
  expect([5, 7, 9]).toContain(count);
  const cost = count * 200;
  await epic.click();
  await expect(epic).toHaveText("Confirm " + cost.toLocaleString("en-US") + " gold");
  await epic.click();
  await expect(epic).toBeDisabled();
  await expect(page.locator(".bag-balances")).toContainText((10000 - cost).toLocaleString("en-US") + " gold");
  await page.reload();
  await page.locator("#open-road").click();
  await page.locator("#open-shop").click();
  await expect(epic).toBeDisabled();
});

test("tower copies upgrade the player independently of the selected opponent", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => {
    const key = "browser-royale.profile.v1";
    if (!localStorage.getItem(key))
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          useLevels: true,
          gold: 500,
          sound: false,
          music: false,
          inventory: {
            gems: 100,
            bank: 0,
            prestige: 0,
            claimed: [],
            tower: { Princess: 2 },
            copies: {},
            levels: {},
            wins: {},
            wild: {},
            shards: {},
          },
        }),
      );
  });
  await page.goto("/");
  const open = async () => {
    await page.locator("#open-road").click();
    await page.locator("#tower-picker").click();
  };
  await open();
  await expect(page.locator('[data-tower-upgrade="princess"]')).toBeInViewport({ ratio: 1 });
  await page.locator("#opponent-tower").selectOption("chef");
  await expect(page.locator(".tower-matchup")).toContainText("Royal Chef");
  const button = page.locator('[data-tower-upgrade="princess"]');
  const row = page.locator('[data-tower-stats="princess"]');
  await expect(row).toContainText("Collection Lv. 1 · 1,192 HP · 43 damage");
  await expect(row).toContainText("Tournament Lv. 11 · 3,052 HP · 109 damage");
  await button.click();
  await expect(button).toContainText("Confirm");
  await page.setViewportSize({ width: 568, height: 300 });
  const quote = row.locator(".tower-quote");
  await expect(quote).toBeInViewport({ ratio: 1 });
  await expect.poll(async () => (await quote.boundingBox())!.y -
    await page.locator(".modal-heading").evaluate(el => el.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(0);
  await expect(row).toContainText("Lv. 2 · 1,311 HP · 47 damage");
  await expect(row).toContainText("After upgrade · 495 gold · 0 copies · 4 prestige");
  await row.getByRole("button",{name:"Cancel upgrade"}).click();
  await expect(button).toBeFocused();
  await expect(row).toContainText("2/2 copies");
  await expect(row).not.toContainText("After upgrade");
  await page.keyboard.press("Escape");
  await page.locator('[data-nav="cards"]').click();
  const tower = page.locator("#builder-tower");
  await expect(tower).toContainText("Lv. 1 · Change");
  await tower.click();
  await button.click();
  await button.click();
  await expect(button).toBeDisabled();
  await page.locator("#tower-back").click();
  await expect(tower).toBeFocused();
  await expect(tower).toContainText("Lv. 2 · Change");
  await page.reload();
  await open();
  await expect(page.locator("#opponent-tower")).toHaveValue("chef");
  await expect(row).toContainText("Collection Lv. 2 · 1,311 HP · 47 damage");
  await expect(row).toContainText("0/4 copies");
  await expect(page.locator(".bag-balances")).toContainText("4 prestige");
});

test("collection claims clear the lobby indicator and preserve mastery details on compact phones", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 300 });
  await page.addInitScript(() => {
    const key = "browser-royale.profile.v1";
    if (!localStorage.getItem(key))
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          sound: false,
          music: false,
          inventory: {
            gems: 0,
            bank: 0,
            prestige: 0,
            claimed: [],
            tower: {},
            copies: {},
            levels: { knight: 7 },
            wins: { knight: 3 },
            mastery: { "knight/DealDamage": 123 },
            wild: {},
            shards: {},
          },
        }),
      );
  });
  await page.goto("/");
  const wallet = page.locator("#open-road");
  await expect(wallet).toHaveClass(/reward-ready/);
  await expect(page.locator('[data-nav="upgrades"]')).toHaveClass(/reward-ready/);
  await wallet.click();
  const inventory = page.locator("#open-inventory");
  await expect(inventory).toContainText("Claim reward");
  await inventory.click();
  await page.locator("#claim-collection").click();
  await expect(page.locator(".road-receipt")).toContainText("50");
  await page.reload();
  await expect(wallet).not.toHaveClass(/reward-ready/);
  await expect(page.locator('[data-nav="upgrades"]')).not.toHaveClass(/reward-ready/);
  await wallet.click();
  await inventory.click();
  await expect(page.locator("#claim-collection")).toBeDisabled();
  await expect(page.locator(".collection-prize summary")).toContainText(
    "1 of 349",
  );
  await page.locator("#upgrade-search").fill("Knight");
  const details = page.locator('[data-upgrade="knight"] .mastery-list');
  await details.locator("summary").click();
  await expect(details.locator("p").first()).toContainText("123 /");
  expect(
    await page
      .getByRole("dialog")
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
});

test("Crown Chest unlock persists before the reward is collected", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const k = "browser-royale.profile.v1";
    if (!localStorage.getItem(k))
      localStorage.setItem(
        k,
        JSON.stringify({
          version: 1,
          seenTutorial: true,
          music: false,
          sound: false,
          chests: [{ index: 7, arena: 1, roll: 5 }],
        }),
      );
  });
  await page.goto("/");
  await page.getByRole("button", { name: /Unlock crown chest/ }).click();
  const timer = page.getByRole("button", { name: /Crown Chest ready in/ });
  await expect(timer.locator("img")).toHaveAttribute("src", /cycle-star.png$/);
  await expect(timer).toBeVisible();
  await page.reload();
  await expect(timer).toBeVisible();
  await page.evaluate(() => {
    const k = "browser-royale.profile.v1";
    const saved = JSON.parse(localStorage.getItem(k)!);
    saved.chests[0].readyAt = Date.now() + 1500;
    localStorage.setItem(k, JSON.stringify(saved));
  });
  await page.reload();
  await page.getByRole("button", { name: "Open crown chest" }).click();
  await expect(page.locator("#claim-done")).toBeVisible();
  await expect(page.locator("[data-chest]")).toHaveCount(0);
});

test("Crown Chest speed-up quotes, cancels and collects for the displayed gems", async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  await page.addInitScript(() => {
    const key = "browser-royale.profile.v1";
    if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({
      version:1,seenTutorial:true,music:false,sound:false,
      chests:[{index:7,arena:1,roll:5,readyAt:Date.now()+3600000}],
    }));
  });
  await page.goto("/");
  const timer = page.getByRole("button", {name:/Crown Chest ready in/});
  await timer.click();
  await expect(page.locator("#chest-price")).toContainText("100 → 94");
  await page.locator("#wait-chest").click();
  await expect(timer).toBeFocused();
  await timer.click();
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.getByRole("button",{name:"Open now · 6 gems"}).click();
  await expect(page.locator(".chest-opening")).toBeVisible();
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(page.locator(".chest-opening")).toHaveCount(0);
  await expect(page.locator(".reward-chest")).toBeVisible();
  await expect(page.locator(".chest-cards li")).toHaveCount(5);
  await expect(page.locator(".reward-items")).toContainText("+32");
  const card = page.getByRole("button", {name:/Inspect Goblin Cage/});
  await card.click();
  await expect(page.locator("#card-back")).toHaveText("Back to rewards");
  await page.setViewportSize({width:568,height:320});
  await page.keyboard.press("Escape");
  await expect(card).toBeFocused();
  await card.click();
  await page.locator("#card-back").click();
  await expect(card).toBeFocused();
  await expect(page.locator("#claim-done")).toBeVisible();
  for (const [width,height] of [[320,568],[568,320],[320,300]]) {
    await page.setViewportSize({width,height});
    await expect(page.locator("#claim-done")).toBeInViewport({ratio:1});
    await expect.poll(()=>page.locator(".chest-cards").evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({width:320,height:568});
  await page.reload();
  await expect(page.locator("[data-chest]")).toHaveCount(0);
  await page.locator("#open-road").click();
  await expect(page.locator(".bag-balances")).toContainText("94 gems");
});

test("the chest receipt separates Wild Cards and banked gold and survives reload",async({page})=>{
  await page.setViewportSize({width:320,height:568});
  await page.addInitScript(()=>{
    const key="browser-royale.profile.v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({
      version:1,seenTutorial:true,sound:false,music:false,trophies:1100,best:1100,
      gold:4999999,chests:[{index:0,arena:4,roll:1}],chestCursor:1,
    }));
  });
  await page.goto("/");
  await page.locator('[data-chest="0"]').click();
  const wild=page.locator(".chest-cards [data-reward-kind=wild]");
  await expect(wild).toContainText("×3");
  await expect(wild.locator("img")).toHaveAttribute("src",/wild-common.png$/);
  await wild.locator("img").evaluate(img=>(img as HTMLImageElement).decode());
  await expect(page.locator(".reward-copy")).toContainText("1 to wallet · 42 gold sent to your bank.");
  await expect(page.locator(".reward-items b")).toHaveText(["+43","+6"]);
  await expect(page.locator("#claim-done")).toBeInViewport({ratio:1});
  await page.reload();
  await page.locator("#open-road").click();
  await expect(page.locator("#bank-claim")).toContainText("42");
  await page.locator("#open-inventory").click();
  await expect(page.locator(".wild-balances")).toContainText("×3");
  await expect(page.locator(".wild-balances img")).toHaveAttribute("alt","Common Wild Cards");
});

test("Crystals appear in max-level chest receipts and shop quotes on compact screens",async({page})=>{
  await page.setViewportSize({width:320,height:568});
  const bag=emptyInventory();
  for(const card of CARDS) bag.levels[card.id]=economy.upgrades[card.rarity].steps.length;
  await page.addInitScript((inventory)=>{
    const key="browser-royale.profile.v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({
      version:1,seenTutorial:true,sound:false,music:false,inventory,
      gold:10000,chests:[{index:0,arena:1,roll:1}],chestCursor:1,
    }));
  },bag);
  await page.goto("/");
  await page.locator('[data-chest="0"]').click();
  const crystals=page.locator('[data-reward-kind="crystals"]');
  await expect(crystals).toHaveCount(1);
  await crystals.locator("img").evaluate(img=>(img as HTMLImageElement).decode());
  const count=Number((await crystals.locator("b").innerText()).slice(1));
  expect(count).toBeGreaterThan(0);
  await expect(page.locator(".reward-items")).toContainText("+"+count+"Crystals");
  await page.locator("#claim-done").click();
  await page.reload();
  await page.locator("#open-road").click();
  await page.locator("#open-shop").click();
  await expect(page.locator(".bag-balances")).toContainText(count+" Crystals");
  const offer=page.locator('[data-offer="1"]');
  await expect(offer.locator("..")).toContainText("→");
  await offer.click();
  await offer.click();
  await expect(offer).toBeDisabled();
  await expect(page.locator(".road-receipt")).toContainText("Crystals");
});

test("lobby shortcuts restore focus and track both Sunday gifts across midnight", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.clock.install({ time: new Date("2026-12-19T23:58:00Z") });
  await page.addInitScript(() => {
    localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
      version: 1, seenTutorial: true, music: false, sound: false,
      best: 13890, trophies: 13890, gold: 5000000,
    }));
  });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const preview = (await page.locator(".arena-preview").boundingBox())!;
  const art = (await page.locator(".stadium-art > svg").boundingBox())!;
  const score = (await page.locator(".stadium-score").boundingBox())!;
  expect(art.y).toBeGreaterThanOrEqual(preview.y);
  expect(art.y + art.height).toBeLessThanOrEqual(score.y);
  expect(score.y + score.height).toBeLessThanOrEqual(preview.y + preview.height);
  const shop = page.locator('[data-nav="shop"]');
  const upgrades = page.locator('[data-nav="upgrades"]');
  const gift = page.locator('[data-offer="0"]');
  await expect(shop).toHaveClass(/reward-ready/);
  await shop.click();
  await gift.click();
  await expect(shop).not.toHaveClass(/reward-ready/);
  await page.keyboard.press("Escape");
  await expect(shop).toBeFocused();
  await page.clock.fastForward(125000);
  await expect(shop).toHaveClass(/reward-ready/);
  await shop.click();
  await gift.click();
  await expect(shop).toHaveClass(/reward-ready/);
  await page.locator('[data-offer="6"]').click();
  await expect(shop).not.toHaveClass(/reward-ready/);
  await page.keyboard.press("Escape");
  await expect(shop).toBeFocused();
  await upgrades.click();
  await page.locator("#inventory-back").click();
  await expect(page.locator("#open-shop")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(upgrades).toBeFocused();
});

test("a shop quote keeps both choices and the remaining balance above the fold", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
    version: 1, seenTutorial: true, music: false, sound: false, gold: 5000000,
    best: 4900, trophies: 4900,
  })));
  await page.goto("/");
  await page.locator('[data-nav="shop"]').click();
  const offer = page.locator('[data-offer="5"]');
  for (const [width, height] of [[320, 568], [568, 320], [320, 300], [768, 1024]]) {
    await page.setViewportSize({width, height});
    await offer.click();
    const quote = page.locator(".shop-offer.quoting");
    await expect(quote).toContainText("After purchase");
    await expect(quote).toBeInViewport({ratio: 1});
    await page.setViewportSize({ width: height, height: width });
    await expect(quote).toBeInViewport({ratio: 1});
    await expect.poll(async () => {
      const heading = (await page.locator(".modal-heading").boundingBox())!;
      return (await quote.boundingBox())!.y - heading.y - heading.height;
    }).toBeGreaterThanOrEqual(0);
    await page.locator("#cancel-offer").click();
    await expect(offer).toBeFocused();
    await expect(offer).toBeInViewport({ratio: 1});
  }
  await expect(page.locator("#gems")).toHaveText("100");
});

test("upgrade filters combine with search and update after spending a shared Wild Card", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
    version: 1, seenTutorial: true, music: false, sound: false, gold: 100,
    inventory: { copies: { knight: 1, archers: 1 }, gems: 100, levels: {}, wild: { Common: 1 }, shards: {},
      bank: 0, prestige: 0, claimed: [], tower: {}, wins: {} },
  })));
  await page.goto("/");
  await page.locator('[data-nav="upgrades"]').click();
  const ready = page.locator('[data-upgrade-filter="ready"]');
  const visible = page.locator("[data-upgrade]:visible");
  const search = page.locator("#upgrade-search");
  const y = (await ready.boundingBox())!.y;
  await page.locator('[data-upgrade-filter="deck"]').click();
  await expect(visible).toHaveCount(8);
  await expect(ready).toHaveText("Ready · 2");
  await ready.click();
  await expect(visible).toHaveCount(2);
  await expect(page.locator('[data-buy="knight"]')).toContainText("1 wild");
  expect((await ready.boundingBox())!.y).toEqual(y);
  await search.fill("arrows");
  await expect(visible).toHaveCount(0);
  await search.clear();
  await page.locator('[data-buy="knight"]').click();
  await page.locator("#cancel-upgrade").click();
  await expect(ready).toHaveAttribute("aria-pressed", "true");
  await page.locator('[data-buy="knight"]').click();
  await page.locator("#confirm-upgrade").click();
  await expect(ready).toHaveText("Ready · 0");
  await expect(ready).toHaveAttribute("aria-pressed", "true");
  await expect(visible).toHaveCount(0);
  await expect(page.locator(".search-status")).toContainText("without gems");
  await page.locator('[data-upgrade-filter="all"]').click();
  await expect(visible).toHaveCount(124);
  await expect(page.locator('[data-upgrade="knight"]')).toContainText("0/4 copies");
});

test("Daily Deals keeps quotes in place and explains gold overflow before and after payment", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 300 });
  const key = "browser-royale.profile.v1";
  await page.addInitScript(key => localStorage.setItem(key, JSON.stringify({
    version: 1, seenTutorial: true, music: false, sound: false,
    gold: 4999990, best: 4900, trophies: 4900,
  })), key);
  await page.goto("/");
  const shop = page.locator('[data-nav="shop"]');
  await shop.click();
  const offer = page.locator('[data-offer="5"]');
  const panel = page.locator('[data-view="shop"]');
  const other = await page.locator('[data-offer="1"]').elementHandle();
  const clock = await page.locator("#shop-countdown").elementHandle();
  await offer.scrollIntoViewIfNeeded();
  const top = await panel.evaluate(el => el.scrollTop);
  const before = await page.evaluate(key => localStorage.getItem(key), key);
  await offer.focus();
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  const quote = page.locator(".shop-offer.quoting");
  await expect(quote).toContainText("10 to wallet · 590 to bank");
  await expect(quote).toContainText("After purchase · 80 gems");
  await expect(quote).toBeInViewport({ratio:1});
  await page.keyboard.press("Escape");
  await expect(offer).toBeFocused();
  await expect(page.locator("#cancel-offer")).toHaveCount(0);
  expect(await panel.evaluate(el => el.scrollTop)).toBeCloseTo(top, 0);
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(before);
  await offer.click();
  expect(await other!.evaluate(el => el.isConnected)).toBe(true);
  expect(await clock!.evaluate(el => el.isConnected)).toBe(true);
  await offer.click();
  await expect(offer).toBeDisabled();
  const receipt = page.locator(".shop-offer .road-receipt");
  await expect(receipt).toBeFocused();
  await expect(receipt).toContainText("10 to wallet · 590 banked · 80 gems left");
  await page.setViewportSize({width:568,height:320});
  await expect(page.locator(".shop-offer.settled")).toBeInViewport({ratio:1});
  await expect(receipt).toBeInViewport({ratio:1});
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key);
  expect(saved).toMatchObject({gold:5000000,inventory:{bank:590,gems:80}});
  await page.keyboard.press("Escape");
  await expect(shop).toBeFocused();
});

test("a stale gold payout returns to the revised deal without charging gems", async ({page}) => {
  const key = "browser-royale.profile.v1";
  await page.setViewportSize({width:320,height:568});
  await page.addInitScript(key => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
    version: 1, seenTutorial: true, music: false, sound: false,
    gold: 5000000, best: 4900, trophies: 4900,
  })); }, key);
  await page.goto("/");
  await page.locator('[data-nav="shop"]').click();
  const offer = page.locator('[data-offer="5"]');
  await offer.click();
  await expect(page.locator(".quoting")).toContainText("600 to bank");
  const other = await page.context().newPage();
  await other.goto("/");
  await other.locator('[data-nav="shop"]').click();
  const card = other.locator('[data-offer="3"]');
  const cost = parseInt((await card.innerText()).replaceAll(",", ""), 10);
  expect(cost).toBeGreaterThanOrEqual(600);
  await card.click();
  await card.click();
  await expect(card).toBeDisabled();
  await other.close();
  await offer.click();
  const message = page.locator(".shop-details .road-receipt");
  await expect(message).toBeFocused();
  await expect(message).toContainText("Progress changed");
  await expect(page.locator(".settled, .quoting")).toHaveCount(0);
  await expect(offer).toHaveText("20 gems");
  await expect(page.locator(".shop-details .bag-balances")).toContainText("100 gems");
  await expect(offer.locator("..")).not.toContainText("to bank");
  await offer.click();
  await expect(offer).toHaveText("Confirm 20 gems");
  await offer.click();
  await expect(offer).toBeDisabled();
  await expect(message).toContainText("80 gems left");
});

test("chest confirmation refreshes a changed wallet before spending", async ({page}) => {
  await page.setViewportSize({width:320,height:300});
  await page.addInitScript(inventory => {
    const key = "browser-royale.profile.v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      version:1, seenTutorial:true, music:false, sound:false, inventory,
      chests:[{index:7,arena:1,roll:5}],
    }));
  }, emptyInventory());
  await page.goto("/");
  await page.locator('[data-chest="0"]').click();
  await page.evaluate(() => {
    const key = "browser-royale.profile.v1";
    const saved = JSON.parse(localStorage.getItem(key)!);
    saved.chests[0].readyAt = Date.now() + 3600000;
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await page.reload();
  await page.locator('[data-chest="0"]').click();
  const finish = page.locator("#finish-chest");
  await expect(page.locator("#chest-price")).toContainText("100 → 94");
  for (const gems of [80, 2]) {
    await page.evaluate(gems => {
      const key = "browser-royale.profile.v1";
      const saved = JSON.parse(localStorage.getItem(key)!);
      saved.inventory.gems = gems;
      localStorage.setItem(key, JSON.stringify(saved));
    }, gems);
    await finish.click();
    await expect(page.locator("#chest-price")).toContainText(
      gems === 80 ? "Balance changed · 80 → 74" : "You need 4 more",
    );
    await expect(page.locator("#wait-chest")).toBeInViewport({ratio:1});
  }
  await expect(finish).toBeDisabled();
  await page.locator("#wait-chest").click();
  await expect(page.locator('[data-chest="0"]')).toBeFocused();
});

test("an open chest timer updates the price and enables free opening", async ({page}) => {
  await page.clock.install();
  await page.addInitScript(inventory => {
    localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
      version:1, seenTutorial:true, music:false, sound:false, inventory,
      chests:[{index:7,arena:1,roll:5,readyAt:Date.now()+4230000}],
    }));
  }, {...emptyInventory(), gems:0});
  await page.goto("/");
  await page.locator('[data-chest="0"]').click();
  const finish = page.locator("#finish-chest");
  const progress = page.locator(".chest-unlock-info progress");
  await expect(page.locator(".chest-unlock-info")).toContainText("Arena 1 · 480 gold · 32 cards");
  await expect(progress).toHaveAttribute("max", "86400");
  const elapsed = await progress.evaluate(el => (el as HTMLProgressElement).value);
  await expect(finish).toHaveText("Open now · 8 gems");
  await expect(finish).toBeDisabled();
  await page.clock.fastForward(31000);
  await expect(finish).toHaveText("Open now · 7 gems");
  expect(await progress.evaluate(el => (el as HTMLProgressElement).value)).toBeGreaterThan(elapsed);
  await page.clock.fastForward(4200000);
  await expect(finish).toHaveText("Open free");
  await expect(progress).toHaveJSProperty("value", 86400);
  await expect(page.locator("#chest-price")).toHaveText("No gems needed.");
  await finish.click();
  await page.locator("#claim-done").click();
  await expect(page.locator("#chest-title")).toBeFocused();
});

test("chest timer uses the earned arena and keeps both choices visible on short screens", async ({page}) => {
  await page.setViewportSize({width:320,height:300});
  await page.addInitScript(inventory => {
    localStorage.setItem("browser-royale.profile.v1", JSON.stringify({
      version:1, seenTutorial:true, music:false, sound:false, inventory,
      trophies:0, chests:[{index:7,arena:32,roll:5,readyAt:Date.now()+86300000}],
    }));
  }, {...emptyInventory(), gems:0});
  await page.goto("/");
  await page.locator('[data-chest="0"]').click();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator(".chest-unlock-info")).toContainText("Arena 32 · 3,300 gold · 220 cards");
  await expect(page.locator("#finish-chest")).toBeDisabled();
  for (const [width,height] of [[320,300],[568,320],[320,568]]) {
    await page.setViewportSize({width,height});
    for (const selector of [".chest-unlock-info", "#finish-chest", "#wait-chest"])
      await expect(page.locator(selector)).toBeInViewport({ratio:1});
  }
});
