import { splashDamage } from "./crown-damage";
import { COMBAT_STEP } from "./combat";
import type { Entity, Point, Projectile } from "./engine";
import { specialAttacks } from "./special-attacks";
import { touchesSegment } from "./projectile-contact";
import { logForShot, logHit, logOverlaps, rollingLog, rollingRange } from "./log-roll";

export interface DamagePacket {
  step: number;
  damage: number;
  phase: number;
  born: number;
  order: number;
  bypassHidden?: boolean;
}
export const impactSteps = (time: number) =>
  Math.max(1, Math.ceil((time - 1e-8) / COMBAT_STEP));

// Delayed volleys spend the entire final delay tick waiting to launch.
export const launchDelaySteps = (p: Projectile) =>
  p.delay && p.delay > 1e-8 ? impactSteps(p.delay) : 0;

// A homing shot can change direction, and these styles can produce a
// second leg. Keep them until the next decision can observe the actual path.
export function pendingAfter(p: Projectile, ticks: number) {
  return p.remaining > 0 && (!ticks || p.homing || p.style === "executioner" ||
    p.style === "log-launch" || impactSteps(p.remaining) + launchDelaySteps(p) > ticks);
}

function isRollingStyle(style: string) {
  return style === "log" || style === "bowler" || style === "executioner";
}

function isNonDamageStyle(style: string) {
  return (
    style === "miner-travel" ||
    style === "goblin-barrel"
  );
}

function collectOneProjectile(
  out: DamagePacket[],
  p: Projectile,
  order: number,
  offset: number,
  target: Entity,
  entities?: readonly Entity[],
  path?: readonly Point[],
): void {
  const style = p.style;
  if (
    p.team === target.team ||
    p.damage <= 0 ||
    (!p.air && target.air) ||
    p.remaining <= 0 ||
    isNonDamageStyle(style)
  )
    return;
  const rolling = p.arrowRadius !== undefined || (isRollingStyle(style) && !(style === "bowler" && p.splash));
  const logLaunch = style === "log-launch";
  // Reject static misses before constructing a rolling child or walking its
  // ticks. Keep the exact step test at rounded edges and for moving bodies.
  if (!path && (logLaunch || style === "log")) {
    const log = logForShot(p);
    if (logLaunch) {
      const range = rollingRange(p.team, p.ty, log.rollingRange);
      const end = p.ty + (p.team === "blue" ? -range : range);
      if (!logOverlaps(log, target, p.tx, p.ty, end, 1e-8)) return;
    } else if ((p.flight?.x ?? p.x) === p.tx && !p.homing &&
      !logOverlaps(log, target, p.x, p.flight?.y ?? p.y, p.ty, 1e-8)) return;
  }
  // Fast reject non-rolling single-target projectiles aimed at another entity.
  if (!rolling && !logLaunch && p.splash <= 0 && p.target !== target.id) return;

  const delay = launchDelaySteps(p);
  let locked: Entity | undefined;
  if (p.target === target.id) {
    locked = target;
  } else if (p.homing && entities) {
    const pid = p.target;
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (
        e.id === pid &&
        e.hp > 0 &&
        !(e.deploy <= 0 && e.burrow?.phase === "hidden")
      ) {
        locked = e;
        break;
      }
    }
  }
  if (
    p.homing &&
    p.target !== target.id &&
    (!entities || locked?.kind === "troop")
  )
    return;

  let endX = p.homing && locked ? locked.x : p.tx;
  let endY = p.homing && locked ? locked.y : p.ty;
  const duration =
    p.speed && p.flight
      ? Math.hypot(p.flight.x - endX, p.flight.y - endY) / p.speed
      : p.remaining;
  let arrival = impactSteps(duration);
  if (path && p.homing && p.target === target.id && p.speed && p.flight) {
    let px = p.flight.x;
    let py = p.flight.y;
    let arrived = false;
    const stepSpeed = p.speed * COMBAT_STEP;
    const baseStep = offset + delay - 1;
    const maxStep = path.length - offset - delay;
    for (let step = 1; step <= maxStep; step++) {
      const dest = path[baseStep + step];
      const ddx = dest.x - px;
      const ddy = dest.y - py;
      const gap = Math.hypot(ddx, ddy);
      const travel = gap < stepSpeed ? gap : stepSpeed;
      if (gap > 0) {
        px += (ddx / gap) * travel;
        py += (ddy / gap) * travel;
      }
      if ((gap - travel) / p.speed <= 1e-8) {
        arrival = step;
        endX = dest.x;
        endY = dest.y;
        arrived = true;
        break;
      }
    }
    if (!arrived) return;
  } else if (path && p.homing && p.target === target.id) {
    const dest = path[offset + delay + arrival - 1];
    if (dest) {
      endX = dest.x;
      endY = dest.y;
    }
  }

  if (logLaunch) {
    const child = rollingLog(p);
    if (child.remaining <= 0) return;
    const childOffset = offset + delay + arrival;
    const beforeLen = out.length;
    collectOneProjectile(
      out,
      child,
      order,
      childOffset,
      target,
      entities,
      path,
    );
    for (let i = beforeLen; i < out.length; i++) out[i].born = childOffset;
    return;
  }

  if (rolling) {
    const speed = p.speed!;
    if (!(speed > 0)) return;
    let px = p.flight ? p.flight.x : p.x;
    let py = p.flight ? p.flight.y : p.y;
    let destX = endX;
    let destY = endY;
    let returning = !!p.returning;
    let struck = false;
    const rollHits = p.rollHits;
    if (rollHits) {
      for (let i = 0; i < rollHits.length; i++) {
        if (rollHits[i] === target.id) {
          struck = true;
          break;
        }
      }
    }
    const axe = style === "executioner";
    // Only an axe with a return leg left can strike the same body twice.
    if (struck && (!axe || returning)) return;
    const hitRadius = (p.arrowRadius ?? specialAttacks()[axe ? "executioner" : "bowler"].radius) + target.radius;
    if (!path && style !== "log") {
      // Reject stationary misses before walking every tick. Pad the whole
      // segment for accumulated rounding, then use exact contacts below.
      const dx = destX - px, dy = destY - py;
      if (struck || !touchesSegment(px, py, dx, dy, dx * dx + dy * dy, target.x, target.y, hitRadius + 1e-8)) {
        if (!axe || returning) return;
        const rx = p.x - destX, ry = p.y - destY;
        if (!touchesSegment(destX, destY, rx, ry, rx * rx + ry * ry, target.x, target.y, hitRadius + 1e-8)) return;
      }
    }
    const totalDist =
      Math.hypot(px - destX, py - destY) +
      (axe && !returning ? Math.hypot(destX - p.x, destY - p.y) : 0);
    const limit = impactSteps(totalDist / speed) + 3;
    const stepSpeed = speed * COMBAT_STEP;

    const log = logForShot(p);
    // Native Logs stay in one column.
    if (style === "log" && px === destX) {
      if (struck) return;
      let y = py;
      const halfWidth = log.collisionHalfWidth + target.radius;
      const logRadius = log.collisionRadius;
      const targetRadius = target.radius;
      const baseStep = offset + delay - 1;
      for (let step = 1; step <= limit; step++) {
        if (path && baseStep + step >= path.length) break;
        const bx = path ? path[baseStep + step].x : target.x;
        const by = path ? path[baseStep + step].y : target.y;
        const diff = destY - y;
        const gap = diff < 0 ? -diff : diff;
        const travel = gap < stepSpeed ? gap : stepSpeed;
        const nextY = y + (diff > 0 ? travel : diff < 0 ? -travel : 0);
        const minY = y < nextY ? y : nextY;
        const maxY = y > nextY ? y : nextY;
        if (
          Math.abs(bx - p.x) < halfWidth &&
          by >= minY - logRadius - targetRadius &&
          by <= maxY + logRadius + targetRadius
        ) {
          out.push({
            step: step + delay + offset,
            damage: logHit(target, p.damage, p.towerDamage),
            phase: 1,
            born: 0,
            order,
          });
          return;
        }
        if ((gap - travel) / speed <= 1e-8) break;
        y = nextY;
      }
      return;
    }

    const logHalfWidth = log.collisionHalfWidth + target.radius;
    const logRadius = log.collisionRadius;
    const targetRadius = target.radius;
    const baseStep = offset + delay - 1;
    for (let step = 1; step <= limit; step++) {
      if (path && baseStep + step >= path.length) break;
      const bx = path ? path[baseStep + step].x : target.x;
      const by = path ? path[baseStep + step].y : target.y;
      const ddx = destX - px;
      const ddy = destY - py;
      const gap = Math.hypot(ddx, ddy);
      const travel = Math.min(gap, stepSpeed + (step === 1 ? p.muzzleTravel ?? 0 : 0));
      const nx = gap > 0 ? px + (ddx / gap) * travel : px;
      const ny = gap > 0 ? py + (ddy / gap) * travel : py;
      const dx = nx - px, dy = ny - py;
      const hit = !struck && (style === "log"
          ? Math.abs(bx - p.x) < logHalfWidth &&
            by >= (py < ny ? py : ny) - logRadius - targetRadius &&
            by <= (py > ny ? py : ny) + logRadius + targetRadius
          : touchesSegment(px, py, dx, dy, dx * dx + dy * dy, bx, by, hitRadius));
      if (hit) {
        out.push({
          step: step + delay + offset,
          damage:
            style === "log"
              ? logHit(target, p.damage, p.towerDamage)
              : p.damage,
          phase: 1,
          born: 0,
          order,
        });
        if (!axe || returning) return;
        struck = true;
      }
      px = nx;
      py = ny;
      if ((gap - travel) / speed <= 1e-8) {
        if (!axe || returning) break;
        returning = true;
        struck = false;
        destX = p.x;
        destY = p.y;
      }
    }
    return;
  }

  if (path && offset + delay + arrival > path.length) return;
  const bx = path ? path[offset + delay + arrival - 1].x : target.x;
  const by = path ? path[offset + delay + arrival - 1].y : target.y;
  if (
    p.splash > 0
      ? Math.hypot(endX - bx, endY - by) >= p.splash + target.radius
      : p.target !== target.id
  )
    return;
  out.push({
    step: arrival + delay + offset,
    ...(style === "rage-bottle" ? { bypassHidden: true } : {}),
    damage: p.splash > 0 ? splashDamage(p, target) : p.damage,
    phase: 1,
    born: 0,
    order,
  });
}

/** Damage from current projectiles against a fixed body or its supplied
 * per-step path. Homing shots aimed at another troop are omitted; inputs stay
 * untouched. Path positions are after areas and before projectile updates. */
export function projectileDamagePackets(
  target: Entity,
  projectiles: readonly Projectile[],
  entities?: readonly Entity[],
  path?: readonly Point[],
): DamagePacket[] {
  const len = projectiles.length;
  if (len === 0) return [];
  const out: DamagePacket[] = [];
  for (let i = 0; i < len; i++) {
    collectOneProjectile(out, projectiles[i], i, 0, target, entities, path);
  }
  return out;
}

export const damagePacketOrder = (a: DamagePacket, b: DamagePacket) =>
  a.step - b.step || a.phase - b.phase || a.born - b.born || a.order - b.order;
