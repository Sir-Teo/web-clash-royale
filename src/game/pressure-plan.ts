import type { CardId } from "./cards";
import type { AreaEffect, Entity, Point, Projectile, Team } from "./engine";
import { MAX_ELIXIR } from "./match-pacing";

export const pressureCost = (cost: number) => cost + 2;
// Three Musketeers and their Mirror may need the entire available bar.
export const armyCost = (cost: number) => Math.min(MAX_ELIXIR, pressureCost(cost));

export interface PressureContext {
  rulesVersion?: number;
  team: Team;
  cards: readonly { id: CardId; played: CardId; cost: number | null }[];
  remaining: number;
  entities: readonly Entity[];
  projectiles: readonly Projectile[];
  areas: readonly AreaEffect[];
  legal: (card: CardId, point: Point) => boolean;
}
export interface PressurePlan {
  id: CardId;
  point: Point;
  requiredElixir: number;
}

export interface CrownPlan extends PressurePlan {
  target: number;
}
