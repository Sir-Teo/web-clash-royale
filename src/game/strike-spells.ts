import { mirrorAmount } from "./mirror";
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
export const lightningRules = (version: number) => version >= STRIKE_RULES ? lightning : archived;
export function lightningDamage(target: Pick<Entity, "kind" | "nativeProjectileCrownDamage">, native: boolean | undefined, boosted = false) {
  if (boosted) {
    const damage = mirrorAmount(lightning.damage, true);
    return target.kind === "tower" ? nativeCrownAmount(damage, lightning.towerPercent) : damage;
  }
  if (native) return target.kind === "tower" ? lightning.towerDamage : lightning.damage;
  return projectileCrownDamage("lightning", target, cardsForRules(STRIKE_RULES - 1).lightning.damage, archived.crownTowerDamageFraction);
}
