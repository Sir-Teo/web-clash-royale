import { mirrorAmount } from "./mirror";
import apk from "./apk-direct-settings.json" with { type: "json" };
import bottle from "./apk-rage-settings.json" with { type: "json" };
import rocket from "./rocket-data.json" with { type: "json" };
import wizard from "./electro-wizard-data.json" with { type: "json" };
import { nativeCrownAmount, projectileCrownDamage } from "./crown-damage";
import type { Card, CardId } from "./cards";
import type { Point, Projectile, Team } from "./engine";
import { COMBAT_STEP, CURRENT_RULES, DIRECT_RULES } from "./match-pacing";

type DirectShot = {
  damage: number;
  towerDamage: number;
  speed: number;
  knockback: number;
};
function resolve(shot: typeof apk.shots.fireball): DirectShot {
  return {
    ...shot,
    towerDamage: nativeCrownAmount(shot.damage, shot.towerPercent),
  };
}
const shots: Partial<Record<CardId, DirectShot>> = {
  fireball: resolve(apk.shots.fireball),
  rocket: resolve(apk.shots.rocket),
  arrows: resolve(apk.shots.arrows),
  zap: apk.shots.zap,
};
function reflected(shot: typeof apk.shots.fireball) {
  return resolve({ ...shot, damage: mirrorAmount(shot.damage, true) });
}
const reflectedShots: typeof shots = {
  rage: { damage: mirrorAmount(bottle.cards.rage.damage, true),
    towerDamage: mirrorAmount(bottle.towerDamage, true), knockback: 0, speed: 0 },
  fireball: reflected(apk.shots.fireball),
  rocket: reflected(apk.shots.rocket),
  arrows: reflected(apk.shots.arrows),
  zap: { ...apk.shots.zap, damage: mirrorAmount(apk.shots.zap.damage, true),
    towerDamage: mirrorAmount(apk.shots.zap.towerDamage, true) },
};
export const directShot = (id: CardId, version = CURRENT_RULES, boosted = false) =>
  version >= DIRECT_RULES ? (boosted ? reflectedShots : shots)[id] : undefined;
export const directWaves = (id: CardId, version = CURRENT_RULES) =>
  id !== "arrows"
    ? 1
    : version >= DIRECT_RULES
      ? apk.volley.waves
      : version >= 2 && version < 16
        ? 3
        : 1;
export const waveGap = (version = CURRENT_RULES) =>
  version >= DIRECT_RULES ? apk.volley.gap : 0.2;
export const directKnockback = (id: CardId, version = CURRENT_RULES) =>
  directShot(id, version)?.knockback ??
  (id === "rocket" ? rocket.knockback : id === "fireball" ? 1.8 : 0);

const oldZap = wizard.deployZap;
const oldSpawn = {
  ...oldZap,
  damage: Math.round(oldZap.sourceDamage * 1.1 ** oldZap.levelIndex),
};
export const deploymentShock = (version = CURRENT_RULES) =>
  version >= DIRECT_RULES ? apk.spawn : oldSpawn;

// Resolve the packet before multiplying by the wave count. A tower rounds
// each hit separately, and a shield consumes an entire breaking hit.
export function directHit(
  card: Card,
  target: Parameters<typeof projectileCrownDamage>[1],
  version = CURRENT_RULES,
  boosted = false,
) {
  const shot = directShot(card.id, version, boosted);
  if (shot) return target.kind === "tower" ? shot.towerDamage : shot.damage;
  return projectileCrownDamage(
    card.id,
    target,
    card.damage / directWaves(card.id, version),
    version >= 12 || card.id === "rocket" ? 0.4 : 0.3,
  );
}

function flightSpeed(id: CardId, version: number) {
  return (
    directShot(id, version)?.speed ??
    (id === "rocket" ? rocket.speed : id === "fireball" ? 10 : 800 / 60)
  );
}

// Candidate searches only need the time. Avoid creating an origin and flight
// object for every possible aim point.
export function directSpellDuration(
  id: CardId,
  team: Team,
  point: Point,
  version = CURRENT_RULES,
) {
  if (id === "rage") return bottle.deploy;
  if (id === "zap") return 0.15;
  if (version < 2) return id === "arrows" ? 0.65 : 0.9;
  return Math.max(
    COMBAT_STEP,
    Math.hypot(9 - point.x, (team === "blue" ? 30 : 2) - point.y) /
      flightSpeed(id, version),
  );
}
export function directSpellFlight(
  id: CardId,
  team: Team,
  point: Point,
  version = CURRENT_RULES,
) {
  return {
    origin: id === "rage" ? point : { x: 9, y: team === "blue" ? 30 : 2 },
    speed: id === "rage" ? 0 : flightSpeed(id, version),
    duration: directSpellDuration(id, team, point, version),
  };
}

/** Create one independent flight per damaging wave for combat and AI forecasts. */
export function appendDirectShots(
  out: Projectile[],
  firstId: number,
  card: Card,
  team: Team,
  point: Point,
  version: number,
  boosted = false,
) {
  const id = card.id;
  const { origin, speed, duration } = directSpellFlight(
    id,
    team,
    point,
    version,
  );
  const shot = directShot(id, version, boosted);
  const waves = directWaves(id, version);
  const damage = shot?.damage ?? card.damage / waves;
  const zap = id === "zap";
  const arrows = id === "arrows";
  const knockback = directKnockback(id, version);
  for (let wave = 0; wave < waves; wave++) {
    const p: Projectile = {
      id: firstId + wave,
      team,
      x: origin.x,
      y: origin.y,
      tx: point.x,
      ty: point.y,
      target: null,
      damage,
      remaining: duration,
      duration,
      splash: arrows && version < 6 ? 3.6 : card.radius!,
      air: true,
      style: id,
      stun: card.stun ?? 0,
      source: 0,
    };
    if (version >= 2) {
      p.flight = zap ? { x: point.x, y: point.y } : { ...origin };
      p.speed = zap ? undefined : speed;
      p.homing = false;
      p.elapsed = 0;
      p.delay = arrows && waves === 1 ? undefined : wave * waveGap(version);
      p.fromHeight = zap ? 7 : 2.4;
      p.toHeight = 0.2;
      p.arc = arrows ? 9 : zap ? 0 : 6;
      p.knockback = knockback;
      if (shot) p.towerDamage = shot.towerDamage;
      else if (id === "rocket" || version >= 12) p.towerDamageFraction = 0.4;
    }
    out.push(p);
  }
  return waves;
}
