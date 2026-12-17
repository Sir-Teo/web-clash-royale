import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "../reference/client/apk-troop-manifest.json";
import troops from "../src/game/apk-troop-settings.json";
import { cardsForRules, type CardId } from "../src/game/cards";
import { combatTraits } from "../src/game/combat";
import { attackFlight } from "../src/game/attack-flight";
import { nativeSightRange } from "../src/game/sight-range";
import { archivedBattle } from "./helpers/archived-battle";
import { stageCard } from "./fixtures/hand";

function deploy(id: CardId, version: 73 | 74) {
  const battle = archivedBattle(version, { seed: 907, ai: false });
  battle.players.blue.elixir = 10;
  expect(battle.play("blue", stageCard(battle, "blue", id), 4, 22).ok).toBe(true);
  return battle.entities.filter(e => e.kind === "troop");
}

describe("rules 74 troop bodies", () => {
  it("accounts for every troop definition, rarity scale and spell mapping", () => {
    expect(createHash("sha256").update(readFileSync("src/game/apk-troop-settings.json")).digest("hex"))
      .toBe(manifest.settingsSha256);
    expect(Object.keys(troops.cards)).toHaveLength(17);
    expect(Object.keys(manifest.tables)).toHaveLength(19);
    expect(Object.keys(troops.combat)).toEqual(Object.keys(troops.cards));
    expect(cardsForRules(74)["three-musketeers"]).toBe(cardsForRules(73)["three-musketeers"]);
  });

  it.each(Object.keys(troops.cards) as (keyof typeof troops.cards)[])("uses the imported %s body at deployment", id => {
    const card = cardsForRules(74)[id], stats = troops.cards[id], timing = troops.combat[id];
    const units = deploy(id, 74);
    expect(card).toMatchObject(stats);
    expect(units).toHaveLength(card.count);
    for (const unit of units) {
      const { hp, interval, speed, damage, range } = stats;
      expect(unit).toMatchObject({ hp, maxHp: hp, interval, speed, damage, range });
      expect(unit.sightRange).toBe(nativeSightRange(unit, undefined, 74));
      const traits = combatTraits(unit, 74);
      expect(traits.sight).toBe(timing.sight);
      expect(traits.windup).toBe(timing.windup);
      expect(traits.ignoresKnockback).toBe(timing.ignoresKnockback);
      const flight = attackFlight(unit, { x: 4, y: 18 }, 74);
      expect(flight?.speed).toBe("projectileSpeed" in timing ? timing.projectileSpeed : undefined);
    }
  });

  it("shares each primary body while retaining formation counts, cost and secondary attacks", () => {
    const cards = cardsForRules(74);
    expect(cards["minion-horde"]).toMatchObject({ ...troops.cards.minions, count: 6, cost: 5 });
    expect(deploy("minion-horde", 74).map(e => e.card)).toEqual(Array(6).fill("minions"));
    expect(cards["goblin-gang"]).toMatchObject({ count: 6, damage: 125, cost: 3 });
    const gang = deploy("goblin-gang", 74);
    for (const id of ["goblins", "spear-goblins"] as const) {
      const group = gang.filter(e => e.card === id);
      expect(group).toHaveLength(3);
      for (const unit of group) expect(unit.damage).toBe(cards[id].damage);
    }
    expect(combatTraits({ card: "goblin-gang" }, 74)).toBe(combatTraits({ card: "goblins" }, 74));
    expect(combatTraits({ card: "minion-horde" }, 74)).toBe(combatTraits({ card: "minions" }, 74));
  });

  it("keeps old projectile speeds, splash, push immunity and acquisition ranges in saved matches", () => {
    for (const version of [73, 74] as const) {
      const latest = version === 74;
      const [archer] = deploy("archers", version);
      expect(attackFlight(archer, { x: 4, y: 17 }, version)?.speed).toBe(latest ? 10 : 400 / 60);
      expect(cardsForRules(version).princess.splash).toBe(latest ? 2 : 2.5);
      expect(combatTraits({ card: "baby-dragon" }, version).ignoresKnockback).toBe(!latest);
      const [dart] = deploy("dart-goblin", version);
      expect(dart.sightRange).toBe(nativeSightRange(dart, undefined, version));
      expect(combatTraits(dart, version).sight).toBe(latest ? 7 : 7.5);
    }
  });
});
