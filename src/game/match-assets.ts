import type { Battle } from "./battle-core";
import type { CardId } from "./cards";
import { deathEffects } from "./death-effects";
import { summonProfile } from "./summon-clock";

export type MatchScope = "lobby" | "match" | "peer" | "roster";

export function* visibleHands(battle: Battle, scope: MatchScope): Generator<CardId> {
  yield* battle.players.blue.hand;
  if (scope === "match" || scope === "roster") yield* battle.players.red.hand;
}

/** Visible hands first. In a peer match, only the joining snapshot knows
 * the player's actual cards. Neither constructor deck represents a reveal. */
export function* visibleCards(battle: Battle, scope: MatchScope): Generator<CardId> {
  const { blue, red } = battle.players;
  yield* visibleHands(battle, scope);
  yield* blue.queue;
  if (scope !== "peer") {
    yield* battle.deck;
    if (scope !== "lobby") {
      yield* red.queue;
      yield* battle.enemyDeck;
    }
  }
  for (const { card } of battle.entities) if (card !== "tower") yield card;
}

/** Troops with their own combat sounds and artwork outside the deck. */
export function* summonedCards(id: CardId, version: number): Generator<CardId> {
  const wave = summonProfile(id, version);
  if (wave) yield wave.child as CardId;
  else if (id === "golem" || id === "lava-hound") yield deathEffects(version)[id].card;
  else if (id === "battle-ram") yield "barbarians";
  else if (id === "graveyard") yield "skeletons";
  else if (id === "goblin-barrel") yield "goblins";
  else if (id === "goblin-gang") {
    yield "goblins";
    yield "spear-goblins";
  }
}
