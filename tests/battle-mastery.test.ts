import { expect, it } from "vitest";
import { CARDS } from "../src/game/cards";
import {
  inventory,
  masteryWins,
  settleMastery,
  upgradeInfo,
} from "../src/game/collection";
import { MasteryTally, objectives } from "../src/game/mastery";
import { loadProfile } from "../src/game/profile";
import { battleMastery } from "../src/ui/battle-mastery";

it("itemizes all 822 objective tiers once and shows the next cumulative target", () => {
  const p = loadProfile();
  const bag = inventory(p);
  const ids = CARDS.map((card) => card.id);
  for (const id of ids) {
    bag.levels[id] = 16 - upgradeInfo(bag, id).level;
    bag.wins[id] = 3;
  }
  let total = 0;
  for (let index = 0; index < 3; index++) {
    const count = new MasteryTally(ids);
    for (const id of ids) {
      for (const task of objectives(id)) {
        const previous = task.tiers[index - 1]?.[0] ?? 0;
        count.counts.set(id + "/" + task.kind, task.tiers[index][0] - previous);
      }
    }
    const changes = settleMastery(p, ids, count);
    const saved = structuredClone(bag);
    const result = battleMastery(changes, bag);
    expect(result.cards).toHaveLength(ids.length);
    let paid = 0;
    for (const card of result.cards) {
      expect(card.level).toBe(16);
      for (const row of card.tasks) {
        const tiers = objectives(card.id).find(
          (t) => t.kind === row.kind,
        )!.tiers;
        const [goal, gold] = tiers[index];
        expect(row.earned).toMatchObject([
          { goal, gold, label: "Tier " + (index + 1) },
        ]);
        expect(row.target.goal).toBe(tiers[Math.min(2, index + 1)][0]);
        expect(row.target.earned).toBe(index === 2);
        paid += gold;
        total++;
      }
    }
    expect(result.gold).toBe(paid);
    expect(bag).toEqual(saved);
  }
  expect(total).toBe(822);
});

it("retains the original win and level requirements after later changes to the collection", () => {
  const p = loadProfile();
  const bag = inventory(p);
  bag.wins.knight = 1;
  const first = battleMastery(masteryWins(p, ["knight"]), bag);
  const unlock = battleMastery(masteryWins(p, ["knight", "knight"]), bag);
  bag.levels.knight = 15;
  expect(first.cards[0].tasks[0]).toMatchObject({
    before: 1,
    after: 2,
    earned: [],
    target: { goal: 3, gold: 1000, earned: false },
  });
  expect(unlock.cards[0].tasks[0].earned).toMatchObject([
    { goal: 3, gold: 1000, label: "Mastery" },
  ]);
  expect(unlock.cards[0].progress.rows[1]).toMatchObject({
    needsLevel: true,
    needsWins: false,
  });
  expect(first.cards[0].progress.rows[1].needsWins).toBe(true);
  expect(unlock.gold).toBe(1000);
  expect(bag.bank).toBe(1000);
});

it("only reports newly crossed tiers when a large gain reaches the final cap", () => {
  const p = loadProfile();
  const bag = inventory(p);
  bag.wins.knight = 3;
  bag.levels.knight = 6;
  bag.mastery = { "knight/DealDamage": 37000 };
  const tally = new MasteryTally(["knight"]);
  tally.add("knight", "DealDamage", 200000);
  const changes = settleMastery(p, ["knight"], tally);
  const report = battleMastery(changes, bag);
  const damage = report.cards[0].tasks[0];
  expect(damage.earned.map((tier) => tier.label)).toEqual(["Tier 2", "Tier 3"]);
  expect(damage.after - damage.before).toBe(133000);
  expect(report.gold).toBe(8000);
  expect(battleMastery(settleMastery(p, ["knight"], tally), bag)).toEqual({
    cards: [],
    gold: 0,
  });
});
