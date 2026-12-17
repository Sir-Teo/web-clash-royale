import { beforeEach, it, expect, vi } from "vitest";
import { Battle } from "../src/game/engine";
import { CARDS } from "../src/game/cards";
import {
  inventory,
  milestones,
  claimMilestone,
  validInventory,
  upgradeInfo,
  victoryCards,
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
it("keeps surplus gold in the bank and pays each ranked win mastery once", () => {
  const p = loadProfile();
  p.gold = goldCap;
  p.chests = ["silver"];
  openChest(p, 0);
  expect(inventory(p).bank).toBe(150);
  const b = new Battle({ ai: false, seed: 7 });
  b.finish("blue", "Victory");
  for (let i = 0; i < 3; i++) recordBattle(p, b, { practice: true });
  expect(inventory(p).wins).toEqual({});
  for (let i = 0; i < 4; i++) recordBattle(p, b);
  expect(inventory(p).bank).toBe(150 + 8000 + 400);
  p.gold -= 200;
  saveProfile(p);
  expect(updateInventory(p, { type: "bank" })).toBeTruthy();
  expect(inventory(p).bank).toBe(8350);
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
it("never promotes a whole victory stack to Champion", () => {
  const champions = CARDS.filter((c) => c.rarity === "Champion");
  for (let index = 0; index < cycleLength; index++) {
    const p = loadProfile();
    victoryCards(p, { index, arena: 32, roll: 41232 });
    const total = champions.reduce((sum, c) => sum + (inventory(p).copies[c.id] ?? 0), 0);
    expect(total).toBeLessThanOrEqual(1);
  }
});
