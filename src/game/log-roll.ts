import { mirrorAmount } from "./mirror";
import apk from "./apk-log-settings.json" with { type: "json" };
import archived from "./log-data.json" with { type: "json" };
import { cardsForRules } from "./cards";
import { nativeCrownAmount, projectileCrownDamage } from "./crown-damage";
import type { Entity, Point, Projectile, Team } from "./engine";
import { CURRENT_RULES, LOG_RULES } from "./match-pacing";

export const logTowerDamage = nativeCrownAmount(apk.damage, apk.towerPercent);
export const reflectedLogTowerDamage = nativeCrownAmount(mirrorAmount(apk.damage, true), apk.towerPercent);
export const logForRules = (version: number) =>
  version >= LOG_RULES ? apk : archived;

// Rules 85 carry the computed tower hit through both parts of the flight.
// Earlier launches omit it and their rolling children retain the old fraction.
export const logForShot = (p: Projectile) =>
  p.towerDamage === undefined ? archived : apk;

// PushbackAll applies to normally resistant troops, never to buildings.
export const pushesAllTroops = (shot: Projectile) =>
  (shot.style === "log" || shot.style === "log-launch") &&
  logForShot(shot) === apk;

export function logHit(target: Entity, damage: number, towerDamage?: number) {
  if (target.kind !== "tower") return damage;
  return (
    towerDamage ??
    projectileCrownDamage(
      "log",
      target,
      damage,
      archived.crownTowerDamageFraction,
    )
  );
}

export function rollingRange(team: Team, landing: number, limit: number) {
  return Math.min(limit, team === "blue" ? landing - 0.6 : 31.4 - landing);
}

export function logOverlaps(
  log: ReturnType<typeof logForRules>,
  body: Entity,
  x: number,
  fromY: number,
  toY: number,
  padding = 0,
) {
  return (
    Math.abs(body.x - x) < log.collisionHalfWidth + body.radius &&
    body.y >=
      Math.min(fromY, toY) - log.collisionRadius - body.radius - padding &&
    body.y <= Math.max(fromY, toY) + log.collisionRadius + body.radius + padding
  );
}

export function logSpellProjectile(
  team: Team,
  point: Point,
  version = CURRENT_RULES,
  id = -1,
  boosted = false,
): Projectile {
  const log = logForRules(version);
  const duration = log.launchMinimumDistance / log.launchSpeed;
  const damage = mirrorAmount(cardsForRules(version).log.damage, boosted);
  return {
    id,
    team,
    x: point.x,
    y: point.y,
    tx: point.x,
    ty: point.y + (team === "blue" ? -1 : 1) * log.launchMinimumDistance,
    target: null,
    damage,
    ...(version >= LOG_RULES && { towerDamage: boosted ? reflectedLogTowerDamage : logTowerDamage }),
    remaining: duration,
    duration,
    splash: 0,
    air: false,
    style: "log-launch",
    stun: 0,
    source: 0,
    flight: { ...point },
    speed: log.launchSpeed,
    elapsed: 0,
    fromHeight: 2.1,
    toHeight: 0.35,
    arc: 1.2,
  };
}

export function rollingLog(launch: Projectile, id = -1): Projectile {
  const { team, tx: x, ty: y, damage, towerDamage } = launch;
  const log = logForShot(launch);
  const range = rollingRange(team, y, log.rollingRange);
  const duration = range / log.rollingSpeed;
  return {
    id,
    team,
    x,
    y,
    tx: x,
    ty: y + (team === "blue" ? -range : range),
    target: null,
    damage,
    remaining: duration,
    duration,
    splash: 0,
    air: false,
    style: "log",
    ...(launch.mirrorBoost && { mirrorBoost: launch.mirrorBoost }),
    stun: 0,
    source: 0,
    flight: { x, y },
    speed: log.rollingSpeed,
    elapsed: 0,
    fromHeight: 0.45,
    toHeight: 0.45,
    arc: 0,
    knockback: log.knockback,
    ...(towerDamage === undefined
      ? { towerDamageFraction: archived.crownTowerDamageFraction }
      : { towerDamage }),
    rollHits: [],
  };
}
