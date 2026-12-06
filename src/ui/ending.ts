import { preloadNativeImages } from "./native-assets";
import { EndClock, endView, type EndResult } from "./ending-data";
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
  private lastStage = "";
  private lastFrame = -1;
  private lastStill = false;
  private hidden = true;
  private nextHidden = true;
  private readonly reduced = matchMedia("(prefers-reduced-motion: reduce)");
  private reducedValue = this.reduced.matches;
  private readonly art: HTMLElement;
  private readonly next: HTMLButtonElement;
  onContinue = () => {};
  constructor(private host: HTMLElement) {
    this.reduced.addEventListener?.("change", (e) => {
      this.reducedValue = e.matches;
    });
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
    } catch (error) {
      console.warn("Native ending assets unavailable", error);
    }
  }
  start(result: EndResult, hold = false) {
    this.reset();
    if (!this.data) return;
    this.result = result;
    this.clock.start(this.reducedValue, hold);
    this.update(0);
  }
  reset() {
    this.clock.reset();
    this.result = null;
    this.lastStage = "";
    this.lastFrame = -1;
    this.lastStill = false;
    this.art.replaceChildren();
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
        fit: true,
        bind: true,
      },
    );
    this.art.setAttribute(
      "aria-label",
      `Match over. ${this.result.names.blue}: ${this.result.crowns.blue} crowns. ${this.result.names.red}: ${this.result.crowns.red} crowns.`,
    );
    this.host.dataset.stage = state.stage;
    this.host.dataset.frame = String(state.frame);
  }
}
