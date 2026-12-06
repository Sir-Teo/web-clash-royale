import { preloadNativeImages } from "./native-assets";
import { freezeNativeArtwork, renderRetainedNativeFrame } from "./native";
import type { BattleTiming } from "./announcements";
import {
  CrownFeedback,
  hudClock,
  hudView,
  hudBox,
  hudTimeText,
  type CrownCounts,
  type HudData,
} from "./hud-data";
import "./hud.css";
let hudSerial = 0;
const HUD_PATH = `${import.meta.env.BASE_URL}assets/ui/hud`;
export class NativeBattleHud {
  readonly crowns = new CrownFeedback();
  private data: HudData | null = null;
  private timerArt: HTMLElement;
  private scoreArt: HTMLElement;
  private timerReady = false;
  private lastTimerName = "";
  private lastTimerFrame = -1;
  private lastTimerSeconds = -1;
  private lastTimerRemaining = -1;
  private lastLandscape: boolean | null = null;
  private lastBlueFrame = -1;
  private lastRedFrame = -1;
  private lastBlueCrowns = -1;
  private lastRedCrowns = -1;
  private starBlue: Element | null = null;
  private starRed: Element | null = null;
  private timerOverrides = { "timeLeft/txt": "" };
  private scoreOverrides = { "scorePlayer/txt": "", "scoreEnemy/txt": "" };
  private scoreReady = false;
  private landscape = matchMedia(
    "(orientation: landscape) and (max-height: 540px)",
  );
  private motion = matchMedia("(prefers-reduced-motion: reduce)");
  private landscapeValue = this.landscape.matches;
  private reducedValue = this.motion.matches;
  private prefix = `hud-${hudSerial++}`;
  constructor(
    private timer: HTMLElement,
    private score: HTMLElement,
    private invalidate = () => {},
  ) {
    this.timerArt = document.createElement("div");
    this.timerArt.className = "native-timer-art";
    this.timerArt.setAttribute("aria-hidden", "true");
    timer.append(this.timerArt);
    this.scoreArt = document.createElement("div");
    this.scoreArt.className = "native-score-art";
    this.scoreArt.setAttribute("aria-hidden", "true");
    score.append(this.scoreArt);
    this.landscape.addEventListener?.("change", (e) => {
      this.landscapeValue = e.matches;
      invalidate();
    });
    this.motion.addEventListener?.("change", (e) => {
      this.reducedValue = e.matches;
      invalidate();
    });
    void this.load();
  }
  get loaded() {
    return this.data ? Object.keys(this.data.clips).length : 0;
  }
  get state() {
    return {
      landscape: this.landscapeValue,
      blueFrame: this.crowns.frame("blue", this.reducedValue),
      redFrame: this.crowns.frame("red", this.reducedValue),
    };
  }
  private async load() {
    try {
      const r = await fetch(
        `${import.meta.env.BASE_URL}assets/ui/hud/hud.json`,
      );
      if (!r.ok) throw new Error(`Native HUD: ${r.status}`);
      const data: HudData = await r.json();
      await Promise.all([
        document.fonts.load('28px "Supercell Magic"'),
        preloadNativeImages(data, HUD_PATH),
      ]);
      freezeNativeArtwork(data);
      this.data = data;
      this.invalidate();
    } catch (error) {
      console.warn(
        "Native timer and crowns unavailable; retaining fallback HUD",
        error,
      );
    }
  }
  reset(time: number, counts: CrownCounts) {
    this.crowns.reset(time, counts);
    this.lastTimerName = "";
    this.lastTimerFrame = -1;
    this.lastTimerSeconds = -1;
    this.lastTimerRemaining = -1;
    this.lastLandscape = null;
    this.lastBlueFrame = -1;
    this.lastRedFrame = -1;
    this.lastBlueCrowns = -1;
    this.lastRedCrowns = -1;
    this.starBlue = null;
    this.starRed = null;
  }
  target(team: keyof CrownCounts): DOMRect | null {
    let el = team === "blue" ? this.starBlue : this.starRed;
    if (!el || !el.isConnected) {
      el = this.scoreArt.querySelector(
        `[data-binding="${team === "blue" ? "starPlayer" : "starEnemy"}"]`,
      );
      if (team === "blue") this.starBlue = el;
      else this.starRed = el;
    }
    return el?.getBoundingClientRect() ?? null;
  }
  update(b: BattleTiming, counts: CrownCounts, presentationTime = b.time) {
    this.crowns.update(presentationTime, counts);
    if (!this.data) return;
    const reduced = this.reducedValue;
    const clock = hudClock(b, reduced);
    if (
      clock.name !== this.lastTimerName ||
      clock.frame !== this.lastTimerFrame ||
      clock.seconds !== this.lastTimerSeconds ||
      clock.remainingSeconds !== this.lastTimerRemaining
    ) {
      const text = hudTimeText(clock.seconds);
      this.timerOverrides["timeLeft/txt"] = text;
      renderRetainedNativeFrame(
        this.timerArt,
        this.data,
        clock.name,
        clock.frame,
        this.timerOverrides,
        {
          path: HUD_PATH,
          viewBox: "-104 -5 112 70",
          prefix: `${this.prefix}-timer`,
        },
      );
      this.timerArt.dataset.clip = clock.name;
      this.timerArt.dataset.frame = String(clock.frame);
      if (!this.timerReady) {
        this.timerReady = true;
        this.timer.classList.add("native-timer-ready");
        for (const node of this.timer.querySelectorAll(
          "#phase-label,#match-clock",
        ))
          node.setAttribute("aria-hidden", "true");
        this.timer.setAttribute("role", "timer");
      }
      this.timer.setAttribute(
        "aria-label",
        `${clock.overtime ? "Overtime" : "Time left"}: ${hudTimeText(clock.remainingSeconds)}`,
      );
      this.lastTimerName = clock.name;
      this.lastTimerFrame = clock.frame;
      this.lastTimerSeconds = clock.seconds;
      this.lastTimerRemaining = clock.remainingSeconds;
    }
    const landscape = this.landscapeValue;
    const blueFrame = this.crowns.frame("blue", reduced);
    const redFrame = this.crowns.frame("red", reduced);
    if (
      landscape !== this.lastLandscape ||
      blueFrame !== this.lastBlueFrame ||
      redFrame !== this.lastRedFrame ||
      counts.blue !== this.lastBlueCrowns ||
      counts.red !== this.lastRedCrowns
    ) {
      this.scoreOverrides["scorePlayer/txt"] = String(counts.blue);
      this.scoreOverrides["scoreEnemy/txt"] = String(counts.red);
      renderRetainedNativeFrame(
        this.scoreArt,
        hudView(this.data, landscape, blueFrame, redFrame),
        "display",
        0,
        this.scoreOverrides,
        {
          path: HUD_PATH,
          viewBox: hudBox(landscape),
          prefix: `${this.prefix}-score`,
          bind: true,
        },
      );
      this.scoreArt.dataset.blueFrame = String(blueFrame);
      this.scoreArt.dataset.redFrame = String(redFrame);
      if (!this.scoreReady) {
        this.scoreReady = true;
        this.score.classList.add("native-score-ready");
        this.score.setAttribute("role", "img");
      }
      if (landscape !== this.lastLandscape) {
        this.score.classList.toggle("landscape-score", landscape);
        this.starBlue = null;
        this.starRed = null;
      }
      if (
        counts.blue !== this.lastBlueCrowns ||
        counts.red !== this.lastRedCrowns
      ) {
        this.score.setAttribute(
          "aria-label",
          `Crowns: Blue ${counts.blue}, Red ${counts.red}`,
        );
      }
      this.lastLandscape = landscape;
      this.lastBlueFrame = blueFrame;
      this.lastRedFrame = redFrame;
      this.lastBlueCrowns = counts.blue;
      this.lastRedCrowns = counts.red;
    }
  }
}
