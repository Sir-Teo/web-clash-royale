import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import type { CardId } from "./cards";
import { deploymentRadius } from "./deployment";
import {
  approachingBuildingThreat,
  buildingSpellDanger,
} from "./building-investment";
import { CURRENT_RULES, MAX_ELIXIR, PRODUCTION_RULES, FURNACE_RULES } from "./match-pacing";

// The reworked Goblin Hut needs a threat. It belongs in the defensive plan.
export const isSpawnerCard = (card: CardId, version = CURRENT_RULES) =>
  card === "barbarian-hut" || (version < FURNACE_RULES && card === "furnace") ||
  (version < PRODUCTION_RULES && card === "goblin-hut");

const hutOffsets = [[0, 0], [-2.5, 0], [2.5, 0], [0, -2.5], [-2.5, -2.5], [2.5, -2.5]] as const;

interface SpawnerContext {
  team: Team;
  rulesVersion?: number;
  cards: readonly { id: CardId; played: CardId; cost: number | null }[];
  remaining: number;
  overtime: boolean;
  entities: readonly Entity[];
  projectiles: readonly Projectile[];
  areas: readonly AreaEffect[];
  legal: (card: CardId, point: Point) => boolean;
}
export interface SpawnerPlan {
  id: CardId;
  card: CardId;
  point: Point;
  requiredElixir: number;
}

/** A quiet-field reinforcement plan can reserve elixir before a hut is affordable. */
export function spawnerPlan(context: SpawnerContext): SpawnerPlan | undefined {
  const { team, entities, projectiles, areas, legal } = context;
  if (
    context.overtime ||
    context.remaining < 30 ||
    approachingBuildingThreat(team, entities)
  )
    return;
  if (
    !entities.some(
      (entity) =>
        entity.team === team &&
        entity.kind === "tower" &&
        entity.king &&
        entity.hp > 0,
    )
  )
    return;
  let best: SpawnerPlan | undefined;
  for (const { id, played, cost } of context.cards) {
    if (cost === null || cost + 2 > MAX_ELIXIR ||
        (best && cost + 2 >= best.requiredElixir) ||
        !isSpawnerCard(played, context.rulesVersion)) continue;
    if (entities.some(e => e.team === team && e.card === played && e.hp > 0)) continue;
    const radius = deploymentRadius(played, context.rulesVersion);
    for (const [dx, dy] of hutOffsets) {
      const point = team === "red" ? { x: 9 + dx, y: 10 + dy } : { x: 9 - dx, y: 22 - dy };
      if (!legal(played, point) || buildingSpellDanger(point, radius, team, projectiles, areas)) continue;
      best = { id, card: played, point, requiredElixir: cost + 2 };
      break;
    }
  }
  return best;
}
