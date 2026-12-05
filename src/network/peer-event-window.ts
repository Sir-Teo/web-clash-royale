import type { BattleSnapshot, ServerMessage } from "./protocol";

const SIM_STEP = 1 / 30;
const ELIXIR_STEP = SIM_STEP / 2.8;
type State = Extract<ServerMessage, { type: "state" }>;
type Events = BattleSnapshot["events"];
type Entities = BattleSnapshot["entities"];
type Projectiles = BattleSnapshot["projectiles"];
type Areas = NonNullable<BattleSnapshot["areas"]>;
type Players = BattleSnapshot["players"];

export type EventCursor = {
  matchId: string;
  id?: number;
  state?: BattleSnapshot;
};
export type EventBaseline = {
  matchId?: string;
  events: Events;
  state?: BattleSnapshot;
};
type IdWindow = { first: number; through: number };
type CompactWindow<T> = [number, number] | [number, number, T[]];
type RecordDelta<T> =
  | number
  | T
  | [number, Record<string, unknown>]
  | [number, Record<string, unknown>, string[]];
type PlayerDeltas = {
  b?: [Record<string, unknown>, string[]?];
  r?: [Record<string, unknown>, string[]?];
};

export interface PeerStateDelta {
  r?: string[];
  dm?: 1;
  ew?: CompactWindow<Events[number]>;
  aw?: CompactWindow<NonNullable<BattleSnapshot["audioEvents"]>[number]>;
  lw?: CompactWindow<
    NonNullable<BattleSnapshot["lifecycleAudioEvents"]>[number]
  >;
  e?: RecordDelta<Entities[number]>[];
  p?: RecordDelta<Projectiles[number]>[];
  a?: RecordDelta<Areas[number]>[];
  pl?: PlayerDeltas;
}

export interface PeerStatePacket {
  kind: "event";
  message: State;
  eventWindow?: IdWindow;
  delta?: PeerStateDelta;
}

const DELTA_MANAGED_KEYS = new Set([
  "events",
  "audioEvents",
  "lifecycleAudioEvents",
  "entities",
  "projectiles",
  "areas",
  "players",
]);

function stepAdd(v: number, ticks: number) {
  let out = v;
  for (let i = 0; i < ticks; i++) out += SIM_STEP;
  return out;
}

function stepSub(v: number, ticks: number) {
  let out = v;
  for (let i = 0; i < ticks; i++) out -= SIM_STEP;
  return out;
}

function stepSubFloor(v: number, ticks: number) {
  let out = v;
  for (let i = 0; i < ticks; i++) out = Math.max(0, out - SIM_STEP);
  return out;
}

function stepElixir(
  elixir: number,
  prevTick: number,
  nextTick: number,
  pacing: BattleSnapshot["pacing"],
  doubleMode: boolean,
) {
  let out = elixir;
  for (let t = prevTick + 1; t <= nextTick; t++) {
    const now = t * SIM_STEP;
    const mult =
      !pacing && now >= 240 ? 3 : doubleMode || now >= 120 ? 2 : 1;
    out = Math.min(10, out + ELIXIR_STEP * mult);
  }
  return out;
}

function predictEntity(
  prev: Entities[number],
  ticks: number,
): Record<string, unknown> {
  const pred: Record<string, unknown> = {
    ...(prev as unknown as Record<string, unknown>),
  };
  if (ticks <= 0) return pred;
  if (typeof pred.age === "number") pred.age = stepAdd(pred.age, ticks);
  if (typeof pred.move === "number" && pred.move > 0)
    pred.move = stepAdd(pred.move, ticks);
  if (typeof pred.cooldown === "number" && pred.cooldown > 0)
    pred.cooldown = stepSubFloor(pred.cooldown, ticks);
  if (typeof pred.attack === "number" && pred.attack > 0)
    pred.attack = stepSubFloor(pred.attack, ticks);
  if (typeof pred.deploy === "number" && pred.deploy > 0)
    pred.deploy = stepSubFloor(pred.deploy, ticks);
  if (typeof pred.activation === "number" && pred.activation > 0)
    pred.activation = stepSubFloor(pred.activation, ticks);
  if (pred.pendingAttack && typeof pred.pendingAttack === "object") {
    const pa = pred.pendingAttack as Record<string, unknown>;
    if (typeof pa.remaining === "number") {
      pred.pendingAttack = {
        ...pa,
        remaining: stepSub(pa.remaining, ticks),
      };
    }
  }
  return pred;
}

function predictProjectile(
  prev: Projectiles[number],
  ticks: number,
): Record<string, unknown> {
  const pred: Record<string, unknown> = {
    ...(prev as unknown as Record<string, unknown>),
  };
  if (ticks <= 0) return pred;
  let delay = typeof pred.delay === "number" ? pred.delay : 0;
  let elapsed = typeof pred.elapsed === "number" ? pred.elapsed : 0;
  let hasElapsed = pred.elapsed !== undefined;
  let remaining = typeof pred.remaining === "number" ? pred.remaining : 0;
  let duration = typeof pred.duration === "number" ? pred.duration : 0;
  const speed = typeof pred.speed === "number" ? pred.speed : 0;
  const x = typeof pred.x === "number" ? pred.x : 0;
  const y = typeof pred.y === "number" ? pred.y : 0;
  const tx = typeof pred.tx === "number" ? pred.tx : 0;
  const ty = typeof pred.ty === "number" ? pred.ty : 0;
  const prevFlight =
    pred.flight && typeof pred.flight === "object"
      ? (pred.flight as { x: number; y: number })
      : undefined;
  let fx = prevFlight ? prevFlight.x : 0;
  let fy = prevFlight ? prevFlight.y : 0;
  for (let i = 0; i < ticks; i++) {
    if (delay > 1e-8) {
      delay = Math.max(0, delay - SIM_STEP);
      continue;
    }
    elapsed += SIM_STEP;
    hasElapsed = true;
    if (speed && prevFlight) {
      const dx = tx - fx;
      const dy = ty - fy;
      const distance = Math.hypot(dx, dy);
      const travel = Math.min(distance, speed * SIM_STEP);
      if (distance > 0) {
        fx += (dx / distance) * travel;
        fy += (dy / distance) * travel;
      }
      remaining = Math.max(0, (distance - travel) / speed);
      duration = elapsed + remaining;
    } else {
      remaining = Math.max(0, remaining - SIM_STEP);
      if (prevFlight && duration > 0) {
        const progress = Math.min(1, elapsed / duration);
        fx = x + (tx - x) * progress;
        fy = y + (ty - y) * progress;
      }
    }
  }
  if (pred.delay !== undefined) pred.delay = delay;
  if (hasElapsed) pred.elapsed = elapsed;
  if (pred.remaining !== undefined) pred.remaining = remaining;
  if (pred.duration !== undefined) pred.duration = duration;
  if (prevFlight) pred.flight = { ...prevFlight, x: fx, y: fy };
  return pred;
}

function predictArea(
  prev: Areas[number],
  ticks: number,
): Record<string, unknown> {
  const pred: Record<string, unknown> = {
    ...(prev as unknown as Record<string, unknown>),
  };
  if (ticks <= 0) return pred;
  if (typeof pred.remaining === "number" && pred.remaining > 0)
    pred.remaining = stepSubFloor(pred.remaining, ticks);
  return pred;
}

function findById<T extends { id: number }>(items: readonly T[], id: number) {
  let low = 0;
  let high = items.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (items[middle].id < id) low = middle + 1;
    else high = middle;
  }
  return items[low]?.id === id ? low : -1;
}

function sameJsonValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (
    a === null ||
    b === null ||
    typeof a !== "object" ||
    typeof b !== "object"
  )
    return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length)
      return false;
    for (let i = 0; i < a.length; i++)
      if (!sameJsonValue(a[i], b[i])) return false;
    return true;
  }
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  let aCount = 0;
  for (const k in ao) {
    if (ao[k] === undefined) continue;
    aCount++;
    if (!sameJsonValue(ao[k], bo[k])) return false;
  }
  let bCount = 0;
  for (const k in bo) if (bo[k] !== undefined) bCount++;
  return aCount === bCount;
}

function packCompactWindow<T extends { id: number }>(
  prev: readonly T[] | undefined,
  next: readonly T[] | undefined,
):
  | { kind: "unchanged" }
  | { kind: "window"; value: CompactWindow<T> }
  | { kind: "full" } {
  if (prev === undefined && next === undefined) return { kind: "unchanged" };
  if (!prev || !next) return { kind: "full" };
  if (prev.length === 0 && next.length === 0) return { kind: "unchanged" };
  if (prev.length === 0 || next.length === 0) return { kind: "full" };
  const prevLast = prev[prev.length - 1].id;
  if (
    prev.length === next.length &&
    prev[0].id === next[0].id &&
    prevLast === next[next.length - 1].id
  )
    return { kind: "unchanged" };
  const overlap = findById(next, prevLast);
  if (overlap < 0) return { kind: "full" };
  const tail = next.slice(overlap + 1);
  return {
    kind: "window",
    value:
      tail.length > 0
        ? [next[0].id, prevLast, tail]
        : [next[0].id, prevLast],
  };
}

function unpackCompactWindow<T extends { id: number }>(
  window: CompactWindow<T>,
  history: readonly T[] | undefined,
  label: string,
): T[] {
  if (!Array.isArray(window) || window.length < 2 || !history)
    throw new Error(`Battle ${label} window has no matching baseline`);
  const [firstId, throughId, tail] = window;
  if (history.at(-1)?.id !== throughId)
    throw new Error(`Battle ${label} window has no matching baseline`);
  const first = findById(history, firstId);
  if (first < 0 || (tail !== undefined && !Array.isArray(tail)))
    throw new Error(`Invalid battle ${label} window`);
  return tail && tail.length > 0
    ? history.slice(first).concat(tail)
    : history.slice(first);
}

function packById<T extends { id: number }>(
  prevList: readonly T[],
  nextList: readonly T[],
  predict: (prev: T, ticks: number) => Record<string, unknown>,
  ticks: number,
): RecordDelta<T>[] {
  const prevById = new Map<number, T>();
  for (let i = 0; i < prevList.length; i++)
    prevById.set(prevList[i].id, prevList[i]);
  const out = new Array<RecordDelta<T>>(nextList.length);
  for (let i = 0; i < nextList.length; i++) {
    const next = nextList[i];
    const prev = prevById.get(next.id);
    if (!prev) {
      out[i] = next;
      continue;
    }
    const predRec = predict(prev, ticks);
    const nextRec = next as unknown as Record<string, unknown>;
    const patch: Record<string, unknown> = {};
    let hasPatch = false;
    for (const k in nextRec) {
      const nv = nextRec[k];
      if (nv === undefined) continue;
      if (!sameJsonValue(predRec[k], nv)) {
        patch[k] = nv;
        hasPatch = true;
      }
    }
    let removed: string[] | undefined;
    for (const k in predRec) {
      if (predRec[k] !== undefined && nextRec[k] === undefined)
        (removed ??= []).push(k);
    }
    if (removed) out[i] = [next.id, patch, removed];
    else if (hasPatch) out[i] = [next.id, patch];
    else out[i] = next.id;
  }
  return out;
}

function unpackById<T extends { id: number }>(
  deltas: readonly RecordDelta<T>[],
  prevList: readonly T[] | undefined,
  label: string,
  predict: (prev: T, ticks: number) => Record<string, unknown>,
  ticks: number,
): T[] {
  if (!Array.isArray(deltas) || !prevList)
    throw new Error(`Battle ${label} delta has no matching baseline`);
  const prevById = new Map<number, T>();
  for (let i = 0; i < prevList.length; i++)
    prevById.set(prevList[i].id, prevList[i]);
  const out = new Array<T>(deltas.length);
  for (let i = 0; i < deltas.length; i++) {
    const entry = deltas[i];
    if (typeof entry === "number") {
      const prev = prevById.get(entry);
      if (!prev)
        throw new Error(`Battle ${label} delta has no matching baseline`);
      out[i] = predict(prev, ticks) as unknown as T;
      continue;
    }
    if (!Array.isArray(entry)) {
      if (!entry || typeof entry !== "object")
        throw new Error(`Invalid battle ${label} entry`);
      out[i] = entry;
      continue;
    }
    const [id, patch, removed] = entry;
    const prev = prevById.get(id);
    if (!prev || !patch || typeof patch !== "object")
      throw new Error(`Battle ${label} delta has no matching baseline`);
    const predRec = predict(prev, ticks);
    let rec: Record<string, unknown>;
    if (removed && removed.length > 0) {
      rec = {};
      for (const k in predRec) {
        if (!removed.includes(k)) rec[k] = predRec[k];
      }
    } else {
      rec = predRec;
    }
    for (const k in patch) rec[k] = patch[k];
    out[i] = rec as unknown as T;
  }
  return out;
}

function packPlayerSide(
  prev: Players["blue"],
  next: Players["blue"],
  predictedElixir: number | undefined,
): [Record<string, unknown>, string[]?] | undefined {
  const patch: Record<string, unknown> = {};
  let hasPatch = false;
  const pRec = prev as unknown as Record<string, unknown>;
  const nRec = next as unknown as Record<string, unknown>;
  for (const k in nRec) {
    const nv = nRec[k];
    if (nv === undefined) continue;
    const baselineVal =
      k === "elixir" && predictedElixir !== undefined
        ? predictedElixir
        : pRec[k];
    if (!sameJsonValue(baselineVal, nv)) {
      patch[k] = nv;
      hasPatch = true;
    }
  }
  let removed: string[] | undefined;
  for (const k in pRec) {
    if (pRec[k] !== undefined && nRec[k] === undefined)
      (removed ??= []).push(k);
  }
  if (removed) return [patch, removed];
  if (hasPatch) return [patch];
  return undefined;
}

function unpackPlayerSide(
  prev: Players["blue"],
  delta: [Record<string, unknown>, string[]?] | undefined,
  predictedElixir: number | undefined,
): Players["blue"] {
  const base = cloneBaselineObject(prev) as unknown as Record<string, unknown>;
  if (predictedElixir !== undefined && typeof base.elixir === "number")
    base.elixir = predictedElixir;
  if (!delta) return base as unknown as Players["blue"];
  const [patch, removed] = delta;
  let rec: Record<string, unknown>;
  if (removed && removed.length > 0) {
    rec = {};
    for (const k in base) {
      if (!removed.includes(k)) rec[k] = base[k];
    }
  } else {
    rec = base;
  }
  for (const k in patch) rec[k] = patch[k];
  return rec as unknown as Players["blue"];
}

function cloneBaselineObject<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(cloneBaselineObject) as unknown as T;
  const out = { ...(value as Record<string, unknown>) };
  for (const k in out) {
    const v = out[k];
    if (v !== null && typeof v === "object") out[k] = cloneBaselineObject(v);
  }
  return out as T;
}

export function battleEventCursor(
  { matchId, state }: State,
  includeStateDeltas = false,
): EventCursor | undefined {
  if (!matchId) return undefined;
  const lastEvent = state.events.at(-1)?.id;
  if (!includeStateDeltas) {
    return lastEvent !== undefined ? { matchId, id: lastEvent } : undefined;
  }
  return {
    matchId,
    id: lastEvent,
    state: cloneBaselineObject(state),
  };
}

export function packPeerState(
  message: State,
  cursor: EventCursor | undefined,
  stateDeltas = false,
): PeerStatePacket {
  const event: PeerStatePacket = { kind: "event", message };
  if (!cursor || cursor.matchId !== message.matchId) return event;
  const srcState = message.state;

  if (!stateDeltas || !cursor.state) {
    if (srcState.events.length === 0 || cursor.id === undefined) return event;
    const overlap = findById(srcState.events, cursor.id);
    if (overlap < 0) return event;
    event.eventWindow = { first: srcState.events[0].id, through: cursor.id };
    event.message = {
      ...message,
      state: { ...srcState, events: srcState.events.slice(overlap + 1) },
    };
    return event;
  }

  const prevState = cursor.state;
  const delta: PeerStateDelta = {};
  const statePatch: Record<string, unknown> = {};
  const prevRec = prevState as unknown as Record<string, unknown>;
  const srcRec = srcState as unknown as Record<string, unknown>;

  for (const k in srcRec) {
    if (DELTA_MANAGED_KEYS.has(k)) continue;
    const nv = srcRec[k];
    if (nv === undefined) continue;
    if (!sameJsonValue(prevRec[k], nv)) statePatch[k] = nv;
  }
  let removedTop: string[] | undefined;
  for (const k in prevRec) {
    if (DELTA_MANAGED_KEYS.has(k)) continue;
    if (prevRec[k] !== undefined && srcRec[k] === undefined)
      (removedTop ??= []).push(k);
  }

  const evRes = packCompactWindow(prevState.events, srcState.events);
  if (evRes.kind === "window") delta.ew = evRes.value;
  else if (evRes.kind === "full") statePatch.events = srcState.events;

  const auRes = packCompactWindow(prevState.audioEvents, srcState.audioEvents);
  if (auRes.kind === "window") delta.aw = auRes.value;
  else if (auRes.kind === "full") {
    if (srcState.audioEvents !== undefined)
      statePatch.audioEvents = srcState.audioEvents;
    else (removedTop ??= []).push("audioEvents");
  }

  const lcRes = packCompactWindow(
    prevState.lifecycleAudioEvents,
    srcState.lifecycleAudioEvents,
  );
  if (lcRes.kind === "window") delta.lw = lcRes.value;
  else if (lcRes.kind === "full") {
    if (srcState.lifecycleAudioEvents !== undefined)
      statePatch.lifecycleAudioEvents = srcState.lifecycleAudioEvents;
    else (removedTop ??= []).push("lifecycleAudioEvents");
  }

  const tickDelta =
    srcState.tick > prevState.tick ? srcState.tick - prevState.tick : 0;

  if (srcState.entities.length > 0 || prevState.entities.length > 0) {
    delta.e = packById(
      prevState.entities,
      srcState.entities,
      predictEntity,
      tickDelta,
    );
  }

  if (srcState.projectiles.length > 0 || prevState.projectiles.length > 0) {
    delta.p = packById(
      prevState.projectiles,
      srcState.projectiles,
      predictProjectile,
      tickDelta,
    );
  }

  if (
    (srcState.areas && srcState.areas.length > 0) ||
    (prevState.areas && prevState.areas.length > 0)
  ) {
    if (srcState.areas !== undefined && prevState.areas !== undefined) {
      delta.a = packById(
        prevState.areas,
        srcState.areas,
        predictArea,
        tickDelta,
      );
    } else if (srcState.areas !== undefined) {
      statePatch.areas = srcState.areas;
    } else {
      (removedTop ??= []).push("areas");
    }
  } else if (prevState.areas === undefined && srcState.areas !== undefined) {
    statePatch.areas = srcState.areas;
  } else if (prevState.areas !== undefined && srcState.areas === undefined) {
    (removedTop ??= []).push("areas");
  }

  let predBlueElixir: number | undefined;
  let predRedElixir: number | undefined;
  if (tickDelta > 0 && !srcState.winner) {
    const b1 = stepElixir(
      prevState.players.blue.elixir,
      prevState.tick,
      srcState.tick,
      srcState.pacing,
      false,
    );
    const r1 = stepElixir(
      prevState.players.red.elixir,
      prevState.tick,
      srcState.tick,
      srcState.pacing,
      false,
    );
    const m1 =
      (Object.is(b1, srcState.players.blue.elixir) ? 1 : 0) +
      (Object.is(r1, srcState.players.red.elixir) ? 1 : 0);
    if (m1 < 2 && srcState.tick * SIM_STEP < 120) {
      const b2 = stepElixir(
        prevState.players.blue.elixir,
        prevState.tick,
        srcState.tick,
        srcState.pacing,
        true,
      );
      const r2 = stepElixir(
        prevState.players.red.elixir,
        prevState.tick,
        srcState.tick,
        srcState.pacing,
        true,
      );
      const m2 =
        (Object.is(b2, srcState.players.blue.elixir) ? 1 : 0) +
        (Object.is(r2, srcState.players.red.elixir) ? 1 : 0);
      if (m2 > m1) {
        delta.dm = 1;
        predBlueElixir = b2;
        predRedElixir = r2;
      } else {
        predBlueElixir = b1;
        predRedElixir = r1;
      }
    } else {
      predBlueElixir = b1;
      predRedElixir = r1;
    }
  }

  const bluePatch = packPlayerSide(
    prevState.players.blue,
    srcState.players.blue,
    predBlueElixir,
  );
  const redPatch = packPlayerSide(
    prevState.players.red,
    srcState.players.red,
    predRedElixir,
  );
  if (bluePatch || redPatch) {
    const pl: PlayerDeltas = {};
    if (bluePatch) pl.b = bluePatch;
    if (redPatch) pl.r = redPatch;
    delta.pl = pl;
  }

  if (removedTop) delta.r = removedTop;
  event.delta = delta;
  event.message = {
    ...message,
    state: statePatch as unknown as BattleSnapshot,
  };
  return event;
}

export function unpackPeerState(
  message: State,
  window: IdWindow | undefined,
  previous: EventBaseline | undefined,
  extras?: Pick<PeerStatePacket, "delta">,
): State {
  if (!previous || previous.matchId !== message.matchId)
    throw new Error("Battle event window has no matching baseline");

  if (!extras?.delta) {
    if (!window || previous.events.at(-1)?.id !== window.through)
      throw new Error("Battle event window has no matching baseline");
    const first = findById(previous.events, window.first);
    if (first < 0 || !Array.isArray(message.state.events))
      throw new Error("Invalid battle event window");
    return {
      ...message,
      state: {
        ...message.state,
        events: previous.events.slice(first).concat(message.state.events),
      },
    };
  }

  const prevState = previous.state;
  if (!prevState)
    throw new Error("Battle state delta has no matching baseline");
  const delta = extras.delta;
  const patchRec = message.state as unknown as Record<string, unknown>;
  const nextRec: Record<string, unknown> = {};
  const prevRec = prevState as unknown as Record<string, unknown>;
  const removed = delta.r;
  for (const k in prevRec) {
    if (removed && removed.includes(k)) continue;
    nextRec[k] = prevRec[k];
  }
  for (const k in patchRec) nextRec[k] = patchRec[k];

  if (delta.ew !== undefined)
    nextRec.events = unpackCompactWindow(delta.ew, prevState.events, "event");
  if (delta.aw !== undefined)
    nextRec.audioEvents = unpackCompactWindow(
      delta.aw,
      prevState.audioEvents,
      "audio",
    );
  if (delta.lw !== undefined)
    nextRec.lifecycleAudioEvents = unpackCompactWindow(
      delta.lw,
      prevState.lifecycleAudioEvents,
      "lifecycle audio",
    );

  const nextState = nextRec as unknown as BattleSnapshot;
  const tickDelta =
    nextState.tick > prevState.tick ? nextState.tick - prevState.tick : 0;

  if (delta.e !== undefined) {
    nextState.entities = unpackById(
      delta.e,
      prevState.entities,
      "entity",
      predictEntity,
      tickDelta,
    );
  }
  if (delta.p !== undefined) {
    nextState.projectiles = unpackById(
      delta.p,
      prevState.projectiles,
      "projectile",
      predictProjectile,
      tickDelta,
    );
  }
  if (delta.a !== undefined) {
    nextState.areas = unpackById(
      delta.a,
      prevState.areas,
      "area",
      predictArea,
      tickDelta,
    );
  }

  const doubleMode = delta.dm === 1;
  const predBlueElixir =
    tickDelta > 0 && !nextState.winner
      ? stepElixir(
          prevState.players.blue.elixir,
          prevState.tick,
          nextState.tick,
          nextState.pacing,
          doubleMode,
        )
      : undefined;
  const predRedElixir =
    tickDelta > 0 && !nextState.winner
      ? stepElixir(
          prevState.players.red.elixir,
          prevState.tick,
          nextState.tick,
          nextState.pacing,
          doubleMode,
        )
      : undefined;
  nextState.players = {
    blue: unpackPlayerSide(prevState.players.blue, delta.pl?.b, predBlueElixir),
    red: unpackPlayerSide(prevState.players.red, delta.pl?.r, predRedElixir),
  };

  return { ...message, state: nextState };
}
