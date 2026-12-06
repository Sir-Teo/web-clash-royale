import type { Entity } from "../game/engine";
import type { AnimatedSprite } from "./sprites";
import { SpriteFilterStack } from "./sprite-filter";
import source from "./rage-filter-data.json" with { type: "json" };

interface RageActor {
  start: number;
  frame: number;
  sprite: AnimatedSprite;
}

export function rageFilterFrame(age: number) {
  return Math.floor(Math.max(0, age) * source.fps + 1e-6) % source.colors.length;
}

/** Archived 50-frame purple filter for Raged native troop artwork. */
export class NativeRageFilter {
  private actors = new Map<number, RageActor>();
  private active = new Set<number>();

  constructor(private filters = new SpriteFilterStack()) {}

  get hasActive() {
    return this.actors.size > 0;
  }

  get state() {
    return [...this.actors.entries()].map(([id, actor]) => ({
      id,
      frame: actor.frame,
      color: source.colors[actor.frame],
      applied: this.filters.has(id, "rage"),
    }));
  }

  update(
    entities: readonly Entity[],
    time: number,
    spriteFor: (id: number) => AnimatedSprite | undefined,
  ) {
    const active = this.active;
    active.clear();
    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      if (entity.hp <= 0 || !entity.rage || entity.rage.remaining <= 0) continue;
      const sprite = spriteFor(entity.id);
      if (!sprite) continue;
      active.add(entity.id);
      let actor = this.actors.get(entity.id);
      if (actor?.sprite !== sprite) {
        actor = { start: time, frame: 0, sprite };
        this.actors.set(entity.id, actor);
      }
      actor.frame = rageFilterFrame(time - actor.start);
      this.filters.set(entity.id, "rage", sprite, source.colors[actor.frame]);
    }
    if (this.actors.size) {
      for (const id of this.actors.keys())
        if (!active.has(id)) {
          this.filters.remove(id, "rage");
          this.actors.delete(id);
        }
    }
  }

  clear() {
    for (const id of this.actors.keys()) this.filters.remove(id, "rage");
    this.actors.clear();
  }
}
