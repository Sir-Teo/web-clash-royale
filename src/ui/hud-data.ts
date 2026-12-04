import type { NativeData, Part } from "./native";
import { battleClock, type BattleTiming } from "./announcements";
import { REGULATION_SECONDS } from "../game/match-pacing";
export interface HudData extends NativeData {
  crowns: Record<string, string>;
}
export type CrownCounts = { blue: number; red: number };
export function hudClock(b: BattleTiming, reducedMotion = false) {
  const { overtime, remaining } = battleClock(b);
  const age = b.time - REGULATION_SECONDS;
  const outgoing = overtime && !reducedMotion && age < 0.5;
  const remainingSeconds = Math.ceil(remaining);
  return {
    name: !overtime || outgoing ? "HUD_topRight" : "HUD_topRight_overtime",
    frame: !overtime
      ? 0
      : reducedMotion
        ? 14
        : outgoing
          ? Math.min(14, Math.floor(age * 30 + 1e-6))
          : Math.min(14, Math.floor((age - 0.5) * 30 + 1e-6)),
    seconds: outgoing ? 0 : remainingSeconds,
    remainingSeconds,
    overtime,
  };
}
/** Crown feedback uses presentation time; resets never manufacture past awards. */
export class CrownFeedback {
  time = 0;
  counts: CrownCounts = { blue: 0, red: 0 };
  starts: Record<keyof CrownCounts, number | null> = { blue: null, red: null };
  reset(time: number, counts: CrownCounts) {
    this.time = time;
    this.counts = { ...counts };
    this.starts = { blue: null, red: null };
  }
  update(time: number, counts: CrownCounts) {
    if (
      time < this.time ||
      counts.blue < this.counts.blue ||
      counts.red < this.counts.red
    ) {
      this.reset(time, counts);
      return;
    }
    if (counts.blue > this.counts.blue) this.starts.blue = time;
    if (this.starts.blue !== null && time - this.starts.blue >= 100 / 30)
      this.starts.blue = null;
    if (counts.red > this.counts.red) this.starts.red = time;
    if (this.starts.red !== null && time - this.starts.red >= 100 / 30)
      this.starts.red = null;
    this.counts.blue = counts.blue;
    this.counts.red = counts.red;
    this.time = time;
  }
  frame(team: keyof CrownCounts, reducedMotion = false) {
    const start = this.starts[team];
    return start === null || reducedMotion
      ? 99
      : Math.min(99, Math.max(0, Math.floor((this.time - start) * 30 + 1e-6)));
  }
}
const compose = (a: number[], b: number[]) => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];
export function hudParts(
  data: HudData,
  landscape: boolean,
  blue = 99,
  red = 99,
): Part[] {
  const name = landscape ? "HUD_rightMiddle_landscape" : "HUD_rightMiddle";
  const root = data.clips[name].frames[0];
  const out: Part[] = [];
  for (let i = 0; i < root.length; i++) {
    const p = root[i];
    if (p.shape !== -1) {
      out.push(p);
      continue;
    }
    const frames = data.clips[data.crowns[p.binding!]].frames[
      p.binding === "starPlayer" ? blue : red
    ];
    const pc = p.color;
    for (let j = 0; j < frames.length; j++) {
      const c = frames[j];
      const cc = c.color;
      out.push({
        ...c,
        binding: p.binding,
        matrix: compose(p.matrix, c.matrix),
        color: [
          Math.min(255, pc[0] + (cc[0] * pc[4]) / 255),
          Math.min(255, pc[1] + (cc[1] * pc[5]) / 255),
          Math.min(255, pc[2] + (cc[2] * pc[6]) / 255),
          (pc[3] * cc[3]) / 255,
          (pc[4] * cc[4]) / 255,
          (pc[5] * cc[5]) / 255,
          (pc[6] * cc[6]) / 255,
        ],
      });
    }
  }
  return out;
}
export function hudView(
  data: HudData,
  landscape: boolean,
  blue = 99,
  red = 99,
): NativeData {
  return {
    ...data,
    clips: {
      display: { fps: 30, frames: [hudParts(data, landscape, blue, red)] },
    },
  };
}
export const hudBox = (landscape: boolean) =>
  landscape ? "-215 -107 80 210" : "-69 -132 80 266";
export const hudTimeText = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
