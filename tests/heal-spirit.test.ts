import { destructionPlan } from "../src/render/destruction";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import manifest from "../reference/client/apk-spirit-manifest.json";
import { Battle, type Team } from "../src/game/engine";
import { CARD_MAP, cardsForRules, type CardId } from "../src/game/cards";
import { combatTraits } from "../src/game/combat";
import { healthPackets } from "../src/game/status-health";
import { snapshot, perspective } from "../src/network/perspective";
import { archivedBattle } from "./helpers/archived-battle";
import { stageCard } from "./fixtures/hand";

it("extends Heal Spirit projectile reach from rules 72 onward", () => {
  for (const version of [72, 71, 73] as const) {
    const battle = archivedBattle(version, { seed: 22, ai: false });
    expect(battle.play("blue", stageCard(battle, "blue", "heal"), 5, 22).ok).toBe(true);
    const spirit = battle.entities.find(e => e.card === "heal")!;
    expect(spirit.nativePendingRange).toBe(version === 71 ? undefined : true);
  }
});

function setup() {
  const battle = new Battle({ seed: 22, ai: false });
  for (const tower of battle.entities) tower.active = false;
  function place(card: CardId, team: Team, x: number, y: number) {
    const slot = stageCard(battle, team, card);
    battle.players[team].elixir = 10;
    expect(battle.play(team, slot, x, team === "blue" ? 22 : 10).ok).toBe(true);
    const body = battle.entities.at(-1)!;
    body.deploy = 0;
    body.active = card === "heal";
    body.x = x;
    body.y = y;
    return body;
  }
  const ground = place("knight", "blue", 6, 18);
  const air = place("baby-dragon", "blue", 5, 18);
  const building = place("cannon", "blue", 3, 18);
  const target = place("knight", "red", 5, 17);
  const enemyAir = place("baby-dragon", "red", 6, 17);
  for (const e of [ground, air, building]) e.hp -= 500;
  const spirit = place("heal", "blue", 5, 19.5);
  return { battle, ground, air, building, target, enemyAir, spirit };
}

it("keeps the saved ID, imports the troop profile and gates placement by replay version", () => {
  expect(createHash("sha256").update(readFileSync("src/game/apk-spirit-settings.json")).digest("hex"))
    .toBe(manifest.settingsSha256);
  expect(cardsForRules(70).heal).toMatchObject({ kind: "spell", cost: 3, radius: 3 });
  expect(CARD_MAP.heal).toMatchObject({ name: "Heal Spirit", cost: 1, kind: "troop",
    damage: 110, hp: 215, speed: 2, range: 2.5, hitsAir: true, splash: 1.5 });
  expect(CARD_MAP.heal.radius).toBeUndefined();
  expect(combatTraits({ card: "heal" })).toMatchObject({ windup: 0.2, sight: 5.5,
    projectile: { speed: 400 / 60, gravity: 400, homing: true } });
  const live = new Battle({ ai: false });
  const replay = new Battle({ replay: { ...live.exportReplay(), version: 70 } });
  expect(live.canPlace("blue", "heal", 4, 8).ok).toBe(false);
  expect(replay.canPlace("blue", "heal", 4, 8).ok).toBe(true);
  live.players.blue.lastPlayed = "heal";
  expect(live.cardCost("blue", "mirror")).toBe(2);
  expect(live.play("blue", stageCard(live, "blue", "mirror"), 4, 22).ok).toBe(true);
  expect(live.entities.at(-1)).toMatchObject({ card: "heal", deploy: 1, radius: 0.4 });
});

it("leaps once, damages both enemy layers on impact and carries four timed heals with the recipients", () => {
  const { battle, ground, air, building, target, enemyAir, spirit } = setup();
  for (let tick = 0; tick < 20 && !battle.projectiles.length; tick++) battle.step();
  expect(battle.projectiles).toHaveLength(1);
  expect(battle.projectiles[0]).toMatchObject({ style: "heal", homing: true, damage: 110 });
  expect(spirit.hp).toBe(0);
  expect(battle.areas).toHaveLength(0);
  expect(target.hp).toBe(target.maxHp);
  for (let tick = 0; tick < 30 && battle.projectiles.length; tick++) battle.step();
  expect(target.hp).toBe(target.maxHp - 110);
  expect(enemyAir.hp).toBe(enemyAir.maxHp - 110);
  expect(battle.events.filter(e => e.card === "heal" && e.type === "hit")).toHaveLength(1);
  expect(battle.events.some(e => e.card === "heal" && e.type === "spell")).toBe(false);
  expect(battle.audioEvents.filter(e => e.profile === "heal" && e.phase === "cast"))
    .toMatchObject([{ time: battle.time }]);
  const area = battle.areas[0];
  expect(area).toMatchObject({ card: "heal", radius: 2.5, duration: 1, struck: [ground.id, air.id] });
  expect(perspective(snapshot(battle), "red").areas?.[0])
    .toMatchObject({ team: "red", struck: [ground.id, air.id] });
  ground.x = 15;
  air.hp = air.maxHp - 10;
  const initial = ground.hp;
  const packets = healthPackets(ground, [], battle.areas, battle.entities, 1);
  expect(packets.map(p => [p.step, p.damage, p.healing])).toEqual(
    [8, 15, 23, 30].map(step => [step, 99, true]));
  expect(area.hitAt).toBeUndefined();
  for (let i = 1; i <= 30; i++) {
    battle.step();
    expect(ground.hp).toBe(initial + 99 * Math.floor(i * 4 / 30));
  }
  expect(air.hp).toBe(air.maxHp);
  expect(building.hp).toBeLessThanOrEqual(building.maxHp - 500);
  expect(battle.areas).toHaveLength(0);
});

it("allows overlapping buffs without healing late arrivals or reviving dead troops", () => {
  const { battle, ground, air } = setup();
  for (let i = 0; i < 50 && !battle.areas.length; i++) battle.step();
  const area = battle.areas[0];
  battle.areas.push({ ...area, id: area.id + 1 });
  const late = { ...ground, id: area.id + 2 };
  battle.entities.push(late);
  air.hp = 0;
  const initial = ground.hp;
  for (let i = 0; i < 8; i++) battle.step();
  expect(ground.hp).toBe(initial + 198);
  expect(late.hp).toBe(initial);
  expect(air.hp).toBe(0);
});

it("escorts a wounded push in its lane even below the ordinary six-elixir threshold", () => {
  const battle = new Battle({ seed: 101, ai: false });
  const red = battle.players.red;
  expect(battle.play("red", stageCard(battle, "red", "knight"), 14, 12).ok).toBe(true);
  battle.entities.at(-1)!.hp -= 450;
  red.hand = ["pekka", "heal", "giant", "fireball"];
  red.elixir = 1;
  (battle as unknown as { think(): void }).think();
  expect(battle.actions.at(-1)).toMatchObject({ card: "heal", team: "red", x: 14, y: 10.5 });
  expect(red.elixir).toBe(0);
  expect(battle.areas).toHaveLength(0);
});

it.each(["blue", "red"] as const)("limits the %s burst to the troop's radius and duration", team => {
  const burst = destructionPlan("heal-spirit", 12, team);
  const ring = burst.find(p => p.clip.startsWith("spell_heal_radius"))!;
  expect(ring.scale).toBeCloseTo(2.5 / 3);
  expect(ring.life).toBe(1);
  expect(burst.every(p => p.life > 0 && p.delay + p.life <= 1)).toBe(true);
});
