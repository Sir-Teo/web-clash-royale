import type { Hero } from "../game/heroes";
import type { Battle } from "../game/engine";
import { cardsForRules, type CardId } from "../game/cards";
import { collectSprites, evolutionSprite, heroVariants, SPRITE_IDS, type SpriteId } from "./sprites";
import { LIVE_BUILDINGS } from "./buildings";
import { visibleCards, type MatchScope } from "../game/match-assets";
export type ArtScope = MatchScope;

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
    if (id !== "goblin-drill" && id !== "goblin-cage" && cardsForRules(this.version)[id]?.kind === "building") this.buildings.add(id);
    collectSprites(this.sprites, id, this.version);
    return this.sprites.size + this.buildings.size !== before;
  }

  includeHero(hero: Hero) {
    const before = this.sprites.size;
    this.sprites.add(`hero-${hero}`);
    if (hero in heroVariants)
      for (const variant of heroVariants[hero as keyof typeof heroVariants])
        this.sprites.add(`hero-${variant}`);
    return this.sprites.size !== before;
  }

  includeEvolution(card: CardId) {
    const before = this.sprites.size + this.buildings.size;
    if (card === "battle-ram") this.includeEvolution("barbarians");
    if (card === "goblin-cage") this.includeEvolution("goblin-brawler");
    if (card === "cannon" || card === "mortar" || card === "tesla")
      this.buildings.add("evo-" + card);
    for (const form of [evolutionSprite(card), evolutionSprite(card, 1)]) {
      if (form) this.sprites.add(form);
    }
    return this.sprites.size + this.buildings.size !== before;
  }

  static forBattle(battle: Battle, scope: ArtScope) {
    const art = new MatchArt(battle.rulesVersion);
    for (const troop of [battle.towerTroop, battle.opponentTower])
      if (troop) art.sprites.add(`tower-${troop}`);
    for (const card of visibleCards(battle, scope)) art.include(card);
    if (scope !== "peer" && battle.hero && battle.deck.includes(battle.hero))
      art.includeHero(battle.hero);
    // A replay can display either deck at the bottom, with canonical loadouts.
    if (scope !== "peer" && battle.evolution && (battle.deck.includes(battle.evolution) ||
        (scope === "match" && battle.enemyDeck.includes(battle.evolution))))
      art.includeEvolution(battle.evolution);
    if (scope === "match" && battle.opponentEvolution)
      art.includeEvolution(battle.opponentEvolution);
    if (scope === "roster") {
      for (const id of SPRITE_IDS) art.sprites.add(id);
      for (const id of LIVE_BUILDINGS) art.buildings.add(id);
    }
    return art;
  }
}
