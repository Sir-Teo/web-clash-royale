import { classicDeckName, formats } from "../game/draft";
import { cardsForRules } from "../game/cards";
import type { Mode } from "../game/engine";
import type { RecordEntry } from "../game/profile";

export interface HistoryQuery {
  search: string;
  result: RecordEntry["winner"] | "all";
  mode: Mode | "all";
  type: "all" | "ai" | "friend" | "practice";
}

const battleType = (record: RecordEntry) =>
  record.practice
    ? "practice"
    : (record.opponentType ??
      // Before named AI opponents, only friendly records stored a name/room.
      (record.opponent || record.matchId ? "friend" : "ai"));

// Keep names in every script; ignore accents, spacing and card punctuation.
const searchable = (text: string) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

// A separator preserves field boundaries even for punctuation-free queries.
function searchText(record: RecordEntry) {
  const { replay } = record;
  const cards = cardsForRules(replay.version);
  const fields = [record.playerName ?? "", record.opponent ?? "Royal Trainer"];
  if (record.practiceFormat) fields.push(formats[record.practiceFormat]);
  if (record.practiceFormat === "classic")
    fields.push(classicDeckName(replay.deck) ?? "", classicDeckName(replay.enemyDeck) ?? "");
  for (const id of replay.deck) fields.push(cards[id].name);
  for (const id of replay.enemyDeck) fields.push(cards[id].name);
  return fields.map(searchable).join("\0");
}

/** Keep original positions: filtered rows must still open the correct recording. */
export function historyMatches(
  history: readonly RecordEntry[],
  {
    search = "",
    result = "all",
    mode = "all",
    type = "all",
  }: Partial<HistoryQuery> = {},
  // The open log owns the index. Closing it releases the names and decks.
  index?: Map<RecordEntry, string>,
) {
  const terms = search ? search.split(/\s+/u).map(searchable).filter(Boolean) : [];
  const matches: { record: RecordEntry; index: number }[] = [];
  for (let i = 0; i < history.length; i++) {
    const record = history[i];
    if (
      (result !== "all" && record.winner !== result) ||
      (mode !== "all" && record.mode !== mode) ||
      (type !== "all" && battleType(record) !== type)
    ) continue;
    if (terms.length) {
      let text = index?.get(record);
      if (text === undefined) {
        text = searchText(record);
        index?.set(record, text);
      }
      if (!terms.every(term => text.includes(term))) continue;
    }
    matches.push({ record, index: i });
  }
  return matches;
}
