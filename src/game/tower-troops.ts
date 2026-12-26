import towers from "./apk-towers.json" with { type: "json" };
import type { Entity } from "./battle-core";
import collection from "./apk-collection.json" with { type: "json" };
import { COMBAT_STEP, CURRENT_RULES, CUBE_RULES, HEALING_RULES, MIRROR_LEVEL_RULES, SUMMON_LEVEL_RULES } from "./match-pacing";

export type TowerTroop = keyof typeof towers;
export const isTowerTroop = (key: unknown): key is TowerTroop =>
  typeof key === "string" && Object.hasOwn(towers, key);
export { towers };

export function tickDaggers(tower: Entity) {
  if ((tower.daggers ?? 0) >= towers.duchess.charges || tower.stun > 0) return;
  tower.reload = (tower.reload ?? 0) + COMBAT_STEP;
  if (tower.reload + 1e-8 >= towers.duchess.recharge) {
    tower.reload = 0;
    tower.daggers = (tower.daggers ?? 0) + 1;
  }
}

export function cookingRate(team: Entity["team"], units: readonly Entity[]) {
  const cfg = towers.chef;
  let rate = cfg.ContributionBaseline;
  for (const tower of units)
    if (
      tower.team === team &&
      tower.towerTroop === "chef" &&
      tower.hp > 0 &&
      tower.target === null
    )
      rate += cfg.ContributionIdle;
  return rate;
}

// One shared cook clock per side, anchored on the King so a lost tower
// cannot orphan a pending throw. Both living side towers contribute.
export function cook(
  king: Entity,
  units: Entity[],
  time: number,
  version = CURRENT_RULES,
) {
  const cfg = towers.chef;
  if (time < cfg.StartCookingDelay / 1000) return;
  if (king.pancakeAt !== undefined) {
    if (time + 1e-8 < king.pancakeAt) return;
    const target = units.find((u) => u.id === king.pancakeTarget && u.hp > 0);
    king.pancakeAt = king.pancakeTarget = undefined;
    if (!target) return;
    if (version >= SUMMON_LEVEL_RULES) {
      const curve = collection.upgrades.Common.power;
      const level = target.battleLevel ?? 11;
      const effective = level + Number(!!target.mirrorBoost);
      if (effective >= curve.length) return;
      const index = version >= MIRROR_LEVEL_RULES ? effective : level;
      const ratio = curve[index] / curve[index - 1];
      const hp = Math.round(target.maxHp * ratio);
      target.hp += hp - target.maxHp;
      target.maxHp = hp;
      if (version >= HEALING_RULES && target.healingLimit)
        target.healingLimit = Math.max(hp, Math.round(target.healingLimit * ratio));
      target.damage = Math.round(target.damage * ratio);
      target.battleLevel = level + 1;
    } else {
      const gain = Math.floor(target.maxHp / 10);
      target.maxHp += gain;
      target.hp += gain;
      target.damage = Math.floor(target.damage * 1.1);
    }
    target.chefBoosts = (target.chefBoosts ?? 0) + 1;
    return target;
  }
  const rate = cookingRate(king.team, units);
  king.cooking = Math.min(
    cfg.ContributionNeeded,
    (king.cooking ?? 0) + rate * COMBAT_STEP,
  );
  if (king.cooking + 1e-8 < cfg.ContributionNeeded) return;
  let best: Entity | undefined;
  for (const u of units) {
    if (
      u.team !== king.team ||
      u.kind !== "troop" ||
      u.deploy > 0 ||
      u.clone || u.heroAppearance === "magic-archer-decoy" ||
      (version >= CUBE_RULES && u.heroAppearance === "ice-wizard-snowman") ||
      (version >= SUMMON_LEVEL_RULES &&
        (u.battleLevel ?? 11) + Number(!!u.mirrorBoost) >=
          collection.upgrades.Common.power.length) ||
      u.maxHp < 2 ||
      u.hp * 100 < u.maxHp * cfg.MinCurrentHpPercentageThreshold
    )
      continue;
    if (
      !best ||
      (best.chefBoosts ?? 0) > (u.chefBoosts ?? 0) ||
      ((best.chefBoosts ?? 0) === (u.chefBoosts ?? 0) && u.hp > best.hp)
    )
      best = u;
  }
  if (!best) return;
  king.cooking = 0;
  king.pancakeTarget = best.id;
  king.pancakeAt =
    time + (cfg.PancakeThrowDelay + cfg.PancakeThrowDuration) / 1000;
}
