import { expect, it } from "vitest";
import { Battle } from "../src/game/engine";
import { CARDS, STARTER_DECK } from "../src/game/cards";
import { limits, MasteryTally, objectives } from "../src/game/mastery";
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
