import type { Entity, Point } from "./engine";
import { COMBAT_STEP } from "./combat";
import rage from "./rage-data.json" with { type: "json" };
import iceWizard from "./ice-wizard-data.json" with { type: "json" };
import { chargeRange, chargeSpeedMultiplier } from "./charge";

const RAGE_SPEED = rage.speedMultiplier;
const SLOW_SPEED = iceWizard.speedMultiplier;
const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));
type MovingBody = Pick<
  Entity,
  "x" | "y" | "air" | "card" | "speed" | "rage" | "slow" | "move" | "chargeDistance"
>;

/** One native movement step, including bridge routing and charge speed. */
export function advanceMovement(e: MovingBody, target: Point) {
  let x = target.x,
    y = target.y;
  const oldX = e.x,
    oldY = e.y;
  if (
    !e.air &&
    e.card !== "hog-rider" &&
    ((oldY < 14.8 && y > 16) ||
      (oldY > 17.2 && y < 16) ||
      (oldY >= 14.8 && oldY <= 17.2))
  ) {
    x = oldX < 9 ? 4 : 14;
    y = y < oldY ? (oldY > 17.2 ? 17.15 : 14.6) : oldY < 14.8 ? 14.85 : 17.4;
  }
  const dx = x - oldX,
    dy = y - oldY,
    d = Math.hypot(dx, dy);
  if (d < 0.001) return;
  let speed = e.speed;
  if (e.rage) speed *= RAGE_SPEED;
  if (e.slow) speed *= SLOW_SPEED;
  if (
    e.chargeDistance !== undefined ||
    e.card === "prince" ||
    e.card === "dark-prince" ||
    e.card === "battle-ram"
  )
    speed *= chargeSpeedMultiplier(e);
  const move = Math.min(d, speed * COMBAT_STEP);
  e.x = clamp(oldX + (dx / d) * move, 0.5, 17.5);
  e.y = clamp(oldY + (dy / d) * move, 0.6, 31.4);
  e.move += COMBAT_STEP;
  if (e.chargeDistance !== undefined) {
    const range = chargeRange(e.card);
    const distance = e.chargeDistance + Math.hypot(e.x - oldX, e.y - oldY);
    // Keep travel beyond readiness so coalesced frames can locate the crossing.
    e.chargeDistance = Math.abs(distance - range) < 1e-8 ? range : distance;
  }
}
