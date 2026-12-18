import { preloadNativeImages } from "./native-assets";
import { CURRENT_RULES } from "../game/match-pacing";
import { CARDS, cardsForRules, type CardId } from "../game/cards";
import {
  freezeNativeArtwork,
  renderNativeFrame,
  renderRetainedNativeFrame,
  type NativeData,
  type SharedFrame,
} from "./native";

const THUMBNAIL_OMIT = ["elixar_count", "elixar_count/count"];
const CARDS_PATH = `${import.meta.env.BASE_URL}assets/ui/cards`;
const cardOverrides: Record<string, string> = {
  "elixar_count/count": "",
  "card/elixar_count/count": "",
  count: "",
  card_name: "",
  card_level: "Level 11",
};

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
  private portraits = new Map<string, CardData>();
  private portraitShapes = new Map<string, number>();
  private artHosts = new WeakMap<HTMLElement, HTMLElement>();
  private signatures = new WeakMap<HTMLElement, string>();
  private staticViews = new WeakMap<
    HTMLElement,
    {
      key: string;
      views: Map<string, Element>;
    }
  >();
  private staticSvgs = new WeakSet<Element>();
  private readonly collectionFrames = new WeakMap<Element, SharedFrame>();
  private loadedCount = 0;
  private serial = 0;
  // One bit per hand slot. A negative mask refreshes every slot after a
  // global change such as artwork loading or a motion preference change.
  private revealSlots = 0;
  private handFrameTime: number | null = null;
  private readonly reducedMotion = matchMedia(
    "(prefers-reduced-motion: reduce)",
  );
  private handReduced = this.reducedMotion.matches;
  constructor(private invalidate = () => {}, private readonly preloadPortraits = true) {
    this.reducedMotion.addEventListener("change", (event) => {
      this.handReduced = event.matches;
      this.revealSlots = -1;
      this.handFrameTime = null;
      this.invalidate();
    });
    void this.load();
  }
  get loaded() {
    return this.loadedCount;
  }
  hasPortrait(id: CardId) {
    return !!this.data?.portraits[id];
  }
  private async load() {
    try {
      const response = await fetch(
        `${import.meta.env.BASE_URL}assets/ui/cards/cards.json`,
      );
      if (!response.ok) throw new Error(`Card artwork: ${response.status}`);
      const data: CardData = await response.json();
      // Only decode active portraits at startup. The SVG for a historical
      // replay requests its original image from the offline cache on demand.
      const activeShapes = { ...data.shapes };
      if (!this.preloadPortraits) {
        for (const portrait of Object.values(data.portraits)) delete activeShapes[portrait.shape];
      }
      let next = -2;
      for (const { id, portrait } of CARDS) {
        if (!portrait) continue;
        // New cards share the same portrait frame in the archived SVG.
        data.portraits[id] ??= { ...data.portraits.knight, name: id };
        const slot = data.portraits[id].shape;
        const original = data.shapes[slot];
        const replacement = {
          ...original,
          polygons: original.polygons?.map(p => ({ ...p, file: `portrait-${portrait}.webp` })),
        };
        if (this.preloadPortraits) activeShapes[next] = replacement;
        this.portraitShapes.set(portrait, next);
        data.shapes[next--] = replacement;
      }
      await Promise.all([
        document.fonts.load('18px "Supercell Magic"'),
        preloadNativeImages({ shapes: activeShapes }, CARDS_PATH),
      ]);
      freezeNativeArtwork(data);
      this.data = data;
      this.loadedCount = Object.keys(data.portraits).length;
      this.hydrate();
      // Recheck a hand that changed before native artwork became available.
      this.revealSlots = -1;
      this.invalidate();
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
          !this.handReduced && e.dataset.cardClip === "reveal"
            ? Number(e.dataset.cardFrame)
            : null,
        ),
      );
  }
  reset(time: number, hand: readonly CardId[]) {
    this.reveal.reset(time, hand);
    this.revealSlots = 0;
    this.handFrameTime = null;
  }
  animateHand(root: ParentNode, time: number) {
    if (this.revealSlots && time !== this.handFrameTime)
      this.updateHand(root, time, 0);
  }
  updateHand(root: ParentNode, time: number, changedSlots = -1) {
    if (!this.data) return;
    const refresh = changedSlots | this.revealSlots;
    this.revealSlots = 0;
    this.handFrameTime = time;
    const reduced = this.handReduced;
    const clip = this.data.clips.reveal;
    const direct =
      root instanceof HTMLElement && root.id === "hand"
        ? root.children
        : root.querySelectorAll<HTMLElement>("[data-native-card][data-slot]");
    for (let i = 0; i < direct.length; i++) {
      if (!(refresh & (1 << i))) continue;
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
        this.revealSlots |= 1 << i;
      this.draw(e, reduced ? null : frame);
    }
  }
  private collectionFrame(element: HTMLElement) {
    const grid = element.closest("#collection-grid");
    if (!grid) return;
    const existing = this.collectionFrames.get(grid);
    if (existing) return existing;
    // Keep the shared artwork alive even when its first card is filtered out.
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.style.cssText = "position:absolute;width:0;height:0;pointer-events:none";
    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    svg.append(defs);
    grid.after(svg);
    const frame: SharedFrame = { defs, parts: new Map() };
    this.collectionFrames.set(grid, frame);
    return frame;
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
    const cards = cardsForRules(Number(element.dataset.cardVersion ?? CURRENT_RULES));
    const card = cards[id];
    const form = element.dataset.cardForm;
    const artKey = form ? `${form}-${id}` : card.portrait ?? id;
    const level = element.dataset.cardLevel ?? "11";
    const cost = element.dataset.cardCost ?? String(card.cost);
    const mirrorCard = element.dataset.mirrorCard as CardId | undefined;
    const reflectedArt = mirrorCard ? cards[mirrorCard]?.portrait ?? mirrorCard : "";
    const signature = `${artKey}:${card.name}:${clip}:${frame}:${level}:${cost}:${reflectedArt}`;
    if (this.signatures.get(host) === signature) return;
    const staticKey = `${artKey}:${card.name}:${variant}:${level}:${cost}:${reflectedArt}`;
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
    let data = this.portraits.get(artKey);
    if (!data) {
      // Every frame uses the same frozen library except its portrait slot.
      const shapes: CardData["shapes"] = Object.create(this.data.shapes);
      const base = this.data.shapes[this.portraitShapes.get(artKey) ?? this.data.portraits[id].shape];
      shapes[-1] = form ? {
        ...base,
        polygons: base.polygons?.map(p => ({...p, file: `portrait-${artKey}.webp`})),
      } : base;
      data = { ...this.data, shapes };
      this.portraits.set(artKey, data);
    }
    cardOverrides["elixar_count/count"] = cost;
    cardOverrides["card/elixar_count/count"] = cost;
    cardOverrides.count = cost;
    cardOverrides.card_name = card.name;
    cardOverrides.card_level = "Level " + level;
    const viewBox =
      variant === "cost"
        ? "-25 -27 50 54"
        : variant === "thumbnail"
          ? "-65 -80 130 160"
          : "-71 -86 142 177";
    const omit = variant === "thumbnail" ? THUMBNAIL_OMIT : undefined;
    if (clip === "reveal") {
      // Never mutate a cached static SVG in place during reveal animation.
      const current = host.firstElementChild;
      if (current && this.staticSvgs.has(current)) host.replaceChildren();
      const prefix =
        (host.dataset.revealPrefix ??= `native-card-${++this.serial}`);
      renderRetainedNativeFrame(host, data, clip, frame, cardOverrides, {
        path: CARDS_PATH,
        viewBox,
        prefix,
        fit: true,
        omit,
      });
    } else {
      renderNativeFrame(host, data, clip, frame, cardOverrides, {
        path: CARDS_PATH,
        viewBox,
        prefix: `native-card-${++this.serial}`,
        sharedFrame: clip === "deck" && element.hasAttribute("data-collection")
          ? this.collectionFrame(element) : undefined,
        fit: true,
        omit,
      });
    }
    if (id === "mirror" && mirrorCard && this.data.portraits[mirrorCard]) {
      const svg = host.firstElementChild as SVGSVGElement;
      const shape = this.portraitShapes.get(reflectedArt) ?? this.data.portraits[mirrorCard].shape;
      const portrait = this.data.shapes[shape].polygons?.[0].file;
      if (portrait) {
        const href = `${CARDS_PATH}/${portrait}`;
        const existing = svg.querySelector<SVGImageElement>(".mirror-reflection");
        if (existing) {
          if (existing.getAttribute("href") !== href)
            existing.setAttribute("href", href);
        } else {
          const ns = "http://www.w3.org/2000/svg";
          const clipId = `mirror-reflection-${++this.serial}`;
          const defs = document.createElementNS(ns, "defs");
          const clipping = document.createElementNS(ns, "clipPath");
          clipping.id = clipId;
          const aperture = document.createElementNS(ns, "rect");
          aperture.setAttribute("x", "-38");
          aperture.setAttribute("y", "-51");
          aperture.setAttribute("width", "76");
          aperture.setAttribute("height", "102");
          aperture.setAttribute("rx", "12");
          clipping.append(aperture);
          defs.append(clipping);
          svg.append(defs);
          const image = document.createElementNS(ns, "image");
          image.setAttribute("href", href);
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
    }
    if (clip !== "reveal") {
      if (saved?.key !== staticKey) {
        saved = { key: staticKey, views: new Map() };
        this.staticViews.set(host, saved);
      }
      const svg = host.firstElementChild!;
      this.staticSvgs.add(svg);
      saved.views.set(clip, svg);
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
