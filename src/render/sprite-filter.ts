import * as T from "three";
import type { AnimatedSprite } from "./sprites";

export interface SpriteFilterColor {
  add: T.Vector3;
  multiply: T.Vector4;
}

/** Apply an actor-local SC color transform after the artwork's own transform. */
export function filteredSpriteMaterials(
  originals: readonly T.MeshBasicMaterial[],
  color: SpriteFilterColor,
) {
  return originals.map((original) => {
    const material = original.clone();
    material.onBeforeCompile = (shader, renderer) => {
      original.onBeforeCompile(shader, renderer);
      shader.uniforms.scFilterAdd = { value: color.add };
      shader.uniforms.scFilterMultiply = { value: color.multiply };
      const before = "sourceColor.a *= vScMultiply.a;";
      if (!shader.fragmentShader.includes(before))
        throw new Error("Missing SC color transform in sprite filter material");
      shader.fragmentShader =
        "uniform vec3 scFilterAdd; uniform vec4 scFilterMultiply;\n" +
        shader.fragmentShader.replace(
          before,
          `sourceColor.rgb = clamp(sourceColor.rgb * scFilterMultiply.rgb + scFilterAdd, 0.0, 1.0);\n      ${before}\n      sourceColor.a *= scFilterMultiply.a;`,
        );
    };
    material.customProgramCacheKey = () => "sc1-sprite-filter-v1";
    return material;
  });
}

export type SpriteFilterLayer =
  "deploy" | "wiggle" | "clone" | "charge" | "bandit" | "rage" | "poison" | "cold";
const layerOrder: SpriteFilterLayer[] = [
  "deploy",
  "wiggle",
  "clone",
  "charge",
  "bandit",
  "rage",
  "poison",
  "cold",
];

export function composeFilterColors(colors: readonly (readonly number[])[]) {
  let ar = 0,
    ag = 0,
    ab = 0;
  let mr = 1,
    mg = 1,
    mb = 1,
    ma = 1;
  for (const color of colors) {
    const [lr, lg, lb, la, lmr, lmg, lmb] = color;
    const r = lmr / 255,
      g = lmg / 255,
      b = lmb / 255;
    ar = ar * r + lr / 255;
    ag = ag * g + lg / 255;
    ab = ab * b + lb / 255;
    mr *= r;
    mg *= g;
    mb *= b;
    ma *= la / 255;
  }
  return {
    add: [ar, ag, ab] as [number, number, number],
    multiply: [mr, mg, mb, ma] as [number, number, number, number],
  };
}

interface PooledFilterMaterials {
  materials: T.MeshBasicMaterial[];
  add: T.Vector3;
  multiply: T.Vector4;
}

interface FilteredSprite {
  sprite: AnimatedSprite;
  originals: T.MeshBasicMaterial[];
  materials: T.MeshBasicMaterial[];
  add: T.Vector3;
  multiply: T.Vector4;
  layers: Map<SpriteFilterLayer, readonly number[]>;
}

const MAX_POOLED_PER_ASSET = 16;

/** Compose simultaneous native color transforms without replacing each other's materials. */
export class SpriteFilterStack {
  private sprites = new Map<number, FilteredSprite>();
  private pool = new Map<readonly T.MeshBasicMaterial[], PooledFilterMaterials[]>();

  get state() {
    return [...this.sprites.entries()].map(([id, sprite]) => ({
      id,
      layers: layerOrder.filter((layer) => sprite.layers.has(layer)),
      add: sprite.add.toArray(),
      multiply: sprite.multiply.toArray(),
    }));
  }

  has(id: number, layer: SpriteFilterLayer) {
    return this.sprites.get(id)?.layers.has(layer) ?? false;
  }

  syncMatrices(camRot: ArrayLike<number>) {
    if (this.sprites.size === 0) return;
    for (const filtered of this.sprites.values()) {
      const mesh = filtered.sprite.mesh;
      if (mesh.matrixWorldAutoUpdate) continue;
      const parent = mesh.parent;
      if (!parent) continue;
      const px = parent.position.x + mesh.position.x;
      const py = parent.position.y + mesh.position.y;
      const pz = parent.position.z + mesh.position.z;
      const sx = mesh.scale.x;
      const sy = mesh.scale.y;
      const sz = mesh.scale.z;
      const m = mesh.matrixWorld.elements;
      m[0] = camRot[0] * sx;
      m[1] = camRot[1] * sx;
      m[2] = camRot[2] * sx;
      m[3] = 0;
      m[4] = camRot[4] * sy;
      m[5] = camRot[5] * sy;
      m[6] = camRot[6] * sy;
      m[7] = 0;
      m[8] = camRot[8] * sz;
      m[9] = camRot[9] * sz;
      m[10] = camRot[10] * sz;
      m[11] = 0;
      m[12] = px;
      m[13] = py;
      m[14] = pz;
      m[15] = 1;
      // The base-pose cache must not retain an actor-local filter's transform.
      mesh.userData.worldVersion = 0;
    }
  }

  set(
    id: number,
    layer: SpriteFilterLayer,
    sprite: AnimatedSprite,
    color: readonly number[],
  ) {
    let filtered = this.sprites.get(id);
    if (filtered?.sprite !== sprite) {
      if (filtered) this.release(filtered, true);
      const originals = sprite.asset.materials;
      const bucket = this.pool.get(originals);
      const reused = bucket && bucket.length > 0 ? bucket.pop()! : null;
      if (reused) {
        filtered = {
          sprite,
          originals,
          materials: reused.materials,
          add: reused.add,
          multiply: reused.multiply,
          layers: new Map(),
        };
      } else {
        const add = new T.Vector3();
        const multiply = new T.Vector4(1, 1, 1, 1);
        const materials = filteredSpriteMaterials(originals, { add, multiply });
        filtered = {
          sprite,
          originals,
          materials,
          add,
          multiply,
          layers: new Map(),
        };
      }
      sprite.mesh.material = filtered.materials;
      this.sprites.set(id, filtered);
    }
    if (filtered.layers.get(layer) === color) return;
    filtered.layers.set(layer, color);
    this.compose(filtered);
  }

  remove(id: number, layer: SpriteFilterLayer) {
    const filtered = this.sprites.get(id);
    if (!filtered?.layers.delete(layer)) return;
    if (filtered.layers.size) this.compose(filtered);
    else {
      this.release(filtered, true);
      this.sprites.delete(id);
    }
  }

  clear() {
    for (const filtered of this.sprites.values()) this.release(filtered, false);
    this.sprites.clear();
    for (const bucket of this.pool.values()) {
      for (let i = 0; i < bucket.length; i++)
        bucket[i].materials.forEach((material) => material.dispose());
    }
    this.pool.clear();
  }

  private compose(filtered: FilteredSprite) {
    let ar = 0,
      ag = 0,
      ab = 0;
    let mr = 1,
      mg = 1,
      mb = 1,
      ma = 1;
    const layers = filtered.layers;
    for (let i = 0; i < layerOrder.length; i++) {
      const color = layers.get(layerOrder[i]);
      if (!color) continue;
      const r = color[4] / 255,
        g = color[5] / 255,
        b = color[6] / 255;
      ar = ar * r + color[0] / 255;
      ag = ag * g + color[1] / 255;
      ab = ab * b + color[2] / 255;
      mr *= r;
      mg *= g;
      mb *= b;
      ma *= color[3] / 255;
    }
    filtered.add.set(ar, ag, ab);
    filtered.multiply.set(mr, mg, mb, ma);
  }

  private release(filtered: FilteredSprite, allowPool: boolean) {
    if (filtered.sprite.mesh.material === filtered.materials)
      filtered.sprite.mesh.material = filtered.originals;
    if (allowPool) {
      let bucket = this.pool.get(filtered.originals);
      if (!bucket) {
        bucket = [];
        this.pool.set(filtered.originals, bucket);
      }
      if (bucket.length < MAX_POOLED_PER_ASSET) {
        filtered.add.set(0, 0, 0);
        filtered.multiply.set(1, 1, 1, 1);
        bucket.push({
          materials: filtered.materials,
          add: filtered.add,
          multiply: filtered.multiply,
        });
        return;
      }
    }
    filtered.materials.forEach((material) => material.dispose());
  }
}
