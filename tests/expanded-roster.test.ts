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

it.each([
  ["goblin-cage", "goblin-brawler", 1], ["skeleton-barrel", "skeletons", 7],
  ["goblin-giant", "spear-goblins", 2], ["suspicious-bush", "bush-goblin", 2],
  ["goblin-drill", "goblins", 2], ["elixir-golem", "elixir-golem2", 2],
  ["phoenix", "phoenix-egg", 1], ["cannon-cart", "broken-cannon", 1],
] as const)("%s releases its children when destroyed", (id, child, count) => {
  const battle = new Battle({ ai: false, seed: 5 });
  battle.players.blue.elixir = 10;
  expect(battle.play("blue", stageCard(battle, "blue", id), 4, 22).ok).toBe(true);
  const parent = battle.entities.find(e => e.card === id)!;
  const before = battle.players.red.elixir;
  (battle as any).hurt(parent, parent.hp);
  const spawned = battle.entities.filter(e => e.card === child);
  expect(spawned).toHaveLength(count);
  expect(spawned.every(e => e.team === "blue" && e.hp > 0)).toBe(true);
  if (id === "elixir-golem") {
    for (const e of spawned) (battle as any).hurt(e, e.hp);
    const blobs = battle.entities.filter(e => e.card === "elixir-golem4");
    expect(blobs).toHaveLength(4);
    for (const blob of blobs) (battle as any).hurt(blob, blob.hp);
    expect(battle.players.red.elixir).toBe(before + 4);
  }
  if (id === "phoenix") {
    for (let i = 0; i < 115; i++) battle.step();
    expect(battle.entities.some(e => e.card === "phoenix-no-respawn")).toBe(true);
  }
});
