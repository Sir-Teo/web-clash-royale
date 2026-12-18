import { baseLevel, copiedLevel } from "../game/mirror";
import { loadNativeImage, preloadNativeImages } from "../ui/native-assets";
import * as T from "three";
import type { Entity } from "../game/engine";
import {
  healthParts,
  healthBox,
  healthSelection,
  healthView,
  type HealthData,
} from "../ui/health-data";
import { freezeNativeArtwork, renderRetainedNativeFrame } from "../ui/native";
import {
  makeMaterial,
  spriteGeometry,
  type SpriteAsset,
  type SpriteData,
} from "./sprites";
import "../ui/health.css";
import {towers} from "../game/tower-troops";
export interface HealthSprite {
  mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial[]>;
  frame: number;
  lastHp?: number;
  lastMaxHp?: number;
  lastShield?: number;
  lastMaxShield?: number;
  lastExposed?: boolean;
  lastYoung?: boolean;
  lastVisible?: boolean;
  lastPosX?: number;
  lastPosY?: number;
  lastPosZ?: number;
  lastScale?: number;
}
interface TowerHealthCache {
  hp: number;
  maxHp: number;
  active: boolean;
  activation: number;
  king: boolean;
  team: Entity["team"];
  shield: number;
  maxShield: number;
  signature: string;
  prefix: string;
  art: HTMLElement | null;
}
const rgba = (c: number) =>
  `rgba(${(c >>> 16) & 255},${(c >>> 8) & 255},${c & 255},${(c >>> 24) / 255})`;
export class HealthLibrary {
  data: HealthData | null = null;
  private asset: SpriteAsset | null = null;
  private readonly levelFrames = new Map<number, number[]>();
  private towerCache = new WeakMap<HTMLElement, TowerHealthCache>();
  private serial = 0;
  private disposed = false;
  constructor(private readonly resolution = 4) {}
  async load() {
    try {
      const response = await fetch(
        `${import.meta.env.BASE_URL}assets/ui/health/health.json`,
      );
      if (!response.ok) throw new Error(`Health artwork: ${response.status}`);
      const data: HealthData = await response.json();
      const path = `${import.meta.env.BASE_URL}assets/ui/health`;
      const [image] = await Promise.all([
        loadNativeImage(`${path}/${data.atlas.file}`),
        document.fonts.load('14px "Supercell Magic"'),
        preloadNativeImages(data, path),
      ]);
      if (this.disposed) return;
      freezeNativeArtwork(data);
      // Rasterize levels through the highest Breakfast Boost once per side. All bar polygons and fill
      // states stay as native geometry in one atlas/material per unit.
      const canvas = document.createElement("canvas"),
        resolution = this.resolution;
      canvas.width = data.atlas.width * resolution;
      canvas.height = data.atlas.height * resolution;
      const ctx = canvas.getContext("2d")!;
      ctx.scale(resolution, resolution);
      ctx.drawImage(image, 0, 0);
      const shapes: SpriteData["shapes"] = {};
      for (const [id, s] of Object.entries(data.shapes))
        shapes[Number(id)] = (s.polygons ?? [s]).map((p) => {
          const [x, y] = data.atlas.regions[p.file];
          return {
            sheet: 0,
            xy: p.xy as [number, number][],
            uv: p.uv.map(([u, v]) => [
              (x + u) / data.atlas.width,
              (y + v) / data.atlas.height,
            ]),
          };
        });
      const unitNames = Object.keys(data.clips).filter((n) =>
        /^hp_(player|enemy)_(small|medium|high|number)$/.test(n) ||
        /^hp_shield_(player|enemy)_(medium|number)$/.test(n),
      );
      const textIds = [
        ...new Set(
          unitNames.flatMap((n) =>
            data.clips[n].frames[0].flatMap((p) =>
              p.text !== undefined ? [p.text] : [],
            ),
          ),
        ),
      ];
      const drawLevel = (id: number, index: number, label: string, shape: number) => {
        const s = data.texts[id],
          pad = 3,
          [l, t, r, b] = s.bounds,
          left = l - pad,
          top = t - pad,
          width = r - l + pad * 2,
          height = b - t + pad * 2;
        // Each label is 22 × 25 including padding. Two rows fit below the bars.
        const x = (index % 20) * 25,
          y = data.atlas.textY + Math.floor(index / 20) * 32;
        ctx.save();
        ctx.translate(x - left, y - top);
        ctx.font = `${s.size}px "Supercell Magic"`;
        ctx.textBaseline = "top";
        const align = s.align & 3;
        ctx.textAlign = align === 2 ? "center" : align === 1 ? "right" : "left";
        ctx.lineJoin = "round";
        ctx.lineWidth = Math.max(2, s.size / 18);
        ctx.strokeStyle = rgba(s.outlineColor);
        ctx.fillStyle = rgba(s.color);
        const textX = align === 2 ? (l + r) / 2 : align === 1 ? r : l;
        if (s.outlined) ctx.strokeText(label, textX, t);
        ctx.fillText(label, textX, t);
        ctx.restore();
        shapes[shape] = [
          {
            sheet: 0,
            xy: [
              [left, top],
              [left + width, top],
              [left + width, top + height],
              [left, top + height],
            ],
            uv: [
              [x / data.atlas.width, y / data.atlas.height],
              [(x + width) / data.atlas.width, y / data.atlas.height],
              [
                (x + width) / data.atlas.width,
                (y + height) / data.atlas.height,
              ],
              [x / data.atlas.width, (y + height) / data.atlas.height],
            ],
          },
        ];
      };
      textIds.forEach((id, index) => {
        for (let level = 1; level <= 20; level++) {
          drawLevel(id, index + (level - 1) * textIds.length, String(level), level * 10000 + id);
        }
      });
      const frames: SpriteData["frames"] = [],
        clips: SpriteData["clips"] = {};
      for (const name of unitNames) {
        const indexes: number[] = [];
        for (let i = 0; i < (data.bars[name] ? 100 : 1); i++) {
          indexes.push(frames.length);
          frames.push(
            healthParts(data, name, 1 - i / 99).map((p) => ({
              shape: p.text !== undefined ? Number(baseLevel) * 10000 + p.text : p.shape!,
              matrix: p.matrix,
              color: p.color,
            })),
          );
        }
        clips[name] = { fps: 30, frames: indexes, source: name };
      }
      const texture = new T.CanvasTexture(canvas);
      texture.colorSpace = T.SRGBColorSpace;
      texture.generateMipmaps = false;
      texture.minFilter = texture.magFilter = T.LinearFilter;
      const material = makeMaterial(texture);
      material.depthTest = false;
      this.asset = {
        data: {
          version: 2,
          textures: [
            {
              file: data.atlas.file,
              width: data.atlas.width,
              height: data.atlas.height,
            },
          ],
          bounds: [-50, -30, 50, 30],
          anchor: [0, 0],
          shapes,
          clips,
          frames,
        },
        textures: [texture],
        materials: [material],
        geometry: new Map(),
        scale: 1,
      };
      this.data = data;
    } catch (error) {
      console.warn("Native health unavailable; retaining fallback bars", error);
    }
  }
  get loaded() {
    return this.data ? Object.keys(this.data.clips).length : 0;
  }
  private frameFor(state: ReturnType<typeof healthSelection>, e: Entity) {
    const { clips, frames } = this.asset!.data;
    const clip = clips[state.name];
    const frame = clip.frames[Math.min(state.fill, clip.frames.length - 1)];
    const level = e.battleLevel === undefined
      ? Number(e.mirrorBoost ? copiedLevel : baseLevel)
      : e.battleLevel + Number(!!e.mirrorBoost);
    if (level === Number(baseLevel)) return frame;
    // Share bar polygons. Only allocate variants for fills seen in play.
    let variants = this.levelFrames.get(level);
    if (!variants) this.levelFrames.set(level, variants = []);
    const offset = (level - Number(baseLevel)) * 10000;
    return variants[frame] ??= frames.push(frames[frame].map(part =>
      part.shape < 10000 ? part : { ...part, shape: part.shape + offset },
    )) - 1;
  }
  make(e: Entity): HealthSprite | null {
    if (!this.asset || !this.data) return null;
    const frame = this.frameFor(healthSelection(this.data, e), e);
    const mesh = new T.Mesh(
      spriteGeometry(this.asset, frame),
      this.asset.materials,
    );
    mesh.renderOrder = 4;
    return { mesh, frame };
  }
  update(
    sprite: HealthSprite,
    e: Entity,
    camera: T.Camera,
    position: T.Vector3,
    pixelsToWorld: number,
    camRot?: ArrayLike<number>,
    nextWorldVersion?: () => number,
  ) {
    const shield = e.shield ?? 0;
    const maxShield = e.maxShield ?? 0;
    const exposed = !e.burrow || e.burrow.exposure > 0;
    const young = e.age < 2.5;
    if (
      sprite.lastVisible !== undefined &&
      sprite.lastHp === e.hp &&
      sprite.lastMaxHp === e.maxHp &&
      sprite.lastShield === shield &&
      sprite.lastMaxShield === maxShield &&
      sprite.lastExposed === exposed &&
      sprite.lastYoung === young
    ) {
      if (!sprite.lastVisible) return;
      this.syncTransform(sprite, camera, position, pixelsToWorld, camRot, nextWorldVersion);
      return;
    }
    const state = healthSelection(this.data!, e);
    sprite.lastHp = e.hp;
    sprite.lastMaxHp = e.maxHp;
    sprite.lastShield = shield;
    sprite.lastMaxShield = maxShield;
    sprite.lastExposed = exposed;
    sprite.lastYoung = young;
    sprite.lastVisible = state.visible;
    sprite.mesh.visible = state.visible;
    if (!state.visible) return;
    const frame = this.frameFor(state, e);
    if (frame !== sprite.frame) {
      sprite.mesh.geometry = spriteGeometry(this.asset!, frame);
      sprite.frame = frame;
    }
    this.syncTransform(sprite, camera, position, pixelsToWorld, camRot, nextWorldVersion);
    const hp = Math.ceil(e.hp);
    const existing = sprite.mesh.userData.health;
    if (existing) {
      existing.name = state.name;
      existing.frame = state.frame;
      existing.fill = state.fill;
      existing.visible = state.visible;
      existing.hp = hp;
      existing.maxHp = e.maxHp;
    } else {
      sprite.mesh.userData.health = {
        name: state.name,
        frame: state.frame,
        fill: state.fill,
        visible: state.visible,
        hp,
        maxHp: e.maxHp,
      };
    }
  }
  private syncTransform(
    sprite: HealthSprite,
    camera: T.Camera,
    position: T.Vector3,
    pixelsToWorld: number,
    camRot?: ArrayLike<number>,
    nextWorldVersion?: () => number,
  ) {
    const scale = pixelsToWorld * 0.7;
    const px = position.x,
      py = position.y,
      pz = position.z;
    if (
      sprite.lastPosX === px &&
      sprite.lastPosY === py &&
      sprite.lastPosZ === pz &&
      sprite.lastScale === scale
    )
      return;
    sprite.lastPosX = px;
    sprite.lastPosY = py;
    sprite.lastPosZ = pz;
    sprite.lastScale = scale;
    const mesh = sprite.mesh;
    mesh.position.set(px, py, pz);
    const q = mesh.quaternion;
    const cq = camera.quaternion;
    if (q.x !== cq.x || q.y !== cq.y || q.z !== cq.z || q.w !== cq.w)
      q.copy(cq);
    mesh.scale.setScalar(scale);
    if (camRot) {
      mesh.matrixAutoUpdate = false;
      mesh.matrixWorldAutoUpdate = false;
      const m = mesh.matrixWorld.elements;
      m[0] = camRot[0] * scale;
      m[1] = camRot[1] * scale;
      m[2] = camRot[2] * scale;
      m[3] = 0;
      m[4] = camRot[4] * scale;
      m[5] = camRot[5] * scale;
      m[6] = camRot[6] * scale;
      m[7] = 0;
      m[8] = camRot[8] * scale;
      m[9] = camRot[9] * scale;
      m[10] = camRot[10] * scale;
      m[11] = 0;
      m[12] = px;
      m[13] = py;
      m[14] = pz;
      m[15] = 1;
      if (nextWorldVersion) mesh.userData.worldVersion = nextWorldVersion();
    }
  }
  tower(host: HTMLElement, e: Entity) {
    if (!this.data) return false;
    const activation = e.activation ?? 0;
    const level = String(e.battleLevel ?? baseLevel);
    const shield = e.shield ?? 0;
    const maxShield = e.maxShield ?? 0;
    const king = !!e.king;
    let cached = this.towerCache.get(host);
    if (
      cached &&
      host.dataset.healthLevel === level &&
      cached.hp === e.hp &&
      cached.maxHp === e.maxHp &&
      cached.active === e.active &&
      cached.activation === activation &&
      cached.king === king &&
      cached.team === e.team &&
      cached.shield === shield &&
      cached.maxShield === maxShield
    )
      return true;
    const state = healthSelection(this.data, e),
      hpCeil = Math.ceil(e.hp),
      signature = `${level}:${state.name}:${state.frame}:${state.fill}:${hpCeil}`;
    if (cached) {
      cached.hp = e.hp;
      cached.maxHp = e.maxHp;
      cached.active = e.active;
      cached.activation = activation;
      cached.king = king;
      cached.team = e.team;
      cached.shield = shield;
      cached.maxShield = maxShield;
      if (cached.signature === signature) return true;
    }
    let art = cached?.art ?? host.querySelector<HTMLElement>(".native-health-art");
    if (!art) {
      art = document.createElement("div");
      art.className = "native-health-art";
      art.setAttribute("aria-hidden", "true");
      host.append(art);
    }
    const hpStr = String(hpCeil);
    const prefix = cached?.prefix ?? `health-tower-${++this.serial}`;
    renderRetainedNativeFrame(
      art,
      healthView(this.data, state.name, e.hp / e.maxHp, state.frame),
      "display",
      0,
      { level, "hpNumber/txt": hpStr },
      {
        path: `${import.meta.env.BASE_URL}assets/ui/health`,
        viewBox: healthBox(state.name),
        prefix,
      },
    );
    if (!cached) {
      host.classList.add("native-health-ready");
      host.setAttribute("role", "meter");
      host.setAttribute("aria-valuemin", "0");
    }
    host.classList.toggle("king-health", king);
    host.dataset.healthLevel = level;
    host.dataset.healthFrame = String(state.frame);
    host.dataset.healthFill = String(state.fill);
    host.dataset.healthKind = king ? "king" : "princess";
    host.setAttribute(
      "aria-label",
      `${e.team === "blue" ? "Blue" : "Red"} ${king ? "King" : e.towerTroop ? towers[e.towerTroop].name : "Princess"} Tower hitpoints`,
    );
    host.setAttribute("aria-valuemax", String(e.maxHp));
    host.setAttribute("aria-valuenow", hpStr);
    if (cached) {
      cached.signature = signature;
      cached.art = art;
    } else {
      this.towerCache.set(host, {
        hp: e.hp,
        maxHp: e.maxHp,
        active: e.active,
        activation,
        king,
        team: e.team,
        shield,
        maxShield,
        signature,
        prefix,
        art,
      });
    }
    return true;
  }
  destroy() {
    this.disposed = true;
    this.asset?.geometry.forEach((g) => g.dispose());
    this.asset?.materials.forEach((m) => m.dispose());
    this.asset?.textures.forEach((t) => t.dispose());
    this.asset = null;
    this.data = null;
  }
}
