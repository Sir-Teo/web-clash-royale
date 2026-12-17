import type { Entity } from "../game/engine";

// Reuse slots, not entity references. Compaction, replay seeks and incoming
// peer snapshots can all move an ID or replace its object between frames.
export class FrameEntities {
  private readonly slots = new Int32Array(8192);
  private overflow?: Map<number, number>;
  private entities: readonly Entity[] = [];
  readonly infernos: Entity[] = [];

  begin(entities: readonly Entity[]) {
    this.entities = entities;
    if (this.overflow?.size) this.overflow.clear();
    if (this.infernos.length) this.infernos.length = 0;
  }

  /** Called from the existing visual feature pass, before resolving targets. */
  index(slot: number) {
    const entity = this.entities[slot];
    const id = entity.id;
    if ((id >>> 0) < this.slots.length && (id | 0) === id)
      this.slots[id] = slot;
    else (this.overflow ??= new Map()).set(id, slot);
    if (entity.inferno && entity.hp > 0) this.infernos.push(entity);
    return entity;
  }

  get(id: number | null) {
    if (id === null) return;
    const slot = this.slots[id] ?? this.overflow?.get(id);
    if (slot === undefined) return;
    const entity = this.entities[slot];
    // A stale slot cannot resolve an absent ID, even after a rewind.
    return entity?.id === id ? entity : undefined;
  }
}
