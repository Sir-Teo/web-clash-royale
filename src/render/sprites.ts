import { heroes, heroStats, type Hero } from "../game/heroes";
import formUnits from "./apk-form-units.json" with {type:"json"};
import extraHeights from "./apk-unit-heights.json" with {type:"json"};
import { summonedCards } from "../game/match-assets";
import { deployedBody } from "../game/deployment";
import { CURRENT_RULES, FURNACE_RULES, SPIRIT_RULES } from "../game/match-pacing";
import squad from "../game/apk-musketeers-settings.json" with { type: "json" };
import { isCharging } from "../game/charge";
import * as T from "three";
import { AssetQueue, AtlasLoader } from "./texture";
import type { CardId } from "../game/cards";
import type { Entity } from "../game/engine";
import { specialAttacks } from "../game/special-attacks";
import effectSheets from "./effect-texture-aliases.json" with { type: "json" };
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
export type TowerSprite = `tower-${import("../game/tower-troops").TowerTroop}`;
type EvolutionSprite = `evo-${CardId}` | "evo-wizard-shield" | "evo-skeleton-army-shield";
export const heroVariants = {
  balloon: ["balloon-skydiver","balloon-drop"],
  "barbarian-barrel": ["barbarian-barrel-roll","barbarian-barrel-off"],
  "mega-minion": ["mega-minion-warp"],
  giant: ["giant-hurl"],
  valkyrie: ["valkyrie-whirlwind"],
  bowler: ["bowler-siege"],
  "magic-archer": ["magic-archer-decoy"],
  berserker: ["berserker-bear"],
  "dark-prince": ["dark-prince-unshielded", "dark-prince-rhino", "dark-prince-dismounted"],
  "electro-wizard": ["electro-wizard-skill"],
  goblins: ["goblins-totem"],
  "ice-wizard": ["ice-wizard-snowman"],
  knight: ["knight-shield"],
  musketeer: ["musketeer-turret"],
  tombstone: ["tombstone-queen", "tombstone-skeleton"],
  wizard: ["wizard-flying"],
} as const satisfies Partial<Record<Hero, readonly string[]>>;
type Variant = (typeof heroVariants)[keyof typeof heroVariants][number];
type HeroSprite = `hero-${Hero | Variant}`;
export type SpriteId = HeroSprite | CardId | EvolutionSprite | TowerSprite | "dark-prince-shield" | "guards-shield";
export function troopSpriteId(id: SpriteId, shield?: number | boolean): SpriteId {
  if (shield) {
    if (id === "guards") return "guards-shield";
    if (id === "dark-prince") return "dark-prince-shield";
  }
  if (id === "skeleton-army") return "skeletons";
  if (id === "minion-horde") return "minions";
  return id;
}

// Independent overlays and riders. Troop dependencies are shared with audio.
const extraSprites: Partial<Record<SpriteId, SpriteId>> = {
  "dark-prince": "dark-prince-shield",
  guards: "guards-shield",
  "bomb-tower": "bomber",
};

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
  firstFrame?: number;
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
  shapePolyEnd: Int32Array;
  shapeRawPolyCount: Int32Array;
  polySheet: Int32Array;
  polyVertStart2: Int32Array;
  polyVertEnd2: Int32Array;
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
  const shapePolys = new Array<Polygon[]>(shapeCount);
  for (let s = 0; s < shapeCount; s++) {
    const key = keys[s];
    const id = Number(key);
    shapeIds[s] = id;
    if (Number.isInteger(id) && id >= 0 && id <= 8192) {
      if (id > maxDirectId) maxDirectId = id;
    } else {
      hasExtra = true;
    }
    const polys = shapes[key as unknown as number];
    shapePolys[s] = polys;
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
  const shapePolyEnd = new Int32Array(shapeCount);
  const shapeRawPolyCount = new Int32Array(shapeCount);
  const polySheet = new Int32Array(totalValidPolys);
  const polyVertStart2 = new Int32Array(totalValidPolys);
  const polyVertEnd2 = new Int32Array(totalValidPolys);
  const polyVertCount = new Int32Array(totalValidPolys);
  const xy = new Float64Array(totalVerts * 2);
  const uv = new Float32Array(totalVerts * 2);
  let polyCursor = 0;
  let vertCursor = 0;
  for (let s = 0; s < shapeCount; s++) {
    const id = shapeIds[s];
    if (id >= 0 && id <= maxDirectId) idToIdx[id] = s;
    else extraIds!.set(id, s);
    const polys = shapePolys[s];
    const rawCount = polys.length;
    shapeRawPolyCount[s] = rawCount;
    shapePolyStart[s] = polyCursor;
    let vc = 0;
    let ic = 0;
    for (let p = 0; p < rawCount; p++) {
      const poly = polys[p];
      const pxy = poly.xy;
      const len = pxy.length;
      if (len < 3) continue;
      const puv = poly.uv;
      const oStart = vertCursor * 2;
      polySheet[polyCursor] = poly.sheet;
      polyVertStart2[polyCursor] = oStart;
      polyVertEnd2[polyCursor] = oStart + len * 2;
      polyVertCount[polyCursor] = len;
      let o = oStart;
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
      vc += len;
      ic += (len - 2) * 3;
    }
    shapePolyEnd[s] = polyCursor;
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
    shapePolyEnd,
    shapeRawPolyCount,
    polySheet,
    polyVertStart2,
    polyVertEnd2,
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
  "id" | "card" | "team" | "x" | "y" | "attack" | "interval" | "move" | "chargeDistance" | "deploy" | "dash" | "dashCharge" | "squadSlot" | "melee" | "siege" | "rerollStart" | "warpLeg" | "warpStarted" | "cadetLanding" | "hurlStart" | "spinTicks" | "heroAppearance" | "decoyHitAt"
> & { animationTime?: number };
const heights: Partial<Record<SpriteId, number>> = {
  ...extraHeights,
  ronin: 2.55,
  "barbarian-king": 3.35,
  "minion-giant": 3.3,
  knight: 1.65,
  barbarians: 1.75,
  "elite-barbarians": 1.75,
  wizard: 1.8,
  "ice-wizard": 1.8,
  "ice-spirit": 1.05,
  heal: 1.05,
  furnace: 2.35,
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
  "three-musketeers": 2.45,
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
export const SPRITE_IDS = Object.keys(heights) as readonly SpriteId[];

// Keep optional form assets out of the eager base roster. Scale against
// the corresponding troop, including aliases used by squad deployments.
const variantHeight: Record<Variant, number> = {
  "barbarian-barrel-roll": heights.barbarians!,
  "barbarian-barrel-off": heights.barbarians!,
  "mega-minion-warp": heights["mega-minion"]!,
  "giant-hurl": heights.giant!,
  "valkyrie-whirlwind": heights.valkyrie!,
  "bowler-siege": heights.bowler!,
  "magic-archer-decoy": heights["magic-archer"]!,
  "balloon-drop": 1.55, "balloon-skydiver": 1.55, "berserker-bear": 2.1,
  "dark-prince-unshielded": 2.1, "dark-prince-rhino": 1.8, "dark-prince-dismounted": 1.75,
  "electro-wizard-skill": 2, "goblins-totem": 1.9, "ice-wizard-snowman": 1.75,
  "knight-shield": heights.knight!, "musketeer-turret": 1.65,
  "tombstone-queen": 2.5, "tombstone-skeleton": heights.skeletons!, "wizard-flying": 2,
};
for (const id of Object.keys(heroes) as Hero[])
  heights[`hero-${id}`] = id === "tombstone" ? 2 : heights[id === "barbarian-barrel" ? "barbarians" : id];
for (const id of Object.keys(variantHeight) as Variant[])
  heights[`hero-${id}`] = variantHeight[id];

export function heroSprite(e: Entity): HeroSprite | undefined {
  if (e.rerollStart !== undefined) return "hero-barbarian-barrel-roll";
  if (e.rerolled) return "hero-barbarian-barrel-off";
  if (e.warpLeg) return "hero-mega-minion-warp";
  if (e.cadetLanding) return "hero-balloon-drop";
  if (e.hurlStart !== undefined) return "hero-giant-hurl";
  if (e.spinTicks !== undefined || e.whirlwindPaidAt !== undefined) return "hero-valkyrie-whirlwind";
  if (e.siege) return "hero-bowler-siege";
  if (e.heroAppearance) return `hero-${e.heroAppearance}`;
  if (e.heroMount) return "hero-dark-prince-rhino";
  if (e.heroQueen !== undefined) return "hero-tombstone-queen";
  if (!e.hero) return;
  if (e.hero === "knight" && e.shield) return "hero-knight-shield";
  if (e.hero === "dark-prince" && !e.shield) return "hero-dark-prince-unshielded";
  if (e.hero === "goblins" && e.bannerUntil !== undefined) return "hero-goblins-totem";
  if (e.hero === "berserker" && e.heroUntil !== undefined) return "hero-berserker-bear";
  if (e.hero === "electro-wizard" && e.heroUntil !== undefined) return "hero-electro-wizard-skill";
  if (e.hero === "wizard" && e.air) return "hero-wizard-flying";
  return `hero-${e.hero}`;
}

const formSprites = new Set<string>(formUnits);
for (const form of formUnits) {
  const id = form.slice(4).replace(/-shield$/, "") as CardId;
  heights[form as EvolutionSprite] = heights[troopSpriteId(deployedBody(id, CURRENT_RULES))];
}

export function evolutionSprite(card: Entity["card"], shield?: number): EvolutionSprite | undefined {
  const key = "evo-" + (card === "minions" ? "minion-horde" : card);
  if (shield && formSprites.has(key + "-shield")) return (key + "-shield") as EvolutionSprite;
  return formSprites.has(key) ? key as EvolutionSprite : undefined;
}

const extraBodies:Partial<Record<CardId, SpriteId[]>>={
  "rascals":["rascal-girl"],
  "mother-witch":["voodoo-hog"],
  "elixir-golem":["elixir-golem2","elixir-golem4"],
  "goblin-cage":["goblin-brawler"],
  "goblinstein":["goblinstein-doctor"],
  "little-prince":["champion-guard"],
  "phoenix":["phoenix-egg","phoenix-no-respawn"],
  "cannon-cart":["broken-cannon"],
  "suspicious-bush":["bush-goblin"],
  "spirit-empress":["merge-maiden-normal"],
  "skeleton-barrel":["skeletons"],
  "goblin-giant":["spear-goblins"],
  "goblin-drill":["goblins"],
  "barbarian-barrel":["barbarians"],
  "royal-delivery":["royal-recruits"],
  "skeleton-king":["skeletons"],
  "goblin-curse":["goblins"],
};
export function collectSprites(wanted: Set<SpriteId>, id: CardId, version = CURRENT_RULES) {
  if (id === "heal" && version < SPIRIT_RULES) return;
  const mapped = troopSpriteId(deployedBody(id, version));
  if (heights[mapped] !== undefined && !(mapped === "furnace" && version < FURNACE_RULES))
    wanted.add(mapped);
  for(const child of extraBodies[id]??[]) wanted.add(child);
  const extra = extraSprites[mapped];
  if (extra) wanted.add(extra);
  for (const child of summonedCards(id, version)) wanted.add(troopSpriteId(child));
}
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
  let vertexCount = 0;
  let indexCount = 0;
  let singleSIdx = -1;
  if (partCount === 1) {
    const sid = parts[0].shape;
    singleSIdx =
      sid >= 0 && sid <= maxDirectId
        ? idToIdx[sid]
        : extraIds !== null
          ? (extraIds.get(sid) ?? -1)
          : -1;
    if (singleSIdx >= 0) {
      vertexCount = shapeVertCount[singleSIdx];
      indexCount = shapeIndexCount[singleSIdx];
    } else {
      const polys = data.shapes[sid];
      for (let p = 0, pl = polys.length; p < pl; p++) {
        const len = polys[p].xy.length;
        if (len < 3) continue;
        vertexCount += len;
        indexCount += (len - 2) * 3;
      }
    }
  } else {
    if (partCount > scratchPartShapeIdx.length) {
      scratchPartShapeIdx = new Int32Array(partCount * 2);
    }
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
  const groups = geometry.groups;
  const anchorX = data.anchor[0];
  const anchorY = data.anchor[1];
  const scale = asset.scale;
  const texCount = asset.textures.length;
  const shapePolyStart = compiled.shapePolyStart;
  const shapePolyEnd = compiled.shapePolyEnd;
  const shapeRawPolyCount = compiled.shapeRawPolyCount;
  const polySheet = compiled.polySheet;
  const polyVertStart2 = compiled.polyVertStart2;
  const polyVertEnd2 = compiled.polyVertEnd2;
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
    const sIdx = partCount === 1 ? singleSIdx : scratchPartShapeIdx[layer];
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
    const c0 = c[0],
      c1 = c[1],
      c2 = c[2],
      c3 = c[3],
      c4 = c[4],
      c5 = c[5],
      c6 = c[6];
    let mulR: number, mulG: number, mulB: number, mulA: number;
    if (c3 === 255 && c4 === 255 && c5 === 255 && c6 === 255) {
      mulR = 1;
      mulG = 1;
      mulB = 1;
      mulA = 1;
    } else {
      mulR = BYTE_NORM[c4] ?? c4 / 255;
      mulG = BYTE_NORM[c5] ?? c5 / 255;
      mulB = BYTE_NORM[c6] ?? c6 / 255;
      mulA = BYTE_NORM[c3] ?? c3 / 255;
    }
    const hasAdd = c0 !== 0 || c1 !== 0 || c2 !== 0;
    const z = layer * 0.0005;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
    const blendOffset = blend * texCount;
    if (sIdx >= 0) {
      const pStart = shapePolyStart[sIdx];
      const pEnd = shapePolyEnd[sIdx];
      let addR = 0,
        addG = 0,
        addB = 0;
      if (hasAdd) {
        addR = BYTE_NORM[c0] ?? c0 / 255;
        addG = BYTE_NORM[c1] ?? c1 / 255;
        addB = BYTE_NORM[c2] ?? c2 / 255;
      }
      for (let p = pStart; p < pEnd; p++) {
        const count = polyVertCount[p];
        const material = polySheet[p] + blendOffset;
        if (material !== sheet) {
          if (sheet >= 0)
            groups.push({ start, count: cursor - start, materialIndex: sheet });
          sheet = material;
          start = cursor;
        }
        const base = vertex;
        let vo = polyVertStart2[p];
        const voEnd = polyVertEnd2[p];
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
          if (z !== 0) vertices[offset + 2] = z;
          vertices[offset + 3] = flatUv[vo];
          vertices[offset + 4] = flatUv[vo + 1];
          vertices[offset + 5] = mulR;
          vertices[offset + 6] = mulG;
          vertices[offset + 7] = mulB;
          vertices[offset + 8] = mulA;
          if (hasAdd) {
            vertices[offset + 9] = addR;
            vertices[offset + 10] = addG;
            vertices[offset + 11] = addB;
          }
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
          for (let b = base + 1, end = base + count - 1; b < end; b++, cursor += 3) {
            indices[cursor] = base;
            indices[cursor + 1] = b;
            indices[cursor + 2] = b + 1;
          }
        }
      }
    } else {
      const polys = data.shapes[part.shape];
      const polyCount = polys.length;
      if (polyCount === 0) continue;
      const addR = hasAdd ? (BYTE_NORM[c0] ?? c0 / 255) : 0;
      const addG = hasAdd ? (BYTE_NORM[c1] ?? c1 / 255) : 0;
      const addB = hasAdd ? (BYTE_NORM[c2] ?? c2 / 255) : 0;
      for (let p = 0; p < polyCount; p++) {
        const poly = polys[p];
        const xy = poly.xy;
        const count = xy.length;
        if (count < 3) continue;
        const uv = poly.uv;
        const material = poly.sheet + blendOffset;
        if (material !== sheet) {
          if (sheet >= 0)
            groups.push({ start, count: cursor - start, materialIndex: sheet });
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
          if (hasAdd) {
            vertices[offset + 9] = addR;
            vertices[offset + 10] = addG;
            vertices[offset + 11] = addB;
          }
        }
        vertex += count;
        for (let b = base + 1, end = base + count - 1; b < end; b++, cursor += 3) {
          indices[cursor] = base;
          indices[cursor + 1] = b;
          indices[cursor + 2] = b + 1;
        }
      }
    }
  }
  if (sheet >= 0)
    groups.push({ start, count: cursor - start, materialIndex: sheet });
  const buffer = new T.InterleavedBuffer(vertices, 12);
  const attrs = geometry.attributes;
  attrs.position = new T.InterleavedBufferAttribute(buffer, 3, 0);
  attrs.uv = new T.InterleavedBufferAttribute(buffer, 2, 3);
  attrs.scMultiply = new T.InterleavedBufferAttribute(buffer, 4, 5);
  attrs.scAdd = new T.InterleavedBufferAttribute(buffer, 3, 9);
  geometry.index = new T.BufferAttribute(indices, 1);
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
    if (minZ === maxZ) {
      for (let o = 0; o < total; o += 12) {
        const dx = vertices[o] - cx;
        const dy = vertices[o + 1] - cy;
        const dSq = dx * dx + dy * dy;
        if (dSq > maxRadiusSq) maxRadiusSq = dSq;
      }
    } else {
      for (let o = 0; o < total; o += 12) {
        const dx = vertices[o] - cx;
        const dy = vertices[o + 1] - cy;
        const dz = vertices[o + 2] - cz;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq > maxRadiusSq) maxRadiusSq = dSq;
      }
    }
    geometry.boundingSphere = new T.Sphere(
      new T.Vector3(cx, cy, cz),
      Math.sqrt(maxRadiusSq),
    );
  }
  const frameBytes = vBytes + iBytes;
  const ud = geometry.userData;
  ud.shared = true;
  ud.spriteFrameBytes = frameBytes;
  ud.spriteLastUse = ++geometryUse;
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
function textureKey(file: string) {
  return (textureAliases as Record<string, string>)[file] ?? file;
}

/** Keep the active match and a bounded set of recently used atlases.
 * Call only after resetting the scene and settling all outstanding loads.
 * Shared sheets count once and survive until their last family leaves. */
export function trimInactiveArt<K>(
  assets: Map<K, SpriteAsset>,
  active: ReadonlySet<K>,
  budget: number,
  release?: (file: string, texture: T.Texture) => void,
  pinned?: ReadonlySet<T.Texture>,
) {
  const retained = new Set<T.Texture>(pinned);
  const cold: K[] = [];
  for (const [id, asset] of assets) {
    if (!active.has(id)) cold.push(id);
    else for (const texture of asset.textures) retained.add(texture);
  }
  if (!cold.length) return;

  // Keep insertion order as recency between matches. A replay seek with
  // the same active art never changes which textures can be discarded.
  for (const id of active) {
    const asset = assets.get(id);
    if (!asset) continue;
    assets.delete(id);
    assets.set(id, asset);
  }
  // A streaming lobby drops inactive families even when every sheet is
  // pinned by effects. Those sheets can be released immediately afterwards.
  const dropAllInactive = budget === 0;
  const evict: K[] = [];
  for (let i = cold.length - 1; i >= 0; i--) {
    const id = cold[i], asset = assets.get(id)!;
    let bytes = 0;
    for (const texture of asset.textures) {
      if (retained.has(texture)) continue;
      const image = texture.image as { width: number; height: number };
      bytes += image.width * image.height * 4;
    }
    if (dropAllInactive || bytes > budget) {
      evict.push(id);
      continue;
    }
    budget -= bytes;
    for (const texture of asset.textures) retained.add(texture);
  }
  for (const id of evict) {
    const asset = assets.get(id)!;
    assets.delete(id);
    for (const geometry of asset.geometry.values()) geometry.dispose();
    for (const material of asset.materials) material.dispose();
    asset.textures.forEach((texture, i) => {
      if (retained.has(texture)) return;
      retained.add(texture);
      release?.(asset.data.textures[i].file, texture);
      texture.dispose();
    });
    if (asset === lastBytesAsset) lastBytesAsset = lastBytesMeta = null;
    if (asset.data === lastCompiledData) lastCompiledData = lastCompiledShapes = null;
  }
}

export class SpriteLibrary {
  assets = new Map<SpriteId, SpriteAsset>();
  private readonly atlases: AtlasLoader;
  private readonly loads: AssetQueue<SpriteId>;
  private disposed = false;
  constructor(textureLimit = Infinity, private readonly effects?: AtlasLoader) {
    this.atlases = new AtlasLoader("animations", textureLimit);
    this.loads = new AssetQueue(Number.isFinite(textureLimit) ? 4 : 12);
  }
  trimInactive(active: ReadonlySet<SpriteId>, budget: number) {
    trimInactiveArt(this.assets, active, budget,
      (file, texture) => this.atlases.forget(textureKey(file), texture),
      this.effects?.textures);
  }
  private loadTexture(file: string) {
    const canonical = textureKey(file);
    const shared = (effectSheets as Record<string, string>)[canonical];
    return shared && this.effects ? this.effects.load(shared) : this.atlases.load(canonical);
  }
  private async loadOne(id: SpriteId, onLoaded?: (id: SpriteId) => void) {
    if (this.disposed || this.assets.has(id)) return;
    try {
      // Overlap the primary sheet fetch with the JSON metadata fetch;
      // Two families share the base unit’s filename.
      const guessedFile =
        id === "elite-barbarians"
          ? "barbarians-0.webp"
          : id === "guards-shield"
            ? "guards-0.webp"
            : `${id}-0.webp`;
      const prefetchedTexture = this.loadTexture(guessedFile);
      prefetchedTexture.catch(() => {});
      const response = await fetch(
        `${import.meta.env.BASE_URL}assets/animations/${id}.json`,
      );
      if (!response.ok) throw new Error(`Missing animation ${id}`);
      const data: SpriteData = await response.json();
      if (this.disposed) return;
      const textures = await Promise.all(
        data.textures.map((t) => this.loadTexture(t.file)),
      );
      if (this.disposed) return;
      this.assets.set(id, {
        data,
        textures,
        materials: textures.map(makeMaterial),
        geometry: new Map(),
        scale: heights[id]! / (data.bounds[3] - data.bounds[1]),
      });
      onLoaded?.(id);
    } catch (error) {
      // WebKit can cancel pending fetches before pagehide. Let navigation
      // suspend the queue before a rejected request starts the next family.
      if (error instanceof TypeError || (error instanceof DOMException && error.name === "AbortError"))
        await new Promise(resolve => setTimeout(resolve, 100));
      if (!this.disposed) console.warn(`Using fallback model for ${id}`, error);
    }
  }

  async load(ids: Iterable<SpriteId> = SPRITE_IDS, onLoaded?: (id: SpriteId) => void) {
    const pending: Promise<void>[] = [];
    for (const id of ids) {
      if (heights[id] !== undefined && !this.assets.has(id))
        pending.push(this.loads.request(id, () => this.loadOne(id, onLoaded)));
    }
    await Promise.all(pending);
  }
  sourceFor(e: Entity): SpriteId {
    const hero = heroSprite(e);
    if (hero && this.assets.has(hero)) return hero;
    if (e.evolved && (e.card !== "skeleton-army" || e.maxShield)) {
      const form = evolutionSprite(e.card, e.shield);
      if (form && this.assets.has(form)) return form;
    }
    return troopSpriteId(e.card as CardId, e.shield);
  }
  make(id: SpriteId, shield?: number | boolean): AnimatedSprite | null {
    const asset = this.assets.get(troopSpriteId(id, shield));
    if (!asset) return null;
    // A squad has 218 clips. Resolve its initial pose once across all spawns.
    const frame = asset.firstFrame ??= Object.values(asset.data.clips)[0].frames[0];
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
    version?: number,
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
    // The stationary siege family uses its movement slot for the windup.
    const casting = e.siege && time < e.siege.ready;
    const dummy = e.heroAppearance === "magic-archer-decoy";
    const deploying = (dummy || !!e.cadetLanding) && e.deploy > 0;
    const deployTime = e.cadetLanding ? heroStats.dropShot.SpawnCharacterDeployTime/1000 : 1;
    const reacting = dummy && e.decoyHitAt !== undefined && time - e.decoyHitAt < 1;
    const spinning = e.spinTicks !== undefined;
    const throwing = e.hurlStart !== undefined;
    if (e.rerollStart !== undefined) {
      kindIdx = time-e.rerollStart < heroStats.reroll.SpawnDelay/1000 ? 0 : 1;
      kind = kindIdx === 0 ? "idle" : "run";
    } else if (e.warpLeg) {
      kindIdx = e.warpLeg === "back" ? 2 : time - e.warpStarted! < 0.1 ? 0 : 1;
      kind = kindIdx === 2 ? "attack" : kindIdx === 1 ? "run" : "idle";
    } else if (spinning || throwing) {
      kind = "attack";
      kindIdx = 2;
    } else if (casting || deploying) {
      kind = "run";
      kindIdx = 1;
    } else if (reacting) {
      kind = "attack";
      kindIdx = 2;
    } else if (e.card === "bandit" && e.dash) {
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
      if (e.chargeDistance !== undefined && isCharging(e, version)) {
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
    let clipKey = ((e.team === "blue" ? 0 : 1) * 7 + kindIdx) * 9 + (direction - 1);
    const slot = e.squadSlot;
    if (slot !== undefined) {
      // Each member and attack mode owns a bank of 2 teams × 7 actions × 9 facings.
      clipKey += ((slot + 1) * 2 + (kindIdx === 2 && e.melee ? 1 : 0)) * 126;
    }
    let clip = sprite.cachedClip;
    if (clip === undefined || sprite.cachedClipKey !== clipKey) {
      if (slot !== undefined) {
        const member = squad.members[slot];
        const melee = kindIdx === 2 && e.melee;
        const prefix = member.art === "normal" ? "" : member.art + "-";
        clip = sprite.asset.data.clips[`${e.team}-${prefix}${melee ? "melee" : kind}-${direction}`];
      } else clip = selectClip(sprite.asset.data.clips, e.team, kind, direction);
      sprite.cachedClip = clip;
      sprite.cachedClipKey = clipKey;
    }
    const elapsed = e.rerollStart !== undefined ? time-e.rerollStart-(kindIdx ? heroStats.reroll.SpawnDelay/1000 : 0) : e.warpLeg ? time - e.warpStarted! : throwing ? time - e.hurlStart! : spinning ? e.spinTicks! / 30 : deploying ? deployTime - e.deploy : reacting ? time - e.decoyHitAt! : casting ? time - e.siege!.start :
      kindIdx === 6
        ? e.dash!.elapsed
        : kindIdx === 5
          ? 1 - e.deploy
          : kindIdx === 2
            ? attackAge
            : kindIdx === 3
              ? attackAge - 1
              : (e.animationTime ?? time) + e.id * 0.13;
    const isOneShot = deploying || casting || (kindIdx === 2 && !spinning) || kindIdx === 3 || kindIdx === 5 || kindIdx === 6;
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
              ? specialAttacks(version).axeVisualTime
              : e.interval;
      const needed = clipLen / interval;
      if (throwing) fps = clipLen * 1000 / heroStats.hurlLock.ActionDuration;
      else if (deploying || reacting) fps = clipLen / deployTime;
      else if (casting) fps = clipLen / (e.siege!.ready - e.siege!.start);
      else if (needed > fps) fps = needed;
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
    const scale = slot !== undefined ? squad.members[slot].scale / squad.members[0].scale :
      e.deploy > 0 && !dummy && !hasNativeDeployFilter(e.card) && e.card !== "lumberjack"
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
    if (budgetBytes === 0) {
      for (let a = 0; a < assetCount; a++) {
        const asset = uniqueAssets[a];
        asset.geometry.forEach((geometry) => geometry.dispose());
        asset.geometry.clear();
        const meta = assetMetas[a];
        if (meta) {
          meta.bytes = 0;
          meta.size = 0;
          meta.slab = null;
          meta.slabOffset = 0;
        }
      }
      return { releasedFrames: totalFrames, releasedBytes: bytes };
    }
    const entryAssetIdx = new Uint16Array(totalFrames);
    const entryGeoms = new Array<T.BufferGeometry>(totalFrames);
    const entryFrames = new Int32Array(totalFrames);
    const entryBytes = new Int32Array(totalFrames);
    const entryUsed = new Float64Array(totalFrames);
    let minUsed = Infinity;
    let maxUsed = -Infinity;
    let prevUsed = -Infinity;
    let alreadySorted = true;
    let allIntUsed = true;
    let idx = 0;
    for (let a = 0; a < assetCount; a++) {
      const geomMap = uniqueAssets[a].geometry;
      for (const [frame, geometry] of geomMap) {
        const ud = geometry.userData;
        entryAssetIdx[idx] = a;
        entryGeoms[idx] = geometry;
        entryFrames[idx] = frame;
        entryBytes[idx] = ud.spriteFrameBytes ? +ud.spriteFrameBytes : 0;
        const rawUsed = ud.spriteLastUse;
        const used = rawUsed === undefined ? 0 : +rawUsed;
        entryUsed[idx] = used;
        if (used < prevUsed) alreadySorted = false;
        prevUsed = used;
        if (used < minUsed) minUsed = used;
        if (used > maxUsed) maxUsed = used;
        if (allIntUsed && !Number.isInteger(used)) allIntUsed = false;
        idx++;
      }
    }
    if (alreadySorted) {
      let a = 0;
      let i = 0;
      // Evict whole leading assets via Map.clear() when all their frames fit in excess bytes.
      while (a < assetCount && bytes > budgetBytes) {
        const asset = uniqueAssets[a];
        const count = asset.geometry.size;
        if (count === 0) {
          a++;
          continue;
        }
        const meta = assetMetas[a];
        const aBytes = meta ? meta.bytes : 0;
        if (meta && bytes - aBytes > budgetBytes) {
          for (let end = i + count; i < end; i++) entryGeoms[i].dispose();
          asset.geometry.clear();
          meta.bytes = 0;
          meta.size = 0;
          meta.slab = null;
          meta.slabOffset = 0;
          bytes -= aBytes;
          releasedBytes += aBytes;
          releasedFrames += count;
          a++;
          continue;
        }
        break;
      }
      for (; i < totalFrames && bytes > budgetBytes; i++) {
        const ai = entryAssetIdx[i];
        uniqueAssets[ai].geometry.delete(entryFrames[i]);
        entryGeoms[i].dispose();
        const frameBytes = entryBytes[i];
        const meta = assetMetas[ai];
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
    const span = maxUsed - minUsed + 1;
    // Fast O(N + span) 1-based bucket eviction avoids .fill(-1) on zero-initialized typed arrays.
    if (allIntUsed && span > 0 && span <= Math.max(totalFrames * 4, 65536)) {
      const bucketHead = new Int32Array(span);
      let bucketTail: Int32Array | null = null;
      let bucketNext: Int32Array | null = null;
      for (let i = 0; i < totalFrames; i++) {
        const b = entryUsed[i] - minUsed;
        const head = bucketHead[b];
        if (head === 0) {
          bucketHead[b] = i + 1;
        } else {
          if (!bucketNext) {
            bucketNext = new Int32Array(totalFrames);
            bucketTail = new Int32Array(span);
          }
          const tail = bucketTail![b] !== 0 ? bucketTail![b] : head;
          bucketNext[tail - 1] = i + 1;
          bucketTail![b] = i + 1;
        }
      }
      for (let b = 0; b < span && bytes > budgetBytes; b++) {
        let i1 = bucketHead[b];
        while (i1 !== 0 && bytes > budgetBytes) {
          const i = i1 - 1;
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
          i1 = bucketNext !== null ? bucketNext[i] : 0;
        }
      }
      return { releasedFrames, releasedBytes };
    }
    const order = new Int32Array(totalFrames);
    for (let i = 0; i < totalFrames; i++) order[i] = i;
    order.sort((a, b) => entryUsed[a] - entryUsed[b]);
    for (let k = 0; k < totalFrames && bytes > budgetBytes; k++) {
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
    this.disposed = true;
    const textures = new Set<T.Texture>();
    for (const asset of this.assets.values()) {
      for (let i = 0; i < asset.materials.length; i++)
        asset.materials[i].dispose();
      asset.geometry.forEach((geometry) => geometry.dispose());
      for (let i = 0; i < asset.textures.length; i++)
        textures.add(asset.textures[i]);
      const meta = getAssetBytesMeta(asset);
      if (meta) {
        meta.bytes = 0;
        meta.size = 0;
        meta.slab = null;
        meta.slabOffset = 0;
      }
    }
    for (const texture of textures)
      if (!this.atlases.textures.has(texture) && !this.effects?.textures.has(texture))
        texture.dispose();
    this.atlases.destroy();
    this.assets.clear();
  }
}
