import { CURRENT_RULES, DEFENSE_RULES } from "./match-pacing";
import { COMBAT_STEP, combatTraits, type CombatTraits } from "./combat";
import { specialAttacks } from "./special-attacks";
import { projectileRangeEnd } from "./projectile-range";
import { projectileMuzzle, type MuzzleBody } from "./projectile-muzzle";
import type { Entity, Point } from "./engine";
import bowler from "./bowler-data.json" with { type: "json" };
import executioner from "./executioner-data.json" with { type: "json" };
import sparky from "./sparky-data.json" with { type: "json" };
import xBow from "./x-bow-data.json" with { type: "json" };

const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));
export interface AttackFlight {
  start: Point;
  end: Point;
  speed: number | undefined;
  duration: number;
  contactRadius?: number;
}

/** Existing launch geometry, shared by combat and stationary-target forecasts. */
export function attackFlight(
  attacker: Entity,
  target: Point,
  rulesVersion?: number,
): AttackFlight | undefined {
  if (attacker.melee) return;
  const card = attacker.card;
  if (card === "bowler" || card === "executioner") {
    const projectile = specialAttacks(rulesVersion)[card];
    const muzzle = projectileMuzzle(attacker, target);
    let start: Point, end: Point;
    if (muzzle && attacker.nativeProjectileRange) {
      start = { x: muzzle.x, y: muzzle.y };
      end = projectileRangeEnd(attacker, target, start, rulesVersion)!;
    } else {
      // Before rule 42 endpoints were clamped to arena bounds.
      const dx = target.x - attacker.x, dy = target.y - attacker.y;
      const distance = Math.hypot(dx, dy) || 1;
      const ux = dx / distance, uy = dy / distance;
      const boulder = card === "bowler";
      const offset = boulder ? 1 : 0.6;
      start = muzzle ? { x: muzzle.x, y: muzzle.y }
        : { x: attacker.x + ux * offset, y: attacker.y + uy * offset };
      const reach = boulder ? bowler.projectile.range
        : clamp(distance + 2, executioner.projectile.minDistance, executioner.projectile.range);
      const origin = boulder ? start : attacker;
      end = projectileRangeEnd(attacker, target, start, rulesVersion) ?? {
        x: clamp(origin.x + ux * reach, 0.5, 17.5),
        y: clamp(origin.y + uy * reach, 0.6, 31.4),
      };
    }
    return {
      start,
      end,
      speed: projectile.speed,
      duration: Math.hypot(end.x - start.x, end.y - start.y) / projectile.speed,
      contactRadius: projectile.radius,
    };
  }
  return projectileFlight(attacker, target, combatTraits(attacker, rulesVersion), rulesVersion);
}

// Old recordings represented Tesla's direct discharge with a one-tick flight.
export function usesProjectile(card: Entity["card"], traits: CombatTraits, version: number) {
  return !!traits.projectile || card === "balloon" || (card === "tesla" && version < DEFENSE_RULES);
}

/** The release path already resolved the attacker's versioned traits. Reuse
 * those for the launch point, speed and all decorative arrows. */
export function projectileFlight(
  attacker: MuzzleBody, target: Point, traits: CombatTraits, version = CURRENT_RULES,
): AttackFlight | undefined {
  const card = attacker.card;
  const projectile = traits.projectile;
  if (!usesProjectile(card, traits, version)) return;
  const muzzle = projectileMuzzle(attacker, target, traits.source, version);
  let startX: number, startY: number;
  if (muzzle) {
    startX = muzzle.x;
    startY = muzzle.y;
  } else {
    const offset =
      card === "sparky"
        ? sparky.projectileStart.radius
        : card === "x-bow"
          ? xBow.projectileStartRadius
          : 0;
    if (offset !== 0) {
      const dx = target.x - attacker.x,
        dy = target.y - attacker.y;
      const distance = Math.hypot(dx, dy) || 1;
      startX = attacker.x + (dx / distance) * offset;
      startY = attacker.y + (dy / distance) * offset;
    } else {
      startX = attacker.x;
      startY = attacker.y;
    }
  }
  const start = { x: startX, y: startY };
  const end = { x: target.x, y: target.y };
  const speed = projectile?.speed ?? (card === "tesla" ? 1000 : undefined);
  return {
    start,
    end,
    speed,
    duration: speed
      ? Math.max(
          COMBAT_STEP,
          Math.hypot(startX - end.x, startY - end.y) / speed,
        )
      : 0.35,
  };
}
