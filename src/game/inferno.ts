import effects from "./apk-card-effects.json" with { type: "json" };
import defense from "./apk-defense-settings.json" with { type: "json" };
import { CARD_EFFECT_RULES, COMBAT_STEP, CURRENT_RULES, DEFENSE_RULES, SPECIAL_RULES } from "./match-pacing";
import special from "./apk-special-settings.json" with { type: "json" };
import tower from "./inferno-tower-data.json" with { type: "json" };
import dragon from "./inferno-dragon-data.json" with { type: "json" };

export type InfernoCard = "inferno-tower" | "inferno-dragon";
// Both packaged beams and archived recordings use equal stage lengths.
export const INFERNO_STAGE_SECONDS = special.infernoStageSeconds;

// The tank stores completed hits, independently of each target's visual clock.
export const tankDuration = effects.tank.DefaultValue / 1000;
// Add whole ticks before converting to seconds. Adding 7 to the elapsed
// time can otherwise grant one extra charged hit on the exact expiry tick.
const tankTicks = Math.ceil(tankDuration / COMBAT_STEP);
export const tankDeadline = (tick: number) => (tick + tankTicks) * COMBAT_STEP;
export const tankDamage = effects.beamDamage.map(base => Math.floor(base * 256 / 100));
export const tankThresholds = effects.beamThresholds;
export function tankStage(hits: number) {
  let stage = 0;
  while (stage < tankThresholds.length && hits >= tankThresholds[stage]) stage++;
  return stage;
}
export function retainedHits(hits: number | undefined, until: number | undefined, now: number) {
  return until !== undefined && until > now ? hits ?? 0 : 0;
}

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
export function beamStages(card: InfernoCard, evolved: boolean, version = CURRENT_RULES) {
  if (card === "inferno-dragon" && evolved && version >= CARD_EFFECT_RULES) return tankDamage;
  return ([0, 1, 2] as const).map(stage => infernoDamage(card, stage, version));
}

export function infernoDamage(card: InfernoCard, stage: 0 | 1 | 2, version = CURRENT_RULES) {
  if (card === "inferno-tower") return (version >= DEFENSE_RULES ? defense.infernoStages : towerDamage)[stage];
  return (version >= SPECIAL_RULES ? special.infernoStages : oldDragonDamage)[stage];
}
