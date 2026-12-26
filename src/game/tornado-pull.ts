import { poisonPulse, poisonRules, poisonSlowRemaining } from "./poison-clock";
import { advanceBanditRecovery, banditOrdinaryCommitted } from "./bandit-recovery";
import { attackReach, minimumAttackDistance } from "./attack-range";
import { attackClockDelta, attackClockRate } from "./attack-clock";
import { canPauseAttack, resumeAttackTarget } from "./attack-stun";
import { pendingAttackInRange } from "./pending-range";
import { beginSquadAttack, COMBAT_STEP, rageIncludes } from "./combat";
import { freezeTargetWasHit } from "./freeze";
import type { AreaEffect, Entity, Point } from "./engine";
import { proposedTornado, pullDue, tornadoRules } from "./tornado-clock";
import tornado from "./tornado-data.json" with { type: "json" };
import { rageForRules } from "./rage";
import { advanceAreaClock, fieldSlowDuration, stormDue } from "./area-clock";

const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** One native pull beat, using base movement speed and arena limits. */
export function tornadoPull(
  body: Point & { speed: number },
  center: Point,
  native = true,
  attraction?: number,
): Point | undefined {
  const dx = center.x - body.x,
    dy = center.y - body.y;
  const gap = Math.hypot(dx, dy);
  if (!(gap > 0.001)) return;
  const rules = native ? tornadoRules : tornado;
  const travel = Math.min(
    gap,
    body.speed * (attraction ?? rules.attractPercentage) * rules.areaHitInterval,
  );
  return {
    x: clamp(body.x + (dx / gap) * travel, 0.5, 17.5),
    y: clamp(body.y + (dy / gap) * travel, 0.6, 31.4),
  };
}

export interface WindupProjection {
  position: Point;
  cancelledStep?: number;
  releaseStep?: number;
  retarget?: Entity;
  squadAttack?: { damage: number; melee?: true };
}
export interface WindupFrame {
  position: Point;
  areaPositions: readonly Point[];
  boost: number;
  poisonSlow?: number;
  slow: number;
  stun: number;
}
export interface WindupHealthFrame {
  beforeAlive: boolean;
  beforeStun?: number;
  afterAlive: boolean;
  afterStun?: number;
  interrupt: boolean;
  slow: number;
}
export type WindupHealthEvaluator = (
  attacker: Entity,
  frames: readonly WindupFrame[],
  areas: readonly AreaEffect[],
  proposedIndex?: number,
) => readonly WindupHealthFrame[];

function canSeeStorm(body: Entity) {
  return !body.banner && !(body.deploy <= 0 && body.burrow?.phase === "hidden");
}

function controlHits(body: Entity, position: Point, area: AreaEffect) {
  if (area.card === "rage") {
    if (!rageIncludes(body, area)) return false;
  } else {
    if (area.card === "freeze") {
      const struck = freezeTargetWasHit(area, body.id);
      if (struck !== undefined) return struck;
    } else if (area.card !== "ice-golem") return false;
    if (area.team === body.team || body.dash) return false;
  }
  return distance(position, area) < area.radius + body.radius;
}

/** Read-only area movement and control clocks, also used to place every
 * possible Lightning target at its own position within each area update. */
export function projectAreaFrames(
  body: Entity,
  areas: readonly AreaEffect[],
  steps: number,
  advance?: (frame: WindupFrame) => Point,
  version?: number,
): WindupFrame[] {
  const rage = rageForRules(version);
  let position = { x: body.x, y: body.y };
  let boost = body.rage?.remaining ?? 0,
    slow = body.slow?.remaining ?? 0,
    stun = body.stun;
  let poisonSlow = poisonSlowRemaining(body);
  const canPull = body.kind === "troop" && !(body.deploy <= 0 && body.burrow?.phase === "hidden");
  // A stationary forecast has one position per area for the entire windup.
  // Keep all slots for damage forecasts, but tick only relevant control clocks.
  const fixed = !advance && !(canPull && areas.some(a =>
    a.card === "tornado" && a.team !== body.team && a.remaining > 0));
  const positions = fixed ? areas.map(() => position) : undefined;
  const clouds: AreaEffect[] = [];
  for (const area of areas) {
    if (fixed && (area.remaining <= 0 || !controlHits(body, position, area))) continue;
    clouds.push({ ...area });
  }
  if (positions && !clouds.length && !boost && !slow && !stun && !poisonSlow) {
    // Every read-only frame has the same position and no active clocks.
    const still = { position, areaPositions: positions, boost: 0, slow: 0, stun: 0 };
    return new Array<WindupFrame>(Math.max(0, Math.floor(steps))).fill(still);
  }
  const frames: WindupFrame[] = [];
  for (let step = 1; step <= steps; step++) {
    const areaPositions = positions ?? [];
    for (const cloud of clouds) {
      if (!fixed) areaPositions.push(position);
      if (cloud.remaining <= 0) continue;
      if (cloud.stackingPoison && cloud.team !== body.team) {
        if (poisonPulse(cloud, cloud.duration - cloud.remaining) &&
            distance(position, cloud) < cloud.radius + body.radius)
          poisonSlow = poisonRules.buffDuration;
      } else if (cloud.card === "ice-golem") {
        if ((!cloud.storm || (stormDue(cloud.duration-cloud.remaining,"slow") && canSeeStorm(body))) &&
            (fixed || controlHits(body, position, cloud)))
          slow = Math.max(slow, fieldSlowDuration(cloud));
      } else if (cloud.card === "freeze") {
        const hit = fixed || controlHits(body, position, cloud);
        if (!fixed && cloud.freezeOnCast && !cloud.struck) cloud.struck = hit ? [body.id] : [];
        if (hit) stun = Math.max(stun, COMBAT_STEP * 2);
      } else if (cloud.card === "rage" && cloud.duration - cloud.remaining + 1e-8 >= (cloud.hitAt ?? 0)) {
        cloud.hitAt = (cloud.hitAt ?? 0) + rage.areaHitInterval;
        if (fixed || controlHits(body, position, cloud))
          boost = Math.max(boost, Math.min(rage.buffDuration, cloud.remaining));
      } else if (cloud.card === "tornado" && pullDue(cloud, cloud.duration - cloud.remaining)) {
        if (canPull && cloud.team !== body.team && distance(position, cloud) < cloud.radius + body.radius)
          position = tornadoPull({ ...position, speed: body.speed }, cloud, !!cloud.nativeTornado, cloud.wind?.attraction) ?? position;
      }
      advanceAreaClock(cloud);
    }
    boost = Math.max(0, boost - COMBAT_STEP);
    slow = Math.max(0, slow - COMBAT_STEP);
    stun = Math.max(0, stun - COMBAT_STEP);
    const frame: WindupFrame = { position, areaPositions, boost, slow, stun };
    if (poisonSlow > 0) {
      poisonSlow = Math.max(0, poisonSlow - COMBAT_STEP);
      frame.poisonSlow = poisonSlow;
    }
    if (advance) frame.position = position = advance(frame);
    frames.push(frame);
  }
  return frames;
}

/** Areas that can change an existing attack, in their original update order. */
export function currentAttackAreas(
  target: Entity,
  areas: readonly AreaEffect[],
  proposed?: Point,
  version?: number,
): AreaEffect[] {
  const clouds = areas.filter(
    (a) =>
      a.remaining > 0 &&
      [
        "tornado",
        "rage",
        "ice-golem",
        "freeze",
        "poison",
        "heal",
        "lightning",
      ].includes(a.card),
  );
  if (proposed) clouds.push(proposedTornado(target.team, proposed, version));
  return clouds;
}

/** The same control clocks also retain the release position of an attack
 * that survives a pull, so its projectile flight can be recomputed. */
export function projectTornadoWindup(
  attacker: Entity,
  target: Entity,
  areas: readonly AreaEffect[],
  proposed?: Point,
  health?: WindupHealthEvaluator,
  candidates?: readonly Entity[],
  version?: number,
): WindupProjection {
  if (!attacker.pendingAttack) return { position: { x: attacker.x, y: attacker.y } };
  const clouds = currentAttackAreas(target, areas, proposed, version);
  const remaining = attacker.pendingAttack.remaining;
  const limit = health && !attacker.pendingAttack.recovery
    ? Math.min(
        60,
        Math.max(
          1,
          Math.ceil(
            (remaining + 1e-8) / (COMBAT_STEP * attackClockRate(attacker, false, true, version)),
          ),
        ),
      )
    : 60;
  const project = (steps: number) => {
    const frames = projectAreaFrames(attacker, clouds, steps, undefined, version);
    return resolveWindup(
      attacker,
      target,
      frames,
      health?.(attacker, frames, clouds, proposed ? clouds.length - 1 : undefined),
      candidates,
      version,
    );
  };
  const forecast = project(limit);
  return limit < 60 && canPauseAttack(attacker) &&
    forecast.releaseStep === undefined && forecast.cancelledStep === undefined
    ? project(60) : forecast;
}

/** Resolve only the current windup against prepared control and health frames. */
export function resolveWindup(
  attacker: Entity,
  initialTarget: Entity,
  frames: readonly WindupFrame[],
  statuses?: readonly WindupHealthFrame[],
  candidates: readonly Entity[] = [initialTarget],
  version?: number,
): WindupProjection {
  let position = { x: attacker.x, y: attacker.y };
  if (!attacker.pendingAttack) return { position };
  const canPause = canPauseAttack(attacker);
  let target = initialTarget, paused = !!attacker.attackPausedByStun, impactStun = 0;
  let remaining = attacker.pendingAttack.remaining;
  let squadAttack: WindupProjection["squadAttack"];
  const recovery = attacker.pendingAttack.recovery ? { ...attacker.pendingAttack.recovery } : undefined;
  let shotSlow = 0;
  const projected = attacker.nativePendingRange
    ? { ...attacker, pendingAttack: { ...attacker.pendingAttack } } : undefined;
  for (const [index, frame] of frames.entries()) {
    const step = index + 1,
      status = statuses?.[index];
    position = frame.position;
    if (projected) {
      projected.x = position.x;
      projected.y = position.y;
      projected.pendingAttack.target = target.id;
      projected.pendingAttack.remaining = remaining;
    }
    shotSlow = Math.max(0, shotSlow - COMBAT_STEP);
    impactStun = Math.max(0, Math.max(impactStun, status?.beforeStun ?? 0) - COMBAT_STEP);
    if ((status && !status.beforeAlive) ||
        (!canPause && (frame.stun > 0 || status?.beforeStun)))
      return { position, cancelledStep: step };
    if (canPause && (frame.stun > 0 || impactStun > 0)) paused = true;
    else {
      if (paused) {
        const fresh = resumeAttackTarget(projected ?? { ...attacker, ...position }, candidates);
        if (!fresh) return { position, cancelledStep: step };
        if (fresh.id !== target.id && attacker.squadSlot !== undefined) {
          const actor = projected ?? { ...attacker, ...position };
          squadAttack = { damage: beginSquadAttack(actor, fresh), melee: actor.melee };
        }
        target = fresh;
        paused = false;
      }
      if (
        (!(attacker.nativeBanditTransitions && banditOrdinaryCommitted(recovery)) &&
          (projected ? !pendingAttackInRange(projected, target) :
            distance(position, target) > attackReach(attacker, target))) ||
        (attacker.minimumRange !== undefined &&
          distance(position, target) < minimumAttackDistance(attacker, target))
      )
        return { position, cancelledStep: step };
      const delta = attackClockDelta(attacker, COMBAT_STEP, frame.boost >= 1e-8,
        Math.max(frame.slow, shotSlow) >= 1e-8, version);
      remaining -= delta;
      const released = recovery ? advanceBanditRecovery(recovery, COMBAT_STEP, delta / COMBAT_STEP) : remaining <= 1e-8;
      if (released) {
        const result: WindupProjection = { position, releaseStep: step };
        if (target !== initialTarget) result.retarget = target;
        if (squadAttack) result.squadAttack = squadAttack;
        return result;
      }
    }
    if (status && (!status.afterAlive || status.interrupt || (!canPause && status.afterStun)))
      return { position, cancelledStep: step };
    impactStun = Math.max(impactStun, status?.afterStun ?? 0);
    shotSlow = Math.max(shotSlow, status?.slow ?? 0);
  }
  return { position };
}
