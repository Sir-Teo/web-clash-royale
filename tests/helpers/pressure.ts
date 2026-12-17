import type { Battle } from "../../src/game/engine";
import type { CardId } from "../../src/game/cards";
import { REGULATION_SECONDS } from "../../src/game/match-pacing";

export function context(b: Battle) {
  return {
    team: "red" as const,
    rulesVersion: b.rulesVersion,
    remaining: b.remaining,
    overtime: b.time >= REGULATION_SECONDS,
    elixir: b.players.red.elixir,
    mode: b.mode, pacing: b.pacing, tick: b.tick,
    entities: b.entities,
    projectiles: b.projectiles,
    areas: b.areas,
    cards: b.players.red.hand.map((id) => ({
      id,
      played: b.cardForPlay("red", id) ?? id,
      cost: b.cardCost("red", id),
    })),
    legal: (card: CardId, p: { x: number; y: number }) =>
      b.canPlace("red", card, p.x, p.y).ok,
  };
}
