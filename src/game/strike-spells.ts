import { nativeCrownAmount, projectileCrownDamage } from "./crown-damage";
import type { Entity } from "./engine";
import strike from "./apk-strike-settings.json" with { type: "json" };
import archived from "./lightning-data.json" with { type: "json" };
import { cardsForRules } from "./cards";
import { STRIKE_RULES } from "./match-pacing";

const lightning = {
  ...strike.cards.lightning,
  ...strike.lightning,
  strikeInterval: strike.lightning.interval,
  towerDamage: nativeCrownAmount(strike.cards.lightning.damage, strike.lightning.towerPercent),
};
const oldDamage = cardsForRules(STRIKE_RULES - 1).lightning.damage;
export const lightningRules = (version: number) => version >= STRIKE_RULES ? lightning : archived;
export function lightningDamage(target: Pick<Entity, "kind" | "nativeProjectileCrownDamage">, native: boolean | undefined) {
  if (native) return target.kind === "tower" ? lightning.towerDamage : lightning.damage;
  return projectileCrownDamage("lightning", target, oldDamage, archived.crownTowerDamageFraction);
}
