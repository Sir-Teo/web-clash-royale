import { describe, expect, it } from "vitest";
import { Battle, type Replay } from "../src/game/engine";
import { thinkAI } from "../src/game/ai";
import type { CardId } from "../src/game/cards";
import { ARENA_EDGE_RULES, COMBAT_FIX_RULES } from "../src/game/match-pacing";
import { HOME_SPELL_LIMIT } from "../src/game/placement-bounds";

/** An empty recording fixes the rules while the test plays its own cards. */
function battleAt(version: number) {
  const replay = new Battle({ seed: 3, ai: false }).exportReplay();
  return new Battle({ replay: { ...replay, version, duration: 3000 } as Replay });
}

function hutTroops(team: "blue" | "red", x: number, rulesVersion: number) {
  const battle = battleAt(rulesVersion);
  const player = battle.players[team];
  player.hand[0] = "barbarian-hut";
  player.elixir = 10;
  expect(battle.play(team, 0, x, team === "blue" ? 24 : 8).ok).toBe(true);
  const spots: number[] = [];
  const known = new Set(battle.entities.map(e => e.id));
  for (let i = 0; i < 900; i++) {
    battle.step();
    for (const e of battle.entities) {
      if (known.has(e.id)) continue;
      known.add(e.id);
      spots.push(e.x);
    }
  }
  expect(spots.length).toBeGreaterThan(0);
  return spots;
}

describe("troops released at the arena edge", () => {
  it.each(["blue", "red"] as const)("keeps a %s Barbarian Hut's troops inside", team => {
    for (const x of [0.5, 17.5])
      for (const spot of hutTroops(team, x, ARENA_EDGE_RULES)) {
        expect(spot).toBeGreaterThanOrEqual(0.5);
        expect(spot).toBeLessThanOrEqual(17.5);
      }
  });
  it("replays earlier recordings with their original positions and leaves inner tiles alone", () => {
    expect(Math.min(...hutTroops("blue", 0.5, COMBAT_FIX_RULES))).toBeLessThan(0.5);
    expect(hutTroops("blue", 6, ARENA_EDGE_RULES))
      .toEqual(hutTroops("blue", 6, COMBAT_FIX_RULES));
  });
});

describe("a building placed on a troop at the arena edge", () => {
  function push(team: "blue" | "red", version: number) {
    const battle = battleAt(version);
    const player = battle.players[team];
    const mirrored = (y: number) => team === "blue" ? y : 32 - y;
    const play = (card: CardId, x: number, y: number) => {
      player.elixir = 10;
      player.hand[0] = card;
      expect(battle.play(team, 0, x, y).ok).toBe(true);
    };
    play("knight", 0.5, mirrored(25));
    for (let i = 0; i < 45; i++) battle.step();
    const knight = battle.entities.find(e => e.card === "knight")!;
    play("cannon", 1.2, knight.y);
    let edge = Infinity;
    for (let tick = 1; tick <= 400; tick++) {
      battle.step();
      edge = Math.min(edge, knight.x);
      if (mirrored(knight.y) < 18.5) return { edge, tick };
    }
    throw new Error("The Knight never passed the Cannon.");
  }
  it.each(["blue", "red"] as const)("keeps a %s Knight inside without holding it up", team => {
    const before = push(team, COMBAT_FIX_RULES), after = push(team, ARENA_EDGE_RULES);
    expect(before.edge).toBeLessThan(0.5);
    expect(after.edge).toBe(0.5);
    expect(after.tick - before.tick).toBeLessThanOrEqual(5);
  });
});

describe("the opponent's spells against a troop at the river", () => {
  function decide(card: CardId, rulesVersion: number) {
    const battle = battleAt(rulesVersion);
    const { blue, red } = battle.players;
    blue.hand[0] = "skeleton-army";
    blue.elixir = 10;
    expect(battle.play("blue", 0, 4, 20).ok).toBe(true);
    battle.step();
    // A crowd just past the bridge asks for a spell beyond the last legal row.
    for (const e of battle.entities) if (e.team === "blue" && e.kind === "troop") {
      e.x = 4; e.y = 14.8; e.deploy = 0;
    }
    red.hand = [card, "golem", "pekka", "lava-hound"];
    red.elixir = 4;
    const before = battle.actions.length;
    for (let i = 0; i < 20 && battle.actions.length === before; i++) thinkAI(battle);
    return battle.actions[before];
  }
  it.each(["barbarian-barrel", "royal-delivery"] as const)("plays %s from the last legal row", card => {
    expect(decide(card, COMBAT_FIX_RULES)).toBeUndefined();
    expect(decide(card, ARENA_EDGE_RULES)).toMatchObject({ team: "red", card, x: 4, y: HOME_SPELL_LIMIT.red });
  });
});
