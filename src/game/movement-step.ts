import type { Entity, Point } from "./engine";
import { COMBAT_STEP, CHARGE_RULES, COMBAT_FIX_RULES, CURRENT_RULES, RIVER_JUMP_RULES } from "./match-pacing";
import { bridgeCenter, canJumpRiver, needsBridge, NORTH_BANK, overWater, riverJump, SOUTH_BANK } from "./river";
import effects from "./apk-card-effects.json" with { type: "json" };
import motion from "./apk-movement-settings.json" with { type: "json" };

export type MovingBody = Pick<Entity, "x" | "y" | "air" | "card" | "speed" | "move" | "chargeDistance" | "jumpGoal">;
type Charger = Pick<MovingBody, "card" | "move" | "chargeDistance">;
const archived = {
  prince: { range: 2.5, multiplier: 2 },
  "dark-prince": { range: 2.5, multiplier: 2 },
  "battle-ram": { range: 3, multiplier: 2 },
};

export const recruitCharge = { range: effects.charge.OverrideChargeRange / 100, multiplier: effects.charge.ChargeSpeedMultiplier / 100 };

export function chargeProfile(card: Entity["card"], version = CURRENT_RULES) {
  if (card === "royal-recruits" && version >= COMBAT_FIX_RULES) return recruitCharge;
  if (card === "ram-rider") return { range: 2.5, multiplier: 2 };
  if (card === "prince" || card === "dark-prince" || card === "battle-ram")
    return (version >= CHARGE_RULES ? motion : archived)[card];
}

export const chargeRange = (card: Entity["card"], version = CURRENT_RULES) =>
  chargeProfile(card, version)?.range ?? Infinity;

// Before rules 17, movement and artwork used a strict timer comparison.
// Attacks used an inclusive comparison even in those recordings.
export const timerLimit = (card: Entity["card"]) => card === "prince" ? 2.3 : chargeRange(card, 16);

export function chargeProgress(e: Charger, version = CURRENT_RULES): number {
  return e.chargeDistance === undefined
    ? e.move / timerLimit(e.card)
    : e.chargeDistance / chargeRange(e.card, version);
}

export function isCharging(e: Charger, version = CURRENT_RULES): boolean {
  return e.chargeDistance === undefined
    ? e.move > timerLimit(e.card)
    : e.chargeDistance >= chargeRange(e.card, version);
}

/** Pure movement math for the simulation, AI and unmodified peer predictions. */
export function advancePosition(e: MovingBody, target: Point, speed = e.speed, version = CURRENT_RULES) {
  const goal = e.jumpGoal ?? target;
  let x = goal.x,
    y = goal.y;
  const oldX = e.x,
    oldY = e.y;
  const bridge = needsBridge(e, y, version);
  if (bridge) {
    x = bridgeCenter(oldX);
    y = y < oldY ? (oldY > SOUTH_BANK ? 17.15 : 14.6) : oldY < NORTH_BANK ? 14.85 : 17.4;
  }
  const dx = x - oldX,
    dy = y - oldY;
  // Stationary bodies still accumulate movement time and can be clamped
  // after displacement. Avoid a square root for their ordinary zero step.
  let d = 0;
  if (speed === 0) {
    const d2 = dx * dx + dy * dy;
    if (d2 < 0.001 * 0.001 * (1 - 1e-9)) return;
    if (d2 <= 0.001 * 0.001 * (1 + 1e-9) && Math.hypot(dx, dy) < 0.001) return;
  } else {
    d = dx === 0 ? Math.abs(dy) : dy === 0 ? Math.abs(dx) : Math.hypot(dx, dy);
    if (d < 0.001) return;
  }
  const charge = e.chargeDistance === undefined ? undefined : e.card === "royal-recruits"
    ? recruitCharge
    : chargeProfile(e.card, version);
  // Inside the river band the only ground bodies exempt from bridge
  // routing are jumpers. Keep status multipliers but don't double the leap
  // speed for a charge. Distance still accumulates toward the next hit.
  if (!bridge && !e.air && version >= RIVER_JUMP_RULES &&
      overWater(oldX, oldY) && e.speed > 0) {
    speed = riverJump.speed * (speed / e.speed);
  } else if (charge) {
    if (e.chargeDistance! >= charge.range) speed *= charge.multiplier;
  } else if (e.move > 2.3 && e.move > timerLimit(e.card)) {
    speed *= e.card === "prince" ? 1.8 : 2;
  }
  const move = Math.min(d, speed * COMBAT_STEP);
  const nx = d === 0 ? oldX : oldX + (dx / d) * move;
  const ny = d === 0 ? oldY : oldY + (dy / d) * move;
  e.x = nx < 0.5 ? 0.5 : nx > 17.5 ? 17.5 : nx;
  e.y = ny < 0.6 ? 0.6 : ny > 31.4 ? 31.4 : ny;
  if (e.jumpGoal) {
    if (e.y <= NORTH_BANK || e.y >= SOUTH_BANK) e.jumpGoal = undefined;
  } else if (!e.air && version >= RIVER_JUMP_RULES && overWater(e.x, e.y) &&
             canJumpRiver(e.card, version)) {
    // Project beyond the bank so the final step keeps its full speed.
    // Limit lateral travel when chasing another rider across the river.
    const bank = dy < 0 ? NORTH_BANK - 0.25 : SOUTH_BANK + 0.25;
    const slope = Math.max(-1, Math.min(1, dx / Math.max(0.001, Math.abs(dy))));
    e.jumpGoal = { x: e.x + slope * Math.abs(bank - e.y), y: bank };
  }
  e.move += COMBAT_STEP;
  if (e.chargeDistance !== undefined) {
    const range = charge?.range ?? Infinity;
    const distance = e.chargeDistance +
      (e.x === oldX && e.y === oldY ? 0 : Math.hypot(e.x - oldX, e.y - oldY));
    // Keep travel beyond readiness so coalesced frames can locate the crossing.
    e.chargeDistance = Math.abs(distance - range) < 1e-8 ? range : distance;
  }
}
