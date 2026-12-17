import type { Entity, Point } from "./engine";
import { advancePosition, type MovingBody } from "./movement-step";
import { rageForRules } from "./rage";
import iceWizard from "./ice-wizard-data.json" with { type: "json" };

/** Apply status effects before the shared movement and charge step. */
export function advanceMovement(e: MovingBody & Pick<Entity, "rage" | "slow">, target: Point, version?: number) {
  let speed = e.speed;
  if (e.rage) speed *= rageForRules(version).speedMultiplier;
  if (e.slow) speed *= iceWizard.speedMultiplier;
  advancePosition(e, target, speed, version);
}
