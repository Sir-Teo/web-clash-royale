import * as T from "three";
import type { BattleEvent, Entity, Team } from "../game/engine";
import { facing, selectClip } from "./animation";
import { spriteGeometry, type SpriteAsset } from "./sprites";
import source from "./bandit-trail-data.json" with { type: "json" };

export interface BanditAfterimage {
  key: string;
  x: number;
  y: number;
  team: Team;
  direction: number;
  flip: boolean;
  age: number;
  life: number;
  opacity: number;
}

const MAX_TRAIL_WINDOW = source.life[1] + (source.count - 1) * source.interval;

/** Derive native emitter samples from replayable dash events, including late peer snapshots. */
export function banditAfterimages(
  events: readonly BattleEvent[], entities: readonly Entity[], time: number,
): BanditAfterimage[] {
  const result: BanditAfterimage[] = [];
  for (let eIdx = 0; eIdx < events.length; eIdx++) {
    const start = events[eIdx];
    if (
      (start.effect !== "dash-start:bandit" && start.effect !== "dash-launch:bandit") ||
      !start.value ||
      time - start.time > MAX_TRAIL_WINDOW
    )
      continue;
    let end: BattleEvent | undefined;
    for (let j = 0; j < events.length; j++) {
      const ev = events[j];
      if (ev.effect === "dash-end:bandit" && ev.value === start.value && ev.time >= start.time) {
        end = ev;
        break;
      }
    }
    let actor: Entity | undefined;
    for (let j = 0; j < entities.length; j++) {
      if (entities[j].id === start.value) {
        actor = entities[j];
        break;
      }
    }
    const endpoint = end ?? (actor?.dash ? actor : undefined);
    if (!endpoint) continue;
    const dx = endpoint.x - start.x, dy = endpoint.y - start.y;
    const { direction, flip } = facing(dx, dy);
    const duration = end ? end.time - start.time : actor?.dash?.elapsed ?? 0;
    for (let index = 0; index < source.count; index++) {
      const delay = index * source.interval;
      if (delay > duration + 1e-8) continue;
      const age = time - start.time - delay;
      const life = source.life[0] +
        (((start.id * 17 + index * 13) % 8) / 7) *
        (source.life[1] - source.life[0]);
      if (age < 0 || age >= life) continue;
      const progress = duration > 0 ? Math.min(1, delay / duration) : 0;
      result.push({
        key: `${start.id}-${index}`,
        x: start.x + dx * progress,
        y: start.y + dy * progress,
        team: start.team,
        direction,
        flip,
        age,
        life,
        opacity: Math.max(0, 1 - age / Math.min(life, source.fadeOut)) * 0.7,
      });
    }
  }
  return result;
}

interface TrailSprite {
  mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial[]>;
  materials: T.MeshBasicMaterial[];
}

const EMPTY_AFTERIMAGES: BanditAfterimage[] = [];

export class NativeBanditTrail {
  private sprites = new Map<string, TrailSprite>();
  private pool: TrailSprite[] = [];
  private poolAsset: SpriteAsset | null = null;
  private activeKeys = new Set<string>();
  private visible: BanditAfterimage[] = EMPTY_AFTERIMAGES;
  private checkedEvents: readonly BattleEvent[] | null = null;
  private checkedLength = 0;
  private checkedLastId = -1;
  private hasDashEvents = false;

  constructor(private scene: T.Scene) {}

  get state() { return this.visible; }

  private disposePool() {
    for (let i = 0; i < this.pool.length; i++) {
      const visual = this.pool[i];
      this.scene.remove(visual.mesh);
      visual.materials.forEach((material) => material.dispose());
    }
    this.pool.length = 0;
    this.poolAsset = null;
  }

  update(
    events: readonly BattleEvent[], entities: readonly Entity[], time: number,
    asset: SpriteAsset | undefined, camera: T.Camera,
  ) {
    if (!asset) {
      this.visible = EMPTY_AFTERIMAGES;
      if (this.sprites.size === 0) return;
    } else {
      if (this.poolAsset !== null && this.poolAsset !== asset)
        this.disposePool();
      const len = events.length;
      const lastId = len > 0 ? events[len - 1].id : -1;
      if (
        events !== this.checkedEvents ||
        len !== this.checkedLength ||
        lastId !== this.checkedLastId
      ) {
        if (
          events === this.checkedEvents &&
          !this.hasDashEvents &&
          len >= this.checkedLength &&
          (this.checkedLength === 0 ||
            events[this.checkedLength - 1]?.id === this.checkedLastId)
        ) {
          for (let i = this.checkedLength; i < len; i++) {
            const ef = events[i].effect;
            if (ef === "dash-start:bandit" || ef === "dash-launch:bandit") {
              this.hasDashEvents = true;
              break;
            }
          }
        } else {
          let found = false;
          for (let i = 0; i < len; i++) {
            const ef = events[i].effect;
            if (ef === "dash-start:bandit" || ef === "dash-launch:bandit") {
              found = true;
              break;
            }
          }
          this.hasDashEvents = found;
        }
        this.checkedEvents = events;
        this.checkedLength = len;
        this.checkedLastId = lastId;
      }
      if (!this.hasDashEvents && this.sprites.size === 0) {
        this.visible = EMPTY_AFTERIMAGES;
        return;
      }
      this.visible = this.hasDashEvents
        ? banditAfterimages(events, entities, time)
        : EMPTY_AFTERIMAGES;
      if (this.visible.length === 0 && this.sprites.size === 0) return;
    }
    const active = this.activeKeys;
    active.clear();
    for (let i = 0; i < this.visible.length; i++) {
      const image = this.visible[i];
      active.add(image.key);
      const clip = selectClip(asset!.data.clips, image.team, "dash", image.direction);
      const frame = clip.frames[Math.min(clip.frames.length - 1,
        Math.floor(image.age * clip.fps + 1e-6))];
      let visual = this.sprites.get(image.key);
      if (!visual) {
        visual = this.pool.pop();
        if (visual) {
          visual.mesh.visible = true;
        } else {
          const materials = asset!.materials.map((material) => {
            const copy = material.clone();
            copy.transparent = true;
            copy.depthWrite = false;
            return copy;
          });
          const mesh = new T.Mesh(spriteGeometry(asset!, frame), materials);
          mesh.renderOrder = 1;
          this.scene.add(mesh);
          visual = { mesh, materials };
          this.poolAsset = asset!;
        }
        this.sprites.set(image.key, visual);
      }
      visual.mesh.geometry = spriteGeometry(asset!, frame);
      visual.mesh.position.set(image.x - 9, 0.2, image.y - 16);
      visual.mesh.quaternion.copy(camera.quaternion);
      visual.mesh.scale.set(image.flip ? -1 : 1, 1, 1);
      for (let m = 0; m < visual.materials.length; m++)
        visual.materials[m].opacity = image.opacity;
    }
    if (this.sprites.size > active.size) {
      for (const [key, visual] of this.sprites)
        if (!active.has(key)) {
          this.sprites.delete(key);
          if (asset && this.pool.length < 16) {
            visual.mesh.visible = false;
            this.pool.push(visual);
          } else {
            this.scene.remove(visual.mesh);
            visual.materials.forEach((material) => material.dispose());
          }
        }
    }
  }

  clear() {
    for (const visual of this.sprites.values()) {
      this.scene.remove(visual.mesh);
      visual.materials.forEach((material) => material.dispose());
    }
    this.sprites.clear();
    this.disposePool();
    this.visible = EMPTY_AFTERIMAGES;
    this.checkedEvents = null;
    this.checkedLength = 0;
    this.checkedLastId = -1;
    this.hasDashEvents = false;
  }
}
