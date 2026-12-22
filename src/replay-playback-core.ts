import type { CheckpointLog } from "./game/replay-checkpoint";
import type { Battle, EngineOptions, Replay } from "./game/battle-core";
import { applySnapshot, snapshot } from "./network/perspective";

type CreateBattle = (options: EngineOptions) => Battle;
const CHECKPOINT_TICKS = 60;
const SEEK_SLICE_MS = 4;
const MAX_SLICE_TICKS = 180;

// Posting a task gives input and painting a turn without the repeated timer
// clamp of nested setTimeout calls. Each message owns only its next slice.
function scheduleSeek(resume: () => void, first: boolean) {
  // Start with an ordinary task so work already waiting on input can run
  // before the scheduler prioritises continuations of the same jump.
  if (first) {
    setTimeout(resume, 0);
    return;
  }
  const { scheduler } = globalThis as typeof globalThis & {
    scheduler?: { yield?: () => Promise<void> };
  };
  if (scheduler?.yield) {
    void scheduler.yield().then(resume);
    return;
  }
  const channel = new MessageChannel();
  channel.port1.onmessage = () => {
    channel.port1.close();
    channel.port2.close();
    resume();
  };
  channel.port2.postMessage(null);
}

function seekTarget(replay: Replay, tick: number) {
  return Number.isFinite(tick)
    ? Math.max(0, Math.min(replay.duration, Math.floor(tick)))
    : 0;
}

function createRedView(replay: Replay, createBattle: CreateBattle) {
  // Levels and tutorial prompts belong to the recorded deck. Validate that
  // deck first, then swap only the display arrays owned by this view.
  const view = createBattle({ replay: { ...replay, actions: [] } });
  view.deck.splice(0, view.deck.length, ...replay.enemyDeck);
  view.enemyDeck.splice(0, view.enemyDeck.length, ...replay.deck);
  return view;
}

/** Retain canonical checkpoints only for the open recording, independent of view. */
export class ReplayTimeline {
  readonly source: Battle;
  private readonly log: CheckpointLog = { events: [], audioEvents: [], actions: [] };
  private readonly checkpoints: (() => void)[];
  private builder?: Battle;
  private preparing = false;
  private pending?: { tick: number; ready: () => void };
  private queued = false;
  private redView?: Battle;
  private redViewTick = -1;
  private redViewWinner: Battle["winner"] = null;
  private redViewActions = -1;
  /** Where bodies stood one tick before the latest seek's destination. */
  private before = new Map<number, { x: number; y: number }>();
  private beforeTick = -1;

  constructor(
    private readonly replay: Replay,
    private readonly createBattle: CreateBattle,
    private readonly schedule: (
      resume: () => void,
      first: boolean,
    ) => void = scheduleSeek,
  ) {
    this.source = createBattle({ replay });
    this.checkpoints = [this.source.captureReplayCheckpoint(this.log)];
  }

  step() {
    const source = this.source;
    source.step();
    if (source.tick === this.checkpoints.length * CHECKPOINT_TICKS)
      this.checkpoints.push(source.captureReplayCheckpoint(this.log));
  }

  private get preparedTick() {
    return (this.checkpoints.length - 1) * CHECKPOINT_TICKS;
  }

  /** Idle prefetch and urgent jumps share a detached simulator. Partial builds
   * can be reused even after the player chooses a different destination. */
  private prepareSlice(target: number, budget: number) {
    const boundary = target - (target % CHECKPOINT_TICKS);
    if (this.preparedTick >= boundary) return true;
    const deadline = performance.now() + budget;
    const cursor = (this.builder ??= this.createBattle({
      replay: this.replay,
    }));
    if (this.source.tick > cursor.tick && !this.source.winner)
      this.source.captureReplayCheckpoint(undefined, cursor)();
    for (let i = 0; i < MAX_SLICE_TICKS && !cursor.winner; i++) {
      cursor.step();
      if (cursor.tick === this.preparedTick + CHECKPOINT_TICKS)
        this.checkpoints.push(cursor.captureReplayCheckpoint(this.log, this.source));
      if (cursor.tick >= boundary || performance.now() >= deadline) break;
    }
    if (this.preparedTick + CHECKPOINT_TICKS > this.replay.duration)
      this.builder = undefined;
    return !!cursor.winner || this.preparedTick >= boundary;
  }

  prepare(isCurrent: () => boolean) {
    const duration = this.replay.duration;
    if (
      this.preparing ||
      duration < 5 * CHECKPOINT_TICKS ||
      this.preparedTick + CHECKPOINT_TICKS > duration
    )
      return;
    this.preparing = true;
    const slice = () => {
      this.preparing = false;
      if (!isCurrent() || this.source.winner || this.pending) return;
      if (!this.prepareSlice(duration, 3)) this.prepare(isCurrent);
    };
    if (typeof requestIdleCallback === "function")
      requestIdleCallback(slice, { timeout: 250 });
    else setTimeout(slice, 32);
  }

  get pendingTick() {
    return this.pending?.tick;
  }

  cancelSeek() {
    this.pending = undefined;
  }

  /** Keep nearby seeks synchronous. Publish a long jump only when its last
   * checkpoint exists, so neither camera ever displays an intermediate tick. */
  requestSeek(tick: number, ready: () => void) {
    const target = seekTarget(this.replay, tick);
    if (
      target <=
      Math.max(this.source.tick, this.preparedTick) + MAX_SLICE_TICKS
    ) {
      this.seek(target);
      ready();
      return;
    }
    this.pending = { tick: target, ready };
    this.queueSlice(true);
  }

  private queueSlice(first = false) {
    if (this.queued) return;
    this.queued = true;
    this.schedule(() => {
      this.queued = false;
      const request = this.pending;
      if (!request) return;
      if (!this.prepareSlice(request.tick, SEEK_SLICE_MS)) {
        this.queueSlice();
        return;
      }
      this.seek(request.tick);
      request.ready();
    }, first);
  }

  seek(tick: number) {
    this.cancelSeek();
    const target = seekTarget(this.replay, tick);
    // Arrive with a real step, so a paused frame can show who was walking.
    const index = Math.min(
      Math.floor(Math.max(0, target - 1) / CHECKPOINT_TICKS),
      this.checkpoints.length - 1,
    );
    if (
      target < this.source.tick ||
      index * CHECKPOINT_TICKS > this.source.tick
    ) {
      this.checkpoints[index]();
      this.redViewTick = -1;
    }
    while (this.source.tick < target && !this.source.winner) {
      if (this.source.tick === target - 1) {
        this.before.clear();
        for (const { id, x, y } of this.source.entities) this.before.set(id, { x, y });
        this.beforeTick = target;
      }
      this.step();
    }
  }

  /** Each body's movement during the tick that a seek arrived with. */
  steps(team: Replay["perspective"]) {
    const steps = new Map<number, { x: number; y: number }>();
    if (this.beforeTick !== this.source.tick) return steps;
    const sign = team === "red" ? -1 : 1;
    for (const { id, x, y } of this.source.entities) {
      const from = this.before.get(id);
      if (from) steps.set(id, { x: (x - from.x) * sign, y: (y - from.y) * sign });
    }
    return steps;
  }

  display(team: Replay["perspective"]) {
    if (team !== "red") return this.source;
    const source = this.source;
    const view = (this.redView ??= createRedView(
      this.replay,
      this.createBattle,
    ));
    if (
      this.redViewTick !== source.tick ||
      this.redViewWinner !== source.winner ||
      this.redViewActions !== source.actions.length
    ) {
      applySnapshot(view, snapshot(source), "red");
      this.redViewTick = source.tick;
      this.redViewWinner = source.winner;
      this.redViewActions = source.actions.length;
    }
    return view;
  }
}

/** Rebuild canonical rules first; only the destination needs a display copy. */
export function createReplayPlaybackWith(
  replay: Replay,
  targetTick: number,
  createBattle: CreateBattle,
): { battle: Battle; source: Battle | null } {
  const source = createBattle({ replay });
  const target = seekTarget(replay, targetTick);
  while (source.tick < target && !source.winner) source.step();
  if (replay.perspective !== "red") return { battle: source, source: null };
  const battle = createRedView(replay, createBattle);
  applySnapshot(battle, snapshot(source), "red");
  return { battle, source };
}
