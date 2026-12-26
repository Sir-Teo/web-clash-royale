import { beforeEach, describe, expect, it, vi } from "vitest";
import { CARDS, STARTER_DECK, PRESETS, type CardId } from "../src/game/cards";
import {
  decodeDeckCode,
  encodeDeckCode,
  encodeArenaDeckLink,
  encodeGameDeckLink,
  DECK_CODE_PREFIX,
  MAX_DECK_CODE_BYTES,
} from "../src/game/deck-code";
import { loadProfile, saveProfile } from "../src/game/profile";
import { useDeck, restoreDeckSelection } from "../src/game/match-decks";
const stored = new Map<string, string>();
beforeEach(() => {
  stored.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: vi.fn((key: string, value: string) => stored.set(key, value)),
  });
});

describe("portable deck codes", () => {
  it("round-trips exact order and every card using stable card IDs", () => {
    for (const card of CARDS) {
      const deck = [
        card.id,
        ...CARDS.filter((c) => c.id !== card.id)
          .slice(0, 7)
          .map((c) => c.id),
      ];
      const code = encodeDeckCode(deck);
      expect(code.startsWith(DECK_CODE_PREFIX)).toBe(true);
      expect(decodeDeckCode(code)).toEqual(deck);
      expect(code).toContain(card.id);
    }
    expect(encodeDeckCode(STARTER_DECK)).toBe(
      DECK_CODE_PREFIX + STARTER_DECK.join(","),
    );
  });
  it("accepts pasted whitespace between card IDs without changing their order", () => {
    const code = ` \n${DECK_CODE_PREFIX}${STARTER_DECK.join(",\n ")} \n`;
    expect(decodeDeckCode(code)).toEqual(STARTER_DECK);
    const deck = decodeDeckCode(encodeDeckCode(STARTER_DECK));
    deck[0] = "rocket";
    expect(STARTER_DECK[0]).toBe("knight");
  });
  it("rejects unrelated, future, oversized, duplicate and unsupported codes", () => {
    for (const code of [
      "",
      "CR1.invite",
      "BRA-DECK-2:" + STARTER_DECK.join(","),
      "{}",
      "x".repeat(MAX_DECK_CODE_BYTES + 1),
      DECK_CODE_PREFIX + STARTER_DECK.slice(1).join(","),
      DECK_CODE_PREFIX + Array(8).fill("knight").join(","),
      DECK_CODE_PREFIX + ["toString", ...STARTER_DECK.slice(1)].join(","),
      DECK_CODE_PREFIX + ["<script>", ...STARTER_DECK.slice(1)].join(","),
    ])
      expect(() => decodeDeckCode(code)).toThrow();
    expect(() => encodeDeckCode(["knight"])).toThrow();
  });
  it("does not write progress while copying or previewing", () => {
    const profile = loadProfile(),
      before = structuredClone(profile);
    decodeDeckCode(encodeDeckCode(profile.deck));
    expect(profile).toEqual(before);
    expect(localStorage.setItem).not.toHaveBeenCalled();
  });
  it("adopts into a selected slot, preserves all other progress and reloads", () => {
    const profile = loadProfile();
    profile.gold = 2345;
    profile.trophies = 123;
    profile.chests = ["gold"];
    const before = structuredClone(profile),
      deck = decodeDeckCode(encodeDeckCode(PRESETS[1].deck));
    useDeck(profile, deck, 2);
    expect(profile.activeDeck).toBe(2);
    expect(profile.deck).toEqual(deck);
    expect(profile.decks[2]).toEqual(deck);
    expect(profile.decks[0]).toEqual(before.decks[0]);
    expect(profile.decks[1]).toEqual(before.decks[1]);
    expect(profile.gold).toBe(before.gold);
    expect(profile.trophies).toBe(before.trophies);
    expect(profile.chests).toEqual(before.chests);
    expect(profile.history).toEqual(before.history);
    deck[0] = "rocket";
    expect(profile.deck).toEqual(PRESETS[1].deck);
    saveProfile(profile);
    expect(loadProfile()).toEqual(profile);
  });
  it("restores the full previous selection with independent Undo arrays", () => {
    const profile = loadProfile();
    profile.deck[0] = "rocket";
    const before = structuredClone(profile),
      undo = useDeck(profile, PRESETS[1].deck, 1);
    restoreDeckSelection(profile, undo);
    expect(profile).toEqual(before);
    undo.deck[0] = "rage";
    undo.decks[0][0] = "rage";
    expect(profile).toEqual(before);
  });
  it("rejects bad cards or a bad destination before mutation", () => {
    const profile = loadProfile(),
      before = structuredClone(profile);
    for (const slot of [-1, 3, 0.5, NaN])
      expect(() => useDeck(profile, STARTER_DECK, slot)).toThrow();
    expect(() => useDeck(profile, Array(8).fill("knight"), 0)).toThrow();
    expect(() =>
      useDeck(
        profile,
        ["constructor", ...STARTER_DECK.slice(1)] as CardId[],
        0,
      ),
    ).toThrow();
    expect(profile).toEqual(before);
  });
});

describe("shared deck links", () => {
  const page = "https://arena.example/play/?debug=true#battle=private";
  const ids =
    "26000000;26000001;26000003;26000014;26000018;28000000;28000001;26000002";
  const deep = "clashroyale://copyDeck?deck=" + ids;
  const prefix = "https://link.clashroyale.com/en/?";
  it("round-trips the full playable roster in both formats without leaking invite data", () => {
    for (const card of CARDS) {
      const deck = [
        card.id,
        ...STARTER_DECK.filter((id) => id !== card.id).slice(0, 7),
      ];
      const game = encodeGameDeckLink(deck);
      const arena = encodeArenaDeckLink(deck, page);
      expect(decodeDeckCode(game)).toEqual(deck);
      expect(decodeDeckCode(arena, page)).toEqual(deck);
      expect(arena).not.toMatch(/private|battle=|debug/);
    }
    expect(encodeGameDeckLink(STARTER_DECK)).toBe(prefix + deep);
    expect(
      encodeGameDeckLink([
        "wizard",
        "hog-rider",
        "furnace",
        "heal",
        "cannon",
        "spirit-empress",
        "mirror",
        "barbarian-king",
      ]),
    ).toContain(
      "26000017;26000021;27000010;28000016;27000000;28000025;28000006;26000108",
    );
  });
  it("applies the two-Champion limit only to external links", () => {
    const two: CardId[] = ["archer-queen", "monk", ...STARTER_DECK.slice(2)];
    expect(decodeDeckCode(encodeGameDeckLink(two))).toEqual(two);
    const extra: CardId[] = ["boss-bandit", ...STARTER_DECK.slice(1)];
    const three: CardId[] = ["boss-bandit", ...two.slice(0, 7)];
    const extraId = encodeGameDeckLink(extra).split("deck=")[1].split(";")[0];
    const incoming = encodeGameDeckLink(two).replace(/;[0-9]+$/, ";" + extraId);
    expect(() => encodeGameDeckLink(three)).toThrow("3 Champions");
    expect(() => decodeDeckCode(incoming)).toThrow("3 Champions");
    expect(decodeDeckCode(encodeDeckCode(three))).toEqual(three);
    expect(decodeDeckCode(encodeArenaDeckLink(three, page), page)).toEqual(three);
  });
  it("accepts localized, escaped and native links with optional loadout metadata", () => {
    for (const link of [
      deep,
      prefix + encodeURIComponent(deep),
      prefix + deep.replaceAll(";", "%3B"),
      "https://link.clashroyale.com/fr?" +
        deep +
        "&slots=1;0;0;0;0;0;0;0&tt=159000000&id=abc",
    ])
      expect(decodeDeckCode(link)).toEqual(STARTER_DECK);
  });
  it("rejects unrelated links, ambiguous decks, malformed payloads and unavailable IDs", () => {
    for (const link of [
      prefix + deep + "&deck=" + ids,
      prefix + deep + ";26000010",
      prefix + "clashroyale%3A%xx",
      prefix + deep.replace("26000001", "26000000"),
      prefix + deep.replace("26000001", "26000078"),
      prefix + deep.replace("26000001", "026000001"),
      prefix + deep.replace("copyDeck", "invite"),
      prefix.replace(".com/", ".com.example/") + deep,
      encodeArenaDeckLink(STARTER_DECK, page).replace("/play/", "/other/"),
    ])
      expect(() => decodeDeckCode(link, page)).toThrow();
  });
});
