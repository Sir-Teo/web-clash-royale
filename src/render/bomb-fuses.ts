import type { Point, Projectile } from "../game/battle-core";
import { TICKS_PER_SECOND } from "../game/match-pacing";
import { impactSteps } from "../game/projectile-impacts";
import "./bomb-fuses.css";

type Marker = {
  ring: HTMLDivElement;
  timer: HTMLSpanElement;
  seen: boolean;
  x: number;
  y: number;
  radius: number;
  labelY: number;
};

// The timer counts remaining combat steps, including the impact step. A
// replay can seek in either direction without starting a browser animation.
export function bombFuse(p: Projectile) {
  if (
    (p.style !== "bomb" && p.style !== "giant-skeleton-bomb") ||
    p.remaining <= 0 ||
    p.splash <= 0 ||
    p.duration <= 0
  )
    return;
  const ticks = impactSteps(p.remaining);
  return {
    ticks,
    seconds: (Math.ceil((ticks * 10) / TICKS_PER_SECOND) / 10).toFixed(1),
    fraction: Math.min(1, ticks / impactSteps(p.duration)),
  };
}

export class BombFuses {
  private markers = new Map<number, Marker>();

  constructor(private readonly screen: (x: number, y: number) => Point) {}

  show(p: Projectile, host: HTMLElement) {
    const fuse = bombFuse(p);
    if (!fuse) return;
    let marker = this.markers.get(p.id);
    if (!marker) {
      const ring = document.createElement("div");
      const timer = document.createElement("span");
      ring.className = "bomb-fuse";
      ring.setAttribute("role", "img");
      ring.append(timer);
      host.prepend(ring);
      marker = { ring, timer, seen: false, x: 0, y: 0, radius: 0, labelY: 0 };
      this.markers.set(p.id, marker);
    }
    const { ring, timer } = marker;
    marker.seen = true;
    const center = this.screen(p.tx, p.ty);
    const rx = Math.abs(this.screen(p.tx + p.splash, p.ty).x - center.x);
    const ry = Math.abs(this.screen(p.tx, p.ty + p.splash).y - center.y);
    const x = Math.round(center.x),
      y = Math.round(center.y);
    if (x !== marker.x || y !== marker.y || rx !== marker.radius) {
      ring.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      ring.style.width = 2 * rx + "px";
      ring.style.height = 2 * ry + "px";
      marker.x = x;
      marker.y = y;
      marker.radius = rx;
    }
    if (ring.dataset.team !== p.team || timer.textContent !== fuse.seconds) {
      ring.dataset.team = p.team;
      timer.textContent = fuse.seconds;
      ring.setAttribute(
        "aria-label",
        `${p.team === "blue" ? "Blue" : "Red"} bomb, ${p.damage} damage in ${fuse.seconds} s, ${p.splash} tile radius`,
      );
    }
    ring.classList.toggle("urgent", fuse.ticks <= TICKS_PER_SECOND);
    // Put labels on the outside of opposing blasts at the river. Flip
    // one if two drops occupy the same tile, without measuring the DOM.
    let below = y - ry < 15 || (p.ty >= 16 && p.ty < 28);
    for (const other of this.markers.values()) {
      if (other === marker || !other.seen || Math.abs(other.x - x) >= 32)
        continue;
      if (Math.abs(other.labelY - (y + (below ? ry : -ry))) < 17) {
        below = !below;
        break;
      }
    }
    marker.labelY = y + (below ? ry : -ry);
    ring.classList.toggle("below", below);
    ring.style.setProperty("--arc", Math.round(fuse.fraction * 360) + "deg");
  }

  finishFrame() {
    for (const [id, marker] of this.markers) {
      if (!marker.seen) {
        marker.ring.remove();
        this.markers.delete(id);
      } else marker.seen = false;
    }
  }

  clear() {
    for (const marker of this.markers.values()) marker.ring.remove();
    this.markers.clear();
  }
}
