import type { Battle } from "../game/engine";
import { cardsForRules, type CardId } from "../game/cards";
import { collectSprites, SPRITE_IDS, type SpriteId } from "./sprites";
import { LIVE_BUILDINGS } from "./buildings";

export type ArtScope = "lobby" | "match" | "peer" | "roster";

/** The current display's dependencies, independent of previously cached decks. */
export class MatchArt {
  readonly sprites = new Set<SpriteId>(["tower-princess"]);
  readonly buildings = new Set<string>(["king"]);
  private readonly cards = new Set<CardId>();

  constructor(private readonly version: number) {}

  include(id: CardId) {
    if (this.cards.has(id)) return false;
    this.cards.add(id);
    const before = this.sprites.size + this.buildings.size;
    if (cardsForRules(this.version)[id]?.kind === "building") this.buildings.add(id);
    collectSprites(this.sprites, id, this.version);
    return this.sprites.size + this.buildings.size !== before;
  }

  static forBattle(battle: Battle, scope: ArtScope) {
    const art = new MatchArt(battle.rulesVersion);
    // Deal the first load wave to visible hands before cycling to reserves.
    for (const team of ["blue", "red"] as const) {
      if (team === "red" && scope !== "match" && scope !== "roster") break;
      for (const id of battle.players[team].hand) art.include(id);
    }
    for (const id of battle.players.blue.queue) art.include(id);
    if (scope !== "peer") {
      for (const id of battle.deck) art.include(id);
      if (scope !== "lobby") {
        for (const id of battle.players.red.queue) art.include(id);
        for (const id of battle.enemyDeck) art.include(id);
      }
    }
    // Seeking or joining mid-match can reveal bodies outside the visible hand.
    for (const entity of battle.entities)
      if (entity.card !== "tower") art.include(entity.card);
    if (scope === "roster") {
      for (const id of SPRITE_IDS) art.sprites.add(id);
      for (const id of LIVE_BUILDINGS) art.buildings.add(id);
    }
    return art;
  }
}
