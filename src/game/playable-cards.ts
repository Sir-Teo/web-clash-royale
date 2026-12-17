import { EXTRA_CARDS, EXTRA_CHILDREN } from "./extra-card-ids";
// Selectable cards only; spawned units remain internal to the simulation.
export const PLAYABLE_CARD_IDS = [
  "knight",
  "barbarians",
  "elite-barbarians",
  "ice-spirit",
  "fire-spirits",
  "ice-golem",
  "giant-skeleton",
  "guards",
  "archers",
  "giant",
  "royal-giant",
  "musketeer",
  "three-musketeers",
  "mini-pekka",
  "fireball",
  "arrows",
  "goblins",
  "goblin-gang",
  "spear-goblins",
  "dart-goblin",
  "ice-wizard",
  "princess",
  "inferno-dragon",
  "electro-wizard",
  "miner",
  "bowler",
  "dark-prince",
  "battle-ram",
  "executioner",
  "sparky",
  "lumberjack",
  "skeletons",
  "skeleton-army",
  "bomber",
  "valkyrie",
  "hog-rider",
  "baby-dragon",
  "minions",
  "bats",
  "night-witch",
  "bandit",
  "golem",
  "lava-hound",
  "mega-minion",
  "minion-horde",
  "witch",
  "wizard",
  "prince",
  "pekka",
  "balloon",
  "cannon",
  "tesla",
  "mortar",
  "bomb-tower",
  "inferno-tower",
  "x-bow",
  "elixir-collector",
  "goblin-hut",
  "tombstone",
  "furnace",
  "barbarian-hut",
  "zap",
  "freeze",
  "poison",
  "heal",
  "rage",
  "rocket",
  "lightning",
  "log",
  "tornado",
  "goblin-barrel",
  "graveyard",
  "clone",
  "mirror",
  ...EXTRA_CARDS,
] as const;
export type CardId =
  (typeof PLAYABLE_CARD_IDS)[number] | (typeof EXTRA_CHILDREN)[number] | "golemite" | "lava-pup";

const playableCards: ReadonlySet<string> = new Set(PLAYABLE_CARD_IDS);
export const isPlayableCard = (value: unknown): value is CardId =>
  typeof value === "string" && playableCards.has(value);

export const DECK_SIZE = 8;
export const HAND_SIZE = 4;

export function validDeck(value: unknown): value is CardId[] {
  if (!Array.isArray(value) || value.length !== DECK_SIZE) return false;
  // Indexed access also rejects holes in a sparse array, which every() skips.
  for (let i = 0; i < DECK_SIZE; i++) {
    if (!isPlayableCard(value[i]) || value.indexOf(value[i]) !== i) return false;
  }
  return true;
}
