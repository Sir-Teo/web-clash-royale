import type { Entity, Point } from "../game/battle-core";
import { towers } from "../game/tower-troops";
import { chefStatus, daggerStatus } from "../ui/tower-status";

const pancake = `${import.meta.env.BASE_URL}assets/ui/abilities/mini-pekka.png`;

// Retain the nodes with the tower label. Its native HP artwork may be
// repainted independently. The whole label is discarded on a seek or KO.
export class TowerMeter {
  private root = document.createElement("div");
  private bar = document.createElement("div");
  private label = document.createElement("div");
  private shot?: HTMLImageElement;
  private lastFill = -1;
  private lastDescription = "";

  constructor(
    private host: HTMLElement,
    chef: boolean,
  ) {
    const root = this.root;
    root.className = chef
      ? "tower-meter chef-meter"
      : "tower-meter dagger-meter";
    root.setAttribute("aria-hidden", "true");
    this.bar.className = "tower-meter-bar";
    root.append(this.bar);
    if (chef) {
      const icon = new Image();
      icon.src = pancake;
      icon.alt = "";
      root.prepend(icon);
      root.append(this.label);
      this.label.className = "cook-time";
    } else root.style.setProperty("--charges", String(towers.duchess.charges));
    host.append(root);
  }

  // The left margin is free between the player names on a short battlefield.
  // In larger arenas the meter sits immediately below the King's HP.
  place(center: Point, height: number, team: Entity["team"]) {
    const compact = height < 440;
    this.root.classList.toggle("compact", compact);
    if (compact) {
      this.root.style.left = `calc(50% + ${6 - center.x}px)`;
      this.root.style.top = `calc(50% + ${height * (team === "red" ? 0.34 : 0.66) - center.y}px)`;
    } else {
      this.root.style.removeProperty("left");
      this.root.style.removeProperty("top");
    }
  }

  private display(fraction: number, description: string) {
    const fill = Math.round(fraction * 1000);
    if (fill !== this.lastFill) {
      this.bar.style.setProperty("--fill", fill / 10 + "%");
      this.lastFill = fill;
    }
    if (description !== this.lastDescription) {
      this.host.setAttribute("aria-description", description);
      this.lastDescription = description;
    }
  }

  daggers(tower: Entity) {
    const status = daggerStatus(tower);
    if (this.root.dataset.count !== String(status.count))
      this.root.dataset.count = String(status.count);
    this.root.classList.toggle("paused", status.paused);
    this.display(
      (status.count + status.partial) / towers.duchess.charges,
      status.description,
    );
  }

  cook(king: Entity, units: readonly Entity[], time: number) {
    const status = chefStatus(king, units, time);
    if (this.root.dataset.phase !== status.phase)
      this.root.dataset.phase = status.phase;
    if (this.label.textContent !== status.label)
      this.label.textContent = status.label;
    this.display(status.fraction, status.description);
    return status;
  }

  // Positions are projected relative to the King label so the artwork also
  // leaves with it on side changes. No wall-clock animation during a pause.
  serve(position?: Point) {
    if (!position) {
      this.shot?.remove();
      this.shot = undefined;
      return;
    }
    if (!this.shot) {
      this.shot = new Image();
      this.shot.alt = "";
      this.shot.className = "pancake-throw";
      this.shot.src = pancake;
      this.host.append(this.shot);
    }
    this.shot.style.transform = `translate(${position.x}px, ${position.y}px) translate(-50%, -50%)`;
  }
}
