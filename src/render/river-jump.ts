import type { Entity } from "../game/engine";
import { RIVER_JUMP_RULES } from "../game/match-pacing";
import { NORTH_BANK, onBridge, riverJump, SOUTH_BANK } from "../game/river";
import { landingEffect } from "./destruction";

const WIDTH = SOUTH_BANK - NORTH_BANK;
// Match the original rider's 2.2 world-unit arc in this camera projection.
const HEIGHT = riverJump.height * 0.55;

/** Owned by a rider's visual. A new match or seek drops the previous sample. */
export class RiverCrossing {
  /** Height at the simulated position. */
  height = 0;
  private airborne = false;
  private x = 0;
  private y = 0;
  private time = -Infinity;
  private moved = 0;
  private landings = 0;
  private readonly modern: boolean;

  constructor(version: number) {
    this.modern = version >= RIVER_JUMP_RULES;
  }

  /** Follow the drawn rider, which moves between simulation ticks. */
  heightAt(x: number, y: number) {
    return this.airborne && y > NORTH_BANK && y < SOUTH_BANK &&
      (!this.modern || !onBridge(x))
      ? HEIGHT * Math.sin(Math.PI * (y - NORTH_BANK) / WIDTH) : 0;
  }

  advance(e: Entity, seed: number, now: number) {
    const { x, y } = e;
    const alive = this.airborne = e.hp > 0 && e.deploy <= 0;
    this.height = this.heightAt(x, y);
    const fromX = this.x, fromY = this.y;
    const elapsed = now - this.time;
    const moved = e.move > this.moved;
    this.x = x;
    this.y = y;
    this.time = now;
    this.moved = e.move;
    if (!alive || !moved || elapsed <= 0 || elapsed > 1) return;
    const north = this.modern ? y < fromY : e.team === "blue";
    const bank = north ? NORTH_BANK : SOUTH_BANK;
    if (north ? fromY <= bank || y > bank : fromY >= bank || y < bank) return;
    const fraction = (bank - fromY) / (y - fromY);
    const atX = fromX + (x - fromX) * fraction;
    if (this.modern && onBridge(atX)) return;
    // Ignore teleports, but allow a full second of accelerated movement.
    if (Math.hypot(x - fromX, y - fromY) > (this.modern ? 4 : 2.5)) return;
    const effect = landingEffect("hog-rider");
    if (!effect) return;
    return {
      effect, x: atX, y: bank, age: elapsed * (1 - fraction),
      seed: seed ^ e.id ^ Math.imul(++this.landings, 0x9e3779b9),
    };
  }
}
