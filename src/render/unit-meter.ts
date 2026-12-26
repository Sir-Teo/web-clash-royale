import type { Entity, Point } from "../game/battle-core";
import { CARD_MAP } from "../game/cards";
import type { evolutionStatus } from "../ui/evolution-status";
import type { productionStatus } from "../ui/production-status";
import "./unit-meter.css";

type Status = NonNullable<
  ReturnType<typeof evolutionStatus | typeof productionStatus>
>;

// Keep the meter attached to the combat ID. Streamed art may replace the
// rendered body between frames while its last image is still on screen.
export class UnitMeters {
  private meters = new Map<number, UnitMeter>();
  private active: UnitMeter[] = [];

  update(
    host: HTMLElement,
    e: Entity,
    status: Status,
    center: Point,
    clearance: number,
  ) {
    let meter = this.meters.get(e.id);
    if (!meter || meter.root.dataset.kind !== status.kind) {
      meter?.root.remove();
      meter = new UnitMeter(host, status);
      this.meters.set(e.id, meter);
    }
    meter.update(e, status, center, clearance);
    this.active.push(meter);
  }

  finishFrame(width: number) {
    if (!this.meters.size) return;
    if (this.meters.size > this.active.length) {
      for (const [id, meter] of this.meters) {
        if (this.active.includes(meter)) continue;
        meter.root.remove();
        this.meters.delete(id);
      }
    }
    UnitMeter.layout(this.active, width);
    this.active.length = 0;
  }

  clear() {
    for (const meter of this.meters.values()) meter.root.remove();
    this.meters.clear();
    this.active.length = 0;
  }
}

class UnitMeter {
  readonly root = document.createElement("div");
  private bar = document.createElement("span");
  private x = 0;
  private y = 0;
  private lastFill = -1;
  private lastX = NaN;
  private lastY = NaN;
  private label = "";

  constructor(host: HTMLElement, status: Status) {
    this.root.className =
      "phase" in status
        ? "unit-meter production-meter"
        : "unit-meter evolution-meter";
    this.root.dataset.kind = status.kind;
    this.root.setAttribute("role", "img");
    if ("capacity" in status)
      this.root.style.setProperty("--capacity", String(status.capacity));
    this.root.append(this.bar);
    host.append(this.root);
  }

  // Keep nearby spears on one row beside each other. For larger clusters,
  // reserve one extra row per overlap without measuring the DOM mid-frame.
  static layout(meters: UnitMeter[], width: number) {
    for (let i = 0; i < meters.length; i++) {
      const meter = meters[i];
      if (meter.root.dataset.kind !== "spear") continue;
      for (let j = i + 1; j < meters.length; j++) {
        const other = meters[j];
        if (
          other.root.dataset.kind !== "spear" ||
          Math.abs(meter.y - other.y) >= 11 ||
          Math.abs(meter.x - other.x) >= 26
        )
          continue;
        const middle = Math.max(
          28,
          Math.min(width - 28, (meter.x + other.x) / 2),
        );
        const direction = meter.x <= other.x ? 1 : -1;
        meter.x = middle - direction * 13;
        other.x = middle + direction * 13;
        break;
      }
    }
    for (let i = 0; i < meters.length; i++) {
      const meter = meters[i];
      const x = Math.round(meter.x);
      let y = Math.max(12, Math.round(meter.y));
      const step = y < 12 + i * 11 ? 11 : -11;
      for (let j = 0; j < i; j++) {
        const other = meters[j];
        const gap =
          meter.root.dataset.kind === "spear" &&
          other.root.dataset.kind === "spear"
            ? 26
            : 36;
        if (Math.abs(x - other.lastX) < gap && Math.abs(y - other.lastY) < 11) {
          y = other.lastY + step;
          j = -1;
        }
      }
      if (x !== meter.lastX || y !== meter.lastY) {
        meter.lastX = x;
        meter.lastY = y;
        meter.root.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`;
      }
    }
  }

  update(e: Entity, status: Status, center: Point, clearance: number) {
    this.x = center.x;
    this.y = center.y - clearance;
    if ("phase" in status && this.root.dataset.phase !== status.phase) {
      this.root.dataset.phase = status.phase;
      if (status.final) this.root.dataset.final = "+" + status.final;
      else delete this.root.dataset.final;
    }
    const count = "count" in status ? status.count : undefined;
    if (count !== undefined && this.root.dataset.count !== String(count))
      this.root.dataset.count = String(count);
    const fill = Math.round(
      100 *
        ("capacity" in status ? status.count / status.capacity : status.fill),
    );
    if (fill !== this.lastFill) {
      this.bar.style.setProperty("--fill", fill + "%");
      this.lastFill = fill;
    }
    this.root.classList.toggle("waiting", status.fill < 1 || status.stopped);
    const label =
      (e.team === "blue" ? "Blue " : "Red ") +
      (e.card === "tower" ? "" : CARD_MAP[e.card].name) +
      ", " +
      status.description +
      (status.stopped ? ", stunned" : "");
    if (label !== this.label) {
      this.root.setAttribute("aria-label", label);
      this.label = label;
    }
  }
}
