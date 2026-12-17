import { canAfford } from "./match-pacing";
import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import { CARD_MAP } from "./cards";
import { deploymentRadius, deploymentTime } from "./deployment";
import { attackReach, NATIVE_RANGE_RADIUS_FACTOR } from "./attack-range";
import { nativeSightRange } from "./sight-range";
import { primaryCandidateVisible } from "./primary-geometry";
import { comparePrimaryTargets } from "./primary-score";
import { healthPackets } from "./status-health";
import { impactSteps } from "./projectile-impacts";
import { approachingBuildingThreat } from "./building-investment";
import { minerCrownDamage } from "./crown-damage";
import miner from "./miner-data.json" with { type: "json" };

interface MinerContext {
  team: Team;
  elixir: number;
  cost: number;
  remaining: number;
  entities: readonly Entity[];
  projectiles: readonly Projectile[];
  areas: readonly AreaEffect[];
  legal: (point: Point) => boolean;
}
export interface MinerTarget {
  point: Point;
  target: number;
  score: number;
}
// Preserve ring and direction order so mirror ties break identically.
const offsets = [2, 2.5, 3].flatMap(ring => Array.from({ length: 8 }, (_, index) => {
  const angle = index * Math.PI / 4;
  return { x: Math.cos(angle) * ring, y: Math.sin(angle) * ring };
}));
const hazards = new Set(["freeze", "poison", "graveyard", "lightning", "tornado", "ice-golem"]);
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Quiet-field tunnel opportunities. This reads current threats, not future AI
 * choices, and never advances combat, clocks or random state. */
export function minerTarget(context: MinerContext): MinerTarget | undefined {
  const { team, entities, projectiles, areas } = context;
  if (
    !canAfford(context.elixir, context.cost + 2) ||
    approachingBuildingThreat(team, entities)
  )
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
  const radius = deploymentRadius("miner"),
    card = CARD_MAP.miner;
  const body = {
    card: "miner" as const,
    team,
    x: 0,
    y: 0,
    radius,
    range: card.range,
    rangeRadiusFactor: NATIVE_RANGE_RADIUS_FACTOR,
    sightRange: nativeSightRange({ card: "miner", radius }),
    nativePrimaryScore: true as const,
    nativePrimaryGeometry: true as const,
  };
  const origin = { x: 9, y: team === "red" ? 3 : 29 };
  const deploy = deploymentTime("miner");
  let best: MinerTarget | undefined;
  let bestHealth = 0, bestExposure = 0, bestCoverage = 0, bestTravel = 0;
  for (const target of targets) {
    const hit =
      target.kind === "tower"
        ? minerCrownDamage(card.damage)
        : card.damage;
    const reach = attackReach(body, target);
    const red = team === "red";
    const centerX = red ? target.x : 18 - target.x;
    const centerY = red ? target.y : 32 - target.y;
    // Every legal landing is within reach of this target. The triangle
    // inequality bounds all arrival times, so one ordered forecast suffices.
    const latest = (distance(origin, target) + reach) / miner.travelSpeed + deploy + card.interval;
    let packets: ReturnType<typeof healthPackets> | undefined;
    for (const offset of offsets) {
      const x = Math.max(0.7, Math.min(17.3, centerX + offset.x));
      const y = Math.max(0.7, Math.min(31.3, centerY + offset.y));
      body.x = red ? x : 18 - x;
      body.y = red ? y : 32 - y;
      const point = { x: body.x, y: body.y };
      if (
        !context.legal(point) ||
        distance(point, target) > reach
      )
        continue;
      let selected: Entity | undefined;
      for (const enemy of visible)
        if (
          primaryCandidateVisible(body, enemy) &&
          (!selected || comparePrimaryTargets(body, enemy, selected) < 0)
        )
          selected = enemy;
      if (selected?.id !== target.id) continue;
      const travel = distance(origin, point) / miner.travelSpeed;
      const ready = travel + deploy + card.interval;
      if (context.remaining < ready) continue;
      packets ??= healthPackets(target, projectiles, areas, entities, latest);
      let committed = 0;
      const cutoff = impactSteps(ready);
      for (const packet of packets) {
        if (packet.step > cutoff) break;
        committed += packet.healing ? -packet.damage : packet.damage;
      }
      const health = target.hp + (target.shield ?? 0) - committed;
      if (health <= 0) continue;
      if (target.king && !target.active && hasPrincess && health > hit)
        continue;
      // Miner has no body before arrival. Ignore blasts and areas that end
      // while underground, but avoid known hazards at the landing site.
      if (unsafeLanding(point, travel, radius, team, projectiles, areas)) continue;
      let exposure = 0,
        kingCoverage = 0;
      for (const enemy of enemies) {
        if (enemy.king && distance(point, enemy) <= attackReach(enemy, body))
          kingCoverage++;
        if (
          enemy.damage <= 0 ||
          !enemy.active ||
          (enemy.card !== "tower" && CARD_MAP[enemy.card].buildingsOnly)
        )
          continue;
        // A nearby moving defender gets one second of reaction allowance.
        if (
          distance(point, enemy) <=
          attackReach(enemy, body) + enemy.speed
        ) {
          exposure += enemy.damage / enemy.interval;
          if (enemy.damage >= card.hp) exposure = Infinity;
        }
      }
      const swings = Math.min(5, Math.ceil(health / hit));
      if (
        exposure * (deploy + swings * card.interval) >
        card.hp
      )
        continue;
      const score =
        target.kind === "tower" && health <= hit
          ? 8
          : target.kind === "tower" && health <= hit * 3
            ? 5
            : target.card === "elixir-collector"
              ? 4.5
              : 2.5;
      // Keep the first exact tie, matching a stable sort.
      if (best && (best.score - score || health - bestHealth ||
          exposure - bestExposure || kingCoverage - bestCoverage || travel - bestTravel) >= 0)
        continue;
      best = { point, target: target.id, score };
      bestHealth = health;
      bestExposure = exposure;
      bestCoverage = kingCoverage;
      bestTravel = travel;
    }
  }
  return best;
}

function unsafeLanding(point: Point, travel: number, radius: number, team: Team,
  projectiles: readonly Projectile[], areas: readonly AreaEffect[]) {
  for (const p of projectiles) {
    if (p.team !== team && !p.decorative && p.remaining + (p.delay ?? 0) >= travel &&
        p.splash > 0 && (p.damage > 0 || p.stun > 0) &&
        Math.hypot(point.x - p.tx, point.y - p.ty) <= p.splash + radius) return true;
  }
  for (const area of areas) {
    if (area.team !== team && area.remaining >= travel && !area.freezeOnCast &&
        hazards.has(area.card) && distance(point, area) <= area.radius + radius) return true;
  }
  return false;
}
