import { it, expect } from "vitest";
import { classicRotation, draftPool, Draft, classicDecks, classicDeckName } from "../src/game/draft";
import { validDeck } from "../src/game/playable-cards";
import { Battle } from "../src/game/engine";
it("identifies each of the 33 ordered Classic decks by its English title", () => {
  const names = classicDecks.map(classicDeckName);
  expect(names).toHaveLength(33);
  expect(names.every(Boolean)).toBe(true);
  expect(new Set(names).size).toBe(33);
  expect(names.slice(0, 4)).toEqual(["Girl Firepower", "Giant Muskets", "Golem Beatdown", "P.E.K.K.A Ram"]);
  expect(classicDeckName([])).toBeUndefined();
});

it.each(["draft", "picks", "classic"] as const)(
  "deals and starts reproducible %s battles",
  (format) => {
    for (let seed = 1; seed <= 100; seed++) {
      const d = new Draft(format, seed);
      expect(d.pool).toEqual(new Draft(format, seed).pool);
      expect(new Set(d.pool).size).toBe(
        format === "draft" ? 16 : format === "picks" ? 36 : 0,
      );
      for (let i = 0; i < 8 && !d.complete; i++) {
        const card = d.choices[seed % d.choices.length];
        expect(d.pick(card)).toBe(true);
        expect(d.pick(card)).toBe(false);
      }
      expect(d.complete).toBe(true);
      if (format !== "classic")
        expect(new Set([...d.player, ...d.rival]).size).toBe(16);
      const b = new Battle({ deck: d.player, enemyDeck: d.rival, seed });
      b.step();
      expect(b.deck).toEqual(d.player);
    }
  },
);
it("accepts all imported Classic decks", () => {
  expect(classicDecks.length).toBe(33);
  expect(classicDecks.every((deck) => validDeck(deck))).toBe(true);
});

it("deals the APK PickMode pool, including the updated spells and anti-air cards", () => {
  const cards = new Set(Array.from({ length: 100 }, (_, index) => draftPool("picks", index + 1)).flat());
  for (const id of ["vines", "spirit-empress", "furnace", "goblin-demolisher"])
    expect(cards).toContain(id);
  expect(cards).not.toContain("elixir-collector");
});

it("deals each ordered matchup from the nine friendly Classic decks", () => {
  const matchups = new Set<string>();
  const titles = new Set<string>();
  for (let seed = 1; seed <= 72; seed++) {
    const d = new Draft("classic", seed, "friendly");
    const player = classicDeckName(d.player)!;
    const rival = classicDeckName(d.rival)!;
    expect(player).not.toBe(rival);
    titles.add(player);
    matchups.add(player + "/" + rival);
  }
  expect(matchups.size).toBe(72);
  expect(titles).toEqual(new Set([
    "Golem Beatdown", "Spark the Goblin", "Pigs on Parade", "LavaLoon",
    "P.E.K.K.A Ram", "Mega Goblins", "Royal Giant Fisher", "Spell Bait", "Electro Giant Drill",
  ]));
});

it.each([
  ["second",6], ["champions",10], ["helsinki",5], ["kings",4],
] as const)("deals playable named presets for %s", (key, count) => {
  const decks = classicRotation(key);
  expect(decks).toHaveLength(count);
  expect(decks.every(deck => validDeck(deck) && classicDeckName(deck))).toBe(true);
  for (let seed = 0; seed < count; seed++) {
    const dealt = new Draft("classic", seed, key);
    expect(dealt.player).toEqual(decks[seed]);
    expect(dealt.rival).toEqual(decks[(seed+1)%count]);
    const battle = new Battle({seed:seed+1, deck:dealt.player, enemyDeck:dealt.rival});
    battle.step();
    expect(battle.deck).toEqual(dealt.player);
  }
});
