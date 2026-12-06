import { isCharging } from "../game/charge";
import * as T from "three";
import { limitTexture, loadLimited } from "./texture";
import type { CardId } from "../game/cards";
import type { Entity } from "../game/engine";
import executioner from "../game/executioner-data.json" with { type: "json" };
import textureAliases from "./texture-aliases.json" with { type: "json" };
import { selectClip } from "./animation";
import { hasNativeDeployFilter } from "./deploy-filter";
import type { AnimationClip } from "./animation";
interface Polygon {
  sheet: number;
  xy: [number, number][];
  uv: [number, number][];
}
interface FramePart {
  shape: number;
  matrix: number[];
  color: number[];
  blend?: number;
}
// SC1 DisplayObjectInstance values: normal, multiply, screen, additive.
export const SPRITE_BLENDS = [0, 3, 4, 8] as const;
export type SpriteId = CardId | "tower-princess" | "dark-prince-shield" | "guards-shield";
export interface SpriteData {
  version: 2;
  textures: { file: string; width: number; height: number }[];
  bounds: [number, number, number, number];
  anchor: [number, number];
  attachedCharacterHeight?: number;
  shapes: Record<number, Polygon[]>;
  clips: Record<string, AnimationClip>;
  frames: FramePart[][];
}
export interface SpriteAsset {
  data: SpriteData;
  textures: T.Texture[];
  materials: T.MeshBasicMaterial[];
  geometry: Map<number, T.BufferGeometry>;
  scale: number;
}
export const SPRITE_GEOMETRY_BUDGET = 8 * 1024 * 1024;
let geometryUse = 0;
const BYTE_NORM = new Float32Array(256);
for (let i = 0; i < 256; i++) BYTE_NORM[i] = i / 255;

interface CompiledSpriteShapes {
  idToIdx: Int32Array;
  maxDirectId: number;
  extraIds: Map<number, number> | null;
  shapeVertCount: Int32Array;
  shapeIndexCount: Int32Array;
  shapePolyStart: Int32Array;
  shapePolyCount: Int32Array;
  shapeRawPolyCount: Int32Array;
  polySheet: Int32Array;
  polyVertStart: Int32Array;
  polyVertCount: Int32Array;
  xy: Float64Array;
  uv: Float32Array;
}

const compiledShapesCache = new WeakMap<SpriteData, CompiledSpriteShapes>();
let lastCompiledData: SpriteData | null = null;
let lastCompiledShapes: CompiledSpriteShapes | null = null;

const SLAB_BYTES = 65536;

interface AssetBytesMeta {
  bytes: number;
  size: number;
  slab: ArrayBuffer | null;
  slabOffset: number;
}
const assetBytesCache = new WeakMap<SpriteAsset, AssetBytesMeta>();
let lastBytesAsset: SpriteAsset | null = null;
let lastBytesMeta: AssetBytesMeta | null = null;

function getOrCreateAssetMeta(asset: SpriteAsset): AssetBytesMeta {
  if (asset === lastBytesAsset && lastBytesMeta !== null) return lastBytesMeta;
  let meta = assetBytesCache.get(asset);
  if (!meta) {
    meta = { bytes: 0, size: asset.geometry.size === 0 ? 0 : -1, slab: null, slabOffset: 0 };
    assetBytesCache.set(asset, meta);
  }
  lastBytesAsset = asset;
  lastBytesMeta = meta;
  return meta;
}

function getAssetBytesMeta(asset: SpriteAsset): AssetBytesMeta | undefined {
  if (asset === lastBytesAsset) return lastBytesMeta ?? undefined;
  const meta = assetBytesCache.get(asset);
  lastBytesAsset = asset;
  lastBytesMeta = meta ?? null;
  return meta;
}

function getCompiledShapes(data: SpriteData): CompiledSpriteShapes {
  if (data === lastCompiledData) return lastCompiledShapes!;
  let compiled = compiledShapesCache.get(data);
  if (compiled) {
    lastCompiledData = data;
    lastCompiledShapes = compiled;
    return compiled;
  }
  const shapes = data.shapes;
  const keys = Object.keys(shapes);
  const shapeCount = keys.length;
  let maxDirectId = -1;
  let hasExtra = false;
  let totalValidPolys = 0;
  let totalVerts = 0;
  const shapeIds = new Int32Array(shapeCount);
  for (let s = 0; s < shapeCount; s++) {
    const id = Number(keys[s]);
    shapeIds[s] = id;
    if (Number.isInteger(id) && id >= 0 && id <= 8192) {
      if (id > maxDirectId) maxDirectId = id;
    } else {
      hasExtra = true;
    }
    const polys = shapes[id];
    for (let p = 0, pl = polys.length; p < pl; p++) {
      const len = polys[p].xy.length;
      if (len < 3) continue;
      totalValidPolys++;
      totalVerts += len;
    }
  }
  const idToIdx = new Int32Array(maxDirectId + 1);
  idToIdx.fill(-1);
  const extraIds = hasExtra ? new Map<number, number>() : null;
  const shapeVertCount = new Int32Array(shapeCount);
  const shapeIndexCount = new Int32Array(shapeCount);
  const shapePolyStart = new Int32Array(shapeCount);
  const shapePolyCount = new Int32Array(shapeCount);
  const shapeRawPolyCount = new Int32Array(shapeCount);
  const polySheet = new Int32Array(totalValidPolys);
  const polyVertStart = new Int32Array(totalValidPolys);
  const polyVertCount = new Int32Array(totalValidPolys);
  const xy = new Float64Array(totalVerts * 2);
  const uv = new Float32Array(totalVerts * 2);
  let polyCursor = 0;
  let vertCursor = 0;
  for (let s = 0; s < shapeCount; s++) {
    const id = shapeIds[s];
    if (id >= 0 && id <= maxDirectId) idToIdx[id] = s;
    else extraIds!.set(id, s);
    const polys = shapes[id];
    const rawCount = polys.length;
    shapeRawPolyCount[s] = rawCount;
    shapePolyStart[s] = polyCursor;
    let vc = 0;
    let ic = 0;
    let validPolys = 0;
    for (let p = 0; p < rawCount; p++) {
      const poly = polys[p];
      const pxy = poly.xy;
      const len = pxy.length;
      if (len < 3) continue;
      const puv = poly.uv;
      polySheet[polyCursor] = poly.sheet;
      polyVertStart[polyCursor] = vertCursor;
      polyVertCount[polyCursor] = len;
      let o = vertCursor * 2;
      for (let j = 0; j < len; j++, o += 2) {
        const pt = pxy[j];
        const tex = puv[j];
        xy[o] = pt[0];
        xy[o + 1] = pt[1];
        uv[o] = tex[0];
        uv[o + 1] = 1 - tex[1];
      }
      polyCursor++;
      vertCursor += len;
      validPolys++;
      vc += len;
      ic += (len - 2) * 3;
    }
    shapePolyCount[s] = validPolys;
    shapeVertCount[s] = vc;
    shapeIndexCount[s] = ic;
  }
  compiled = {
    idToIdx,
    maxDirectId,
    extraIds,
    shapeVertCount,
    shapeIndexCount,
    shapePolyStart,
    shapePolyCount,
    shapeRawPolyCount,
    polySheet,
    polyVertStart,
    polyVertCount,
    xy,
    uv,
  };
  compiledShapesCache.set(data, compiled);
  lastCompiledData = data;
  lastCompiledShapes = compiled;
  return compiled;
}

function syncAssetBytes(asset: SpriteAsset): number {
  const size = asset.geometry.size;
  const meta = getAssetBytesMeta(asset);
  if (size === 0) {
    if (meta) {
      meta.bytes = 0;
      meta.size = 0;
      meta.slab = null;
      meta.slabOffset = 0;
    }
    return 0;
  }
  if (meta && meta.size === size) return meta.bytes;
  let bytes = 0;
  for (const geometry of asset.geometry.values()) {
    const fb = geometry.userData.spriteFrameBytes;
    if (fb) bytes += +fb;
  }
  if (meta) {
    meta.bytes = bytes;
    meta.size = size;
  } else {
    const created: AssetBytesMeta = { bytes, size, slab: null, slabOffset: 0 };
    assetBytesCache.set(asset, created);
    lastBytesAsset = asset;
    lastBytesMeta = created;
  }
  return bytes;
}
export interface AnimatedSprite {
  mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial[]>;
  asset: SpriteAsset;
  lastFrame: number;
  facingX: number;
  facingY: number;
  cachedFacingX?: number;
  cachedFacingY?: number;
  cachedDirection?: number;
  cachedFlip?: boolean;
  cachedClipKey?: number;
  cachedClip?: AnimationClip;
}
export type SpriteState = Pick<
  Entity,
  "id" | "card" | "team" | "x" | "y" | "attack" | "interval" | "move" | "chargeDistance" | "deploy" | "dash" | "dashCharge"
> & { animationTime?: number };
const heights: Partial<Record<SpriteId, number>> = {
  knight: 1.65,
  barbarians: 1.75,
  "elite-barbarians": 1.75,
  wizard: 1.8,
  "ice-wizard": 1.8,
  "ice-spirit": 1.05,
  "fire-spirits": 1.25,
  "ice-golem": 1.75,
  princess: 1.7,
  archers: 1.55,
  giant: 2.7,
  "giant-skeleton": 2.8,
  golem: 3.3,
  golemite: 1.55,
  "lava-hound": 3.0,
  "lava-pup": 1.3,
  "royal-giant": 2.8,
  musketeer: 1.9,
  "mini-pekka": 1.75,
  goblins: 1.3,
  "dart-goblin": 1.5,
  "spear-goblins": 1.35,
  skeletons: 1.15,
  guards: 1.45,
  "guards-shield": 1.45,
  bomber: 1.5,
  valkyrie: 1.9,
  "hog-rider": 2.1,
  "baby-dragon": 2.3,
  minions: 1.5,
  "mega-minion": 2,
  "inferno-dragon": 2.05,
  "electro-wizard": 1.8,
  miner: 1.65,
  bowler: 2.4,
  "dark-prince": 2.1,
  "dark-prince-shield": 2.1,
  "battle-ram": 2.5,
  executioner: 2.2,
  sparky: 2.3,
  lumberjack: 2.1,
  bats: 1.15,
  "night-witch": 1.95,
  bandit: 1.75,
  witch: 2.1,
  prince: 2.25,
  pekka: 2.7,
  balloon: 4,
  "tower-princess": 1.35,
};
export function makeMaterial(texture: T.Texture) {
  const material = new T.MeshBasicMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.04,
    depthWrite: false,
    toneMapped: false,
    side: T.DoubleSide,
    // These are flat SC polygons, so a second transparent back-face pass only
    // repeats draws and shader selection without adding a visible surface.
    forceSinglePass: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      `attribute vec4 scMultiply; attribute vec3 scAdd;
      varying vec4 vScMultiply; varying vec3 vScAdd;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvScMultiply = scMultiply; vScAdd = scAdd;",
    );
    shader.fragmentShader =
      "varying vec4 vScMultiply; varying vec3 vScAdd;\n" +
      shader.fragmentShader;
    // SC colors operate on source sRGB values. Three samples sRGB textures in linear space.
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `#include <map_fragment>
      vec4 sourceColor = sRGBTransferOETF(diffuseColor);
      sourceColor.rgb = clamp(sourceColor.rgb * vScMultiply.rgb + vScAdd, 0.0, 1.0);
      sourceColor.a *= vScMultiply.a;
      diffuseColor = sRGBTransferEOTF(sourceColor);`,
    );
  };
  material.customProgramCacheKey = () => "sc1-color-transform-v1";
  return material;
}
export function effectMaterials(
  textures: T.Texture[],
  create: (texture: T.Texture) => T.MeshBasicMaterial = makeMaterial,
) {
  return SPRITE_BLENDS.flatMap((blend) =>
    textures.map((texture) => {
      const material = create(texture);
      if (blend === 8) material.blending = T.AdditiveBlending;
      if (blend === 3 || blend === 4) {
        // Premultiplied source alpha keeps soft edges neutral for multiply/screen.
        material.premultipliedAlpha = true;
        material.blending = T.CustomBlending;
        material.blendSrc = blend === 3 ? T.DstColorFactor : T.OneFactor;
        material.blendDst =
          blend === 3 ? T.OneMinusSrcAlphaFactor : T.OneMinusSrcColorFactor;
        material.blendSrcAlpha = T.OneFactor;
        material.blendDstAlpha = T.OneMinusSrcAlphaFactor;
      }
      return material;
    }),
  );
}
let scratchPartShapeIdx = new Int32Array(256);

export function spriteGeometry(asset: SpriteAsset, index: number) {
  const cached = asset.geometry.get(index);
  if (cached) {
    cached.userData.spriteLastUse = ++geometryUse;
    return cached;
  }
  // Store each polygon corner once, then reuse it through the original fan.
  const data = asset.data;
  const parts = data.frames[index];
  const partCount = parts.length;
  const compiled = getCompiledShapes(data);
  const idToIdx = compiled.idToIdx;
  const maxDirectId = compiled.maxDirectId;
  const extraIds = compiled.extraIds;
  const shapeVertCount = compiled.shapeVertCount;
  const shapeIndexCount = compiled.shapeIndexCount;
  if (partCount > scratchPartShapeIdx.length) {
    scratchPartShapeIdx = new Int32Array(partCount * 2);
  }
  let vertexCount = 0,
    indexCount = 0;
  for (let i = 0; i < partCount; i++) {
    const sid = parts[i].shape;
    const sIdx =
      sid >= 0 && sid <= maxDirectId
        ? idToIdx[sid]
        : extraIds !== null
          ? (extraIds.get(sid) ?? -1)
          : -1;
    scratchPartShapeIdx[i] = sIdx;
    if (sIdx >= 0) {
      vertexCount += shapeVertCount[sIdx];
      indexCount += shapeIndexCount[sIdx];
    } else {
      const polys = data.shapes[sid];
      for (let p = 0, pl = polys.length; p < pl; p++) {
        const len = polys[p].xy.length;
        if (len < 3) continue;
        vertexCount += len;
        indexCount += (len - 2) * 3;
      }
    }
  }
  const meta = getOrCreateAssetMeta(asset);
  const vLen = vertexCount * 12;
  const vBytes = vLen * 4;
  // WebGL reserves the largest index for primitive restart.
  const is32 = vertexCount > 65535;
  const iBytes = is32 ? indexCount * 4 : indexCount * 2;
  const needBytes = (vBytes + iBytes + 3) & ~3;
  let vertices: Float32Array;
  let indices: Uint16Array | Uint32Array;
  if (needBytes <= SLAB_BYTES) {
    let slab = meta.slab;
    let slabOffset = meta.slabOffset;
    if (slab === null || slabOffset + needBytes > SLAB_BYTES) {
      slab = new ArrayBuffer(SLAB_BYTES);
      meta.slab = slab;
      slabOffset = 0;
    }
    vertices = new Float32Array(slab, slabOffset, vLen);
    indices = is32
      ? new Uint32Array(slab, slabOffset + vBytes, indexCount)
      : new Uint16Array(slab, slabOffset + vBytes, indexCount);
    meta.slabOffset = slabOffset + needBytes;
  } else {
    vertices = new Float32Array(vLen);
    indices = is32 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);
  }
  const geometry = new T.BufferGeometry();
  const anchorX = data.anchor[0];
  const anchorY = data.anchor[1];
  const scale = asset.scale;
  const texCount = asset.textures.length;
  const shapePolyStart = compiled.shapePolyStart;
  const shapePolyCount = compiled.shapePolyCount;
  const shapeRawPolyCount = compiled.shapeRawPolyCount;
  const polySheet = compiled.polySheet;
  const polyVertStart = compiled.polyVertStart;
  const polyVertCount = compiled.polyVertCount;
  const flatXy = compiled.xy;
  const flatUv = compiled.uv;
  let sheet = -1,
    start = 0,
    vertex = 0,
    cursor = 0;
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  let offset = 0;
  for (let layer = 0; layer < partCount; layer++) {
    const sIdx = scratchPartShapeIdx[layer];
    if (sIdx >= 0 && shapeRawPolyCount[sIdx] === 0) continue;
    const part = parts[layer];
    const bVal = part.blend ?? 0;
    const blend =
      bVal === 0 ? 0 : bVal === 3 ? 1 : bVal === 4 ? 2 : bVal === 8 ? 3 : -1;
    if (blend < 0) throw new Error(`Unsupported sprite blend ${part.blend}`);
    const m = part.matrix;
    const m0 = m[0],
      m1 = m[1],
      m2 = m[2],
      m3 = m[3],
      m4 = m[4] - anchorX,
      m5 = m[5] - anchorY;
    const c = part.color;
    const mulR = BYTE_NORM[c[4]] ?? c[4] / 255,
      mulG = BYTE_NORM[c[5]] ?? c[5] / 255,
      mulB = BYTE_NORM[c[6]] ?? c[6] / 255,
      mulA = BYTE_NORM[c[3]] ?? c[3] / 255,
      addR = BYTE_NORM[c[0]] ?? c[0] / 255,
      addG = BYTE_NORM[c[1]] ?? c[1] / 255,
      addB = BYTE_NORM[c[2]] ?? c[2] / 255;
    const z = layer * 0.0005;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
    const blendOffset = blend * texCount;
    if (sIdx >= 0) {
      const pStart = shapePolyStart[sIdx];
      const pEnd = pStart + shapePolyCount[sIdx];
      for (let p = pStart; p < pEnd; p++) {
        const count = polyVertCount[p];
        const material = polySheet[p] + blendOffset;
        if (material !== sheet) {
          if (sheet >= 0) geometry.addGroup(start, cursor - start, sheet);
          sheet = material;
          start = cursor;
        }
        const base = vertex;
        let vo = polyVertStart[p] * 2;
        const voEnd = vo + count * 2;
        for (; vo < voEnd; vo += 2, offset += 12) {
          const x = flatXy[vo];
          const y = flatXy[vo + 1];
          const vx = (m0 * x + m2 * y + m4) * scale;
          const vy = -(m1 * x + m3 * y + m5) * scale;
          if (vx < minX) minX = vx;
          if (vx > maxX) maxX = vx;
          if (vy < minY) minY = vy;
          if (vy > maxY) maxY = vy;
          vertices[offset] = vx;
          vertices[offset + 1] = vy;
          vertices[offset + 2] = z;
          vertices[offset + 3] = flatUv[vo];
          vertices[offset + 4] = flatUv[vo + 1];
          vertices[offset + 5] = mulR;
          vertices[offset + 6] = mulG;
          vertices[offset + 7] = mulB;
          vertices[offset + 8] = mulA;
          vertices[offset + 9] = addR;
          vertices[offset + 10] = addG;
          vertices[offset + 11] = addB;
        }
        vertex += count;
        if (count === 4) {
          indices[cursor] = base;
          indices[cursor + 1] = base + 1;
          indices[cursor + 2] = base + 2;
          indices[cursor + 3] = base;
          indices[cursor + 4] = base + 2;
          indices[cursor + 5] = base + 3;
          cursor += 6;
        } else if (count === 3) {
          indices[cursor] = base;
          indices[cursor + 1] = base + 1;
          indices[cursor + 2] = base + 2;
          cursor += 3;
        } else {
          for (let j = 1; j < count - 1; j++) {
            indices[cursor++] = base;
            indices[cursor++] = base + j;
            indices[cursor++] = base + j + 1;
          }
        }
      }
    } else {
      const polys = data.shapes[part.shape];
      const polyCount = polys.length;
      if (polyCount === 0) continue;
      for (let p = 0; p < polyCount; p++) {
        const poly = polys[p];
        const xy = poly.xy;
        const count = xy.length;
        if (count < 3) continue;
        const uv = poly.uv;
        const material = poly.sheet + blendOffset;
        if (material !== sheet) {
          if (sheet >= 0) geometry.addGroup(start, cursor - start, sheet);
          sheet = material;
          start = cursor;
        }
        const base = vertex;
        for (let j = 0; j < count; j++, offset += 12) {
          const pt = xy[j];
          const tex = uv[j];
          const x = pt[0];
          const y = pt[1];
          const vx = (m0 * x + m2 * y + m4) * scale;
          const vy = -(m1 * x + m3 * y + m5) * scale;
          if (vx < minX) minX = vx;
          if (vx > maxX) maxX = vx;
          if (vy < minY) minY = vy;
          if (vy > maxY) maxY = vy;
          vertices[offset] = vx;
          vertices[offset + 1] = vy;
          vertices[offset + 2] = z;
          vertices[offset + 3] = tex[0];
          vertices[offset + 4] = 1 - tex[1];
          vertices[offset + 5] = mulR;
          vertices[offset + 6] = mulG;
          vertices[offset + 7] = mulB;
          vertices[offset + 8] = mulA;
          vertices[offset + 9] = addR;
          vertices[offset + 10] = addG;
          vertices[offset + 11] = addB;
        }
        vertex += count;
        for (let j = 1; j < count - 1; j++) {
          indices[cursor++] = base;
          indices[cursor++] = base + j;
          indices[cursor++] = base + j + 1;
        }
      }
    }
  }
  if (sheet >= 0) geometry.addGroup(start, cursor - start, sheet);
  const buffer = new T.InterleavedBuffer(vertices, 12);
  geometry.setAttribute(
    "position",
    new T.InterleavedBufferAttribute(buffer, 3, 0),
  );
  geometry.setAttribute("uv", new T.InterleavedBufferAttribute(buffer, 2, 3));
  geometry.setAttribute(
    "scMultiply",
    new T.InterleavedBufferAttribute(buffer, 4, 5),
  );
  geometry.setAttribute(
    "scAdd",
    new T.InterleavedBufferAttribute(buffer, 3, 9),
  );
  geometry.setIndex(new T.BufferAttribute(indices, 1));
  if (vertexCount === 0) {
    geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0), 0);
  } else {
    // Match Float32Array rounding for min/max bounds.
    minX = Math.fround(minX);
    maxX = Math.fround(maxX);
    minY = Math.fround(minY);
    maxY = Math.fround(maxY);
    minZ = Math.fround(minZ);
    maxZ = Math.fround(maxZ);
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const total = vertexCount * 12;
    let maxRadiusSq = 0;
    for (let o = 0; o < total; o += 12) {
      const dx = vertices[o] - cx;
      const dy = vertices[o + 1] - cy;
      const dz = vertices[o + 2] - cz;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq > maxRadiusSq) maxRadiusSq = dSq;
    }
    geometry.boundingSphere = new T.Sphere(
      new T.Vector3(cx, cy, cz),
      Math.sqrt(maxRadiusSq),
    );
  }
  const frameBytes = vBytes + iBytes;
  geometry.userData.shared = true;
  geometry.userData.spriteFrameBytes = frameBytes;
  geometry.userData.spriteLastUse = ++geometryUse;
  const prevSize = asset.geometry.size;
  asset.geometry.set(index, geometry);
  if (meta.size === prevSize) {
    meta.bytes += frameBytes;
    meta.size = asset.geometry.size;
  } else {
    meta.size = -1;
  }
  return geometry;
}
export class SpriteLibrary {
  assets = new Map<SpriteId, SpriteAsset>();
  private loader = new T.TextureLoader();
  constructor(private readonly textureLimit = Infinity) {}
  async load() {
    const textureLoads = new Map<string, Promise<T.Texture>>();
    const loadTexture = (file: string) => {
      const canonical =
        (textureAliases as Record<string, string>)[file] ?? file;
      let pending = textureLoads.get(canonical);
      if (!pending) {
        pending = this.loader
          .loadAsync(
            `${import.meta.env.BASE_URL}assets/animations/${canonical}`,
          )
          .then((texture) => {
            limitTexture(texture, this.textureLimit);
            texture.colorSpace = T.SRGBColorSpace;
            texture.minFilter = T.LinearFilter;
            texture.magFilter = T.LinearFilter;
            texture.generateMipmaps = false;
            return texture;
          });
        textureLoads.set(canonical, pending);
      }
      return pending;
    };
    await loadLimited(
      Object.keys(heights) as SpriteId[],
      Number.isFinite(this.textureLimit) ? 4 : Infinity,
      async (id) => {
        try {
          // Overlap the primary sheet fetch with the JSON metadata fetch;
          // 47/49 families use `${id}-0.webp` and the remaining two share sheets.
          const guessedFile =
            id === "elite-barbarians"
              ? "barbarians-0.webp"
              : id === "guards-shield"
                ? "guards-0.webp"
                : `${id}-0.webp`;
          const prefetchedTexture = loadTexture(guessedFile);
          prefetchedTexture.catch(() => {});
          const response = await fetch(
            `${import.meta.env.BASE_URL}assets/animations/${id}.json`,
          );
          if (!response.ok) throw new Error(`Missing animation ${id}`);
          const data: SpriteData = await response.json();
          const textures = await Promise.all(
            data.textures.map((t) => loadTexture(t.file)),
          );
          this.assets.set(id, {
            data,
            textures,
            materials: textures.map(makeMaterial),
            geometry: new Map(),
            scale: heights[id]! / (data.bounds[3] - data.bounds[1]),
          });
        } catch (error) {
          console.warn(`Using fallback model for ${id}`, error);
        }
      },
    );
  }
  make(id: SpriteId): AnimatedSprite | null {
    const asset = this.assets.get(
      id === "skeleton-army" ? "skeletons" :
      id === "minion-horde" ? "minions" :
      id === "three-musketeers" ? "musketeer" : id,
    );
    if (!asset) return null;
    const frame = Object.values(asset.data.clips)[0].frames[0];
    const mesh = new T.Mesh(spriteGeometry(asset, frame), asset.materials);
    mesh.renderOrder = 1;
    return { mesh, asset, lastFrame: frame, facingX: 0, facingY: 0 };
  }
  update(
    sprite: AnimatedSprite,
    e: SpriteState,
    target: { x: number; y: number } | undefined,
    moving: boolean,
    time: number,
    camera: T.Camera,
    motion?: { x: number; y: number },
  ) {
    if (e.card === "bandit" && e.dash?.goal) {
      sprite.facingX = e.dash.goal.x - e.x;
      sprite.facingY = e.dash.goal.y - e.y;
    } else if (e.card === "bandit" && e.dashCharge && target) {
      sprite.facingX = target.x - e.x;
      sprite.facingY = target.y - e.y;
    } else if (e.attack > 0 && !moving && target) {
      sprite.facingX = target.x - e.x;
      sprite.facingY = target.y - e.y;
    } else if (
      moving &&
      motion &&
      motion.x * motion.x + motion.y * motion.y > 1e-8
    ) {
      sprite.facingX = motion.x;
      sprite.facingY = motion.y;
    } else if (!sprite.facingX && !sprite.facingY) {
      sprite.facingY = e.team === "blue" ? -1 : 1;
    }
    let direction: number;
    let flip: boolean;
    if (
      sprite.cachedFacingX === sprite.facingX &&
      sprite.cachedFacingY === sprite.facingY &&
      sprite.cachedDirection !== undefined
    ) {
      direction = sprite.cachedDirection;
      flip = sprite.cachedFlip!;
    } else {
      const angle = Math.atan2(sprite.facingX, -sprite.facingY);
      direction = 1 + Math.round((Math.abs(angle) / Math.PI) * 8);
      flip = sprite.facingX < 0;
      sprite.cachedFacingX = sprite.facingX;
      sprite.cachedFacingY = sprite.facingY;
      sprite.cachedDirection = direction;
      sprite.cachedFlip = flip;
    }
    const attackAge = e.interval - e.attack;
    let kind: string;
    let kindIdx: number;
    if (e.card === "bandit" && e.dash) {
      kind = "dash";
      kindIdx = 6;
    } else if (e.card === "lumberjack" && e.deploy > 0) {
      kind = "deploy";
      kindIdx = 5;
    } else if (e.attack > 0 && !moving) {
      if (e.card === "executioner" && attackAge >= 1) {
        kind = "attacking";
        kindIdx = 3;
      } else {
        kind = "attack";
        kindIdx = 2;
      }
    } else if (moving) {
      if (e.chargeDistance !== undefined && isCharging(e)) {
        kind = "charge";
        kindIdx = 4;
      } else {
        kind = "run";
        kindIdx = 1;
      }
    } else {
      kind = "idle";
      kindIdx = 0;
    }
    const clipKey = ((e.team === "blue" ? 0 : 1) * 7 + kindIdx) * 9 + (direction - 1);
    let clip = sprite.cachedClip;
    if (clip === undefined || sprite.cachedClipKey !== clipKey) {
      clip = selectClip(sprite.asset.data.clips, e.team, kind, direction);
      sprite.cachedClip = clip;
      sprite.cachedClipKey = clipKey;
    }
    const elapsed =
      kindIdx === 6
        ? e.dash!.elapsed
        : kindIdx === 5
          ? 1 - e.deploy
          : kindIdx === 2
            ? attackAge
            : kindIdx === 3
              ? attackAge - 1
              : (e.animationTime ?? time) + e.id * 0.13;
    const isOneShot = kindIdx === 2 || kindIdx === 3 || kindIdx === 5 || kindIdx === 6;
    const clipFrames = clip.frames;
    const clipLen = clipFrames.length;
    let fps = clip.fps;
    if (isOneShot) {
      const interval =
        kindIdx === 6
          ? 0.7
          : kindIdx === 5
            ? 1
            : kindIdx === 3
              ? executioner.projectile.visualTime
              : e.interval;
      const needed = clipLen / interval;
      if (needed > fps) fps = needed;
    }
    const rawFrame = Math.floor((elapsed > 0 ? elapsed : 0) * fps + 1e-6);
    const frame = clipFrames[
      isOneShot
        ? rawFrame < clipLen
          ? rawFrame
          : clipLen - 1
        : rawFrame % clipLen
    ];
    if (frame !== sprite.lastFrame) {
      sprite.mesh.geometry = spriteGeometry(sprite.asset, frame);
      sprite.lastFrame = frame;
    }
    const q = sprite.mesh.quaternion;
    const cq = camera.quaternion;
    if (q.x !== cq.x || q.y !== cq.y || q.z !== cq.z || q.w !== cq.w)
      q.copy(cq);
    const scale =
      e.deploy > 0 && !hasNativeDeployFilter(e.card) && e.card !== "lumberjack"
        ? Math.max(0.05, 1 - e.deploy)
        : 1;
    const sx = flip ? -scale : scale;
    const ms = sprite.mesh.scale;
    if (ms.x !== sx || ms.y !== scale || ms.z !== scale)
      ms.set(sx, scale, scale);
  }
  get geometryCacheState() {
    let frames = 0,
      bytes = 0;
    const seen = new Set<SpriteAsset>();
    for (const asset of this.assets.values()) {
      if (seen.has(asset)) continue;
      seen.add(asset);
      frames += asset.geometry.size;
      bytes += syncAssetBytes(asset);
    }
    return { frames, bytes };
  }

  /** Call only after scene consumers and sprite instance batches are released. */
  trimGeometryCache(budgetBytes = SPRITE_GEOMETRY_BUDGET) {
    if (!Number.isFinite(budgetBytes) || budgetBytes < 0)
      throw new RangeError("Invalid sprite geometry budget");
    const uniqueAssets: SpriteAsset[] = [];
    let seen: Set<SpriteAsset> | null = null;
    let totalFrames = 0;
    let bytes = 0;
    for (const asset of this.assets.values()) {
      if (uniqueAssets.length > 0) {
        if (seen !== null) {
          if (seen.has(asset)) continue;
          seen.add(asset);
        } else if (uniqueAssets.length <= 8) {
          let dup = false;
          for (let j = 0; j < uniqueAssets.length; j++) {
            if (uniqueAssets[j] === asset) {
              dup = true;
              break;
            }
          }
          if (dup) continue;
        } else {
          seen = new Set(uniqueAssets);
          if (seen.has(asset)) continue;
          seen.add(asset);
        }
      }
      uniqueAssets.push(asset);
      totalFrames += asset.geometry.size;
      bytes += syncAssetBytes(asset);
    }
    let releasedFrames = 0,
      releasedBytes = 0;
    if (bytes <= budgetBytes || totalFrames === 0)
      return { releasedFrames, releasedBytes };
    const assetCount = uniqueAssets.length;
    const assetMetas = new Array<AssetBytesMeta | undefined>(assetCount);
    for (let a = 0; a < assetCount; a++) {
      assetMetas[a] = getAssetBytesMeta(uniqueAssets[a]);
    }
    const entryAssetIdx = new Uint16Array(totalFrames);
    const entryGeoms = new Array<T.BufferGeometry>(totalFrames);
    const entryFrames = new Int32Array(totalFrames);
    const entryBytes = new Int32Array(totalFrames);
    const entryUsed = new Float64Array(totalFrames);
    let minUsed = Infinity;
    let maxUsed = -Infinity;
    let allIntUsed = true;
    let idx = 0;
    for (let a = 0; a < assetCount; a++) {
      const asset = uniqueAssets[a];
      for (const [frame, geometry] of asset.geometry) {
        const ud = geometry.userData;
        entryAssetIdx[idx] = a;
        entryGeoms[idx] = geometry;
        entryFrames[idx] = frame;
        entryBytes[idx] = ud.spriteFrameBytes ? +ud.spriteFrameBytes : 0;
        const rawUsed = ud.spriteLastUse;
        const used = rawUsed === undefined ? 0 : +rawUsed;
        entryUsed[idx] = used;
        if (used < minUsed) minUsed = used;
        if (used > maxUsed) maxUsed = used;
        if (allIntUsed && !Number.isInteger(used)) allIntUsed = false;
        idx++;
      }
    }
    const span = maxUsed - minUsed + 1;
    // Fast O(N + span) bucket eviction when monotonic integer timestamps fit cleanly.
    if (allIntUsed && span > 0 && span <= Math.max(totalFrames * 4, 65536)) {
      const bucketHead = new Int32Array(span).fill(-1);
      let bucketTail: Int32Array | null = null;
      let bucketNext: Int32Array | null = null;
      for (let i = 0; i < totalFrames; i++) {
        const b = entryUsed[i] - minUsed;
        if (bucketHead[b] === -1) {
          bucketHead[b] = i;
        } else {
          if (!bucketNext) {
            bucketNext = new Int32Array(totalFrames).fill(-1);
            bucketTail = new Int32Array(span).fill(-1);
          }
          const tail = bucketTail![b] !== -1 ? bucketTail![b] : bucketHead[b];
          bucketNext[tail] = i;
          bucketTail![b] = i;
        }
      }
      for (let b = 0; b < span && bytes > budgetBytes; b++) {
        let i = bucketHead[b];
        while (i !== -1 && bytes > budgetBytes) {
          const a = entryAssetIdx[i];
          uniqueAssets[a].geometry.delete(entryFrames[i]);
          entryGeoms[i].dispose();
          const frameBytes = entryBytes[i];
          const meta = assetMetas[a];
          if (meta && meta.size > 0) {
            meta.bytes -= frameBytes;
            meta.size--;
            if (meta.size === 0) {
              meta.slab = null;
              meta.slabOffset = 0;
            }
          }
          bytes -= frameBytes;
          releasedBytes += frameBytes;
          releasedFrames++;
          i = bucketNext ? bucketNext[i] : -1;
        }
      }
      return { releasedFrames, releasedBytes };
    }
    const order = new Int32Array(totalFrames);
    for (let i = 0; i < totalFrames; i++) order[i] = i;
    order.sort((a, b) => entryUsed[a] - entryUsed[b]);
    for (let k = 0; k < totalFrames; k++) {
      if (bytes <= budgetBytes) break;
      const i = order[k];
      const a = entryAssetIdx[i];
      uniqueAssets[a].geometry.delete(entryFrames[i]);
      entryGeoms[i].dispose();
      const frameBytes = entryBytes[i];
      const meta = assetMetas[a];
      if (meta && meta.size > 0) {
        meta.bytes -= frameBytes;
        meta.size--;
        if (meta.size === 0) {
          meta.slab = null;
          meta.slabOffset = 0;
        }
      }
      bytes -= frameBytes;
      releasedBytes += frameBytes;
      releasedFrames++;
    }
    return { releasedFrames, releasedBytes };
  }

  destroy() {
    for (const asset of this.assets.values()) {
      asset.materials.forEach((material) => material.dispose());
      asset.geometry.forEach((geometry) => geometry.dispose());
      const meta = getAssetBytesMeta(asset);
      if (meta) {
        meta.bytes = 0;
        meta.size = 0;
        meta.slab = null;
        meta.slabOffset = 0;
      }
    }
    for (const texture of new Set([...this.assets.values()].flatMap((asset) => asset.textures)))
      texture.dispose();
    this.assets.clear();
  }
}
