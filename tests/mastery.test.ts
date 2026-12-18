import { expect, it } from "vitest";
import { Battle } from "../src/game/engine";
import { CARDS, STARTER_DECK } from "../src/game/cards";
import { limits, masteryProgress, MasteryTally, objectives } from "../src/game/mastery";
import {
  inventory,
  settleMastery,
  upgradeInfo,
  validInventory,
} from "../src/game/collection";
import { loadProfile, recordBattle } from "../src/game/profile";
import { stageCard } from "./fixtures/hand";

it("caps all 274 extra goals and pays each package tier only once", () => {
  const p = loadProfile(),
    bag = inventory(p),
    ids = CARDS.map((c) => c.id);
  const tracker = new MasteryTally(ids);
  expect(limits.size).toBe(274);
  let total = 0;
  for (const id of ids) {
    bag.wins[id] = 3;
    bag.levels[id] = 16 - upgradeInfo(bag, id).level;
    for (const task of objectives(id)) {
      total += task.tiers.reduce((sum, [, gold]) => sum + gold, 0);
      tracker.counts.set(id + "/" + task.kind, 100000000);
    }
  }
  settleMastery(p, ids, tracker);
  expect(bag.bank).toBe(total);
  expect(validInventory(bag)).toBe(true);
  settleMastery(p, ids, tracker);
  expect(bag.bank).toBe(total);
  expect(
    validInventory({ ...bag, mastery: { "knight/DealDamage": 170001 } }),
  ).toBe(false);
});
it("separates repeated deployments while counting a single-battle objective once", () => {
  const tracker = new MasteryTally(["princess", "hog-rider"]);
  for (let i = 0; i < 20; i++) {
    tracker.add("princess", "AttackSingleDeploy", 1, i % 2);
    tracker.add("hog-rider", "DealTowerHitsSingleBattle", 1, i);
  }
  expect(tracker.counts.get("princess/AttackSingleDeploy")).toBe(2);
  expect(tracker.counts.get("hog-rider/DealTowerHitsSingleBattle")).toBe(1);
});
it("records real melee and projectile hits without changing battle outcomes or paying practice", () => {
  const run = (trackMastery: boolean) => {
    const b = new Battle({ ai: false, seed: 3, trackMastery });
    b.players.blue.elixir = 10;
    b.play("blue", stageCard(b, "blue", "knight"), 4, 19);
    b.play("blue", stageCard(b, "blue", "fireball"), 3, 6);
    for (let i = 0; i < 420; i++) b.step();
    b.finish("red", "End");
    return b;
  };
  const b = run(true);
  expect(b.entities).toEqual(run(false).entities);
  const n = b.mastery!.counts.get("knight/DealDamage")!;
  expect(n).toBeGreaterThan(0);
  expect(b.mastery!.counts.get("fireball/DealDamage")).toBeGreaterThan(0);
  const p = loadProfile(),
    bag = inventory(p);
  bag.wins.knight = 3;
  settleMastery(p, STARTER_DECK, b.mastery!);
  expect(bag.mastery).toBeUndefined();
  bag.levels.knight = 9;
  recordBattle(p, b, { practice: true });
  expect(bag.mastery).toBeUndefined();
  recordBattle(p, b);
  expect(bag.mastery?.["knight/DealDamage"]).toBe(Math.floor(n));
});

it("attributes ranged hits to the active Rage spell separately from Lumberjack and Hero zones", () => {
  const tracker = new MasteryTally(["rage", "lumberjack"]);
  const b = new Battle({ ai: false, seed: 1 });
  const tower = b.entities.find((e) => e.team === "red")!;
  const ally = b.entities.find((e) => e.team === "blue")!;
  ally.rage = { remaining: 10 };
  tracker.rage(21, 12);
  tracker.enrage(21, ally.id, 10);
  tracker.enrage(22, ally.id, 10);
  tracker.hit(tower, 50, ally, 1);
  expect(tracker.counts.get("lumberjack/EnrageUnits")).toBe(1);
  expect(tracker.counts.has("rage/BuffedUnitsDealDamage")).toBe(false);
  tracker.rage(23);
  tracker.enrage(23, ally.id, 3);
  tracker.enrage(23, ally.id, 4);
  const shot = {
    source: ally.id,
    style: "arrow",
  } as import("../src/game/battle-core").Projectile;
  tracker.hit(tower, 70, shot, 3.5);
  tracker.hit(tower, 70, shot, 4);
  expect(tracker.counts.get("rage/EnrageUnits")).toBe(1);
  expect(tracker.counts.get("rage/BuffedUnitsDealDamage")).toBe(70);
});

it("credits a live Princess Tower projectile inside a paid Rage area", () => {
  const b = new Battle({
    ai: false,
    seed: 3,
    trackMastery: true,
    deck: ["rage", ...STARTER_DECK.slice(1)],
  });
  const tower = b.entities.find((e) => e.team === "blue" && !e.king)!;
  expect(b.play("red", stageCard(b, "red", "giant"), 4, 12).ok).toBe(true);
  const giant = b.entities.find((e) => e.card === "giant")!;
  Object.assign(giant, { x: tower.x, y: tower.y - 5, speed: 0 });
  expect(
    b.play("blue", stageCard(b, "blue", "rage"), tower.x, tower.y).ok,
  ).toBe(true);
  for (let i = 0; i < 120; i++) b.step();
  expect(b.mastery!.counts.get("rage/BuffedUnitsDealDamage")).toBeGreaterThan(
    0,
  );
});

it("renders every mastery tier with package instructions and card overrides", () => {
  const bag = inventory(loadProfile());
  for (const { id } of CARDS) {
    const progress = masteryProgress(id, 1, bag);
    expect(progress.earned).toBe(0);
    expect(progress.rows).toHaveLength(objectives(id).length + 1);
    for (const row of progress.rows) {
      expect(row.title).toBeTruthy();
      for (const tier of row.tiers) {
        expect(tier.description).toBeTruthy();
        expect(tier.description).not.toMatch(/<[^>]+>/);
      }
    }
  }
  const { rows } = masteryProgress("goblinstein", 16, bag);
  expect(rows.find(row => row.kind === "HitAnythingWithCharge")?.target.description)
    .toContain("Lightning Link");
});

it("reports gold for newly completed damage tiers even in ranked losses", () => {
  const p = loadProfile(), bag = inventory(p);
  bag.wins.knight = 3;
  bag.levels.knight = 6;
  bag.mastery = { "knight/DealDamage": 36999 };
  for (const gold of [4000, 0]) {
    const b = new Battle({ ai: false, seed: 3, trackMastery: true, deck: STARTER_DECK });
    b.mastery!.add("knight", "DealDamage", 10);
    b.finish("red", "End");
    expect(recordBattle(p, b).masteryGold ?? 0).toBe(gold);
    expect(bag.bank).toBe(4000);
  }
});

it("shows only credited progress and combines tier rewards without counting excess damage", () => {
  const p = loadProfile(), bag = inventory(p);
  bag.wins.knight = 3;
  bag.levels.knight = 6;
  const b = new Battle({ ai: false, seed: 3, trackMastery: true, deck: STARTER_DECK });
  b.mastery!.add("knight", "DealDamage", 200000);
  b.mastery!.add("knight", "ReceiveHits", 30);
  b.finish("red", "End");
  expect(recordBattle(p, b, {practice:true}).masteryChanges).toBeUndefined();
  expect(recordBattle(p, b).masteryChanges).toEqual([{
    id: "knight", kind: "DealDamage", before: 0, after: 170000, goal: 170000, gold: 12000,
  }]);
  expect(recordBattle(p, b).masteryChanges).toBeUndefined();
  expect(bag.bank).toBe(12000);
});
