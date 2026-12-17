import { approachingBuildingThreat } from "./building-investment";
import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import { canAfford } from "./match-pacing";

export interface LandingContext {
  rulesVersion?: number;
  boosted?: boolean;
  team: Team;
  elixir: number;
  cost: number;
  remaining: number;
  entities: readonly Entity[];
  projectiles: readonly Projectile[];
  areas: readonly AreaEffect[];
  legal: (point: Point) => boolean;
}

export interface LandingTarget {
  point: Point;
  target: number;
  score: number;
}

export function landingField(context: LandingContext) {
  const { team, entities } = context;
  if (!canAfford(context.elixir, context.cost + 2) || approachingBuildingThreat(team, entities))
    return;
  const enemies: Entity[] = [], visible: Entity[] = [], targets: Entity[] = [];
  let hasPrincess = false;
  for (const enemy of entities) {
    if (enemy.team === team || enemy.hp <= 0) continue;
    enemies.push(enemy);
    if (enemy.kind === "tower" && !enemy.king) hasPrincess = true;
    if (enemy.air || (enemy.deploy <= 0 && enemy.burrow?.phase === "hidden")) continue;
    visible.push(enemy);
    if (enemy.kind === "tower" || enemy.card === "elixir-collector") targets.push(enemy);
  }
  if (targets.length) return { enemies, visible, targets, hasPrincess };
}

const hazards = new Set(["freeze", "poison", "graveyard", "lightning", "tornado", "ice-golem"]);

// Neither the underground Miner nor the airborne Barrel can be hit yet.
export function unsafeLanding(point: Point, travel: number, radius: number, context: LandingContext) {
  const { team, projectiles, areas } = context;
  for (const p of projectiles) {
    if (p.team !== team && !p.decorative && p.remaining + (p.delay ?? 0) >= travel &&
        p.splash > 0 && (p.damage > 0 || p.stun > 0) &&
        Math.hypot(point.x - p.tx, point.y - p.ty) <= p.splash + radius) return true;
  }
  for (const area of areas) {
    if (area.team !== team && area.remaining >= travel && !area.freezeOnCast &&
        hazards.has(area.card) && Math.hypot(point.x - area.x, point.y - area.y) <= area.radius + radius)
      return true;
  }
  return false;
}
