import { combatAudioFiles, combatAudioPlan } from "../src/game/combat-audio";
import { deathAudioFiles, deathAudioPlan } from "../src/game/death-audio";
import packageAudio from "../src/game/apk-audio.json";
import audio from "../reference/client/apk-audio-manifest.json";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Battle, STEP, type Team } from "../src/game/engine";
import { cardsForRules } from "../src/game/cards";
import { deploymentRadius } from "../src/game/deployment";
import { isSpawnerCard } from "../src/game/spawner-targeting";
import manifest from "../reference/client/apk-furnace-manifest.json";
import { stageCard } from "./fixtures/hand";

function deploy(team: Team = "blue") {
  const battle = new Battle({ seed: 8, ai: false });
  for (const tower of battle.entities) tower.active = false;
  battle.players[team].elixir = 10;
  const y = team === "blue" ? 24 : 8;
  expect(battle.play(team, stageCard(battle, team, "furnace"), 4, y).ok).toBe(true);
  const unit = battle.entities.find(e => e.card === "furnace")!;
  const advance = (ticks: number) => {
    for (let i = 0; i < ticks; i++) battle.step();
  };
  const spirits = () => battle.entities.filter(e => e.card === "fire-spirits");
  return { battle, unit, advance, spirits, y };
}

describe("17.456.261206 Furnace", () => {
  it("uses the summoned character behind the old spell key", () => {
    expect(createHash("sha256").update(readFileSync("src/game/apk-furnace-settings.json")).digest("hex"))
      .toBe(manifest.settingsSha256);
    expect(cardsForRules(71).furnace).toMatchObject({ kind: "building", lifetime: 50 });
    expect(cardsForRules(72).furnace).toMatchObject({
      kind: "troop", rarity: "Rare", cost: 4, hp: 727, speed: 1, damage: 179,
      hitsAir: true, range: 5.5, interval: 1.7,
    });
    expect(cardsForRules(72).furnace.lifetime).toBeUndefined();
    expect(isSpawnerCard("furnace", 71)).toBe(true);
    expect(isSpawnerCard("furnace", 72)).toBe(false);
    expect(deploymentRadius("furnace", 72)).toBe(0.6);
    expect(deploymentRadius("furnace", 71)).toBeGreaterThan(0.6);
  });

  it.each(["blue", "red"] as const)("walks and summons ahead of %s on its own clock", team => {
    const { battle, unit, advance, spirits, y } = deploy(team);
    const direction = team === "blue" ? -1 : 1;
    expect(unit).toMatchObject({ kind: "troop", deploy: 1, spawnTimer: 1.95 });
    advance(87);
    expect(spirits()).toHaveLength(0);
    const before = { x: unit.x, y: unit.y };
    advance(1);
    expect(spirits()).toHaveLength(1);
    expect(spirits()[0]).toMatchObject({ team, deploy: 0.5, x: before.x });
    expect(spirits()[0].y).toBeCloseTo(before.y + direction * 3);
    expect((unit.y - y) * direction).toBeGreaterThan(1.5);
    advance(149);
    expect(spirits()).toHaveLength(1);
    advance(1);
    expect(battle.audioEvents.filter(e => e.profile === "fire-spirits" && e.phase === "spawn"))
      .toHaveLength(2);
    expect(unit.hp).toBe(727);
    expect(battle.audioEvents.filter(e => e.profile === "furnace" && e.phase === "summon"))
      .toHaveLength(2);
  });

  it("applies Rage and slow to the spawn clock and holds the remainder during stun", () => {
    const { unit, advance, spirits } = deploy();
    advance(35);
    const remaining = unit.spawnTimer;
    unit.rage = { remaining: 2 };
    advance(6);
    expect(unit.spawnTimer).toBeCloseTo(remaining - 6 * STEP * 1.30, 8);
    const afterRage = unit.spawnTimer;
    unit.slow = { remaining: 2 };
    advance(6);
    expect(unit.spawnTimer).toBeCloseTo(afterRage - 6 * STEP * 1.30 * 0.70, 8);
    const held = unit.spawnTimer;
    unit.stun = 0.5;
    advance(10);
    expect(unit.spawnTimer).toBe(held);
    expect(spirits()).toHaveLength(0);
    advance(60);
    expect(spirits()).toHaveLength(1);
  });

  it.each(["knight", "baby-dragon"] as const)("shoots a stationary %s before the first summon", target => {
    const { battle, unit, advance, spirits } = deploy();
    (battle as any).spawn(target, "red", 4, 19);
    const enemy = battle.entities.at(-1)!;
    enemy.active = false;
    const hp = enemy.hp;
    for (let i = 0; i < 60 && !battle.projectiles.length; i++) advance(1);
    const shot = battle.projectiles[0];
    expect(shot).toMatchObject({
      source: unit.id, style: "furnace", damage: 179, target: enemy.id, speed: 10,
      air: true, homing: false, fromHeight: 1.4,
    });
    expect(shot.flight!.y).toBeCloseTo(unit.y - 2);
    advance(Math.ceil(shot.duration / STEP) + 1);
    expect(hp - enemy.hp).toBe(179);
    expect(spirits()).toHaveLength(0);
  });

  it("uses troop targeting for Mirror and Clone", () => {
    const { battle, advance } = deploy();
    expect(battle.cardForPlay("blue", "mirror")).toBe("furnace");
    expect(battle.cardCost("blue", "mirror")).toBe(5);
    expect(battle.play("blue", stageCard(battle, "blue", "mirror"), 12, 24).ok).toBe(true);
    advance(35);
    battle.players.blue.elixir = 10;
    expect(battle.play("blue", stageCard(battle, "blue", "clone"), 4, 24).ok).toBe(true);
    advance(35);
    const copies = battle.entities.filter(e => e.card === "furnace");
    expect(copies).toHaveLength(3);
    expect(copies.every(e => e.kind === "troop")).toBe(true);
    expect(copies.filter(e => e.hp === 1)).toHaveLength(1);
  });
});

it("uses the package bank for current audio and the hut mix only for old replays", () => {
  const imported = [...Object.values(packageAudio["ui-battle-general"]).flat(), ...combatAudioFiles("furnace"), ...deathAudioFiles("furnace"),
    ...combatAudioFiles("heal"), ...combatAudioFiles("three-musketeers")].filter(file => file.startsWith("apk_"));
  expect(imported.sort()).toEqual(Object.keys(audio.samples).sort());
  for (const [file, sample] of Object.entries(audio.samples))
    expect(createHash("sha256").update(readFileSync("public/assets/audio/" + file + ".ogg")).digest("hex"))
      .toBe(sample.sha256);
  for (const team of ["blue", "red"] as const) {
    expect(deathAudioPlan("furnace", 42, team, 71)[0].group).toBe("sound_goblin_hut_die");
    expect(deathAudioPlan("furnace", 42, team, 72)[0].file).toBe("apk_npc_die_02");
    expect(combatAudioPlan("furnace", "spawn", 42, team, 71)[0].group).toBe("sound_firespirit_building_spawn");
    for (const phase of ["spawn", "attack", "impact", "summon"] as const)
      expect(combatAudioPlan("furnace", phase, 42, team, 72)[0].file).toMatch(/^apk_card_rare_furnace_/);
  }
});
