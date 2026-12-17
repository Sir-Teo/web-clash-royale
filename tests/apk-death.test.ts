import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "../reference/client/apk-death-manifest.json";
import { cardsForRules, type CardId } from "../src/game/cards";
import { deathEffects } from "../src/game/death-effects";
import { deploymentRadius } from "../src/game/deployment";
import { STEP, type Entity } from "../src/game/engine";
import { primaryViewerProfile } from "../src/game/primary-geometry";
import { projectAreaFrames } from "../src/game/tornado-pull";
import { perspective, snapshot } from "../src/network/perspective";
import { cardDetails } from "../src/ui/card-details";
import { archivedBattle } from "./helpers/archived-battle";
import { stageCard } from "./fixtures/hand";

function setup(id: CardId, version: 75 | 76) {
  const battle = archivedBattle(version, { ai: false, seed: 52 });
  for (const tower of battle.entities) tower.active = false;
  battle.players.blue.elixir = 10;
  expect(battle.play("blue", stageCard(battle, "blue", id), 4, 22).ok).toBe(true);
  const unit = battle.entities.find(e => e.card === id)!;
  const kill = () => (battle as unknown as { hurt(e: Entity, damage: number): void }).hurt(unit, unit.hp);
  return { battle, unit, kill };
}

describe("rules 76 death effects", () => {
  it("pins the package and shares unchanged bodies", () => {
    expect(createHash("sha256").update(readFileSync("src/game/apk-death-settings.json")).digest("hex"))
      .toBe(manifest.settingsSha256);
    expect(cardsForRules(76).knight).toBe(cardsForRules(75).knight);
    expect(primaryViewerProfile({ card: "golem" }, 75).side).toBe(2);
    expect(primaryViewerProfile({ card: "golem" }, 76).side).toBe(1.9);
  });

  it.each([75, 76] as const)("matches the Balloon fuse, damage, inspector and actual tower hit in rules %i", version => {
    const { battle, unit, kill } = setup("balloon", version);
    const damage = version === 75 ? 330 : 240;
    const seconds = version === 75 ? 1 : 3;
    const tower = battle.entities.find(e => e.team === "red" && !e.king)!;
    Object.assign(unit, { x: tower.x, y: tower.y });
    expect(unit.damage).toBe(version === 75 ? 966 : 640);
    expect(unit.interval).toBe(version === 75 ? 3 : 2);
    const hp = tower.hp;
    kill();
    expect(Object.fromEntries(cardDetails("balloon", version).stats.map(s => [s.label, s.value])))
      .toMatchObject({ "Bomb delay": seconds + " s", "Death bomb damage": String(damage) });
    for (let i = 1; i < seconds * 30; i++) battle.step();
    expect(tower.hp).toBe(hp);
    battle.step();
    expect(tower.hp).toBe(hp - damage);
  });

  it.each([75, 76] as const)("preserves split order, spacing and Golemite bodies in rules %i", version => {
    const { battle, unit, kill } = setup("golem", version);
    kill();
    const radius = version === 75 ? 0.75 : 1.5;
    const children = battle.entities.filter(e => e.card === "golemite");
    expect(children.map(e => e.x)).toEqual([unit.x - radius, unit.x + radius]);
    for (const child of children) {
      expect(child.hp).toBe(version === 75 ? 1047 : 1039);
      expect(child.radius).toBe(deploymentRadius("golemite", version));
    }
    expect(deathEffects(version).blasts.golemite.knockback).toBe(version === 75 ? 1.8 : 0.9);
  });

  it.each([75, 76] as const)("forecasts field refreshes and expiry without mutating the match in rules %i", version => {
    const { battle, unit, kill } = setup("ice-golem", version);
    const enemy = battle.entities.find(e => e.team === "red" && !e.king)!;
    Object.assign(unit, { x: enemy.x, y: enemy.y });
    kill();
    const area = battle.areas[0];
    const frames = projectAreaFrames(enemy, battle.areas, 65);
    expect(area.remaining).toBe(version === 75 ? 2 : 1);
    expect(perspective(snapshot(battle), "red").areas[0].slowDuration)
      .toBe(version === 75 ? undefined : 2.5);
    expect(frames[0].slow).toBeCloseTo((version === 75 ? 2 : 2.5) - STEP);
    for (const frame of frames) {
      battle.step();
      expect(enemy.slow?.remaining).toBeCloseTo(frame.slow, 10);
    }
    expect(battle.areas).toHaveLength(0);
  });

  it("reuses stationary area positions and preserves slots for health effects", () => {
    const { battle, unit, kill } = setup("ice-golem", 76);
    const enemy = battle.entities.find(e => e.team === "red" && !e.king)!;
    Object.assign(unit, { x: enemy.x, y: enemy.y });
    kill();
    const area = battle.areas[0];
    const frames = projectAreaFrames(enemy, [
      { ...area, card: "poison" },
      { ...area, card: "freeze", x: 0, freezeOnCast: true, struck: [enemy.id] },
      area,
    ], 2);
    expect(frames[0].areaPositions).toHaveLength(3);
    expect(frames[0].areaPositions).toBe(frames[1].areaPositions);
    expect(frames[1].stun).toBeCloseTo(STEP);
    expect(frames[1].slow).toBeCloseTo(2.5 - STEP);
  });

  it("rechecks moving targets for slow while preserving Freeze's original victims", () => {
    const { battle, kill } = setup("ice-golem", 76);
    const enemy = battle.entities.find(e => e.team === "red" && !e.king)!;
    kill();
    const area = battle.areas[0];
    const frames = projectAreaFrames(enemy, [
      area, { ...area, card: "freeze", freezeOnCast: true },
    ], 2, () => ({ x: area.x, y: area.y }));
    expect(frames[0].slow).toBe(0);
    expect(frames[1].slow).toBeCloseTo(2.5 - STEP);
    expect(frames[1].stun).toBe(0);
    expect(frames[0].areaPositions[0].y).toBe(enemy.y);
    expect(frames[1].areaPositions[0].y).toBe(area.y);
  });
});
