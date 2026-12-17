import { cardsForRules } from "./cards";
import { POISON_RULES } from "./match-pacing";
import { poisonRules } from "./poison-clock";
import { nativeCrownAmount } from "./crown-damage";
import type { Entity } from "./engine";
import poison from "./poison-data.json" with { type: "json" };

/** The victim's policy keeps live ticks and every forecast on its host rules. */
export function poisonTickDamage(
  target: Pick<Entity, "kind" | "nativeBuffCrownDamage">,
  stacking: boolean,
) {
  if (stacking) return target.kind === "tower" ? poisonRules.towerDamage : poisonRules.damage;
  const damage = cardsForRules(POISON_RULES - 1).poison.damage;
  if (target.kind !== "tower") return damage;
  return target.nativeBuffCrownDamage
    ? nativeCrownAmount(damage, poison.crownTowerDamagePercent)
    : damage * poison.crownTowerDamageFraction;
}
