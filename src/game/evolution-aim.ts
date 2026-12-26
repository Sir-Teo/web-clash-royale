import effects from "./apk-card-effects.json" with { type: "json" };
import { evo } from "./evolutions";
import type { Team } from "./battle-core";

// Distances in tiles, delays in seconds. Apply multipliers to the body's
// already leveled damage, including Mirror or Chef boosts.
export const powerShot = {
  threshold: evo.distance / 1000,
  range: (base: number) => base * (evo.range / 100),
  damage: (hit: number) => Math.floor((hit * evo.power) / 100),
};

const { musketeer, axe, cannon, cannonShot, cannonDelays } = effects;
export const sniper = {
  rounds: musketeer.AmmoCount,
  minimum: musketeer.SnipeMinRange / 1000,
  maximum: musketeer.SnipeMaxRange / 1000,
  halfWidth: musketeer.SnipeSideClip / 1000,
  speed: musketeer.Speed / 60,
  // The multiplier and repeat interval are the existing local combat rules.
  interval: 1.1,
  damage: (hit: number) => Math.floor(hit * 1.8),
};

export const closeAxe = {
  range: axe.StrongDamageRange / 1000,
  push: axe.FirstStrongHitPushback / 1000,
  damage: (hit: number) => Math.floor(hit * (axe.StrongDamage / axe.Damage)),
};

export const barrage = {
  radius: cannonShot.Radius / 1000,
  push: cannon.Pushback / 1000,
  damage: Math.floor((cannon.BaseDamage * 256) / 100),
  towerDamage: Math.floor((cannon.TowerDamage * 256) / 100),
  shells: cannon.BombAbsoluteHorizontalOffsets.map((x, i) => ({
    x: x / 2,
    forward: cannon.BombVerticalOffsets[i] / 2,
    delay: cannonDelays[i] / 1000,
  })),
};

// The two rows follow the building's depth. Columns are absolute.
export function barrageTargets(y: number, team: Team) {
  const direction = team === "blue" ? -1 : 1;
  return barrage.shells.map((shell) => ({
    x: shell.x,
    y: Math.max(0.5, Math.min(31.5, y + direction * shell.forward)),
    delay: shell.delay,
  }));
}
