import { ELIXIR_EPSILON, MAX_ELIXIR } from "../game/match-pacing";
import { preloadNativeImages } from "./native-assets";
import {
  freezeNativeArtwork,
  renderNativeFrame,
  renderRetainedNativeFrame,
  type NativeData,
} from "./native";
import { setAttribute, setText } from "./dom";

// Match the tolerance used by Battle.play at exact regeneration boundaries.
export function displayElixir(value: number) {
  const clamped = Math.max(0, Math.min(MAX_ELIXIR, value));
  const next = Math.ceil(clamped);
  return clamped + ELIXIR_EPSILON >= next ? next : clamped;
}

export interface ElixirSpend {
  time: number;
  cost: number;
  after: number;
}
/** Presentation follows simulation seconds, so pause/speed/seek cannot drift. */
export class ElixirFeedback {
  time = 0;
  value = 5;
  multiplier = 1;
  gain: number | null = null;
  pulse: number | null = null;
  fullSince: number | null = null;
  rateStart: number | null = null;
  spends: ElixirSpend[] = [];
  reset(time: number, value: number, multiplier: number) {
    this.time = time;
    this.value = value;
    this.multiplier = multiplier;
    this.gain = this.rateStart = null;
    this.pulse = null;
    this.fullSince = value >= MAX_ELIXIR ? time : null;
    this.spends = [];
  }
  spend(cost: number, time: number, after: number) {
    if (this.spends.length === 4) this.spends.shift();
    this.spends.push({ cost, time, after });
  }
  update(time: number, value: number, multiplier: number) {
    if (time < this.time) this.reset(time, value, multiplier);
    if (time > this.time && Math.floor(value) > Math.floor(this.value))
      this.gain = this.pulse = time;
    if (value >= MAX_ELIXIR) this.fullSince ??= time;
    else this.fullSince = null;
    if (multiplier !== this.multiplier) this.rateStart = time;
    this.time = time;
    this.value = value;
    this.multiplier = multiplier;
    if (this.spends.length > 0) {
      let keep = 0;
      for (let i = 0; i < this.spends.length; i++) {
        const s = this.spends[i];
        if (time - s.time < 40 / 30) this.spends[keep++] = s;
      }
      this.spends.length = keep;
    }
    if (this.gain !== null && time - this.gain >= 10 / 30) this.gain = null;
    if (this.pulse !== null && time - this.pulse >= 25 / 30) this.pulse = null;
  }
}
const options = {
  path: `${import.meta.env.BASE_URL}assets/ui/elixir`,
  viewBox: "-44 -27 454 62",
  prefix: "elixir",
};
const EMPTY_OVERRIDES: Record<string, string> = {};
const amountBinding = "elixirBarLeftNumbers/elixirAmount/txt";
const maximumBinding = "elixirBarLeftNumbers/TID_MAX_ELIXIR/TID_MAX_ELIXIR";
const frameAt = (time: number, start: number, frames: number) =>
  Math.min(frames - 1, Math.max(0, Math.floor((time - start) * 30 + 1e-6)));

export class NativeElixir {
  readonly feedback = new ElixirFeedback();
  private data: NativeData | null = null;
  private bar: HTMLElement;
  private requirement: HTMLElement;
  private gain: HTMLElement;
  private floats: HTMLElement;
  private rate: HTMLElement;
  private number: HTMLElement;
  private tip: HTMLElement;
  private flow: HTMLElement;
  private warning: HTMLElement;
  private bound = new Map<string, SVGGElement[]>();
  private amountTexts: SVGTextElement[] = [];
  private bodyGroups: SVGGElement[] = [];
  private endGroups: SVGGElement[] = [];
  private maxGroups: SVGGElement[] = [];
  private ghostGroups: SVGGElement[] = [];
  private signatures = new WeakMap<HTMLElement, string>();
  private serial = 0;
  private lastTime = NaN;
  private lastValue = NaN;
  private lastMultiplier = -1;
  private lastSelectedCost: number | null | undefined = undefined;
  private lastInteger = -1;
  private lastValueNow = "";
  private lastValueText = "";
  private lastFill = "";
  private lastFull: boolean | null = null;
  private lastInsufficient: boolean | null = null;
  private lastCostAttr = "";
  private lastRateHidden: boolean | null = null;
  private lastBodyOpacity = "";
  private lastEndOpacity = "";
  private lastBarWidth = NaN;
  private lastMaxOpacity = "";
  private lastGhostOpacity = "";
  private lastReqHidden: boolean | null = null;
  private lastGainHidden: boolean | null = null;
  private lastGainLeft = "";
  private lastTipHidden: boolean | null = null;
  private lastTipTransform = "";
  private lastFullHidden: boolean | null = null;
  private floatOverrides = { "icon/txt": "" };
  private rateOverrides = { "elixirRegen/elixir/txt": "" };
  private clipOptions = {
    path: options.path,
    viewBox: options.viewBox,
    prefix: options.prefix,
    transform: undefined as string | undefined,
  };
  private floatCount = 0;
  private trackWidth = 400;
  private pendingTrackWidth: number | null = null;
  constructor(private host: HTMLElement, private invalidate = () => {}) {
    this.bar = host.querySelector(".elixir-art")!;
    this.requirement = host.querySelector(".elixir-requirement")!;
    this.gain = host.querySelector(".elixir-gain")!;
    this.floats = host.querySelector(".elixir-floats")!;
    this.rate = host.querySelector("#elixir-rate")!;
    this.number = host.querySelector("#elixir-number")!;
    this.tip = host.querySelector(".elixir-tip")!;
    this.flow = host.querySelector(".elixir-flow")!;
    this.warning = host.querySelector(".elixir-warning")!;
    new ResizeObserver(([entry]) => {
      // Changing height inside this callback causes a ResizeObserver loop in
      // WebKit. Apply the new geometry during the next presentation update.
      const width = entry.contentRect.width < 280 ? 200 : 400;
      if (width !== (this.pendingTrackWidth ?? this.trackWidth)) {
        this.pendingTrackWidth = width;
        this.invalidate();
      }
    }).observe(host);
    void this.load();
  }
  get loaded() {
    return this.data ? Object.keys(this.data.clips).length : 0;
  }
  private async load() {
    try {
      const r = await fetch(
        `${import.meta.env.BASE_URL}assets/ui/elixir/elixir.json`,
      );
      if (!r.ok) throw new Error(`Native elixir: ${r.status}`);
      const data: NativeData = await r.json();
      await Promise.all([
        document.fonts.load('40px "Supercell Magic"'),
        preloadNativeImages(data, options.path),
      ]);
      freezeNativeArtwork(data);
      this.data = data;
      renderNativeFrame(
        this.bar,
        data,
        "elixir_bar",
        0,
        {},
        {
          ...options,
          bind: true,
          omit: ["bar_tip", "bar_flow", "elixirRequirementBar"],
        },
      );
      for (const group of this.bar.querySelectorAll<SVGGElement>(
        "[data-binding]",
      )) {
        const key = group.dataset.binding!;
        let list = this.bound.get(key);
        if (!list) {
          list = [];
          this.bound.set(key, list);
        }
        list.push(group);
      }
      this.bodyGroups = this.bound.get("bar_body") ?? [];
      this.endGroups = this.bound.get("bar_end") ?? [];
      this.maxGroups = this.bound.get(maximumBinding) ?? [];
      this.ghostGroups = this.bound.get("ghost") ?? [];
      this.amountTexts = (this.bound.get(amountBinding) ?? [])
        .map((g) => g.querySelector("text")!)
        .filter(Boolean);
      this.layout();
      this.groups("ghost", "opacity", "0");
      this.lastGhostOpacity = "0";
      this.host.classList.add("native-ready");
      this.invalidateCache();
      this.invalidate();
    } catch (error) {
      console.warn("Native elixir assets unavailable", error);
    }
  }
  private invalidateCache() {
    this.lastTime = NaN;
    this.lastValue = NaN;
    this.lastMultiplier = -1;
    this.lastSelectedCost = undefined;
    this.lastInteger = -1;
    this.lastBodyOpacity = "";
    this.lastEndOpacity = "";
    this.lastBarWidth = NaN;
    this.lastMaxOpacity = "";
    this.lastGhostOpacity = "";
    this.lastGainLeft = "";
    this.lastTipTransform = "";
  }
  private get viewBox() {
    return `-44 -27 ${this.trackWidth + 54} 62`;
  }
  private layout() {
    this.invalidateCache();
    this.host.style.aspectRatio = `${this.trackWidth + 54} / 62`;
    this.host.style.setProperty("--elixir-total", String(this.trackWidth + 54));
    this.host.style.setProperty("--elixir-unit", String(this.trackWidth / MAX_ELIXIR));
    this.bar.querySelector("svg")?.setAttribute("viewBox", this.viewBox);
    if (!this.data) return;
    // Native placeholders receive layout dimensions from the game client.
    this.groups("bar_bg", "transform", `scale(${this.trackWidth / 400} 1)`);
    this.groups("", "transform", `translate(${this.trackWidth - 400} 0)`);
    for (let i = 1; i < MAX_ELIXIR; i++) {
      const part = this.data.clips.elixir_bar.frames[0].find(
        (p) => p.binding === `d${i}`,
      )!;
      this.groups(
        `d${i}`,
        "transform",
        `translate(${(i * this.trackWidth) / 10 - part.matrix[4]} 0)`,
      );
    }
    this.groups(amountBinding, "transform", "translate(-35 0)");
    this.groups(
      maximumBinding,
      "transform",
      `translate(${this.trackWidth - 60} 0)`,
    );
    this.signatures = new WeakMap();
  }
  private groups(binding: string, attribute: string, value: string) {
    const list = this.bound.get(binding);
    if (!list) return;
    for (let i = 0; i < list.length; i++)
      if (list[i].getAttribute(attribute) !== value)
        list[i].setAttribute(attribute, value);
  }
  private setGroupAttr(list: SVGGElement[], attribute: string, value: string) {
    for (let i = 0; i < list.length; i++)
      list[i].setAttribute(attribute, value);
  }
  private clip(
    host: HTMLElement,
    name: string,
    frame: number,
    viewBox: string,
    overrides: Record<string, string> = EMPTY_OVERRIDES,
    transform?: string,
    overrideSig = "",
  ) {
    if (!this.data) return;
    const signature =
      overrides === EMPTY_OVERRIDES
        ? `${name}:${frame}`
        : overrideSig
          ? `${name}:${frame}:${overrideSig}`
          : `${name}:${frame}:${JSON.stringify(overrides)}`;
    if (this.signatures.get(host) === signature) return;
    this.signatures.set(host, signature);
    const prefix =
      (host.dataset.nativePrefix ??= `elixir-effect-${this.serial++}`);
    this.clipOptions.viewBox = viewBox;
    this.clipOptions.prefix = prefix;
    this.clipOptions.transform = transform;
    renderRetainedNativeFrame(
      host,
      this.data,
      name,
      frame,
      overrides,
      this.clipOptions,
    );
  }
  reset(time = 0, value = 5, multiplier = 1) {
    this.invalidateCache();
    this.feedback.reset(time, displayElixir(value), multiplier);
    if (this.floatCount > 0) {
      this.floats.replaceChildren();
      this.floatCount = 0;
    }
    this.gain.classList.add("hidden");
    this.lastGainHidden = true;
    this.signatures = new WeakMap();
  }
  spend(cost: number, time: number, after: number) {
    this.lastTime = NaN;
    this.feedback.spend(cost, time, after);
  }
  update(
    time: number,
    value: number,
    multiplier: number,
    selectedCost: number | null,
  ) {
    if (this.pendingTrackWidth !== null) {
      if (this.pendingTrackWidth !== this.trackWidth) {
        this.trackWidth = this.pendingTrackWidth;
        this.layout();
      }
      this.pendingTrackWidth = null;
    }
    value = displayElixir(value);
    if (
      time === this.lastTime &&
      value === this.lastValue &&
      multiplier === this.lastMultiplier &&
      selectedCost === this.lastSelectedCost
    )
      return;
    const integer = Math.floor(value);
    const integerChanged = integer !== this.lastInteger;
    const multChanged = multiplier !== this.lastMultiplier;
    const costChanged = selectedCost !== this.lastSelectedCost;
    this.lastTime = time;
    this.lastValue = value;
    this.lastMultiplier = multiplier;
    this.lastSelectedCost = selectedCost;
    this.feedback.update(time, value, multiplier);
    if (integerChanged) {
      const intStr = String(integer);
      setText(this.number, intStr);
      for (let i = 0; i < this.amountTexts.length; i++)
        this.amountTexts[i].textContent = intStr;
      if (this.data) setAttribute(this.bar, "aria-label", `${integer} elixir`);
      this.lastInteger = integer;
    }
    const valueNow = String(Math.round(value * 100) / 100);
    if (valueNow !== this.lastValueNow) {
      this.host.setAttribute("aria-valuenow", valueNow);
      this.lastValueNow = valueNow;
    }
    if (integerChanged || multChanged || costChanged) {
      const valueText = `${integer} of ${MAX_ELIXIR} elixir, ${multiplier} times regeneration${selectedCost !== null ? `, selected card costs ${selectedCost}` : ""}`;
      if (valueText !== this.lastValueText) {
        this.host.setAttribute("aria-valuetext", valueText);
        this.lastValueText = valueText;
      }
    }
    const full = value >= MAX_ELIXIR;
    if (full !== this.lastFull) {
      this.host.classList.toggle("full", full);
      this.lastFull = full;
    }
    const fill = `${value * 10}%`;
    if (fill !== this.lastFill) {
      this.host.style.setProperty("--elixir-value", fill);
      this.lastFill = fill;
    }
    const insufficient = selectedCost !== null && value < selectedCost;
    if (insufficient !== this.lastInsufficient) {
      this.host.classList.toggle("insufficient", insufficient);
      this.lastInsufficient = insufficient;
    }
    const costAttr = String(selectedCost ?? 0);
    if (costAttr !== this.lastCostAttr) {
      this.host.setAttribute("data-cost", costAttr);
      this.lastCostAttr = costAttr;
    }
    const rateHidden = multiplier === 1;
    if (rateHidden !== this.lastRateHidden) {
      this.rate.classList.toggle("hidden", rateHidden);
      this.lastRateHidden = rateHidden;
    }
    if (!this.data) {
      if (multChanged) setText(this.rate, `${multiplier}×`);
      return;
    }
    const unit = this.trackWidth / MAX_ELIXIR;
    const total = this.trackWidth + 54;
    const width = value * unit;
    if (width !== this.lastBarWidth) {
      this.lastBarWidth = width;
      // Stretch the native center strip; preserve the curved right cap.
      const bodyWidth = Math.max(0, width - 3.6 + 1.45);
      this.setGroupAttr(
        this.bodyGroups,
        "transform",
        `translate(-1.45 0) scale(${bodyWidth / 7.189453125} 1) translate(1.45 0)`,
      );
      this.setGroupAttr(
        this.endGroups,
        "transform",
        `translate(${width - 8.5447265625} 0)`,
      );
    }
    const bodyOp = value > 0 ? "1" : "0";
    if (bodyOp !== this.lastBodyOpacity) {
      this.setGroupAttr(this.bodyGroups, "opacity", bodyOp);
      this.lastBodyOpacity = bodyOp;
    }
    const endOp = value > 0.09 ? "1" : "0";
    if (endOp !== this.lastEndOpacity) {
      this.setGroupAttr(this.endGroups, "opacity", endOp);
      this.lastEndOpacity = endOp;
    }
    const maxOp = full ? "1" : "0";
    if (maxOp !== this.lastMaxOpacity) {
      this.setGroupAttr(this.maxGroups, "opacity", maxOp);
      this.lastMaxOpacity = maxOp;
    }
    const spends = this.feedback.spends;
    const latest = spends.length > 0 ? spends[spends.length - 1] : undefined;
    const ghostAge = latest ? time - latest.time : 1;
    if (latest && ghostAge < 0.33) {
      const ghostWidth = Math.min(
        this.trackWidth - latest.after * unit,
        latest.cost * unit,
      );
      this.setGroupAttr(
        this.ghostGroups,
        "transform",
        `translate(${latest.after * unit} 0) scale(${ghostWidth / 7.189453125} 1) translate(1.65 0)`,
      );
      const ghostOp = String(0.65 * (1 - ghostAge / 0.33));
      this.setGroupAttr(this.ghostGroups, "opacity", ghostOp);
      this.lastGhostOpacity = ghostOp;
    } else if (this.lastGhostOpacity !== "0") {
      this.setGroupAttr(this.ghostGroups, "opacity", "0");
      this.lastGhostOpacity = "0";
    }
    const cost = Math.max(0, Math.min(MAX_ELIXIR, selectedCost ?? 0));
    const reqHidden = !cost;
    if (reqHidden !== this.lastReqHidden) {
      this.requirement.classList.toggle("hidden", reqHidden);
      this.lastReqHidden = reqHidden;
    }
    if (cost)
      this.clip(
        this.requirement,
        "elixir_requirement",
        cost,
        this.viewBox,
        EMPTY_OVERRIDES,
        `scale(${this.trackWidth / 400} 1)`,
      );
    const gainHidden = this.feedback.gain === null;
    if (gainHidden !== this.lastGainHidden) {
      this.gain.classList.toggle("hidden", gainHidden);
      this.lastGainHidden = gainHidden;
    }
    if (!gainHidden) {
      const gainLeft = `${((44 + Math.max(0, integer - 1) * unit) / total) * 100}%`;
      if (gainLeft !== this.lastGainLeft) {
        this.gain.style.left = gainLeft;
        this.lastGainLeft = gainLeft;
      }
      this.clip(
        this.gain,
        "Elixir_bar_drop_anim",
        frameAt(time, this.feedback.gain!, 10),
        "-2 -27 44 62",
      );
    }
    const tipHidden = this.feedback.pulse === null;
    if (tipHidden !== this.lastTipHidden) {
      this.tip.classList.toggle("hidden", tipHidden);
      this.lastTipHidden = tipHidden;
    }
    if (!tipHidden) {
      const tipTransform = `translateX(${((width - (90.15527 * this.trackWidth) / 400) / total) * 100}%)`;
      if (tipTransform !== this.lastTipTransform) {
        this.tip.style.transform = tipTransform;
        this.lastTipTransform = tipTransform;
      }
      this.clip(
        this.tip,
        "elixir_tip",
        frameAt(time, this.feedback.pulse!, 25),
        this.viewBox,
        EMPTY_OVERRIDES,
        `scale(${this.trackWidth / 400} 1)`,
      );
    }
    const fullHidden = this.feedback.fullSince === null;
    if (fullHidden !== this.lastFullHidden) {
      this.flow.classList.toggle("hidden", fullHidden);
      this.warning.classList.toggle("hidden", fullHidden);
      this.lastFullHidden = fullHidden;
    }
    if (!fullHidden) {
      const age = time - this.feedback.fullSince!;
      this.clip(
        this.flow,
        "elixir_flow",
        Math.floor(age * 30 + 1e-6) % 30,
        this.viewBox,
        EMPTY_OVERRIDES,
        `scale(${this.trackWidth / 400} 1)`,
      );
      // Repeat the authored warning once every three seconds while capped.
      this.clip(
        this.warning,
        "elixir_warning",
        Math.min(29, Math.floor(age * 30 + 1e-6) % 90),
        "-180 -20 360 50",
      );
    }
    if (this.floatCount > 0 || spends.length > 0) {
      while (this.floatCount > spends.length) {
        this.floats.firstElementChild!.remove();
        this.floatCount--;
      }
      for (let i = 0; i < spends.length; i++) {
        const spend = spends[i];
        let element = this.floats.children[i] as HTMLElement | undefined;
        if (!element) {
          element = document.createElement("div");
          this.floats.append(element);
          this.floatCount++;
        }
        const floatLeft = `${((44 + Math.min(9.5, spend.after + spend.cost / 2) * unit) / total) * 100}%`;
        if (element.style.left !== floatLeft) element.style.left = floatLeft;
        const costText = `-${spend.cost}`;
        this.floatOverrides["icon/txt"] = costText;
        this.clip(
          element,
          "elixir_float_txt",
          frameAt(time, spend.time, 40),
          "-20 -80 40 100",
          this.floatOverrides,
          undefined,
          costText,
        );
      }
    }
    if (multiplier > 1) {
      const rateText = `x${multiplier}`;
      this.rateOverrides["elixirRegen/elixir/txt"] = rateText;
      this.clip(
        this.rate,
        "HUD_topRight_double_elixir",
        this.feedback.rateStart === null
          ? 14
          : frameAt(time, this.feedback.rateStart, 15),
        "-86 58 80 86",
        this.rateOverrides,
        undefined,
        rateText,
      );
    }
  }
}
export const elixirMarkup = `<div class="elixir-hud" id="elixir-hud" role="meter" aria-label="Elixir" aria-valuemin="0" aria-valuemax="${MAX_ELIXIR}" aria-valuenow="5"><span id="elixir-number">5</span><div class="elixir-art" aria-hidden="true"></div><div class="elixir-glints" aria-hidden="true"><div class="elixir-tip hidden"></div><div class="elixir-flow hidden"></div></div><div class="elixir-requirement hidden" aria-hidden="true"></div><div class="elixir-gain hidden" aria-hidden="true"></div><div class="elixir-floats" aria-hidden="true"></div><div class="elixir-warning hidden" aria-hidden="true"></div><div id="elixir-rate" class="native-elixir-rate hidden" aria-label="Elixir regeneration"></div></div>`;
