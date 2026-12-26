import fixture from "./fixtures/inferno-relock.json";
import type { Replay } from "../src/game/engine";
import { expect, it } from "vitest";
import {
  Battle,
  STEP,
  type Entity,
  type EngineOptions,
} from "../src/game/engine";
import { evo } from "../src/game/evolutions";
import { createKingDefense } from "../src/game/king-defense";
import { BEAM_RULES, WIND_RULES } from "../src/game/match-pacing";
import { copiedAmount, mirrorAmount } from "../src/game/mirror";
import { perspective, snapshot } from "../src/network/perspective";
import { collectionStats, upgradeStats } from "../src/ui/upgrade-stats";
import { cardDetails } from "../src/ui/card-details";
import { archivedBattle } from "./helpers/archived-battle";
import { stageCard } from "./fixtures/hand";

const dragon = "inferno-dragon";
const tower = "inferno-tower";
const deck = [
  dragon,
  tower,
  "knight",
  "mirror",
  "clone",
  "giant",
  "zap",
  "archers",
] as const;
function setup(
  level = 11,
  evolved = true,
  legacy = false,
  card: typeof dragon | typeof tower = dragon,
) {
  const options: EngineOptions = {
    deck: [...deck],
    seed: 47,
    ai: false,
    trackMastery: true,
    levels: Object.fromEntries(deck.map((id) => [id, level])),
    evolution: evolved ? dragon : undefined,
  };
  const b = legacy ? archivedBattle(WIND_RULES, options) : new Battle(options);
  for (const e of b.entities) e.active = false;
  b.players.blue.elixir = 10;
  if (evolved) b.players.blue.evolutionCharge = evo.cycles[dragon];
  expect(b.play("blue", stageCard(b, "blue", card), 4, 22).ok).toBe(true);
  const actor = b.entities.at(-1)!;
  actor.deploy = 0;
  return { b, actor };
}
function victim(b: Battle) {
  const giant = b["spawn"]("giant", "red", 4, 19, false, 0);
  giant.active = false;
  giant.hp = giant.maxHp = 100000;
  return giant;
}
function hits(b: Battle, target: Entity, ticks: number) {
  const results = [];
  for (let step = 1; step <= ticks; step++) {
    const before = target.hp;
    b.step();
    if (before > target.hp) results.push([step, before - target.hp]);
  }
  return results;
}

it.each([9, 11, 12, 16])(
  "shows all four actual level %i tiers and only credits the strongest pulse",
  (level) => {
    const { b, actor } = setup(level);
    const target = victim(b);
    const stats = Object.fromEntries(collectionStats(dragon, level, "evo"));
    const pulses = hits(b, target, 49 * 12);
    expect(pulses).toHaveLength(49);
    expect(pulses.map(([, d]) => d)).toEqual([
      ...Array(4).fill(stats["Stage 1 damage"]),
      ...Array(5).fill(stats["Stage 2 damage"]),
      ...Array(40).fill(stats["Stage 3 damage"]),
    ]);
    const task = dragon + "/HitUnitsWithMaxStrength";
    expect(b.mastery!.counts.has(task)).toBe(false);
    expect(hits(b, target, 12)).toEqual([[12, stats["Stage 4 damage"]]]);
    expect(actor.inferno?.tankStage).toBe(3);
    expect(b.mastery!.counts.get(task)).toBe(1);
    const other = perspective(snapshot(b), "red");
    expect(
      other.entities!.find((e) => e.id === actor.id)?.inferno?.tankStage,
    ).toBe(3);
  },
);

it("keeps the hit count across targets and a shield break, then expires at seven seconds", () => {
  const { b, actor } = setup();
  const first = victim(b);
  first.hp = 4 * 35;
  expect(hits(b, first, 48)).toHaveLength(4);
  const second = victim(b);
  second.shield = 1;
  b.step();
  expect(actor.inferno).toMatchObject({
    target: second.id,
    stage: 0,
    tankStage: 1,
  });
  hits(b, second, 11);
  expect(second.shield).toBe(0);
  expect(hits(b, second, 12)).toEqual([[12, 120]]);
  const expires = actor.tankUntil!;
  actor.stun = 3;
  b.step();
  expect(actor.inferno).toBeUndefined();
  actor.stun = 0;
  b.tick = Math.round(expires / STEP) - 12;
  expect(hits(b, second, 12)).toEqual([[12, 35]]);
  expect(actor.beamHits).toBe(1);
});

it.each([dragon, tower] as const)(
  "uses the current %s level for each hit and preserves previous recordings",
  (card) => {
    for (const legacy of [false, true]) {
      const { b, actor } = setup(11, false, legacy, card);
      const target = victim(b);
      const amount = (level: number) =>
        Object.fromEntries(collectionStats(card, level))["Stage 1 damage"];
      expect(hits(b, target, 12)).toEqual([[12, amount(11)]]);
      actor.battleLevel = 12;
      expect(hits(b, target, 12)).toEqual([[12, amount(legacy ? 11 : 12)]]);
      actor.battleLevel = 10;
      expect(hits(b, target, 12)).toEqual([[12, amount(legacy ? 11 : 10)]]);
    }
  },
);

it.each([false, true])(
  "forecasts level and tank progression across a King lock, mirrored %s",
  (mirrored) => {
    for (const previous of [3, 8, 48])
      for (const left of [11, 12, 13]) {
        const { b, actor } = setup(16);
        b.tick = 600;
        const king = b.entities.find((e) => e.king && e.team === "red")!;
        Object.assign(king, { x: 4, y: 19, hp: 50000, maxHp: 50000 });
        Object.assign(actor, {
          target: king.id,
          beamHits: previous,
          tankUntil: (b.tick + left) * STEP,
          mirrorBoost: mirrored,
          inferno: { stage: 0, elapsed: 0, hitTimer: 0.4, target: king.id },
        });
        const before = structuredClone(actor);
        const plan = createKingDefense(
          "red",
          b.entities,
          [],
          [],
          Infinity,
          BEAM_RULES,
          b.tick,
        );
        const packets = plan.attempts[0].packets.map((p) => [p.step, p.damage]);
        plan.evaluate("freeze", actor);
        expect(actor).toEqual(before);
        expect(packets).toHaveLength(5);
        expect(packets).toEqual(hits(b, king, 60));
        if (mirrored && previous === 48 && left === 13)
          expect(packets[1][1]).toBe(copiedAmount(mirrorAmount(844, true), 17));
      }
  },
);

it("uses hit thresholds only on recordings that implemented the tank", () => {
  const details = (version: number) =>
    Object.fromEntries(
      cardDetails(dragon, version, true).stats.map((s) => [s.label, s.value]),
    );
  expect(details(127)["Stage 2 after"]).toBe("2 s");
  expect(details(128)).toMatchObject({
    "Stage 2 after": "4 hits",
    "Stage 3 after": "9 hits",
    "Stage 4 after": "49 hits",
    "Stage 4 damage": "844",
    "Charge retained": "7 s",
  });
  expect(collectionStats(dragon, 11).length).toBe(4);
  expect(upgradeStats(dragon, 11, "evo")).toContainEqual({
    label: "Stage 4 damage",
    before: 844,
    after: 928,
  });
});

it("expires on the exact tick even when adding seven seconds rounds up", () => {
  for (const legacy of [false, true]) {
    const { b, actor } = setup(11, true, legacy);
    const target = victim(b);
    actor.beamHits = 3;
    actor.tankUntil = 1;
    expect(hits(b, target, 12)).toEqual([[12, 35]]);
    expect(actor.beamHits).toBe(4);
    b.tick += 198;
    expect(hits(b, target, 12)).toEqual([[12, legacy ? 120 : 35]]);
  }
});

it("predicts the lethal hit from a retained lock without a four-second ramp", () => {
  const { b, actor } = setup(11);
  const king = b.entities.find((e) => e.king && e.team === "red")!;
  Object.assign(king, { x: 4, y: 19, hp: 800 });
  Object.assign(actor, {
    target: king.id,
    beamHits: 49,
    tankUntil: 7,
    inferno: {
      stage: 0,
      elapsed: 0,
      hitTimer: actor.interval,
      target: king.id,
    },
  });
  const defense = createKingDefense("red", b.entities);
  expect(defense.baseline).toBe(12);
  expect(defense.evaluate("freeze", actor).improves).toBe(true);
  hits(b, king, 11);
  expect(b.winner).toBeNull();
  b.step();
  expect(b.winner).toBe("blue");
});

it("restores the retained hit count and visual tier after replay seeks", () => {
  const b = new Battle({
    replay: { ...fixture.match.replay, version: BEAM_RULES } as Replay,
  });
  while (
    !b.winner &&
    b.tick < 1000 &&
    !b.entities.some((e) => e.inferno?.tankStage === 1)
  )
    b.step();
  const actor = b.entities.find((e) => e.inferno?.tankStage === 1)!;
  expect(actor.beamHits).toBe(4);
  const restore = b.captureReplayCheckpoint();
  const deadline = actor.tankUntil;
  const until = b.tick + 90;
  while (!b.winner && b.tick < until) b.step();
  const expected = structuredClone(b.entities);
  for (let i = 0; i < 2; i++) {
    restore();
    const current = b.entities.find((e) => e.id === actor.id)!;
    expect(current.beamHits).toBe(4);
    expect(current.tankUntil).toBe(deadline);
    expect(current.inferno?.tankStage).toBe(1);
    while (!b.winner && b.tick < until) b.step();
    expect(b.entities).toEqual(expected);
  }
});
