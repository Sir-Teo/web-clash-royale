import { stageCard } from "./fixtures/hand";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CARD_MAP, CARDS, STARTER_DECK } from "../src/game/cards";
import { combatTraits } from "../src/game/combat";
import { combatAudioPlan } from "../src/game/combat-audio";
import { deathAudioPlan } from "../src/game/death-audio";
import { Battle, STEP } from "../src/game/engine";
import type { CardId } from "../src/game/cards";
import type { Entity, Team } from "../src/game/engine";
import { perspective, snapshot } from "../src/network/perspective";
import { deathEffect, destructionPlan, impactEffect } from "../src/render/destruction";
import rules from "../src/game/ice-golem-data.json";

const json = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const hash = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");
function game() {
  const deck = ["ice-golem", ...STARTER_DECK.filter((id) => id !== "arrows")];
  const battle = new Battle({ seed: 71, ai: false, deck, enemyDeck: deck });
  for (const tower of battle.entities) tower.active = false;
  battle.players.blue.hand[0] = "ice-golem";
  battle.players.blue.elixir = 10;
  expect(battle.play("blue", 0, 4, 22).ok).toBe(true);
  const golem = battle.entities.find((e) => e.card === "ice-golem")!;
  Object.assign(golem, { x: 4, y: 21, deploy: 0, speed: 0 });
  return { battle, golem };
}
function opponent(battle: Battle, card: CardId, team: Team, x: number, y: number) {
  const slot = stageCard(battle, team, card);
  battle.players[team].elixir = 10;
  expect(battle.play(team, slot, x, team === "blue" ? 22 : 10).ok).toBe(true);
  const target = battle.entities.filter((e) => e.team === team && e.card === card).at(-1)!;
  Object.assign(target, { x, y, deploy: 0, active: false, speed: 0,
    hp: 10000, maxHp: 10000 });
  return target;
}
const damage = (battle: Battle, entity: Entity, amount: number) =>
  (battle as unknown as { hurt: (entity: Entity, amount: number) => void }).hurt(entity, amount);

describe("archived Ice Golem", () => {
  it("pins its source rules, original art, cold effects and sounds", () => {
    const manifest = json("reference/client/ice-golem-manifest.json");
    for (const input of manifest.inputs) expect(hash(input.path)).toBe(input.sha256);
    expect(hash(manifest.output.path)).toBe(manifest.output.sha256);
    expect(rules).toMatchObject({
      card: "IceGolemite", character: "IceGolemite", rarity: "Rare",
      cost: 2, count: 1, sourceHitpoints: 595, sourceDamage: 40,
      sourceSpeed: 45, sourceRange: 0.75, sourceHitSpeed: 2.5,
      sourceDeployTime: 1, targetsBuildings: true, deathDamage: 40,
      deathRadius: 2, deathArea: "FreezeIceGolemite",
      deathAreaDuration: 2, slowDuration: 2, slowMultiplier: 0.65,
      oneShotEffect: "IceGolem_slow_loop", groundEffect: "IceGolem_slow_ground",
    });
    const sprite = json("public/assets/animations/ice-golem.json");
    expect(Object.keys(sprite.clips)).toHaveLength(54);
    expect(sprite.clips["blue-run-9"].source).toBe("snowman_blue_run1_9");
    expect(sprite.clips["red-attack-1"].source).toBe("snowman_red_attack1_1");
    expect(json("public/assets/ui/cards/cards.json").portraits["ice-golem"].row)
      .toBe("IceGolemite");
    expect(deathEffect("ice-golem")).toBe("ice-golem");
    expect(impactEffect("ice-golem-slow")).toBe("ice-golem-slow");
    expect(destructionPlan("ice-golem-slow", 9).length).toBeGreaterThan(0);
    expect(destructionPlan("ice-golem-ground", 9).length).toBeGreaterThan(0);
    expect(combatAudioPlan("ice-golem", "spawn", 9).length).toBeGreaterThan(0);
    expect(deathAudioPlan("ice-golem", 9).length).toBeGreaterThan(0);
    expect(CARDS).toHaveLength(124);
  });

  it("hunts buildings, then damages and slows ground and air on death", () => {
    expect(CARD_MAP["ice-golem"]).toMatchObject({
      cost: 2, count: 1, hp: 1228, damage: 84, speed: 0.75,
      range: 0.75, interval: 2.5, rarity: "Rare", buildingsOnly: true,
    });
    expect(combatTraits({ card: "ice-golem" })).toMatchObject({
      source: "IceGolemite", windup: 1, sight: 7,
    });
    const { battle, golem } = game();
    const knight = opponent(battle, "knight", "red", 4, 20);
    const air = opponent(battle, "minions", "red", 4.5, 20);
    const distant = opponent(battle, "knight", "red", 9, 20);
    const ally = opponent(battle, "knight", "blue", 4.2, 20);
    battle.step();
    expect(battle.entities.find((e) => e.id === golem.target)?.kind).toBe("tower");
    golem.hp = 1;
    damage(battle, golem, 1);
    expect(knight.hp).toBe(10000 - 84);
    expect(air.hp).toBe(10000 - 84);
    expect(distant.hp).toBe(10000);
    expect(ally.hp).toBe(10000);
    expect(knight.slow?.remaining).toBe(2.5);
    expect(air.slow?.remaining).toBe(2.5);
    expect(battle.areas.filter((area) => area.card === "ice-golem"))
      .toHaveLength(1);
    expect(battle.events.some((event) => event.type === "spell" &&
      event.effect === "ice-golem-slow")).toBe(true);
    const guest = perspective(snapshot(battle), "red");
    expect(guest.areas.some((area) => area.card === "ice-golem")).toBe(true);
    distant.x = 4.7;
    battle.step();
    expect(distant.slow?.remaining).toBeCloseTo(2.5 - STEP);
    expect(distant.hp).toBe(10000);
    for (let i = 0; i < 29; i++) battle.step();
    expect(battle.areas.some((area) => area.card === "ice-golem")).toBe(false);
    expect(knight.slow?.remaining).toBeCloseTo(2.5 - STEP);
    for (let i = 0; i < 75; i++) battle.step();
    expect(knight.slow).toBeUndefined();
  });

  it("slows a later attacker on the same step the Ice Golem dies", () => {
    const { battle, golem } = game();
    const killer = opponent(battle, "knight", "red", 4, 20);
    const slowed = opponent(battle, "knight", "red", 5, 20);
    const target = opponent(battle, "knight", "blue", 6, 20);
    golem.active = false;
    golem.hp = 1;
    killer.active = true;
    killer.pendingAttack = { target: golem.id, remaining: STEP, damage: 1 };
    slowed.active = true;
    slowed.pendingAttack = { target: target.id, remaining: STEP, damage: 100 };
    const initialHp = target.hp;

    battle.step();

    expect(golem.hp).toBe(0);
    expect(slowed.slow?.remaining).toBe(2.5);
    expect(target.hp).toBe(initialHp);
    expect(slowed.pendingAttack?.target).toBe(target.id);

    battle.step();

    expect(target.hp).toBe(initialHp - 100);
  });

  it("starts a Lightning-born death cloud at full lifetime and keeps rules-57 replays", () => {
    const deck: CardId[] = [
      "ice-golem",
      "lightning",
      "fireball",
      "giant",
      "knight",
      "goblins",
      "archers",
      "cannon",
    ];
    const live = new Battle({ seed: 37, ai: false, deck, enemyDeck: deck });
    const remaining = (world: Battle) =>
      world.areas.find((area) => area.card === "ice-golem")?.remaining;
    expect(live.play("red", live.players.red.hand.indexOf("ice-golem"), 4, 12).ok).toBe(true);
    while (live.tick < 85) live.step();
    expect(live.play("blue", live.players.blue.hand.indexOf("lightning"), 4, 12).ok).toBe(true);
    while (live.tick < 100) live.step();
    // Current Lightning leaves the Golem alive. The recorded rules-81 cast was lethal.
    expect(live.entities.some(e => e.card === "ice-golem" && e.hp > 0)).toBe(true);
    const record = { ...live.exportReplay(), version: 81 };
    const battle = new Battle({ replay: record });
    while (battle.tick < 99) battle.step();
    expect(remaining(battle)).toBeUndefined();
    battle.step();
    expect(battle.entities.some((e) => e.card === "ice-golem")).toBe(false);
    expect(remaining(battle)).toBe(1);

    const current = new Battle({ replay: record });
    const earlier = new Battle({ replay: { ...record, version: 57 } });
    for (let tick = 0; tick < record.duration; tick++) {
      current.step();
      earlier.step();
    }
    expect(snapshot(current)).toEqual(snapshot(battle));
    expect(remaining(earlier)).toBe(rules.deathAreaDuration - STEP);
    battle.step();
    earlier.step();
    expect(remaining(battle)).toBe(1 - STEP);
    while (battle.tick < 129) battle.step();
    expect(remaining(battle)).toBeCloseTo(STEP);
    battle.step();
    expect(remaining(battle)).toBeUndefined();
    while (earlier.tick < 159) earlier.step();
    expect(remaining(earlier)).toBeUndefined();
  });

  it("starts a Fireball-born cloud with the same full lifetime", () => {
    const { battle, golem } = game();
    golem.hp = 1;
    golem.active = false;
    battle.players.red.hand[0] = "fireball";
    expect(battle.play("red", 0, golem.x, golem.y).ok).toBe(true);

    while (golem.hp > 0 && battle.tick < 120) battle.step();

    expect(golem.hp).toBe(0);
    const cloud = battle.areas.find((area) => area.card === "ice-golem");
    expect(cloud?.remaining).toBe(1);
    battle.step();
    expect(cloud?.remaining).toBe(1 - STEP);
  });
});
