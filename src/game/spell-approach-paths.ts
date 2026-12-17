import { attackRadius, attackReach, minimumAttackDistance } from "./attack-range";
import { attackClockRate } from "./attack-clock";
import type { AreaEffect, Entity, Point, Projectile } from "./engine";
import { advanceDeploy } from "./building-clock";
import { COMBAT_STEP } from "./combat";
import { CURRENT_RULES, RIVER_JUMP_RULES } from "./match-pacing";
import { riverJump } from "./river";
import { advanceMovement } from "./movement";
import { projectileDamagePackets } from "./projectile-impacts";
import { projectAreaFrames, type WindupFrame } from "./tornado-pull";
import { withPendingRage } from "./rage";
import rage from "./apk-rage-settings.json" with { type: "json" };

const controls = new Set<AreaEffect["card"]>([
  "rage",
  "freeze",
  "heal",
  "ice-golem",
]);
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const inRange = (body: Entity, target: Entity) =>
  distance(body, target) <= attackReach(body, target) &&
  (body.minimumRange === undefined || distance(body, target) >= minimumAttackDistance(body, target));

/** Stable Hog/Balloon approaches with ordinary homing shots or plain Arrows.
 * Targets stay fixed; separation, future attacks and target changes are omitted. */
export function createSpellApproachPaths(
  entities: readonly Entity[],
  areas: readonly AreaEffect[],
  projectiles: readonly Projectile[],
  steps: number,
  version = CURRENT_RULES,
) {
  if (steps <= 0) return;
  let hasMover = false;
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    if (
      e.hp > 0 &&
      e.active &&
      e.kind === "troop" &&
      e.speed > 0 &&
      !e.dash &&
      (e.card === "hog-rider" || e.card === "balloon")
    ) {
      hasMover = true;
      break;
    }
  }
  if (!hasMover) return;
  for (let i = 0; i < projectiles.length; i++) {
    const p = projectiles[i];
    if (
      p.remaining > 0 &&
      (p.damage <= 0 ||
        p.stun > 0 ||
        (p.slow ?? 0) > 0 ||
        (p.knockback ?? 0) > 0 ||
        !(
          p.style === "rage-bottle" ||
          (p.homing && p.source !== 0 && p.splash === 0) ||
          (!p.homing &&
            p.source === 0 &&
            p.style === "arrows" &&
            p.splash > 0 &&
            p.target === null)
        ))
    )
      return;
  }
  for (let i = 0; i < areas.length; i++) {
    const a = areas[i];
    if (a.remaining > 0 && !controls.has(a.card) && !a.stackingPoison) return;
  }
  // Another troop's current death can create bodies, damage or a Rage/slow
  // effect. These side effects are outside the approach path's status clocks.
  // Ignore shields and healing here to keep this rejection conservative.
  let releasedByTarget: Map<number, number> | null = null;
  let splashes: Projectile[] | null = null;
  for (let i = 0; i < projectiles.length; i++) {
    const p = projectiles[i];
    if (p.remaining <= 0) continue;
    if (p.splash > 0) (splashes ??= []).push(p);
    if (p.target !== null) {
      releasedByTarget ??= new Map();
      releasedByTarget.set(
        p.target,
        (releasedByTarget.get(p.target) ?? 0) + p.damage,
      );
    }
  }
  const doomedOthers: Entity[] = [];
  if (releasedByTarget !== null || splashes !== null) {
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (e.kind !== "troop" || e.hp <= 0) continue;
      let dmg = releasedByTarget?.get(e.id) ?? 0;
      if (splashes !== null) {
        for (let j = 0; j < splashes.length; j++) {
          const p = splashes[j];
          if (p.team !== e.team && (p.air || !e.air)) dmg += p.damage;
        }
      }
      if (dmg >= e.hp) doomedOthers.push(e);
    }
  }
  const clouds = withPendingRage(areas, projectiles);
  const cache = new Map<
    Entity,
    { positions: readonly Point[]; frames: readonly WindupFrame[] }
  >();
  const dataFor = (body: Entity) => {
    if (
      body.kind !== "troop" ||
      !body.active ||
      body.hp <= 0 ||
      body.speed <= 0 ||
      body.dash ||
      (body.card !== "hog-rider" && body.card !== "balloon")
    )
      return;
    if (doomedOthers.some((e) => e.id !== body.id)) return;
    if (entities.some((e) => e.team !== body.team && e.hp > 0 && e.burrow))
      return;
    const known = cache.get(body);
    if (known) return known;
    const targets = entities.filter(
      (e) =>
        e.hp > 0 &&
        e.team !== body.team &&
        e.kind !== "troop" &&
        !e.air &&
        !(e.deploy <= 0 && e.burrow?.phase === "hidden"),
    );
    const current = targets.find((e) => e.id === body.target);
    if (!body.jumpGoal && current && inRange(body, current)) return;
    let target: Entity | undefined,
      edge = Infinity;
    for (const candidate of targets) {
      const gap = distance(body, candidate) - candidate.radius;
      if (gap < edge) {
        target = candidate;
        edge = gap;
      }
    }
    if (
      !target ||
      target.burrow ||
      (target.poison?.remaining ?? 0) > 0 ||
      (!body.jumpGoal && inRange(body, target))
    )
      return;
    const destination = target;
    const horizon = steps * COMBAT_STEP;
    if (
      entities.some(
        (e) =>
          e.id !== body.id &&
          e.team === body.team &&
          e.hp > 0 &&
          e.active &&
          (e.pendingAttack?.target === destination.id ||
            (e.target === destination.id && inRange(e, destination))),
      )
    )
      return;
    // Immediate first release and maximum Rage bound damage to the fixed
    // destination, along with its lifetime decay.
    const gap = Math.max(
      0,
      distance(body, target) - body.range - target.radius - attackRadius(body),
    );
    const maximumSpeed = version >= RIVER_JUMP_RULES && body.card === "hog-rider"
      ? Math.max(body.speed, riverJump.speed) : body.speed;
    const first = gap / (maximumSpeed * rage.speedMultiplier);
    const hits =
      first >= horizon
        ? 0
        : 1 +
          Math.ceil(
            ((horizon - first) * attackClockRate(body, true, false)) /
              Math.max(0.1, body.interval),
          );
    const decay = target.lifetime
      ? (target.maxHp * horizon) / target.lifetime
      : 0;
    const released = projectileDamagePackets(target, projectiles, entities)
      .filter((packet) => packet.step <= steps)
      .reduce((damage, packet) => damage + packet.damage, 0);
    if (target.hp <= body.damage * hits + decay + released + 1e-8) return;
    const mover = { ...body };
    let deploy = body.deploy;
    const frames = projectAreaFrames(body, clouds, steps, (frame) => {
      mover.x = frame.position.x;
      mover.y = frame.position.y;
      if (deploy > 0) {
        deploy = advanceDeploy(body, deploy);
        return frame.position;
      }
      if (frame.stun > 0) {
        mover.move = 0;
        return frame.position;
      }
      if (!mover.jumpGoal && inRange(mover, destination)) {
        mover.move = 0;
        return frame.position;
      }
      mover.rage = frame.boost > 1e-8 ? { remaining: frame.boost } : undefined;
      mover.slow = frame.slow > 1e-8 ? { remaining: frame.slow } : undefined;
      advanceMovement(mover, destination, version, (frame.poisonSlow ?? 0) > 1e-8);
      return { x: mover.x, y: mover.y };
    });
    const data = { frames, positions: frames.map((frame) => frame.position) };
    cache.set(body, data);
    return data;
  };
  return Object.assign((body: Entity) => dataFor(body)?.positions, {
    frames: (body: Entity) => dataFor(body)?.frames,
  });
}
