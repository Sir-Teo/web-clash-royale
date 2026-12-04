import * as T from "three";
import { Battle, entityVisualHeight } from "../game/battle-core";
import { LEVEL_DURATION_RULES } from "../game/combat";
import { deploymentYBounds } from "../game/placement-bounds";
import type { Entity, Point, Team } from "../game/engine";
import { CARD_MAP } from "../game/cards";
import { placementTerritory } from "./placement-territory";
import type { CardId } from "../game/cards";
import {
  box,
  cylinder,
  sphere,
  mat,
  towerModel,
  troopModel,
  buildingModel,
  teamColor,
  batchGeometry,
  batchSceneryColors,
} from "./models";
import type { Model } from "./models";
import { SpriteLibrary, effectMaterials } from "./sprites";
import { SpriteBatcher } from "./sprite-batcher";
import { GroundBatcher } from "./ground-batcher";
import { LegacyParticles } from "./legacy-particles";
import type { AnimatedSprite } from "./sprites";
import { EffectLibrary } from "./effects";
import type { EffectSprite } from "./effects";
import {
  makeProjectile,
  rocketFlightPoint,
  logFlightPoint,
  curvedFlightPoint,
  executionerFlightPoint,
  executionerFlightSeconds,
  updateProjectile,
} from "./projectiles";
import type { ProjectileVisual } from "./projectiles";
import { DeploymentPreview } from "./deployment";
import { BlindSpotIndicator } from "./blind-spot";
import { placementRanges } from "./placement-ranges";
import { BuildingLibrary } from "./buildings";
import type { BuildingSprite } from "./buildings";
import { destroyedTowerSites, towerSites } from "../game/arena-layout";
import {
  DestructionEffects,
  continuousEffect,
  deathEffect,
  impactEffect,
  movementEffect,
  particleMaterial,
} from "./destruction";
import { NativeDeploymentEffects } from "./deployment-effects";
import { NativeLaunchEffects } from "./launch-effects";
import { NativeMovementEffects } from "./movement-effects";
import { NativeContinuousEffects } from "./continuous-effects";
import type { MovementBurst } from "./movement-effects";
import { hogJumpHeight, NativeHogLandings } from "./hog-jump";
import { NativeChargeMarkers } from "./charge-marker";
import { NativeChargeFilter } from "./charge-filter";
import { NativeDeployFilter } from "./deploy-filter";
import { NativeBatWiggle } from "./bat-wiggle";
import { NativeBanditFilter } from "./bandit-filter";
import { NativeBanditTrail } from "./bandit-trail";
import { NativeColdFilter, NativeColdStructures } from "./cold-filter";
import { NativeInfernoBeams } from "./inferno-beam";
import { NativeMinerTrails } from "./miner-trails";
import { NativePoisonFilter } from "./poison-filter";
import { NativeRageFilter } from "./rage-filter";
import { NativeCloneFilter } from "./clone-filter";
import type { ColdStructurePart } from "./cold-filter";
import { SpriteFilterStack, filteredSpriteMaterials } from "./sprite-filter";
import { NativeSpellAreas } from "./spell-areas";
import { arrowOffsets } from "./arrow-volley";
import { CrownEffects } from "./crowns";
import { HealthLibrary, type HealthSprite } from "./health";
import { NativeScreenShake } from "./screen-shake";
import { RenderQuality } from "./quality";
import { limitTexture } from "./texture";
import { WebGLRenderer } from "./webgl";
import sceneryArtwork from "./scenery-assets.json";
interface Visual {
  object: T.Group;
  model?: Model;
  sprite?: AnimatedSprite;
  shadow?: T.Mesh;
  ring?: T.Mesh;
  archer?: AnimatedSprite;
  building?: BuildingSprite;
  art?: T.Mesh;
  label?: HTMLDivElement;
  labelTransform?: string;
  labelProjVersion?: number;
  labelX?: number;
  labelY?: number;
  labelNative?: boolean;
  health?: T.Group;
  healthFill?: T.Mesh;
  nativeHealth?: HealthSprite;
}
export class Arena {
  private readonly quality = new RenderQuality(
    matchMedia("(pointer: coarse)").matches,
    window.devicePixelRatio,
  );
  readonly renderer: T.WebGLRenderer;
  readonly scene = new T.Scene();
  readonly camera: T.OrthographicCamera;
  private root = new T.Group();
  private units = new Map<number, Visual>();
  private entityById = new Map<number, Entity>();
  private spriteBatcher = new SpriteBatcher(this.scene);
  private groundBatcher = new GroundBatcher(this.scene);
  private shadowGeometry = new T.CircleGeometry(1, 16);
  private ringGeometry = new T.RingGeometry(1.1, 1.35, 24);
  private shadowMaterial = new T.MeshBasicMaterial({
    color: 0x173721, transparent: true, opacity: 0.22, depthWrite: false,
  });
  private ringMaterials: Record<Team, T.MeshBasicMaterial> = {
    blue: new T.MeshBasicMaterial({
      color: teamColor("blue"), transparent: true, opacity: 0.8,
      depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
    }),
    red: new T.MeshBasicMaterial({
      color: teamColor("red"), transparent: true, opacity: 0.8,
      depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
    }),
  };
  private shots = new Map<number, ProjectileVisual>();
  private trailCycles = new Map<number, number>();
  private effects = new EffectLibrary(this.quality.textureLimit);
  private buildings = new BuildingLibrary(this.quality.textureLimit);
  private health = new HealthLibrary(this.quality.mobile ? 2 : 4);
  private healthPosition = new T.Vector3();
  private scratchVec = new T.Vector3();
  private scratchVec2 = new T.Vector3();
  private scratchVec2D = new T.Vector2();
  private scratchQuat = new T.Quaternion();
  private motionVec = { x: 0, y: 0 };
  private fallbackModelCount = 0;
  private projectionVersion = 0;
  private pixelsToWorld = 1;
  private ruinKeys = new Set<string>();
  private liveShots = new Set<number>();
  private liveProjectiles = new Set<number>();
  private lastFlagTime = Number.NaN;
  private readonly getUnitSprite = (id: number) => this.units.get(id)?.sprite;
  private readonly getColdStructureParts = (id: number) =>
    this.coldStructureParts(id);
  private shake = new NativeScreenShake();
  private readonly reducedMotion = matchMedia(
    "(prefers-reduced-motion: reduce)",
  );
  private destruction = new DestructionEffects(this.scene, this.effects);
  private deploymentEffects = new NativeDeploymentEffects();
  private launchEffects = new NativeLaunchEffects();
  private movementEffects = new NativeMovementEffects();
  private continuousEffects = new NativeContinuousEffects();
  private chargeMarkers: NativeChargeMarkers;
  private spriteFilters = new SpriteFilterStack();
  private chargeFilter = new NativeChargeFilter(this.spriteFilters);
  private deployFilter = new NativeDeployFilter(this.spriteFilters);
  private batWiggle = new NativeBatWiggle(this.spriteFilters);
  private banditFilter = new NativeBanditFilter(this.spriteFilters);
  private banditTrail = new NativeBanditTrail(this.scene);
  private cloneFilter = new NativeCloneFilter(this.spriteFilters);
  private coldFilter = new NativeColdFilter(this.spriteFilters);
  private poisonFilter = new NativePoisonFilter(this.spriteFilters);
  private rageFilter = new NativeRageFilter(this.spriteFilters);
  private coldStructures = new NativeColdStructures();
  private infernoBeams = new NativeInfernoBeams(this.scene, this.effects);
  private minerTrails = new NativeMinerTrails(this.scene, this.effects);
  private spellAreas = new NativeSpellAreas(this.scene, this.effects);
  private hogLandings = new NativeHogLandings();
  private crowns = new CrownEffects(this.scene, this.effects);
  private rubble = new Map<string, T.Mesh>();
  private impacts: { sprite: EffectSprite; start: number; life: number }[] = [];
  private particles = new LegacyParticles(this.scene);
  private waterWaves: T.InstancedMesh | null = null;
  private grassMesh: T.InstancedMesh | null = null;
  private prewarmMaterials: T.Material[] = [];
  private wavePositions = new Float32Array(20);
  private waveOpacities = new Float32Array(20);
  private waveMatrix = new T.Matrix4();
  private lastWaveTime = Number.NaN;
  private flags: T.Mesh[] = [];
  private scratchVec3 = new T.Vector3();
  private scratchVec4 = new T.Vector3();
  private observer: ResizeObserver;
  private ray = new T.Raycaster();
  private floor = new T.Plane(new T.Vector3(0, 1, 0), 0);
  private cursor = new T.Group();
  private rangeRing: T.Mesh;
  private blindSpot = new BlindSpotIndicator();
  private block = new T.Group();
  private blockedLanes: T.Mesh[] = [];
  private riverBlock: T.Mesh;
  private deployment: DeploymentPreview;
  private placementFeedback: HTMLDivElement;
  private placementFeedbackX = NaN;
  private placementFeedbackY = NaN;
  private placement: {
    card: CardId;
    point: Point | null;
    valid: boolean;
    reason: string;
  } | null = null;
  private lastEvent = 0;
  private battle: Battle | null = null;
  private width = 1;
  private height = 1;
  private labels: HTMLDivElement;
  private destroyed = false;
  private sprites = new SpriteLibrary(this.quality.textureLimit);
  private towerArt = new Map<
    string,
    { texture: T.Texture; aspect: number; anchor: [number, number] }
  >();
  private contextLost = false;
  private restoringContext = false;
  private frameRequested = true;
  private loadingAssets = true;
  private lastReducedMotion = this.reducedMotion.matches;
  onFrameRequested: () => void = () => {};
  onContextLost: () => void = () => {};
  onContextRestored: () => void = () => {};
  onCharge: (burst: MovementBurst) => void = () => {};
  crownTarget: (team: Team) => Point | null = () => null;
  constructor(
    readonly host: HTMLElement,
    options: { batchScenery?: boolean } = {},
  ) {
    this.shadowGeometry.userData.shared = true;
    this.ringGeometry.userData.shared = true;
    this.renderer = new WebGLRenderer({
      // Keep multisampling for stable WebKit coverage when repainting paused scenes.
      // The phone pixel-ratio budget bounds its cost.
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    // Skip synchronous getProgramInfoLog/getShaderInfoLog validation stalls on
    // mid-battle shader compiles; shader syntax is covered by tests.
    this.renderer.debug.checkShaderErrors = false;
    this.renderer.setPixelRatio(this.quality.maximumRatio);
    this.renderer.shadowMap.enabled = !this.quality.mobile;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    // The diorama is static. Troops and effects use their own ground shadows,
    // so rebuilding the 2048px sun map on every frame only stalls the GPU.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.domElement.setAttribute(
      "aria-label",
      "Goblin Stadium arena preview.",
    );
    this.renderer.domElement.setAttribute("role", "img");
    this.renderer.domElement.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.restoringContext = false;
      this.onContextLost();
    });
    this.renderer.domElement.addEventListener("webglcontextrestored", () => {
      this.contextLost = false;
      this.restoringContext = true;
      this.renderer.shadowMap.needsUpdate = true;
      if (!this.loadingAssets) this.prewarmShaders(true);
      this.requestFrame();
    });
    host.append(this.renderer.domElement);
    this.labels = document.createElement("div");
    this.labels.className = "tower-labels";
    host.append(this.labels);
    this.chargeMarkers = new NativeChargeMarkers(host, (x, y, height) =>
      this.screen(x, y, height),
    );
    this.placementFeedback = document.createElement("div");
    this.placementFeedback.className = "placement-feedback hidden";
    this.placementFeedback.setAttribute("role", "status");
    this.placementFeedback.setAttribute("aria-live", "polite");
    this.placementFeedback.setAttribute("aria-atomic", "true");
    host.append(this.placementFeedback);
    this.deployment = new DeploymentPreview(this.sprites, (id) =>
      this.previewBuilding(id),
    );
    this.scene.add(this.deployment.object);
    this.camera = new T.OrthographicCamera(-12, 12, 18, -18, 0.1, 160);
    this.camera.position.set(0, 40, 29);
    this.camera.lookAt(0, 0, 0);
    this.scene.add(new T.HemisphereLight(0xe0f4ff, 0x597846, 1.5));
    const sun = new T.DirectionalLight(0xffedce, 2.3);
    sun.position.set(-15, 28, 12);
    sun.castShadow = !this.quality.mobile;
    sun.shadow.mapSize.set(
      this.quality.mobile ? 512 : 2048,
      this.quality.mobile ? 512 : 2048,
    );
    sun.shadow.camera.left = -22;
    sun.shadow.camera.right = 22;
    sun.shadow.camera.top = 25;
    sun.shadow.camera.bottom = -25;
    sun.shadow.normalBias = 0.04;
    sun.shadow.bias = -0.0002;
    this.scene.add(sun);
    this.scene.add(this.root);
    this.buildArena(options.batchScenery !== false);
    this.rangeRing = new T.Mesh(
      new T.RingGeometry(1, 1.08, 64),
      new T.MeshBasicMaterial({
        color: 0x8bffcc,
        transparent: true,
        opacity: 0.85,
        side: T.DoubleSide,
        forceSinglePass: true,
        depthWrite: false,
      }),
    );
    this.rangeRing.rotation.x = -Math.PI / 2;
    this.rangeRing.position.y = 0.09;
    this.cursor.add(this.rangeRing);
    this.cursor.add(this.blindSpot.object);
    const center = new T.Mesh(
      new T.CircleGeometry(0.1, 16),
      new T.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.8,
      }),
    );
    center.rotation.x = -Math.PI / 2;
    center.position.y = 0.1;
    this.cursor.add(center);
    this.cursor.visible = false;
    this.scene.add(this.cursor);
    const illegalMaterial = new T.MeshBasicMaterial({
      color: 0xee3848,
      transparent: true,
      opacity: 0.15,
      depthWrite: false,
    });
    for (let lane = 0; lane < 2; lane++) {
      const overlay = new T.Mesh(new T.PlaneGeometry(9, 1), illegalMaterial);
      overlay.rotation.x = -Math.PI / 2;
      overlay.position.x = lane === 0 ? -4.5 : 4.5;
      overlay.position.y = 0.21;
      this.blockedLanes.push(overlay);
      this.block.add(overlay);
    }
    this.riverBlock = new T.Mesh(new T.PlaneGeometry(18, 3), illegalMaterial);
    this.riverBlock.rotation.x = -Math.PI / 2;
    this.riverBlock.position.set(0, 0.22, 0);
    this.block.add(this.riverBlock);
    this.block.visible = false;
    this.scene.add(this.block);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
    void Promise.all([
      this.sprites.load(),
      this.effects.load(),
      this.buildings.load(),
      this.health.load(),
      this.loadArtwork(),
    ]).then(() => {
      this.loadingAssets = false;
      if (!this.destroyed) {
        this.prewarmShaders();
        if (this.battle) this.setBattle(this.battle);
      }
    });
  }
  private prewarmShaders(force = false) {
    if (this.destroyed || this.contextLost) return;
    if (!force && this.prewarmMaterials.length > 0) return;
    if (force && this.prewarmMaterials.length > 0) {
      for (let i = 0; i < this.prewarmMaterials.length; i++)
        this.prewarmMaterials[i].dispose();
      this.prewarmMaterials.length = 0;
    }
    try {
      const spriteAsset = this.sprites.assets.values().next().value;
      const effectAsset = this.effects.asset;
      if (!spriteAsset && !effectAsset) return;
      const warmupScene = new T.Scene();
      const tempDisposables: { dispose(): void }[] = [];
      const verts = new Float32Array(36);
      const buffer = new T.InterleavedBuffer(verts, 12);
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.InterleavedBufferAttribute(buffer, 3, 0));
      geo.setAttribute("uv", new T.InterleavedBufferAttribute(buffer, 2, 3));
      geo.setAttribute("scMultiply", new T.InterleavedBufferAttribute(buffer, 4, 5));
      geo.setAttribute("scAdd", new T.InterleavedBufferAttribute(buffer, 3, 9));
      geo.setAttribute(
        "particleOpacity",
        new T.InstancedBufferAttribute(new Float32Array([1]), 1),
      );
      geo.setIndex([0, 1, 2]);
      tempDisposables.push(geo);

      if (spriteAsset && spriteAsset.materials.length > 0) {
        const baseMat = spriteAsset.materials[0];
        warmupScene.add(new T.Mesh(geo, baseMat));
        const instSprite = new T.InstancedMesh(geo, baseMat, 1);
        warmupScene.add(instSprite);
        tempDisposables.push(instSprite);
        const filtered = filteredSpriteMaterials([baseMat], {
          add: new T.Vector3(),
          multiply: new T.Vector4(1, 1, 1, 1),
        });
        warmupScene.add(new T.Mesh(geo, filtered[0]));
        this.prewarmMaterials.push(filtered[0]);
      }
      if (effectAsset && effectAsset.textures.length > 0) {
        const texCount = effectAsset.textures.length;
        for (let b = 0; b < 4; b++) {
          const mat = effectAsset.materials[b * texCount];
          if (mat) warmupScene.add(new T.Mesh(geo, mat));
        }
        const particleMats = effectMaterials([effectAsset.textures[0]], (t) =>
          particleMaterial(t, false),
        );
        for (let i = 0; i < particleMats.length; i++) {
          const instParticle = new T.InstancedMesh(geo, particleMats[i], 1);
          warmupScene.add(instParticle);
          tempDisposables.push(instParticle);
          this.prewarmMaterials.push(particleMats[i]);
        }
      }
      const instShadow = new T.InstancedMesh(
        this.shadowGeometry,
        this.shadowMaterial,
        1,
      );
      const instRing = new T.InstancedMesh(
        this.ringGeometry,
        this.ringMaterials.blue,
        1,
      );
      warmupScene.add(instShadow, instRing);
      tempDisposables.push(instShadow, instRing);
      this.renderer.compile(warmupScene, this.camera, this.scene);
      for (let i = 0; i < tempDisposables.length; i++)
        tempDisposables[i].dispose();
    } catch {
      /* Shader prewarming is best-effort; fallback to lazy compilation. */
    }
  }
  private async loadArtwork() {
    const loader = new T.TextureLoader();
    await Promise.all([
      this.loadArenaFloor(loader),
      this.loadSceneryBillboards(loader),
      this.loadFallbackArtwork(loader),
    ]);
  }
  private async loadSceneryTexture(loader: T.TextureLoader, file: string) {
    let texture: T.Texture;
    try {
      texture = await loader.loadAsync(
        `${import.meta.env.BASE_URL}assets/scenery/${file}`,
      );
    } catch (error) {
      console.warn(`Missing scenery artwork ${file}`, error);
      return null;
    }
    if (this.destroyed) {
      texture.dispose();
      return null;
    }
    limitTexture(texture, this.quality.textureLimit);
    texture.colorSpace = T.SRGBColorSpace;
    return texture;
  }
  private async loadFallbackArtwork(loader: T.TextureLoader) {
    await Promise.all(
      Object.entries(sceneryArtwork.fallbacks).map(async ([name, anchorY]) => {
        const texture = await this.loadSceneryTexture(loader, `${name}.png`);
        if (!texture) return;
        const aspect = texture.image.width / texture.image.height;
        this.towerArt.set(name, {
          texture,
          aspect,
          anchor: [0.5, anchorY],
        });
      }),
    );
  }
  private async loadArenaFloor(loader: T.TextureLoader) {
    const texture = await this.loadSceneryTexture(loader, sceneryArtwork.floor);
    if (!texture) return;
    texture.anisotropy = Math.min(
      this.quality.mobile ? 2 : 8,
      this.renderer.capabilities.getMaxAnisotropy(),
    );
    const floor = new T.Mesh(
      new T.PlaneGeometry(18, 32),
      new T.MeshBasicMaterial({ map: texture, toneMapped: false }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.16;
    floor.updateMatrix();
    floor.matrixAutoUpdate = false;
    floor.matrixWorldAutoUpdate = false;
    this.root.add(floor);
    floor.updateMatrixWorld(true);
    if (this.grassMesh) this.grassMesh.visible = false;
    this.requestFrame();
  }
  private async loadSceneryBillboards(loader: T.TextureLoader) {
    let layout: {
      file: string;
      width: number;
      height: number;
      anchor: [number, number];
      positions: { x: number; y: number }[];
    }[];
    try {
      const response = await fetch(
        `${import.meta.env.BASE_URL}assets/scenery/${sceneryArtwork.layout}`,
      );
      if (!response.ok)
        throw new Error(`Missing scenery layout (${response.status})`);
      layout = await response.json();
      if (!Array.isArray(layout)) throw new Error("Invalid scenery layout");
    } catch (error) {
      console.warn("Using fallback arena scenery", error);
      return;
    }
    if (this.destroyed) return;
    await Promise.all(
      layout.map(async (item) => {
        const texture = await this.loadSceneryTexture(loader, item.file);
        if (!texture) return;
        const material = new T.MeshBasicMaterial({
          map: texture,
          transparent: true,
          alphaTest: 0.06,
          depthWrite: false,
          toneMapped: false,
          side: T.DoubleSide,
          forceSinglePass: true,
        });
        const geometry = new T.PlaneGeometry(item.width, item.height);
        geometry.translate(
          (0.5 - item.anchor[0]) * item.width,
          (0.5 - item.anchor[1]) * item.height,
          0,
        );
        const mesh = new T.InstancedMesh(
          geometry,
          material,
          item.positions.length,
        );
        mesh.instanceMatrix.setUsage(T.StaticDrawUsage);
        const matrix = new T.Matrix4();
        const position = new T.Vector3();
        const scale = new T.Vector3(1, 1, 1);
        for (let i = 0; i < item.positions.length; i++) {
          const point = item.positions[i];
          position.set(point.x - 9, 0.15, point.y - 16);
          matrix.compose(position, this.camera.quaternion, scale);
          mesh.setMatrixAt(i, matrix);
        }
        mesh.computeBoundingSphere();
        mesh.updateMatrix();
        mesh.matrixAutoUpdate = false;
        mesh.matrixWorldAutoUpdate = false;
        this.scene.add(mesh);
        mesh.updateMatrixWorld(true);
        this.requestFrame();
      }),
    );
  }
  private buildArena(batchScenery: boolean) {
    const r = this.root;
    box(r, 0, -1.15, 0, 22.6, 1.8, 35.6, 0x35484c);
    box(r, 0, -0.42, 0, 22, 0.5, 35, 0x6a8074);
    box(r, 0, -0.1, 0, 20.8, 0.35, 34.1, 0x9da28d);
    const tileGeo = new T.BoxGeometry(0.99, 0.09, 0.99),
      tileMat = mat(0xffffff);
    const grass = new T.InstancedMesh(tileGeo, tileMat, 18 * 32);
    grass.receiveShadow = true;
    this.grassMesh = grass;
    const m = new T.Matrix4(),
      col = new T.Color();
    let n = 0;
    for (let x = 0; x < 18; x++)
      for (let z = 0; z < 32; z++) {
        m.makeTranslation(x - 8.5, 0.02, z - 15.5);
        grass.setMatrixAt(n, m);
        col.setHex((x + z) % 2 === 0 ? 0x86b954 : 0x7aaf4a);
        if (z === 14 || z === 15 || z === 16) col.setHex(0x779948);
        grass.setColorAt(n++, col);
      }
    r.add(grass);
    for (const x of [-5, 5])
      for (const z of [-9.4, 9.4]) {
        const path = box(r, x, 0.085, z, 2.6, 0.035, 10.8, 0xa6b77b);
        path.receiveShadow = true;
        for (let k = 0; k < 8; k++) {
          const stone = box(
            r,
            x + Math.sin(k * 3.1) * 0.32,
            0.12,
            z - 4.5 + k * 1.25,
            0.8,
            0.05,
            0.75,
            0xbac394,
          );
          stone.rotation.y = k * 0.7;
        }
      }
    const water = new T.Mesh(
      new T.PlaneGeometry(20.7, 2.85),
      new T.MeshStandardMaterial({
        color: 0x42c0d4,
        roughness: 0.22,
        metalness: 0.15,
        transparent: true,
        opacity: 0.95,
      }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, 0.1, 0);
    water.receiveShadow = true;
    r.add(water);
    const waveGeometry = new T.PlaneGeometry(1, 0.055);
    waveGeometry.rotateX(-Math.PI / 2);
    waveGeometry.setAttribute(
      "instanceOpacity",
      new T.InstancedBufferAttribute(this.waveOpacities, 1),
    );
    const waveMaterial = new T.MeshBasicMaterial({
      color: 0xbcf1e5,
      transparent: true,
      opacity: 1,
      depthWrite: false,
    });
    waveMaterial.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float instanceOpacity;\nvarying float vInstanceOpacity;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvInstanceOpacity = instanceOpacity;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vInstanceOpacity;")
        .replace("#include <alphamap_fragment>", "#include <alphamap_fragment>\ndiffuseColor.a *= vInstanceOpacity;");
    };
    this.waterWaves = new T.InstancedMesh(waveGeometry, waveMaterial, 20);
    for (let i = 0; i < 20; i++) this.wavePositions[i] = -10 + i * 1.1;
    this.updateWaterWaves(0, 0);
    r.add(this.waterWaves);
    for (const z of [-1.6, 1.6])
      for (let x = -9.5; x <= 9.5; x += 1) {
        if (Math.abs(x + 5) < 1.2 || Math.abs(x - 5) < 1.2) continue;
        box(r, x, 0.12, z, 0.96, 0.27, 0.36, 0xc2c4a1);
      }
    for (const x of [-5, 5]) {
      for (let i = 0; i < 9; i++)
        box(
          r,
          x,
          0.19,
          -1.6 + i * 0.4,
          2.5,
          0.25,
          0.37,
          i % 2 ? 0xb98c52 : 0xc89b60,
        );
      for (const dx of [-1.2, 1.2]) {
        box(r, x + dx, 0.17, 0, 0.16, 0.37, 3.7, 0x8f673f);
        for (const z of [-1.7, 1.7])
          cylinder(r, x + dx, 0.45, z, 0.13, 0.85, 0xa67a48);
      }
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 34; i++) {
        const z = i - 16.5;
        box(r, s * 9.55, 0.2, z, 0.65, 0.4, 0.96, i % 3 ? 0xb0b8a6 : 0x929f94);
      }
      for (let i = 0; i < 8; i++) {
        const z = -14 + i * 4;
        box(r, s * 10.45, 0.48, z, 0.75, 0.55, 2.6, 0x798c76);
        box(r, s * 10.45, 0.81, z - 0.4, 0.75, 0.12, 1.8, 0xb0ba9a);
      }
      for (const z of [-16.6, 16.6])
        for (let i = 0; i < 20; i++)
          box(r, -9.5 + i, 0.2, z, 0.96, 0.4, 0.65, 0xadb6a2);
    }
    for (const z of [-13, 13])
      for (const s of [-1, 1]) {
        const x = s * 10.4;
        box(r, x, 0.2, z, 0.6, 0.4, 0.6, 0x8c9989);
        cylinder(r, x, 1.6, z, 0.055, 3, 0xdbc18c);
        sphere(r, x, 3.2, z, 0.12, 0xffda68);
        const flag = new T.Mesh(
          new T.PlaneGeometry(1.1, 0.75, 8, 1),
          new T.MeshStandardMaterial({
            color: z < 0 ? 0xdb4b52 : 0x428fda,
            side: T.DoubleSide,
            forceSinglePass: true,
            roughness: 1,
          }),
        );
        flag.position.set(x + s * 0.56, 2.7, z);
        flag.userData.base = new Float32Array(
          flag.geometry.attributes.position.array,
        );
        r.add(flag);
        this.flags.push(flag);
      }
    // Shrubs, flowers and river stones make the arena feel like a little physical diorama.
    for (let i = 0; i < 65; i++) {
      const s = i % 2 ? -1 : 1,
        x = s * (9.9 + (i % 3) * 0.28),
        z = Math.sin(i * 17.3) * 15.7;
      if (Math.abs(z) < 2) continue;
      sphere(
        r,
        x,
        0.14,
        z,
        0.14,
        i % 7 === 0 ? 0xf3d772 : i % 11 === 0 ? 0xe8c8e6 : 0x6b9f43,
        1,
        0.7,
        1,
      );
    }
    for (let i = 0; i < 12; i++) {
      const x = -10.4 + (i % 2) * 20.8,
        z = -1.3 + Math.floor(i / 2) * 0.48;
      sphere(r, x, 0.1, z, 0.3, 0x8a9c8e, 1, 0.55, 0.7);
    }
    if (batchScenery)
      batchSceneryColors(r, [this.waterWaves, ...this.flags]);
    else batchGeometry(r, [this.waterWaves, ...this.flags]);
    r.updateMatrixWorld(true);
    r.matrixAutoUpdate = false;
    r.matrixWorldAutoUpdate = false;
    for (let i = 0; i < r.children.length; i++) {
      const child = r.children[i];
      child.updateMatrix();
      child.matrixAutoUpdate = false;
      child.matrixWorldAutoUpdate = false;
    }
  }
  private updateWaterWaves(dt: number, time: number) {
    if (!this.waterWaves || (dt === 0 && time === this.lastWaveTime)) return;
    this.lastWaveTime = time;
    for (let i = 0; i < 20; i++) {
      let x = this.wavePositions[i] + dt * 0.35;
      if (x > 10) x = -10;
      this.wavePositions[i] = x;
      this.waveMatrix.makeScale(0.35 + (i % 4) * 0.28, 1, 1);
      this.waveMatrix.setPosition(x, 0.13, Math.sin(i * 12));
      this.waterWaves.setMatrixAt(i, this.waveMatrix);
      this.waveOpacities[i] = 0.2 + Math.sin(time * 1.8 + i) * 0.12;
    }
    this.waterWaves.instanceMatrix.needsUpdate = true;
    this.waterWaves.geometry.attributes.instanceOpacity.needsUpdate = true;
  }
  setBattle(battle: Battle) {
    this.requestFrame();
    this.spriteBatcher.clear();
    this.groundBatcher.clear();
    this.entityById.clear();
    this.deploymentEffects.reset(battle.audioEvents);
    this.launchEffects.reset(battle.audioEvents);
    this.movementEffects.reset();
    this.continuousEffects.reset();
    this.chargeMarkers.clear();
    this.chargeFilter.clear();
    this.deployFilter.clear();
    this.batWiggle.clear();
    this.banditFilter.clear();
    this.banditTrail.clear();
    this.cloneFilter.clear();
    this.coldFilter.clear();
    this.poisonFilter.clear();
    this.rageFilter.clear();
    this.coldStructures.clear();
    this.infernoBeams.clear();
    this.minerTrails.clear();
    this.spriteFilters.clear();
    this.spellAreas.clear();
    this.hogLandings.reset();
    this.shake.reset(battle.audioEvents);
    this.camera.clearViewOffset();
    this.destruction.clear();
    this.crowns.clear();
    for (const mesh of this.rubble.values()) this.scene.remove(mesh);
    this.rubble.clear();
    this.showPlacement(null, null);
    this.deployment.clear();
    for (const v of this.units.values()) {
      this.scene.remove(v.object);
      v.label?.remove();
      if (v.nativeHealth) this.scene.remove(v.nativeHealth.mesh);
      this.disposeObject(v.object);
    }
    this.units.clear();
    this.fallbackModelCount = 0;
    this.renderer.shadowMap.needsUpdate = true;
    for (const p of this.shots.values()) {
      this.scene.remove(p.object);
      this.disposeObject(p.object);
    }
    this.shots.clear();
    this.trailCycles.clear();
    for (const impact of this.impacts) this.scene.remove(impact.sprite.mesh);
    this.impacts = [];
    this.particles.clear();
    this.sprites.trimGeometryCache();
    this.battle = battle;
    this.lastEvent = battle.events.at(-1)?.id ?? 0;
  }
  /** Repaint a frozen scene after an external presentation change. */
  requestFrame() {
    this.frameRequested = true;
    this.onFrameRequested();
  }
  get needsFrame() {
    return this.loadingAssets || this.repaintNeeded;
  }
  get repaintNeeded() {
    return (
      this.frameRequested ||
      this.restoringContext ||
      this.lastReducedMotion !== this.reducedMotion.matches
    );
  }
  get loadedAnimations() {
    return this.sprites.assets.size;
  }
  get spriteGeometryCache() {
    return this.sprites.geometryCacheState;
  }
  get shakeState() {
    return {
      ...this.shake.state,
      reduced: this.reducedMotion.matches,
      pixelsPerUnit: this.width / (this.camera.right - this.camera.left) / 30,
    };
  }
  get nativeTowerPrincesses() {
    const asset = this.sprites.assets.get("tower-princess");
    return [...this.units.values()].filter(
      (v) => asset && v.archer?.asset === asset,
    ).length;
  }
  get nativePrincessTowers() {
    return [...this.units.values()].filter((v) => v.building?.princess).length;
  }
  get nativeBombTowerBombers() {
    const asset = this.sprites.assets.get("bomber");
    return [...this.units.values()].filter(
      (v) => v.building?.attached && asset && v.archer?.asset === asset,
    ).length;
  }
  get crownState() {
    return this.crowns.state;
  }
  get effectTime() {
    return this.destruction.time;
  }
  get loadedEffects() {
    return Object.keys(this.effects.asset?.data.clips ?? {}).length;
  }
  get projectileState() {
    return [...this.shots.entries()].map(([id, shot]) => ({
      id,
      visible: shot.object.visible,
      position: shot.object.position.toArray(),
      sprites: shot.sprites.map((sprite) => ({
        name: sprite.name,
        frame: sprite.frame,
      })),
    }));
  }
  get infernoBeamState() {
    return this.infernoBeams.state;
  }
  get minerTrailState() {
    return this.minerTrails.state;
  }
  get darkPrinceState() {
    return this.shieldTroopState("dark-prince", "dark-prince-shield");
  }
  get guardsState() {
    return this.shieldTroopState("guards", "guards-shield");
  }
  private shieldTroopState(card: CardId, shieldArt: "dark-prince-shield" | "guards-shield") {
    return this.battle?.entities.filter((e) => e.card === card).map((e) => {
      const visual = this.units.get(e.id);
      return {
        id: e.id, hp: e.hp, shield: e.shield ?? 0,
        art: visual?.sprite?.asset === this.sprites.assets.get(shieldArt)
          ? "shielded" : "unshielded",
        health: visual?.nativeHealth?.mesh.visible
          ? visual.nativeHealth.mesh.userData.health?.name : null,
      };
    }) ?? [];
  }
  get loadedHealth() {
    return this.health.loaded;
  }
  get healthState() {
    return [...this.units.entries()]
      .filter(([, v]) => v.nativeHealth?.mesh.visible)
      .map(([id, v]) => ({
        id,
        ...v.nativeHealth!.mesh.userData.health,
        x: v.nativeHealth!.mesh.position.x + 9,
        y: v.nativeHealth!.mesh.position.z + 16,
      }));
  }
  get loadedBuildings() {
    return this.buildings.assets.size;
  }
  get particleCount() {
    return this.particles.count + this.destruction.count;
  }
  get destructionState() {
    return {
      rubble: this.rubble.size,
      particles: this.destruction.count,
      ground: this.destruction.groundCount,
      draws: this.destruction.drawCount,
      time: this.destruction.time,
      clips: this.destruction.activeClips,
      tails: this.destruction.tailState,
    };
  }
  get impactSpriteState() {
    return this.impacts.map((impact) => ({
      name: impact.sprite.name,
      frame: impact.sprite.frame,
    }));
  }
  get chargeFilterState() {
    return this.chargeFilter.state;
  }
  get deployFilterState() {
    return this.deployFilter.state;
  }
  get batWiggleState() {
    return this.batWiggle.state;
  }
  get banditFilterState() {
    return this.banditFilter.state;
  }
  get banditTrailState() {
    return this.banditTrail.state;
  }
  get coldFilterState() {
    return this.coldFilter.state;
  }
  get poisonFilterState() {
    return this.poisonFilter.state;
  }
  get rageFilterState() {
    return this.rageFilter.state;
  }
  get rageStructureState() {
    return this.coldStructures.rageState;
  }
  get coldStructureState() {
    return this.coldStructures.state;
  }
  get poisonStructureState() {
    return this.coldStructures.poisonState;
  }

  private coldStructureParts(id: number): ColdStructurePart[] {
    const visual = this.units.get(id);
    if (!visual) return [];
    const parts: ColdStructurePart[] = [];
    const building = visual.building;
    if (building) {
      for (const mesh of [
        building.mesh,
        building.princess?.front,
        building.king?.turret,
        building.king?.front,
      ])
        if (mesh) parts.push({ mesh, originals: building.asset.materials });
    }
    if (visual.archer)
      parts.push({
        mesh: visual.archer.mesh,
        originals: visual.archer.asset.materials,
      });
    return parts;
  }
  get freezeAreaState() {
    return this.spellAreas.state.filter((area) => area.card === "freeze");
  }
  get poisonAreaState() {
    return this.spellAreas.state.filter((area) => area.card === "poison");
  }
  get rageAreaState() {
    return this.spellAreas.state.filter((area) => area.card === "rage");
  }
  get tornadoAreaState() {
    return this.spellAreas.state.filter((area) => area.card === "tornado");
  }
  get graveyardAreaState() {
    return this.spellAreas.state.filter((area) => area.card === "graveyard");
  }
  get cloneFilterState() {
    return this.cloneFilter.state;
  }
  get cloneAreaState() {
    return this.spellAreas.state.filter((area) => area.card === "clone");
  }
  get placementState() {
    return this.placement
      ? {
          ...this.placement,
          point: this.placement.point ? { ...this.placement.point } : null,
          count: this.deployment.object.visible ? this.deployment.count : 0,
          nativeCount: this.deployment.object.visible
            ? this.deployment.nativeCount
            : 0,
          blockedUntil: this.blockedLanes.map((o) => o.scale.y),
          riverBlocked: this.block.visible && this.riverBlock.visible,
          minimumRange: this.blindSpot.radius,
          maximumRange: this.rangeRing.scale.x,
        }
      : null;
  }
  private resize() {
    const { width, height } = this.host.getBoundingClientRect();
    if (!width || !height) return;
    this.width = width;
    this.height = height;
    this.placementFeedback.style.setProperty("--placement-width", `${width}px`);
    this.placementFeedback.style.setProperty("--placement-height", `${height}px`);
    this.renderer.setSize(width, height, false);
    // Three rounds the viewport but floors the canvas size; use the backbuffer bounds.
    this.renderer.setRenderTarget(null);
    const ratio = width / height;
    const h = Math.max(34, 24 / ratio),
      w = h * ratio;
    this.camera.left = -w / 2;
    this.camera.right = w / 2;
    this.camera.top = h / 2;
    this.camera.bottom = -h / 2;
    this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    this.projectionVersion++;
    this.pixelsToWorld = (this.camera.right - this.camera.left) / this.width;
    this.requestFrame();
  }
  adaptResolution(fps: number, active: boolean) {
    const current = this.renderer.getPixelRatio();
    const target = this.quality.sample(fps, active, current);
    if (target !== current) {
      this.renderer.setPixelRatio(target);
      this.renderer.setRenderTarget(null);
    }
  }
  get targetFps() {
    return this.quality.targetFps;
  }
  point(clientX: number, clientY: number): Point | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.scratchVec2D.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      (-(clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.ray.setFromCamera(this.scratchVec2D, this.camera);
    if (!this.ray.ray.intersectPlane(this.floor, this.scratchVec)) return null;
    return { x: this.scratchVec.x + 9, y: this.scratchVec.z + 16 };
  }
  screen(x: number, y: number, height = 0) {
    const v = this.scratchVec.set(x - 9, height, y - 16).project(this.camera);
    return {
      x: ((v.x + 1) / 2) * this.width,
      y: ((-v.y + 1) / 2) * this.height,
    };
  }
  private previewBuilding(id: CardId) {
    const native = this.buildings.make(id, "blue");
    if (native) {
      const group = new T.Group();
      native.mesh.quaternion.copy(this.camera.quaternion);
      group.add(native.mesh);
      return group;
    }
    const art = this.towerArt.get(`${id}-blue`);
    if (!art) return buildingModel(id, "blue");
    const group = new T.Group(),
      width = 2.2,
      height = width / art.aspect;
    const geometry = new T.PlaneGeometry(width, height);
    geometry.translate(0, (0.5 - art.anchor[1]) * height, 0);
    const material = new T.MeshBasicMaterial({
      map: art.texture,
      transparent: true,
      alphaTest: 0.04,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    });
    material.userData.previewOwned = true;
    const mesh = new T.Mesh(geometry, material);
    mesh.userData.billboard = true;
    mesh.quaternion.copy(this.camera.quaternion);
    group.add(mesh);
    return group;
  }
  showPlacement(
    id: CardId | null,
    point: Point | null,
    valid = true,
    reason = "",
  ) {
    // The HUD repeatedly hides an already absent preview while paused.
    if (id || this.placement) this.requestFrame();
    this.placement = id ? { card: id, point, valid, reason } : null;
    this.block.visible = !!id;
    this.riverBlock.visible = placementTerritory(id, true).river;
    this.cursor.visible = !!id && !!point;
    const ranges = id ? placementRanges(id, this.battle?.rulesVersion ?? 0) : { inner: 0, outer: 0 };
    this.blindSpot.show(point ? ranges.inner : 0, valid);
    this.placementFeedback.classList.toggle("hidden", !id || !point);
    this.blockedLanes.forEach((overlay, i) => {
      const lane = i === 0 ? "left" : "right";
      const enemyTower = this.battle?.entities.some(
        (e) =>
          e.team === "red" &&
          e.kind === "tower" &&
          !e.king &&
          e.lane === lane &&
          e.hp > 0,
      );
      const height = placementTerritory(id, !!enemyTower).blockedUntil;
      overlay.visible = height > 0;
      overlay.scale.y = height;
      overlay.position.z = height / 2 - 16;
    });
    if (!id || !point) {
      this.deployment.object.visible = false;
      return;
    }
    this.cursor.position.set(point.x - 9, 0.2, point.y - 16);
    const card = CARD_MAP[id];
    const radius = ranges.outer;
    this.rangeRing.scale.set(radius, radius, 1);
    (this.rangeRing.material as T.MeshBasicMaterial).color.setHex(
      valid ? 0x9bffca : 0xff536a,
    );
    const previewVersion = this.battle?.nativeGroundDeployment ? 36 : id === "skeleton-army" && this.battle
      ? this.battle.nativeArmyFormation ? 34 : 33
      : this.battle?.nativeGroupFormation ? 35 : Math.min(this.battle?.rulesVersion ?? 22, 34);
    const yBounds = this.battle?.nativeGroundDeployment
      ? deploymentYBounds(id, this.battle.entities, "blue", point.x, this.battle.nativeArmyViewMirrored) : undefined;
    if (card.kind !== "spell") this.deployment.show(id, point, valid, previewVersion, this.battle?.nativeArmyViewMirrored, yBounds);
    else this.deployment.object.visible = false;
    this.placementFeedback.classList.toggle("invalid", !valid);
    const feedback = valid
      ? `${card.name}${card.count > 1 ? ` ×${card.count}` : ""} · Level 11${id === "mortar" ? ` · Blind spot radius: ${ranges.inner} tiles` : ""}`
      : reason || "Cannot deploy here";
    if (this.placementFeedback.textContent !== feedback)
      this.placementFeedback.textContent = feedback;
  }
  private positionPlacementFeedback() {
    const placement = this.placement;
    if (!placement?.point) return;
    const { card, point } = placement;
    const { x, y } = this.screen(
      point.x,
      point.y,
      CARD_MAP[card].air ? entityVisualHeight({ card, air: true }) + 3.2 : 3.2,
    );
    if (x !== this.placementFeedbackX) {
      this.placementFeedbackX = x;
      this.placementFeedback.style.setProperty("--placement-x", `${x}px`);
    }
    if (y !== this.placementFeedbackY) {
      this.placementFeedbackY = y;
      this.placementFeedback.style.setProperty("--placement-y", `${y}px`);
    }
  }
  render(dt: number, time: number, effectDelta = dt) {
    if (this.destroyed || this.contextLost) return;
    // Consume before drawing so callbacks can request a subsequent frame.
    this.frameRequested = false;
    this.lastReducedMotion = this.reducedMotion.matches;
    this.updateWaterWaves(dt, time);
    if (time !== this.lastFlagTime) {
      this.lastFlagTime = time;
      const t3 = time * 3;
      for (let i = 0; i < this.flags.length; i++) {
        const f = this.flags[i],
          positions = f.geometry.attributes.position,
          normals = f.geometry.attributes.normal,
          posArr = positions.array as Float32Array,
          normArr = normals.array as Float32Array,
          base = f.userData.base as Float32Array,
          cols = positions.count >> 1;
        for (let col = 0; col < cols; col++) {
          const i0 = col * 3;
          const i1 = (col + cols) * 3;
          const bx = base[i0];
          const phase = t3 + bx * 4 + i;
          const s = Math.sin(phase);
          const c = Math.cos(phase);
          const amp = bx + 0.56;
          const dz = s * 0.11 * amp;
          posArr[i0 + 2] = base[i0 + 2] + dz;
          posArr[i1 + 2] = base[i1 + 2] + dz;
          const slope = 0.11 * s + 0.44 * amp * c;
          const invLen = 1 / Math.sqrt(slope * slope + 1);
          const nx = -slope * invLen;
          normArr[i0] = nx;
          normArr[i0 + 1] = 0;
          normArr[i0 + 2] = invLen;
          normArr[i1] = nx;
          normArr[i1 + 1] = 0;
          normArr[i1 + 2] = invLen;
        }
        positions.needsUpdate = true;
        normals.needsUpdate = true;
      }
    }
    const b = this.battle;
    if (!b) return;
    const entityById = this.entityById;
    entityById.clear();
    let liveTowers = 0;
    // Bitmask of active visual features found during this single entity pass:
    // 1:inferno 2:deploy 4:bats 8:banditDash 16:clone 32:cold 64:poison 128:rage
    // 256:buffedStructure 512:hog 1024:moveFx 2048:continuousFx
    let entityFlags = 0;
    const entities = b.entities;
    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      entityById.set(entity.id, entity);
      if (entity.hp <= 0) continue;
      const kind = entity.kind;
      const card = entity.card;
      if (kind === "tower") liveTowers++;
      if (entity.inferno) entityFlags |= 1;
      if (kind === "troop") {
        if (
          !entity.clone &&
          entity.age - (entity.deployVisualDelay ?? 0) < 1
        )
          entityFlags |= 2;
        if (card === "bats") entityFlags |= 4;
        else if (card === "bandit" && entity.dash) entityFlags |= 8;
        else if (card === "hog-rider") entityFlags |= 512;
        if (entity.clone) entityFlags |= 16;
      } else if (
        entity.stun > 0 ||
        entity.slow?.remaining ||
        entity.poison?.remaining ||
        entity.rage?.remaining
      ) {
        entityFlags |= 256;
      }
      if (entity.stun > 0 || entity.slow?.remaining) entityFlags |= 32;
      if (entity.poison?.remaining) entityFlags |= 64;
      if (entity.rage?.remaining) entityFlags |= 128;
      if (movementEffect(card)) entityFlags |= 1024;
      if (continuousEffect(card)) entityFlags |= 2048;
    }
    this.shake.consume(b.audioEvents, b.seed, b.time);
    const shake = this.shake.update(effectDelta, this.reducedMotion.matches);
    // Native effect points share the renderer's existing 30-points-per-tile
    // art scale. Projection shifts preserve ray picking and HUD crown anchors.
    const pixelsPerUnit =
      this.width / (this.camera.right - this.camera.left) / 30;
    if (shake.x || shake.y) {
      this.camera.setViewOffset(
        this.width,
        this.height,
        -shake.x * pixelsPerUnit,
        -shake.y * pixelsPerUnit,
        this.width,
        this.height,
      );
      this.projectionVersion++;
    } else if (this.camera.view?.enabled) {
      this.camera.clearViewOffset();
      this.projectionVersion++;
    }
    // Authored effects use elapsed presentation time. Movement and legacy
    // particle integration keep the bounded step supplied separately.
    this.destruction.advance(effectDelta);
    const ruins =
      liveTowers === 6 && this.rubble.size === 0
        ? null
        : destroyedTowerSites(b.entities, b.nativeTowerLayout);
    if (ruins && (ruins.length > 0 || this.rubble.size > 0)) {
      const ruinKeys = this.ruinKeys;
      ruinKeys.clear();
      for (let i = 0; i < ruins.length; i++)
        ruinKeys.add(`${ruins[i].team}-${ruins[i].x}`);
      for (const [key, mesh] of this.rubble)
        if (!ruinKeys.has(key)) {
          this.scene.remove(mesh);
          this.rubble.delete(key);
        }
      if (ruins.length > 0) {
        const rubbleScaleY =
          1 /
          Math.abs(
            this.scratchVec.set(0, 0, 1).applyQuaternion(this.camera.quaternion)
              .y,
          );
        for (let i = 0; i < ruins.length; i++) {
          const site = ruins[i];
          const key = `${site.team}-${site.x}`;
          let mesh = this.rubble.get(key);
          if (!mesh) {
            mesh = this.buildings.rubble(site.king) ?? undefined;
            if (!mesh) continue;
            this.rubble.set(key, mesh);
            this.scene.add(mesh);
          }
          // Guest snapshots can change layout policy while retaining a King key.
          mesh.position.set(site.x - 9, 0.19, site.y - 16);
          // Ground artwork retains its authored projected proportions without the
          // bottom half of a billboard intersecting the opaque arena floor.
          mesh.rotation.x = -Math.PI / 2;
          mesh.scale.y = rubbleScaleY;
        }
      }
    }
    for (let i = 0; i < b.entities.length; i++) {
      const e = b.entities[i];
      let v = this.units.get(e.id);
      if (!v) {
        let object: T.Group,
          model: Model | undefined,
          sprite: AnimatedSprite | undefined,
          shadow: T.Mesh | undefined,
          towerArcher: AnimatedSprite | undefined,
          buildingSprite: BuildingSprite | undefined,
          art: T.Mesh | undefined;
        const tower = this.towerArt.get(
          `${e.king ? "king" : "princess-base"}-${e.team}`,
        );
        if (
          e.kind === "tower" &&
          (buildingSprite =
            this.buildings.make(e.king ? "king" : "princess", e.team) ??
            undefined)
        ) {
          object = new T.Group();
          object.add(buildingSprite.mesh);
        } else if (e.kind === "tower" && tower) {
          object = new T.Group();
          const width = e.king ? 3.5 : 2.85,
            height = width / tower.aspect;
          const geometry = new T.PlaneGeometry(width, height);
          geometry.translate(
            (0.5 - tower.anchor[0]) * width,
            (0.5 - tower.anchor[1]) * height,
            0,
          );
          art = new T.Mesh(
            geometry,
            new T.MeshBasicMaterial({
              map: tower.texture,
              transparent: true,
              alphaTest: 0.04,
              depthTest: false,
              depthWrite: false,
              toneMapped: false,
              side: T.DoubleSide,
              forceSinglePass: true,
            }),
          );
          object.add(art);
        } else if (
          e.kind === "building" &&
          (buildingSprite = this.buildings.make(e.card, e.team) ?? undefined)
        ) {
          object = new T.Group();
          object.add(buildingSprite.mesh);
        } else if (
          (e.card === "cannon" || e.card === "tesla") &&
          this.towerArt.has(`${e.card}-${e.team}`)
        ) {
          const a = this.towerArt.get(`${e.card}-${e.team}`)!;
          object = new T.Group();
          const width = 2.2,
            height = width / a.aspect;
          const geometry = new T.PlaneGeometry(width, height);
          geometry.translate(0, (0.5 - a.anchor[1]) * height, 0);
          art = new T.Mesh(
            geometry,
            new T.MeshBasicMaterial({
              map: a.texture,
              transparent: true,
              alphaTest: 0.04,
              depthTest: false,
              depthWrite: false,
              toneMapped: false,
              side: T.DoubleSide,
              forceSinglePass: true,
            }),
          );
          object.add(art);
        } else if (e.kind === "tower") object = towerModel(e.team, !!e.king);
        else if (e.kind === "building")
          object = buildingModel(e.card as CardId, e.team);
        else {
          sprite = this.sprites.make(
            e.shield && e.card === "dark-prince" ? "dark-prince-shield" :
            e.shield && e.card === "guards" ? "guards-shield" : e.card as CardId,
          ) ?? undefined;
          if (sprite) {
            object = new T.Group();
            object.add(sprite.mesh);
            shadow = new T.Mesh(this.shadowGeometry, this.shadowMaterial);
            shadow.scale.setScalar(e.radius * 1.2);
            shadow.rotation.x = -Math.PI / 2;
            shadow.position.y = 0.02;
            object.add(shadow);
          } else {
            model = troopModel(e.card as CardId, e.team);
            object = model.group;
          }
        }
        if (e.kind === "tower" && !e.king) {
          const archer =
            this.sprites.make("tower-princess") ?? this.sprites.make("archers");
          if (archer) {
            towerArcher = archer;
            archer.mesh.position.set(0, 1.6, -0.15);
            if (buildingSprite?.princess) {
              // Preserve screen placement in the tower's billboard plane, with
              // the character between the native base and front battlements.
              archer.mesh.position.set(0, buildingSprite.princess.height, 0);
              archer.mesh.position.applyQuaternion(
                this.scratchQuat.copy(this.camera.quaternion).invert(),
              );
              archer.mesh.position.z = 0.01;
              buildingSprite.mesh.add(archer.mesh);
            } else object.add(archer.mesh);
          }
        } else if (e.card === "bomb-tower" && buildingSprite?.attached) {
          const bomber = this.sprites.make("bomber");
          if (bomber) {
            towerArcher = bomber;
            bomber.mesh.position.set(
              0,
              buildingSprite.attached.height,
              0,
            );
            bomber.mesh.position.applyQuaternion(
              this.scratchQuat.copy(this.camera.quaternion).invert(),
            );
            bomber.mesh.position.z = 0.01;
            buildingSprite.mesh.add(bomber.mesh);
          }
        }
        // Rebuilt/seeked entities may already be old while the clock is paused.
        // Initialize their actual position before any movement interpolation.
        object.position.set(e.x - 9, entityVisualHeight(e), e.y - 16);
        object.matrixAutoUpdate = false;
        object.matrixWorldAutoUpdate = false;
        this.scene.add(object);
        v = {
          object,
          model,
          sprite,
          shadow,
          art,
          archer: towerArcher,
          building: buildingSprite,
        };
        if (e.kind === "tower") {
          const label = document.createElement("div");
          label.className = `tower-health ${e.team}`;
          label.dataset.entityId = String(e.id);
          label.innerHTML = "<span></span><i><b></b></i>";
          this.labels.append(label);
          v.label = label;
        } else {
          const ring = new T.Mesh(this.ringGeometry, this.ringMaterials[e.team]);
          ring.scale.setScalar(e.radius);
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.03;
          object.add(ring);
          v.ring = ring;
          v.nativeHealth = this.health.make(e) ?? undefined;
          if (v.nativeHealth) this.scene.add(v.nativeHealth.mesh);
          else {
            const health = new T.Group();
            const back = new T.Mesh(
              new T.PlaneGeometry(0.95, 0.16),
              new T.MeshBasicMaterial({ color: 0x20312d, depthWrite: false }),
            );
            const fill = new T.Mesh(
              new T.PlaneGeometry(0.85, 0.09),
              new T.MeshBasicMaterial({
                color: teamColor(e.team),
                depthWrite: false,
              }),
            );
            fill.position.z = 0.008;
            health.add(back, fill);
            health.renderOrder = 3;
            object.add(health);
            v.health = health;
            v.healthFill = fill;
          }
        }
        this.units.set(e.id, v);
        if (v.model) {
          this.fallbackModelCount++;
          this.renderer.shadowMap.needsUpdate = true;
        }
      }
      const target = entityById.get(e.target ?? -1);
      const aim = e.nativeLostAttack === "point" && e.pendingAttack && (!target || target.hp <= 0)
        ? e.pendingAttack.lastPoint : target;
      this.updateUnit(v, e, aim, dt, time);
    }
    if (this.units.size > entities.length || this.units.size !== entityById.size) {
      for (const [id, v] of this.units)
        if (!entityById.has(id)) {
          this.scene.remove(v.object);
          this.disposeObject(v.object);
          v.label?.remove();
          if (v.nativeHealth) this.scene.remove(v.nativeHealth.mesh);
          this.units.delete(id);
          if (v.model) {
            this.fallbackModelCount--;
            this.renderer.shadowMap.needsUpdate = true;
          }
        }
    }
    if ((entityFlags & 1) !== 0 || this.infernoBeams.hasActive)
      this.infernoBeams.update(entities, this.camera);
    this.minerTrails.update(b.projectiles, this.camera);
    const liveShots = this.liveShots;
    liveShots.clear();
    for (const p of b.projectiles) {
      if (p.style === "miner-travel") {
        if (!this.trailCycles.has(p.id) && this.effects.asset) {
          this.destruction.burstAlong(
            "trail:miner",
            (seconds) => {
              const progress = Math.min(1, seconds / p.duration);
              return new T.Vector3(
                p.x + (p.tx - p.x) * progress - 9,
                0.2,
                p.y + (p.ty - p.y) * progress - 16,
              );
            },
            p.duration,
            0,
            b.seed ^ p.id,
            p.team,
            p.elapsed ?? 0,
          );
          this.trailCycles.set(p.id, 0);
        }
        continue;
      }
      liveShots.add(p.id);
      let shot = this.shots.get(p.id);
      if (!shot) {
        shot = makeProjectile(p, this.effects);
        this.shots.set(p.id, shot);
        this.scene.add(shot.object);
      }
      const candidate = entityById.get(p.target ?? -1);
      const target = candidate && candidate.hp > 0 ? candidate : undefined;
      updateProjectile(shot, p, this.effects, this.camera, target);
      if (p.style === "rocket" && p.speed && this.effects.asset) {
        const age = p.elapsed ?? 0;
        const cycle = Math.floor((age + 1e-8) / 0.8);
        const last = this.trailCycles.get(p.id) ?? -1;
        const duration = Math.hypot(p.tx - p.x, p.ty - p.y) / p.speed;
        for (let i = last + 1; i <= cycle; i++)
          this.destruction.burstAlong(
            "trail:rocket",
            (seconds) => rocketFlightPoint(p, seconds),
            duration,
            i * 0.8,
            b.seed ^ p.id ^ Math.imul(i, 0x9e3779b9),
            p.team,
            age,
          );
        this.trailCycles.set(p.id, cycle);
      }
      if (p.style === "log" && p.speed && this.effects.asset) {
        const age = p.elapsed ?? 0;
        const cycle = Math.floor((age + 1e-8) / 0.8);
        const last = this.trailCycles.get(p.id) ?? -1;
        for (let i = last + 1; i <= cycle; i++)
          this.destruction.burstAlong(
            "trail:log",
            (seconds) => logFlightPoint(p, seconds),
            p.duration,
            i * 0.8,
            b.seed ^ p.id ^ Math.imul(i, 0x9e3779b9),
            p.team,
            age,
          );
        this.trailCycles.set(p.id, cycle);
      }
      if (p.style === "bowler" && p.speed && this.effects.asset) {
        const age = p.elapsed ?? 0;
        const cycle = Math.floor((age + 1e-8) / 0.36);
        const last = this.trailCycles.get(p.id) ?? -1;
        for (let i = last + 1; i <= cycle; i++)
          this.destruction.burstAlong(
            "trail:bowler",
            (seconds) => curvedFlightPoint(p, seconds),
            p.duration,
            i * 0.36,
            b.seed ^ p.id ^ Math.imul(i, 0x9e3779b9),
            p.team,
            age,
          );
        this.trailCycles.set(p.id, cycle);
      }
      if (p.style === "executioner" && p.speed && this.effects.asset &&
          !this.trailCycles.has(p.id)) {
        this.destruction.burstAlong(
          "trail:executioner",
          (seconds) => executionerFlightPoint(p, seconds),
          executionerFlightSeconds(p),
          0, b.seed ^ p.id, p.team, p.elapsed ?? 0,
        );
        this.trailCycles.set(p.id, 0);
      }
      if (p.style === "sparky" && p.speed && this.effects.asset &&
          !this.trailCycles.has(p.id)) {
        this.destruction.burstAlong(
          "trail:sparky",
          (seconds) => curvedFlightPoint(p, seconds),
          p.duration, 0, b.seed ^ p.id, p.team, p.elapsed ?? 0,
        );
        this.trailCycles.set(p.id, 0);
      }
      if (p.style === "dart-goblin" && p.speed && this.effects.asset) {
        // The source emitter lays fifteen fragments across one short dart flight.
        // Rebuilding a late snapshot retains only fragments still alive.
        if (!this.trailCycles.has(p.id)) {
          const duration = Math.hypot(p.tx - p.x, p.ty - p.y) / p.speed;
          this.destruction.burstAlong(
            "trail:dart-goblin",
            (seconds) => rocketFlightPoint(p, seconds),
            duration,
            0,
            b.seed ^ p.id,
            p.team,
            p.elapsed ?? 0,
          );
          this.trailCycles.set(p.id, 0);
        }
      }
      if ((p.style === "ice-wizard" || p.style === "ice-spirit" ||
           p.style === "fire-spirits") &&
          p.speed && this.effects.asset) {
        if (!this.trailCycles.has(p.id)) {
          const duration = Math.hypot(p.tx - p.x, p.ty - p.y) / p.speed;
          this.destruction.burstAlong(
            p.style === "ice-spirit" ? "trail:ice-spirit" :
              p.style === "fire-spirits" ? "trail:fire-spirits" : "trail:ice-wizard",
            (seconds) => curvedFlightPoint(p, seconds),
            duration,
            0,
            b.seed ^ p.id,
            p.team,
            p.elapsed ?? 0,
          );
          this.trailCycles.set(p.id, 0);
        }
      }
      if ((p.style === "lava-hound" || p.style === "lava-pup") &&
          p.speed && this.effects.asset && !this.trailCycles.has(p.id)) {
        this.destruction.burstAlong(
          p.style === "lava-hound" ? "trail:lava-hound" : "trail:lava-pup",
          (seconds) => curvedFlightPoint(p, seconds),
          p.duration, 0, b.seed ^ p.id, p.team, p.elapsed ?? 0,
        );
        this.trailCycles.set(p.id, 0);
      }
      if (p.style === "princess" && p.speed && this.effects.asset) {
        if (!this.trailCycles.has(p.id)) {
          const duration = Math.hypot(p.tx - p.x, p.ty - p.y) / p.speed;
          this.destruction.burstAlong(
            "trail:princess",
            (seconds) => curvedFlightPoint(p, seconds),
            duration,
            0,
            b.seed ^ p.id,
            p.team,
            p.elapsed ?? 0,
          );
          this.trailCycles.set(p.id, 0);
        }
      }
      if (
        dt > 0 &&
        !b.winner &&
        shot.object.visible &&
        (p.style === "fireball" || p.style === "wizard" || p.style === "baby-dragon") &&
        Math.random() < 0.6
      )
        this.particle(
          shot.object.position,
          0xffab3d,
          p.style === "fireball" ? 0.12 : 0.06,
          0.3,
          0.4,
        );
    }
    for (const [id, s] of this.shots)
      if (!liveShots.has(id)) {
        this.scene.remove(s.object);
        this.disposeObject(s.object);
        this.shots.delete(id);
        this.trailCycles.delete(id);
      }
    if (this.trailCycles.size > 0) {
      const liveProjectiles = this.liveProjectiles;
      liveProjectiles.clear();
      for (let i = 0; i < b.projectiles.length; i++)
        liveProjectiles.add(b.projectiles[i].id);
      for (const id of this.trailCycles.keys())
        if (!liveProjectiles.has(id)) this.trailCycles.delete(id);
    }
    const events = b.events;
    if (events.length > 0 && events[events.length - 1].id > this.lastEvent)
    for (let evIdx = 0; evIdx < events.length; evIdx++) {
      const event = events[evIdx];
      if (event.id <= this.lastEvent) continue;
      this.lastEvent = event.id;
      const eventAge = Math.max(0, b.time - event.time);
      const ex = event.x - 9;
      const ez = event.y - 16;
      const pos = this.scratchVec.set(ex, 0.6, ez);
      const groundOrigin = this.scratchVec2.set(ex, 0.2, ez);
      if (event.type === "spell" && event.effect === "miner-travel")
        this.destruction.burst(
          "miner-travel",
          groundOrigin,
          b.seed ^ event.id,
          event.team,
          eventAge,
        );
      if (event.type === "spell" && event.card === "freeze") {
        this.destruction.burst(
          "freeze",
          groundOrigin,
          b.seed ^ event.id,
          event.team,
          eventAge,
        );
        this.destruction.burst(
          "freeze-loop",
          groundOrigin,
          b.seed ^ event.id,
          event.team,
          eventAge,
        );
      }
      if (event.type === "spell" && event.card === "heal")
        this.destruction.burst(
          "heal",
          groundOrigin,
          b.seed ^ event.id,
          event.team,
          eventAge,
        );
      if (event.type === "spell" && event.card === "poison") {
        this.destruction.burst(
          "poison",
          groundOrigin,
          b.seed ^ event.id,
          event.team,
          eventAge,
        );
        // The archived loop emitter lasts three seconds; repeat it across the
        // eight-second area. Negative age schedules later cycles on the same
        // clock and also reconstructs them after a late snapshot or seek.
        for (let index = 0; index < 3; index++)
          this.destruction.burst(
            "poison-loop",
            groundOrigin,
            b.seed ^ event.id ^ Math.imul(index, 0x9e3779b9),
            event.team,
            eventAge - index * 3,
          );
      }
      if (event.type === "spell" && event.card === "rage") {
        this.destruction.burst(
          "rage",
          groundOrigin,
          b.seed ^ event.id,
          event.team,
          eventAge,
        );
        const cycles = b.rulesVersion >= LEVEL_DURATION_RULES ? 3 : 2;
        for (let index = 0; index < cycles; index++)
          this.destruction.burst(
            "rage-loop",
            groundOrigin,
            b.seed ^ event.id ^ Math.imul(index, 0x9e3779b9),
            event.team,
            eventAge - index * 3,
          );
      }
      if (event.type === "spell" && event.card === "tornado")
        this.destruction.burst(
          "tornado",
          groundOrigin,
          b.seed ^ event.id,
          event.team,
          eventAge,
        );
      if (event.type === "spell" && event.card === "graveyard")
        this.destruction.burst(
          "graveyard",
          groundOrigin,
          b.seed ^ event.id,
          event.team,
          eventAge,
        );
      if (event.type === "spell" && event.card === "clone")
        this.destruction.burst(
          "clone",
          groundOrigin,
          b.seed ^ event.id,
          event.team,
          eventAge,
        );
      if (event.type === "spell" && event.card === "ice-golem") {
        this.destruction.burst(
          "ice-golem-slow", groundOrigin, b.seed ^ event.id, event.team, eventAge,
        );
        for (let index = 0; index < 2; index++)
          this.destruction.burst(
            "ice-golem-ground", groundOrigin,
            b.seed ^ event.id ^ Math.imul(index, 0x9e3779b9),
            event.team, eventAge - index,
          );
      }
      if (event.type === "spell" && event.effect === "summon:night-witch")
        this.destruction.burst(
          "summon:night-witch",
          groundOrigin,
          b.seed ^ event.id,
          event.team,
          eventAge,
        );
      if (event.type === "spell" &&
          (event.effect === "dash-start:bandit" || event.effect === "dash-charge:bandit" || event.effect === "dash-end:bandit"))
        this.destruction.burst(
          event.effect === "dash-charge:bandit" ? "dash-start:bandit" : event.effect,
          groundOrigin,
          b.seed ^ event.id,
          event.team,
          eventAge,
        );
      if (event.type === "deploy" && event.effect === "graveyard-appear")
        this.destruction.burst(
          "graveyard-appear",
          groundOrigin,
          b.seed ^ event.id,
          event.team,
          eventAge,
        );
      if (event.type === "deploy" && event.effect === "clone-appear")
        this.destruction.burst(
          "clone-appear",
          this.scratchVec3.set(ex, 0.35, ez),
          b.seed ^ event.id,
          event.team,
          eventAge,
        );
      if (event.type === "hit") {
        const impactPosition = this.scratchVec3.set(
          ex,
          event.height ?? 0.6,
          ez,
        );
        if ((event.card === "tesla" || event.card === "electro-wizard") && event.origin) {
          const origin = this.scratchVec4.set(
            event.origin.x - 9,
            event.origin.height,
            event.origin.y - 16,
          );
          const direction = this.scratchVec2
            .copy(impactPosition)
            .sub(origin)
            .applyQuaternion(
              this.scratchQuat.copy(this.camera.quaternion).invert(),
            );
          const electro = event.card === "electro-wizard";
          const name = electro ? "electro_wiz_beam" : "tesla_beam";
          const beam = this.impact(name, origin, electro ? 0.27 : 0.3, eventAge);
          if (beam) {
            const angle = Math.atan2(direction.y, direction.x);
            if (electro) {
              const bounds = (this.effects.asset!.data.clips[name] as unknown as { bounds: number[] }).bounds;
              const scale = Math.hypot(direction.x, direction.y) / ((bounds[2] - bounds[0]) / 30);
              const offset = this.scratchVec2
                .set(
                  Math.cos(angle) * -bounds[0] / 30 * scale,
                  Math.sin(angle) * -bounds[0] / 30 * scale,
                  0,
                )
                .applyQuaternion(this.camera.quaternion);
              beam.mesh.position.add(offset);
              beam.mesh.scale.set(scale, 1, 1);
            } else beam.mesh.scale.set(Math.hypot(direction.x, direction.y) / 2.7, 0.7, 1);
            beam.mesh.rotateZ(angle);
          }
        }
        const nativeImpact = event.effect === "dash-charge:bandit" || event.effect === "dash-launch:bandit"
          ? undefined : event.effect ?? impactEffect(event.card ?? "");
        if (nativeImpact && this.effects.asset) {
          if (event.card === "arrows" && event.arrowVolley) {
            const offsets = arrowOffsets(
              event.arrowVolley.projectileId,
              event.arrowVolley.staggered,
              event.team,
            );
            for (let i = 0; i < offsets.length; i++) {
              const offset = offsets[i];
              this.destruction.burst(
                nativeImpact,
                this.scratchVec2.set(ex + offset.x, 0.2, ez + offset.y),
                b.seed ^ event.id ^ Math.imul(i, 0x9e3779b9),
                event.team,
                eventAge,
              );
            }
          } else {
            this.destruction.burst(
              nativeImpact,
              this.scratchVec2.set(ex, 0.2, ez),
              b.seed ^ event.id,
              event.team,
              eventAge,
            );
          }
          continue;
        }
        if ((event.card === "tesla" || event.card === "electro-wizard") && event.origin) {
          continue;
        } else if (event.card === "zap") {
          const bolt = this.impact(
            "zap_bolt1",
            impactPosition,
            11 / 30,
            eventAge,
          );
          if (bolt) bolt.mesh.scale.set(0.8, 0.22, 1);
          this.impact(
            "ExplosionGroundGlowBlue",
            pos,
            10 / 30,
            eventAge,
          )?.mesh.scale.setScalar(1.7);
        } else {
          const flash = this.impact(
            "effect_Hit1",
            impactPosition,
            5 / 60,
            eventAge,
          );
          if (flash)
            flash.mesh.scale.setScalar(
              event.card === "fireball"
                ? 2.6
                : event.card === "arrows"
                  ? 0.8
                  : 0.45,
            );
        }
        const spell =
          event.card === "fireball" ||
          event.card === "arrows" ||
          event.card === "zap";
        for (let i = 0; i < (spell ? 22 : 5); i++)
          this.particle(
            pos,
            event.card === "zap" ? 0xaff3ff : spell ? 0xffae3c : 0xffe8a1,
            spell ? 0.13 : 0.07,
            spell ? 0.7 : 0.3,
            spell ? 4 : 2,
          );
      }
      if (event.type === "death" && this.effects.asset) {
        const site = towerSites(b.nativeTowerLayout).find(
          (s) => s.team === event.team && s.x === event.x && s.y === event.y,
        );
        const effect = deathEffect(event.card ?? "", !!site?.king);
        if (effect)
          this.destruction.burst(
            effect,
            this.scratchVec2.set(
              ex,
              event.card && event.card !== "tower"
                ? entityVisualHeight({ card: event.card, air: !!CARD_MAP[event.card].air })
                : 0.2,
              ez,
            ),
            b.seed ^ event.id,
            event.team,
            eventAge,
          );
      } else if (event.type === "death")
        for (let i = 0; i < (event.card === "tower" ? 55 : 9); i++)
          this.particle(
            pos,
            event.card === "tower" ? 0xc7c3a6 : 0xcc8ae6,
            event.card === "tower" ? 0.22 : 0.09,
            1,
            4,
          );
      if (event.type === "deploy" && !this.effects.asset)
        for (let i = 0; i < 12; i++) this.particle(pos, 0xf2d09e, 0.08, 0.7, 2);
      if (event.type === "crown") {
        const crownPos = this.scratchVec2.set(ex, 3, ez);
        this.crowns.burst(
          event.team,
          crownPos,
          event.value ?? 1,
          this.destruction.time,
          eventAge,
        );
        for (let i = 0; i < 24; i++)
          this.particle(crownPos, 0xffcd4d, 0.16, 1.5, 5);
      }
    }
    this.particles.update(dt);
    if (this.impacts.length > 0) {
      let keep = 0;
      for (let i = 0; i < this.impacts.length; i++) {
        const impact = this.impacts[i];
        const age = this.destruction.time - impact.start;
        if (age >= impact.life) {
          this.scene.remove(impact.sprite.mesh);
          continue;
        }
        this.effects.animate(impact.sprite, age);
        this.impacts[keep++] = impact;
      }
      this.impacts.length = keep;
    }
    this.crowns.update(
      this.destruction.time,
      this.camera,
      this.width,
      this.height,
      this.crownTarget,
    );
    const deployBursts = this.deploymentEffects.consume(
      b.audioEvents,
      entities,
      b.seed,
      b.time,
    );
    for (let i = 0; i < deployBursts.length; i++) {
      const burst = deployBursts[i];
      this.destruction.burst(
        burst.effect,
        this.scratchVec2.set(burst.origin.x - 9, 0.2, burst.origin.y - 16),
        burst.seed,
        burst.team,
        burst.age,
      );
    }
    const launchBursts = this.launchEffects.consume(
      b.audioEvents,
      b.seed,
      b.time,
    );
    for (let i = 0; i < launchBursts.length; i++) {
      const burst = launchBursts[i];
      this.destruction.burst(
        burst.effect,
        this.scratchVec2.set(burst.origin.x - 9, 1.1, burst.origin.y - 16),
        burst.seed,
        burst.team,
        burst.age,
      );
    }
    if ((entityFlags & 1024) !== 0 || this.movementEffects.hasActive) {
      const moveBursts = this.movementEffects.consume(entities, b.seed, b.time);
      for (let i = 0; i < moveBursts.length; i++) {
        const burst = moveBursts[i];
        this.destruction.burst(
          burst.effect,
          this.scratchVec2.set(burst.origin.x - 9, 0.06, burst.origin.y - 16),
          burst.seed,
          burst.team,
          burst.age,
        );
        if (burst.effect === "charge:prince") {
          this.chargeMarkers.burst(burst.actor, this.destruction.time, burst.age);
          this.chargeFilter.burst(burst.actor, this.destruction.time, burst.age);
          this.onCharge(burst);
        } else if (
          burst.effect === "charge:dark-prince" ||
          burst.effect === "charge:battle-ram"
        )
          this.onCharge(burst);
      }
    }
    if (
      this.effects.asset &&
      ((entityFlags & 2048) !== 0 || this.continuousEffects.hasActive)
    ) {
      const contBursts = this.continuousEffects.consume(entities, b.seed);
      for (let i = 0; i < contBursts.length; i++) {
        const burst = contBursts[i];
        this.destruction.burstContinuous(
          burst.effect,
          burst.component,
          this.scratchVec2.set(burst.origin.x - 9, 0.12, burst.origin.y - 16),
          burst.seed,
          burst.team,
          burst.age,
        );
      }
    }
    if ((entityFlags & 512) !== 0 || this.hogLandings.hasActive) {
      const hogBursts = this.hogLandings.consume(entities, b.seed, b.time);
      for (let i = 0; i < hogBursts.length; i++) {
        const burst = hogBursts[i];
        this.destruction.burst(
          burst.effect,
          this.scratchVec2.set(burst.origin.x - 9, 0.06, burst.origin.y - 16),
          burst.seed,
          burst.team,
          burst.age,
        );
      }
    }
    this.chargeMarkers.update(entities, this.destruction.time, this.width);
    if ((entityFlags & 2) !== 0 || this.deployFilter.hasActive)
      this.deployFilter.update(entities, this.getUnitSprite);
    if ((entityFlags & 4) !== 0 || this.batWiggle.hasActive)
      this.batWiggle.update(entities, this.getUnitSprite);
    if ((entityFlags & 8) !== 0 || this.banditFilter.hasActive)
      this.banditFilter.update(entities, this.getUnitSprite);
    this.banditTrail.update(
      b.events,
      entities,
      b.time,
      this.sprites.assets.get("bandit"),
      this.camera,
    );
    if ((entityFlags & 16) !== 0 || this.cloneFilter.hasActive)
      this.cloneFilter.update(entities, this.getUnitSprite);
    this.spellAreas.update(b.areas);
    this.chargeFilter.update(
      entities,
      this.destruction.time,
      this.getUnitSprite,
    );
    if ((entityFlags & 32) !== 0 || this.coldFilter.hasActive)
      this.coldFilter.update(
        entities,
        this.destruction.time,
        this.getUnitSprite,
      );
    if ((entityFlags & 64) !== 0 || this.poisonFilter.hasActive)
      this.poisonFilter.update(
        entities,
        this.destruction.time,
        this.getUnitSprite,
      );
    if ((entityFlags & 128) !== 0 || this.rageFilter.hasActive)
      this.rageFilter.update(
        entities,
        this.destruction.time,
        this.getUnitSprite,
      );
    if ((entityFlags & 256) !== 0 || this.coldStructures.hasActive)
      this.coldStructures.update(
        entities,
        this.destruction.time,
        this.getColdStructureParts,
      );
    this.destruction.update(0, this.camera);
    this.deployment.render(time, this.camera);
    this.positionPlacementFeedback();
    if (this.fallbackModelCount > 0) this.renderer.shadowMap.needsUpdate = true;
    try {
      if (this.units.size >= 8) {
        this.spriteBatcher.prepare(this.units.values(), this.camera);
        this.groundBatcher.prepare(this.units.values());
      } else this.spriteBatcher.idle();
      this.renderer.render(this.scene, this.camera);
      // Texture uploads and shader compilation can stall the first restored draw.
      // Gameplay becomes available only after that draw returns successfully.
      if (this.restoringContext && !this.renderer.getContext().isContextLost()) {
        this.restoringContext = false;
        this.onContextRestored();
      }
    } finally {
      this.spriteBatcher.finish();
      this.groundBatcher.finish();
    }
  }
  private impact(name: string, position: T.Vector3, life: number, age = 0) {
    if (this.impacts.length >= 120 || !this.battle || age >= life) return null;
    const sprite = this.effects.make(name);
    if (!sprite) return null;
    sprite.mesh.position.copy(position);
    sprite.mesh.quaternion.copy(this.camera.quaternion);
    this.scene.add(sprite.mesh);
    this.impacts.push({ sprite, start: this.destruction.time - age, life });
    return sprite;
  }
  private updateUnit(v: Visual, e: Entity, target: Point | undefined, dt: number, time: number) {
    const o = v.object;
    const y = entityVisualHeight(e);
    const jump = hogJumpHeight(e);
    const oldX = o.position.x,
      oldZ = o.position.z;
    o.position.x = T.MathUtils.damp(o.position.x, e.x - 9, 25, dt);
    o.position.z = T.MathUtils.damp(o.position.z, e.y - 16, 25, dt);
    if (e.age < 0.1 || e.kind === "tower") {
      o.position.x = e.x - 9;
      o.position.z = e.y - 16;
    }
    const moving =
      Math.abs(o.position.x - oldX) + Math.abs(o.position.z - oldZ) > 0.002;
    const animationTime = e.animationTime ?? time;
    o.position.y =
      y +
      (e.air
        ? Math.sin(animationTime * 4 + e.id) * 0.12
        : moving && e.kind === "troop"
          ? Math.abs(Math.sin(animationTime * 9 + e.id)) * 0.05
          : 0);
    // Keep the original ground-unit marker plane as air units rise and bob.
    if (v.shadow) v.shadow.position.y = 0.22 - o.position.y;
    if (v.ring) v.ring.position.y = 0.23 - o.position.y;
    if (v.sprite) {
      if (e.card === "dark-prince" || e.card === "guards") {
        const source = e.shield ?
          e.card === "guards" ? "guards-shield" : "dark-prince-shield" : e.card;
        if (v.sprite.asset !== this.sprites.assets.get(source)) {
          const next = this.sprites.make(source);
          if (next) {
            o.remove(v.sprite.mesh);
            o.add(next.mesh);
            v.sprite = next;
          }
        }
      }
      v.sprite.mesh.position.x = 0;
      v.sprite.mesh.position.y = jump;
      this.motionVec.x = o.position.x - oldX;
      this.motionVec.y = o.position.z - oldZ;
      this.sprites.update(
        v.sprite,
        e,
        target,
        moving,
        time,
        this.camera,
        this.motionVec,
      );
    }
    if (v.building)
      this.buildings.update(
        v.building,
        e,
        target,
        this.camera,
        time,
      );
    if (v.archer) {
      this.sprites.update(v.archer, e, target, false, time, this.camera);
      if (v.building?.princess || v.building?.attached)
        v.archer.mesh.quaternion.identity();
    }
    if (v.art) {
      v.art.quaternion.copy(this.camera.quaternion);
      v.art.renderOrder = 1;
    }
    if (v.nativeHealth) {
      const offset = this.health.data?.profiles[e.card]?.offsetY ?? 0;
      const height = e.burrow
        ? 0.65 + e.burrow.exposure * 2.05
        : v.sprite
          ? (v.sprite.asset.data.anchor[1] - v.sprite.asset.data.bounds[1]) *
              v.sprite.asset.scale +
            0.35 +
            offset * v.sprite.asset.scale * 0.5
          : 1.9;
      this.healthPosition.copy(o.position);
      this.healthPosition.y += height + jump;
      this.health.update(
        v.nativeHealth,
        e,
        this.camera,
        this.healthPosition,
        this.pixelsToWorld,
      );
    }
    if (v.health && v.healthFill) {
      v.health.visible = e.hp < e.maxHp && e.deploy <= 0;
      v.health.position.set(
        0,
        jump +
          (e.burrow
            ? 0.65 + e.burrow.exposure * 2.05
            : e.card === "giant" || e.card === "pekka"
              ? 2.5
              : e.card === "balloon"
                ? 3.8
                : 1.9),
        0,
      );
      v.health.quaternion.copy(this.camera.quaternion);
      v.healthFill.scale.x = e.hp / e.maxHp;
      v.healthFill.position.x = -(1 - e.hp / e.maxHp) * 0.425;
    }
    if (e.kind !== "tower" && !v.sprite && !v.art && !v.building) {
      const targetAngle = target
        ? Math.atan2(target.x - e.x, target.y - e.y)
        : e.team === "blue"
          ? Math.PI
          : 0;
      let diff = targetAngle - o.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      o.rotation.y += diff * Math.min(1, dt * 12);
      if (v.model) {
        const m = v.model;
        for (let i = 0; i < m.legs.length; i++)
          m.legs[i].rotation.x = moving
            ? Math.sin(time * 10 + e.id + i * Math.PI) * 0.55
            : 0;
        for (let i = 0; i < m.arms.length; i++)
          m.arms[i].rotation.x =
            e.attack > 0
              ? -Math.sin((e.attack / e.interval) * Math.PI) * 1.2
              : moving
                ? Math.sin(time * 10 + e.id + i * Math.PI) * 0.22
                : 0;
        for (let i = 0; i < m.wings.length; i++)
          m.wings[i].rotation.z =
            Math.sin(time * 9 + e.id) * (i === 0 ? -1 : 1) * 0.55;
        const scale =
          m.scale * (e.deploy > 0 ? Math.max(0.05, 1 - e.deploy) : 1);
        o.scale.setScalar(scale);
      }
    }
    if (e.kind === "tower" && e.team === "red" && !v.art && !v.building)
      o.rotation.y = Math.PI;
    // Unit roots are direct scene children. Share one transform between the
    // instance batchers and Three's scene traversal.
    o.updateMatrix();
    o.matrixWorld.copy(o.matrix);
    if (v.label) {
      const native = this.health.tower(v.label, e);
      if (
        v.labelProjVersion !== this.projectionVersion ||
        v.labelX !== e.x ||
        v.labelY !== e.y ||
        v.labelNative !== native
      ) {
        v.labelProjVersion = this.projectionVersion;
        v.labelX = e.x;
        v.labelY = e.y;
        v.labelNative = native;
        const p = this.screen(e.x, e.y, native && e.team === "blue" ? 0.25 : 4);
        const y = native ? Math.min(this.height - 48, Math.max(18, p.y)) : p.y;
        const transform = `translate(${p.x}px,${y}px) translate(-50%,-50%)`;
        if (v.labelTransform !== transform) {
          v.label.style.transform = transform;
          v.labelTransform = transform;
        }
      }
      if (!native) {
        v.label.querySelector("span")!.textContent = Math.ceil(
          e.hp,
        ).toLocaleString();
        (v.label.querySelector("b") as HTMLElement).style.width =
          `${(e.hp / e.maxHp) * 100}%`;
      }
    }
  }
  private particle(
    pos: T.Vector3,
    color: number,
    size: number,
    life: number,
    speed: number,
  ) {
    this.particles.burst(pos, color, size, life, speed);
  }
  private disposeObject(object: T.Object3D) {
    object.traverse((o) => {
      if (o instanceof T.Mesh && !o.geometry.userData.shared)
        o.geometry.dispose();
    });
  }
  destroy() {
    this.destroyed = true;
    this.observer.disconnect();
    this.spriteBatcher.clear();
    this.groundBatcher.clear();
    this.shadowGeometry.dispose();
    this.ringGeometry.dispose();
    this.shadowMaterial.dispose();
    this.ringMaterials.blue.dispose();
    this.ringMaterials.red.dispose();
    for (let i = 0; i < this.prewarmMaterials.length; i++)
      this.prewarmMaterials[i].dispose();
    this.prewarmMaterials.length = 0;
    this.entityById.clear();
    this.particles.destroy();
    this.scene.traverse((o) => {
      if (o instanceof T.Mesh && !o.geometry.userData.shared)
        o.geometry.dispose();
    });
    this.blindSpot.dispose();
    this.deployment.clear();
    this.destruction.clear();
    this.crowns.clear();
    this.chargeMarkers.destroy();
    this.chargeFilter.clear();
    this.deployFilter.clear();
    this.batWiggle.clear();
    this.banditFilter.clear();
    this.banditTrail.clear();
    this.cloneFilter.clear();
    this.coldFilter.clear();
    this.poisonFilter.clear();
    this.rageFilter.clear();
    this.coldStructures.clear();
    this.infernoBeams.clear();
    this.minerTrails.clear();
    this.spriteFilters.clear();
    this.spellAreas.clear();
    this.placementFeedback.remove();
    this.sprites.destroy();
    this.effects.destroy();
    this.buildings.destroy();
    this.health.destroy();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labels.remove();
  }
}
