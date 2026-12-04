import { Battle, type Replay } from "./game/engine";
import { createReplayPlaybackWith } from "./replay-playback-core";

/** Rebuild canonical rules first; only the destination needs a display copy. */
export function createReplayPlayback(
  replay: Replay,
  targetTick = 0,
): { battle: Battle; source: Battle | null } {
  return createReplayPlaybackWith(
    replay,
    targetTick,
    (options) => new Battle(options),
  ) as { battle: Battle; source: Battle | null };
}
