import type { Battle } from "./battle-core";
import type { CardId } from "./cards";

interface Checkpoint {
  tick: number;
  actionCount: number;
  restore: () => void;
}

interface PlayCheckpoint extends Checkpoint {
  card: CardId;
}

/** One practice attempt owns its history. Capture only on player input, never
 * on simulation ticks. Restoring a position discards its abandoned future. */
export class PracticeRewind {
  private plays: PlayCheckpoint[] = [];
  private saved?: Checkpoint;

  constructor(private readonly battle: Battle) {}

  get lastPlay() {
    const play = this.plays.at(-1);
    return play && { tick: play.tick, card: play.card };
  }

  get savedTick() {
    return this.saved?.tick;
  }

  get atCheckpoint() {
    return (
      this.saved?.tick === this.battle.tick &&
      this.saved.actionCount === this.battle.actions.length
    );
  }

  private capture(): Checkpoint {
    return {
      tick: this.battle.tick,
      actionCount: this.battle.actions.length,
      restore: this.battle.capturePracticeCheckpoint(),
    };
  }

  activate(card: CardId) {
    const before = this.capture();
    const result = this.battle.activateAbility("blue", card);
    if (result.ok) {
      this.plays.push({ ...before, card });
      if (this.plays.length > 5) this.plays.shift();
    }
    return result;
  }

  play(slot: number, x: number, y: number) {
    const card = this.battle.players.blue.hand[slot];
    const before = this.capture();
    const result = this.battle.play("blue", slot, x, y);
    if (result.ok) {
      this.plays.push({ ...before, card });
      if (this.plays.length > 5) this.plays.shift();
    }
    return result;
  }

  mark() {
    this.saved = this.capture();
  }

  undo() {
    if (this.battle.winner) return false;
    const previous = this.plays.pop();
    if (!previous) return false;
    // Multiple cards can be played on one tick. Time alone cannot order them.
    if (this.saved && this.saved.actionCount > previous.actionCount)
      this.saved = undefined;
    previous.restore();
    return true;
  }

  retry() {
    const point = this.saved;
    if (!point || this.battle.winner || this.atCheckpoint) return false;
    this.plays = this.plays.filter(
      (play) => play.actionCount < point.actionCount,
    );
    point.restore();
    return true;
  }
}
