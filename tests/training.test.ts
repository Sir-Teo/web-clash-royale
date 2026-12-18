import { it, expect } from "vitest";
import { Battle } from "../src/game/engine";
import { lessonOptions, lessons, waveAt } from "../src/game/training";

it("emits the first overlapping squads on 30 Hz tick boundaries across loops", () => {
  expect(waveAt(44, 1)).toEqual([]);
  expect(waveAt(45, 1)[0].card).toBe("skeletons");
  expect(waveAt(46, 1)).toEqual([]);
  expect(waveAt(47, 1)[0].card).toBe("goblins");
  expect(waveAt(1442, 1)[0].card).toBe("skeletons");
  expect(waveAt(300, 2).map((p) => p.card)).toEqual(["knight", "archers"]);
  const b = new Battle(lessonOptions(1));
  for (let i = 0; i < 48; i++) b.step();
  expect(
    b.entities
      .filter((e) => e.team === "red" && e.kind === "troop")
      .map((e) => e.card),
  ).toEqual([
    "skeletons",
    "skeletons",
    "skeletons",
    "goblins",
    "goblins",
    "goblins",
    "goblins",
  ]);
});

it.each([1, 2, 3])("actually plays and replays lesson %i", (id) => {
  const b = new Battle(lessonOptions(id));
  expect(b.play("blue", 1, 3, 20).ok).toBe(false);
  expect(b.play("blue", 0, 9, 29).ok).toBe(false);
  const p = b.players.blue;
  for (let n = 0; !b.winner && n < 9100; n++) {
    const target = b.prompt;
    if (target) {
      const slot = p.hand.indexOf(target.card);
      expect(slot).toBeGreaterThanOrEqual(0);
      if (p.elixir >= b.cardCost("blue", target.card)!)
        expect(b.play("blue", slot, target.x + 0.4, target.y).ok).toBe(true);
    } else if (n % 15 === 0) {
      const slot = p.hand.findIndex(
        (c) => b.cards[c].kind === "troop" && p.elixir >= b.cards[c].cost,
      );
      if (slot >= 0) b.play("blue", slot, id === 3 ? 14.5 : 3.5, 19);
    }
    b.step();
  }
  expect(
    b.actions
      .slice(0, lessons[id - 1].prompts.length)
      .map(({ card, x, y }) => ({ card, x, y })),
  ).toEqual(lessons[id - 1].prompts);
  expect(b.actions.every((a) => a.team === "blue")).toBe(true);
  expect(b.winner).toBe("blue");
  const replay = b.exportReplay();
  const copy = new Battle({ replay });
  for (let i = 0; i < replay.duration; i++) copy.step();
  expect(copy.winner).toBe("blue");
  expect(copy.entities).toEqual(b.entities);
});
