import bottle from "./apk-rage-settings.json" with { type: "json" };
import melee from "./apk-charge-settings.json" with { type: "json" };
import miner from "./miner-data.json" with { type: "json" };
import { CHARGE_RULES, CURRENT_RULES } from "./match-pacing";
import type { Entity, Projectile } from "./engine";
import cards from "./crown-damage-data.json" with { type: "json" };
import areas from "./area-crown-damage-data.json" with { type: "json" };

/** Native helper for nonnegative integer damage and a signed percent modifier. */
export const nativeCrownAmount = (damage: number, percent: number) =>
  Math.ceil((damage * Math.max(0, 100 + percent)) / 100);

export const minerCrownDamage = (damage: number, version = CURRENT_RULES) =>
  version >= CHARGE_RULES ? nativeCrownAmount(damage, melee.minerCrownPercent)
    : Math.round(damage * miner.crownTowerDamageFraction);

/** The victim carries the authoritative rule through forecasts and snapshots. */
export function projectileCrownDamage(
  style: string,
  target: Pick<
    Entity,
    "kind" | "nativeProjectileCrownDamage" | "nativeAreaCrownDamage"
  >,
  damage: number,
  legacyFraction: number,
) {
  if (target.kind !== "tower") return damage;
  if (style === "rage-bottle" || style === "rage") return bottle.towerDamage;
  const area = areas[style as keyof typeof areas];
  if (target.nativeAreaCrownDamage && area)
    return nativeCrownAmount(damage, area.percent);
  const source = cards[style as keyof typeof cards];
  return target.nativeProjectileCrownDamage && source
    ? nativeCrownAmount(damage, source.percent)
    : damage * legacyFraction;
}

// Current direct spells store the exact rounded damage on each wave. Other
// effects and recordings use their historical modifier on the victim.
export function splashDamage(p: Projectile, target: Entity) {
  if ((p.style === "bowler" || p.style === "goblin-machine") && p.splash && target.kind === "tower") return p.towerDamage ?? p.damage;
  if (target.kind !== "tower" || (p.source !== 0 && p.style !== "rage-bottle")) return p.damage;
  return p.towerDamage ?? projectileCrownDamage(p.style, target, p.damage, p.towerDamageFraction ?? 0.3);
}
