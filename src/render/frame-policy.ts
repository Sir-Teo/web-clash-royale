type Screen = "lobby" | "battle" | "replay";

interface FrameState {
  screen: Screen;
  graphics: boolean;
  paused: boolean;
  multiplayer: boolean;
  finished: boolean;
  seeking: boolean;
  staticEnding: boolean;
  modal: string | null;
  reducedMotion: boolean;
}

/** Hidden documents suspend before a callback. A repaint can still be requested
 * while frozen, including after restoring a lost WebGL context. */
export function framePolicy(state: FrameState) {
  const lobby = state.screen === "lobby";
  const replay = state.screen === "replay";
  const frozen = lobby
    ? !!state.modal || state.reducedMotion
    : state.finished
      ? replay
        ? state.paused && state.staticEnding
        : state.modal === "result"
      : state.paused && !state.multiplayer;
  return {
    advance:
      state.graphics &&
      !lobby &&
      !state.paused &&
      !state.finished &&
      !(replay && state.seeking),
    frozen,
  };
}

export const MAX_TICKS_PER_FRAME = 15;

// Keep short stalls, including at 2x. A long suspension must not cause
// several seconds of delayed input, so limit outstanding work to one second.
export function simulationBudget(previous: number, delta: number) {
  const total = previous + Math.max(0, delta);
  return { pending: Math.min(total, 1), discarded: Math.max(0, total - 1) };
}
