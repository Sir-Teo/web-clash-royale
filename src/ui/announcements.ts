import { preloadNativeImages } from "./native-assets";
import {
  freezeNativeArtwork,
  renderRetainedNativeFrame,
  type NativeData,
} from "./native";
export { textureMatrix } from "./native";
import type { Mode } from "../game/engine";
import {
  battleEndTime,
  REGULATION_SECONDS,
  type MatchPacing,
} from "../game/match-pacing";

export interface BattleTiming {
  time: number;
  winner: string | null;
  mode: Mode;
  pacing?: MatchPacing;
}
export type AnnouncementName =
  | "print_endTimer"
  | "print_30secondsLeft"
  | "print_60secondsLeft"
  | "print_60secondsLeft_overtime"
  | "print_extra_time";
export interface Announcement {
  name: AnnouncementName;
  frame: number;
  overrides: Record<string, string>;
}
const phaseDeadline = (overtime: boolean, pacing?: MatchPacing) =>
  overtime ? battleEndTime(pacing) : REGULATION_SECONDS;
const frameAt = (time: number, start: number) =>
  Math.floor((time - start) * 30 + 1e-6);

export function battleClock(b: BattleTiming) {
  const overtime =
    b.time >= REGULATION_SECONDS && !(b.winner && b.time === REGULATION_SECONDS);
  return { overtime, remaining: Math.max(0, phaseDeadline(overtime, b.pacing) - b.time) };
}
export function announcementAt(b: BattleTiming): Announcement | null {
  if (b.winner) return null;
  const { overtime, remaining } = battleClock(b);
  if (remaining <= 0) return null;
  if (remaining <= 12) {
    const frame =
      remaining > 10
        ? Math.min(58, Math.floor((12 - remaining) * 30 + 1e-6))
        : Math.min(356, 59 + Math.floor((10 - remaining) * 30 + 1e-6));
    return { name: "print_endTimer", frame, overrides: {} };
  }
  const deadline = phaseDeadline(overtime, b.pacing);
  if (remaining <= 30) {
    const frame = frameAt(b.time, deadline - 30);
    return frame < 80
      ? { name: "print_30secondsLeft", frame, overrides: {} }
      : null;
  }
  const lastMinute = deadline - 60;
  if (overtime && (b.time < lastMinute || lastMinute === REGULATION_SECONDS)) {
    const frame = frameAt(b.time, REGULATION_SECONDS);
    const duration = deadline - REGULATION_SECONDS;
    return frame < 139
      ? {
          name: "print_extra_time",
          frame,
          overrides: duration === 60 ? {} : { TID_60S: `+${duration}s` },
        }
      : null;
  }
  if (b.time < lastMinute) return null;
  const frame = frameAt(b.time, lastMinute);
  const alreadyDouble = overtime ? b.pacing !== undefined : b.mode === "double";
  return frame < (alreadyDouble ? 71 : 148)
    ? {
        name: alreadyDouble
          ? "print_60secondsLeft_overtime"
          : "print_60secondsLeft",
        frame,
        overrides: overtime && !alreadyDouble ? { TID_X2_ELIXIR: "X3 Elixir" } : {},
      }
    : null;
}
export function timingCue(before: number | null, b: BattleTiming) {
  if (before === null || b.winner || b.time <= before || b.time - before > 0.5)
    return null;
  const { overtime, remaining } = battleClock(b);
  if (before < REGULATION_SECONDS && overtime) return "sound_extra_time_jingle";
  const number = Math.ceil(remaining - 1e-8);
  const previous = Math.ceil(phaseDeadline(overtime, b.pacing) - before - 1e-8);
  return number >= 1 && number <= 10 && number !== previous
    ? `Countdown_${number}`
    : null;
}

export class NativeAnnouncements {
  private data: NativeData | null = null;
  private previous: number | null = null;
  private signature = "";
  private current: Announcement | null = null;
  onCue: (file: string, volume: number) => void = () => {};
  constructor(private host: HTMLElement) {
    void this.load();
  }
  get loaded() {
    return this.data ? Object.keys(this.data.clips).length : 0;
  }
  get state() {
    return this.current ? { ...this.current } : null;
  }
  cue(name: string) {
    const sound = this.data?.audio[name];
    if (sound) this.onCue(sound.file, sound.volume * 0.35);
  }
  private async load() {
    try {
      const response = await fetch(
        `${import.meta.env.BASE_URL}assets/ui/announcements.json`,
      );
      if (!response.ok) throw new Error(`Native UI: ${response.status}`);
      const data: NativeData = await response.json();
      await Promise.all([
        document.fonts.load('40px "Supercell Magic"'),
        preloadNativeImages(data, `${import.meta.env.BASE_URL}assets/ui`),
      ]);
      freezeNativeArtwork(data);
      this.data = data;
      this.signature = "";
    } catch (error) {
      console.warn("Native announcement assets unavailable", error);
    }
  }
  reset() {
    this.previous = null;
    this.current = null;
    this.signature = "";
    this.host.replaceChildren();
    this.host.setAttribute("aria-label", "Battle announcement");
    delete this.host.dataset.clip;
    delete this.host.dataset.frame;
    this.host.classList.add("hidden");
  }
  update(b: BattleTiming, visible: boolean) {
    const cue = visible ? timingCue(this.previous, b) : null;
    this.previous = b.time;
    if (cue) this.cue(cue);
    this.current = visible ? announcementAt(b) : null;
    if (!this.current || !this.data) {
      if (!this.host.classList.contains("hidden"))
        this.host.classList.add("hidden");
      this.signature = "";
      return;
    }
    const selected = this.current;
    const signature = JSON.stringify(selected);
    if (signature === this.signature) return;
    this.signature = signature;
    renderRetainedNativeFrame(
      this.host,
      this.data,
      selected.name,
      selected.frame,
      selected.overrides,
      {
        path: `${import.meta.env.BASE_URL}assets/ui`,
        viewBox: "-360 -140 720 280",
        prefix: "announcement",
      },
    );
    this.host.dataset.clip = selected.name;
    this.host.dataset.frame = String(selected.frame);
    if (this.host.classList.contains("hidden"))
      this.host.classList.remove("hidden");
  }
}
