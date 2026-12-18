import { emptyInventory, upgradeInfo } from "../src/game/collection";
import { isEvolution } from "../src/game/evolutions";
import { isHero } from "../src/game/heroes";
import { isChampion } from "../src/game/champions";

import { describe, expect, it } from "vitest";
import { CARDS } from "../src/game/cards";
import { collectionCards, emptyFilters, collectionArena } from "../src/ui/card-collection";

const ids = (query: Parameters<typeof collectionCards>[0]) =>
  collectionCards(query).map((card) => card.id);

describe("card collection browsing", () => {
  it.each([
    ["pekka", ["mini-pekka", "pekka"]],
    ["  Mini   Pekka  ", ["mini-pekka"]],
    ["P.E.K.K.A", ["mini-pekka", "pekka"]],
    ["three-musketeers", ["three-musketeers"]],
    ["BÁBY DRÁGON", ["baby-dragon"]],
  ])("finds cards using the plain name %s", (search, expected) => {
    expect(ids({ search: search as string })).toEqual(expected);
  });
  it("combines type, cost and name instead of broadening another filter", () => {
    expect(ids({ kind: "spell", cost: 4 })).toEqual([
      "fireball",
      "freeze",
      "poison",
    ]);
    expect(ids({ kind: "spell", cost: 4, search: "fire" })).toEqual([
      "fireball",
    ]);
    expect(ids({ kind: "troop", cost: 4, search: "fire" })).toEqual([]);
    expect(ids({ kind: "building", cost: 9 })).toEqual([]);
  });
  it("sorts equal-cost cards by name in both elixir directions", () => {
    const names = CARDS.filter(
      (card) => card.kind === "troop" && card.cost === 4,
    )
      .map((card) => card.name)
      .sort((a, b) => a.localeCompare(b, "en", { ignorePunctuation: true, sensitivity: "base" }));
    for (const order of ["cost-asc", "cost-desc"] as const)
      expect(
        collectionCards({ kind: "troop", cost: 4, order }).map((c) => c.name),
      ).toEqual(names);
  });
  it("orders the whole collection by increasing and decreasing elixir", () => {
    for (const order of ["cost-asc", "cost-desc"] as const) {
      const cards = collectionCards({ order });
      expect(cards).toHaveLength(CARDS.length);
      expect(new Set(cards.map((c) => c.id)).size).toBe(CARDS.length);
      for (let i = 1; i < cards.length; i++)
        expect(
          (cards[i].cost - cards[i - 1].cost) * (order === "cost-asc" ? 1 : -1),
        ).toBeGreaterThanOrEqual(0);
      expect(cards[0].id).toBe(
        order === "cost-asc" ? "electro-spirit" : "three-musketeers",
      );
    }
  });
  it("sorts by name and leaves the source roster and default order intact", () => {
    const original = structuredClone(CARDS);
    expect(collectionCards({ order: "name" })[0].name).toBe("Archer Queen");
    expect(collectionCards({ order: "name" }).at(-1)!.name).toBe("Zappies");
    collectionCards({ order: "cost-desc" });
    collectionCards({ order: "rarity" });
    collectionCards({ order: "rarity-desc" });
    expect(CARDS).toEqual(original);
    const defaults = collectionCards();
    expect(defaults).toEqual(CARDS);
    expect(defaults).not.toBe(CARDS);
  });
  it("groups rarities before elixir while retaining name ties", () => {
    expect(ids({ search: "goblin", order: "rarity" })).toEqual([
      "goblins",
      "spear-goblins",
      "goblin-gang",
      "dart-goblin",
      "goblin-cage",
      "goblin-demolisher",
      "goblin-hut",
      "goblin-curse",
      "goblin-barrel",
      "goblin-drill",
      "goblin-giant",
      "goblin-machine",
      "goblinstein",
    ]);
  });
  it("combines rarity ordering with cost and kind filters", () => {
    expect(ids({ kind: "spell", cost: 3, order: "rarity" })).toEqual([
      "arrows",
      "royal-delivery",
      "earthquake",
      "clone",
      "goblin-barrel",
      "tornado",
      "vines",
    ]);
  });
  it("puts higher rarities first while keeping elixir and name order within each tier", () => {
    expect(ids({ search: "goblin", order: "rarity-desc" })).toEqual([
      "goblinstein",
      "goblin-machine",
      "goblin-curse",
      "goblin-barrel",
      "goblin-drill",
      "goblin-giant",
      "dart-goblin",
      "goblin-cage",
      "goblin-demolisher",
      "goblin-hut",
      "goblins",
      "spear-goblins",
      "goblin-gang",
    ]);
  });
  it("combines reversed rarity groups with spell and exact-cost filters", () => {
    expect(ids({ kind: "spell", cost: 3, order: "rarity-desc" })).toEqual([
      "clone",
      "goblin-barrel",
      "tornado",
      "vines",
      "earthquake",
      "arrows",
      "royal-delivery",
    ]);
  });
  it("treats whitespace as an empty search and retains every eligible card", () => {
    expect(ids({ search: " \t\n ", kind: "building" })).toEqual(
      CARDS.filter((card) => card.kind === "building").map((card) => card.id),
    );
  });
});

it("matches the package Goblin group and intersects traits with rarity, type and cost", () => {
  const filters = emptyFilters();
  filters.traits.add("goblin");
  expect(ids({ filters })).toHaveLength(14);
  expect(ids({ filters })).toContain("suspicious-bush");
  filters.rarities.add("Champion");
  filters.rarities.add("Epic");
  expect(ids({ filters, kind: "spell", cost: 3 })).toEqual(["goblin-barrel"]);
  filters.traits.add("hero");
  expect(ids({ filters })).toContain("goblinstein");
});

it("uses owned levels, Wild Cards and affordable gold for upgrade filters", () => {
  const filters = emptyFilters();
  filters.traits.add("upgrade");
  const inventory = emptyInventory();
  const { required, cost } = upgradeInfo(inventory, "knight");
  inventory.copies.knight = required - 1;
  inventory.wild.Common = 1;
  expect(ids({ filters, inventory, gold: cost })).toContain("knight");
  expect(ids({ filters, inventory, gold: cost - 1 })).not.toContain("knight");
  inventory.levels.knight = 14;
  expect(ids({ filters, inventory, gold: cost })).not.toContain("knight");
  expect(ids({ order: "level", inventory })[0]).toBe("knight");
});

it("sorts the complete roster by arena, level and supported forms", () => {
  const inventory = emptyInventory();
  for (const order of ["arena", "level", "evolution", "hero"] as const) {
    const cards = collectionCards({ order, inventory });
    expect(new Set(cards).size).toBe(CARDS.length);
    const ranks = cards.map(card => {
      if (order === "arena") return collectionArena(card);
      if (order === "level") return -upgradeInfo(inventory, card.id).level;
      return Number(!(order === "hero" ? isHero(card.id) || isChampion(card.id) : isEvolution(card.id)));
    });
    expect(ranks.every(Number.isFinite)).toBe(true);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  }
});
