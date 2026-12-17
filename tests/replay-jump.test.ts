import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { Battle, type Replay } from "../src/game/engine";
import { ReplayTimeline } from "../src/replay-playback-core";
import { createReplayPlayback } from "../src/replay-playback";
import { snapshot } from "../src/network/perspective";

const replay: Replay = JSON.parse(
  readFileSync("tests/fixtures/combat-v2-replay.json", "utf8"),
).replay;
function setup() {
  const tasks: (() => void)[] = [];
  const instances: Battle[] = [];
  const timeline = new ReplayTimeline(
    replay,
    (options) => {
      const battle = new Battle(options);
      instances.push(battle);
      return battle;
    },
    (task) => tasks.push(task),
  );
  const applied: number[] = [];
  const jump = (tick: number) =>
    timeline.requestSeek(tick, () => {
      expect(timeline.pendingTick).toBeUndefined();
      applied.push(timeline.source.tick);
    });
  const flush = () => {
    let remaining = 6000;
    while (tasks.length) {
      if (!--remaining) throw Error("Jump did not settle");
      tasks.shift()!();
    }
  };
  return { timeline, tasks, instances, applied, jump, flush };
}

it("keeps both views on the last complete frame until a cold seek finishes", () => {
  const { timeline, tasks, applied, jump, flush } = setup();
  timeline.seek(61);
  const red = timeline.display("red");
  const original = snapshot(red);
  jump(4321);
  for (let i = 0; i < 5; i++) {
    expect(tasks).toHaveLength(1);
    tasks.shift()!();
    expect(timeline.source.tick).toBe(61);
    expect(snapshot(timeline.display("red"))).toEqual(original);
    expect(applied).toEqual([]);
  }
  flush();
  expect(applied).toEqual([4321]);
  const expected = createReplayPlayback(
    { ...replay, perspective: "red" },
    4321,
  );
  expect(snapshot(timeline.display("red"))).toEqual(snapshot(expected.battle));
  expect(timeline.source.actions).toEqual(expected.source!.actions);
  expect(timeline.source.audioEvents).toEqual(expected.source!.audioEvents);
  timeline.step();
  expected.source!.step();
  expect(snapshot(timeline.source)).toEqual(snapshot(expected.source!));
});

it("shares completed work when retargeting and bounds each batch", () => {
  const { timeline, tasks, instances, applied, jump, flush } = setup();
  jump(5399);
  tasks.shift()!();
  const cursor = instances[1];
  expect(cursor.tick).toBeGreaterThan(0);
  expect(cursor.tick).toBeLessThanOrEqual(180);
  jump(3800);
  jump(2411);
  expect(tasks).toHaveLength(1);
  flush();
  expect(instances).toHaveLength(2);
  expect(applied).toEqual([2411]);
  const step = vi.spyOn(timeline.source, "step");
  jump(13);
  jump(2369);
  expect(step.mock.calls.length).toBeLessThan(120);
  expect(tasks).toHaveLength(0);
  expect(applied).toEqual([2411, 13, 2369]);
});

it("cancels stale callbacks even when the new destination is synchronous", () => {
  const { timeline, tasks, applied, jump, flush } = setup();
  jump(3200);
  tasks.shift()!();
  timeline.cancelSeek();
  flush();
  expect(timeline.source.tick).toBe(0);
  expect(applied).toEqual([]);
  jump(3200);
  jump(30);
  flush();
  expect(applied).toEqual([30]);
  jump(4900);
  timeline.seek(0);
  flush();
  expect(timeline.source.tick).toBe(0);
});

it("uses a single simulator across idle and foreground work and reaches the exact result", () => {
  const idle: (() => void)[] = [];
  vi.stubGlobal("requestIdleCallback", (fn: () => void) => idle.push(fn));
  try {
    const { timeline, jump, flush, instances, applied } = setup();
    timeline.prepare(() => true);
    timeline.prepare(() => true);
    expect(idle).toHaveLength(1);
    idle.shift()!();
    const before = instances[1].tick;
    jump(replay.duration + 500);
    idle.shift()!();
    expect(instances[1].tick).toBe(before);
    flush();
    expect(applied).toEqual([replay.duration]);
    expect(instances).toHaveLength(2);
    expect(snapshot(timeline.source)).toEqual(
      snapshot(createReplayPlayback(replay, replay.duration).battle),
    );
  } finally {
    vi.unstubAllGlobals();
  }
});
