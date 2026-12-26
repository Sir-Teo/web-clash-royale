import { evo } from "./evolutions";
import effects from "./apk-card-effects.json" with { type: "json" };
import { mirrorAmount } from "./mirror";
import cloud from "./apk-cloud-settings.json" with { type: "json" };
import archived from "./tornado-data.json" with { type: "json" };
import type { AreaEffect, Entity, Point, Team } from "./battle-core";
import { cardsForRules } from "./cards";
import { COMBAT_STEP, CURRENT_RULES, TORNADO_RULES } from "./match-pacing";

export const tornadoRules = {
  ...cloud.tornado,
  ...cloud.cards.tornado,
  damageInterval: cloud.cards.tornado.interval,
};

// Capture a cast's damage when it leaves the attacker. The caster may
// change levels, land or die before a later pulse reaches its target.
export type WindPulse = Readonly<{
  style: "tornado" | "wizard" | "valkyrie";
  source: number;
  damage: number;
  towerDamage: number;
  interval: number;
  attraction: number;
}>;

export const fireVortex = {
  duration: effects.vortex.LifeDuration / 1000,
  radius: effects.wizard.Radius / 1000,
  interval: effects.wizard.HitFrequency / 1000,
  attraction: effects.wizard.AttractPercentage / 100,
  damage: Math.floor(effects.wizard.BaseDamage * 256 / 100),
  shot: Math.floor(effects.airShot.Damage * 256 / 100),
};
export const whirlwind = {
  duration: evo.windDuration / 1000,
  radius: evo.windRadius / 1000,
  interval: evo.windInterval / 1000,
  attraction: evo.pull / 100,
  damage: evo.windDamage,
  towerDamage: evo.windTower,
};

export const tornadoHits = 1 + Math.floor(
  (tornadoRules.duration - tornadoRules.areaHitInterval) / tornadoRules.damageInterval,
);
export const tornadoTowerTotal = tornadoHits * tornadoRules.towerDamage;
export const tornadoCrownDamage = (boosted: boolean) =>
  boosted ? tornadoHits * mirrorAmount(tornadoRules.towerDamage, true) : tornadoTowerTotal;

export const tornadoForRules = (version = CURRENT_RULES) =>
  version >= TORNADO_RULES ? tornadoRules : archived;

export function tornadoClocks(version: number) {
  return version >= TORNADO_RULES
    ? { nativeTornado: true as const, hitAt: tornadoRules.areaHitInterval, damageAt: tornadoRules.areaHitInterval }
    : { hitAt: 0, damageAt: archived.damageInterval };
}

export function proposedTornado(team: Team, point: Point, version = CURRENT_RULES, boosted = false): AreaEffect {
  const { radius, duration } = tornadoForRules(version);
  return {
    id: -1, team, card: "tornado", x: point.x, y: point.y, radius,
    duration, remaining: duration, ...tornadoClocks(version),
    ...(boosted && { mirrorBoost: true as const }),
  };
}

// The parent area controls both clocks. Rules 84 sample on crossing the
// first offset. Archived areas sample the age at the start of the step.
export function pullDue(area: AreaEffect, age: number) {
  const rules = area.nativeTornado ? tornadoRules : archived;
  const due = area.hitAt ?? (area.nativeTornado ? rules.areaHitInterval : 0);
  if (age + (area.nativeTornado ? COMBAT_STEP : 0) + 1e-8 < due) return false;
  area.hitAt = due + rules.areaHitInterval;
  return true;
}

export function tornadoHitDue(area: AreaEffect, age: number) {
  const due = area.damageAt ?? (area.nativeTornado ? tornadoRules.areaHitInterval : archived.damageInterval);
  if (age + (area.nativeTornado ? COMBAT_STEP : 0) + 1e-8 < due) return false;
  area.damageAt = due + (area.wind?.interval ?? (area.nativeTornado ? tornadoRules : archived).damageInterval);
  return true;
}

export function tornadoDamage(target: Pick<Entity, "kind">, area: AreaEffect) {
  if (area.wind) return target.kind === "tower" ? area.wind.towerDamage : area.wind.damage;
  if (!area.nativeTornado) return cardsForRules(TORNADO_RULES - 1).tornado.damage;
  return mirrorAmount(target.kind === "tower" ? tornadoRules.towerDamage : tornadoRules.damage, area.mirrorBoost);
}
