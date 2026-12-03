import { preloadNativeImages } from "./native-assets";
import { CARD_MAP, type CardId } from "../game/cards";
import { freezeNativeArtwork, renderNativeFrame, type NativeData } from "./native";

export interface CardData extends NativeData {
  portraits: Record<CardId, { shape: number; sourceId: number; name: string }>;
}
/** Only newly drawn cards animate; existing slots survive a hand DOM refresh. */
export class HandReveal {
  private slots = new Map<number, { id: string; start: number | null }>();
  private time = 0;
  reset(time: number, ids: readonly string[]) {
    this.time = time;
    this.slots = new Map(ids.map((id, i) => [i, { id, start: null }]));
  }
  frame(slot: number, id: string, time: number, fps = 60, end = 19) {
    if (time < this.time) this.slots.clear();
    this.time = time;
    const previous = this.slots.get(slot);
    if (!previous || previous.id !== id)
      this.slots.set(slot, { id, start: previous ? time : null });
    const state = this.slots.get(slot)!;
    if (state.start === null) return null;
    const frame = Math.max(0, Math.floor((time - state.start) * fps + 1e-6));
    if (frame > end) {
      state.start = null;
      return null;
    }
    return frame;
  }
}

export const nativeCardArt =
  '<span class="native-card-art" aria-hidden="true"></span>';
export class NativeCards {
  readonly reveal = new HandReveal();
  private data: CardData | null = null;
  private portraits = new Map<CardId, CardData>();
  private artHosts = new WeakMap<HTMLElement, HTMLElement>();
  private signatures = new WeakMap<HTMLElement, string>();
  private staticViews = new WeakMap<
    HTMLElement,
    {
      key: string;
      views: Map<string, Element>;
    }
  >();
  private serial = 0;
  private handFrameNeeded = false;
  private handFrameTime: number | null = null;
  private reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  private handReduced = this.reducedMotion.matches;
  constructor() {
    void this.load();
  }
  get loaded() {
    return this.data ? Object.keys(this.data.portraits).length : 0;
  }
  private async load() {
    try {
      const response = await fetch(
        `${import.meta.env.BASE_URL}assets/ui/cards/cards.json`,
      );
      if (!response.ok) throw new Error(`Card artwork: ${response.status}`);
      const data: CardData = await response.json();
      await Promise.all([
        document.fonts.load('18px "Supercell Magic"'),
        preloadNativeImages(data, `${import.meta.env.BASE_URL}assets/ui/cards`),
      ]);
      freezeNativeArtwork(data);
      this.data = data;
      this.hydrate();
      // Recheck a hand that changed before native artwork became available.
      this.handFrameNeeded = true;
    } catch (error) {
      console.warn(
        "Native cards unavailable; retaining fallback artwork",
        error,
      );
    }
  }
  hydrate(root: ParentNode = document) {
    if (!this.data) return;
    root
      .querySelectorAll<HTMLElement>("[data-native-card]")
      .forEach((e) =>
        this.draw(
          e,
          !this.reducedMotion.matches && e.dataset.cardClip === "reveal"
            ? Number(e.dataset.cardFrame)
            : null,
        ),
      );
  }
  reset(time: number, hand: readonly CardId[]) {
    this.reveal.reset(time, hand);
    this.handFrameNeeded = false;
    this.handFrameTime = null;
  }
  animateHand(root: ParentNode, time: number) {
    if (this.handReduced !== this.reducedMotion.matches) {
      this.handFrameNeeded = true;
      this.handFrameTime = null;
    }
    if (this.handFrameNeeded && time !== this.handFrameTime)
      this.updateHand(root, time);
  }
  updateHand(root: ParentNode, time: number) {
    if (!this.data) return;
    this.handFrameNeeded = false;
    this.handFrameTime = time;
    const reduced = this.reducedMotion.matches;
    this.handReduced = reduced;
    const clip = this.data.clips.reveal;
    const direct =
      root instanceof HTMLElement && root.id === "hand"
        ? root.children
        : root.querySelectorAll<HTMLElement>("[data-native-card][data-slot]");
    for (let i = 0; i < direct.length; i++) {
      const e = direct[i] as HTMLElement;
      const card = e.dataset.nativeCard;
      const slot = e.dataset.slot;
      if (!card || slot === undefined) continue;
      const frame = this.reveal.frame(
        Number(slot),
        card,
        time,
        clip.fps,
        clip.labels!.show_end,
      );
      if (!reduced && frame !== null && !e.classList.contains("selected"))
        this.handFrameNeeded = true;
      this.draw(e, reduced ? null : frame);
    }
  }
  draw(element: HTMLElement, revealFrame: number | null = null) {
    const id = element.dataset.nativeCard as CardId;
    if (!this.data?.portraits[id]) return;
    let host = this.artHosts.get(element);
    if (!host || !element.contains(host)) {
      host = element.querySelector<HTMLElement>(".native-card-art") ?? undefined;
      if (!host) return;
      this.artHosts.set(element, host);
    }
    const variant = element.dataset.cardVariant ?? "deck";
    const selected = element.classList.contains("selected");
    const clip =
      variant === "cost"
        ? "cost"
        : variant === "thumbnail"
          ? "hand"
          : variant === "hand" && revealFrame !== null && !selected
            ? "reveal"
            : `${variant}${selected ? "-selected" : ""}`;
    const frame = clip === "reveal" ? revealFrame! : 0;
    const cost = element.dataset.cardCost ?? String(CARD_MAP[id].cost);
    const mirrorCard = element.dataset.mirrorCard as CardId | undefined;
    const signature = `${id}:${clip}:${frame}:${cost}:${mirrorCard ?? ""}`;
    if (this.signatures.get(host) === signature) return;
    const staticKey = `${id}:${variant}:${cost}:${mirrorCard ?? ""}`;
    let saved = this.staticViews.get(host);
    const cached =
      clip !== "reveal" && saved?.key === staticKey
        ? saved.views.get(clip)
        : undefined;
    if (cached) {
      host.replaceChildren(cached);
      this.finishDraw(element, host, signature, clip, frame);
      return;
    }
    let data = this.portraits.get(id);
    if (!data) {
      data = {
        ...this.data,
        shapes: {
          ...this.data.shapes,
          [-1]: this.data.shapes[this.data.portraits[id].shape],
        },
      };
      this.portraits.set(id, data);
    }
    const card = CARD_MAP[id];
    renderNativeFrame(
      host,
      data,
      clip,
      frame,
      {
        "elixar_count/count": cost,
        "card/elixar_count/count": cost,
        count: cost,
        card_name: card.name,
        card_level: "Level 11",
      },
      {
        path: `${import.meta.env.BASE_URL}assets/ui/cards`,
        viewBox:
          variant === "cost"
            ? "-25 -27 50 54"
            : variant === "thumbnail"
              ? "-65 -80 130 160"
              : "-71 -86 142 177",
        prefix: `native-card-${++this.serial}`,
        fit: true,
        omit:
          variant === "thumbnail" ? ["elixar_count", "elixar_count/count"] : [],
      },
    );
    if (id === "mirror" && mirrorCard && this.data.portraits[mirrorCard]) {
      const svg = host.querySelector("svg")!;
      const ns = "http://www.w3.org/2000/svg";
      const clipId = `mirror-reflection-${this.serial}`;
      const defs = document.createElementNS(ns, "defs");
      const clipping = document.createElementNS(ns, "clipPath");
      clipping.id = clipId;
      const aperture = document.createElementNS(ns, "rect");
      for (const [key, value] of Object.entries({
        x: "-38",
        y: "-51",
        width: "76",
        height: "102",
        rx: "12",
      }))
        aperture.setAttribute(key, value);
      clipping.append(aperture);
      defs.append(clipping);
      svg.append(defs);
      const image = document.createElementNS(ns, "image");
      const portrait =
        this.data.shapes[this.data.portraits[mirrorCard].shape].polygons?.[0]
          .file;
      if (portrait) {
        image.setAttribute(
          "href",
          `${import.meta.env.BASE_URL}assets/ui/cards/${portrait}`,
        );
        image.setAttribute("x", "-38");
        image.setAttribute("y", "-51");
        image.setAttribute("width", "76");
        image.setAttribute("height", "102");
        image.setAttribute("preserveAspectRatio", "xMidYMid slice");
        image.setAttribute("clip-path", `url(#${clipId})`);
        image.setAttribute("opacity", "0.88");
        image.classList.add("mirror-reflection");
        svg.append(image);
      }
    }
    if (clip !== "reveal") {
      if (saved?.key !== staticKey) {
        saved = { key: staticKey, views: new Map() };
        this.staticViews.set(host, saved);
      }
      saved.views.set(clip, host.firstElementChild!);
    }
    this.finishDraw(element, host, signature, clip, frame);
  }
  private finishDraw(
    element: HTMLElement,
    host: HTMLElement,
    signature: string,
    clip: string,
    frame: number,
  ) {
    this.signatures.set(host, signature);
    element.classList.add("native-card-ready");
    element.dataset.cardClip = clip;
    element.dataset.cardFrame = String(frame);
  }
}
