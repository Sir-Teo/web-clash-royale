import packageAudio from "../game/apk-audio.json" with { type: "json" };
import settings from "../game/apk-battle-settings.json" with { type: "json" };
import { preloadNativeImages } from "./native-assets";
import {
  freezeNativeArtwork,
  renderRetainedNativeFrame,
  type NativeData,
} from "./native";
export { textureMatrix } from "./native";
import type { Mode } from "../game/engine";
import {
  matchTimeline,
  TICKS_PER_SECOND,
  REGULATION_SECONDS,
  type MatchPacing,
} from "../game/match-pacing";

export interface BattleTiming {
  time: number;
  winner: string | null;
  mode: Mode;
  pacing?: MatchPacing;
  rulesVersion?: number;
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
const phaseDeadline = (overtime: boolean, b: BattleTiming) =>
  overtime ? matchTimeline(b.mode, b.pacing, b.rulesVersion).end : REGULATION_SECONDS;
const frameAt = (time: number, start: number) =>
  Math.floor((time - start) * 30 + 1e-6);

const rampWarning = packageAudio["ui-battle-general"]["rate-change"][0];
const EMPTY_OVERRIDES: Record<string, string> = {};
const RATE_OVERRIDES: Record<number, Record<string, string>> = {
  3: { TID_X2_ELIXIR: "X3 Elixir" },
  5: { TID_X2_ELIXIR: "X5 Elixir" },
};
const ANNOUNCEMENT_PATH = `${import.meta.env.BASE_URL}assets/ui`;

export function battleClock(b: BattleTiming) {
  const overtime =
    b.time >= REGULATION_SECONDS && !(b.winner && b.time === REGULATION_SECONDS);
  return { overtime, remaining: Math.max(0, phaseDeadline(overtime, b) - b.time) };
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
    return { name: "print_endTimer", frame, overrides: EMPTY_OVERRIDES };
  }
  const deadline = phaseDeadline(overtime, b);
  if (remaining <= 30) {
    const frame = frameAt(b.time, deadline - 30);
    return frame < 80
      ? { name: "print_30secondsLeft", frame, overrides: EMPTY_OVERRIDES }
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
          overrides:
            duration === 60 ? EMPTY_OVERRIDES : { TID_60S: `+${duration}s` },
        }
      : null;
  }
  if (b.time < lastMinute) return null;
  const frame = frameAt(b.time, lastMinute);
  const timeline = matchTimeline(b.mode, b.pacing, b.rulesVersion);
  const tick = lastMinute * TICKS_PER_SECOND;
  const rate = timeline.phaseAt(tick).multiplier;
  const unchanged = rate === timeline.phaseAt(tick - 1).multiplier;
  return frame < (unchanged ? 71 : 148)
    ? {
        name: unchanged
          ? "print_60secondsLeft_overtime"
          : "print_60secondsLeft",
        frame,
        overrides: unchanged ? EMPTY_OVERRIDES : RATE_OVERRIDES[rate] ?? EMPTY_OVERRIDES,
      }
    : null;
}
export function timingCue(before: number | null, b: BattleTiming) {
  if (before === null || b.winner || b.time <= before || b.time - before > 0.5)
    return null;
  if (b.mode === "ramp") {
    // A scheduled warning takes precedence over the generic overtime jingle.
    const second = Math.floor(b.time);
    if (before < second && settings.timelines.RampUp.warnings.includes(second))
      return rampWarning;
  }
  const { overtime, remaining } = battleClock(b);
  if (before < REGULATION_SECONDS && overtime) return "sound_extra_time_jingle";
  const number = Math.ceil(remaining - 1e-8);
  const previous = Math.ceil(phaseDeadline(overtime, b) - before - 1e-8);
  return number >= 1 && number <= 10 && number !== previous
    ? `Countdown_${number}`
    : null;
}

export class NativeAnnouncements {
  private data: NativeData | null = null;
  private previous: number | null = null;
  private lastName: AnnouncementName | "" = "";
  private lastFrame = -1;
  private lastOverride60 = "";
  private lastOverrideX2 = "";
  private hidden = true;
  private current: Announcement | null = null;
  onCue: (file: string, volume: number) => void = () => {};
  constructor(private host: HTMLElement, private invalidate = () => {}) {
    this.hidden = host.classList.contains("hidden");
    void this.load();
  }
  get loaded() {
    return this.data ? Object.keys(this.data.clips).length : 0;
  }
  get state() {
    return this.current ? { ...this.current } : null;
  }
  cue(name: string) {
    if (name === rampWarning) return this.onCue(name, 0.35);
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
        preloadNativeImages(data, ANNOUNCEMENT_PATH),
      ]);
      freezeNativeArtwork(data);
      this.data = data;
      this.lastName = "";
      this.lastFrame = -1;
      this.invalidate();
    } catch (error) {
      console.warn("Native announcement assets unavailable", error);
    }
  }
  reset() {
    this.previous = null;
    this.current = null;
    this.lastName = "";
    this.lastFrame = -1;
    this.lastOverride60 = "";
    this.lastOverrideX2 = "";
    this.host.replaceChildren();
    this.host.setAttribute("aria-label", "Battle announcement");
    delete this.host.dataset.clip;
    delete this.host.dataset.frame;
    this.host.classList.add("hidden");
    this.hidden = true;
  }
  update(b: BattleTiming, visible: boolean) {
    const cue = visible ? timingCue(this.previous, b) : null;
    this.previous = b.time;
    if (cue) this.cue(cue);
    this.current = visible ? announcementAt(b) : null;
    if (!this.current || !this.data) {
      if (!this.hidden) {
        this.host.classList.add("hidden");
        this.hidden = true;
      }
      this.lastName = "";
      this.lastFrame = -1;
      return;
    }
    const selected = this.current;
    const ov60 = selected.overrides.TID_60S ?? "";
    const ovX2 = selected.overrides.TID_X2_ELIXIR ?? "";
    if (
      selected.name === this.lastName &&
      selected.frame === this.lastFrame &&
      ov60 === this.lastOverride60 &&
      ovX2 === this.lastOverrideX2
    )
      return;
    this.lastName = selected.name;
    this.lastFrame = selected.frame;
    this.lastOverride60 = ov60;
    this.lastOverrideX2 = ovX2;
    renderRetainedNativeFrame(
      this.host,
      this.data,
      selected.name,
      selected.frame,
      selected.overrides,
      {
        path: ANNOUNCEMENT_PATH,
        viewBox: "-360 -140 720 280",
        prefix: "announcement",
      },
    );
    this.host.dataset.clip = selected.name;
    this.host.dataset.frame = String(selected.frame);
    if (this.hidden) {
      this.host.classList.remove("hidden");
      this.hidden = false;
    }
  }
}
