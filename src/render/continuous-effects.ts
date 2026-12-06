import type { Entity, Point, Team } from "../game/engine";
import golem from "../game/golem-data.json" with { type: "json" };
import iceSpirit from "../game/ice-spirit-data.json" with { type: "json" };
import fireSpirits from "../game/fire-spirits-data.json" with { type: "json" };
import infernoTower from "../game/inferno-tower-data.json" with { type: "json" };
import definitions from "./destruction-data.json" with { type: "json" };
import { continuousEffect } from "./destruction";
import type { ContinuousEffect } from "./destruction";

export interface ContinuousBurst {
  actor: number;
  effect: ContinuousEffect;
  component: number;
  origin: Point;
  team: Team;
  seed: number;
  age: number;
}
interface Track extends Point { activeAge: number; seen: number }

const EMPTY_CONTINUOUS_BURSTS: ContinuousBurst[] = [];

// Follow authored continuous emissions as each actor moves; rebuild only
// particles still alive when a late peer snapshot first reaches the renderer.
export class NativeContinuousEffects {
  private tracks = new Map<number, Track>();
  private epoch = 0;
  get hasActive() {
    return this.tracks.size > 0;
  }
  reset() { this.tracks.clear(); }
  consume(entities: readonly Entity[], seed: number): ContinuousBurst[] {
    let bursts: ContinuousBurst[] | null = null;
    const epoch = ++this.epoch;
    let liveCount = 0;
    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      const effect = continuousEffect(entity.card);
      if (!effect || entity.hp <= 0 || entity.deploy > 1e-8) continue;
      liveCount++;
      const definition = definitions.continuities[entity.card as
        keyof typeof definitions.continuities];
      const deployTime = entity.card === "ice-spirit"
        ? 1 + iceSpirit.deployDelay :
        entity.card === "fire-spirits"
          ? 1 + fireSpirits.deployDelay :
        entity.card === "inferno-tower"
          ? infernoTower.deployTime : golem.golem.sourceDeployTime;
      const activeAge = Math.max(0, entity.age - deployTime);
      const previous = this.tracks.get(entity.id);
      // At a late peer snapshot, reconstruct only particles whose native life
      // can still overlap the current frame. Earlier positions are unknown.
      const lower = previous
        ? Math.max(previous.activeAge, activeAge - 7)
        : Math.max(-1e-6, activeAge - 7);
      const startCycle = Math.max(0, Math.floor(lower / definition.cycle));
      const endCycle = Math.floor(activeAge / definition.cycle);
      const components = definition.components;
      for (let cycle = startCycle; cycle <= endCycle; cycle++)
        for (let component = 0; component < components.length; component++) {
          const item = components[component];
          const emission = cycle * definition.cycle + item.delay;
          if (emission <= lower + 1e-8 || emission > activeAge + 1e-8) continue;
          const fraction = previous && activeAge > previous.activeAge
            ? Math.max(0, Math.min(1,
              (emission - previous.activeAge) / (activeAge - previous.activeAge)))
            : 1;
          (bursts ??= []).push({
            actor: entity.id,
            effect,
            component,
            origin: {
              x: previous ? previous.x + (entity.x - previous.x) * fraction : entity.x,
              y: previous ? previous.y + (entity.y - previous.y) * fraction : entity.y,
            },
            team: entity.team,
            seed: seed ^ entity.id ^ Math.imul(cycle + 1, 0x9e3779b9),
            age: Math.max(0, activeAge - emission),
          });
        }
      if (previous) {
        previous.x = entity.x;
        previous.y = entity.y;
        previous.activeAge = activeAge;
        previous.seen = epoch;
      } else {
        this.tracks.set(entity.id, { x: entity.x, y: entity.y, activeAge, seen: epoch });
      }
    }
    if (this.tracks.size > liveCount) {
      for (const [id, track] of this.tracks)
        if (track.seen !== epoch) this.tracks.delete(id);
    }
    return bursts ?? EMPTY_CONTINUOUS_BURSTS;
  }
}
