import * as T from "three";
import { limitTexture, loadLimited, loadSheet } from "./texture";
import { effectMaterials, spriteGeometry } from "./sprites";
import type { SpriteData, SpriteAsset } from "./sprites";

export interface EffectSprite {
  mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial[]>;
  name: string;
  frame: number;
}
export class EffectLibrary {
  asset: SpriteAsset | null = null;
  constructor(private readonly textureLimit = Infinity) {}
  async load() {
    try {
      const response = await fetch(
        `${import.meta.env.BASE_URL}assets/effects/effects.json`,
      );
      if (!response.ok) throw new Error("Missing native effects");
      const data: SpriteData = await response.json();
      const loader = new T.TextureLoader();
      const textures: T.Texture[] = [];
      await loadLimited(
        data.textures,
        Number.isFinite(this.textureLimit) ? 2 : Infinity,
        async (t, index) => {
          textures[index] = limitTexture(
            await loadSheet(
              loader,
              "effects/" + t.file,
              this.textureLimit,
            ).catch(() => {
              // Preserve sheet indices and all unaffected native effects.
              const blank = new T.DataTexture(new Uint8Array(4), 1, 1);
              blank.needsUpdate = true;
              console.warn("Effect sheet unavailable", t.file);
              return blank;
            }),
            this.textureLimit,
          );
        },
      );
      for (const texture of textures) {
        texture.colorSpace = T.SRGBColorSpace;
        texture.minFilter = texture.magFilter = T.LinearFilter;
        texture.generateMipmaps = false;
      }
      this.asset = {
        data,
        textures,
        materials: effectMaterials(textures),
        geometry: new Map(),
        scale: 1 / 30,
      };
    } catch (error) {
      console.warn("Using fallback projectile artwork", error);
    }
  }
  make(name: string): EffectSprite | null {
    const a = this.asset,
      clip = a?.data.clips[name];
    if (!a || !clip) return null;
    const frame = clip.frames[0];
    const mesh = new T.Mesh(spriteGeometry(a, frame), a.materials);
    mesh.renderOrder = 2;
    return { mesh, name, frame };
  }
  frame(sprite: EffectSprite, index: number) {
    const a = this.asset;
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
    const clip = this.asset?.data.clips[sprite.name];
    if (!clip) return;
    const index = Math.floor(seconds * clip.fps);
    this.frame(sprite, loop ? index % clip.frames.length : index);
  }
  destroy() {
    this.asset?.textures.forEach((t) => t.dispose());
    this.asset?.materials.forEach((m) => m.dispose());
    this.asset?.geometry.forEach((g) => g.dispose());
    this.asset = null;
  }
}
