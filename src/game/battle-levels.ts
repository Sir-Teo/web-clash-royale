import data from "./apk-collection.json" with { type: "json" };
import { CARD_MAP, type CardId } from "./cards";
import { copiedAmount, copyLevel, mirrorAmount } from "./mirror";
import type { Entity } from "./battle-core";
import { isPlayableCard } from "./playable-cards";

export type DeckLevels = Partial<Record<CardId, number>>;
export function validLevels(
  levels: unknown,
  deck: unknown,
): levels is DeckLevels {
  return (
    Array.isArray(deck) &&
    deck.length === 8 &&
    !!levels &&
    typeof levels === "object" &&
    !Array.isArray(levels) &&
    Object.keys(levels).length === 8 &&
    deck.every((id) => {
      if (!isPlayableCard(id) || !Object.hasOwn(levels, id)) return false;
      const table = data.upgrades[CARD_MAP[id].rarity];
      const level = (levels as DeckLevels)[id];
      return (
        typeof level === "number" &&
        Number.isInteger(level) &&
        level >= table.first &&
        level < table.first + table.power.length
      );
    })
  );
}
export function deckLevels(
  deck: CardId[],
  upgrades: Record<string, number>,
): DeckLevels {
  return Object.fromEntries(
    deck.map((id) => [
      id,
      data.upgrades[CARD_MAP[id].rarity].first + (upgrades[id] ?? 0),
    ]),
  );
}
export function levelAmount(id: CardId | "tower", level: number, amount: number) {
  return amount ? Math.max(1, Math.round(amount * powerRatio(id, level))) : 0;
}

// Apply the body's current level, including changes since deployment.
// A copied body stores the Mirror level before its +1 bonus.
export function deployedAmount(e: Pick<Entity, "card" | "levelSource" | "mirrorBoost" | "battleLevel">, amount: number) {
  if (e.battleLevel === undefined) return mirrorAmount(amount, e.mirrorBoost);
  if (e.mirrorBoost) return copiedAmount(mirrorAmount(amount, true), copyLevel(e.battleLevel));
  return levelAmount(e.levelSource ?? e.card, e.battleLevel, amount);
}

export function powerRatio(id: CardId | "tower", level: number) {
  const table = data.upgrades[id === "tower" ? "Common" : CARD_MAP[id].rarity];
  return (
    table.power[Math.max(0, level - table.first)] /
    table.power[11 - table.first]
  );
}

import { isTowerTroop, towers, type TowerTroop } from "./tower-troops";
export function validTowerLevel(id: TowerTroop = "princess", level: number) {
  if (!isTowerTroop(id) || !Number.isInteger(level)) return false;
  const table = data.upgrades[towers[id].rarity as keyof typeof data.upgrades];
  return level >= table.first && level < table.first + table.power.length;
}
