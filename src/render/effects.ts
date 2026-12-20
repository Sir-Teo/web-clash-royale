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
// The package exports are rasterized around their centers. Keep the
// original effect sheet indexes intact for the other projectile families.
export function addProjectileArt(data: SpriteData) {
  let shape = Math.max(...Object.keys(data.shapes).map(Number));
  for (const [source, radius] of Object.entries({
    magic_arrow_projectile_blue: 23, magic_arrow_projectile_red: 23,
    vmc_magicarcher_hero_projectile_arrow: 30, bola_projectile: 15,
    vmc_miniongiant_projectile: 12, projectile_goblin_rocket: 22,
    projectile_goblin_rocket_enemy: 22, evo_hunter_net_projectile: 20,
    firecracker_projectile: 14, evofirecracker_projectile: 15,
    firecracker_projectile2: 7, projectile_icespirit_evo: 18,
  })) {
    const sheet = data.textures.length;
    data.textures.push({file:source+".png",width:512,height:512});
    data.shapes[++shape] = [{
      sheet, xy:[[-radius,-radius],[radius,-radius],[radius,radius],[-radius,radius]],
      uv:[[0,0],[1,0],[1,1],[0,1]],
    }];
    const frame = data.frames.length;
    data.frames.push([{shape, matrix:[1,0,0,1,...data.anchor], color:[0,0,0,255,255,255,255]}]);
    data.clips[source] = {source, fps:1, frames:[frame]};
  }
}

export interface SpellClips {
  textures: SpriteData["textures"];
  shapes: SpriteData["shapes"][number];
  parts: [number,number[],number[]][];
  frames: number[][];
  clips: SpriteData["clips"];
}

// The package shares sublayers across many frames. Rebase each one once,
// leaving existing projectile and troop sheet indices unchanged.
export function addSpellClips(data: SpriteData, extra: SpellClips) {
  const sheet = data.textures.length;
  const first = Math.max(...Object.keys(data.shapes).map(Number))+1;
  const frame = data.frames.length;
  data.textures.push(...extra.textures);
  extra.shapes.forEach((polygon,i)=>{
    data.shapes[first+i] = [{...polygon,sheet:polygon.sheet+sheet}];
  });
  const parts = extra.parts.map(([id,matrix,color])=>({shape:id+first,matrix,color}));
  for (const ids of extra.frames) data.frames.push(ids.map(i=>parts[i]));
  for (const [name,clip] of Object.entries(extra.clips))
    data.clips[name] = {...clip,frames:clip.frames.map(i=>i+frame)};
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
      const read = async (name: string) => {
        const response = await fetch(`${import.meta.env.BASE_URL}assets/effects/${name}.json`);
        if (!response.ok) throw new Error("Missing native effects " + name);
        return response.json();
      };
      const [data, extra]: [SpriteData, SpellClips | null] = await Promise.all([
        read("effects"), read("apk-spells").catch(()=>null),
      ]);
      const projectileStart = data.textures.length;
      addProjectileArt(data);
      const projectileEnd = data.textures.length;
      if (extra) addSpellClips(data,extra);
      if (this.disposed) return;
      const textures: T.Texture[] = [];
      await loadLimited(
        data.textures,
        Number.isFinite(this.textureLimit) ? 2 : Infinity,
        async (t, index) => {
          if (this.disposed) return;
          try {
            textures[index] = await this.atlases.load(t.file).catch(() => this.atlases.load(t.file));
          } catch (error) {
            if (this.disposed) return;
            // Preserve sheet offsets. Missing standalone projectiles use fallback art.
            if (index >= projectileStart && index < projectileEnd)
              delete data.clips[t.file.replace(/\.png$/, "")];
            const empty = new T.DataTexture(new Uint8Array(4), 1, 1);
            empty.needsUpdate = true;
            this.atlases.textures.add(empty);
            textures[index] = empty;
            console.warn("Missing effect sheet", t.file, error);
          }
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
    // Keep the previous frame if a clock is invalid or a clip was dropped on reload.
    const frames = a?.data.clips[sprite.name]?.frames;
    if (!a || !frames?.length || !Number.isFinite(index)) return;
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
