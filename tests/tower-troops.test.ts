import { it, expect } from "vitest";
import { Battle } from "../src/game/engine";
import { towers, type TowerTroop } from "../src/game/tower-troops";
import { combatTraits } from "../src/game/combat";
import { stageCard } from "./fixtures/hand";

it.each(Object.keys(towers) as TowerTroop[])(
  "retains %s combat stats and replay timing",
  (towerTroop) => {
    const b = new Battle({ seed: 15, ai: true, towerTroop });
    const sides = b.entities.filter((e) => e.team === "blue" && !e.king);
    expect(sides).toHaveLength(2);
    for (const e of sides) {
      const profile = towers[towerTroop];
      expect(e.hp).toEqual(profile.hp);
      expect(e.damage).toEqual(profile.damage);
      expect(combatTraits(e).projectile?.speed).toEqual(
        profile.projectileSpeed,
      );
    }
    for (let i = 0; i < 1500 && !b.winner; i++) b.step();
    const replay = new Battle({ replay: b.exportReplay() });
    while (replay.tick < b.tick && !replay.winner) replay.step();
    expect(replay.entities).toEqual(b.entities);
  },
);
it("restores one dagger every 900ms up to eight", () => {
  const b = new Battle({ towerTroop: "duchess", ai: false });
  const side = b.entities.find((e) => e.towerTroop === "duchess")!;
  expect(side.daggers).toBe(8);
  side.daggers = 0;
  for (let i = 0; i < 26; i++) b.step();
  expect(side.daggers).toBe(0);
  b.step();
  expect(side.daggers).toBe(1);
  for (let i = 0; i < 300; i++) b.step();
  expect(side.daggers).toBe(8);
});
it("delivers cooked pancakes to a surviving friendly troop", () => {
  const b = new Battle({ towerTroop: "chef", ai: false });
  for (let i = 0; i < 930; i++) b.step();
  b.play("blue", stageCard(b, "blue", "giant"), 4, 22);
  const giant = b.entities.find((e) => e.card === "giant")!;
  const before = giant.hp;
  for (let i = 0; i < 95; i++) b.step();
  expect(giant.chefBoosts).toBe(1);
  expect(giant.hp).toBeGreaterThan(before);
});

it.each(Object.keys(towers) as TowerTroop[])(
  "keeps enemy %s independent of ranked tower upgrades",
  async (opponentTower) => {
    const { deckLevels } = await import("../src/game/battle-levels");
    const { STARTER_DECK } = await import("../src/game/cards");
    const levels = deckLevels(STARTER_DECK, {});
    const b = new Battle({
      levels,
      towerLevel: 6,
      towerTroop: "cannoneer",
      opponentTower,
      seed: 9,
    });
    const left = b.entities.filter((e) => !e.king && e.team === "blue");
    const right = b.entities.filter((e) => !e.king && e.team === "red");
    expect(
      left.every((e) => e.battleLevel === 6 && e.towerTroop === "cannoneer"),
    ).toBe(true);
    expect(
      right.every(
        (e) =>
          (e.towerTroop ?? "princess") === opponentTower && e.battleLevel === 2,
      ),
    ).toBe(true);
    for (let i = 0; i < 1350 && !b.winner; i++) b.step();
    const replay = new Battle({ replay: b.exportReplay() });
    while (replay.tick < b.tick && !replay.winner) replay.step();
    expect(replay.entities).toEqual(b.entities);
    expect(
      () => new Battle({ levels, towerLevel: 5, towerTroop: "cannoneer" }),
    ).toThrow(/level/);
  },
);
