import settings from "./apk-interactions.json" with { type: "json" };
import type { CardId } from "./cards";

import abilities from "./apk-champions.json" with { type: "json" };
export { abilities };
export const drillStats = {
  middle: Math.floor(settings.miner.VariableDamage2 * 256 / 100),
  maximum: Math.floor(settings.miner.VariableDamage3 * 256 / 100),
  bomb: Math.floor(settings.miner.BaseDamage * 256 / 100),
};
export type Champion = keyof typeof abilities;
export const isChampion = (id: CardId | "tower"): id is Champion =>
  Object.hasOwn(abilities, id);
// Saved decks, replays and friendly battles can use any eight distinct cards.
export const MAX_RANKED_CHAMPIONS = 2;
export const exceedsChampionLimit = (deck: readonly CardId[]) =>
  deck.filter(isChampion).length > MAX_RANKED_CHAMPIONS;

export const abilityCharges = (id: Champion) => settings.casts[id].charges;
