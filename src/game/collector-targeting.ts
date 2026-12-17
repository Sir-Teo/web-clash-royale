import { CURRENT_RULES, canAfford } from "./match-pacing";
import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import { deploymentRadius } from "./deployment";
import {
  approachingBuildingThreat,
  buildingSpellDanger,
} from "./building-investment";
import { cardsForRules } from "./cards";

const rearColumns = [1.5, 16.5, 4, 14, 6, 12];

interface CollectorContext {
  team: Team;
  rulesVersion?: number;
  elixir: number;
  cost: number;
  remaining: number;
  overtime: boolean;
  entities: readonly Entity[];
  projectiles: readonly Projectile[];
  areas: readonly AreaEffect[];
  legal: (point: Point) => boolean;
}

/** Conservative AI economy policy; this does not change Collector mechanics. */
export function collectorTarget(context: CollectorContext): Point | undefined {
  const { team, entities, projectiles, areas, legal } = context;
  // Keep two elixir and enough regulation time for the source lifetime.
  if (
    !canAfford(context.elixir, context.cost + 2) ||
    context.overtime ||
    context.remaining < cardsForRules(context.rulesVersion ?? CURRENT_RULES)["elixir-collector"].lifetime!
  )
    return;
  if (approachingBuildingThreat(team, entities)) return;
  let king = false;
  for (const entity of entities) {
    if (entity.hp <= 0 || entity.team !== team) continue;
    if (entity.card === "elixir-collector") return;
    if (entity.kind === "tower" && entity.king) king = true;
  }
  if (!king) return;

  // Maximize clearance without sorting candidates or allocating distance lists.
  // Strict comparison preserves the column order on ties.
  const radius = deploymentRadius("elixir-collector");
  let best: Point | undefined;
  let bestGap = -Infinity;
  for (const column of rearColumns) {
    const x = team === "red" ? column : 18 - column;
    const y = team === "red" ? 1.5 : 30.5;
    let gap = Infinity;
    for (const entity of entities) {
      if (entity.team !== team || entity.kind === "troop" || entity.hp <= 0) continue;
      gap = Math.min(gap, Math.hypot(x - entity.x, y - entity.y) - entity.radius);
      if (gap <= bestGap) break;
    }
    if (gap <= bestGap) continue;
    const point = { x, y };
    if (!legal(point) || buildingSpellDanger(point, radius, team, projectiles, areas)) continue;
    best = point;
    bestGap = gap;
  }
  return best;
}
