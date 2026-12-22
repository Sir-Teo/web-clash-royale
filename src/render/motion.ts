import type { Projectile } from "../game/engine";
import { COMBAT_STEP } from "../game/match-pacing";

/** Friendly battles send a snapshot every other tick. Allow one late arrival. */
export const MAX_LEAD = COMBAT_STEP * 3;
// A long stall or a seek says nothing about the current speed.
const MAX_GAP_TICKS = 8;

/** Velocity of a body between simulation ticks, observed by the renderer. */
export interface Motion {
  tick: number;
  x: number;
  y: number;
  /** Latest measured speed in tiles per second. */
  rawX: number;
  rawY: number;
  /** Speed shared by the last two measurements. */
  vx: number;
  vy: number;
  /** Last direction of travel, kept after a stop. */
  headingX: number;
  headingY: number;
}

export function startMotion(tick: number, x: number, y: number): Motion {
  return { tick, x, y, rawX: 0, rawY: 0, vx: 0, vy: 0, headingX: 0, headingY: 0 };
}

/** What a body did on its last drawn step. */
export interface Stride {
  moving: boolean;
  dx: number;
  dz: number;
}

/** A seek rebuilds every body. Start from the step it arrived with, if known. */
export function startStride(step?: { x: number; y: number }): Stride {
  const dx = step?.x ?? 0, dz = step?.y ?? 0;
  return { moving: Math.abs(dx) + Math.abs(dz) > 0.002, dx, dz };
}

/** A pause redraws without advancing, so every body looks still. Repeat the
 * last step to keep a walking troop on its walk. */
export function trackStride(
  s: Stride,
  dt: number,
  dx: number,
  dz: number,
  settling: boolean,
) {
  if (!(dt > 0)) return;
  s.dx = dx;
  s.dz = dz;
  // Slow motion covers less ground per frame. A fixed distance would stop the
  // walk of a troop that is slowed and poisoned at quarter speed.
  s.moving = Math.abs(dx) + Math.abs(dz) > Math.min(0.002, 0.12 * dt) && !settling;
}

const steady = (a: number, b: number) =>
  a * b <= 0 ? 0 : Math.abs(a) < Math.abs(b) ? a : b;

/** Knockback, warps and crowd jostling change abruptly from one tick to the
 * next. Only the part of the speed seen twice in a row carries a body forward. */
export function trackMotion(m: Motion, tick: number, x: number, y: number) {
  const ticks = tick - m.tick;
  if (ticks === 0) return;
  let rawX = 0, rawY = 0;
  if (ticks > 0 && ticks <= MAX_GAP_TICKS) {
    rawX = (x - m.x) / (ticks * COMBAT_STEP);
    rawY = (y - m.y) / (ticks * COMBAT_STEP);
  }
  m.vx = steady(m.rawX, rawX);
  m.vy = steady(m.rawY, rawY);
  m.rawX = rawX;
  m.rawY = rawY;
  if (rawX || rawY) {
    m.headingX = rawX;
    m.headingY = rawY;
  }
  m.tick = tick;
  m.x = x;
  m.y = y;
}

/** Advance a shot past its last tick with the simulation's own flight rule. */
export function leadFlight(
  p: Projectile,
  lead: number,
  out: { x: number; y: number },
) {
  const flight = p.flight!;
  out.x = flight.x;
  out.y = flight.y;
  if (!(lead > 0)) return out;
  if (p.speed) {
    const dx = p.tx - flight.x, dy = p.ty - flight.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 0) {
      const travel = Math.min(distance,
        p.speed * lead + (p.muzzleTravel ?? 0) * Math.min(1, lead / COMBAT_STEP));
      out.x += (dx / distance) * travel;
      out.y += (dy / distance) * travel;
    }
  } else {
    const progress = Math.min(1, ((p.elapsed ?? 0) + lead) / p.duration);
    out.x = p.x + (p.tx - p.x) * progress;
    out.y = p.y + (p.ty - p.y) * progress;
  }
  return out;
}

/** Estimate how far a friendly battle has run past its latest snapshot. */
export class SnapshotClock {
  private tick = -1;
  private time = 0;

  reset() {
    this.tick = -1;
  }

  lead(tick: number, elapsed: number) {
    const base = tick * COMBAT_STEP;
    this.time += Math.max(0, elapsed);
    if (tick !== this.tick) {
      const late = this.time - base;
      // Follow the promptest arrivals. Ease back after a delayed snapshot
      // instead of moving every shot by the network jitter.
      this.time = this.tick < 0 || tick < this.tick || late < 0 || late > 0.25
        ? base : this.time - late * 0.1;
      this.tick = tick;
    }
    // Do not bank a long gap, or the clock would run ahead after it.
    this.time = Math.min(this.time, base + MAX_LEAD);
    return this.time - base;
  }
}
