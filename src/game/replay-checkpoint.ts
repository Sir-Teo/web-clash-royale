type ReplayHistory = {
  events: readonly unknown[];
  audioEvents: readonly unknown[];
  actions: readonly unknown[];
};

function cloneArray(arr: readonly unknown[]): unknown[] {
  const len = arr.length;
  const out = new Array(len);
  for (let i = 0; i < len; i++) {
    const item = arr[i];
    out[i] =
      item === null || typeof item !== "object" ? item : cloneObject(item);
  }
  return out;
}

function cloneObject(value: object): object {
  if (Array.isArray(value)) return cloneArray(value);
  if (value instanceof Map) {
    const out = new Map();
    for (const [k, v] of value)
      out.set(k, v === null || typeof v !== "object" ? v : cloneObject(v));
    return out;
  }
  if (value instanceof Set) {
    const out = new Set();
    for (const v of value)
      out.add(v === null || typeof v !== "object" ? v : cloneObject(v));
    return out;
  }
  // Spread uses V8 CloneObjectIC so cloned entities retain fast-property maps
  // instead of transitioning into slow dictionary mode.
  const out = { ...(value as Record<string, unknown>) };
  for (const key in out) {
    const item = out[key];
    if (item !== null && typeof item === "object")
      out[key] = cloneObject(item);
  }
  return out;
}

/** History entries are append-only; only their arrays need private copies. */
export function captureReplayState(battle: ReplayHistory, mutable: object) {
  const state = cloneObject(mutable);
  const events = battle.events.slice();
  const audioEvents = battle.audioEvents.slice();
  const actions = battle.actions.slice();
  return () => {
    Object.assign(battle, cloneObject(state), {
      events: events.slice(),
      audioEvents: audioEvents.slice(),
      actions: actions.slice(),
    });
  };
}
