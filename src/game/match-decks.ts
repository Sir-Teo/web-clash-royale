import type { CardId } from "./cards";
import { lessons } from "./training";
import type { Mode } from "./engine";
import { validDeck } from "./playable-cards";
import type { Profile, RecordEntry } from "./profile";

export interface DeckSelection {
  activeDeck: number;
  deck: CardId[];
  decks: CardId[][];
}

export interface PracticeSourceDeck {
  readonly recordedEvolution?: Profile["evolution"];
  /** Only the player selecting this temporary trial may use these forms. */
  readonly trialForms?: Readonly<Pick<Profile, "hero" | "evolution">>;
  readonly name: string;
  readonly style: string;
  readonly deck: readonly CardId[];
  readonly category?:
    "Shared deck" | "Recorded deck" | "Shared replay" | "Card trial";
}

export interface PracticeOpponent {
  recordedEvolution?: Profile["evolution"];
  format?: import("./draft").Format;
  classicPool?: import("./draft").ClassicPool;
  name: string;
  style: string;
  mode: Mode;
  deck: CardId[];
  playerDeck?: CardId[];
  openingSeed?: number;
  selection?: Readonly<{
    playerChoice: string;
    opponentIndex: number;
    previousDeck?: PracticeSourceDeck;
  }>;
}

/** Card order is part of a deck, and selecting another saved slot is an action. */
export function isActiveDeck(
  profile: Pick<Profile, "activeDeck" | "deck">,
  deck: readonly CardId[],
  slot: number,
) {
  return (
    slot === profile.activeDeck &&
    deck.length === profile.deck.length &&
    deck.every((id, index) => profile.deck[index] === id)
  );
}

/** Replay decks use canonical teams; history results already use the viewer's side. */
export function recordedCard(replay: RecordEntry["replay"], side: "yours" | "viewed" | "opponent", id: CardId) {
  const blue = (side !== "opponent") === (replay.perspective !== "red");
  const levels = replay.levels;
  const level = replay.lesson && !blue ? 1 : !levels ? undefined : blue ? levels[id] :
    Math.round(replay.deck.reduce((sum, card) => sum + levels[card]!, 0) / replay.deck.length);
  const evolution = blue ? replay.evolution : replay.opponentEvolution;
  const form = blue && replay.hero === id ? "hero" : evolution === id ? "evo" : "";
  return { version: replay.version, level, form } as const;
}

type TowerSetup = Pick<RecordEntry["replay"],
  "towerTroop" | "opponentTower" | "perspective" | "deck" | "levels" | "towerLevel" | "lesson">;

export function recordedTower(game: TowerSetup, side: "yours" | "viewed" | "opponent") {
  const blue = (side !== "opponent") === (game.perspective !== "red");
  const id = (blue ? game.towerTroop : game.opponentTower) ?? "princess";
  const levels = game.levels;
  if (game.lesson) return { id, level: 1, hpPercent: blue ? 100 : lessons[game.lesson - 1].hp };
  if (!levels) return { id, level: 11 };
  const average = Math.round(game.deck.reduce((sum, card) => sum + levels[card]!, 0) / game.deck.length);
  return { id, level: blue ? game.towerLevel ?? average : average };
}

export function recordedDecks(record: RecordEntry) {
  const red = record.replay.perspective === "red";
  return {
    yours: [...(red ? record.replay.enemyDeck : record.replay.deck)],
    opponent: [...(red ? record.replay.deck : record.replay.enemyDeck)],
  };
}

/** The original loadout can include a profile Evolution outside its eight cards. */
export function recordedEvolution(replay: RecordEntry["replay"], side: "yours" | "opponent") {
  const blue = (side === "yours") === (replay.perspective !== "red");
  const id = blue ? replay.evolution : replay.opponentEvolution;
  return id && (blue ? replay.deck : replay.enemyDeck).includes(id) ? id : undefined;
}

/** A fresh practice faces the selected recorded side, including red-side guests. */
export function recordedPractice(
  record: RecordEntry,
  mode: Mode = "training",
  side: "yours" | "opponent" = "opponent",
): PracticeOpponent {
  const deck = recordedDecks(record)[side];
  if (!validDeck(deck))
    throw new Error("This recording has no valid opponent deck.");
  return {
    name: (side === "yours" ? record.playerName : record.opponent) ?? "Royal Trainer",
    recordedEvolution: recordedEvolution(record.replay, side),
    style: "Recorded deck",
    mode,
    deck,
  };
}

export function useRecordedDeck(
  profile: Profile,
  record: RecordEntry,
  side: "yours" | "opponent",
  slot: number,
): DeckSelection {
  return useDeck(profile, recordedDecks(record)[side], slot);
}

/** Adopt a validated deck without aliasing the source or another saved slot. */
export function useDeck(
  profile: Profile,
  deck: readonly CardId[],
  slot: number,
): DeckSelection {
  if (
    !validDeck(deck) ||
    !Number.isInteger(slot) ||
    slot < 0 ||
    slot >= profile.decks.length
  )
    throw new Error("Choose a valid deck and saved deck slot.");
  const previous = {
    activeDeck: profile.activeDeck,
    deck: [...profile.deck],
    decks: profile.decks.map((deck) => [...deck]),
  };
  profile.decks[profile.activeDeck] = [...profile.deck];
  profile.decks[slot] = [...deck];
  profile.activeDeck = slot;
  profile.deck = [...deck];
  return previous;
}

export function restoreDeckSelection(
  profile: Profile,
  previous: DeckSelection,
) {
  if (
    !validDeck(previous.deck) ||
    previous.decks.length !== 3 ||
    !previous.decks.every(validDeck) ||
    !Number.isInteger(previous.activeDeck) ||
    previous.activeDeck < 0 ||
    previous.activeDeck >= 3
  )
    throw new Error("The previous deck selection is invalid.");
  profile.activeDeck = previous.activeDeck;
  profile.deck = [...previous.deck];
  profile.decks = previous.decks.map((deck) => [...deck]);
}
