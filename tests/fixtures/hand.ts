import type { Battle, Team } from "../../src/game/battle-core";
import type { CardId } from "../../src/game/cards";

// Combat fixtures stage specific units and spells without waiting for a cycle.
// Use an open slot so a setup cast never spends a pending draw.
export function stageCard(battle: Battle, team: Team, card: CardId) {
  const hand = battle.players[team].hand;
  const slot = hand.findIndex((_, i) => !battle.drawTicksLeft(team, i));
  if (slot < 0) throw new Error("All fixture hand slots are drawing.");
  hand[slot] = card;
  return slot;
}
