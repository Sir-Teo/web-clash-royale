import type { BattleSnapshot, ServerMessage } from "./protocol";

type State = Extract<ServerMessage, { type: "state" }>;
type Events = BattleSnapshot["events"];
export type EventCursor = { matchId: string; id: number };
export type EventBaseline = { matchId?: string; events: Events };
type EventWindow = { first: number; through: number };

function findEvent(events: Events, id: number) {
  let low = 0;
  let high = events.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (events[middle].id < id) low = middle + 1;
    else high = middle;
  }
  return events[low]?.id === id ? low : -1;
}

export function battleEventCursor({
  matchId,
  state,
}: State): EventCursor | undefined {
  const last = state.events.at(-1);
  if (matchId && last) return { matchId, id: last.id };
}

export function packPeerState(message: State, cursor: EventCursor | undefined) {
  const event = { kind: "event" as const, message };
  if (!cursor || cursor.matchId !== message.matchId) return event;
  const events = message.state.events;
  const overlap = findEvent(events, cursor.id);
  if (overlap < 0) return event;
  return {
    ...event,
    eventWindow: {
      first: events[0].id,
      through: cursor.id,
    } satisfies EventWindow,
    message: {
      ...message,
      state: { ...message.state, events: events.slice(overlap + 1) },
    },
  };
}

export function unpackPeerState(
  message: State,
  window: EventWindow,
  previous: EventBaseline | undefined,
): State {
  const history = previous?.events;
  if (
    !window ||
    !history ||
    previous?.matchId !== message.matchId ||
    history.at(-1)?.id !== window.through
  )
    throw new Error("Battle event window has no matching baseline");
  const first = findEvent(history, window.first);
  if (first < 0 || !Array.isArray(message.state.events))
    throw new Error("Invalid battle event window");
  return {
    ...message,
    state: {
      ...message.state,
      events: history.slice(first).concat(message.state.events),
    },
  };
}
