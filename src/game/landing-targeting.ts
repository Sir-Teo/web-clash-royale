import { attackRadius, NATIVE_RANGE_RADIUS_FACTOR } from "./attack-range";
import { approachingBuildingThreat } from "./building-investment";
import { combatTraits } from "./combat";
import { deploymentRadius } from "./deployment";
import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import { canAfford, COMBAT_STEP } from "./match-pacing";
import { primaryCandidateVisibleWithScore, primaryViewerProfile } from "./primary-geometry";
import { comparePrimaryScores, primaryTargetScore } from "./primary-score";
import { impactSteps } from "./projectile-impacts";
import { nativeSightRange } from "./sight-range";
import type { healthPackets } from "./status-health";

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

// Miner and Barrel children spawn in the projectile phase. Their first
// ordinary attack starts one tick after deployment, then winds up. The
// later attack interval is independent of this first unmodified hit.
export function landingProfile(
  card: "miner" | "goblins", team: Team, range: number, deploy: number, version: number,
) {
  const radius = deploymentRadius(card, version);
  const body = {
    card, team, radius, range, x: 0, y: 0,
    rangeRadiusFactor: NATIVE_RANGE_RADIUS_FACTOR,
    sightRange: nativeSightRange({ card, radius }, undefined, version),
    nativePrimaryScore: true as const,
    nativePrimaryGeometry: true as const,
  };
  const { windup } = combatTraits({ card, barrelGoblin: card === "goblins" ? true : undefined }, version);
  const steps = impactSteps(deploy) + 1 + impactSteps(windup);
  const profile = primaryViewerProfile(body, version);
  const ownRadius = attackRadius(body);
  function acquires(point: Point, target: Entity, visible: readonly Entity[]) {
    body.x = point.x;
    body.y = point.y;
    let best: Entity | undefined;
    let score = Infinity;
    for (const enemy of visible) {
      const next = primaryTargetScore(body, enemy);
      if (comparePrimaryScores(body, next, score) >= 0) continue;
      if (primaryCandidateVisibleWithScore(body, enemy, body.sightRange, profile, next, ownRadius)) {
        best = enemy;
        score = next;
      }
    }
    return best === target;
  }
  return { body, steps, seconds: steps * COMBAT_STEP, acquires };
}

export function healthAtStrike(
  target: Entity, packets: ReturnType<typeof healthPackets>, cutoff: number,
) {
  let committed = 0;
  for (const packet of packets) {
    if (packet.step > cutoff) break;
    committed += packet.healing ? -packet.damage : packet.damage;
  }
  return target.hp + (target.shield ?? 0) - committed;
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
