import defense from "./apk-defense-settings.json" with { type: "json" };
import { CURRENT_RULES, DEFENSE_RULES, SPECIAL_RULES } from "./match-pacing";
import special from "./apk-special-settings.json" with { type: "json" };
import tower from "./inferno-tower-data.json" with { type: "json" };
import dragon from "./inferno-dragon-data.json" with { type: "json" };
import { nativeAttackRate } from "./attack-clock";

export type InfernoCard = "inferno-tower" | "inferno-dragon";
export const infernoProfile = (card: InfernoCard) =>
  card === "inferno-tower" ? tower : dragon;

export interface InfernoClock {
  elapsed: number;
  hitTimer: number;
  stage: 0 | 1 | 2;
}

/** Eligible active lock only: targeting, initial load and interruptions remain
 * the caller's responsibility. The caller gates earlier recordings. */
export function advanceInfernoClock(
  card: InfernoCard,
  lock: InfernoClock,
  step: number,
  raged: boolean,
  slowed: boolean,
  version = CURRENT_RULES,
) {
  const delta = step * nativeAttackRate(raged, slowed, version);
  lock.elapsed += delta;
  const source = infernoProfile(card);
  const elapsed = lock.elapsed + 1e-8;
  lock.stage =
    elapsed >= source.stageDurations[0] + source.stageDurations[1]
      ? 2
      : elapsed >= source.stageDurations[0]
        ? 1
        : 0;
  lock.hitTimer -= delta;
}

// Scale once per ruleset. The three native stages round independently.
const towerDamage = tower.sourceDamage.map(damage => Math.round(damage * (1152 / 450)));
const oldDragonDamage = dragon.sourceDamage.map(damage => Math.round(damage * 1.1 ** 2));
export function infernoDamage(card: InfernoCard, stage: 0 | 1 | 2, version = CURRENT_RULES) {
  if (card === "inferno-tower") return (version >= DEFENSE_RULES ? defense.infernoStages : towerDamage)[stage];
  return (version >= SPECIAL_RULES ? special.infernoStages : oldDragonDamage)[stage];
}
