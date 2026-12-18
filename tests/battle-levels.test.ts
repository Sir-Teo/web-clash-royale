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
