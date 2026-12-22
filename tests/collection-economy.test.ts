import { beforeEach, it, expect, vi } from "vitest";
import { Battle } from "../src/game/engine";
import { stageCard } from "./fixtures/hand";
import { CARDS } from "../src/game/cards";
import {
  inventory, shopOffers,
  milestones,
  claimMilestone,
  validInventory,
  upgradeInfo, upgradeQuote,
  victoryCards, type ChestStack,
} from "../src/game/collection";
import {
  loadProfile,
  saveProfile,
  recordBattle,
  updateInventory,
  importProgress,
  exportProgress,
  openChest,
} from "../src/game/profile";
import table from "../src/game/apk-collection.json" with {type:"json"};
import progression from "../src/game/apk-progression.json" with {type:"json"};
import { goldCap, road, cycleLength } from "../src/game/progression";
beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  });
});
it("resolves every non-gold milestone once and restores the exact inventory", () => {
  const p = loadProfile();
  p.best = 14000;
  expect(
    new Set([...road.map((x) => x.trophies), ...milestones.map((x) => x.at)])
      .size,
  ).toBe(217);
  for (const r of milestones) {
    expect(claimMilestone(p, r.at, r.key), JSON.stringify(r)).toBeTruthy();
    expect(claimMilestone(p, r.at, r.alt || r.key)).toBeNull();
  }
  expect(inventory(p).gems).toBe(4100);
  expect(inventory(p).claimed).toHaveLength(161);
  expect(inventory(p).shards.archers).toBeGreaterThanOrEqual(6);
  expect(validInventory(p.inventory)).toBe(true);
  expect(importProgress(exportProgress(p)).inventory).toEqual(p.inventory);
});
it("protects alternative choices from a second tab and blocks early or invalid claims", () => {
  const p = loadProfile();
  expect(claimMilestone(p, 50, "goblins")).toBeNull();
  p.best = 50;
  saveProfile(p);
  const stale = loadProfile();
  expect(
    updateInventory(p, { type: "claim", at: 50, choice: "knight" }),
  ).toBeNull();
  expect(
    updateInventory(p, { type: "claim", at: 50, choice: "spear-goblins" }),
  ).toBeTruthy();
  expect(
    updateInventory(stale, { type: "claim", at: 50, choice: "goblins" }),
  ).toBeNull();
  expect(inventory(loadProfile()).copies).toEqual({ "spear-goblins": 20 });
});
it("charges the quoted level once, including wild cards and explicit gem shortfalls", () => {
  const p = loadProfile();
  const b = inventory(p);
  b.wild.Common = 1;
  const first = { type: "upgrade", id: "knight", level: 1, gems: 50 } as const;
  saveProfile(p);
  const stale = loadProfile();
  expect(updateInventory(p, { ...first, gems: 0 })).toBeNull();
  expect(updateInventory(p, first)).toBeTruthy();
  expect(updateInventory(stale, first)).toBeNull();
  expect(loadProfile()).toMatchObject({
    gold: 95,
    inventory: {
      gems: 50,
      prestige: 4,
      levels: { knight: 1 },
      wild: { Common: 0 },
    },
  });
  for (const c of CARDS)
    expect(upgradeInfo(inventory(p), c.id).required, c.name).toBeGreaterThan(0);
});
it("reports milestone gold that a full wallet sends to the bank", () => {
  const results = [goldCap, goldCap - 150, 0].map(gold => {
    const p = loadProfile();
    p.gold = gold;
    p.trophies = p.best = 60;
    inventory(p).bank = 0;
    const b = new Battle({ ai: false, seed: 7 });
    b.finish("blue", "Victory");
    return { ...recordBattle(p, b), bank: inventory(p).bank };
  });
  expect(results[0]).toMatchObject({ gold: 0, banked: 400, bank: 400 });
  expect(results[1]).toMatchObject({ gold: 150, banked: 250, bank: 250 });
  expect(results[2]).toMatchObject({ gold: 400, bank: 0 });
  expect(results[2]).not.toHaveProperty("banked");
});
it("keeps surplus gold in the bank and pays each ranked win mastery once", () => {
  const p = loadProfile();
  p.gold = goldCap;
  p.chests = ["silver"];
  openChest(p, 0);
  expect(inventory(p).bank).toBe(150);
  const b = new Battle({ ai: false, seed: 7 });
  b.players.blue.elixir = 10;
  for (let i = 0; i < 2; i++)
    expect(b.play("blue", stageCard(b, "blue", "knight"), 4, 20).ok).toBe(true);
  expect(b.play("red", stageCard(b, "red", "archers"), 4, 10).ok).toBe(true);
  b.finish("blue", "Victory");
  for (let i = 0; i < 3; i++) recordBattle(p, b, { practice: true });
  expect(inventory(p).wins).toEqual({});
  const results = Array.from({length:4}, () => recordBattle(p, b));
  expect(results.map(result => result.masteryGold ?? 0)).toEqual([0, 0, 1000, 0]);
  expect(results.map(result => result.masteryChanges)).toEqual([
    ...[1,2,3].map(after => [{
      id: "knight", kind: "WinMatches", before: after - 1, after, goal: 3, gold: after === 3 ? 1000 : 0,
    }]),
    undefined,
  ]);
  expect(inventory(p).wins).toEqual({knight:3});
  expect(inventory(p).bank).toBe(150 + 1000 + 400);
  p.gold -= 200;
  saveProfile(p);
  expect(updateInventory(p, { type: "bank" })).toBeTruthy();
  expect(inventory(p).bank).toBe(1350);
  expect(p.gold).toBe(goldCap);
});
it("awards reproducible cards or tower copies in every cycle slot", () => {
  const p = loadProfile(),
    q = loadProfile();
  for (let index = 0; index < cycleLength; index++) {
    const chest = { index, arena: (index % 32) + 1, roll: 41232 };
    const cards = victoryCards(p, chest);
    expect(cards.length).toBeGreaterThan(0);
    expect(cards).toEqual(victoryCards(q, chest));
  }
  expect(inventory(p).tower.Princess).toBeGreaterThan(0);
  expect(inventory(p)).toEqual(inventory(q));
});
it("honors arena unlocks, distinct cards and the full copy budget across all victory arenas", () => {
  const sum = (items: Record<string, number>) => Object.values(items).reduce((a,b)=>a+b,0);
  for (const name of ["FreeNoUnlock","SilverNoUnlock","Star"] as const) {
    const index = progression.cycle.indexOf(name);
    const {count,stacks} = table.drops[name];
    for (const {number:arena,multiplier} of progression.arenas) {
      let wildcardChests = 0;
      for (let seed=0; seed<64; seed++) {
        const p = loadProfile();
        victoryCards(p,{index,arena,roll:seed*8191});
        const {copies,wild} = inventory(p);
        expect(sum(copies)+sum(wild)).toBe(Math.floor(count*multiplier/100));
        for (const id of Object.keys(copies))
          expect(table.unlock[id as keyof typeof table.unlock]).toBeLessThanOrEqual(arena);
        if (sum(wild)) wildcardChests++;
        else expect(Object.keys(copies)).toHaveLength(stacks);
      }
      expect(wildcardChests > 0).toBe(arena>=4 && name!=="Star");
    }
  }
});

it("credits the fixed Trophy Road Wild Cards once and keeps them through save and restore", () => {
  const p=loadProfile();
  p.best=4150;
  const reward=milestones.find(r=>r.at===4150)!;
  const receipt=claimMilestone(p,4150,reward.key);
  expect(receipt).toContain("64 × Common Wild Card");
  const {copies,wild}=inventory(p);
  expect(wild).toEqual({Common:64,Rare:18,Epic:6,Legendary:1});
  expect(Object.values(copies).reduce((a,b)=>a+b,0)).toBe(261);
  expect(Object.keys(copies)).toHaveLength(8);
  expect(claimMilestone(p,4150,reward.key)).toBeNull();
  expect(importProgress(exportProgress(p)).inventory?.wild).toEqual(wild);
});

it("never promotes a whole victory stack to Champion", () => {
  const champions = CARDS.filter((c) => c.rarity === "Champion");
  for (let index = 0; index < cycleLength; index++) {
    const p = loadProfile();
    victoryCards(p, { index, arena: 32, roll: 41232 });
    const total = champions.reduce(
      (sum, c) => sum + (inventory(p).copies[c.id] ?? 0),
      0,
    );
    expect(total).toBeLessThanOrEqual(1);
  }
});

it("claims collection rewards in order across tabs without consuming cards", async () => {
  const { collectionScore, collectionTrack } =
    await import("../src/game/collection");
  const p = loadProfile(),
    bag = inventory(p);
  expect(collectionTrack).toHaveLength(349);
  expect(collectionScore(bag)).toBe(17);
  expect(updateInventory(p, { type: "collection", at: 20 })).toBeNull();
  for (const c of CARDS) bag.copies[c.id] = 1;
  saveProfile(p);
  const stale = loadProfile();
  expect(updateInventory(p, { type: "collection", at: 30 })).toBeNull();
  for (const at of [20, 30, 40, 50, 60]) {
    expect(updateInventory(p, { type: "collection", at })).toBeTruthy();
    expect(updateInventory(stale, { type: "collection", at })).toBeNull();
  }
  const saved = inventory(loadProfile());
  expect(saved.collectionClaimed).toBe(5);
  expect(saved.gems).toBeGreaterThanOrEqual(250);
  expect(saved.wild.Common).toBeGreaterThanOrEqual(20);
  expect(saved.copies.knight).toBeGreaterThanOrEqual(1);
  expect(validInventory({ ...saved, collectionClaimed: 350 })).toBe(false);
});

it("reaches all 349 prizes through actual upgrades without relying on shard drops", async () => {
  const { claimCollection, collectionScore, collectionTrack, upgrade, upgradeTower, towerUpgradeInfo } =
    await import("../src/game/collection");
  const p = loadProfile(), bag = inventory(p);
  expect(collectionScore(bag)).toBe(17);
  for (const { id } of CARDS) {
    // Supply the cost of each step, leaving levels and bonuses to the game.
    for (let u = upgradeInfo(bag, id); u.required; u = upgradeInfo(bag, id)) {
      bag.copies[id] = u.required;
      p.gold = u.cost;
      const before = collectionScore(bag);
      expect(upgrade(p, id, u.level, 0)).toBe(true);
      expect(collectionScore(bag) - before).toBe(u.finalUpgrade ? 5 : 1);
    }
  }
  expect(collectionScore(bag)).toBe(2481);
  const tower = "princess";
  for (let u = towerUpgradeInfo(bag, tower); u.required; u = towerUpgradeInfo(bag, tower)) {
    bag.tower.Princess = u.required;
    p.gold = u.cost;
    const before = collectionScore(bag);
    expect(upgradeTower(p, tower, u.level)).toBeTruthy();
    expect(collectionScore(bag) - before).toBe(u.finalUpgrade ? 5 : 1);
  }
  expect(bag.shards).toEqual({});
  expect(collectionScore(bag)).toBe(2500);
  expect(collectionScore(inventory(importProgress(exportProgress(p))))).toBe(2500);
  for (const { at } of collectionTrack) {
    expect(claimCollection(p, at)).toBeTruthy();
    expect(claimCollection(p, at)).toBeNull();
  }
  expect(bag.collectionClaimed).toBe(349);
  expect(validInventory(bag)).toBe(true);
  expect(inventory(importProgress(exportProgress(p)))).toEqual(bag);
});

it("keeps the first six-shard bonus separate from the max-level bonus", async () => {
  const { collectionScore } = await import("../src/game/collection");
  const bag = inventory(loadProfile());
  bag.levels.knight = table.upgrades.Common.steps.length;
  const before = collectionScore(bag);
  for (const [count, bonus] of [[5, 0], [6, 5], [12, 5]]) {
    bag.shards.knight = count;
    expect(collectionScore(bag)).toBe(before + bonus);
  }
});

it("deals all 30 daily gifts with arena stacks, Sunday epics and five legendary offers", async () => {
  const p = loadProfile();
  for (const best of [0, 14000]) {
    p.best = best;
    const days = Array.from({ length: 30 }, (_, i) => shopOffers(p, i));
    const gifts = days.map((d) => d.find((o) => o.slot === 0)!);
    expect(gifts.filter((o) => o.kind === "gold")).toHaveLength(10);
    expect(gifts.filter((o) => o.kind === "card")).toHaveLength(12);
    expect(gifts.filter((o) => o.kind === "gems")).toHaveLength(4);
    expect(gifts.filter((o) => o.kind === "chest")).toHaveLength(4);
    for (const offers of days)
      for (const offer of offers) expect(offer.count).toBeGreaterThan(0);
    if (best) {
      expect(days.flat().filter((o) => o.slot === 4)).toHaveLength(5);
      expect(days.flat().filter((o) => o.slot === 6)).toHaveLength(4);
    }
  }
});
it("applies each trophy breakpoint once to paid Epics without changing Sunday gifts", () => {
  const p = loadProfile();
  for (const [threshold, increase] of [[4000, 2], [4300, 1], [4900, 1]]) {
    for (let day = 0; day < 30; day++) {
      p.best = threshold - 1;
      const before = shopOffers(p, day);
      p.best = threshold;
      const after = shopOffers(p, day);
      const original = before.find(o => o.slot === 3)!;
      const epic = after.find(o => o.slot === 3)!;
      expect(epic.card).toBe(original.card);
      expect(epic.count).toBe(original.count + increase);
      expect(epic.gold).toBe(epic.count * 200);
      expect(after.filter(o => o.slot !== 3)).toEqual(before.filter(o => o.slot !== 3));
    }
  }
});

it("rejects expired Epic amounts within an arena and converts the full purchased stack", () => {
  const p = loadProfile();
  p.best = 4899;
  p.gold = 10000;
  const old = shopOffers(p).find(o => o.slot === 3)!;
  p.best = 4900;
  saveProfile(p);
  expect(updateInventory(p, { type: "shop", token: old.token })).toBeNull();
  const offer = shopOffers(p).find(o => o.slot === 3)!;
  expect([5, 7, 9]).toContain(offer.count);
  inventory(p).levels[offer.card!] = table.upgrades.Epic.steps.length;
  saveProfile(p);
  const converted = shopOffers(p).find(o => o.slot === 3)!;
  expect(updateInventory(p, { type: "shop", token: converted.token })).toBe(converted.label);
  const saved = loadProfile();
  expect(saved.gold).toBe(10000 - offer.count * 200);
  expect(saved.inventory?.crystals).toBe(offer.count * 60);
  expect(shopOffers(saved).find(o => o.slot === 3)?.sold).toBe(true);
});

it.each([1, 5])("requires a fresh confirmation when another tab changes the currency for slot %i", slot => {
  const p = loadProfile();
  p.gold = 10000;
  inventory(p).gems = 100;
  saveProfile(p);
  const other = loadProfile();
  const offer = shopOffers(p).find(o => o.slot === slot)!;
  const quotedBalance = offer.gold ? p.gold : inventory(p).gems;
  if (offer.gold) other.gold--;
  else inventory(other).gems--;
  saveProfile(other);
  const action = { type: "shop", token: offer.token, quotedBalance } as const;
  expect(updateInventory(p, action)).toBeNull();
  expect(loadProfile().inventory?.shop).toBeUndefined();
  expect(updateInventory(p, { ...action, quotedBalance: quotedBalance - 1 })).toBe(offer.label);
});

it("requotes a gold purchase when another tab changes the wallet overflow", () => {
  const p = loadProfile();
  p.gold = progression.goldCap;
  inventory(p).gems = 100;
  saveProfile(p);
  const offer = shopOffers(p).find(o => o.slot === 5)!;
  expect(offer.banked).toBe(offer.count);
  const other = loadProfile();
  other.gold -= 10;
  saveProfile(other);
  const action = { type: "shop", token: offer.token, quotedBalance: 100 } as const;
  expect(updateInventory(p, action)).toBeNull();
  expect(loadProfile().inventory?.gems).toBe(100);
  const revised = shopOffers(p).find(o => o.slot === 5)!;
  expect(revised.banked).toBe(offer.count - 10);
  expect(updateInventory(p, { ...action, token: revised.token })).toContain(`${revised.banked} banked`);
  const saved = loadProfile();
  expect(saved.gold).toBe(progression.goldCap);
  expect(saved.inventory?.bank).toBe(revised.banked);
  expect(saved.inventory?.gems).toBe(100 - offer.gems);
  expect(updateInventory(p, { ...action, token: revised.token })).toBeNull();
});

it("rechecks the shop day, price, balance and slot before saving", async () => {
  const { shopDay } = await import("../src/game/collection");
  const p = loadProfile();
  p.gold = 0;
  saveProfile(p);
  const offer = shopOffers(p).find((o) => o.slot === 1)!;
  const stale = loadProfile();
  expect(updateInventory(p, { type: "shop", token: offer.token })).toBeNull();
  p.gold = 10000;
  saveProfile(p);
  expect(
    updateInventory(p, {
      type: "shop",
      token: shopOffers(p, shopDay() - 1)[0].token,
    }),
  ).toBeNull();
  expect(
    updateInventory(p, { type: "shop", token: offer.token + "1" }),
  ).toBeNull();
  expect(updateInventory(p, { type: "shop", token: offer.token })).toBe(
    offer.label,
  );
  expect(
    updateInventory(stale, { type: "shop", token: offer.token }),
  ).toBeNull();
  expect(loadProfile().gold).toBe(10000 - offer.gold);
  expect(inventory(loadProfile()).copies[offer.card!]).toBe(offer.count);
  expect(shopOffers(loadProfile(), shopDay() + 1).some((o) => o.sold)).toBe(
    false,
  );
});

it("draws eligible tower rarities and spends saved tower copies once", async () => {
  const { chestName } = await import("../src/game/progression");
  const index = Array.from({ length: cycleLength }, (_, i) => i).find(
    (index) => chestName({ arena: 1, roll: 1, index }) === "tower",
  )!;
  for (const [arena, expected] of [
    [7, 1],
    [8, 2],
    [11, 3],
    [13, 4],
  ] as const) {
    const p = loadProfile();
    for (let i = 0; i < 300; i++)
      victoryCards(p, { index, arena, roll: i * 991 });
    expect(Object.keys(inventory(p).tower)).toHaveLength(expected);
  }
  const p = loadProfile();
  inventory(p).tower.Princess = 2;
  saveProfile(p);
  const order = { type: "towerUpgrade", id: "princess", level: 1 } as const;
  expect(updateInventory(p, order)).toBeTruthy();
  expect(updateInventory(p, order)).toBeNull();
  expect(inventory(loadProfile()).towerLevels?.princess).toBe(1);
  expect(inventory(loadProfile()).tower.Princess).toBe(0);
});

it("gates cosmetics on ordered claims and keeps independent layers across saves", () => {
  const p = loadProfile();
  const bag = inventory(p);
  const equip = (id: string, enabled = true) =>
    updateInventory(p, { type: "cosmetic", id, enabled });
  saveProfile(p);
  expect(equip("Chronos1020")).toBeNull();
  expect(equip("1057")).toBeNull();
  expect(equip("__proto__")).toBeNull();
  expect(validInventory({ ...bag, equipped: { skin: "1057" } })).toBe(false);
  inventory(p).collectionClaimed = 349;
  saveProfile(p);
  for (const id of ["Chronos1020", "Chronos1019", "1057", "Chronos1022"])
    expect(equip(id)).toBeTruthy();
  expect(equip("Chronos1020", false)).toBeNull();
  expect(loadProfile().inventory?.equipped).toEqual({
    background: "Chronos1022", foreground: "Chronos1019", skin: "1057",
  });
  expect(validInventory({ ...inventory(p), equipped: { skin: "Chronos1020" } })).toBe(false);
  expect(equip("1057",false)).toBeTruthy();
  expect(loadProfile().inventory?.equipped?.skin).toBeUndefined();
});

it("grants each Training Camp chest once in order and enforces its timer across saves", async()=>{
  const {lessonOptions}=await import("../src/game/training");
  const p=loadProfile(), original=p.gold;
  const now=vi.spyOn(Date,"now").mockReturnValue(100000);
  const finish=(id:number,win=true,practice=false)=>{
    const b=new Battle(lessonOptions(id));
    b.finish(win?"blue":"red","End");
    return recordBattle(p,b,{practice}).lessonChest;
  };
  const claim=(id:number,profile=p)=>updateInventory(profile,{type:"lessonChest",id});
  try{
    finish(3);finish(1,false);finish(1,true,true);
    expect(p.inventory?.lessonChests).toBeUndefined();
    expect(finish(1)).toBe(1);
    expect(finish(1)).toBeUndefined();
    const stale=loadProfile();
    expect(p.inventory?.lessonChests).toEqual([101000]);
    expect(claim(1)).toBeNull();
    now.mockReturnValue(101000);
    expect(claim(1)).toContain("18 gold");
    expect(claim(1,stale)).toBeNull();
    expect(inventory(p).copies).toEqual({knight:1,musketeer:1,"mini-pekka":1});
    expect(finish(2)).toBeUndefined();
    const upgrade = {type:"upgrade",id:"knight",level:1,gems:0} as const;
    expect(upgradeInfo(inventory(p),"knight")).toMatchObject({owned:2,cost:5,gems:0});
    const older=loadProfile();
    expect(updateInventory(p,upgrade)).toBe("Upgraded to level 2");
    expect(updateInventory(older,upgrade)).toBeNull();
    expect(inventory(p).copies.knight).toBe(0);
    expect(p.gold-original).toBe(13);
    expect(lessonOptions(2,inventory(p).levels).levels.knight).toBe(2);
    expect(finish(2)).toBe(2);
    expect(finish(3)).toBeUndefined();
    now.mockReturnValue(102000);
    expect(claim(2)).toBeNull();
    const name = {type:"lessonName", previous:p.name, name:" Player "} as const;
    expect(updateInventory(p,{...name,name:"  "})).toBeNull();
    expect(updateInventory(p,name)).toBe("Welcome, Player!");
    expect(loadProfile().name).toBe("Player");
    expect(updateInventory(older,name)).toBeNull();
    expect(finish(3)).toBeUndefined();
    expect(claim(2)).toContain("24 gold");
    expect(finish(3)).toBe(3);
    expect(claim(3)).toBeNull();
    now.mockReturnValue(10902000);
    expect(claim(3)).toBeTruthy();
    expect(claim(3)).toBeNull();
    expect(loadProfile().inventory?.lessonChests).toEqual([0,0,0]);
    expect(Object.values(inventory(p).copies).reduce((a,b)=>a+b,0)).toBe(10);
    expect(p.gold-original).toBeGreaterThanOrEqual(65);
    expect(p.gold-original).toBeLessThanOrEqual(69);
    expect(p.trophies).toBe(0);
    expect(p.rankedWins).toBe(0);
    expect(p.chests).toEqual([]);
    expect(validInventory({...inventory(p),lessonChests:[0,0,0,0]})).toBe(false);
  }finally{now.mockRestore()}
});

it("converts only max-level drops at each package rarity rate, including towers", () => {
  const p = loadProfile(), full = loadProfile();
  const bag = inventory(full);
  for (const card of CARDS) bag.levels[card.id] = table.upgrades[card.rarity].steps.length;
  bag.towerLevels = {princess:table.upgrades.Common.steps.length};
  expect(table.crystals).toEqual({Common:1,Rare:6,Epic:60,Legendary:600,Champion:1200});
  for(let index=0; index<cycleLength; index++) {
    const chest = {index,roll:index+1,arena:1};
    const original: ChestStack[] = [], converted: ChestStack[] = [];
    victoryCards(p,chest,original);
    victoryCards(full,chest,converted);
    const sources = original.filter(stack => stack.kind !== "wild");
    const currency = converted.filter(stack => stack.kind === "crystals");
    expect(currency).toHaveLength(sources.length ? 1 : 0);
    if (currency.length) {
      expect(currency[0].sources.map(({kind,id,copies}) => [kind,id,copies]))
        .toEqual(sources.map(({kind,id,count}) => [kind,id,count]));
      expect(currency[0].sources.reduce((sum,s) => sum+s.crystals,0)).toBe(currency[0].count);
    }
  }
  const baseline = inventory(p);
  const expected = CARDS.reduce((sum,c)=>sum+(baseline.copies[c.id]??0)*table.crystals[c.rarity],baseline.tower.Princess);
  expect(bag.crystals).toBe(expected);
  expect(bag.wild).toEqual(baseline.wild);
  expect(bag.copies).toEqual({});
  expect(bag.tower).toEqual({});
  expect(importProgress(exportProgress(full)).inventory?.crystals).toBe(expected);
  expect(validInventory({...bag,crystals:-1})).toBe(false);
});

it("rejects an old shop quote if the card reached max level in another tab", async()=>{
  const p=loadProfile();
  p.gold=100000;
  const before=shopOffers(p).find(o=>o.slot===2)!;
  const bag=inventory(p);
  bag.levels[before.card!]=table.upgrades.Rare.steps.length;
  saveProfile(p);
  expect(updateInventory(p,{type:"shop",token:before.token})).toBeNull();
  const after=shopOffers(p).find(o=>o.slot===2)!;
  expect(after.label).toContain(after.count*6+" Crystals");
  const buy={type:"shop",token:after.token} as const;
  expect(updateInventory(p,buy)).toBe(after.label);
  expect(updateInventory(p,buy)).toBeNull();
  expect(loadProfile().inventory?.crystals).toBe(after.count*6);
  expect(loadProfile().gold).toBe(100000-after.gold);
});

it("keeps copies until the final upgrade, converting only the remainder",()=>{
  const p=loadProfile();
  const bag=inventory(p);
  p.gold=goldCap;
  bag.levels.knight=table.upgrades.Common.steps.length-1;
  const u=upgradeInfo(bag,"knight");
  bag.copies.knight=u.required+5;
  saveProfile(p);
  const order={type:"upgrade",id:"knight",level:u.level,gems:0} as const;
  expect(updateInventory(p,order)).toContain("+5 Crystals");
  expect(updateInventory(p,order)).toBeNull();
  expect(loadProfile().inventory?.copies.knight).toBe(0);
  expect(loadProfile().inventory?.crystals).toBe(5);
});

it("requires a fresh confirmation when the gem price stays zero but Wild Card use changes",()=>{
  const p=loadProfile();
  inventory(p).copies.knight=2;
  inventory(p).wild.Common=2;
  saveProfile(p);
  const order={type:"upgrade",id:"knight",level:1,gems:0} as const;
  const quote=upgradeQuote(p,order);
  const other=loadProfile();
  inventory(other).copies.knight=1;
  saveProfile(other);
  expect(updateInventory(p,{...order,quote})).toBeNull();
  expect(inventory(loadProfile()).wild.Common).toBe(2);
  expect(updateInventory(p,{...order,quote:upgradeQuote(p,order)})).toBeTruthy();
  expect(inventory(loadProfile()).wild.Common).toBe(1);
});

it("refreshes a tower preview if the final surplus changed in another tab",()=>{
  const p=loadProfile();
  p.gold=goldCap;
  const steps=table.upgrades.Common.steps;
  const bag=inventory(p);
  bag.towerLevels={princess:steps.length-1};
  bag.tower.Princess=steps.at(-1)![0]+4;
  saveProfile(p);
  const order={type:"towerUpgrade",id:"princess",level:steps.length} as const;
  const quote=upgradeQuote(p,order);
  const other=loadProfile();
  inventory(other).tower.Princess++;
  saveProfile(other);
  expect(updateInventory(p,{...order,quote})).toBeNull();
  expect(loadProfile().gold).toBe(goldCap);
  expect(updateInventory(p,{...order,quote:upgradeQuote(p,order)})).toContain("+5 Crystals");
});

it("keeps the selected reward across backups and accepts older threshold-only claims", () => {
  const p = loadProfile();
  p.best = 125;
  claimMilestone(p, 50, "spear-goblins");
  const bag = inventory(p);
  expect(importProgress(exportProgress(p)).inventory?.roadChoices).toEqual({50: "spear-goblins"});
  expect(validInventory({...bag, roadChoices: {50: "knight"}})).toBe(false);
  expect(validInventory({...bag, roadChoices: {125: "goblin-hut"}})).toBe(false);
  expect(validInventory({...bag, roadChoices: []})).toBe(false);
  delete bag.roadChoices;
  expect(validInventory(bag)).toBe(true);
  expect(claimMilestone(p, 50, "goblins")).toBeNull();
  expect(claimMilestone(p, 125, "goblin-cage")).toBeTruthy();
  expect(bag.roadChoices).toEqual({125: "goblin-cage"});
});

it("refreshes a card deal when another tab changes the projected copy balance or level", () => {
  const p = loadProfile();
  p.gold = 10000;
  const offer = () => shopOffers(p).find(o => o.slot === 1)!;
  const first = offer();
  const id = first.card!;
  inventory(p).copies[id] = 1;
  saveProfile(p);
  expect(updateInventory(p, { type: "shop", token: first.token })).toBeNull();
  const second = offer();
  inventory(p).levels[id] = 1;
  saveProfile(p);
  expect(updateInventory(p, { type: "shop", token: second.token })).toBeNull();
  expect(loadProfile().gold).toBe(10000);
  const current = offer();
  expect(updateInventory(p, { type: "shop", token: current.token })).toBeTruthy();
  expect(loadProfile().inventory?.copies[id]).toBe(1 + current.count);
  expect(loadProfile().gold).toBe(10000 - current.gold);
});
