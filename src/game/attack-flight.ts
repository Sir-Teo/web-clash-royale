import { COMBAT_STEP, combatTraits } from "./combat";
import { projectileRangeEnd } from "./projectile-range";
import { projectileMuzzle } from "./projectile-muzzle";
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
): AttackFlight | undefined {
  const card = attacker.card;
  if (card === "bowler" || card === "executioner") {
    const muzzle = projectileMuzzle(attacker, target);
    const dx = target.x - attacker.x,
      dy = target.y - attacker.y;
    const distance = Math.hypot(dx, dy) || 1;
    const ux = dx / distance,
      uy = dy / distance;
    const boulder = card === "bowler";
    const projectile = boulder ? bowler.projectile : executioner.projectile;
    const offset = boulder ? 1 : 0.6;
    const start = muzzle
      ? { x: muzzle.x, y: muzzle.y }
      : { x: attacker.x + ux * offset, y: attacker.y + uy * offset };
    const reach = boulder
      ? offset + bowler.projectile.range
      : clamp(
          distance + 2,
          executioner.projectile.minDistance,
          executioner.projectile.range,
        );
    const end =
      projectileRangeEnd(attacker, target, start) ??
      (boulder
        ? {
            x: clamp(start.x + ux * bowler.projectile.range, 0.5, 17.5),
            y: clamp(start.y + uy * bowler.projectile.range, 0.6, 31.4),
          }
        : {
            x: clamp(attacker.x + ux * reach, 0.5, 17.5),
            y: clamp(attacker.y + uy * reach, 0.6, 31.4),
          });
    return {
      start,
      end,
      speed: projectile.speed,
      duration: Math.hypot(end.x - start.x, end.y - start.y) / projectile.speed,
      contactRadius: projectile.radius,
    };
  }
  const projectile = combatTraits(attacker).projectile;
  if (!projectile && card !== "balloon" && card !== "tesla") return;
  const muzzle = projectileMuzzle(attacker, target);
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
  const speed =
    card === "sparky"
      ? sparky.projectile.speed
      : (projectile?.speed ?? (card === "tesla" ? 1000 : undefined));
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
