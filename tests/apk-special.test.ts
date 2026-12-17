import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "../reference/client/apk-special-manifest.json";
import apk from "../src/game/apk-special-settings.json";
import { cardsForRules } from "../src/game/cards";
import { combatTraits } from "../src/game/combat";
import { attackReach } from "../src/game/attack-range";
import { STEP } from "../src/game/engine";
import { attackFlight } from "../src/game/attack-flight";
import { infernoDamage } from "../src/game/inferno";
import { touchesSegment } from "../src/game/projectile-contact";
import { projectileDamagePackets } from "../src/game/projectile-impacts";
import { cardDetails } from "../src/ui/card-details";
import { archivedBattle } from "./helpers/archived-battle";
import { stageCard } from "./fixtures/hand";

type Special = keyof typeof apk.cards;
function deploy(id: Special, version: 76 | 77) {
  const battle = archivedBattle(version, { ai: false, seed: 907 });
  for (const tower of battle.entities) tower.active = false;
  battle.players.blue.elixir = 10;
  expect(battle.play("blue", stageCard(battle, "blue", id), 4, 22).ok).toBe(true);
  const unit = battle.entities.find(e => e.card === id)!;
  return { battle, unit };
}

describe("rules 77 projectile and lock attacks", () => {
  it("pins all four bodies and preserves unrelated card identity", () => {
    expect(createHash("sha256").update(readFileSync("src/game/apk-special-settings.json")).digest("hex"))
      .toBe(manifest.settingsSha256);
    expect(apk.infernoStageSeconds).toBe(2);
    expect(Object.keys(manifest.tables)).toHaveLength(6);
    expect(cardsForRules(77).balloon).toBe(cardsForRules(76).balloon);
    expect(cardsForRules(77).executioner.interval).toBe(2.4);
  });

  it.each(Object.keys(apk.cards) as Special[])("binds %s stats once at deployment", id => {
    const { unit } = deploy(id, 77);
    const { hp, damage, speed, range, interval } = apk.cards[id];
    expect(unit).toMatchObject({ hp, maxHp: hp, damage, speed, range, interval, radius: apk.radii[id] });
    const traits = combatTraits(unit, 77);
    expect(traits.windup).toBe(apk.combat[id].windup);
    expect(traits.ignoresKnockback).toBe(apk.combat[id].ignoresKnockback);
    if (id !== "inferno-dragon") expect(traits.projectile?.speed).toBe(apk.combat[id].projectileSpeed);
  });

  it.each([76, 77] as const)("selects the correct projectile endpoints and inspector under rules %i", version => {
    for (const card of ["bowler", "executioner"] as const) {
      const { unit } = deploy(card, version);
      const range = version === 77 ? 7 : card === "bowler" ? 6 : 6.5;
      const flight = attackFlight(unit, { x: unit.x + 3, y: unit.y - 4 }, version)!;
      expect(flight.end.x).toBeCloseTo(unit.x + 0.6 * range);
      expect(flight.end.y).toBeCloseTo(unit.y - 0.8 * range);
      expect(cardDetails(card, version).stats.find(s => s.label === "Projectile range")?.value)
        .toBe(range + " tiles");
    }
    expect(([0, 1, 2] as const).map(stage => infernoDamage("inferno-dragon", stage, version)))
      .toEqual(version === 77 ? [35, 120, 422] : [36, 121, 424]);
  });

  it.each([76, 77] as const)("charges Sparky, releases and applies pushback to the right body in rules %i", version => {
    const { battle, unit } = deploy("sparky", version);
    expect(unit.cooldown).toBe(unit.deploy + (version === 77 ? 3 : 4.5));
    const victim = battle.entities.find(e => e.team === "red" && !e.king)!;
    Object.assign(victim, { x: unit.x, y: unit.y - 3, hp: 9000 });
    const y = unit.y;
    const release = 30 + (version === 77 ? 120 : 150);
    while (battle.tick < release - 1) battle.step();
    expect(battle.projectiles).toHaveLength(0);
    battle.step();
    const shot = battle.projectiles[0];
    expect(shot.style).toBe("sparky");
    expect(shot.knockback ?? 0).toBe(version === 77 ? 0 : 0.75);
    expect(shot.y).toBe(y);
    expect(unit.y).toBeCloseTo(y + (version === 77 ? 0.75 : 0));
  });

  it("moves back into range on the same tick that Sparky recoils past its reach", () => {
    const { battle, unit } = deploy("sparky", 77);
    const victim = battle.entities.find(e => e.team === "red" && !e.king)!;
    const y = unit.y;
    Object.assign(victim, { x: unit.x, y: y - attackReach(unit, victim) + 0.1 });
    for (let i = 0; i < 180 && !battle.projectiles.length; i++) battle.step();
    expect(battle.projectiles[0]).toMatchObject({ style: "sparky", target: victim.id, y });
    expect(unit.y).toBeCloseTo(y + apk.sparky.recoil - unit.speed * STEP, 9);
    expect(unit.move).toBeCloseTo(STEP, 9);
  });

  it("keeps inclusive tangencies and excludes the next representable miss", () => {
    expect(touchesSegment(0, 0, 2, 0, 4, 1, 1, 1)).toBe(true);
    expect(touchesSegment(0, 0, 2, 0, 4, 1, 1 + Number.EPSILON, 1)).toBe(false);
    expect(touchesSegment(2, 3, 0, 0, 0, 2, 4, 1)).toBe(true);
  });

  it("retains the return leg and never rejects an approaching target from its initial position", () => {
    const { battle, unit } = deploy("executioner", 77);
    const victim = battle.entities.find(e => e.team === "red" && !e.king)!;
    Object.assign(victim, { x: unit.x, y: unit.y - 3, hp: 9000 });
    for (let i = 0; i < 90 && !battle.projectiles.length; i++) battle.step();
    const shot = battle.projectiles[0];
    expect(shot.style).toBe("executioner");
    const packets = projectileDamagePackets(victim, [shot]);
    expect(packets).toHaveLength(2);
    expect(projectileDamagePackets(victim, [{ ...shot, rollHits: [victim.id] }])).toEqual(packets.slice(1));
    const outside = { ...victim, x: victim.x + 6 };
    expect(projectileDamagePackets(outside, [shot])).toEqual([]);
    expect(projectileDamagePackets(outside, [shot], undefined, Array(90).fill(victim))).toEqual(packets);
  });
});
