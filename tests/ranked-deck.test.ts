import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Battle } from "../src/game/engine";
import { STARTER_DECK, type CardId } from "../src/game/cards";
import { abilities } from "../src/game/champions";
import { loadProfile, recordBattle } from "../src/game/profile";
import {
  encodeArenaDeckLink,
  encodeGameDeckLink,
  decodeDeckCode,
} from "../src/game/deck-code";
const champions = Object.keys(abilities) as CardId[];
function makeDeck(n: number) {
  return [...champions.slice(0, n), ...STARTER_DECK.slice(n)];
}
beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
  });
});
afterEach(() => vi.unstubAllGlobals());

it.each([0, 1, 2, 3, 8])(
  "checks the active match deck with %i Champions, independent of the saved selection",
  (count) => {
    const deck = makeDeck(count);
    const p = loadProfile();
    p.deck = makeDeck(count > 2 ? 2 : 8);
    const battle = new Battle({ deck, ai: false, seed: 1, trackMastery: true });
    battle.finish("blue", "Win");
    const result = recordBattle(p, battle);
    const saved = loadProfile();
    expect(saved.history[0].replay.deck).toEqual(deck);
    expect(saved.history[0].practice).toBe(count > 2 ? true : undefined);
    expect(saved.rankedWins).toBe(count > 2 ? 0 : 1);
    expect(result.trophies).toBe(count > 2 ? 0 : 30);
    expect(saved.chests).toHaveLength(count > 2 ? 0 : 1);
    const page = "https://example.org/";
    expect(decodeDeckCode(encodeArenaDeckLink(deck, page), page)).toEqual(deck);
    if (count > 2) expect(() => encodeGameDeckLink(deck)).toThrow(/Champions/);
    else expect(decodeDeckCode(encodeGameDeckLink(deck))).toEqual(deck);
  },
);

it("preserves trophy counts on a loss with an unrestricted deck", () => {
  const profile = loadProfile();
  profile.trophies = profile.best = 350;
  const battle = new Battle({
    seed: 3,
    mode: "seven",
    deck: makeDeck(3),
    ai: false,
  });
  battle.finish("red", "Loss");
  expect(recordBattle(profile, battle).trophies).toBe(0);
  expect(profile.trophies).toBe(350);
});

it("keeps unrestricted friendly and Training results distinct from practice", () => {
  const profile = loadProfile();
  for (const friendly of [true, false]) {
    const battle = new Battle({
      seed: 4,
      mode: friendly ? "classic" : "training",
      deck: makeDeck(8),
      ai: false,
    });
    battle.finish("blue", "Win");
    expect(recordBattle(profile, battle, { friendly }).chest).toBe(null);
    expect(profile.history[0].practice).toBeUndefined();
  }
  expect(profile.trophies).toBe(0);
});
