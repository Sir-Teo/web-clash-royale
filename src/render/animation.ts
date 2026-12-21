import type { Team } from "../game/engine";
export interface AnimationClip {
  fps: number;
  frames: number[];
  source: string;
}
export function facing(dx: number, dy: number) {
  const angle = Math.atan2(dx, -dy);
  return {
    direction: 1 + Math.round((Math.abs(angle) / Math.PI) * 8),
    flip: dx < 0,
  };
}
const KIND_INDEX: Record<string, number> = {
  idle: 0,
  run: 1,
  attack: 2,
  attacking: 3,
  charge: 4,
  deploy: 5,
  dash: 6,
};
const clipLookupCache = new WeakMap<
  Record<string, AnimationClip>,
  (AnimationClip | undefined)[]
>();

function resolveClip(
  clips: Record<string, AnimationClip>,
  team: Team,
  kind: string,
  direction: number,
): AnimationClip {
  // Balloon has one facing. Other troops have nine source directions, mirrored to the left.
  let clip = clips[`${team}-${kind}-${direction}`];
  if (clip) return clip;
  if (direction !== 1) {
    clip = clips[`${team}-${kind}-1`];
    if (clip) return clip;
  }
  if (kind !== "run") {
    clip = clips[`${team}-run-${direction}`];
    if (clip) return clip;
    if (direction !== 1) {
      clip = clips[`${team}-run-1`];
      if (clip) return clip;
    }
  }
  if (kind !== "idle") {
    clip = clips[`${team}-idle-${direction}`];
    if (clip) return clip;
    if (direction !== 1) {
      clip = clips[`${team}-idle-1`];
      if (clip) return clip;
    }
  }
  if (team !== "blue") {
    clip = clips[`blue-${kind}-${direction}`];
    if (clip) return clip;
    if (direction !== 1) {
      clip = clips[`blue-${kind}-1`];
      if (clip) return clip;
    }
    if (kind !== "run") {
      clip = clips[`blue-run-${direction}`];
      if (clip) return clip;
      if (direction !== 1) {
        clip = clips[`blue-run-1`];
        if (clip) return clip;
      }
    }
    if (kind !== "idle") {
      clip = clips[`blue-idle-${direction}`];
      if (clip) return clip;
      if (direction !== 1) {
        clip = clips[`blue-idle-1`];
        if (clip) return clip;
      }
    }
  }
  for (const key in clips) return clips[key];
  return undefined as unknown as AnimationClip;
}

export function selectClip(
  clips: Record<string, AnimationClip>,
  team: Team,
  kind: string,
  direction: number,
): AnimationClip {
  const kindIdx = KIND_INDEX[kind];
  if (kindIdx !== undefined && direction >= 1 && direction <= 9) {
    let table = clipLookupCache.get(clips);
    if (!table) {
      table = new Array(2 * 7 * 9);
      clipLookupCache.set(clips, table);
    }
    const slot = ((team === "blue" ? 0 : 1) * 7 + kindIdx) * 9 + (direction - 1);
    const cached = table[slot];
    if (cached !== undefined) return cached;
    const resolved = resolveClip(clips, team, kind, direction);
    table[slot] = resolved;
    return resolved;
  }
  return resolveClip(clips, team, kind, direction);
}
/** Preserve source pacing unless a faster card hit interval requires compression. */
export function compressedFps(clip: AnimationClip, interval: number) {
  const needed = clip.frames.length / interval;
  return needed > clip.fps ? needed : clip.fps;
}
export function animationFrame(
  clip: AnimationClip,
  elapsed: number,
  oneShot: boolean,
  fps: number,
) {
  const length = clip.frames.length;
  const frame = Math.floor((elapsed > 0 ? elapsed : 0) * fps + 1e-6);
  return clip.frames[!oneShot ? frame % length : frame < length ? frame : length - 1];
}
