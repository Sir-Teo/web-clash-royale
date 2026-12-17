import { poisonRules, poisonSlowRemaining } from "./poison-clock";
import { distantTarget } from "./distant-targets";
import { attackRadius, attackReach } from "./attack-range";
import { comparePrimaryTargets } from "./primary-score";
import { primaryCandidateVisible } from "./primary-geometry";
import { CARD_MAP, type CardId } from "./cards";
import { attackWindup, combatTraits } from "./combat";
import { freezeTargetWasHit } from "./freeze";
import { deploymentRadius, deploymentTime } from "./deployment";
import type { AreaEffect, Entity, Point, Team } from "./engine";
import { COMBAT_STEP, CURRENT_RULES, RIVER_JUMP_RULES } from "./match-pacing";
import { bridgeCenter, needsBridge, NORTH_BANK, onBridge, SOUTH_BANK } from "./river";
import { advancePosition, chargeProfile, type MovingBody } from "./movement-step";
import { rageForRules } from "./rage";

const battleRam = chargeProfile("battle-ram")!;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Lead a moving building-seeker through the defender's deployment and windup. */
export function meleeInterceptTarget(
  card: CardId,
  team: Team,
  threat: Entity,
  entities: readonly Entity[],
  legal: (point: Point) => boolean,
  areas: readonly AreaEffect[] = [],
  travelTime = 0,
  version?: number,
): Point | undefined {
  return prepareMeleeIntercept(card, team, threat, entities, legal, areas, version)?.(travelTime);
}

/** Resolve the lane and speed changes once for all possible tunnel durations.
 * Use the returned function only during this decision, before combat advances. */
export function prepareMeleeIntercept(
  card: CardId,
  team: Team,
  threat: Entity,
  entities: readonly Entity[],
  legal: (point: Point) => boolean,
  areas: readonly AreaEffect[],
  version = CURRENT_RULES,
) {
  const candidate = CARD_MAP[card],
    traits = combatTraits({ card }, version);
  if (
    candidate.kind !== "troop" ||
    candidate.buildingsOnly ||
    traits.projectile ||
    threat.team === team ||
    threat.kind !== "troop" ||
    threat.card === "tower" ||
    !CARD_MAP[threat.card].buildingsOnly ||
    !threat.active ||
    threat.hp <= 0 ||
    threat.speed <= 0 ||
    (threat.air && !candidate.hitsAir)
  )
    return;
  const closest = (a: Entity, b: Entity) =>
    distance(threat, a) - a.radius - (distance(threat, b) - b.radius) ||
    a.id - b.id;
  let target: Entity | undefined;
  let fallback: Entity | undefined;
  for (const e of entities) {
    if (e.team !== team || e.hp <= 0 || e.kind === "troop" ||
        (e.deploy <= 0 && e.burrow?.phase === "hidden")) continue;
    if (!threat.jumpGoal && e.id === threat.target && distance(threat, e) <= attackReach(threat, e)) return;
    if (primaryCandidateVisible(threat, e)) {
      if (!target || (threat.nativePrimaryScore
        ? comparePrimaryTargets(threat, e, target)
        : closest(e, target)) < 0) target = e;
    } else if (!threat.nativeDistantTargets && !target && (!fallback || closest(e, fallback) < 0)) {
      fallback = e;
    }
  }
  target ??= threat.nativeDistantTargets ? distantTarget(threat, entities) : fallback;
  if (!target || target.hp <= 0) return;
  const gap = distance(threat, target);
  if (!gap || (!threat.jumpGoal && gap <= attackReach(threat, target))) return;
  if (needsBridge(threat, target.y, version)) return;
  const deploy = deploymentTime(card);
  const windup = attackWindup(candidate.interval, traits);
  // Deployment and stun count down together.
  let wait = Math.max(0, threat.deploy, threat.stun);
  for (const area of areas) {
    if (area.card === "freeze" && area.team !== threat.team && area.remaining > wait &&
        (freezeTargetWasHit(area, threat.id) ??
          distance(area, threat) < area.radius + threat.radius)) wait = area.remaining;
  }
  const rage = rageForRules(version);
  const rageUntil = Math.max(0, (threat.rage?.remaining ?? 0) - wait);
  const slowUntil = Math.max(0, (threat.slow?.remaining ?? 0) - wait);
  const poisonedUntil = Math.max(0, poisonSlowRemaining(threat) - wait);
  const distanceCharge = threat.card === "battle-ram" &&
    threat.chargeDistance !== undefined;
  const chargeAt = threat.card === "battle-ram" && !distanceCharge
    ? Math.max(0, battleRam.range - threat.move) : Infinity;
  const boundaries = [rageUntil, slowUntil, poisonedUntil, chargeAt]
    .filter(time => time > 0 && Number.isFinite(time)).sort((a, b) => a - b);
  const limit = Math.max(0, gap - threat.range - target.radius - attackRadius(threat));
  const dx = (target.x - threat.x) / gap, dy = (target.y - threat.y) / gap;
  const radius = deploymentRadius(card);
  const side = Math.min(
    0.75,
    (candidate.range + threat.radius + attackRadius({ radius, rangeRadiusFactor: threat.rangeRadiusFactor })) / 2,
  );
  const offsets = [0, -side, side];
  // Only off-bridge Hog routes need a changing heading or jump speed. Keep
  // one scratch mover and extend its path as Miner probes later arrival ticks.
  const crosses = version >= RIVER_JUMP_RULES && threat.card === "hog-rider" &&
    (threat.jumpGoal || (Math.min(threat.y, target.y) < SOUTH_BANK &&
      Math.max(threat.y, target.y) > NORTH_BANK &&
      !(onBridge(threat.x) && onBridge(target.x) && bridgeCenter(threat.x) === bridgeCenter(target.x))));
  const mover: MovingBody | undefined = crosses ? {
    x: threat.x, y: threat.y, card: threat.card, speed: threat.speed,
    air: false, move: threat.move, jumpGoal: threat.jumpGoal,
  } : undefined;
  const path = mover ? [mover.x, mover.y] : undefined;
  const reach = attackReach(threat, target);
  const place = (x: number, y: number) => {
    for (const offset of offsets) {
      const placement = { x: x - dy * offset, y: y + dx * offset };
      if (legal(placement)) return placement;
    }
  };

  return (travelTime: number): Point | undefined => {
    const moving = travelTime + deploy + windup - wait;
    if (moving <= 0) return;
    if (path && mover) {
      const frame = moving / COMBAT_STEP;
      while (path.length / 2 <= Math.ceil(frame)) {
        if (!mover.jumpGoal && distance(mover, target) <= reach) break;
        const t = (path.length / 2 - 1) * COMBAT_STEP;
        const speed = threat.speed * (t < rageUntil ? rage.speedMultiplier : 1) *
          (t < slowUntil ? rage.slowMultiplier : 1) *
          (t < poisonedUntil ? poisonRules.speedMultiplier : 1);
        advancePosition(mover, target, speed, version);
        path.push(mover.x, mover.y);
      }
      const tick = Math.floor(frame), i = tick * 2;
      if (i >= path.length - 2) return place(mover.x, mover.y);
      return place(path[i] + (path[i + 2] - path[i]) * (frame - tick),
        path[i + 1] + (path[i + 3] - path[i + 1]) * (frame - tick));
    }
    let travel = 0;
    let start = 0;
    for (let i = 0; start < moving; i++) {
      const end = i < boundaries.length ? Math.min(moving, boundaries[i]) : moving;
      if (end === start) continue;
      const middle = (start + end) / 2;
      const poisonFactor = middle < poisonedUntil ? poisonRules.speedMultiplier : 1;
      if (distanceCharge) {
        const speed = threat.speed *
          (middle < rageUntil ? rage.speedMultiplier : 1) *
          (middle < slowUntil ? rage.slowMultiplier : 1) * poisonFactor;
        const remaining = Math.max(0,
          battleRam.range - threat.chargeDistance! - travel);
        const walking = Math.min(end - start, remaining / speed);
        travel += speed * walking + speed * battleRam.multiplier *
          (end - start - walking);
      } else {
        travel += threat.speed * (end - start) *
          (middle < rageUntil ? rage.speedMultiplier : 1) *
          (middle < slowUntil ? rage.slowMultiplier : 1) *
          (middle > chargeAt ? battleRam.multiplier : 1) * poisonFactor;
      }
      start = end;
    }
    const advance = Math.min(travel, limit);
    if (advance <= 0) return;
    return place(threat.x + dx * advance, threat.y + dy * advance);
  };
}
