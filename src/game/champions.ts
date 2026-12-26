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

// Level 11 values used by both battle resolution and the collection. The
// grab, link, rescue and third punch are local combat values. Only the dash
// and drill amounts below are derived from the package's damage columns.
export const championStats = {
  grab: 435,
  grabRadius: 5.5,
  link: 94,
  linkTower: 23,
  linkSeconds: 3.5,
  linkInterval: 0.5,
  rescue: 320,
  punch: 422,
  goldenDash: Math.floor(settings.golden.DashDamage * 256 / 100),
  bossDash: Math.floor(settings.boss.DashDamage * 256 / 100),
  cooldown: 3,
  skeletons: 6,
  soulLimit: 10,
};
export const skeletonCount = (souls = 0) =>
  championStats.skeletons + Math.min(championStats.soulLimit, souls);

export function championHits(id: Champion): [string, number][] {
  switch (id) {
    case "barbarian-king": return [["Grab damage", championStats.grab]];
    case "boss-bandit": return [["Dash damage", championStats.bossDash]];
    case "goblinstein": return [["Link per hit", championStats.link], ["Link per tower hit", championStats.linkTower]];
    case "golden-knight": return [["Dash damage", championStats.goldenDash]];
    case "little-prince": return [["Rescue damage", championStats.rescue]];
    case "mighty-miner": return [["Stage 2 damage", drillStats.middle],
      ["Stage 3 damage", drillStats.maximum], ["Bomb damage", drillStats.bomb]];
    case "monk": return [["Third punch", championStats.punch]];
    default: return [];
  }
}
