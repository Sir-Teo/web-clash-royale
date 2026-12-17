import type { CheckpointLog } from "./game/replay-checkpoint";
import type { Battle, EngineOptions, Replay } from "./game/battle-core";
import { applySnapshot, snapshot } from "./network/perspective";

type CreateBattle = (options: EngineOptions) => Battle;
const CHECKPOINT_TICKS = 60;

function seekTarget(replay: Replay, tick: number) {
  return Number.isFinite(tick)
    ? Math.max(0, Math.min(replay.duration, Math.floor(tick)))
    : 0;
}

function createRedView(replay: Replay, createBattle: CreateBattle) {
  return createBattle({
    replay: {
      ...replay,
      deck: replay.enemyDeck,
      enemyDeck: replay.deck,
      actions: [],
    },
  });
}

/** Retain canonical checkpoints only for the open recording, independent of view. */
export class ReplayTimeline {
  readonly source: Battle;
  private readonly log: CheckpointLog = { events: [], audioEvents: [], actions: [] };
  private readonly checkpoints: (() => void)[];
  private redView?: Battle;
  private redViewTick = -1;
  private redViewWinner: Battle["winner"] = null;
  private redViewActions = -1;

  constructor(
    private readonly replay: Replay,
    private readonly createBattle: CreateBattle,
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

  seek(tick: number) {
    const target = seekTarget(this.replay, tick);
    const index = Math.min(
      Math.floor(target / CHECKPOINT_TICKS),
      this.checkpoints.length - 1,
    );
    if (target < this.source.tick || index * CHECKPOINT_TICKS > this.source.tick) {
      this.checkpoints[index]();
      this.redViewTick = -1;
    }
    while (this.source.tick < target && !this.source.winner) this.step();
  }

  display(team: Replay["perspective"]) {
    if (team !== "red") return this.source;
    const source = this.source;
    const view = (this.redView ??= createRedView(this.replay, this.createBattle));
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
