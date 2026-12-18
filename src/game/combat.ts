import {towers} from "./tower-troops";
import mountedData from "./apk-mounted.json" with { type: "json" };
import extra from "./apk-extra-profiles.json" with { type: "json" };
import { rulesTable } from "./rules-table";
import { mirrorAmount } from "./mirror";
import wizards from "./apk-wizard-settings.json" with { type: "json" };
import defense from "./apk-defense-settings.json" with { type: "json" };
import { attackRadius } from "./attack-range";
import bottle from "./apk-rage-settings.json" with { type: "json" };
import special from "./apk-special-settings.json" with { type: "json" };
import death from "./apk-death-settings.json" with { type: "json" };
import melee from "./apk-charge-settings.json" with { type: "json" };
import troops from "./apk-troop-settings.json" with { type: "json" };
import squad from "./apk-musketeers-settings.json" with { type: "json" };
import mobileFurnace from "./apk-furnace-settings.json" with { type: "json" };
import spirit from "./apk-spirit-settings.json" with { type: "json" };
import data from "./combat-data.json" with { type: "json" };
import crowns from "./apk-crown-settings.json" with { type: "json" };
import heal from "./heal-data.json" with { type: "json" };
export { directSpellFlight } from "./direct-spells";
import guards from "./guards-data.json" with { type: "json" };
import darkPrince from "./dark-prince-data.json" with { type: "json" };
import strike from "./apk-strike-settings.json" with { type: "json" };
import freeze from "./freeze-data.json" with { type: "json" };
import rage from "./rage-data.json" with { type: "json" };
import lumberjack from "./lumberjack-data.json" with { type: "json" };
import type { CardId } from "./cards";
import type { AreaEffect, Entity } from "./engine";

import apk from "./apk-card-settings.json" with { type: "json" };
import production from "./apk-production-settings.json" with { type: "json" };
import { APK_CARD_RULES, PRODUCTION_RULES, SPIRIT_RULES, FURNACE_RULES, SQUAD_RULES, TROOP_RULES, CHARGE_RULES, DEATH_RULES, SPECIAL_RULES, RAGE_RULES, WIZARD_RULES, CROWN_RULES, DEFENSE_RULES, STRIKE_RULES, MOUNTED_RULES, CURRENT_RULES, COMBAT_STEP } from "./match-pacing";
export { COMBAT_STEP };
export const LEVEL_DURATION_RULES = 66;

export function leveledAreaDuration(
  card: "freeze" | "rage" | "lumberjack",
  rulesVersion = CURRENT_RULES,
) {
  if (card === "freeze" && rulesVersion >= STRIKE_RULES) return strike.freeze.duration;
  if (card !== "freeze" && rulesVersion >= RAGE_RULES) return bottle.durations[card];
  const rules = card === "freeze" ? freeze : card === "rage" ? rage : lumberjack.deathBottle;
  // The normalized roster is level 11; Epic starts at 6 and Legendary at 9.
  const upgrades = card === "lumberjack" ? 11 - 9 : 11 - 6;
  return rulesVersion >= LEVEL_DURATION_RULES
    ? rules.duration + upgrades * rules.durationPerLevel
    : rules.duration;
}

export function rageIncludes(
  body: Entity,
  area: Pick<AreaEffect, "team" | "rageAffectsStructures">,
) {
  return (
    body.team === area.team &&
    (body.kind === "troop" ||
      (area.rageAffectsStructures === true &&
        !(body.deploy <= 0 && body.burrow?.phase === "hidden")))
  );
}

export interface CombatTraits {
  source: string;
  windup: number;
  sight: number;
  ignoresKnockback: boolean;
  projectile: {
    source: string;
    speed: number;
    homing: boolean;
    gravity: number;
  } | null;
}

/** Unmodified attack clock, before the simulation's minimum one-step delay. */
export const attackWindup = (interval: number, traits: CombatTraits) =>
  Math.min(interval, traits.windup);

const TRAITS_BY_KEY = data as Record<string, CombatTraits>;
function towerTraits(base: CombatTraits, profile: typeof crowns.king): CombatTraits {
  return {
    ...base,
    sight: profile.sight,
    windup: profile.windup,
    projectile: { ...base.projectile!, speed: profile.projectileSpeed },
  };
}
const kingTraits = towerTraits(TRAITS_BY_KEY["king-tower"], crowns.king);
const princessTraits = towerTraits(TRAITS_BY_KEY["princess-tower"], crowns.princess);

const sideTraits = {
 princess: princessTraits,
 cannoneer: towerTraits(princessTraits,towers.cannoneer),
 chef: towerTraits(princessTraits,towers.chef),
 duchess: towerTraits(princessTraits,towers.duchess),
};
const traits = rulesTable<string, CombatTraits>({ ...TRAITS_BY_KEY, ...extra.combat });
function applyTimings(
  version: number,
  timings: Record<string, { windup: number; projectileSpeed?: number; sight?: number; ignoresKnockback?: boolean }>,
) {
  for (const id in timings) {
    const timing = timings[id];
    const base = traits.live[id];
    traits.set(version, id, {
      ...base,
      windup: timing.windup,
      sight: timing.sight ?? base.sight,
      ignoresKnockback: timing.ignoresKnockback ?? base.ignoresKnockback,
      projectile: base.projectile && timing.projectileSpeed !== undefined
        ? { ...base.projectile, speed: timing.projectileSpeed }
        : base.projectile,
    });
  }
}

/** Lock the mode until the next attack or a change of target after stun. */
export function beginSquadAttack(e: Entity, target: Entity) {
  // Match ordinary reach geometry for the package target_in_range filter.
  const reach = squad.melee.range + attackRadius(e) + target.radius;
  const dx = target.x - e.x, dy = target.y - e.y;
  e.melee = !target.air && dx * dx + dy * dy <= reach * reach ? true : undefined;
  return e.melee ? mirrorAmount(squad.melee.damage, e.mirrorBoost) : e.damage;
}

const squadTraits = squad.members.map(member => ({ ...squad.combat, windup: member.windup }));
applyTimings(APK_CARD_RULES, apk.combat);
traits.set(APK_CARD_RULES, "skeleton-army", traits.live.skeletons);
// Barrel uses Goblin. The hand and Gang use Goblin_Stab with a different load time.
const barrelGoblin = { ...traits.live.goblins, windup: apk.barrel.windup };
applyTimings(PRODUCTION_RULES, production.combat);
traits.set(SPIRIT_RULES, "heal", spirit.combat);
traits.set(FURNACE_RULES, "furnace", mobileFurnace.combat);
traits.set(SQUAD_RULES, "three-musketeers", squadTraits[0]);
applyTimings(TROOP_RULES, troops.combat);
traits.set(TROOP_RULES, "minion-horde", traits.live.minions);
traits.set(TROOP_RULES, "goblin-gang", traits.live.goblins);
applyTimings(CHARGE_RULES, melee.combat);
applyTimings(DEATH_RULES, death.combat);
applyTimings(SPECIAL_RULES, special.combat);
applyTimings(RAGE_RULES, bottle.combat);
applyTimings(DEFENSE_RULES, defense.combat);
applyTimings(WIZARD_RULES, wizards.combat);
traits.set(MOUNTED_RULES, "minion-giant", {
  ...traits.live["minion-giant"], projectile: mountedData.minion.projectile,
});
const traitsByVersion = traits.lookup();

export function combatTraits(e: Pick<Entity, "card" | "king" | "barrelGoblin" | "squadSlot" | "towerTroop">, version = CURRENT_RULES): CombatTraits {
  if (e.barrelGoblin && version >= APK_CARD_RULES) return barrelGoblin;
  if (e.card === "tower") {
    if (e.towerTroop) return sideTraits[e.towerTroop];
    if (version >= CROWN_RULES) return e.king ? kingTraits : princessTraits;
    return e.king ? TRAITS_BY_KEY["king-tower"] : TRAITS_BY_KEY["princess-tower"];
  }
  if (e.squadSlot !== undefined && version >= SQUAD_RULES) return squadTraits[e.squadSlot];
  return traitsByVersion(version)[e.card];
}

export const KING_ACTIVATION_TIME = crowns.activation;
// The level-11 Rare conversion, rounded once per source healing tick.
export const HEAL_PER_TICK = Math.round(
  ((heal.sourceHealPerSecond * 1152) / 450) * heal.healInterval,
);

const oldShields = {
  "dark-prince": Math.round(darkPrince.sourceShieldHitpoints * 1.1 ** 5),
  guards: Math.round(guards.sourceShieldHitpoints * 1.1 ** 5),
};
/** Starting shields are separate from troop body health. */
export function cardShieldHitpoints(id: CardId, version = CURRENT_RULES): number {
  if (id !== "dark-prince" && id !== "guards") return extra.bodies[id as keyof typeof extra.bodies]?.shield ?? 0;
  return (version >= CHARGE_RULES ? melee.shields : oldShields)[id];
}
