import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Battle, type Mode } from "../src/game/engine";
import type { CardId } from "../src/game/cards";
import { matchTimeline } from "../src/game/match-pacing";
import { ReplayTimeline } from "../src/replay-playback-core";
import { snapshot } from "../src/network/perspective";

const deck: CardId[] = [
  "skeletons",
  "ice-spirit",
  "goblins",
  "spear-goblins",
  "zap",
  "ice-golem",
  "bats",
  "fire-spirits",
];
function match(mode: Mode = "classic") {
  const initial = new Battle({ seed: 42, mode, ai: false, deck, enemyDeck: deck });
  return new Battle({ replay: { ...initial.exportReplay(), version: 67 } });
}

it("keeps independent draw scales for identical deadlines across Ramp Up phases", () => {
  const battle = new Battle({ seed: 42, mode: "ramp", ai: false, deck, enemyDeck: deck });
  battle.tick = 1785;
  expect(battle.play("blue", 0, 4, 22).ok).toBe(true);
  while (battle.tick < 1800) battle.step();
  expect(battle.play("blue", 1, 14, 22).ok).toBe(true);
  expect(battle.drawTicksLeft("blue", 0)).toBe(15);
  expect(battle.drawTicksLeft("blue", 1)).toBe(15);
  expect(battle.drawDurationTicks("blue", 0)).toBe(30);
  expect(battle.drawDurationTicks("blue", 1)).toBe(15);
  const wire = JSON.parse(JSON.stringify(snapshot(battle)));
  expect(wire.players.blue.draws[0].durationTicks).toBe(30);
  expect(wire.players.blue.draws[1].durationTicks).toBeUndefined();
});

describe("replacement cards under rules 67", () => {
  it("uses the archived normal, boost and overtime intervals", () => {
    const globals = readFileSync("reference/logic/globals.csv", "utf8");
    for (const [mode, tick, suffix] of [
      ["classic", 0, ""],
      ["training", 0, ""],
      ["double", 0, "_BOOST"],
      ["classic", 3600, "_BOOST"],
      ["classic", 5400, "_OVERTIME"],
      ["classic", 7200, "_OVERTIME"],
    ] as const) {
      const key = '"NEXT_SPELL_COOLDOWN_MILLISECONDS' + suffix + '",';
      const row = globals.split("\n").find((line) => line.startsWith(key))!;
      expect(matchTimeline(mode, undefined, 67).phaseAt(tick).drawTicks).toBe(
        (Number(row.split(",")[1]) * 30) / 1000,
      );
    }
  });

  it.each([
    ["classic", 0, 60],
    ["classic", 3599, 60],
    ["classic", 3600, 30],
    ["classic", 5400, 30],
    ["double", 0, 30],
  ] as const)(
    "admits the next %s card drawn at tick %i after %i ticks",
    (mode, tick, duration) => {
      const battle = match(mode);
      battle.tick = tick;
      const p = battle.players.blue;
      expect(battle.play("blue", 0, -2, 22).ok).toBe(false);
      expect(p.draws).toBeUndefined();
      const next = p.queue[0];
      expect(battle.play("blue", 0, 4, 22).ok).toBe(true);
      expect(p.hand[0]).toBe(next);
      expect(battle.drawTicksLeft("blue", 0)).toBe(duration);
      for (let i = 1; i < duration; i++) battle.step();
      expect(battle.drawDurationTicks("blue", 0)).toBe(duration);
      const before = structuredClone(snapshot(battle));
      expect(battle.play("blue", 0, 4, 22)).toMatchObject({
        ok: false,
        reason: expect.stringContaining("drawn"),
      });
      expect(snapshot(battle)).toEqual(before);
      battle.step();
      expect(battle.play("blue", 0, 4, 22).ok).toBe(true);
    },
  );

  it("keeps overlapping draws independent of each other and the opposing hand", () => {
    const battle = match();
    expect(battle.play("blue", 1, 4, 22).ok).toBe(true);
    expect(battle.play("red", 1, 4, 10).ok).toBe(true);
    for (let i = 0; i < 11; i++) battle.step();
    expect(battle.play("blue", 2, 14, 22).ok).toBe(true);
    expect(battle.drawTicksLeft("blue", 1)).toBe(49);
    expect(battle.drawTicksLeft("blue", 2)).toBe(60);
    expect(battle.drawTicksLeft("red", 2)).toBe(0);
  });

  it("retains immediate same-slot plays when importing rules 66", () => {
    const battle = match();
    const [first, second] = [
      battle.players.blue.hand[0],
      battle.players.blue.queue[0],
    ];
    const replay = {
      ...battle.exportReplay(),
      duration: 1,
      actions: [first, second].map((card) => ({
        team: "blue" as const,
        card,
        tick: 0,
        x: 4,
        y: 22,
      })),
    };
    const old = new Battle({ replay: { ...replay, version: 66 } });
    const current = new Battle({ replay });
    old.step();
    current.step();
    expect(old.actions).toEqual(replay.actions);
    expect(old.players.blue.draws).toBeUndefined();
    expect(current.actions).toEqual(replay.actions.slice(0, 1));
  });

  it("restores a draw across a checkpoint, a second draw and a side switch", () => {
    const battle = match();
    while (battle.tick < 410) {
      if (battle.tick === 290 || battle.tick === 350)
        expect(battle.play("red", 2, 4, 10).ok).toBe(true);
      battle.step();
    }
    const timeline = new ReplayTimeline(
      battle.exportReplay(),
      (opts) => new Battle(opts),
    );
    for (const [target, ticks] of [
      [410, 0],
      [300, 50],
      [351, 59],
      [349, 1],
      [350, 0],
      [300, 50],
    ]) {
      timeline.seek(target);
      expect(timeline.display("red").drawTicksLeft("blue", 2)).toBe(ticks);
      expect(timeline.display("blue").drawTicksLeft("blue", 2)).toBe(0);
    }
  });
});
