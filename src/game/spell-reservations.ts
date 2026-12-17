import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import { areaDamagePackets } from "./status-health";
import { currentLightningDamage } from "./windup-health";
import {
  damagePacketOrder,
  impactSteps,
  projectileDamagePackets,
} from "./projectile-impacts";
import { createSpellPullPaths } from "./spell-pull-paths";
import { createSpellApproachPaths } from "./spell-approach-paths";
import { logForShot } from "./log-roll";

const ZERO_RESERVATION = () => 0;

/** One read-only reservation context per decision. Lightning selects against
 * the whole board once; per-body packet/shield work is cached on first use. */
export function createSpellDamageReservation(
  team: Team,
  entities: readonly Entity[],
  projectiles: readonly Projectile[] = [],
  areas: readonly AreaEffect[] = [],
  preferredPath?: (entity: Entity) => readonly Point[] | undefined,
) {
  let shots: Projectile[] | undefined;
  let horizon = 0;
  for (let i = 0; i < projectiles.length; i++) {
    const p = projectiles[i];
    if (p.team === team && (p.source === 0 || p.style === "rage-bottle") && p.damage > 0 && p.remaining > 0) {
      if (!shots) shots = [];
      shots.push(p);
      const flight =
        p.speed && p.flight
          ? Math.hypot(p.tx - p.flight.x, p.ty - p.flight.y) / p.speed
          : p.remaining;
      const log = p.style === "log-launch" ? logForShot(p) : undefined;
      const steps =
        impactSteps(flight) +
        (p.delay && p.delay > 1e-8 ? impactSteps(p.delay) : 0) +
        (log ? impactSteps(log.rollingRange / log.rollingSpeed) : 0) +
        3;
      if (steps > horizon) horizon = steps;
    }
  }
  let friendlyAreas: AreaEffect[] | undefined;
  let hasPulse = false;
  let hasFriendlyPoisonArea = false;
  let hasLightningArea = false;
  for (let i = 0; i < areas.length; i++) {
    const a = areas[i];
    if (a.remaining > 0 && a.card === "lightning") hasLightningArea = true;
    if (a.team === team) {
      if (!friendlyAreas) friendlyAreas = [];
      friendlyAreas.push(a);
      if ((a.nativeTornado || (a.card === "freeze" && a.nativeStrikes && !a.struck)) && a.remaining > 0) hasPulse = true;
      if (a.card === "poison" && a.remaining > 0) hasFriendlyPoisonArea = true;
    }
  }
  if (!shots && !hasPulse && !hasFriendlyPoisonArea && !hasLightningArea) {
    let hasPoisonedEnemy = false;
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (e.team !== team && e.hp > 0 && e.poison && e.poison.remaining > 1e-8) {
        hasPoisonedEnemy = true;
        break;
      }
    }
    if (!hasPoisonedEnemy) return ZERO_RESERVATION;
  }
  // Cover each complete released trajectory, including delayed flights and
  // the rolling child of a Log launch. This is longer than a current windup.
  const motionPath = shots
    ? (createSpellPullPaths(areas, horizon) ??
      createSpellApproachPaths(entities, areas, projectiles, horizon))
    : undefined;
  const strikes = hasLightningArea
    ? currentLightningDamage(entities, areas, projectiles)
    : undefined;
  const pendingPulses = hasPulse ? friendlyAreas!.filter(a => a.nativeTornado || a.card === "freeze") : [];
  const cache = new Map<Entity, number>();
  return (entity: Entity): number => {
    if (
      entity.team === team ||
      entity.hp <= 0 ||
      entity.dash
    )
      return 0;
    if (entity.deploy <= 0 && entity.burrow?.phase === "hidden") {
      // Only the Rage burst can hit a buried Tesla in this spell set.
      let damage = 0;
      if (shots) for (const shot of shots)
        if (shot.style === "rage-bottle" &&
            Math.hypot(shot.tx - entity.x, shot.ty - entity.y) < shot.splash + entity.radius)
          damage += shot.damage;
      return damage;
    }
    const known = cache.get(entity);
    if (known !== undefined) return known;
    // A caller's longer, validated path has the same prefix. Short paths and
    // destinations that only survive the released spell keep this context's
    // independent horizon rather than losing a valid earlier reservation.
    const preferred = shots ? preferredPath?.(entity) : undefined;
    const path =
      preferred && preferred.length >= horizon
        ? preferred
        : motionPath?.(entity);
    const projPackets = shots
      ? projectileDamagePackets(entity, shots, entities, path)
      : undefined;
    const areaPackets =
      hasPulse || entity.poison || (entity.kind !== "troop" && hasFriendlyPoisonArea)
        ? areaDamagePackets(
            entity,
            entity.kind === "troop" ? (hasPulse ? pendingPulses : []) : (friendlyAreas ?? []),
          )
        : undefined;
    const strikePackets = strikes?.get(entity.id);
    const n1 = projPackets ? projPackets.length : 0;
    const n2 = areaPackets ? areaPackets.length : 0;
    const n3 = strikePackets ? strikePackets.length : 0;
    const total = n1 + n2 + n3;
    if (total === 0) {
      cache.set(entity, 0);
      return 0;
    }
    let shield = entity.shield ?? 0;
    let reserved = 0;
    if (shield <= 0) {
      if (n1) for (let i = 0; i < n1; i++) reserved += projPackets![i].damage;
      if (n2) for (let i = 0; i < n2; i++) reserved += areaPackets![i].damage;
      if (n3) for (let i = 0; i < n3; i++) reserved += strikePackets![i].damage;
    } else {
      const packets =
        (n1 > 0 ? 1 : 0) + (n2 > 0 ? 1 : 0) + (n3 > 0 ? 1 : 0) === 1
          ? (n1 ? projPackets! : n2 ? areaPackets! : strikePackets!)
              .slice()
              .sort(damagePacketOrder)
          : [
              ...(projPackets ?? []),
              ...(areaPackets ?? []),
              ...(strikePackets ?? []),
            ].sort(damagePacketOrder);
      for (let i = 0; i < packets.length; i++) {
        const dmg = packets[i].damage;
        if (shield > 0) {
          const absorbed = shield < dmg ? shield : dmg;
          shield -= absorbed;
          reserved += absorbed;
        } else reserved += dmg;
      }
    }
    cache.set(entity, reserved);
    return reserved;
  };
}

export function pendingSpellDamage(
  entity: Entity,
  team: Team,
  projectiles: readonly Projectile[] = [],
  areas: readonly AreaEffect[] = [],
  entities?: readonly Entity[],
): number {
  // Without board context, a Lightning target's rank cannot be established.
  return createSpellDamageReservation(
    team,
    entities ?? [entity],
    projectiles,
    entities ? areas : areas.filter((a) => a.card !== "lightning"),
  )(entity);
}
