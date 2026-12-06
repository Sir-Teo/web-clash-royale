import { preloadNativeImages } from "./native-assets";
import {
  freezeNativeArtwork,
  renderRetainedNativeFrame,
  type NativeData,
} from "./native";
import "./connection.css";

const CONNECTION_PATH = `${import.meta.env.BASE_URL}assets/ui/connection`;
const EMPTY_OVERRIDES: Record<string, string> = {};

/** Original bad_connection clip; connection state remains owned by the client. */
export class NativeConnectionWarning {
  private data: NativeData | null = null;
  private requested = false;
  private hidden = true;
  private start: number | null = null;
  private frame = -1;
  private readonly motion = matchMedia("(prefers-reduced-motion: reduce)");
  private reducedValue = this.motion.matches;
  constructor(private host: HTMLElement) {
    this.motion.addEventListener?.("change", (e) => {
      this.reducedValue = e.matches;
    });
    host.classList.add("native-connection-warning", "hidden");
    host.setAttribute("aria-hidden", "true");
    void this.load();
  }
  get loaded() {
    return this.data ? 1 : 0;
  }
  get state() {
    return {
      active: !this.hidden,
      frame: this.frame,
      reduced: this.reducedValue,
    };
  }
  private async load() {
    try {
      const response = await fetch(
        `${import.meta.env.BASE_URL}assets/ui/connection/connection.json`,
      );
      if (!response.ok)
        throw new Error(`Connection warning: ${response.status}`);
      const data: NativeData = await response.json();
      await preloadNativeImages(data, CONNECTION_PATH);
      freezeNativeArtwork(data);
      this.data = data;
      this.update();
    } catch (error) {
      console.warn(
        "Native connection artwork unavailable; retaining text status",
        error,
      );
    }
  }
  setActive(active: boolean) {
    if (this.requested === active) return;
    this.requested = active;
    this.start = null;
    this.frame = -1;
    this.update();
  }
  suspend() {
    this.start = null;
    this.frame = -1;
    if (!this.hidden) {
      this.host.classList.add("hidden");
      this.hidden = true;
    }
    delete this.host.dataset.frame;
  }
  reset() {
    this.requested = false;
    this.suspend();
  }
  update(now = performance.now() / 1000) {
    if (!this.requested || !this.data || document.hidden) {
      if (!this.hidden) {
        this.host.classList.add("hidden");
        this.hidden = true;
      }
      return;
    }
    this.start ??= now;
    const clip = this.data.clips.bad_connection;
    // Frame zero is the source's highest-opacity pose.
    const frame = this.reducedValue
      ? 0
      : Math.floor(Math.max(0, now - this.start) * clip.fps) %
        clip.frames.length;
    if (this.hidden) {
      this.host.classList.remove("hidden");
      this.hidden = false;
    }
    if (frame === this.frame) return;
    renderRetainedNativeFrame(
      this.host,
      this.data,
      "bad_connection",
      frame,
      EMPTY_OVERRIDES,
      {
        path: CONNECTION_PATH,
        viewBox: "-80 -80 160 160",
        prefix: "connection-warning",
      },
    );
    this.frame = frame;
    this.host.dataset.frame = String(frame);
  }
}
