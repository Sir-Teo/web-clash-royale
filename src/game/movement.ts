import { poisonRules } from "./poison-clock";
import type { Entity, Point } from "./engine";
import { advancePosition, type MovingBody } from "./movement-step";
import { rageForRules } from "./rage";

/** Apply status effects before the shared movement and charge step. */
export function advanceMovement(
  e: MovingBody & Pick<Entity, "rage" | "slow" | "poison">,
  target: Point,
  version?: number,
  poisoned = e.poison?.source !== undefined,
  multiplier = 1,
) {
  let speed = e.speed * multiplier;
  if (e.rage) speed *= rageForRules(version).speedMultiplier;
  if (e.slow) speed *= rageForRules(version).slowMultiplier;
  if (poisoned) speed *= poisonRules.speedMultiplier;
  advancePosition(e, target, speed, version);
}
