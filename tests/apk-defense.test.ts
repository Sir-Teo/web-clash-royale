import { healthPackets } from "../src/game/status-health";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "../reference/client/apk-defense-manifest.json";
import apk from "../src/game/apk-defense-settings.json";
import { attackFlight } from "../src/game/attack-flight";
import { cardsForRules } from "../src/game/cards";
import { combatTraits } from "../src/game/combat";
import { deploymentTime } from "../src/game/deployment";
import { entityVisualHeight, type Entity } from "../src/game/engine";
import { infernoDamage } from "../src/game/inferno";
import { projectileDamagePackets } from "../src/game/projectile-impacts";
import { perspective, snapshot } from "../src/network/perspective";
import { placementRanges } from "../src/render/placement-ranges";
import { cardDetails } from "../src/ui/card-details";
import { stageCard } from "./fixtures/hand";
import { archivedBattle } from "./helpers/archived-battle";

type Defense = keyof typeof apk.cards;
function deploy(id: Defense, version: 78 | 79 = 79) {
  const battle = archivedBattle(version, { ai: false, seed: 673 });
  for (const tower of battle.entities) tower.active = false;
  battle.players.blue.elixir = 10;
  expect(battle.play("blue", stageCard(battle, "blue", id), 4, 22).ok).toBe(true);
  const unit = battle.entities.find(e => e.card === id)!;
  const target = battle.entities.find(e => e.team === "red" && e.lane === "left")!;
  Object.assign(target, { x: unit.x, y: unit.y - 5, hp: 10000, maxHp: 10000 });
  const kill = () => (battle as unknown as { hurt(e: Entity, amount: number): void }).hurt(unit, unit.hp);
  return { battle, unit, target, kill };
}

describe("rules 79 building defenses", () => {
  it("pins all six package rows and shares unchanged cards", () => {
    expect(createHash("sha256").update(readFileSync("src/game/apk-defense-settings.json")).digest("hex"))
      .toBe(manifest.settingsSha256);
    expect(Object.keys(manifest.tables)).toHaveLength(8);
    expect(cardsForRules(79).furnace).toBe(cardsForRules(78).furnace);
  });

  it.each(Object.keys(apk.cards) as Defense[])("deploys %s with the imported timing and health", id => {
    const { unit } = deploy(id);
    const { hp, damage, range, interval, lifetime } = apk.cards[id];
    expect(unit).toMatchObject({ hp, maxHp: hp, damage, range, interval, lifetime, deploy: apk.deploy[id] });
    const traits = combatTraits(unit, 79);
    expect(traits.windup).toBe(apk.combat[id].windup);
    expect(traits.sight).toBe(apk.combat[id].sight);
    expect(unit.sightRange).toBe(apk.combat[id].sight + unit.radius);
    if (id !== "tesla" && id !== "inferno-tower")
      expect(traits.projectile?.speed).toBe(apk.combat[id].projectileSpeed);
  });

  it.each(Object.keys(apk.cards) as Defense[])("expires %s on the exact forecast tick", id => {
    const { unit, target, battle } = deploy(id);
    target.y = 1;
    const setup = apk.deploy[id] * 30;
    const lifetime = apk.cards[id].lifetime * 30;
    const packets = healthPackets(unit, [], [], battle.entities, (setup + lifetime) / 30);
    expect(packets[0].step).toBe(setup + 1);
    expect(packets).toHaveLength(lifetime);
    for (let i = 0; i < setup; i++) battle.step();
    expect(unit.deploy).toBe(0);
    expect(unit.hp).toBe(unit.maxHp);
    for (const packet of packets) {
      const hp = unit.hp;
      expect(hp).toBeGreaterThan(0);
      battle.step();
      expect(unit.hp).toBe(Math.max(0, hp - packet.damage));
    }
    expect(unit.hp).toBe(0);
    if (id === "bomb-tower") expect(battle.projectiles[0].damage).toBe(222);
  });

  it.each(["mortar", "x-bow"] as const)("uses the same %s setup and muzzle for a real shot and forecast", id => {
    const { battle, unit, target } = deploy(id);
    expect(deploymentTime(id, 78)).toBe(4);
    expect(unit.deploy).toBe(3.5);
    const shot = () => battle.projectiles.find(p => p.source === unit.id);
    for (let i = 0; i < 105; i++) battle.step();
    expect(shot()).toBeUndefined();
    const flight = attackFlight(unit, target, 79)!;
    for (let i = 0; i < 75 && !shot(); i++) battle.step();
    expect(shot()).toMatchObject({ ...flight.start, speed: flight.speed, damage: unit.damage });
    expect(shot()!.fromHeight).toBeCloseTo(entityVisualHeight(unit) + (id === "mortar" ? 2.5 : 2.4));
    if (id === "mortar") expect(flight.start.y).toBeCloseTo(unit.y - 0.6);
  });

  it.each([78, 79] as const)("uses the rules %i blind spot for shots, guests and placement", version => {
    const { battle, unit, target } = deploy("mortar", version);
    const inner = version === 79 ? 3.5 : 4.5;
    expect(unit.minimumRange).toBe(inner);
    expect(placementRanges("mortar", version).inner).toBeCloseTo(inner + unit.radius);
    expect(perspective(snapshot(battle), "red").entities.find(e => e.id === unit.id)?.minimumRange).toBe(inner);
    Object.assign(unit, { deploy: 0, cooldown: 0 });
    target.y = unit.y - (4 + unit.radius - target.radius);
    battle.step();
    expect(unit.pendingAttack?.target).toBe(version === 79 ? target.id : undefined);
  });

  it("applies Tesla damage on release and keeps the archived projectile forecast", () => {
    const { battle, unit, target } = deploy("tesla");
    expect(attackFlight(unit, target, 78)).toBeDefined();
    expect(attackFlight(unit, target, 79)).toBeUndefined();
    unit.deploy = 0;
    for (let i = 0; i < 23; i++) battle.step();
    expect(unit.burrow?.phase).toBe("rising");
    battle.step();
    expect(unit.burrow?.phase).toBe("exposed");
    for (let i = 0; i < 30 && target.hp === 10000; i++) battle.step();
    expect(target.hp).toBe(9780);
    expect(battle.events.find(e => e.type === "hit" && e.card === "tesla")?.origin)
      .toMatchObject({ x: unit.x, y: unit.y });
    expect(battle.projectiles).toHaveLength(0);
    target.y = 1;
    for (let i = 0; i < 50; i++) battle.step();
    expect(unit.burrow?.phase).toBe("hidden");
  });

  it("finds a new airborne threat after a stale lock or a mid-step pull", () => {
    const { battle, unit, target } = deploy("tesla");
    target.y = 1;
    const index = battle as unknown as {
      beginStepIndex(): void;
      teslaThreat(body: Entity): boolean;
      stepPositionsDirty: boolean;
    };
    unit.deploy = 0;
    unit.target = target.id;
    index.beginStepIndex();
    expect(index.teslaThreat(unit)).toBe(false);
    Object.assign(target, { y: unit.y - 2, air: true, burrow: { phase: "hidden" } });
    index.stepPositionsDirty = true;
    expect(index.teslaThreat(unit)).toBe(false);
    unit.target = null;
    target.burrow = undefined;
    expect(index.teslaThreat(unit)).toBe(true);
    target.hp = 0;
    expect(index.teslaThreat(unit)).toBe(false);
  });

  it("applies all three Inferno Tower stages to the same lock", () => {
    const { battle, unit, target } = deploy("inferno-tower");
    expect(infernoDamage("inferno-tower", 0, 78)).toBe(51);
    unit.deploy = 0;
    const damage = new Set<number>();
    for (let i = 0; i < 155; i++) {
      const before = target.hp;
      battle.step();
      if (before > target.hp) damage.add(before - target.hp);
    }
    expect([...damage]).toEqual([43, 158, 847]);
  });

  it("drops one stationary bomb with a 90-tick fuse and full Crown Tower damage", () => {
    const { battle, unit, target, kill } = deploy("bomb-tower");
    target.y = unit.y - 2;
    kill();
    kill();
    expect(battle.projectiles).toHaveLength(1);
    expect(battle.projectiles[0]).toMatchObject({
      source: unit.id, air: true, damage: 222, remaining: 3, splash: 3, target: null,
    });
    expect(battle.projectiles[0].knockback).toBeUndefined();
    expect(projectileDamagePackets(target, battle.projectiles, battle.entities))
      .toMatchObject([{ step: 90, damage: 222 }]);
    expect(Object.fromEntries(cardDetails("bomb-tower", 79).stats.map(s => [s.label, s.value])))
      .toMatchObject({ "Bomb delay": "3 s", "Death bomb damage": "222", "Bomb targets": "Air & ground" });
    for (let i = 0; i < 89; i++) battle.step();
    expect(target.hp).toBe(10000);
    battle.step();
    expect(target.hp).toBe(9778);
    expect(battle.projectiles).toHaveLength(0);
  });

  it.each([78, 79] as const)("handles natural Bomb Tower expiry under rules %i", version => {
    const { battle, unit } = deploy("bomb-tower", version);
    Object.assign(unit, { deploy: 0, hp: 0.01 });
    battle.step();
    expect(unit.hp).toBe(0);
    expect(battle.projectiles).toHaveLength(version === 79 ? 1 : 0);
    expect(cardDetails("bomb-tower", version).stats.some(s => s.label === "Bomb delay")).toBe(version === 79);
  });
});
