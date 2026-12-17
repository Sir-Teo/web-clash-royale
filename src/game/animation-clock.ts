import { poisonRules } from "./poison-clock";
import type { Entity } from "./engine";
import { COMBAT_STEP } from "./combat";
import { rageForRules } from "./rage";
import iceWizard from "./ice-wizard-data.json" with { type: "json" };

/** Presentation only: preserve phase when a troop's movement or control rate changes. */
export function advanceAnimationClock(entity: Entity, matchTime: number, version?: number) {
  // Combat subtracts this step from stun before deciding whether it can act.
  const stopped = Math.max(0, entity.stun - COMBAT_STEP) > 0;
  if (
    entity.kind !== "troop" ||
    (!entity.rage &&
      !entity.slow &&
      entity.poison?.source === undefined &&
      !stopped &&
      entity.animationTime === undefined)
  )
    return;
  // Deployment keeps real time; its authored filters have independent clocks.
  const rate =
    entity.deploy > 0
      ? 1
      : stopped
        ? 0
        : (entity.rage ? rageForRules(version).speedMultiplier : 1) *
          (entity.slow ? iceWizard.speedMultiplier : 1) *
          (entity.move > 0 && entity.poison?.source !== undefined ? poisonRules.speedMultiplier : 1);
  entity.animationTime =
    (entity.animationTime ?? matchTime - COMBAT_STEP) + COMBAT_STEP * rate;
}
