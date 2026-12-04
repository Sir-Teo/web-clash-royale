type ReplayHistory = {
  events: readonly unknown[];
  audioEvents: readonly unknown[];
  actions: readonly unknown[];
};

/** History entries are append-only; only their arrays need private copies. */
export function captureReplayState(battle: ReplayHistory, mutable: object) {
  const state = structuredClone(mutable);
  const events = battle.events.slice();
  const audioEvents = battle.audioEvents.slice();
  const actions = battle.actions.slice();
  return () => {
    Object.assign(battle, structuredClone(state), {
      events: events.slice(),
      audioEvents: audioEvents.slice(),
      actions: actions.slice(),
    });
  };
}
