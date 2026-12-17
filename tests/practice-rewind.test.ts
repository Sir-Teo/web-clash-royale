import { describe, expect, it, vi } from "vitest";
import { Battle } from "../src/game/engine";
import { PracticeRewind } from "../src/game/practice-rewind";
import { thinkAI } from "../src/game/ai";

function advance(b: Battle, ticks: number) {
  for (let i = 0; i < ticks; i++) b.step();
}

function state(b: Battle) {
  return structuredClone({
    replay: b.exportReplay(),
    players: b.players,
    winner: b.winner,
    time: b.time,
    entities: b.entities,
    areas: b.areas,
    projectiles: b.projectiles,
    events: b.events,
    audio: b.audioEvents,
  });
}

describe("practice rewind", () => {
  it("repeats the same decisions, effects and attacks after restoring a busy board twice", () => {
    const decisions: number[] = [];
    const b = new Battle({
      seed: 452,
      think: (battle) => {
        decisions.push(battle.tick);
        thinkAI(battle);
      },
    });
    const rewind = new PracticeRewind(b);
    advance(b, 463);
    const checkpoint = state(b);
    expect(checkpoint.replay.actions.length).toBeGreaterThan(0);
    rewind.mark();
    expect(rewind.retry()).toBe(false);
    const playBranch = () => {
      decisions.length = 0;
      const slot = b.players.blue.hand.findIndex(
        (card) => b.cardCost("blue", card)! <= b.players.blue.elixir,
      );
      expect(rewind.play(slot, 4, 22).ok).toBe(true);
      advance(b, 509);
      return { state: state(b), decisions: [...decisions] };
    };
    const expected = playBranch();
    expect(expected.decisions.length).toBeGreaterThan(2);
    for (let i = 0; i < 2; i++) {
      expect(rewind.retry()).toBe(true);
      expect(rewind.lastPlay).toBeUndefined();
      expect(state(b)).toEqual(checkpoint);
      expect(playBranch()).toEqual(expected);
    }
  });

  it("undoes each successful play on the same tick and clears a mark in the discarded branch", () => {
    const b = new Battle({ seed: 5 });
    const rewind = new PracticeRewind(b);
    b.players.blue.elixir = 10;
    const original = state(b);
    expect(rewind.play(0, 4, 22).ok).toBe(true);
    rewind.mark();
    const afterFirst = state(b);
    expect(rewind.play(0, 13, 22).ok).toBe(false); // replacement still drawing
    expect(rewind.play(1, 13, 22).ok).toBe(true);
    expect(rewind.play(-1, 4, 22).ok).toBe(false);
    expect(rewind.undo()).toBe(true);
    expect(rewind.atCheckpoint).toBe(true);
    expect(state(b)).toEqual(afterFirst);
    expect(rewind.undo()).toBe(true);
    expect(state(b)).toEqual(original);
    expect(rewind.savedTick).toBeUndefined();
    expect(rewind.retry()).toBe(false);
    expect(rewind.undo()).toBe(false);
  });

  it("keeps at most five undo points, with no captures on idle steps", () => {
    const b = new Battle({ seed: 23 });
    const capture = vi.spyOn(b, "capturePracticeCheckpoint");
    const rewind = new PracticeRewind(b);
    advance(b, 300);
    expect(capture).not.toHaveBeenCalled();
    for (let i = 0; i < 7; i++) {
      b.players.blue.elixir = 10;
      expect(rewind.play(0, 4, 22).ok).toBe(true);
      advance(b, b.drawTicksLeft("blue", 0));
    }
    for (let i = 0; i < 5; i++) expect(rewind.undo()).toBe(true);
    expect(rewind.undo()).toBe(false);
    expect(b.actions.filter((a) => a.team === "blue")).toHaveLength(2);
  });

  it("exports only the retained line of play and replays it to the identical board", () => {
    const b = new Battle({ seed: 101 });
    const rewind = new PracticeRewind(b);
    advance(b, 180);
    rewind.mark();
    const original = b.players.blue.hand[0];
    expect(rewind.play(0, 4, 21).ok).toBe(true);
    advance(b, 170);
    expect(rewind.retry()).toBe(true);
    expect(rewind.play(1, 14, 23).ok).toBe(true);
    advance(b, 305);
    const replay = b.exportReplay();
    const inputs = replay.actions.filter((a) => a.team === "blue");
    expect(inputs).toHaveLength(1);
    expect(inputs[0].card).not.toEqual(original);
    const watch = new Battle({ replay });
    advance(watch, replay.duration);
    expect(state(watch)).toEqual(state(b));
  });

  it("disallows checkpoints on replay, peer and finished games", () => {
    const b = new Battle({ seed: 9 });
    const rewind = new PracticeRewind(b);
    rewind.mark();
    expect(() =>
      new Battle({ replay: b.exportReplay() }).capturePracticeCheckpoint(),
    ).toThrow(/active solo/);
    expect(() => new Battle({ ai: false }).capturePracticeCheckpoint()).toThrow(
      /active solo/,
    );
    b.finish("red", "Surrender");
    expect(rewind.retry()).toBe(false);
    expect(() => rewind.mark()).toThrow(/active solo/);
  });
});
