import settings from "./apk-interactions.json" with { type: "json" };
import type { CardId } from "./cards";

import abilities from "./apk-champions.json" with { type: "json" };
export { abilities };
export type Champion = keyof typeof abilities;
export const isChampion = (id: CardId | "tower"): id is Champion =>
  Object.hasOwn(abilities, id);
export const abilityCharges = (id: Champion) => settings.casts[id].charges;
