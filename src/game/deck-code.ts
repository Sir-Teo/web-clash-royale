import { exceedsUtf8Bytes } from "./utf8-size";
import type { CardId } from "./cards";
import { isChampion, MAX_RANKED_CHAMPIONS } from "./champions";
import { validDeck } from "./playable-cards";
import cardIds from "./apk-deck-ids.json" with { type: "json" };

const cardByNumber = new Map(
  Object.entries(cardIds).map(([card, number]) => [String(number), card]),
);
const nativePrefix = "clashroyale://copyDeck?";
const gameLink =
  /^https:\/\/link\.clashroyale\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/?)?\?/i;

export const DECK_CODE_PREFIX = "BRA-DECK-1:";
export const MAX_DECK_CODE_BYTES = 512;

/** Explicit card IDs keep codes stable when the collection grows or reorders. */
export function encodeDeckCode(deck: readonly CardId[]): string {
  if (!validDeck(deck))
    throw new Error("Choose eight different supported cards.");
  return DECK_CODE_PREFIX + deck.join(",");
}

/** The external link format is more restrictive than local practice decks. */
export function gameLinkProblem(deck: readonly CardId[]): string {
  const count = deck.filter(isChampion).length;
  return count > MAX_RANKED_CHAMPIONS
    ? `This deck has ${count} Champions. Clash Royale links support up to two. Use a Browser Arena link or deck code for all eight cards.`
    : "";
}

/** Share just the eight cards. Player identity and saved loadouts stay local. */
export function encodeGameDeckLink(deck: readonly CardId[]): string {
  if (!validDeck(deck))
    throw new Error("Choose eight different supported cards.");
  const problem = gameLinkProblem(deck);
  if (problem) throw new Error(problem);
  const ids = deck.map((id) => cardIds[id as keyof typeof cardIds]);
  return (
    "https://link.clashroyale.com/en/?" + nativePrefix + "deck=" + ids.join(";")
  );
}

export function encodeArenaDeckLink(
  deck: readonly CardId[],
  page: string,
): string {
  const url = new URL(page);
  return (
    url.origin +
    url.pathname +
    "#deck=" +
    encodeURIComponent(encodeDeckCode(deck))
  );
}

function readGameLink(link: string): CardId[] {
  let payload = link.replace(gameLink, "");
  if (/^clashroyale%3a/i.test(payload)) {
    try {
      payload = decodeURIComponent(payload);
    } catch {
      throw new Error("This deck link is incomplete.");
    }
  }
  if (!payload.startsWith(nativePrefix) || payload.includes("#"))
    throw new Error("Paste a Clash Royale deck link.");
  const decks = new URLSearchParams(payload.slice(nativePrefix.length)).getAll(
    "deck",
  );
  const cards =
    decks.length === 1
      ? decks[0].split(";").map((id) => cardByNumber.get(id))
      : [];
  if (!validDeck(cards))
    throw new Error("Choose a link with eight different supported cards.");
  const problem = gameLinkProblem(cards);
  if (problem) throw new Error(problem);
  return cards;
}

export function decodeDeckCode(text: string, page?: string): CardId[] {
  if (typeof text !== "string" || exceedsUtf8Bytes(text, MAX_DECK_CODE_BYTES))
    throw new Error("Choose a deck code of 512 bytes or less.");
  let code = text.trim();
  if (gameLink.test(code) || code.startsWith(nativePrefix))
    return readGameLink(code);
  if (page && /^https?:\/\//i.test(code)) {
    const app = new URL(page);
    const prefix = app.origin + app.pathname + "#";
    if (code.startsWith(prefix)) {
      const values = new URLSearchParams(code.slice(prefix.length)).getAll(
        "deck",
      );
      code = values.length === 1 ? values[0] : "";
    }
  }
  if (!code.startsWith(DECK_CODE_PREFIX))
    throw new Error("Paste a deck link or a code starting with BRA-DECK-1:.");
  const deck = code
    .slice(DECK_CODE_PREFIX.length)
    .split(",")
    .map((id) => id.trim());
  if (!validDeck(deck))
    throw new Error("Choose a code with eight different supported cards.");
  return [...deck];
}
