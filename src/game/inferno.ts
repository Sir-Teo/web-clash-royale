import defense from "./apk-defense-settings.json" with { type: "json" };
import { CURRENT_RULES, DEFENSE_RULES, SPECIAL_RULES } from "./match-pacing";
import special from "./apk-special-settings.json" with { type: "json" };
import tower from "./inferno-tower-data.json" with { type: "json" };
import dragon from "./inferno-dragon-data.json" with { type: "json" };

export type InfernoCard = "inferno-tower" | "inferno-dragon";
// Both packaged beams and archived recordings use equal stage lengths.
export const INFERNO_STAGE_SECONDS = special.infernoStageSeconds;

export interface InfernoClock {
  elapsed: number;
  hitTimer: number;
  stage: 0 | 1 | 2;
}

/** Advance an uninterrupted lock. Combat and prediction supply their exact
 * attack delta so legacy floating-point multiplication order is preserved. */
export function advanceInfernoClock(
  lock: InfernoClock,
  step: number,
  attackDelta: number,
  interval: number,
  version = CURRENT_RULES,
): boolean {
  // Before rules 23, speed effects changed pulse frequency only.
  lock.elapsed += version >= 23 ? attackDelta : step;
  const elapsed = version >= 23 ? lock.elapsed + 1e-8 : lock.elapsed;
  lock.stage = elapsed >= 2 * INFERNO_STAGE_SECONDS ? 2 : elapsed >= INFERNO_STAGE_SECONDS ? 1 : 0;
  lock.hitTimer -= attackDelta;
  if (lock.hitTimer > 1e-8) return false;
  lock.hitTimer += interval;
  return true;
}

// Scale once per ruleset. The three native stages round independently.
const towerDamage = tower.sourceDamage.map(damage => Math.round(damage * (1152 / 450)));
const oldDragonDamage = dragon.sourceDamage.map(damage => Math.round(damage * 1.1 ** 2));
export function infernoDamage(card: InfernoCard, stage: 0 | 1 | 2, version = CURRENT_RULES) {
  if (card === "inferno-tower") return (version >= DEFENSE_RULES ? defense.infernoStages : towerDamage)[stage];
  return (version >= SPECIAL_RULES ? special.infernoStages : oldDragonDamage)[stage];
}
