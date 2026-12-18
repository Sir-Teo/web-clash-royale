import { it, expect } from "vitest";
import { deckLevels, validLevels } from "../src/game/battle-levels";
import { Battle } from "../src/game/engine";
import { STARTER_DECK } from "../src/game/cards";
import { stageCard } from "./fixtures/hand";

it("scales deployed units and direct spell damage with the saved card level", () => {
  function measure(upgrades: number) {
    const levels = deckLevels(STARTER_DECK, {
      knight: upgrades,
      fireball: upgrades,
    });
    const b = new Battle({ levels, seed: 33, ai: false });
    b.players.blue.elixir = 10;
    b.play("blue", stageCard(b, "blue", "knight"), 4, 22);
    b.play("blue", stageCard(b, "blue", "fireball"), 4, 10);
    const unit = b.entities.find((e) => e.card === "knight")!;
    expect(unit.battleLevel).toBe(levels.knight);
    expect(b.entities[0].battleLevel).toBe(b.battleLevel("blue", "tower"));
    return [unit.hp, unit.damage, b.projectiles[0].damage];
  }
  const base = measure(0),
    next = measure(1);
  for (let i = 0; i < base.length; i++)
    expect(next[i]).toBeGreaterThan(base[i]);
});
it("records independent levels and rejects impossible level snapshots", () => {
  const levels = deckLevels(STARTER_DECK, { knight: 3, giant: 1 });
  const b = new Battle({ seed: 1, levels, ai: true });
  levels.knight = 18;
  expect(validLevels(levels, STARTER_DECK)).toBe(false);
  expect(b.battleLevel("blue", "knight")).toBe(4);
  expect(() => new Battle({ levels })).toThrow(/levels/);
  for (let i = 0; i < 800 && !b.winner; i++) b.step();
  const replay = new Battle({ replay: b.exportReplay() });
  while (replay.tick < b.tick && !replay.winner) replay.step();
  expect(replay.entities).toEqual(b.entities);
  expect(replay.levels).toEqual(b.levels);
});

it("uses the summoner's upgrade curve for death spawns, regardless of the child's deck level", () => {
  const deck = [...STARTER_DECK];
  deck[0] = "goblin-cage";
  function brawler(upgrades: number, version: 103 | 105) {
    const levels = deckLevels(deck, { "goblin-cage": upgrades });
    const b = new Battle({
      replay: {
        ...new Battle({ deck, levels, ai: false, seed: 75 }).exportReplay(),
        version,
      },
    });
    b.players.blue.elixir = 10;
    b.play("blue", stageCard(b, "blue", "goblin-cage"), 5, 22);
    const cage = b.entities.find((e) => e.card === "goblin-cage")!;
    (b as any).hurt(cage, cage.hp);
    return b.entities.find((e) => e.card === "goblin-brawler")!;
  }
  const first = brawler(0, 105),
    second = brawler(1, 105);
  expect(first.battleLevel).toBe(3);
  expect(second.hp).toBeGreaterThan(first.hp);
  expect(second.damage).toBeGreaterThan(first.damage);
  expect(brawler(0, 103).hp).toBe(brawler(1, 103).hp);
});
it("scales barbarians from a barrel with the spell's level", () => {
  const deck = [...STARTER_DECK];
  deck[0] = "barbarian-barrel";
  const levels = deckLevels(deck, { "barbarian-barrel": 2 });
  const b = new Battle({ deck, levels, seed: 11, ai: false });
  b.play("blue", stageCard(b, "blue", "barbarian-barrel"), 5, 22);
  for (let i = 0; i < 90; i++) b.step();
  const barbarian = b.entities.find((e) => e.card === "barbarians");
  expect(barbarian?.battleLevel).toBe(levels["barbarian-barrel"]);
});
