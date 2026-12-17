import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "../reference/client/apk-cloud-manifest.json";
import { STARTER_DECK, cardsForRules } from "../src/game/cards";
import { Battle, type Team } from "../src/game/engine";
import { towerDamageForecast } from "../src/game/king-damage";
import { advanceMovement } from "../src/game/movement";
import { areaDamagePackets } from "../src/game/status-health";
import { perspective, snapshot } from "../src/network/perspective";
import { archivedBattle } from "./helpers/archived-battle";
import { stageCard } from "./fixtures/hand";

function setup(team: Team, version: 82 | 83 = 83) {
  const b = archivedBattle(version, { seed: 6, ai: false });
  for (const e of b.entities) e.active = false;
  const king = b.entities.find((e) => e.team !== team && e.king)!;
  function cast() {
    b.players[team].elixir = 10;
    expect(b.play(team, stageCard(b, team, "poison"), king.x, king.y).ok).toBe(true);
  }
  return { b, king, cast };
}

it("pins the cloud settings and keeps earlier Poison cards intact", () => {
  expect(createHash("sha256").update(readFileSync("src/game/apk-cloud-settings.json")).digest("hex"))
    .toBe(manifest.settingsSha256);
  expect(cardsForRules(82).poison.damage).toBe(121);
  expect(cardsForRules(83).poison.damage).toBe(92);
});

describe.each(["red", "blue"] as const)("Poison from %s", (team) => {
  it.each([82, 83] as const)("predicts overlapping casts on every step in rules %i", (version) => {
    const { b, king, cast } = setup(team, version);
    const forecast = towerDamageForecast(king, [], [], b.entities, undefined, version);
    const deadlines = Array.from({ length: 8 }, (_, i) => (version === 83 ? 37 : 30) + 30 * i);
    expect(forecast.withSpell("poison", team, king).map((p) => p.step)).toEqual(deadlines);
    cast();
    while (b.tick < 12) b.step();
    cast();
    const hits = [];
    const predictions = [];
    while (b.tick < 285) {
      const now = b.tick;
      predictions.push(areaDamagePackets(king, b.areas).map(p => [p.step + now, p.damage]));
      const hp = king.hp;
      b.step();
      if (hp !== king.hp) hits.push([b.tick, hp - king.hp]);
    }
    expect(hits).toEqual(version === 83
      ? deadlines.flatMap(t => [[t, 20], [t + 12, 20]])
      : [...deadlines, 270].map(t => [t, 49]));
    predictions.forEach((packets, i) =>
      expect(packets, "tick " + (12 + i)).toEqual(hits.filter(([t]) => t > 12 + i)));
    expect(king.poison).toBeUndefined();
  });

  it("keeps separate shield hits but applies only one movement penalty until expiry", () => {
    const { b, king, cast } = setup(team);
    (b as unknown as { spawn(card: string, team: Team, x: number, y: number): void })
      .spawn("knight", king.team, king.x, king.y);
    const unit = b.entities.at(-1)!;
    Object.assign(unit, { deploy: 0, speed: 0, shield: 10 });
    cast();
    cast();
    while (b.tick < 7) b.step();
    expect(unit.poison).toBeUndefined();
    b.step();
    expect(unit.poison?.next?.source).toBe(b.areas[1].id);
    const distance = () => {
      const body = { ...unit, speed: 1 };
      advanceMovement(body, { x: body.x + 2, y: body.y }, 83);
      return body.x - unit.x;
    };
    expect(distance()).toBeCloseTo(0.85 / 30);
    unit.x = 1;
    const hp = unit.hp;
    expect(areaDamagePackets(unit, b.areas).map(p => p.step)).toEqual([29, 29]);
    while (b.tick < 37) b.step();
    expect(unit.shield).toBe(0);
    expect(unit.hp).toBe(hp - 92);
    expect(unit.poison).toBeUndefined();
    expect(distance()).toBeCloseTo(1 / 30);
  });
});

it("restores both independent timers after seeking across a real Mirror cast", () => {
  const deck = ["mirror", "poison", ...STARTER_DECK.slice(0, 6)];
  const seed = Array.from({ length: 300 }, (_, i) => i + 1).find(seed => {
    const { hand, queue } = new Battle({ seed, ai: false, deck }).players.blue;
    return queue[0] === "mirror" && hand.includes("poison");
  })!;
  const b = new Battle({ seed, ai: false, deck });
  const player = b.players.blue;
  while (player.elixir < 10) b.step();
  const king = b.entities.find(e => e.team === "red" && e.king)!;
  const hp = king.hp;
  for (const card of ["poison", "mirror"] as const) {
    const slot = player.hand.indexOf(card);
    while (b.drawTicksLeft("blue", slot)) b.step();
    expect(b.play("blue", slot, king.x, king.y).ok).toBe(true);
  }
  const at = b.tick + 21;
  while (b.tick < at + 270) b.step();
  expect(king.hp).toBe(hp - 8 * (20 + 22));
  const old = new Battle({ replay: { ...b.exportReplay(), version: 87 } });
  while (old.tick < b.tick) old.step();
  const oldKing = old.entities.find(e => e.id === king.id)!;
  expect(oldKing.maxHp - oldKing.hp).toBe(16 * 20);
  const replay = new Battle({ replay: b.exportReplay() });
  while (replay.tick < at) replay.step();
  const restore = replay.captureReplayCheckpoint();
  const victim = () => replay.entities.find(e => e.id === king.id)!;
  const clocks = structuredClone(victim().poison);
  expect(clocks?.mirrorBoost).toBeUndefined();
  expect(clocks?.next?.mirrorBoost).toBe(true);
  expect(perspective(snapshot(replay), "red").entities.find(e => e.id === king.id)?.poison).toEqual(clocks);
  for (let i = 0; i < 2; i++) {
    while (replay.tick < b.tick) replay.step();
    expect(victim().hp).toBe(king.hp);
    restore();
    expect(victim().poison).toEqual(clocks);
  }
});
