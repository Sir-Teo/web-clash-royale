import type { Entity, Point } from "./engine";
import { COMBAT_STEP } from "./combat";
import rage from "./rage-data.json" with { type: "json" };
import iceWizard from "./ice-wizard-data.json" with { type: "json" };
import { chargeRange, chargeSpeedMultiplier } from "./charge";

const RAGE_SPEED = rage.speedMultiplier;
const SLOW_SPEED = iceWizard.speedMultiplier;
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
    dy = y - oldY;
  let speed = e.speed;
  if (speed === 0) {
    const d2 = dx * dx + dy * dy;
    if (d2 < 0.001 * 0.001 * (1 - 1e-9)) return;
    if (d2 <= 0.001 * 0.001 * (1 + 1e-9) && Math.hypot(dx, dy) < 0.001) return;
    e.x = oldX < 0.5 ? 0.5 : oldX > 17.5 ? 17.5 : oldX;
    e.y = oldY < 0.6 ? 0.6 : oldY > 31.4 ? 31.4 : oldY;
    e.move += COMBAT_STEP;
    if (e.chargeDistance !== undefined) {
      const range = chargeRange(e.card);
      const distance =
        e.chargeDistance +
        (e.x === oldX && e.y === oldY ? 0 : Math.hypot(e.x - oldX, e.y - oldY));
      e.chargeDistance = Math.abs(distance - range) < 1e-8 ? range : distance;
    }
    return;
  }
  const d =
    dx === 0 ? (dy < 0 ? -dy : dy) : dy === 0 ? (dx < 0 ? -dx : dx) : Math.hypot(dx, dy);
  if (d < 0.001) return;
  if (e.rage) speed *= RAGE_SPEED;
  if (e.slow) speed *= SLOW_SPEED;
  if (
    e.chargeDistance !== undefined
      ? e.chargeDistance >= 2.5
      : e.move > 2.3 &&
        (e.card === "prince" ||
          e.card === "dark-prince" ||
          e.card === "battle-ram")
  )
    speed *= chargeSpeedMultiplier(e);
  const step = speed * COMBAT_STEP;
  const move = d < step ? d : step;
  const nx = oldX + (dx / d) * move;
  const ny = oldY + (dy / d) * move;
  e.x = nx < 0.5 ? 0.5 : nx > 17.5 ? 17.5 : nx;
  e.y = ny < 0.6 ? 0.6 : ny > 31.4 ? 31.4 : ny;
  e.move += COMBAT_STEP;
  if (e.chargeDistance !== undefined) {
    const range = chargeRange(e.card);
    const distance = e.chargeDistance + Math.hypot(e.x - oldX, e.y - oldY);
    // Keep travel beyond readiness so coalesced frames can locate the crossing.
    e.chargeDistance = Math.abs(distance - range) < 1e-8 ? range : distance;
  }
}
