import { it, expect } from "vitest";
import { Battle } from "../src/game/engine";
import { CARDS, cardsForRules, STARTER_DECK } from "../src/game/cards";
import { EXTRA_CARDS } from "../src/game/extra-card-ids";
import roster from "../src/game/apk-extra-roster.json";
import { cardDetails } from "../src/ui/card-details";
import { stageCard } from "./fixtures/hand";

it.each(EXTRA_CARDS)("plays %s against a Giant in a live battle", id => {
  expect(cardsForRules(96)[id]).toBeUndefined();
  const c = CARDS.find(c => c.id === id)!;
  expect(c).toEqual(roster.cards[id]);
  expect(cardDetails(id).stats.length).toBeGreaterThan(2);
  const deck = [id, ...STARTER_DECK.slice(1)];
  const b = new Battle({ deck, seed: 3, ai: false });
  b.players.blue.elixir = 10;
  b.players.red.elixir = 10;
  expect(b.play("red", stageCard(b, "red", "giant"), 4, 13).ok).toBe(true);
  expect(b.play("blue", stageCard(b, "blue", id), 4, 19).ok).toBe(true);
  expect(b.players.blue.elixir).toBe(10 - c.cost);
  if (c.kind === "spell") expect(b.areas[0].card).toBe(id);
  else expect(b.entities.filter(e => e.team === "blue" && e.kind !== "tower")).toHaveLength(c.count);
  for (let i = 0; i < 240; i++) b.step();
  for (const e of b.entities) expect([e.hp, e.x, e.y].every(Number.isFinite)).toBe(true);
});
