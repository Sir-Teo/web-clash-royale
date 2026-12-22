import * as T from "three";
import type { Projectile } from "../game/engine";
import type { EffectLibrary, EffectSprite } from "./effects";
import { leadFlight } from "./motion";

const point = { x: 0, y: 0 };

/** Keep the archived digging trail attached to Miner's moving underground path. */
export class NativeMinerTrails {
  private trails = new Map<number, EffectSprite>();
  private activeIds = new Set<number>();

  constructor(private scene: T.Scene, private effects: EffectLibrary) {}

  get state() {
    return [...this.trails.keys()];
  }

  update(projectiles: readonly Projectile[], camera: T.Camera, lead = 0) {
    if (projectiles.length === 0 && this.trails.size === 0) return;
    const active = this.activeIds;
    active.clear();
    for (let i = 0; i < projectiles.length; i++) {
      const projectile = projectiles[i];
      if (projectile.style !== "miner-travel" || !projectile.flight) continue;
      let sprite = this.trails.get(projectile.id);
      if (!sprite) {
        sprite = this.effects.make("miner_trail") ?? undefined;
        if (!sprite) continue;
        this.trails.set(projectile.id, sprite);
        this.scene.add(sprite.mesh);
      }
      active.add(projectile.id);
      leadFlight(projectile, lead, point);
      sprite.mesh.position.set(point.x - 9, 0.25, point.y - 16);
      sprite.mesh.quaternion.copy(camera.quaternion);
      this.effects.animate(sprite, (projectile.elapsed ?? 0) + lead, true);
    }
    if (this.trails.size > active.size) {
      for (const [id, sprite] of this.trails)
        if (!active.has(id)) {
          this.scene.remove(sprite.mesh);
          this.trails.delete(id);
        }
    }
  }

  clear() {
    for (const sprite of this.trails.values()) this.scene.remove(sprite.mesh);
    this.trails.clear();
  }
}
