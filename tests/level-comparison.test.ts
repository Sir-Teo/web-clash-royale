import { expect, it } from "vitest";
import { CARDS } from "../src/game/cards";
import {
  emptyInventory,
  upgrade,
  upgradeInfo,
  upgradePath,
  upgradeTower,
} from "../src/game/collection";
import { loadProfile } from "../src/game/profile";
import { towers, type TowerTroop } from "../src/game/tower-troops";
import { heroes, type Hero } from "../src/game/heroes";
import { collectionStats, heroDetails } from "../src/ui/upgrade-stats";
import config from "../src/game/apk-collection.json" with { type: "json" };

it("matches successive purchases for every card including rate changes and final conversions", () => {
  const profile = loadProfile();
  for (const { id, rarity } of CARDS) {
    for (const owned of [0, 7, 50000]) {
      const bag = emptyInventory();
      bag.copies[id] = owned;
      bag.wild[rarity] = 5;
      profile.inventory = bag;
      profile.gold = bag.gems = 1000000;
      const snapshot = structuredClone(bag);
      const plan = upgradePath(bag, { card: id }, profile.gold);
      expect(bag).toEqual(snapshot);
      expect(plan.path.length).toBe(config.upgrades[rarity].steps.length);
      expect(plan.reachable).toBe(plan.max);
      let required = 0;
      for (const step of plan.path) {
        const u = upgradeInfo(bag, id);
        required += u.required;
        expect(upgrade(profile, id, u.level, u.gems)).toBe(true);
        expect(step.level).toBe(u.level + 1);
        expect(step.total, id).toEqual({
          required,
          cost: 1000000 - profile.gold,
          copies: Math.min(required, owned),
          wild: 5 - bag.wild[rarity],
          missing: Math.max(0, required - owned - 5),
          gems: 1000000 - bag.gems,
          prestige: bag.prestige,
          crystals: bag.crystals ?? 0,
        });
      }
      expect(upgradePath(bag, { card: id }, 0).path).toEqual([]);
    }
  }
});

it("uses the tutorial Knight once, respects both wallet limits and keeps banked gold separate", () => {
  const bag = emptyInventory();
  bag.lessonChests = [0];
  bag.bank = 1000;
  bag.copies.knight = 1;
  bag.gems = 99;
  const plan = (gold: number) => upgradePath(bag, { card: "knight" }, gold);
  expect(plan(4).reachable).toBe(1);
  expect(plan(25).reachable).toBe(2);
  expect(plan(25).path[1].total).toMatchObject({
    copies: 2,
    gems: 100,
    cost: 25,
    missing: 4,
  });
  bag.gems++;
  expect(plan(25).reachable).toBe(3);
  bag.levels.knight = 1;
  expect(plan(25).path[0].total).toMatchObject({
    copies: 1,
    gems: 75,
    cost: 20,
    missing: 3,
  });
});

it("uses tower copies only, including surplus conversion and the separate Tower Princess key", () => {
  const profile = loadProfile();
  for (const tower of Object.keys(towers) as TowerTroop[]) {
    const bag = emptyInventory();
    const key = tower === "princess" ? "Princess" : tower;
    profile.inventory = bag;
    profile.gold = bag.gems = 1000000;
    bag.copies.princess = bag.wild[towers[tower].rarity] = 50000;
    const plan = () => upgradePath(bag, { tower }, profile.gold);
    expect(plan().reachable).toBe(plan().level);
    bag.tower[key] = 2;
    expect(plan().reachable).toBe(plan().level + 1);
    bag.tower[key] = 50000;
    for (const { level, total } of plan().path) {
      expect(upgradeTower(profile, tower, level - 1)).toBeTruthy();
      expect(total).toMatchObject({
        cost: 1000000 - profile.gold,
        prestige: bag.prestige,
        wild: 0,
        missing: 0,
        gems: 0,
        crystals: bag.crystals ?? 0,
      });
    }
  }
});

it("quotes leveled Hero abilities consistently with collection stats", () => {
  for (const id of Object.keys(heroes) as Hero[]) {
    const { first, max } = upgradePath(emptyInventory(), { card: id }, 0);
    for (let level = first; level <= max; level++) {
      const rows = collectionStats(id, level, "hero").slice(
        collectionStats(id, level).length,
      );
      if (id !== "wizard")
        for (const [label, amount] of rows)
          expect(heroDetails(id, undefined, level)).toContain(
            label + " · " + amount,
          );
    }
  }
  expect(heroDetails("knight", undefined, 1)).toContain("Shield · 200");
  expect(heroDetails("knight", 133, 1)).toContain("Shield · 512");
  expect(heroDetails("balloon", undefined, 11)).toContain(
    "Cadet tower damage · 20",
  );
  expect(heroDetails("electro-wizard", undefined, 11)).toContain(
    "Tower damage per beam · 64",
  );
  expect(heroDetails("bowler", undefined, 11)).toContain(
    "Siege tower damage · 192",
  );
});
