import { preloadNativeImages } from "./native-assets";
import { EndClock, endView, earnedCrownScore, SCORE_REVEAL_FRAME, type EndResult } from "./ending-data";
import {
  freezeNativeArtwork,
  renderRetainedNativeFrame,
  type NativeData,
} from "./native";
const ENDING_PATH = `${import.meta.env.BASE_URL}assets/ui/ending`;
export class NativeEnding {
  readonly clock = new EndClock();
  private data: NativeData | null = null;
  private result: EndResult | null = null;
  private label = "";
  private lastStage = "";
  private lastFrame = -1;
  private lastStill = false;
  private hidden = true;
  private nextHidden = true;
  private readonly art: HTMLElement;
  private readonly next: HTMLButtonElement;
  onContinue = () => {};
  onCrown: (total: number) => void = () => {};
  constructor(private host: HTMLElement) {
    this.hidden = host.classList.contains("hidden");
    host.innerHTML =
      '<div class="native-ending-art" role="img"></div><button class="ending-continue hidden" type="button">Continue</button>';
    this.art = host.querySelector(".native-ending-art")!;
    this.next = host.querySelector(".ending-continue")!;
    this.next.onclick = () => this.onContinue();
    void this.load();
  }
  get loaded() {
    return this.data ? Object.keys(this.data.clips).length : 0;
  }
  get state() {
    return {
      ...this.clock.state,
      active: !!this.clock.state,
      time: this.clock.time,
      result: this.result,
    };
  }
  private async load() {
    try {
      const response = await fetch(
        `${import.meta.env.BASE_URL}assets/ui/ending/ending.json`,
      );
      if (!response.ok) throw new Error(`Native ending: ${response.status}`);
      const data: NativeData = await response.json();
      await Promise.all([
        document.fonts.load('59px "Supercell Magic"'),
        preloadNativeImages(data, `${import.meta.env.BASE_URL}assets/ui/ending`),
      ]);
      freezeNativeArtwork(data);
      this.data = data;
      if (this.result) this.update(0);
    } catch (error) {
      console.warn("Native ending assets unavailable", error);
    }
  }
  start(result: EndResult, hold = false) {
    this.reset();
    // A replay can seek straight to its last tick before the atlas loads.
    // Ordinary matches can still go directly to the results dialog.
    if (!this.data && !hold) return;
    this.result = result;
    this.clock.start(
      matchMedia("(prefers-reduced-motion: reduce)").matches,
      hold,
    );
    this.label = `Match over. ${result.names.blue}: ${result.crowns.blue} crowns. ${result.names.red}: ${result.crowns.red} crowns.`;
    if (!this.data) {
      this.art.setAttribute("aria-label", this.label);
      this.hidden = false;
      this.host.classList.remove("hidden");
      this.host.dataset.stage = "pending";
      this.art.textContent = `${result.names.blue}  ${result.crowns.blue} – ${result.crowns.red}  ${result.names.red}`;
      return;
    }
    this.update(0);
  }
  reset() {
    this.clock.reset();
    this.result = null;
    this.label = "";
    this.lastStage = "";
    this.lastFrame = -1;
    this.lastStill = false;
    this.art.replaceChildren();
    this.art.removeAttribute("aria-label");
    this.host.classList.add("hidden");
    this.hidden = true;
    this.next.classList.add("hidden");
    this.nextHidden = true;
    delete this.host.dataset.stage;
    delete this.host.dataset.frame;
  }
  skip() {
    this.clock.skip();
    this.update(0);
  }
  update(delta: number, canContinue = false) {
    if (!this.result) {
      if (!this.hidden) {
        this.host.classList.add("hidden");
        this.hidden = true;
      }
      return;
    }
    this.clock.advance(delta);
    const state = this.clock.state;
    if (!this.data && state) return;
    if (!state || !this.data) {
      if (!this.hidden) {
        this.host.classList.add("hidden");
        this.hidden = true;
      }
      return;
    }
    if (this.hidden) {
      this.host.classList.remove("hidden");
      this.hidden = false;
    }
    const hideNext = !canContinue;
    if (this.nextHidden !== hideNext) {
      this.next.classList.toggle("hidden", hideNext);
      this.nextHidden = hideNext;
    }
    if (
      state.stage === this.lastStage &&
      state.frame === this.lastFrame &&
      state.still === this.lastStill
    )
      return;
    if (state.stage === "scores" && !this.clock.hold && state.frame >= SCORE_REVEAL_FRAME &&
        (this.lastStage !== "scores" || this.lastFrame < SCORE_REVEAL_FRAME)) {
      const total = earnedCrownScore(this.result);
      if (total) this.onCrown(total);
    }
    this.lastStage = state.stage;
    this.lastFrame = state.frame;
    this.lastStill = state.still;
    const scores = state.stage === "scores";
    renderRetainedNativeFrame(
      this.art,
      scores
        ? endView(this.data, this.result, state.frame, state.still)
        : this.data,
      scores ? "display" : "finalScore",
      scores ? 0 : state.frame,
      {
        "playerName/txt": this.result.names.blue,
        "enemyName/txt": this.result.names.red,
      },
      {
        path: ENDING_PATH,
        viewBox: "-360 -260 720 520",
        prefix: "ending",
        ariaLabel: this.label,
        fit: true,
        bind: true,
      },
    );
    this.host.dataset.stage = state.stage;
    this.host.dataset.frame = String(state.frame);
  }
}
