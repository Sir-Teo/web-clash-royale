import type { Entity, Point } from "../game/engine";
import {
  freezeNativeArtwork,
  renderRetainedNativeFrame,
  type NativeData,
} from "../ui/native";
import source from "./charge-marker-data.json" with { type: "json" };

let cachedData: NativeData | null = null;
let cachedClip: NativeData["clips"][string] | null = null;
let cachedLife = 0;
function getChargeMarkerData() {
  if (!cachedData) {
    cachedData = source as NativeData;
    freezeNativeArtwork(cachedData);
    cachedClip = cachedData.clips.effect_charge;
    cachedLife = cachedClip.frames.length / cachedClip.fps;
  }
  return { data: cachedData, clip: cachedClip!, life: cachedLife };
}
interface Marker {
  host: HTMLDivElement;
  start: number;
  frame: number;
  lastSize: number;
  lastX: number;
  lastY: number;
}

/** The source SWF animates a dynamic `txt` child; its 43 matrices are retained. */
export class NativeChargeMarkers {
  private layer: HTMLDivElement;
  private markers = new Map<number, Marker>();
  private actorsById = new Map<number, Entity>();
  constructor(
    host: HTMLElement,
    private project: (x: number, y: number, height: number) => Point,
  ) {
    this.layer = document.createElement("div");
    this.layer.className = "charge-markers";
    Object.assign(this.layer.style, {
      position: "absolute",
      inset: "0",
      zIndex: "6",
      pointerEvents: "none",
      overflow: "hidden",
    });
    host.append(this.layer);
    void document.fonts.load('18px "Supercell Magic"');
  }
  get count() {
    return this.markers.size;
  }
  burst(actor: number, time: number, age: number) {
    const { life } = getChargeMarkerData();
    if (age >= life) return;
    this.markers.get(actor)?.host.remove();
    const host = document.createElement("div");
    host.className = "charge-marker";
    host.dataset.source = "effect_charge";
    host.setAttribute("aria-hidden", "true");
    Object.assign(host.style, {
      position: "absolute",
      left: "0",
      top: "0",
      transform: "translate(-50%,-50%)",
      fontFamily: '"Supercell Magic", sans-serif',
      fontSynthesis: "none",
    });
    this.layer.append(host);
    this.markers.set(actor, {
      host,
      start: time - age,
      frame: -1,
      lastSize: -1,
      lastX: NaN,
      lastY: NaN,
    });
  }
  update(
    entities: readonly Entity[],
    time: number,
    width: number,
    drawn: (id: number) => { x: number; z: number } | undefined = () => undefined,
  ) {
    if (this.markers.size === 0) return;
    const { data, clip, life } = getChargeMarkerData();
    const actors = this.actorsById;
    actors.clear();
    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      actors.set(entity.id, entity);
    }
    const size = Math.min(width * 0.67, 440);
    for (const [id, marker] of this.markers) {
      const actor = actors.get(id),
        age = time - marker.start;
      if (!actor || actor.hp <= 0 || age >= life) {
        marker.host.remove();
        this.markers.delete(id);
        continue;
      }
      const frame = Math.max(
        0,
        Math.min(clip.frames.length - 1, Math.floor(age * clip.fps)),
      );
      if (frame !== marker.frame) {
        const before = marker.host.firstElementChild;
        renderRetainedNativeFrame(
          marker.host,
          data,
          "effect_charge",
          frame,
          {},
          {
            path: `${import.meta.env.BASE_URL}assets/ui`,
            viewBox: "-180 -60 360 120",
            prefix: `charge-${id}`,
            font: "Supercell Magic",
          },
        );
        marker.host.dataset.frame = String(frame);
        const svg = marker.host.firstElementChild as SVGSVGElement | null;
        if (svg && svg !== before) {
          Object.assign(svg.style, {
            display: "block",
            width: "100%",
            height: "100%",
            overflow: "visible",
          });
        }
        marker.frame = frame;
      }
      if (size !== marker.lastSize) {
        marker.lastSize = size;
        marker.host.style.width = `${size}px`;
        marker.host.style.height = `${size / 3}px`;
      }
      const body = drawn(id);
      const point = body
        ? this.project(body.x + 9, body.z + 16, 3.05)
        : this.project(actor.x, actor.y, 3.05);
      if (point.x !== marker.lastX) {
        marker.lastX = point.x;
        marker.host.style.left = `${point.x}px`;
      }
      if (point.y !== marker.lastY) {
        marker.lastY = point.y;
        marker.host.style.top = `${point.y}px`;
      }
    }
    actors.clear();
  }
  clear() {
    for (const marker of this.markers.values()) marker.host.remove();
    this.markers.clear();
  }
  destroy() {
    this.clear();
    this.layer.remove();
  }
}
