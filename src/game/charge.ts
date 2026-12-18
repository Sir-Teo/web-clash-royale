import { copiedAmount, copyLevel, mirrorAmount } from "./mirror";
import type { Entity } from "./engine";
import { CHARGE_RULES, HERO_COMBAT_RULES, MIRROR_LEVEL_RULES, UPGRADE_RULES, CURRENT_RULES } from "./match-pacing";
import { levelAmount } from "./battle-levels";
import heroStats from "./apk-hero-combat.json" with { type: "json" };
import melee from "./apk-charge-settings.json" with { type: "json" };
import darkPrince from "./dark-prince-data.json" with { type: "json" };
import battleRam from "./battle-ram-data.json" with { type: "json" };
import { chargeRange, timerLimit } from "./movement-step";
export { chargeRange, chargeProgress, isCharging } from "./movement-step";

type Charger = Pick<Entity, "card" | "move" | "chargeDistance">;

const oldRamDamage = Math.round((battleRam.sourceChargeDamage * 218) / 100);
const oldDarkPrinceDamage = Math.round(darkPrince.sourceChargeDamage * 1.1 ** 5);

// Older rams placed both Barbarians half a radius from the center.
const oldRam = { count: battleRam.deathSpawnCount, deploy: battleRam.deathSpawnDeployTime,
  radius: battleRam.deathSpawnRadius / 2 };
export const ramBreakup = (version = CURRENT_RULES) => version >= CHARGE_RULES ? melee.ram : oldRam;

export function chargedAttackDamage(e: Charger & Pick<Entity, "damage" | "mirrorBoost" | "heroMount" | "heroAppearance" | "battleLevel" | "levelSource">, version = CURRENT_RULES): number {
  const card = e.card;
  const amount = (base: number) => {
    const hit = mirrorAmount(base, e.mirrorBoost);
    if (version >= MIRROR_LEVEL_RULES && e.mirrorBoost && e.battleLevel)
      return copiedAmount(hit,copyLevel(e.battleLevel));
    return version >= UPGRADE_RULES && e.levelSource && e.battleLevel
      ? levelAmount(e.levelSource,e.battleLevel,hit) : hit;
  };
  if (card === "ram-rider" && (e.chargeDistance ?? 0) >= 2.5) return amount(542);
  if (card !== "prince" && card !== "dark-prince" && card !== "battle-ram") return e.damage;
  const ready = e.chargeDistance === undefined
    ? e.move >= timerLimit(card)
    : e.chargeDistance >= chargeRange(card, version);
  if (!ready) return e.damage;
  if (version >= HERO_COMBAT_RULES && (e.heroMount || e.heroAppearance === "dark-prince-dismounted")) {
    const stats = e.heroMount ? heroStats.rhino : heroStats.walker;
    return Math.floor(e.damage * stats.DamageSpecial / stats.Damage);
  }
  if (version >= CHARGE_RULES) return amount(melee.chargeDamage[card]);
  return card === "prince" ? e.damage * 2 : card === "dark-prince" ? oldDarkPrinceDamage : oldRamDamage;
}

export function resetMovement(e: Pick<Entity, "move" | "chargeDistance">) {
  e.move = 0;
  if (e.chargeDistance !== undefined) e.chargeDistance = 0;
}
