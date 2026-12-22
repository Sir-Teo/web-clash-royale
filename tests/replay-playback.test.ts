import { lessonOptions } from "../src/game/training";
import { deckLevels } from "../src/game/battle-levels";
import { STARTER_DECK } from "../src/game/cards";
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import type { CheckpointLog } from "../src/game/replay-checkpoint";
import { Battle, type Replay } from "../src/game/engine";
import { CARD_MAP } from "../src/game/cards";
import { createReplayPlayback } from "./rebuild-replay";
import { ReplayTimeline } from "../src/replay-playback-core";
import {
  applySnapshot,
  perspective,
  snapshot,
} from "../src/network/perspective";
import { completeRecordedReplay } from "../src/game/replay-completion";
import type { BattleSnapshot } from "../src/network/protocol";

// Display Battles carry projected entities/events; accepted commands stay canonical.
function displayState(value: BattleSnapshot) {
  const { actionCount: _commands, areas, ...state } = value;
  return { ...state, areas: areas ?? [] };
}

const fixtures = [
  "legacy-replay.json",
  "combat-v2-replay.json",
  "combat-v3-replay.json",
  "combat-v4-replay.json",
].map(
  (name) =>
    JSON.parse(readFileSync(`tests/fixtures/${name}`, "utf8")).replay as Replay,
);
fixtures.push({ ...fixtures[3], version: 5 });

describe("canonical replay seeking", () => {
  it("shares overlapping history entries while each restored window stays writable", () => {
    const replay = fixtures[1];
    const b = new Battle({ replay });
    const log: CheckpointLog = { actions: [], audioEvents: [], events: [] };
    const keys = ["events", "audioEvents", "actions"] as const;
    const snapshots = [];
    for (let tick = 0; tick <= replay.duration && !b.winner; tick += 60) {
      while (b.tick < tick && !b.winner) b.step();
      snapshots.push({
        restore: b.captureReplayCheckpoint(log),
        actions: b.actions.slice(),
        audioEvents: b.audioEvents.slice(),
        events: b.events.slice(),
      });
    }
    for (const key of keys) {
      const entries = snapshots.flatMap(s => s[key] as unknown[]);
      const unique = new Set(entries);
      expect(unique.size).toBeGreaterThan(0);
      expect(log[key].length).toBe(unique.size);
      expect(log[key].length).toBeLessThan(entries.length);
    }
    for (const saved of snapshots.reverse()) {
      saved.restore();
      for (const key of keys) {
        expect(b[key]).toEqual(saved[key]);
        b[key].length = 0;
      }
      saved.restore();
      for (const key of keys) expect(b[key]).toEqual(saved[key]);
    }
  });

  it("reuses current-rules checkpoints across rewinds, resumption and side changes", () => {
    const live = new Battle({ seed: 7251 });
    while (live.tick < 2400 && !live.winner) live.step();
    const replay: Replay = live.exportReplay();
    expect(replay.duration).toBeGreaterThan(900);
      const timeline = new ReplayTimeline(
        replay,
        (options) => new Battle(options),
      );
      const step = vi.spyOn(timeline.source, "step");
      timeline.seek(replay.duration);
      const end = timeline.source.tick;

      for (const target of [617, end, 300, 618, 617, end]) {
        step.mockClear();
        timeline.seek(target);
        const canonical = createReplayPlayback(replay, target).battle;
        const source = timeline.source;
        expect(source.tick).toBe(canonical.tick);
        expect(snapshot(source)).toEqual(snapshot(canonical));
        expect(source.actions).toEqual(canonical.actions);
        expect(source.audioEvents).toEqual(canonical.audioEvents);
        expect(step.mock.calls.length).toBeLessThan(300);
        const calls = step.mock.calls.length;
        const red = timeline.display("red");
        expect(displayState(snapshot(red))).toEqual(
          displayState(perspective(snapshot(canonical), "red")),
        );
        expect(timeline.display("blue")).toBe(source);
        expect(step.mock.calls).toHaveLength(calls);
      }

      timeline.seek(600);
      const canonical = createReplayPlayback(replay, 600).battle;
      for (let i = 0; i < 53; i++) {
        timeline.step();
        canonical.step();
      }
      expect(snapshot(timeline.source)).toEqual(snapshot(canonical));
      expect(timeline.source.audioEvents).toEqual(canonical.audioEvents);
    });

  for (const replay of fixtures)
    for (const viewer of ["blue", "red"] as const)
      it(`rules ${replay.version} ${viewer} matches incremental projection and resumes from the accepted command cursor`, () => {
        const metadata = { ...replay, perspective: viewer },
          original = structuredClone(metadata);
        for (const target of [0, 300, 900, replay.duration]) {
          const source = new Battle({ replay });
          // Match the old per-step projection path, including audio filtering.
          const view = new Battle({ replay: { ...replay, actions: [] } });
          applySnapshot(view, snapshot(source), viewer);
          while (source.tick < target && !source.winner) {
            source.step();
            applySnapshot(view, snapshot(source), viewer);
          }
          const rebuilt = createReplayPlayback(metadata, target),
            canonical = rebuilt.source ?? rebuilt.battle;
          expect(rebuilt.source !== null).toBe(viewer === "red");
          expect(rebuilt.battle.rulesVersion).toBe(replay.version);
          expect(rebuilt.battle.deck).toEqual(
            viewer === "red" ? replay.enemyDeck : replay.deck,
          );
          expect(rebuilt.battle.enemyDeck).toEqual(
            viewer === "red" ? replay.deck : replay.enemyDeck,
          );
          expect(displayState(snapshot(rebuilt.battle))).toEqual(
            displayState(snapshot(view)),
          );
          expect(canonical.actions).toEqual(source.actions);
          expect(canonical.audioEvents).toEqual(source.audioEvents);
          for (let i = 0; i < 31; i++) {
            canonical.step();
            source.step();
          }
          if (rebuilt.source)
            applySnapshot(rebuilt.battle, snapshot(canonical), viewer);
          expect(snapshot(canonical)).toEqual(snapshot(source));
          expect(canonical.actions).toEqual(source.actions);
          expect(displayState(snapshot(rebuilt.battle))).toEqual(
            displayState(perspective(snapshot(source), viewer)),
          );
        }
        expect(metadata).toEqual(original);
      });
  it("caps and floors targets and stops at an actual ending before a longer declared duration", () => {
    const replay = { ...fixtures[4], duration: 9000 };
    const canonical = new Battle({ replay });
    while (!canonical.winner && canonical.tick < replay.duration)
      canonical.step();
    expect(canonical.winner).not.toBeNull();
    for (const viewer of ["blue", "red"] as const) {
      const metadata = { ...replay, perspective: viewer };
      for (const target of [-1, NaN, Infinity])
        expect(createReplayPlayback(metadata, target).battle.tick).toBe(0);
      expect(createReplayPlayback(metadata, 10.9).battle.tick).toBe(10);
      const end = createReplayPlayback(metadata, 100_000);
      expect(end.battle.tick).toBe(canonical.tick);
      expect(displayState(snapshot(end.battle))).toEqual(
        displayState(perspective(snapshot(canonical), viewer)),
      );
      expect(
        completeRecordedReplay(end.source ?? end.battle, metadata, "draw"),
      ).toBe(false);
    }
  });
  it("retains final-tick and zero-duration commands, finishes canonically and creates independent rewinds", () => {
    for (const ticks of [0, 10]) {
      const live = new Battle({ seed: 1, ai: false });
      while (live.tick < ticks) live.step();
      const team = "red",
        player = live.players[team];
      const slot = player.hand.findIndex(
        (id) =>
          CARD_MAP[id].kind === "troop" && CARD_MAP[id].cost <= player.elixir,
      );
      expect(live.play(team, slot, 14, 10).ok).toBe(true);
      const replay: Replay = { ...live.exportReplay(), perspective: "red" };
      const end = createReplayPlayback(replay, ticks);
      expect(end.battle.tick).toBe(ticks);
      expect(displayState(snapshot(end.battle))).toEqual(
        displayState(perspective(snapshot(live), "red")),
      );
      expect(end.source!.actions).toEqual(live.actions);
      expect(completeRecordedReplay(end.source!, replay, "blue")).toBe(true);
      applySnapshot(end.battle, snapshot(end.source!), "red");
      expect(end.battle.winner).toBe("blue");
      const rewind = createReplayPlayback(replay, 0);
      expect(rewind.battle.winner).toBeNull();
      expect(rewind.battle.tick).toBe(0);
      expect(end.battle.winner).toBe("blue");
    }
  });
});

it("keeps levels and lesson requirements with the owner when projecting an opponent deck", () => {
  for (const options of [
    lessonOptions(1, { knight: 1 }),
    { ai: false, seed: 10, levels: deckLevels(STARTER_DECK, { knight: 2 }) },
  ]) {
    const b = new Battle(options);
    for (let i = 0; i < 80; i++) b.step();
    const replay = { ...b.exportReplay(), perspective: "red" as const };
    expect(replay.deck).not.toEqual(replay.enemyDeck);
    const view = createReplayPlayback(replay, 80);
    expect(view.battle.deck).toEqual(b.enemyDeck);
    expect(view.battle.enemyDeck).toEqual(b.deck);
    expect(view.source?.deck).toEqual(b.deck);
    expect(view.battle.players.blue).toEqual(b.players.red);
    expect(view.battle.entities).toEqual(perspective(snapshot(b), "red").entities);
    expect(view.battle.battleLevel("red", "knight")).toBe(b.battleLevel("red", "knight"));
    expect(replay.deck).toEqual(b.deck);
  }
});

it("reports each body's last step after a seek, including at a checkpoint", () => {
  const start = new Battle({ seed: 3, ai: false });
  const card = start.players.blue.hand.find(id => id === "knight" || id === "giant" || id === "archers")!;
  const replay = { ...start.exportReplay(), duration: 240,
    actions: [{ team: "blue" as const, card, x: 4, y: 20, tick: 5 }] };
  const timeline = new ReplayTimeline(replay, options => new Battle(options));
  // Jump past the checkpoint at tick 120 first, so returning restores one.
  timeline.seek(200);
  for (const tick of [120, 121, 150, 60]) {
    timeline.seek(tick);
    const before = new Battle({ replay });
    while (before.tick < tick - 1) before.step();
    const from = new Map(before.entities.map(({ id, x, y }) => [id, { x, y }]));
    before.step();
    expect(timeline.source.tick).toBe(tick);
    const blue = timeline.steps("blue"), red = timeline.steps("red");
    const shared = before.entities.filter(e => from.has(e.id));
    expect(blue.size).toBe(shared.length);
    for (const e of shared) {
      const step = { x: e.x - from.get(e.id)!.x, y: e.y - from.get(e.id)!.y };
      expect(blue.get(e.id)).toEqual(step);
      expect(red.get(e.id)!.x).toBeCloseTo(-step.x);
      expect(red.get(e.id)!.y).toBeCloseTo(-step.y);
    }
  }
  timeline.seek(150);
  expect([...timeline.steps("blue").values()].some(step => step.x || step.y)).toBe(true);
  // Ordinary playback has moved on, so the recorded step no longer applies.
  timeline.step();
  expect(timeline.steps("blue").size).toBe(0);
});
