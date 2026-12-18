import { emptyInventory, upgradeInfo, upgradeAvailable, type Inventory } from "../game/collection";
import { isEvolution } from "../game/evolutions";
import { isHero } from "../game/heroes";
import { isChampion } from "../game/champions";
import collection from "../game/apk-collection.json" with { type: "json" };
import { CARDS } from "../game/cards";
import type { Card } from "../game/cards";

export type CollectionOrder =
  "arena" | "level" | "hero" | "evolution" | "collection" | "cost-asc" | "cost-desc" | "name" | "rarity" | "rarity-desc";
export type CollectionKind = Card["kind"] | "all";
export const cardTraits = {
  evolution: "Evolution",
  hero: "Hero & Champion",
  goblin: "Goblin",
  upgrade: "Upgrade Available",
} as const;
export type CardTrait = keyof typeof cardTraits;
export const cardRarities = ["Common", "Rare", "Epic", "Legendary", "Champion"] as const;
export interface CardFilters {
  traits: Set<CardTrait>;
  rarities: Set<Card["rarity"]>;
}
export const emptyFilters = (): CardFilters => ({ traits: new Set(), rarities: new Set() });

// csv_logic/card_groups.toml, Goblins.PlayableCards. Suspicious Bush belongs
// to this group even though its display name doesn't contain "Goblin".
const goblins = new Set<Card["id"]>([
  "goblins", "spear-goblins", "dart-goblin", "goblin-gang", "goblin-giant",
  "goblin-demolisher", "goblin-hut", "goblin-cage", "goblin-drill", "goblin-barrel",
  "suspicious-bush", "goblin-curse", "goblin-machine", "goblinstein",
]);
export const collectionArena = (card: Card) =>
  collection.unlock[card.id as keyof typeof collection.unlock];
const heroOrChampion = (card: Card) => isHero(card.id) || isChampion(card.id);

export interface CollectionQuery {
  filters: CardFilters;
  inventory: Inventory;
  gold: number;
  search: string;
  kind: CollectionKind;
  cost: number | "all";
  order: CollectionOrder;
}

// Treat plain-name typing and the punctuation on native card names alike.
const searchable = (text: string) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const SEARCHABLE_NAMES = new Map<Card["id"], string>(
  CARDS.map((card) => [card.id, searchable(card.name)]),
);
const nameCollator = new Intl.Collator("en", {
  sensitivity: "base",
  ignorePunctuation: true,
});
const byName = (a: Card, b: Card) => nameCollator.compare(a.name, b.name);
const rarityRank: Record<Card["rarity"], number> = {
  Common: 0,
  Rare: 1,
  Epic: 2,
  Legendary: 3,
  Champion: 4,
};

export function collectionCards({
  filters,
  inventory,
  gold = 0,
  search = "",
  kind = "all",
  cost = "all",
  order = "collection",
}: Partial<CollectionQuery> = {}): Card[] {
  const query = searchable(search);
  const traits = filters?.traits;
  const bag = inventory ?? (traits?.has("upgrade") || order === "level" ? emptyInventory() : undefined);
  const matches = CARDS.filter(
    (card) =>
      (kind === "all" || card.kind === kind) &&
      (cost === "all" || card.cost === cost) &&
      (query === "" || SEARCHABLE_NAMES.get(card.id)!.includes(query)) &&
      (!filters?.rarities.size || filters.rarities.has(card.rarity)) &&
      (!traits?.has("hero") || heroOrChampion(card)) &&
      (!traits?.has("evolution") || isEvolution(card.id)) &&
      (!traits?.has("goblin") || goblins.has(card.id)) &&
      (!traits?.has("upgrade") || upgradeAvailable(upgradeInfo(bag!, card.id), gold)),
  );
  if (order === "level" || order === "hero" || order === "evolution" || order === "arena") {
    const rank = (card: Card) => {
      if (order === "arena") return collectionArena(card);
      if (order === "level") return -upgradeInfo(bag!, card.id).level;
      return Number(!(order === "hero" ? heroOrChampion(card) : isEvolution(card.id)));
    };
    const ranks = new Map(matches.map(c => [c, rank(c)]));
    return matches.sort((a, b) => ranks.get(a)! - ranks.get(b)! || a.cost - b.cost || byName(a, b));
  }
  if (order === "name") return matches.sort(byName);
  if (order === "rarity" || order === "rarity-desc")
    return matches.sort(
      (a, b) =>
        (rarityRank[a.rarity] - rarityRank[b.rarity]) *
          (order === "rarity" ? 1 : -1) ||
        a.cost - b.cost ||
        byName(a, b),
    );
  if (order === "cost-asc" || order === "cost-desc")
    matches.sort(
      (a, b) =>
        (order === "cost-asc" ? a.cost - b.cost : b.cost - a.cost) ||
        byName(a, b),
    );
  return matches;
}
