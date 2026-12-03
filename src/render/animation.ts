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
export function selectClip(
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
export function animationFrame(
  clip: AnimationClip,
  elapsed: number,
  attack: boolean,
  interval: number,
) {
  // Preserve source pacing unless a faster card hit interval requires compression.
  const fps = attack
    ? Math.max(clip.fps, clip.frames.length / interval)
    : clip.fps;
  const frame = Math.floor(Math.max(0, elapsed) * fps + 1e-6);
  return clip.frames[
    attack
      ? Math.min(clip.frames.length - 1, frame)
      : frame % clip.frames.length
  ];
}
