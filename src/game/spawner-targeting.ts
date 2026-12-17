import { fundingTicks, pressureCost, type PressureContext, type PressurePlan } from "./pressure-plan";
import type { CardId } from "./cards";
import { deploymentRadius } from "./deployment";
import {
  approachingBuildingThreat,
  buildingSpellDanger,
} from "./building-investment";
import { COMBAT_STEP, CURRENT_RULES, MAX_ELIXIR, PRODUCTION_RULES, FURNACE_RULES } from "./match-pacing";

// The reworked Goblin Hut needs a threat. It belongs in the defensive plan.
export const isSpawnerCard = (card: CardId, version = CURRENT_RULES) =>
  card === "barbarian-hut" || (version < FURNACE_RULES && card === "furnace") ||
  (version < PRODUCTION_RULES && card === "goblin-hut");

const hutOffsets = [[0, 0], [-2.5, 0], [2.5, 0], [0, -2.5], [-2.5, -2.5], [2.5, -2.5]] as const;

interface SpawnerContext extends PressureContext {
  overtime: boolean;
}
export interface SpawnerPlan extends PressurePlan {
  card: CardId;
}

/** A quiet-field reinforcement plan can reserve elixir before a hut is affordable. */
export function spawnerPlan(context: SpawnerContext): SpawnerPlan | undefined {
  const { team, entities, legal } = context;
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
    if (cost === null || !isSpawnerCard(played, context.rulesVersion)) continue;
    const requiredElixir = pressureCost(cost);
    if (requiredElixir > MAX_ELIXIR || (best && requiredElixir >= best.requiredElixir)) continue;
    const wait = fundingTicks(context, requiredElixir);
    if (context.remaining + 1e-8 < 30 + wait * COMBAT_STEP) continue;
    if (entities.some(e => e.team === team && e.card === played && e.hp > 0)) continue;
    const radius = deploymentRadius(played, context.rulesVersion);
    for (const [dx, dy] of hutOffsets) {
      const point = team === "red" ? { x: 9 + dx, y: 10 + dy } : { x: 9 - dx, y: 22 - dy };
      if (!legal(played, point) || buildingSpellDanger(point, radius, context, wait)) continue;
      best = { id, card: played, point, requiredElixir };
      break;
    }
  }
  return best;
}
