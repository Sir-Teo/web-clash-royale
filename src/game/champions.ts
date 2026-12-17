import settings from "./apk-interactions.json" with { type: "json" };
import type { CardId } from "./cards";

export const abilities = {
  "archer-queen": { name: "Cloak", cost: 1 },
  "skeleton-king": { name: "Soul Summoning", cost: 2 },
  "golden-knight": { name: "Dashing Dash", cost: 1 },
  "mighty-miner": { name: "Explosive Escape", cost: 1 },
  "little-prince": { name: "Royal Rescue", cost: 3 },
  monk: { name: "Protection", cost: 1 },
  goblinstein: { name: "Lightning Link", cost: 2 },
  "boss-bandit": { name: "Getaway", cost: 1 },
  "barbarian-king": { name: "Pull", cost: 3 },
};
export type Champion = keyof typeof abilities;
export const isChampion = (id: CardId | "tower"): id is Champion =>
  Object.hasOwn(abilities, id);
export const abilityCharges = (id: Champion) => settings.casts[id].charges;
