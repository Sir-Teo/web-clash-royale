import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "../reference/client/apk-rage-manifest.json";
import apk from "../src/game/apk-rage-settings.json";
import { Battle, STEP, type Entity } from "../src/game/engine";
import { cardsForRules } from "../src/game/cards";
import { nativeAttackRate } from "../src/game/attack-clock";
import { combatTraits, leveledAreaDuration } from "../src/game/combat";
import { areaSpellTarget } from "../src/game/area-spell-targeting";
import { createKingDefense } from "../src/game/king-defense";
import { projectileDamagePackets } from "../src/game/projectile-impacts";
import { pendingSpellDamage } from "../src/game/spell-reservations";
import { projectAreaFrames } from "../src/game/tornado-pull";
import { withPendingRage } from "../src/game/rage";
import { cardDetails } from "../src/ui/card-details";
import { perspective, snapshot } from "../src/network/perspective";
import { stageCard } from "./fixtures/hand";

function scene() {
  const battle = new Battle({ seed: 78, ai: false });
  for (const tower of battle.entities) tower.active = false;
  const king = battle.entities.find((e) => e.king && e.team === "red")!;
  function ticks(n: number) {
    for (let i = 0; i < n; i++) battle.step();
  }
  function cast(x: number, y: number) {
    battle.players.blue.elixir = 10;
    expect(
      battle.play("blue", stageCard(battle, "blue", "rage"), x, y).ok,
    ).toBe(true);
    return battle.projectiles.at(-1)!;
  }
  function spawn(card: Entity["card"], team: Entity["team"], x = 9, y = 20) {
    (battle as any).spawn(card, team, x, y);
    const e = battle.entities.at(-1)!;
    Object.assign(e, {
      x,
      y,
      deploy: 0,
      speed: 0,
      active: false,
      lifetime: undefined,
    });
    return e;
  }
  return { battle, king, ticks, cast, spawn };
}

describe("rules 78 Rage bottles", () => {
  it("pins the shared fields and keeps the previous card and clock rules", () => {
    expect(
      createHash("sha256")
        .update(readFileSync("src/game/apk-rage-settings.json"))
        .digest("hex"),
    ).toBe(manifest.settingsSha256);
    expect(Object.keys(manifest.tables)).toContain(
      "csv_logic/game_object_filters.toml",
    );
    expect(cardsForRules(78).lumberjack).toMatchObject({
      hp: 1282,
      damage: 256,
      interval: 0.8,
      range: 0.7,
    });
    expect(combatTraits({ card: "lumberjack" }, 78).windup).toBe(0.4);
    expect(cardsForRules(77).lumberjack).toMatchObject({
      hp: 1150,
      damage: 242,
      interval: 0.7,
    });
    expect(cardsForRules(77).rage).toMatchObject({ damage: 0, radius: 5 });
    expect(cardsForRules(78).rage).toMatchObject({ damage: 179, radius: 3 });
    for (const id of ["lumberjack", "rage"] as const) {
      expect(leveledAreaDuration(id, 77)).toBe(8.5);
      expect(leveledAreaDuration(id, 78)).toBe(id === "rage" ? 4.5 : 5.5);
    }
    expect(cardDetails("lumberjack").stats).toContainEqual(
      expect.objectContaining({ label: "Bottle damage", value: "179" }),
    );
    expect(
      cardDetails("lumberjack", 77).stats.some(
        (s) => s.label === "Bottle damage",
      ),
    ).toBe(false);
    expect(
      [77, 78].map((v) => [
        nativeAttackRate(true, false, v),
        nativeAttackRate(true, true, v),
      ]),
    ).toEqual([
      [1.34, 0.86],
      [1.3, 0.84],
    ]);
  });

  it("lands once after 15 ticks and samples each team's actual position at impact", () => {
    const { battle, spawn, cast, ticks } = scene();
    const friend = spawn("knight", "blue", 7),
      ground = spawn("knight", "red", 9);
    const flying = spawn("baby-dragon", "red", 11),
      outside = spawn("giant", "red", 14);
    const p = cast(9, 20);
    expect(p).toMatchObject({
      source: 0,
      style: "rage-bottle",
      remaining: 0.5,
      splash: 3,
      air: true,
      damage: 179,
    });
    const hp = [friend, ground, flying, outside].map((e) => e.hp);
    ticks(14);
    expect([friend, ground, flying, outside].map((e) => e.hp)).toEqual(hp);
    expect(battle.areas).toHaveLength(0);
    outside.x = 12 + outside.radius;
    ticks(1);
    expect([friend, ground, flying, outside].map((e) => e.hp)).toEqual([
      hp[0],
      hp[1] - 179,
      hp[2] - 179,
      hp[3],
    ]);
    expect(battle.areas[0]).toMatchObject({
      duration: 4.5,
      remaining: 4.5,
      radius: 3,
    });
    expect(friend.rage).toBeUndefined();
    ticks(1);
    expect(friend.rage?.remaining).toBeCloseTo(1 - STEP);
    expect(ground.rage).toBeUndefined();
    friend.x = 3;
    ticks(29);
    expect(friend.rage).toBeUndefined();
    ticks(105);
    expect(battle.areas).toHaveLength(0);
    expect(ground.hp).toBe(hp[1] - 179);
    expect(
      battle.audioEvents
        .filter((e) => e.profile === "rage")
        .map((e) => e.phase),
    ).toEqual(["cast", "impact"]);
  });

  it("forecasts the first and final friendly pulses, including Crown Towers", () => {
    const { battle, cast, ticks } = scene();
    const tower = battle.entities.find((e) => e.team === "blue" && !e.king)!;
    cast(tower.x, tower.y);
    const clouds = withPendingRage(battle.areas, battle.projectiles);
    expect(battle.areas).toHaveLength(0);
    const frames = projectAreaFrames(tower, clouds, 151);
    for (const frame of frames) {
      ticks(1);
      expect(tower.rage?.remaining ?? 0).toBeCloseTo(frame.boost, 8);
    }
    expect(tower.rage).toBeUndefined();
    expect(frames[15].boost).toBeCloseTo(1 - STEP);
  });

  it("reserves a lethal Crown hit, mirrors it, and declines redundant casts", () => {
    const { battle, king, cast, ticks } = scene();
    king.hp = 46;
    const choose = () =>
      areaSpellTarget(
        "rage",
        "blue",
        battle.entities,
        battle.areas,
        battle.projectiles,
      );
    expect(choose()?.lethalTower).toBe(king.id);
    cast(king.x, king.y);
    expect(choose()).toBeUndefined();
    expect(projectileDamagePackets(king, battle.projectiles)).toMatchObject([
      { step: 15, damage: 46 },
    ]);
    expect(
      createKingDefense("red", battle.entities, battle.projectiles).baseline,
    ).toBe(15);
    const guest = perspective(snapshot(battle), "red");
    expect(guest.projectiles[0]).toMatchObject({
      team: "red",
      style: "rage-bottle",
      ty: 32 - king.y,
    });
    ticks(14);
    expect(king.hp).toBe(46);
    ticks(1);
    expect(battle.winner).toBe("blue");
  });

  it("hits hidden Tesla and respects shield absorption", () => {
    const { battle, spawn, cast, ticks } = scene();
    const buried = spawn("tesla", "red", 8);
    const shield = spawn("dark-prince", "red", 11);
    const hp = buried.hp,
      base = shield.hp;
    shield.shield = 10;
    expect(buried.burrow?.phase).toBe("hidden");
    cast(9, 20);
    expect(pendingSpellDamage(buried, "blue", battle.projectiles)).toBe(179);
    ticks(15);
    expect(buried.hp).toBe(hp - 179);
    expect(shield.shield).toBe(0);
    expect(shield.hp).toBe(base);
  });

  it("resolves one independent death bottle and never damages its own team", () => {
    const { battle, spawn, king, ticks } = scene();
    const jack = spawn("lumberjack", "blue", king.x, king.y + 2);
    const friend = spawn("knight", "blue", king.x + 1, king.y + 2);
    const hp = king.hp;
    (battle as any).hurt(jack, jack.hp);
    expect(battle.projectiles).toMatchObject([
      { source: jack.id, damage: 179, remaining: 0.5 },
    ]);
    expect(pendingSpellDamage(king, "blue", battle.projectiles)).toBe(46);
    expect(projectileDamagePackets(king, battle.projectiles)[0].damage).toBe(
      apk.towerDamage,
    );
    ticks(15);
    expect(king.hp).toBe(hp - 46);
    expect(battle.areas).toMatchObject([{ duration: 5.5, remaining: 5.5 }]);
    ticks(1);
    expect(friend.hp).toBe(friend.maxHp);
    expect(friend.rage).toBeDefined();
    expect(king.rage).toBeUndefined();
  });
});
