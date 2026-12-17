import type { ServerMessage } from "./protocol";
import type { BattleEvent, Team } from "../game/battle-core";

type Update = Extract<ServerMessage, { type: "state" }>;
export interface WorkerPacket {
  team: Team;
  message: ServerMessage;
  overlap?: number;
}

// Dedicated-worker messages are delivered in order. The window holds immutable
// events, so the receiver can retain its previous suffix across snapshots.
export class WorkerEventWindow {
  private previous?: { matchId: string; events: BattleEvent[] };

  encode(team: Team, message: Update): WorkerPacket {
    const { matchId, state } = message;
    const events = state.events;
    const previous = this.previous;
    // The simulation mutates its event array in place between messages.
    this.previous = matchId ? { matchId, events: events.slice() } : undefined;
    if (previous && matchId === previous.matchId && events.length) {
      const start = previous.events.indexOf(events[0]);
      const overlap = previous.events.length - start;
      if (
        start >= 0 &&
        overlap <= events.length &&
        previous.events.at(-1) === events[overlap - 1]
      ) {
        return {
          team,
          overlap,
          message: {
            ...message,
            state: { ...state, events: events.slice(overlap) },
          },
        };
      }
    }
    return { team, message };
  }

  decode({ message, overlap }: WorkerPacket): ServerMessage {
    if (message.type !== "state") return message;
    const { matchId, state } = message;
    if (overlap) {
      const previous = this.previous;
      if (
        !previous ||
        matchId !== previous.matchId ||
        previous.events.length < overlap
      )
        throw new Error("Worker event window lost its baseline");
      state.events = previous.events.slice(-overlap).concat(state.events);
    }
    this.previous = matchId ? { matchId, events: state.events } : undefined;
    return message;
  }
}
