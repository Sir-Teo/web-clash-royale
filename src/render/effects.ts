import * as T from "three";
import { AtlasLoader, loadLimited } from "./texture";
import { effectMaterials, spriteGeometry } from "./sprites";
import type { SpriteData, SpriteAsset } from "./sprites";

export interface EffectSprite {
  mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial[]>;
  name: string;
  frame: number;
  source?: SpriteAsset;
}
export class EffectLibrary {
  asset: SpriteAsset | null = null;
  readonly atlases: AtlasLoader;
  private disposed = false;
  constructor(private readonly textureLimit = Infinity) {
    this.atlases = new AtlasLoader("effects", textureLimit);
  }
  async load() {
    try {
      const response = await fetch(
        `${import.meta.env.BASE_URL}assets/effects/effects.json`,
      );
      if (!response.ok) throw new Error("Missing native effects");
      const data: SpriteData = await response.json();
      if (this.disposed) return;
      const textures: T.Texture[] = [];
      await loadLimited(
        data.textures,
        Number.isFinite(this.textureLimit) ? 2 : Infinity,
        async (t, index) => {
          if (!this.disposed) textures[index] = await this.atlases.load(t.file);
        },
      );
      if (this.disposed) return;
      this.asset = {
        data,
        textures,
        materials: effectMaterials(textures),
        geometry: new Map(),
        scale: 1 / 30,
      };
    } catch (error) {
      if (!this.disposed) console.warn("Using fallback projectile artwork", error);
    }
  }
  make(name: string, source?: SpriteAsset): EffectSprite | null {
    const a = source ?? this.asset, clip = a?.data.clips[name];
    if (!a || !clip) return null;
    const frame = clip.frames[0];
    const mesh = new T.Mesh(spriteGeometry(a, frame), a.materials);
    mesh.renderOrder = 2;
    return { mesh, name, frame, source };
  }
  frame(sprite: EffectSprite, index: number) {
    const a = sprite.source ?? this.asset;
    if (!a) return;
    const frames = a.data.clips[sprite.name].frames;
    const frame =
      frames[Math.max(0, Math.min(frames.length - 1, Math.floor(index)))];
    if (frame !== sprite.frame) {
      sprite.mesh.geometry = spriteGeometry(a, frame);
      sprite.frame = frame;
    }
  }
  animate(sprite: EffectSprite, seconds: number, loop = false) {
    const clip = (sprite.source ?? this.asset)?.data.clips[sprite.name];
    if (!clip) return;
    const index = Math.floor(seconds * clip.fps);
    this.frame(sprite, loop ? index % clip.frames.length : index);
  }
  destroy() {
    this.disposed = true;
    this.atlases.destroy();
    this.release();
  }
  release() {
    this.atlases.clear();
    this.asset?.materials.forEach((m) => m.dispose());
    this.asset?.geometry.forEach((g) => g.dispose());
    this.asset = null;
  }
}
