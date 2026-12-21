import shells from "./collector-shells.json" with { type: "json" };
import * as T from "three";
import { AssetQueue, loadTexture, prepareAtlas } from "./texture";
import { sheetPath } from "./phone-sheets";
import type { Entity, Team } from "../game/engine";
import { makeMaterial, spriteGeometry } from "./sprites";
import type { SpriteAsset, SpriteData } from "./sprites";
import type { AnimationClip } from "./animation";
import { KING_ACTIVATION_TIME } from "../game/combat";
import { deploymentTime } from "../game/deployment";
import elixirCollector from "../game/elixir-collector-data.json" with { type: "json" };

export interface BuildingSprite {
  mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial[]>;
  asset: SpriteAsset;
  clip: AnimationClip & { labels: Record<string, number> };
  frame: number;
  princess?: {
    front: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial[]>;
    height: number;
  };
  attached?: {
    front: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial[]>;
    height: number;
  };
  king?: {
    team: Team;
    turret: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial[]>;
    front?: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial[]>;
    aim: number;
    turretFrame: number;
    frontFrame: number;
  };
}
export const LIVE_BUILDINGS = [
  "king",
  "cannon",
  "tesla",
  "mortar",
  "bomb-tower",
  "inferno-tower",
  "x-bow",
  "elixir-collector",
  "goblin-hut",
  "tombstone",
  "barbarian-hut",
] as const;

export class BuildingLibrary {
  assets = new Map<string, SpriteAsset>();
  private princessAsset?: SpriteAsset;
  private collector?: SpriteAsset;
  private collectorPrincess?: SpriteAsset;
  private collecting?: Promise<void>;
  get collectorReady() { return !!this.collector; }

  loadCollector() {
    return this.collecting ??= this.loadShells().finally(() => { this.collecting = undefined; });
  }
  private async loadShells() {
    if (this.collector || this.disposed) return;
    await this.load(["king"]);
    const base = this.assets.get("king");
    if (!base || this.disposed) return;
    try {
      const texture = await loadTexture(
        `${import.meta.env.BASE_URL}assets/collection/1057.webp`,
      );
      if (this.disposed) {
        texture.dispose();
        return;
      }
      prepareAtlas(texture, this.textureLimit);
      const material = makeMaterial(texture);
      material.depthTest = false;
      // The King, gun and Princess keep their own animation timelines.
      const shapes = { ...base.data.shapes };
      const pair = ([x, y]: number[]): [number, number] => [x, y];
      for (const [id, polygons] of Object.entries(shells))
        shapes[Number(id)] = polygons.map(({ sheet, xy, uv }) => ({
          sheet, xy: xy.map(pair), uv: uv.map(pair),
        }));
      const data = { ...base.data, shapes };
      this.collector = {
        ...base, data, geometry: new Map(),
        materials: [...base.materials, material],
        textures: [...base.textures, texture],
      };
    } catch (error) {
      console.warn("Could not load collector towers", error);
    }
  }
  private readonly loads: AssetQueue<string>;
  private disposed = false;
  constructor(private readonly textureLimit = Infinity) {
    this.loads = new AssetQueue(Number.isFinite(textureLimit) ? 3 : 6);
  }
  private async loadOne(id: string, onLoaded?: (id: string) => void) {
    if (this.disposed || this.assets.has(id)) return;
    try {
      const response = await fetch(
        `${import.meta.env.BASE_URL}assets/buildings/${id}.json`,
      );
      if (!response.ok) throw new Error(`Missing building ${id}`);
      const data: SpriteData = await response.json();
      if (this.disposed) return;
      const textures = await Promise.all(
        data.textures.map((t) =>
          loadTexture(
            `${import.meta.env.BASE_URL}assets/${sheetPath(`buildings/${t.file}`)}`,
          ),
        ),
      );
      if (this.disposed) {
        for (const texture of textures) texture.dispose();
        return;
      }
      for (const texture of textures) prepareAtlas(texture, this.textureLimit);
      this.assets.set(id, {
        data,
        textures,
        // SC buildings include a ground footprint below their authored
        // pivot. Composite the full billboard above opaque terrain; Three
        // still sorts these transparent sprites by their arena position.
        materials: textures.map((texture) => {
          const material = makeMaterial(texture);
          material.depthTest = false;
          return material;
        }),
        geometry: new Map(),
        scale:
          (id === "king"
            ? 3.5
            : id === "mortar" || id === "evo-mortar"
              ? 2.8
              : id === "bomb-tower"
                ? 2.5
                : id === "x-bow"
                  ? 2.8
                  : id === "elixir-collector"
                    ? 2.5
                    : id === "goblin-hut"
                      ? 2.5
                      : id === "tombstone"
                        ? 2.3
                        : id === "furnace"
                          ? 2.5
                          : id === "barbarian-hut"
                            ? 2.7
                            : id === "inferno-tower"
                              ? 2.4
                              : 2.2) /
          (data.bounds[2] - data.bounds[0]),
      });
      onLoaded?.(id);
    } catch (error) {
      console.warn(`Using static building artwork for ${id}`, error);
    }
  }
  async load(ids: Iterable<string> = LIVE_BUILDINGS, onLoaded?: (id: string) => void) {
    const pending: Promise<void>[] = [];
    for (const id of ids) {
      if (!this.assets.has(id))
        pending.push(this.loads.request(id, () => this.loadOne(id, onLoaded)));
    }
    await Promise.all(pending);
  }
  make(id: string, team: Team, collector = false): BuildingSprite | null {
    let asset = this.assets.get(id === "princess" ? "king" : id);
    if (!asset) return null;
    const skinned = collector && !!this.collector && (id === "king" || id === "princess");
    if (skinned) asset = this.collector!;
    if (id === "princess") {
      const slot = skinned ? "collectorPrincess" : "princessAsset";
      if (!this[slot]) {
        const base = spriteGeometry(
          asset,
          asset.data.clips["princess-blue"].frames[0],
        );
        base.computeBoundingBox();
        const width = base.boundingBox!.max.x - base.boundingBox!.min.x;
        // Both tower types share the original sheet and materials, while their
        // frame geometry uses each tower's world scale and authored origin.
        this[slot] = {
          ...asset,
          scale: (asset.scale * 2.85) / width,
          geometry: new Map(),
        };
      }
      asset = this[slot]!;
    }
    const key =
      id === "princess"
        ? `princess-${team}`
        : id === "mortar" || id === "evo-mortar"
          ? `${team}-idle-1`
          : team;
    const clip = asset.data.clips[key] as BuildingSprite["clip"],
      frame = clip.frames[0];
    const mesh = new T.Mesh(spriteGeometry(asset, frame), asset.materials);
    mesh.renderOrder = 1;
    mesh.userData.billboard = true;
    const sprite: BuildingSprite = { mesh, asset, clip, frame };
    if (id === "princess") {
      const front = new T.Mesh(
        spriteGeometry(asset, asset.data.clips[`${key}-front`].frames[0]),
        asset.materials,
      );
      front.position.z = 0.02;
      front.renderOrder = 1;
      mesh.add(front);
      sprite.princess = {
        front,
        height: asset.data.attachedCharacterHeight ?? 2.2,
      };
    }
    if (id === "bomb-tower") {
      const front = new T.Mesh(
        spriteGeometry(asset, asset.data.clips[`${team}-top`].frames[0]),
        asset.materials,
      );
      front.position.z = 0.02;
      front.renderOrder = 1;
      mesh.add(front);
      sprite.attached = {
        front,
        height: asset.data.attachedCharacterHeight ?? 3.2,
      };
    }
    if (id === "king") {
      const makeLayer = (name: string, depth: number) => {
        const clip = asset.data.clips[`${team}-${name}`];
        if (!clip) return undefined;
        const part = new T.Mesh(
          spriteGeometry(asset, clip.frames[0]),
          asset.materials,
        );
        part.position.z = depth;
        part.renderOrder = 1;
        part.visible = false;
        mesh.add(part);
        return part;
      };
      sprite.king = {
        team,
        turret: makeLayer("turret", 0.01)!,
        front: makeLayer("front", 0.02),
        aim: team === "blue" ? 0 : 35,
        turretFrame: asset.data.clips[`${team}-turret`].frames[0],
        frontFrame: asset.data.clips[`${team}-front`]?.frames[0] ?? -1,
      };
    }
    return sprite;
  }
  rubble(king: boolean) {
    const asset = this.assets.get("king");
    if (!asset) return null;
    const clip = asset.data.clips[king ? "rubble-2" : "rubble-1"];
    const mesh = new T.Mesh(
      spriteGeometry(asset, clip.frames[0]),
      asset.materials,
    );
    mesh.renderOrder = 0;
    return mesh;
  }
  frame(sprite: BuildingSprite, index: number) {
    const frame =
      sprite.clip.frames[
        Math.min(sprite.clip.frames.length - 1, Math.max(0, Math.round(index)))
      ];
    if (frame !== sprite.frame) {
      sprite.mesh.geometry = spriteGeometry(sprite.asset, frame);
      sprite.frame = frame;
    }
  }
  update(
    sprite: BuildingSprite,
    e: Entity,
    target: { x: number; y: number } | undefined,
    camera: T.Camera,
    time = 0,
    version?: number,
  ) {
    if ((e.card === "cannon" || e.card === "x-bow") && target) {
      const angle = Math.atan2(target.x - e.x, -(target.y - e.y));
      this.frame(sprite, Math.round((Math.abs(angle) / Math.PI) * 18));
      sprite.mesh.scale.x = angle < 0 ? -1 : 1;
    } else if (e.card === "cannon" || e.card === "x-bow") {
      this.frame(sprite, e.team === "blue" ? 0 : 18);
      sprite.mesh.scale.x = 1;
    } else if (e.king) {
      const labels = sprite.clip.labels,
        parts = sprite.king!;
      parts.turret.visible = false;
      if (parts.front) parts.front.visible = false;
      const clips = sprite.asset.data.clips;
      if (!e.active) {
        const sleepClip = clips[`${parts.team}-sleep`];
        const idx = sleepClip.frames[Math.floor(time * sprite.clip.fps) % sleepClip.frames.length];
        if (idx !== sprite.frame) {
          sprite.mesh.geometry = spriteGeometry(sprite.asset, idx);
          sprite.frame = idx;
        }
      } else if ((e.activation ?? 0) > 0) {
        const elapsed = KING_ACTIVATION_TIME - e.activation!;
        this.frame(
          sprite,
          Math.min(
            labels.stop,
            labels.start + Math.floor(elapsed * sprite.clip.fps),
          ),
        );
      } else {
        if (target) {
          const angle = Math.atan2(target.x - e.x, -(target.y - e.y));
          parts.aim = Math.min(
            35,
            Math.round((Math.abs(angle) / Math.PI) * 36),
          );
          parts.turret.scale.x = angle < 0 ? -1 : 1;
        }
        const animTick = Math.floor(time * sprite.clip.fps);
        const baseClip = clips[`${parts.team}-base`];
        const baseIdx = baseClip.frames[animTick % baseClip.frames.length];
        if (baseIdx !== sprite.frame) {
          sprite.mesh.geometry = spriteGeometry(sprite.asset, baseIdx);
          sprite.frame = baseIdx;
        }
        const turretClip = clips[`${parts.team}-turret`];
        const turretIdx = turretClip.frames[Math.floor(parts.aim) % turretClip.frames.length];
        if (turretIdx !== parts.turretFrame) {
          parts.turret.geometry = spriteGeometry(sprite.asset, turretIdx);
          parts.turretFrame = turretIdx;
        }
        parts.turret.visible = true;
        if (parts.front) {
          const frontClip = clips[`${parts.team}-front`];
          const frontIdx = frontClip.frames[animTick % frontClip.frames.length];
          if (frontIdx !== parts.frontFrame) {
            parts.front.geometry = spriteGeometry(sprite.asset, frontIdx);
            parts.frontFrame = frontIdx;
          }
          parts.front.visible = true;
        }
      }
    } else if (e.card === "mortar") {
      const angle = target
        ? Math.atan2(target.x - e.x, -(target.y - e.y))
        : e.team === "blue"
          ? 0
          : Math.PI;
      const direction = Math.min(
        5,
        1 + Math.round((Math.abs(angle) / Math.PI) * 4),
      );
      const state =
        e.pendingAttack && e.pendingAttack.remaining < 0.1 ? "attack" : "idle";
      const clip = sprite.asset.data.clips[`${e.team}-${state}-${direction}`];
      if (clip) {
        sprite.clip = clip as BuildingSprite["clip"];
        const progress =
          state === "attack"
            ? Math.floor((0.1 - e.pendingAttack!.remaining) * clip.fps)
            : Math.floor(time * clip.fps);
        this.frame(sprite, progress % clip.frames.length);
      }
      sprite.mesh.scale.x = angle < 0 ? -1 : 1;
    } else if (e.card === "furnace") {
      this.frame(sprite, Math.floor(e.age * sprite.clip.fps) % sprite.clip.frames.length);
    } else if (e.card === "tombstone") {
      const firstIdle = (sprite.clip.labels.deploy_end ?? 20) + 1;
      const frame = e.deploy > 0
        ? Math.floor((1 - e.deploy) * sprite.clip.fps)
        : firstIdle + Math.floor(Math.max(0, e.age - 1) * sprite.clip.fps) %
          (sprite.clip.frames.length - firstIdle);
      this.frame(sprite, frame);
    } else if (e.card === "goblin-hut") {
      this.frame(sprite, Math.min(sprite.clip.frames.length - 1,
        Math.floor(e.age * sprite.clip.fps)));
    } else if (e.card === "elixir-collector") {
      const recovery = (elixirCollector.frames - elixirCollector.actionFrame - 1) /
        elixirCollector.fps;
      const frame = e.deploy > 0 ? 0 : e.attack > 0
        ? elixirCollector.actionFrame + 1 +
          Math.floor((recovery - e.attack) * elixirCollector.fps + 1e-6)
        : e.spawnTimer <= elixirCollector.actionFrame / elixirCollector.fps
          ? elixirCollector.actionFrame -
            Math.floor(e.spawnTimer * elixirCollector.fps + 1e-6)
          : 0;
      this.frame(sprite, frame);
    } else if (e.card === "tesla") {
      const labels = sprite.clip.labels,
        state = e.burrow;
      if (e.deploy > 0 || !state) this.frame(sprite, labels.deploy);
      else if (state.phase === "hidden") this.frame(sprite, labels.idle);
      else if (state.phase === "sinking")
        this.frame(
          sprite,
          labels.hide_start +
            (1 - state.exposure) * (labels.hide_end - labels.hide_start),
        );
      else
        this.frame(
          sprite,
          labels.appear_start +
            state.exposure * (labels.appear_end - labels.appear_start),
        );
    }
    const q = sprite.mesh.quaternion;
    const cq = camera.quaternion;
    if (q.x !== cq.x || q.y !== cq.y || q.z !== cq.z || q.w !== cq.w)
      q.copy(cq);
    const scale =
      e.deploy > 0
        ? Math.max(0.05, 1 - e.deploy / (e.card === "tower" ? 1 : deploymentTime(e.card, version)))
        : 1;
    const sx = sprite.mesh.scale.x < 0 ? -scale : scale;
    if (
      sprite.mesh.scale.x !== sx ||
      sprite.mesh.scale.y !== scale ||
      sprite.mesh.scale.z !== scale
    )
      sprite.mesh.scale.set(sx, scale, scale);
  }
  destroy() {
    this.disposed = true;
    this.collectorPrincess?.geometry.forEach((g) => g.dispose());
    this.collector?.geometry.forEach((g) => g.dispose());
    this.collector?.materials.at(-1)?.dispose();
    this.collector?.textures.at(-1)?.dispose();
    this.princessAsset?.geometry.forEach((g) => g.dispose());
    this.princessAsset = undefined;
    for (const asset of this.assets.values()) {
      asset.textures.forEach((t) => t.dispose());
      asset.materials.forEach((m) => m.dispose());
      asset.geometry.forEach((g) => g.dispose());
    }
    this.assets.clear();
  }
}
