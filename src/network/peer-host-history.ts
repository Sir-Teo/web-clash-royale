import { compactTail, unpackCompactWindow, type CompactWindow } from "./event-history";
import type { ServerMessage, BattleSnapshot } from "./protocol";
import type { Team } from "../game/battle-core";

type History = Pick<BattleSnapshot, "events" | "audioEvents" | "lifecycleAudioEvents">;
type Windows = {
  [K in keyof History]?: CompactWindow<NonNullable<History[K]>[number]>;
};
export interface HostUpdate {
  team: Team;
  message: ServerMessage;
  windows?: Windows;
}

// The world keeps mutating in the worker. Only retain the last IDs actually
// sent to each side, including when the UI coalesces intermediate snapshots.
export class HostEventCursor {
  private matchId?: string;
  private event?: number;
  private audio?: number;
  private lifecycle?: number;

  pack(team: Team, message: ServerMessage): HostUpdate {
    if (message.type !== "state") return { team, message };
    const { state, matchId } = message;
    const same = matchId && matchId === this.matchId;
    const events = compactTail(state.events, same ? this.event : undefined);
    const audioEvents = compactTail(state.audioEvents, same ? this.audio : undefined);
    const lifecycleAudioEvents = compactTail(state.lifecycleAudioEvents, same ? this.lifecycle : undefined);
    this.matchId = matchId;
    this.event = state.events.at(-1)?.id;
    this.audio = state.audioEvents?.at(-1)?.id;
    this.lifecycle = state.lifecycleAudioEvents?.at(-1)?.id;
    if (!events && !audioEvents && !lifecycleAudioEvents) return { team, message };

    const partial = { ...state };
    if (events) partial.events = [];
    if (audioEvents) partial.audioEvents = [];
    if (lifecycleAudioEvents) partial.lifecycleAudioEvents = [];
    return {
      team,
      message: { ...message, state: partial },
      windows: { events, audioEvents, lifecycleAudioEvents },
    };
  }
}

// Reconstruct before network backpressure can skip a send. The local worker
// stream is ordered independently of which packets the guest has received.
export class HostEventReader {
  private history?: History;
  private matchId?: string;

  read({ message, windows }: HostUpdate): ServerMessage {
    if (message.type !== "state") return message;
    const { state, matchId } = message;
    if (windows) {
      const prev = this.history;
      if (!prev || this.matchId !== matchId) throw new Error("Missing worker history");
      if (windows.events)
        state.events = unpackCompactWindow(windows.events, prev.events, "event");
      if (windows.audioEvents)
        state.audioEvents = unpackCompactWindow(windows.audioEvents, prev.audioEvents, "audio");
      if (windows.lifecycleAudioEvents)
        state.lifecycleAudioEvents = unpackCompactWindow(windows.lifecycleAudioEvents, prev.lifecycleAudioEvents, "lifecycle audio");
    }
    this.matchId = matchId;
    this.history = {
      events: state.events,
      audioEvents: state.audioEvents,
      lifecycleAudioEvents: state.lifecycleAudioEvents,
    };
    return message;
  }
}
