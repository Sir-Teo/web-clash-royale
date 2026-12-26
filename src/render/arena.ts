import { baseLevel, copiedLevel, copyLevel } from "../game/mirror";
import { DIRECT_RULES } from "../game/match-pacing";
import { CURRENT_RULES, FURNACE_RULES } from "../game/match-pacing";
import * as T from "three";
import { Battle, entityVisualHeight } from "../game/battle-core";
import { LEVEL_DURATION_RULES } from "../game/combat";
import { deploymentYBounds } from "../game/placement-bounds";
import type { Entity, Point, Team } from "../game/engine";
import { CARD_MAP, cardsForRules } from "../game/cards";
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
import { heroSprite, SpriteLibrary, trimInactiveArt, troopSpriteId } from "./sprites";
import { SpriteBatcher } from "./sprite-batcher";
import { GroundBatcher } from "./ground-batcher";
import { SparkParticles } from "./spark-particles";
import type { AnimatedSprite, SpriteAsset } from "./sprites";
import { EffectLibrary } from "./effects";
import type { EffectSprite } from "./effects";
import {
  makeProjectile,
  projectileArt,
  rocketFlightPoint,
  logFlightPoint,
  curvedFlightPoint,
  executionerFlightPoint,
  executionerFlightSeconds,
  updateProjectile,
} from "./projectiles";
import type { ProjectileVisual } from "./projectiles";
import { DeploymentPreview } from "./deployment";
import { evolutionStatus } from "../ui/evolution-status";
import { productionStatus } from "../ui/production-status";
import { BombFuses } from "./bomb-fuses";
import { UnitMeters } from "./unit-meter";
import { EvolutionGuide } from "./evolution-guide";
import { BlindSpotIndicator } from "./blind-spot";
import { placementRanges } from "./placement-ranges";
import { MatchArt, type ArtScope } from "./match-art";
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
import { canJumpRiver } from "../game/river";
import { RiverCrossing } from "./river-jump";
import { startMotion, trackMotion, startStride, trackStride, type Motion, type Stride } from "./motion";
import { NativeChargeMarkers } from "./charge-marker";
import { NativeChargeFilter } from "./charge-filter";
import { NativeDeployFilter } from "./deploy-filter";
import { NativeBatWiggle } from "./bat-wiggle";
import { NativeBanditFilter } from "./bandit-filter";
import { NativeBanditTrail } from "./bandit-trail";
import { NativeColdFilter, NativeColdStructures } from "./cold-filter";
import { FrameEntities } from "./frame-entities";
import { NativeInfernoBeams } from "./inferno-beam";
import { NativeMinerTrails } from "./miner-trails";
import { NativePoisonFilter } from "./poison-filter";
import { NativeRageFilter } from "./rage-filter";
import { NativeCloneFilter } from "./clone-filter";
import type { ColdStructurePart } from "./cold-filter";
import { SpriteFilterStack, filteredSpriteMaterials } from "./sprite-filter";
import spellLayers from "./apk-spell-layers.json" with {type:"json"};
import { VineWraps } from "./vine-wraps";
import { NativeSpellAreas } from "./spell-areas";
import { arrowOffsets } from "./arrow-volley";
import { CrownEffects } from "./crowns";
import { TowerMeter } from "./tower-meter";
import { HealthLibrary, type HealthSprite } from "./health";
import { NativeScreenShake } from "./screen-shake";
import { RenderQuality } from "./quality";
import { enableBitmaps, limitTexture, loadTexture, restoreTextures } from "./texture";
import { WebGLRenderer } from "./webgl";
import sceneryArtwork from "./scenery-assets.json" with { type: "json" };
const noopUpdateMatrixWorld = () => {};

interface Visual {
  crossing?: RiverCrossing;
  motion?: Motion;
  stride: Stride;
  object: T.Group;
  model?: Model;
  sprite?: AnimatedSprite;
  shadow?: T.Mesh;
  ring?: T.Mesh;
  archer?: AnimatedSprite;
  building?: BuildingSprite;
  art?: T.Mesh;
  label?: HTMLDivElement;
  meter?: TowerMeter;
  labelCenter?: Point;
  labelTransform?: string;
  labelProjVersion?: number;
  labelX?: number;
  labelY?: number;
  labelNative?: boolean;
  health?: T.Group;
  healthFill?: T.Mesh;
  nativeHealth?: HealthSprite;
  spriteX?: number;
  spriteY?: number;
  spriteZ?: number;
  spriteSx?: number;
  spriteSy?: number;
  groundX?: number;
  groundZ?: number;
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
  // A team rim keeps the additional APK portraits legible at battle scale.
  // Share materials across copies, including swarms, split troops and replays.
  private readonly portraitMaterials = new Map<string, T.MeshBasicMaterial>();
  private portraitBody(e: Entity, portrait: string) {
    let material = this.portraitMaterials.get(portrait);
    if (!material) {
      const map = new T.TextureLoader().load(
        `${import.meta.env.BASE_URL}assets/ui/cards/portrait-${portrait}.webp`,
        // A paused replay sleeps until something asks for another frame.
        () => this.requestFrame(),
      );
      map.colorSpace = T.SRGBColorSpace;
      map.repeat.set(0.94, 0.74);
      map.offset.set(0.03, 0.13);
      material = new T.MeshBasicMaterial({ map, toneMapped: false });
      this.portraitMaterials.set(portrait, material);
    }
    const radius = e.kind === "tower" ? 0.75 : e.kind === "building" ? 1.08 : Math.max(0.56, e.radius * 1.32);
    const face = new T.Mesh(new T.CircleGeometry(radius, 32), material);
    face.position.y = radius * 0.8;
    const key = "rim-" + e.team;
    let rim = this.portraitMaterials.get(key);
    if (!rim) {
      rim = new T.MeshBasicMaterial({ color: e.team === "blue" ? 0x39b7ff : 0xff4455, toneMapped: false });
      this.portraitMaterials.set(key, rim);
    }
    face.add(new T.Mesh(new T.RingGeometry(radius * 0.99, radius + 0.095, 32), rim));
    return face;
  }
  private arrivals?: Map<number, { x: number; y: number }>;
  private units = new Map<number, Visual>();
  private unitArr: (Visual | undefined)[] = [];
  private visualList: Visual[] = [];
  private readonly frameEntities = new FrameEntities();
  private camRot = new Float64Array(16);
  private worldVersionSerial = 1;
  private readonly nextWorldVersion = () => ++this.worldVersionSerial;
  private stadiumProps?: T.Mesh;
  private field?: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>;
  private requestedField?: number;
  private fieldRevision = 0;
  private sceneryTextures: T.Texture[] = [];
  private sceneryMaterials: T.Material[] = [];
  private spriteBatcher = new SpriteBatcher(this.scene);
  private groundBatcher = new GroundBatcher(this.scene);
  private evolutionMaterial = new T.MeshBasicMaterial({
    color: 0xac38fb, transparent: true, opacity: 0.75, depthWrite: false,
  });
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
  private lastTowerMask = -1;
  private lastTowerLayout: boolean | undefined;
  private liveShots = new Set<number>();
  private liveProjectiles = new Set<number>();
  private readonly getUnitSprite = (id: number) =>
    ((id >>> 0) < 8192 && (id | 0) === id
      ? this.unitArr[id]
      : this.units.get(id))?.sprite;
  private readonly drawnPosition = (id: number) =>
    ((id >>> 0) < 8192 && (id | 0) === id
      ? this.unitArr[id]
      : this.units.get(id))?.object.position;
  private readonly getColdStructureParts = (id: number) =>
    this.coldStructureParts(id);
  private shake = new NativeScreenShake();
  private readonly reducedMotion = matchMedia(
    "(prefers-reduced-motion: reduce)",
  );
  private reducedMotionValue = this.reducedMotion.matches;
  private readonly onReducedMotionChange = (e: MediaQueryListEvent) => {
    this.reducedMotionValue = e.matches;
    this.requestFrame();
  };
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
  private vineWraps = new VineWraps(this.scene,this.effects);
  private spellAreas = new NativeSpellAreas(this.scene, this.effects);
  private crowns = new CrownEffects(this.scene, this.effects);
  private rubble = new Map<string, T.Mesh>();
  private impacts: { sprite: EffectSprite; start: number; life: number }[] = [];
  private particles = new SparkParticles(this.scene);
  private waterWaves: T.InstancedMesh | null = null;
  private grassMesh: T.InstancedMesh | null = null;
  private prewarmMaterials: T.Material[] = [];
  private effectWarmups: T.Material[] = [];
  private releaseEffectWarmups() {
    for (const material of this.effectWarmups) material.dispose();
    this.effectWarmups.length = 0;
    this.warmedEffectShaders = false;
  }
  private waveUniforms = {
    uWaveShift: { value: 0 },
    uWaveTime: { value: 0 },
  };
  private flagUniforms = { uFlagTime: { value: 0 } };
  private flagMesh: T.Mesh | null = null;
  private scratchVec3 = new T.Vector3();
  private scratchVec4 = new T.Vector3();
  private observer: ResizeObserver;
  private ray = new T.Raycaster();
  private floor = new T.Plane(new T.Vector3(0, 1, 0), 0);
  private cursor = new T.Group();
  private rangeRing: T.Mesh;
  private guide = new EvolutionGuide();
  private unitMeters = new UnitMeters();
  private bombFuses = new BombFuses((x, y) => this.screen(x, y, 0.09));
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
    boosted: boolean;
    cost: number | null;
    evolved: boolean;
  } | null = null;
  private lastEvent = 0;
  private battle: Battle | null = null;
  private width = 1;
  private height = 1;
  private resized = false;
  private pendingBufferRatio?: number;
  private still = false;
  private battleRatio?: number;
  private warmedCoreShaders = false;
  private warmedEffectShaders = false;
  private labels: HTMLDivElement;
  private warpMarker?: HTMLImageElement;
  private destroyed = false;
  private sprites = new SpriteLibrary(this.quality.textureLimit, this.effects.atlases);
  private towerArt = new Map<
    string,
    { texture: T.Texture; aspect: number; anchor: [number, number] }
  >();
  private contextLost = false;
  private contextLosses = 0;
  private restoringContext = false;
  private frameRequested = true;
  private loadingCore = true;
  private loadingDecks = 0;
  private towersReady = false;
  private art = new MatchArt(CURRENT_RULES);
  private get loadingAssets() { return this.loadingCore || !!this.loadingEffects || this.loadingDecks > 0; }
  private lastReducedMotion = this.reducedMotionValue;
  onFrameRequested: () => void = () => {};
  onContextLost: () => void = () => {};
  onContextRestored: () => void = () => {};
  onCharge: (burst: MovementBurst) => void = () => {};
  crownTarget: (team: Team) => Point | null = () => null;
  constructor(
    readonly host: HTMLElement,
    options: { batchScenery?: boolean; stream?: boolean; antialias?: boolean } = {},
  ) {
    this.reducedMotion.addEventListener?.("change", this.onReducedMotionChange);
    this.shadowGeometry.userData.shared = true;
    this.ringGeometry.userData.shared = true;
    this.renderer = new WebGLRenderer({
      // Keep multisampling for stable WebKit coverage when repainting paused scenes.
      // The phone pixel-ratio budget bounds its cost.
      antialias: options.antialias ?? true,
      alpha: true,
      powerPreference: "high-performance",
    });
    enableBitmaps(this.renderer, Number.isFinite(this.quality.textureLimit));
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
      this.contextLosses++;
      this.restoringContext = false;
      this.onContextLost();
    });
    this.renderer.domElement.addEventListener("webglcontextrestored", async () => {
      // Uploaded sheets keep no decoded copy. Rebuild them before drawing.
      const loss = this.contextLosses;
      await restoreTextures();
      if (this.destroyed || loss !== this.contextLosses) return;
      this.contextLost = false;
      this.restoringContext = true;
      this.renderer.shadowMap.needsUpdate = true;
      if (this.warmedCoreShaders || this.warmedEffectShaders)
        this.prewarmShaders(true);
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
    this.deployment = new DeploymentPreview(this.sprites, (id, evolved) =>
      this.previewBuilding(id, evolved),
    );
    this.scene.add(this.deployment.object, this.guide.object);
    this.camera = new T.OrthographicCamera(-12, 12, 18, -18, 0.1, 160);
    this.camera.position.set(0, 40, 29);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld(true);
    this.camRot.set(
      new T.Matrix4().makeRotationFromQuaternion(this.camera.quaternion)
        .elements,
    );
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
    this.watchPixelRatio();
    this.observer.observe(host);
    this.resize();
    this.preloadAll = options.stream === false;
    this.streamLobby = options.stream === true;
    void this.loadArenaAssets();
  }
  private readonly preloadAll: boolean;
  private streamLobby: boolean;
  private loadingEffects?: Promise<void>;
  private ensureEffects() {
    if (this.streamLobby || this.effects.asset) return;
    return this.loadingEffects ??= this.effects.load().then(() => {
      if (this.destroyed || this.streamLobby) return;
      if (this.effects.asset) this.upgradeProjectileArt();
      this.prewarmShaders();
      this.requestFrame();
    }).finally(() => {
      this.loadingEffects = undefined;
      if (this.streamLobby) this.trimInactiveArt();
    });
  }
  private async loadArenaAssets() {
    const loader = new T.TextureLoader();
    // Tower labels upgrade in place. With no troops in a paused replay,
    // replacing fallback models may never request a frame for the new atlas.
    const healthTask = this.health.load().then(() => {
      if (!this.destroyed && this.health.loaded && this.labels.querySelector(".tower-health:not(.native-health-ready)"))
        this.requestFrame();
    });
    const fallbackTask = this.streamLobby ? undefined : this.loadFallbackArtwork(loader);
    // Stage 1: load king/princess towers immediately so the arena transitions
    // to native rendering within hundreds of milliseconds, before loading
    // either deck. Each battle requests its own battlefield.
    await Promise.all([
      this.buildings.load(["king"]),
      this.sprites.load(["tower-princess"]),
    ]);
    if (this.destroyed) return;
    this.upgradeFallbackVisuals();
    this.prewarmShaders();
    this.requestFrame();

    this.towersReady = true;
    this.loadMatchArt();
    const effectsTask = this.ensureEffects();
    await Promise.all([healthTask, effectsTask, fallbackTask]);
    if (this.destroyed) return;
    this.loadingCore = false;
    this.upgradeFallbackVisuals();
  }
  private readonly upgradeArt = (id: string) => {
    if (this.destroyed) return;
    this.upgradeFallbackVisuals();
    if (id === "heal" || id === "furnace" || id === "hero-balloon-drop") this.upgradeProjectileArt(id);
    const placement = this.placement;
    if (!placement?.point || !this.deployment.object.visible) return;
    const { card, point, valid, reason, boosted, cost, evolved } = placement;
    if (id !== card && id !== "hero-" + card && id !== "evo-" + card &&
        id !== "evo-" + card + "-shield" && !["goblin-gang", "rascals", "goblinstein", "spirit-empress", "skeleton-army"].includes(card) &&
        id !== troopSpriteId(card, true) && id !== troopSpriteId(card)) return;
    this.deployment.clear();
    this.showPlacement(card, point, valid, reason, boosted, cost, evolved);
  };
  private trimInactiveArt() {
    // Limit spare base-level RGBA textures between matches. Never release
    // a texture while another family could still be attaching to it.
    if (this.preloadAll || this.destroyed || this.loadingDecks || !this.towersReady) return;
    const budget = this.streamLobby ? 0 : (this.quality.mobile ? 16 : 32) * 1024 * 1024;
    this.sprites.trimInactive(this.art.sprites, budget * 0.75);
    trimInactiveArt(this.buildings.assets, this.art.buildings, budget * 0.25);
    if (this.streamLobby && !this.loadingEffects) {
      this.effects.release();
      this.releaseEffectWarmups();
    }
  }
  private loadMatchArt() {
    if (!this.towersReady || this.destroyed) return;
    const sprites = this.missingAnimations;
    const buildings = this.missingBuildings;
    if (!sprites.length && !buildings.length) return;
    this.loadingDecks++;
    void Promise.all([
      this.sprites.load(sprites, this.upgradeArt),
      this.buildings.load(buildings, this.upgradeArt),
    ]).finally(() => {
      this.loadingDecks--;
      this.trimInactiveArt();
    });
  }
  get missingAnimations() {
    return [...this.art.sprites].filter(id => !this.sprites.assets.has(id));
  }
  get missingBuildings() {
    return [...this.art.buildings].filter(id => !this.buildings.assets.has(id));
  }
  get atlasBytes() {
    const sheets = new Set(this.effects.asset?.textures);
    for (const library of [this.sprites, this.buildings])
      for (const asset of library.assets.values())
        for (const texture of asset.textures) sheets.add(texture);
    let bytes = 0;
    for (const sheet of sheets) {
      const { width, height } = sheet.image as HTMLImageElement;
      bytes += width * height * 4;
    }
    return bytes;
  }
  get matchArt() {
    return {
      coreReady: !this.loadingCore,
      animations: [...this.art.sprites],
      buildings: [...this.art.buildings],
      heroUnits: this.battle?.entities.filter(heroSprite).map(e => {
        const sprite = this.units.get(e.id)?.sprite;
        return { id:e.id, card:e.card, atlas:sprite?.asset.data.textures[0].file, frame:sprite?.lastFrame };
      }),
      evolvedUnits: this.battle?.entities.filter(e=>e.evolved).map(e => {
        const sprite = this.units.get(e.id)?.sprite;
        return { id:e.id, card:e.card, atlas:sprite?.asset.data.textures[0].file, frame:sprite?.lastFrame };
      }),
      missingAnimations: this.missingAnimations,
      missingBuildings: this.missingBuildings,
    };
  }
  // Loading can finish while an opening cast or a replay is paused. Drop
  // only placeholders that the next render can rebuild from the loaded art.
  private upgradeProjectileArt(unit?: "heal" | "furnace" | "hero-balloon-drop") {
    if (!this.battle || !this.shots.size) return;
    let changed = false;
    for (const p of this.battle.projectiles) {
      const shot = this.shots.get(p.id);
      if (!shot || shot.unitShot || shot.sprites.length) continue;
      if (unit ? p.style !== unit : !projectileArt(p)) continue;
      this.scene.remove(shot.object);
      this.disposeObject(shot.object);
      this.shots.delete(p.id);
      changed = true;
    }
    if (changed && unit) this.requestFrame();
  }
  private upgradeFallbackVisuals() {
    const b = this.battle;
    if (!b || this.units.size === 0) return;
    let upgraded = false;
    const entities = b.entities;
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      const v =
        (e.id >>> 0) < 8192 && (e.id | 0) === e.id
          ? this.unitArr[e.id]
          : this.units.get(e.id);
      if (!v) continue;
      let shouldReplace = false;
      if (e.kind === "tower") {
        if (b.collectorSkin && e.team === (b.nativeArmyViewMirrored ? "red" : "blue") && this.buildings.collectorReady &&
            v.building?.asset.materials.length === 1)
          shouldReplace = true;
        else if (!v.building && this.buildings.assets.has("king"))
          shouldReplace = true;
        else if (
          !e.king &&
          !v.archer &&
          this.sprites.assets.has(`tower-${e.towerTroop ?? "princess"}`)
        )
          shouldReplace = true;
      } else if (e.kind === "building") {
        // Procedural building fallbacks have neither a troop model nor static art.
        if (e.evolved && this.buildings.assets.has("evo-" + e.card) &&
            v.building?.asset !== this.buildings.assets.get("evo-" + e.card))
          shouldReplace = true;
        else if (this.sprites.assets.has(this.sprites.sourceFor(e)) &&
            v.sprite?.asset !== this.sprites.assets.get(this.sprites.sourceFor(e)))
          shouldReplace = true;
        else if (!v.sprite && !v.building && this.buildings.assets.has(e.card))
          shouldReplace = true;
        else if (
          e.card === "bomb-tower" &&
          v.building?.attached &&
          !v.archer &&
          this.sprites.assets.has("bomber")
        )
          shouldReplace = true;
        else if (!v.nativeHealth && this.health.loaded > 0)
          shouldReplace = true;
      } else {
        const source = this.sprites.sourceFor(e);
        if ((e.evolved || heroSprite(e)) && v.sprite && this.sprites.assets.has(source) &&
            v.sprite.asset !== this.sprites.assets.get(source)) shouldReplace = true;
        else if (v.model || v.art) {
          if (this.sprites.assets.has(source))
            shouldReplace = true;
        } else if (!v.nativeHealth && this.health.loaded > 0) {
          shouldReplace = true;
        }
      }
      if (!shouldReplace) continue;
      this.scene.remove(v.object);
      this.disposeObject(v.object);
      v.label?.remove();
      if (v.nativeHealth) this.scene.remove(v.nativeHealth.mesh);
      this.units.delete(e.id);
      if ((e.id >>> 0) < 8192 && (e.id | 0) === e.id)
        this.unitArr[e.id] = undefined;
      if (v.model) this.fallbackModelCount--;
      upgraded = true;
    }
    if (this.buildings.assets.has("king") && this.lastTowerMask !== 63) {
      this.lastTowerMask = -1;
    }
    if (upgraded) {
      this.visualList.length = 0;
      for (const v of this.units.values()) this.visualList.push(v);
      this.renderer.shadowMap.needsUpdate = true;
      this.requestFrame();
    }
  }
  private prewarmShaders(force = false) {
    if (this.destroyed || this.contextLost) return;
    if (force) {
      for (let i = 0; i < this.prewarmMaterials.length; i++)
        this.prewarmMaterials[i].dispose();
      this.prewarmMaterials.length = 0;
      this.warmedCoreShaders = false;
      this.releaseEffectWarmups();
    }
    const needCore = !this.warmedCoreShaders && this.sprites.assets.size > 0;
    const needEffects =
      !this.warmedEffectShaders &&
      (this.effects.asset?.textures.length ?? 0) > 0;
    if (!needCore && !needEffects) return;
    try {
      const spriteAsset = needCore
        ? this.sprites.assets.values().next().value
        : undefined;
      const effectAsset = needEffects ? this.effects.asset : null;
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
        const sparkGeo = new T.IcosahedronGeometry(1, 0);
        const instSpark = new T.InstancedMesh(sparkGeo, mat(0xffffff), 1);
        instSpark.setColorAt(0, new T.Color(0xffffff));
        warmupScene.add(
          new T.Mesh(this.shadowGeometry, this.shadowMaterial),
          new T.Mesh(this.ringGeometry, this.ringMaterials.blue),
          instShadow,
          instRing,
          instSpark,
        );
        tempDisposables.push(instShadow, instRing, sparkGeo, instSpark);
        this.warmedCoreShaders = true;
      }
      if (effectAsset && effectAsset.textures.length > 0) {
        const texCount = effectAsset.textures.length;
        // Blends 0/8 share normal shader (already warmed in core); blends 3/4 share premultipliedAlpha shader.
        const premulMat = effectAsset.materials[texCount];
        if (premulMat) warmupScene.add(new T.Mesh(geo, premulMat));
        const normalParticle = particleMaterial(effectAsset.textures[0], false);
        const premulParticle = particleMaterial(effectAsset.textures[0], false);
        premulParticle.premultipliedAlpha = true;
        for (const pMat of [normalParticle, premulParticle]) {
          const instParticle = new T.InstancedMesh(geo, pMat, 1);
          warmupScene.add(instParticle);
          tempDisposables.push(instParticle);
          this.effectWarmups.push(pMat);
        }
        this.warmedEffectShaders = true;
      }
      const disposeTemp = () => {
        for (let i = 0; i < tempDisposables.length; i++)
          tempDisposables[i].dispose();
      };
      if (typeof this.renderer.compileAsync === "function") {
        void this.renderer
          .compileAsync(warmupScene, this.camera, this.scene)
          .then(disposeTemp, disposeTemp);
      } else {
        this.renderer.compile(warmupScene, this.camera, this.scene);
        disposeTemp();
      }
    } catch {
      /* Shader prewarming is best-effort; fallback to lazy compilation. */
    }
  }
  private loadingScenery?: Promise<void>;
  /** Every battlefield covers the original stadium. Load that artwork only
   * when a battlefield is unavailable, instead of on each visit. */
  private loadFallbackField() {
    return this.loadingScenery ??= (async () => {
      const loader = new T.TextureLoader();
      await Promise.all([
        this.loadArenaFloor(loader),
        this.loadSceneryBillboards(loader),
      ]);
    })();
  }
  private async loadSceneryTexture(loader: T.TextureLoader, file: string) {
    let texture: T.Texture;
    try {
      texture = await loader.loadAsync(
        `${import.meta.env.BASE_URL}assets/scenery/${import.meta.env.PROD ? file.replace(/\.png$/, ".webp") : file}`,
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
    // The static root skips traversal, so publish the ground transform explicitly.
    floor.matrixWorld.copy(floor.matrix);
    floor.matrixAutoUpdate = false;
    floor.matrixWorldAutoUpdate = false;
    this.root.add(floor);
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
    type LoadedItem = {
      item: (typeof layout)[number];
      image: HTMLImageElement | HTMLCanvasElement;
      w: number;
      h: number;
    };
    const loaded: LoadedItem[] = [];
    await Promise.all(
      layout.map(async (item) => {
        const texture = await this.loadSceneryTexture(loader, item.file);
        if (!texture) return;
        const image = texture.image as HTMLImageElement | HTMLCanvasElement;
        loaded.push({ item, image, w: image.width, h: image.height });
        texture.dispose();
      }),
    );
    if (this.destroyed || loaded.length === 0) return;

    // Shelf-pack all static scenery billboards into one GPU atlas so all 52
    // decorations submit in a single sorted draw call instead of 19.
    const maxTex = Math.min(
      this.quality.textureLimit,
      this.renderer.capabilities.maxTextureSize || 2048,
    );
    const PAD = 2;
    const sorted = [...loaded].sort((a, b) => b.h - a.h);
    const tryPack = (scale: number, maxW: number, maxH: number) => {
      let x = PAD,
        y = PAD,
        shelfH = 0,
        usedW = 0;
      const rects: {
        entry: LoadedItem;
        x: number;
        y: number;
        w: number;
        h: number;
      }[] = [];
      for (let i = 0; i < sorted.length; i++) {
        const entry = sorted[i];
        const w = Math.max(1, Math.round(entry.w * scale));
        const h = Math.max(1, Math.round(entry.h * scale));
        if (w + PAD * 2 > maxW) return null;
        if (x + w + PAD > maxW) {
          x = PAD;
          y += shelfH + PAD * 2;
          shelfH = 0;
        }
        if (y + h + PAD > maxH) return null;
        rects.push({ entry, x, y, w, h });
        x += w + PAD * 2;
        if (x > usedW) usedW = x;
        if (h > shelfH) shelfH = h;
      }
      return {
        rects,
        width: Math.min(maxW, Math.max(1, usedW)),
        height: Math.min(maxH, Math.max(1, y + shelfH + PAD)),
      };
    };

    let packed = tryPack(1, maxTex, maxTex);
    if (packed) {
      // A wide shelf wastes space below shorter images. Try narrower shelves
      // without increasing the longest texture edge or resampling the art.
      const maxEdge = Math.max(packed.width, packed.height);
      for (let w = packed.width >> 1; w > 0; w >>= 1) {
        const attempt = tryPack(1, w, maxEdge);
        if (!attempt) break;
        if (attempt.width * attempt.height < packed.width * packed.height)
          packed = attempt;
      }
    } else {
      let lo = 0.1,
        hi = 1;
      for (let iter = 0; iter < 10; iter++) {
        const mid = (lo + hi) * 0.5;
        const attempt = tryPack(mid, maxTex, maxTex);
        if (attempt) {
          packed = attempt;
          lo = mid;
        } else hi = mid;
      }
    }
    if (!packed) return;

    const canvas = document.createElement("canvas");
    canvas.width = packed.width;
    canvas.height = packed.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // Edge extrusion needs the already-resampled pixels. Copy within a single
    // tile so the canvas does not have to snapshot the full atlas per edge.
    const tile = document.createElement("canvas");
    tile.width = Math.max(...packed.rects.map(({ w }) => w)) + 2;
    tile.height = Math.max(...packed.rects.map(({ h }) => h)) + 2;
    const tileCtx = tile.getContext("2d");
    if (!tileCtx) return;
    tileCtx.imageSmoothingQuality = "high";
    const uvByItem = new Map<
      (typeof layout)[number],
      [number, number, number, number]
    >();
    const invW = 1 / packed.width;
    const invH = 1 / packed.height;
    for (let i = 0; i < packed.rects.length; i++) {
      const { entry, x, y, w, h } = packed.rects[i];
      tileCtx.clearRect(0, 0, w + 2, h + 2);
      tileCtx.drawImage(entry.image, 1, 1, w, h);
      // 1px edge extrusion eliminates bilinear seam bleeding at tile borders.
      tileCtx.drawImage(tile, 1, 1, 1, h, 0, 1, 1, h);
      tileCtx.drawImage(tile, w, 1, 1, h, w + 1, 1, 1, h);
      tileCtx.drawImage(tile, 0, 1, w + 2, 1, 0, 0, w + 2, 1);
      tileCtx.drawImage(tile, 0, h, w + 2, 1, 0, h + 1, w + 2, 1);
      ctx.drawImage(tile, 0, 0, w + 2, h + 2, x - 1, y - 1, w + 2, h + 2);
      // Canvas Y=0 is top; WebGL texture flipY=true maps V=1 to top.
      const u0 = x * invW;
      const u1 = (x + w) * invW;
      const v1 = 1 - y * invH;
      const v0 = 1 - (y + h) * invH;
      uvByItem.set(entry.item, [u0, v0, u1, v1]);
    }

    const normal = this.scratchVec
      .set(0, 0, 1)
      .applyQuaternion(this.camera.quaternion);
    const nx = normal.x,
      ny = normal.y,
      nz = normal.z;
    const quads: {
      item: (typeof layout)[number];
      x: number;
      z: number;
      depth: number;
    }[] = [];
    for (let i = 0; i < loaded.length; i++) {
      const item = loaded[i].item;
      for (let p = 0; p < item.positions.length; p++) {
        const pt = item.positions[p];
        const wx = pt.x - 9;
        const wz = pt.y - 16;
        quads.push({ item, x: wx, z: wz, depth: wx * nx + 0.15 * ny + wz * nz });
      }
    }
    quads.sort((a, b) => a.depth - b.depth);

    const r = this.camRot;
    const r0 = r[0],
      r1 = r[1],
      r2 = r[2],
      r4 = r[4],
      r5 = r[5],
      r6 = r[6];
    const quadCount = quads.length;
    const positions = new Float32Array(quadCount * 12);
    const uvs = new Float32Array(quadCount * 8);
    const indices = new Uint16Array(quadCount * 6);
    for (let i = 0; i < quadCount; i++) {
      const { item, x: wx, z: wz } = quads[i];
      const [u0, v0, u1, v1] = uvByItem.get(item)!;
      const lx0 = -item.anchor[0] * item.width;
      const lx1 = (1 - item.anchor[0]) * item.width;
      const ly0 = -item.anchor[1] * item.height;
      const ly1 = (1 - item.anchor[1]) * item.height;
      const pOff = i * 12;
      // 0: bottom-left, 1: bottom-right, 2: top-right, 3: top-left
      positions[pOff] = r0 * lx0 + r4 * ly0 + wx;
      positions[pOff + 1] = r1 * lx0 + r5 * ly0 + 0.15;
      positions[pOff + 2] = r2 * lx0 + r6 * ly0 + wz;
      positions[pOff + 3] = r0 * lx1 + r4 * ly0 + wx;
      positions[pOff + 4] = r1 * lx1 + r5 * ly0 + 0.15;
      positions[pOff + 5] = r2 * lx1 + r6 * ly0 + wz;
      positions[pOff + 6] = r0 * lx1 + r4 * ly1 + wx;
      positions[pOff + 7] = r1 * lx1 + r5 * ly1 + 0.15;
      positions[pOff + 8] = r2 * lx1 + r6 * ly1 + wz;
      positions[pOff + 9] = r0 * lx0 + r4 * ly1 + wx;
      positions[pOff + 10] = r1 * lx0 + r5 * ly1 + 0.15;
      positions[pOff + 11] = r2 * lx0 + r6 * ly1 + wz;
      const uOff = i * 8;
      uvs[uOff] = u0;
      uvs[uOff + 1] = v0;
      uvs[uOff + 2] = u1;
      uvs[uOff + 3] = v0;
      uvs[uOff + 4] = u1;
      uvs[uOff + 5] = v1;
      uvs[uOff + 6] = u0;
      uvs[uOff + 7] = v1;
      const vBase = i * 4;
      const iOff = i * 6;
      indices[iOff] = vBase;
      indices[iOff + 1] = vBase + 1;
      indices[iOff + 2] = vBase + 2;
      indices[iOff + 3] = vBase;
      indices[iOff + 4] = vBase + 2;
      indices[iOff + 5] = vBase + 3;
    }

    const atlasTexture = new T.CanvasTexture(canvas);
    atlasTexture.colorSpace = T.SRGBColorSpace;
    atlasTexture.minFilter = T.LinearFilter;
    atlasTexture.magFilter = T.LinearFilter;
    atlasTexture.generateMipmaps = false;
    const material = new T.MeshBasicMaterial({
      map: atlasTexture,
      transparent: true,
      alphaTest: 0.06,
      depthWrite: false,
      toneMapped: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    });
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new T.BufferAttribute(uvs, 2));
    geometry.setIndex(new T.BufferAttribute(indices, 1));
    geometry.computeBoundingSphere();
    const mesh = new T.Mesh(geometry, material);
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    mesh.matrixWorldAutoUpdate = false;
    this.sceneryTextures.push(atlasTexture);
    this.sceneryMaterials.push(material);
    this.stadiumProps = mesh;
    mesh.visible = this.root.visible;
    this.scene.add(mesh);
    mesh.updateMatrixWorld(true);
    this.requestFrame();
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
    const waveData = new Float32Array(20 * 4);
    for (let i = 0; i < 20; i++) {
      waveData[i * 4] = -10 + i * 1.1;
      waveData[i * 4 + 1] = Math.sin(i * 12);
      waveData[i * 4 + 2] = 0.35 + (i % 4) * 0.28;
      waveData[i * 4 + 3] = i;
    }
    waveGeometry.setAttribute(
      "aWaveData",
      new T.InstancedBufferAttribute(waveData, 4),
    );
    const waveMaterial = new T.MeshBasicMaterial({
      color: 0xbcf1e5,
      transparent: true,
      opacity: 1,
      depthWrite: false,
    });
    const waveUniforms = this.waveUniforms;
    waveMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uWaveShift = waveUniforms.uWaveShift;
      shader.uniforms.uWaveTime = waveUniforms.uWaveTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nattribute vec4 aWaveData;\nuniform float uWaveShift;\nuniform float uWaveTime;\nvarying float vInstanceOpacity;",
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          float waveX = mod(aWaveData.x + uWaveShift + 10.0, 20.0) - 10.0;
          transformed.x = transformed.x * aWaveData.z + waveX;
          transformed.y += 0.13;
          transformed.z += aWaveData.y;
          vInstanceOpacity = 0.2 + sin(uWaveTime * 1.8 + aWaveData.w) * 0.12;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying float vInstanceOpacity;",
        )
        .replace(
          "#include <alphamap_fragment>",
          "#include <alphamap_fragment>\ndiffuseColor.a *= vInstanceOpacity;",
        );
    };
    waveMaterial.customProgramCacheKey = () => "arena-water-waves-v2";
    this.waterWaves = new T.InstancedMesh(waveGeometry, waveMaterial, 20);
    this.waterWaves.frustumCulled = false;
    this.waterWaves.instanceMatrix.setUsage(T.StaticDrawUsage);
    m.identity();
    for (let i = 0; i < 20; i++) this.waterWaves.setMatrixAt(i, m);
    this.waterWaves.instanceMatrix.needsUpdate = true;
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
    const flagTemplate = new T.PlaneGeometry(1.1, 0.75, 8, 1);
    const flagVerts = flagTemplate.attributes.position.count;
    const flagSrcPos = flagTemplate.attributes.position.array as Float32Array;
    const flagSrcIdx = flagTemplate.index!.array;
    const flagPositions = new Float32Array(4 * flagVerts * 3);
    const flagNormals = new Float32Array(4 * flagVerts * 3);
    const flagColors = new Float32Array(4 * flagVerts * 3);
    const flagOrigins = new Float32Array(4 * flagVerts * 3);
    const flagIndicesAttr = new Float32Array(4 * flagVerts);
    const flagTriIndices = new Uint16Array(4 * flagSrcIdx.length);
    let flagIdx = 0;
    for (const z of [-13, 13])
      for (const s of [-1, 1]) {
        const x = s * 10.4;
        box(r, x, 0.2, z, 0.6, 0.4, 0.6, 0x8c9989);
        cylinder(r, x, 1.6, z, 0.055, 3, 0xdbc18c);
        sphere(r, x, 3.2, z, 0.12, 0xffda68);
        col.setHex(z < 0 ? 0xdb4b52 : 0x428fda);
        const vBase = flagIdx * flagVerts;
        const ox = x + s * 0.56;
        for (let v = 0; v < flagVerts; v++) {
          const s3 = v * 3;
          const d3 = (vBase + v) * 3;
          flagPositions[d3] = flagSrcPos[s3];
          flagPositions[d3 + 1] = flagSrcPos[s3 + 1];
          flagPositions[d3 + 2] = flagSrcPos[s3 + 2];
          flagNormals[d3 + 2] = 1;
          flagColors[d3] = col.r;
          flagColors[d3 + 1] = col.g;
          flagColors[d3 + 2] = col.b;
          flagOrigins[d3] = ox;
          flagOrigins[d3 + 1] = 2.7;
          flagOrigins[d3 + 2] = z;
          flagIndicesAttr[vBase + v] = flagIdx;
        }
        const iBase = flagIdx * flagSrcIdx.length;
        for (let k = 0; k < flagSrcIdx.length; k++)
          flagTriIndices[iBase + k] = flagSrcIdx[k] + vBase;
        flagIdx++;
      }
    flagTemplate.dispose();
    const mergedFlagGeo = new T.BufferGeometry();
    mergedFlagGeo.setAttribute("position", new T.BufferAttribute(flagPositions, 3));
    mergedFlagGeo.setAttribute("normal", new T.BufferAttribute(flagNormals, 3));
    mergedFlagGeo.setAttribute("color", new T.BufferAttribute(flagColors, 3));
    mergedFlagGeo.setAttribute("aFlagOrigin", new T.BufferAttribute(flagOrigins, 3));
    mergedFlagGeo.setAttribute("aFlagIndex", new T.BufferAttribute(flagIndicesAttr, 1));
    mergedFlagGeo.setIndex(new T.BufferAttribute(flagTriIndices, 1));
    const flagUniforms = this.flagUniforms;
    const flagMaterial = new T.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      side: T.DoubleSide,
      forceSinglePass: true,
      roughness: 1,
    });
    flagMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uFlagTime = flagUniforms.uFlagTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nattribute vec3 aFlagOrigin;\nattribute float aFlagIndex;\nuniform float uFlagTime;",
        )
        .replace(
          "#include <beginnormal_vertex>",
          `float flagPhase = uFlagTime * 3.0 + position.x * 4.0 + aFlagIndex;
          float flagSin = sin(flagPhase);
          float flagCos = cos(flagPhase);
          float flagAmp = position.x + 0.56;
          float flagSlope = 0.11 * flagSin + 0.44 * flagAmp * flagCos;
          float flagInvLen = inversesqrt(flagSlope * flagSlope + 1.0);
          vec3 objectNormal = vec3(-flagSlope * flagInvLen, 0.0, flagInvLen);`,
        )
        .replace(
          "#include <begin_vertex>",
          "vec3 transformed = vec3(position.x, position.y, position.z + flagSin * 0.11 * flagAmp) + aFlagOrigin;",
        );
    };
    flagMaterial.customProgramCacheKey = () => "arena-flags-v1";
    this.flagMesh = new T.Mesh(mergedFlagGeo, flagMaterial);
    this.flagMesh.frustumCulled = false;
    r.add(this.flagMesh);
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
        7,
        5,
      );
    }
    for (let i = 0; i < 12; i++) {
      const x = -10.4 + (i % 2) * 20.8,
        z = -1.3 + Math.floor(i / 2) * 0.48;
      sphere(r, x, 0.1, z, 0.3, 0x8a9c8e, 1, 0.55, 0.7, 8, 6);
    }
    if (batchScenery)
      batchSceneryColors(r, [this.waterWaves, this.flagMesh]);
    else batchGeometry(r, [this.waterWaves, this.flagMesh]);
    r.updateMatrixWorld(true);
    r.matrixAutoUpdate = false;
    r.matrixWorldAutoUpdate = false;
    r.updateMatrixWorld = noopUpdateMatrixWorld;
    for (let i = 0; i < r.children.length; i++) {
      const child = r.children[i];
      child.updateMatrix();
      child.matrixAutoUpdate = false;
      child.matrixWorldAutoUpdate = false;
    }
  }
  private updateWaterWaves(dt: number, time: number) {
    if (!this.waterWaves) return;
    if (dt > 0)
      this.waveUniforms.uWaveShift.value =
        (this.waveUniforms.uWaveShift.value + dt * 0.35) % 20;
    this.waveUniforms.uWaveTime.value = time;
  }
  private async selectField(id: number) {
    if (id === this.requestedField) return;
    this.requestedField = id;
    const revision = ++this.fieldRevision;
    let texture: T.Texture;
    try {
      texture = await loadTexture(
        `${import.meta.env.BASE_URL}assets/fields/arena${id}.webp`,
      );
    } catch {
      if (this.destroyed || revision !== this.fieldRevision) return;
      this.requestedField = undefined;
      this.root.visible = true;
      if (this.stadiumProps) this.stadiumProps.visible = true;
      if (this.field) this.field.visible = false;
      delete this.renderer.domElement.dataset.battlefield;
      void this.loadFallbackField();
      this.requestFrame();
      return;
    }
    if (this.destroyed || revision !== this.fieldRevision) {
      texture.dispose();
      return;
    }
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    if (!this.field) {
      // Export coordinates use 30 horizontal and 24 vertical pixels per tile.
      this.field = new T.Mesh(
        new T.PlaneGeometry(960 / 30, 960 / 24),
        new T.MeshBasicMaterial({ map: texture, toneMapped: false }),
      );
      this.field.rotation.x = -Math.PI / 2;
      this.field.position.y = 0.16;
      this.scene.add(this.field);
    } else {
      this.field.material.map?.dispose();
      this.field.material.map = texture;
      this.field.visible = true;
    }
    this.root.visible = false;
    if (this.stadiumProps) this.stadiumProps.visible = false;
    this.renderer.domElement.dataset.battlefield = String(id);
    this.requestFrame();
  }
  /** `arrivals` holds each body's latest step, for a battle rebuilt mid-walk. */
  setBattle(battle: Battle, scope: ArtScope = "match", arrivals?: Map<number, { x: number; y: number }>) {
    this.arrivals = arrivals;
    void this.selectField(battle.battlefield ?? (battle.mode === "training" ? 0 : 1));
    this.requestFrame();
    this.spriteBatcher.clear();
    this.groundBatcher.clear();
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
    this.vineWraps.clear();
    this.spellAreas.clear();
    this.warpMarker?.remove();
    this.warpMarker = undefined;
    this.shake.reset(battle.audioEvents);
    this.camera.clearViewOffset();
    this.destruction.clear();
    this.crowns.clear();
    for (const mesh of this.rubble.values()) this.scene.remove(mesh);
    this.rubble.clear();
    this.lastTowerMask = -1;
    this.lastTowerLayout = undefined;
    this.showPlacement(null, null);
    this.deployment.clear();
    this.unitMeters.clear();
    this.bombFuses.clear();
    for (const v of this.units.values()) {
      this.scene.remove(v.object);
      v.label?.remove();
      if (v.nativeHealth) this.scene.remove(v.nativeHealth.mesh);
      this.disposeObject(v.object);
    }
    this.units.clear();
    this.unitArr.length = 0;
    this.visualList.length = 0;
    this.frameEntities.begin([]);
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
    if (battle.collectorSkin) void this.buildings.loadCollector().then(() => {
      if (!this.destroyed && this.battle === battle) this.upgradeFallbackVisuals();
    });
    this.lastEvent = battle.events.at(-1)?.id ?? 0;
    this.streamLobby = scope === "lobby" && !this.preloadAll;
    this.art = this.streamLobby ? new MatchArt(battle.rulesVersion)
      : MatchArt.forBattle(battle, this.preloadAll && scope === "lobby" ? "roster" : scope);
    if (this.streamLobby) {
      for (const troop of [battle.towerTroop, battle.opponentTower])
        if (troop) this.art.sprites.add(`tower-${troop}`);
    }
    if (this.towersReady) void this.ensureEffects();
    this.trimInactiveArt();
    this.loadMatchArt();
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
      this.lastReducedMotion !== this.reducedMotionValue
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
      reduced: this.reducedMotionValue,
      pixelsPerUnit: this.width / (this.camera.right - this.camera.left) / 30,
    };
  }
  get nativeTowerOccupants() {
    return [...this.units.values()].flatMap(v =>
      v.building?.princess && v.archer ? [v.archer.asset.data.textures[0].file] : [],
    );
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
  get effectWarmupCount() { return this.effectWarmups.length; }
  get loadedEffects() {
    return Object.keys(this.effects.asset?.data.clips ?? {}).length;
  }
  get projectileState() {
    return [...this.shots.entries()].map(([id, shot]) => ({
      id,
      visible: shot.object.visible,
      position: shot.object.position.toArray(),
      sprites: shot.unitShot ? [{
        name: shot.unitShot.asset.data.clips["blue-projectile-1"]?.source ?? shot.unitShot.asset.data.textures[0].file,
        frame: shot.unitShot.lastFrame,
      }] : shot.sprites.map((sprite) => ({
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
  get collectorTowers() {
    return [...this.units.values()].filter(v =>
      v.building?.asset.materials.length === 2 && (v.building.king || v.building.princess)
    ).length;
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
  get vineWrapState() { return this.vineWraps.state; }
  get extraSpellState() {
    return this.spellAreas.state.filter(area=>area.clip);
  }
  get snowstormAreaState() {
    return this.spellAreas.state.filter((area) => area.card === "ice-golem");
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
          guide: this.guide.object.visible,
          artwork: this.deployment.object.visible ? this.deployment.artwork : [],
          minimumRange: this.blindSpot.radius,
          maximumRange: this.rangeRing.scale.x,
        }
      : null;
  }
  private resize() {
    const { width, height } = this.host.getBoundingClientRect();
    if (!width || !height) return;
    // A page zoom changes both. The size can report it before the query does.
    this.onPixelRatio();
    if (this.resized && width === this.width && height === this.height) return;
    this.resized = true;
    this.width = width;
    this.height = height;
    this.placementFeedback.style.setProperty("--placement-width", `${width}px`);
    this.placementFeedback.style.setProperty("--placement-height", `${height}px`);
    // Resizing clears WebGL immediately. Keep the previous frame visible
    // until the next draw, even when a paused replay is asleep.
    this.pendingBufferRatio = this.quality.resize(width, height, this.bufferRatio);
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
  private get bufferRatio() {
    return this.pendingBufferRatio ?? this.renderer.getPixelRatio();
  }
  /** A still lobby draws once, so a ratio lowered to keep a battle smooth would
   * only blur it. The next battle resumes at the ratio the device sustained. */
  setStill(still: boolean) {
    if (still === this.still) return;
    this.still = still;
    const current = this.bufferRatio, full = this.quality.maximumRatio;
    if (still) this.battleRatio = current < full ? current : undefined;
    const target = still ? full : Math.min(this.battleRatio ?? full, full);
    if (target === current) return;
    this.pendingBufferRatio = target;
    this.requestFrame();
  }
  adaptResolution(fps: number, active: boolean) {
    const current = this.bufferRatio;
    const target = this.quality.sample(fps, active, current);
    if (target !== current) {
      if (
        Math.floor(this.width * target) === Math.floor(this.width * current) &&
        Math.floor(this.height * target) === Math.floor(this.height * current)
      )
        return;
      this.pendingBufferRatio = target;
      this.requestFrame();
    }
  }
  /** Zooming the page or moving the window to another display changes how many
   * device pixels a CSS pixel covers. The canvas can keep its CSS size. */
  private watchPixelRatio() {
    if (this.watchedRatio === window.devicePixelRatio) return;
    this.watchedRatio = window.devicePixelRatio;
    this.pixelRatioQuery?.removeEventListener("change", this.onPixelRatio);
    this.pixelRatioQuery = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    this.pixelRatioQuery.addEventListener("change", this.onPixelRatio);
  }
  private watchedRatio?: number;
  private pixelRatioQuery?: MediaQueryList;
  private readonly onPixelRatio = () => {
    this.watchPixelRatio();
    const current = this.bufferRatio;
    const target = this.quality.setDeviceRatio(window.devicePixelRatio, current);
    if (target === current) return;
    this.pendingBufferRatio = target;
    this.requestFrame();
  };
  setHighFrameRate(enabled: boolean) {
    this.quality.setHighFrameRate(enabled);
  }
  get targetFps() {
    return this.quality.targetFps;
  }
  point(clientX: number, clientY: number, requireInside = false): Point | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (requireInside && (clientX < rect.left || clientX > rect.right ||
        clientY < rect.top || clientY > rect.bottom)) return null;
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
  private previewBuilding(id: CardId, evolved: boolean) {
    const native = (evolved && this.buildings.make("evo-" + id, "blue")) || this.buildings.make(id, "blue");
    if (native) {
      const group = new T.Group();
      native.mesh.quaternion.copy(this.camera.quaternion);
      group.userData.artwork = native.asset.data.textures[0].file;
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
    boosted = false,
    cost: number | null = null,
    evolved = false,
  ) {
    // The HUD repeatedly hides an already absent preview while paused or idle.
    if (!id && !this.placement) return;
    this.requestFrame();
    this.placement = id ? { card: id, point, valid, reason, boosted, cost, evolved } : null;
    this.block.visible = !!id;
    this.riverBlock.visible = placementTerritory(id, true).river;
    this.cursor.visible = !!id && !!point;
    const previewVersion = this.battle?.deploymentVersion ?? this.battle?.rulesVersion ?? CURRENT_RULES;
    const ranges = id ? placementRanges(id, previewVersion) : { inner: 0, outer: 0 };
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
      this.guide.show();
      return;
    }
    this.cursor.position.set(point.x - 9, 0.2, point.y - 16);
    const card = cardsForRules(previewVersion)[id];
    const radius = ranges.outer;
    this.rangeRing.scale.set(radius, radius, 1);
    (this.rangeRing.material as T.MeshBasicMaterial).color.setHex(
      valid ? 0x9bffca : 0xff536a,
    );
    const yBounds = this.battle?.nativeGroundDeployment
      ? deploymentYBounds(id, this.battle.entities, "blue", point.x, this.battle.nativeArmyViewMirrored, previewVersion) : undefined;
    // An evolved Mirror can request a family that was absent at match start.
    if (evolved && this.art.includeEvolution(id)) this.loadMatchArt();
    const hero = !boosted && this.battle?.hero === id ? this.battle.hero : undefined;
    if (card.kind !== "spell") this.deployment.show(id, point, valid, previewVersion, this.battle?.nativeArmyViewMirrored, yBounds, cost, evolved, hero);
    else this.deployment.object.visible = false;
    const aim = valid && evolved && card.kind !== "spell"
      ? this.guide.show(card, this.deployment.positions, previewVersion)
      : this.guide.show();
    this.placementFeedback.classList.toggle("invalid", !valid);
    this.placementFeedback.classList.toggle("with-guide", !!aim);
    // Use the quoted hand cost, including Mirror and variable-cost cards.
    const amount = valid && cost !== null ? String(cost) : undefined;
    if (this.placementFeedback.dataset.cost !== amount) {
      if (amount === undefined) delete this.placementFeedback.dataset.cost;
      else this.placementFeedback.dataset.cost = amount;
    }
    const level = this.battle?.levels
      ? boosted ? copyLevel(this.battle.battleLevel("blue","mirror")) : this.battle.battleLevel("blue",id)
      : boosted ? copiedLevel : baseLevel;
    const feedback = valid
      ? `${card.name}${card.count > 1 ? ` ×${card.count}` : ""} · Level ${level}${id === "mortar" ? ` · Blind spot radius: ${ranges.inner} tiles` : ""}${aim ? "\n" + aim.label : ""}`
      : reason || "Cannot deploy here";
    if (this.placementFeedback.textContent !== feedback)
      this.placementFeedback.textContent = feedback;
  }
  private positionPlacementFeedback() {
    const placement = this.placement;
    if (!placement?.point) return;
    const { card, point } = placement;
    const airborne = CARD_MAP[card].air || (placement.evolved && card === "royal-hogs");
    const height = airborne ? entityVisualHeight({ card, air: true }, this.battle?.rulesVersion) + 3.2 : 3.2;
    const { x, y } = this.guide.labelY === undefined
      ? this.screen(point.x, point.y, height)
      : this.screen(point.x, this.guide.labelY, this.guide.object.position.y);
    if (x !== this.placementFeedbackX) {
      this.placementFeedbackX = x;
      this.placementFeedback.style.setProperty("--placement-x", `${x}px`);
    }
    if (y !== this.placementFeedbackY) {
      this.placementFeedbackY = y;
      this.placementFeedback.style.setProperty("--placement-y", `${y}px`);
    }
  }
  /** The simulation advances 30 times a second. `lead` is the time since its
   * latest tick, so moving bodies and shots continue at the display rate. */
  render(dt: number, time: number, effectDelta = dt, lead = 0) {
    if (this.destroyed || this.contextLost) return;
    // Consume before drawing so callbacks can request a subsequent frame.
    this.frameRequested = false;
    this.lastReducedMotion = this.reducedMotionValue;
    this.updateWaterWaves(dt, time);
    this.flagUniforms.uFlagTime.value = time;
    const b = this.battle;
    if (!b) return;
    if (this.pendingBufferRatio !== undefined) {
      this.renderer.setDrawingBufferSize(this.width, this.height, this.pendingBufferRatio);
      this.pendingBufferRatio = undefined;
      // Three rounds the viewport but floors the canvas size. Use the backbuffer bounds.
      this.renderer.setRenderTarget(null);
    }
    const dampAlpha = dt > 0 ? 1 - Math.exp(-25 * dt) : 0;
    const frame = this.frameEntities;
    frame.begin(b.entities);
    let blueChef = false, redChef = false;
    let liveTowers = 0;
    let towerMask = 0;
    // Bitmask of active visual features found during this single entity pass:
    // 2:deploy 4:bats 8:banditDash 16:clone 32:cold 64:poison 128:rage
    // 256:buffedStructure 1024:moveFx 2048:continuousFx
    let entityFlags = 0;
    const entities = b.entities;
    for (let i = 0; i < entities.length; i++) {
      const entity = frame.index(i);
      if (entity.hp <= 0) continue;
      const kind = entity.kind;
      const card = entity.card;
      if (kind === "tower") {
        liveTowers++;
        if (entity.towerTroop === "chef" || entity.cooking !== undefined) {
          if (entity.team === "blue") blueChef = true;
          else redChef = true;
        }
        const bit =
          (entity.team === "red" ? 3 : 0) +
          (entity.king ? 0 : entity.lane === "left" ? 1 : 2);
        towerMask |= 1 << bit;
      }
      if (kind === "troop") {
        if (
          !entity.clone &&
          entity.age - (entity.deployVisualDelay ?? 0) < 1
        )
          entityFlags |= 2;
        if (card === "bats") entityFlags |= 4;
        else if (card === "bandit" && entity.dash) entityFlags |= 8;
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
      if (entity.vineStarted !== undefined) entityFlags |= 4096;
      if (kind !== "tower") {
        if (movementEffect(card)) entityFlags |= 1024;
        if (continuousEffect(card)) entityFlags |= 2048;
      }
    }
    this.shake.consume(b.audioEvents, b.seed, b.time);
    this.shake.step(effectDelta, this.reducedMotionValue);
    // Native effect points share the renderer's existing 30-points-per-tile
    // art scale. Projection shifts preserve ray picking and HUD crown anchors.
    const shakeX = this.shake.offsetX;
    const shakeY = this.shake.offsetY;
    if (shakeX || shakeY) {
      const pixelsPerUnit =
        this.width / (this.camera.right - this.camera.left) / 30;
      this.camera.setViewOffset(
        this.width,
        this.height,
        -shakeX * pixelsPerUnit,
        -shakeY * pixelsPerUnit,
        this.width,
        this.height,
      );
      this.projectionVersion++;
    } else if (this.camera.view?.enabled) {
      this.camera.clearViewOffset();
      this.projectionVersion++;
    }
    // Authored effects use elapsed presentation time. Movement and spark
    // particle integration keep the bounded step supplied separately.
    this.destruction.advance(effectDelta);
    const towerRubbleDirty =
      towerMask !== this.lastTowerMask ||
      b.nativeTowerLayout !== this.lastTowerLayout ||
      this.rubble.size !== 6 - liveTowers;
    if (towerRubbleDirty) {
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
      this.lastTowerMask = towerMask;
      this.lastTowerLayout = b.nativeTowerLayout;
    }
    const unitArr = this.unitArr;
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      const eid = e.id;
      let v =
        (eid >>> 0) < 8192 && (eid | 0) === eid
          ? unitArr[eid]
          : this.units.get(eid);
      if (!v) {
        // Peer snapshots hide the other deck. Request newly revealed units
        // only on first appearance, even for large swarms.
        if (e.card !== "tower") {
          const changed = this.art.include(e.card);
          if ((e.hero && this.art.includeHero(e.hero)) || (e.evolved && this.art.includeEvolution(e.card)) || changed) this.loadMatchArt();
        }
        let object: T.Group,
          model: Model | undefined,
          sprite: AnimatedSprite | undefined,
          shadow: T.Mesh | undefined,
          towerArcher: AnimatedSprite | undefined,
          buildingSprite: BuildingSprite | undefined,
          art: T.Mesh | undefined;
        const heroBuilding = e.kind === "building" && heroSprite(e);
        const useHeroBuilding = heroBuilding && this.sprites.assets.has(heroBuilding);
        const tower = this.towerArt.get(
          `${e.king ? "king" : "princess-base"}-${e.team}`,
        );
        if (
          e.kind === "tower" &&
          (buildingSprite =
            this.buildings.make(
              e.king ? "king" : "princess",
              e.team,
              b.collectorSkin && e.team === (b.nativeArmyViewMirrored ? "red" : "blue"),
            ) ??
            undefined)
        ) {
          object = new T.Group();
          object.add(buildingSprite.mesh);
          if (buildingSprite.princess) {
            // Keep princess base and front battlements as sibling billboards so
            // SpriteBatcher can batch either layer without hiding its sibling.
            const front = buildingSprite.princess.front;
            front.position
              .set(0, 0, 0.02)
              .applyQuaternion(this.camera.quaternion);
            front.quaternion.copy(this.camera.quaternion);
            object.add(front);
          }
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
          !useHeroBuilding && (buildingSprite = this.buildings.make(
            e.evolved && this.buildings.assets.has("evo-" + e.card) ? "evo-" + e.card : e.card, e.team) ?? undefined)
        ) {
          object = new T.Group();
          object.add(buildingSprite.mesh);
        } else if (
          !useHeroBuilding && (e.card === "cannon" || e.card === "tesla") &&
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
        } else if (e.kind !== "tower" && e.card !== "tower" && CARD_MAP[e.card].portrait &&
            e.card !== "heal" && e.card !== "furnace" && e.card !== "three-musketeers" &&
            !this.sprites.assets.has(this.sprites.sourceFor(e))) {
          object = new T.Group();
          art = this.portraitBody(e, CARD_MAP[e.card].portrait!);
          object.add(art);
        } else if (e.kind === "tower") object = towerModel(e.team, !!e.king);
        else if (e.kind === "building" && !this.sprites.assets.has(this.sprites.sourceFor(e)))
          object = buildingModel(e.card as CardId, e.team);
        else {
          sprite = this.sprites.make(this.sprites.sourceFor(e)) ?? undefined;
          if (sprite) {
            object = new T.Group();
            sprite.mesh.quaternion.copy(this.camera.quaternion);
            sprite.mesh.matrixAutoUpdate = false;
            sprite.mesh.matrixWorldAutoUpdate = false;
            object.add(sprite.mesh);
            shadow = new T.Mesh(this.shadowGeometry, e.evolved ? this.evolutionMaterial : this.shadowMaterial);
            shadow.scale.setScalar(e.radius * 1.2);
            shadow.rotation.x = -Math.PI / 2;
            shadow.position.set(0, 0.02, 0);
            shadow.updateMatrix();
            shadow.matrixWorld.copy(shadow.matrix);
            shadow.matrixAutoUpdate = false;
            shadow.matrixWorldAutoUpdate = false;
            object.add(shadow);
          } else {
            model = troopModel(e.card as CardId, e.team);
            object = model.group;
          }
        }
        if (e.kind === "tower" && e.towerTroop && !this.sprites.assets.has(`tower-${e.towerTroop}`)) {
          const avatar=this.portraitBody(e,"tower-"+e.towerTroop);
          avatar.position.y=buildingSprite?.princess?.height??1.6;
          avatar.material.transparent=true;
          avatar.material.depthTest=false;
          avatar.renderOrder=2;
          avatar.quaternion.copy(this.camera.quaternion);
          object.add(avatar);
        } else if (e.kind === "tower" && !e.king) {
          const archer =
            this.sprites.make(`tower-${e.towerTroop ?? "princess"}`) ?? this.sprites.make("archers");
          if (archer) {
            towerArcher = archer;
            archer.mesh.position.set(0, 1.6, -0.15);
            if (buildingSprite?.princess) {
              // Preserve screen placement in the tower's billboard plane, with
              // the character between the native base and front battlements,
              // mounted as a sibling so batching the base never hides the archer.
              archer.mesh.position.set(0, e.towerTroop === "duchess" ? 2.6 : buildingSprite.princess.height, 0);
              archer.mesh.position.applyQuaternion(
                this.scratchQuat.copy(this.camera.quaternion).invert(),
              );
              archer.mesh.position.z = 0.01;
              archer.mesh.position.applyQuaternion(this.camera.quaternion);
              archer.mesh.quaternion.copy(this.camera.quaternion);
              object.add(archer.mesh);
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
        object.position.set(e.x - 9, entityVisualHeight(e, b.rulesVersion), e.y - 16);
        object.matrixAutoUpdate = false;
        object.matrixWorldAutoUpdate = false;
        this.scene.add(object);
        v = {
          object,
          stride: startStride(this.arrivals?.get(e.id)),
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
          if (buildingSprite?.asset.materials.length === 2)
            label.dataset.skin = "1057";
          label.innerHTML = "<span></span><i><b></b></i>";
          this.labels.append(label);
          v.label = label;
          if (e.towerTroop === "duchess" || (e.king && (e.team === "blue" ? blueChef : redChef)))
            v.meter = new TowerMeter(label, !!e.king);
        } else {
          const ring = new T.Mesh(this.ringGeometry, this.ringMaterials[e.team]);
          ring.scale.setScalar(e.radius);
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(0, 0.03, 0);
          ring.updateMatrix();
          ring.matrixWorld.copy(ring.matrix);
          ring.matrixAutoUpdate = false;
          ring.matrixWorldAutoUpdate = false;
          object.add(ring);
          v.ring = ring;
          v.nativeHealth = this.health.make(e) ?? undefined;
          if (v.nativeHealth) {
            v.nativeHealth.mesh.quaternion.copy(this.camera.quaternion);
            v.nativeHealth.mesh.matrixAutoUpdate = false;
            v.nativeHealth.mesh.matrixWorldAutoUpdate = false;
            v.nativeHealth.mesh.updateMatrixWorld = noopUpdateMatrixWorld;
            this.scene.add(v.nativeHealth.mesh);
            // Sprite-only troops with native health manage every child matrixWorld
            // directly, so skip Three.js's recursive scene-graph matrix traversal.
            if (v.sprite && !v.model && !v.building && !v.art && !v.archer)
              object.updateMatrixWorld = noopUpdateMatrixWorld;
          } else {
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
        if (canJumpRiver(e.card, b.rulesVersion)) v.crossing = new RiverCrossing(b.rulesVersion);
        this.units.set(e.id, v);
        if ((e.id >>> 0) < 8192 && (e.id | 0) === e.id) unitArr[e.id] = v;
        this.visualList.push(v);
        if (v.model) {
          this.fallbackModelCount++;
          this.renderer.shadowMap.needsUpdate = true;
        }
      }
      const target = frame.get(e.target);
      const aim = e.nativeLostAttack === "point" && e.pendingAttack && (!target || target.hp <= 0)
        ? e.pendingAttack.lastPoint : target;
      const landing = v.crossing?.advance(e, b.seed, b.time);
      if (landing) this.destruction.burst(
        landing.effect,
        this.scratchVec2.set(landing.x - 9, 0.06, landing.y - 16),
        landing.seed,
        e.team,
        landing.age,
      );
      this.updateUnit(v, e, aim, dt, dampAlpha, time, lead);
      if (e.card === "mighty-miner") {
        // The sprite and shadow batchers draw independently of the parent.
        v.object.visible = !e.tunneling;
        if (v.sprite) v.sprite.mesh.visible = !e.tunneling;
        if (v.shadow) v.shadow.visible = !e.tunneling;
        if (v.ring) v.ring.visible = !e.tunneling;
      }
    }
    if (this.units.size > entities.length) {
      let removedAny = false;
      for (const [id, v] of this.units) {
        if (!frame.get(id)) {
          this.scene.remove(v.object);
          this.disposeObject(v.object);
          v.label?.remove();
          if (v.nativeHealth) this.scene.remove(v.nativeHealth.mesh);
          this.units.delete(id);
          if ((id >>> 0) < 8192 && (id | 0) === id) unitArr[id] = undefined;
          removedAny = true;
          if (v.model) {
            this.fallbackModelCount--;
            this.renderer.shadowMap.needsUpdate = true;
          }
        }
      }
      if (removedAny) {
        this.visualList.length = 0;
        for (const v of this.units.values()) this.visualList.push(v);
      }
    }
    this.unitMeters.finishFrame(this.width);
    if (frame.infernos.length || this.infernoBeams.hasActive)
      this.infernoBeams.update(frame, this.camera, b.rulesVersion, this.drawnPosition);
    this.minerTrails.update(b.projectiles, this.camera, lead);
    const liveShots = this.liveShots;
    liveShots.clear();
    const projectiles = b.projectiles;
    for (let pIdx = 0; pIdx < projectiles.length; pIdx++) {
      const p = projectiles[pIdx];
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
            (p.elapsed ?? 0) + lead,
          );
          this.trailCycles.set(p.id, 0);
        }
        continue;
      }
      this.bombFuses.show(p, this.labels);
      liveShots.add(p.id);
      let shot = this.shots.get(p.id);
      if (!shot) {
        shot = makeProjectile(p, this.effects, this.sprites);
        this.shots.set(p.id, shot);
        this.scene.add(shot.object);
      }
      const candidate = frame.get(p.target);
      const target = candidate && candidate.hp > 0 ? candidate : undefined;
      updateProjectile(shot, p, this.effects, this.camera, target, lead);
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
            age + lead,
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
            age + lead,
          );
        this.trailCycles.set(p.id, cycle);
      }
      if (p.style === "bowler" && !p.splash && p.speed && this.effects.asset) {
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
            age + lead,
          );
        this.trailCycles.set(p.id, cycle);
      }
      if (p.style === "executioner" && p.speed && this.effects.asset &&
          !this.trailCycles.has(p.id)) {
        this.destruction.burstAlong(
          "trail:executioner",
          (seconds) => executionerFlightPoint(p, seconds),
          executionerFlightSeconds(p),
          0, b.seed ^ p.id, p.team, (p.elapsed ?? 0) + lead,
        );
        this.trailCycles.set(p.id, 0);
      }
      if (p.style === "sparky" && p.speed && this.effects.asset &&
          !this.trailCycles.has(p.id)) {
        this.destruction.burstAlong(
          "trail:sparky",
          (seconds) => curvedFlightPoint(p, seconds),
          p.duration, 0, b.seed ^ p.id, p.team, (p.elapsed ?? 0) + lead,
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
            (p.elapsed ?? 0) + lead,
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
            (p.elapsed ?? 0) + lead,
          );
          this.trailCycles.set(p.id, 0);
        }
      }
      if ((p.style === "lava-hound" || p.style === "lava-pup") &&
          p.speed && this.effects.asset && !this.trailCycles.has(p.id)) {
        this.destruction.burstAlong(
          p.style === "lava-hound" ? "trail:lava-hound" : "trail:lava-pup",
          (seconds) => curvedFlightPoint(p, seconds),
          p.duration, 0, b.seed ^ p.id, p.team, (p.elapsed ?? 0) + lead,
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
            (p.elapsed ?? 0) + lead,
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
    this.bombFuses.finishFrame();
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
      if (event.voidPulse) {
        const {targets,last} = event.voidPulse;
        const layer = targets.length===1 ? spellLayers.beam3 : targets.length<=4 ? spellLayers.beam2 : spellLayers.beam1;
        for (const point of targets) {
          const beam = this.impact(layer.clip,this.scratchVec3.set(point.x-9,0.3,point.y-16),11/30,eventAge);
          beam?.mesh.scale.setScalar(layer.scale);
        }
        if (last) {
          const exit = this.impact(spellLayers.exit.clip,this.scratchVec3.set(ex,0.22,ez),12/30,eventAge-event.voidPulse.exitDelay);
          if (exit) {
            exit.mesh.rotation.set(-Math.PI/2,0,0);
            exit.mesh.scale.setScalar(spellLayers.exit.scale);
          }
        }
        continue;
      }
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
        if (event.card === "three-musketeers") {
          const atlas = this.sprites.assets.get(event.card);
          const name = event.effect === "hit:squad-melee" ? "melee-hit" : "ranged-hit";
          const clip = atlas?.data.clips[name];
          if (clip) {
            const hit = this.impact(name, impactPosition, clip.frames.length / clip.fps, eventAge, atlas);
            // Overlapping melee flashes share a troop sheet and its actor scale.
            if (hit) hit.mesh.scale.setScalar(0.65);
            continue;
          }
        }
        const nativeImpact = event.effect === "hit:squad-melee" ? impactEffect("musketeer") :
          event.effect === "dash-charge:bandit" || event.effect === "dash-launch:bandit"
          ? undefined : event.effect ?? impactEffect(event.card ?? "");
        if (nativeImpact && this.effects.asset) {
          if (event.card === "arrows" && event.arrowVolley) {
            const offsets = arrowOffsets(
              event.arrowVolley.projectileId,
              event.arrowVolley.staggered,
              event.team,
              (b.deploymentVersion ?? b.rulesVersion) >= DIRECT_RULES,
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
              nativeImpact === "heal" ? "heal-spirit" : nativeImpact,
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
        const profile = event.card === "furnace" && b.rulesVersion >= FURNACE_RULES
          ? "fire-spirits" : event.card ?? "";
        const effect = deathEffect(profile, !!site?.king);
        if (effect)
          this.destruction.burst(
            effect,
            this.scratchVec2.set(
              ex,
              event.card && event.card !== "tower"
                ? entityVisualHeight({ card: event.card, air: !!CARD_MAP[event.card].air }, b.rulesVersion)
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
        impact.sprite.mesh.visible = age >= 0;
        if (age >= 0) this.effects.animate(impact.sprite, age);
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
      b.rulesVersion,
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
      const moveBursts = this.movementEffects.consume(entities, b.seed, b.time, b.rulesVersion);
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
    this.chargeMarkers.update(entities, this.destruction.time, this.width, this.drawnPosition);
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
    this.spellAreas.update(b.areas,this.camera);
    if ((entityFlags & 4096) || this.vineWraps.active) this.vineWraps.update(entities,b.time,this.camera);
    if (b.hero === "mega-minion" || this.warpMarker) this.updateWarpMarker(b);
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
        b.tick,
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
        b.tick,
      );
    this.spriteFilters.syncMatrices(this.camRot);
    this.destruction.update(0, this.camera);
    this.deployment.render(time, this.camera);
    this.positionPlacementFeedback();
    if (this.fallbackModelCount > 0) this.renderer.shadowMap.needsUpdate = true;
    try {
      const visuals = this.visualList;
      if (visuals.length >= 2) this.spriteBatcher.prepare(visuals, this.camera);
      else this.spriteBatcher.idle();
      if (visuals.length >= 8) this.groundBatcher.prepare(visuals);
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
  private impact(name: string, position: T.Vector3, life: number, age = 0, source?: SpriteAsset) {
    if (this.impacts.length >= 120 || !this.battle || age >= life) return null;
    const sprite = this.effects.make(name, source);
    if (!sprite) return null;
    sprite.mesh.position.copy(position);
    sprite.mesh.quaternion.copy(this.camera.quaternion);
    this.scene.add(sprite.mesh);
    this.impacts.push({ sprite, start: this.destruction.time - age, life });
    return sprite;
  }
  private updateWarpMarker(b: Battle) {
    const caster = b.entities.find(e=>e.hp > 0 && e.hero === "mega-minion" && e.warpTarget !== undefined);
    const origin = caster?.returnX !== undefined;
    const target = caster && b.warpMark(caster);
    if (!caster || (!origin && !target) || b.winner) {
      if (this.warpMarker) this.warpMarker.hidden = true;
      return;
    }
    if (!this.warpMarker) {
      const marker = this.warpMarker = document.createElement("img");
      marker.className = "warp-marker";
      marker.src = import.meta.env.BASE_URL + "assets/ui/abilities/warp-target.png";
      marker.alt = "";
      this.labels.append(marker);
    }
    const marker = this.warpMarker;
    marker.hidden = false;
    marker.dataset.mark = origin ? "origin" : "target";
    const x = origin ? caster.returnX! : target!.x;
    const y = origin ? caster.returnY! : target!.y;
    const z = origin ? 0 : entityVisualHeight(target!,b.rulesVersion);
    const point = this.screen(x,y,z);
    const tile = Math.abs(this.screen(x+1,y,z).x - point.x);
    marker.width = Math.round(tile * (origin ? 3 : Math.max(3,target!.radius*5)));
    marker.style.transform = `translate(${point.x}px,${point.y}px) translate(-50%,-59%)`;
  }

  private healthHeight(v: Visual, e: Entity) {
    let height = 1.9;
    if (e.burrow) height = 0.65 + e.burrow.exposure * 2.05;
    else if (v.sprite) {
      const { data, scale } = v.sprite.asset;
      const offset = this.health.data?.profiles[e.card]?.offsetY ?? 0;
      const top = (data.anchor[1] - data.bounds[1]) * scale;
      // Sprites face the camera. A world-Y offset alone is foreshortened
      // by the camera tilt, so the badge can hide a small troop entirely.
      const clearance = (top + 6 * this.pixelsToWorld) / this.camRot[5];
      height = Math.max(clearance, top + 0.35 + offset * scale * 0.5);
    }
    return height;
  }
  private updateUnit(
    v: Visual,
    e: Entity,
    target: Point | undefined,
    dt: number,
    dampAlpha: number,
    time: number,
    lead: number,
  ) {
    const o = v.object;
    const y = entityVisualHeight(e, this.battle?.rulesVersion) + (e.hurlHeight ?? 0);
    const oldX = o.position.x,
      oldZ = o.position.z;
    let tx = e.x - 9;
    let tz = e.y - 16;
    const motion = e.kind === "tower" ? undefined
      : (v.motion ??= startMotion(this.battle!.tick, e.x, e.y));
    if (motion) {
      trackMotion(motion, this.battle!.tick, e.x, e.y);
      tx += motion.vx * lead;
      tz += motion.vy * lead;
    }
    let ox: number, oz: number;
    if (e.age < 0.1 || e.kind === "tower") {
      ox = tx;
      oz = tz;
    } else if (dampAlpha === 0) {
      ox = oldX;
      oz = oldZ;
    } else {
      ox = oldX + (tx - oldX) * dampAlpha;
      oz = oldZ + (tz - oldZ) * dampAlpha;
    }
    o.position.x = ox;
    o.position.z = oz;
    const stride = v.stride;
    const stepX = ox - oldX, stepZ = oz - oldZ;
    // Settling back after a sudden stop is not a step in the other direction.
    trackStride(stride, dt, stepX, stepZ, !!motion && !motion.rawX && !motion.rawY &&
      stepX * motion.headingX + stepZ * motion.headingY < 0);
    const { moving, dx, dz } = stride;
    const jump = v.crossing?.heightAt(ox + 9, oz + 16) ?? 0;
    const animationTime = e.animationTime ?? time;
    const oy =
      y +
      (e.air
        ? Math.sin((animationTime + lead) * 4 + e.id) * 0.12
        : moving && e.kind === "troop"
          ? Math.abs(Math.sin((animationTime + lead) * 9 + e.id)) * 0.05
          : 0);
    o.position.y = v.model ? oy + jump : oy;
    if ((v.shadow || v.ring) && (v.groundX !== ox || v.groundZ !== oz)) {
      v.groundX = ox;
      v.groundZ = oz;
      if (v.shadow) {
        const sm = v.shadow.matrixWorld.elements;
        sm[12] = ox;
        sm[13] = 0.22;
        sm[14] = oz;
        v.shadow.userData.worldVersion = ++this.worldVersionSerial;
      }
      if (v.ring) {
        const rm = v.ring.matrixWorld.elements;
        rm[12] = ox;
        rm[13] = 0.23;
        rm[14] = oz;
        v.ring.userData.worldVersion = ++this.worldVersionSerial;
      }
    }
    if (v.sprite) {
      if (e.evolved || e.hero || e.heroAppearance || e.card === "dark-prince" || e.card === "guards" || e.card === "broken-cannon") {
        const source = this.sprites.sourceFor(e);
        if (v.sprite.asset !== this.sprites.assets.get(source)) {
          const next = this.sprites.make(source);
          if (next) {
            o.remove(v.sprite.mesh);
            next.mesh.quaternion.copy(this.camera.quaternion);
            next.mesh.matrixAutoUpdate = false;
            next.mesh.matrixWorldAutoUpdate = false;
            o.add(next.mesh);
            v.sprite = next;
            v.spriteX = NaN;
          }
        }
      }
      v.sprite.mesh.position.x = 0;
      v.sprite.mesh.position.y = jump;
      this.motionVec.x = dx;
      this.motionVec.y = dz;
      this.sprites.update(
        v.sprite,
        e,
        target,
        moving,
        time,
        this.camera,
        this.motionVec,
        this.battle?.rulesVersion,
      );
      const sm = v.sprite.mesh.scale;
      const sx = sm.x,
        sy = sm.y;
      const wy = oy + jump;
      if (
        v.sprite.mesh.userData.worldVersion === 0 ||
        v.spriteX !== ox ||
        v.spriteY !== wy ||
        v.spriteZ !== oz ||
        v.spriteSx !== sx ||
        v.spriteSy !== sy
      ) {
        v.spriteX = ox;
        v.spriteY = wy;
        v.spriteZ = oz;
        v.spriteSx = sx;
        v.spriteSy = sy;
        const r = this.camRot;
        const m = v.sprite.mesh.matrixWorld.elements;
        m[0] = r[0] * sx;
        m[1] = r[1] * sx;
        m[2] = r[2] * sx;
        m[3] = 0;
        m[4] = r[4] * sy;
        m[5] = r[5] * sy;
        m[6] = r[6] * sy;
        m[7] = 0;
        m[8] = r[8] * sy;
        m[9] = r[9] * sy;
        m[10] = r[10] * sy;
        m[11] = 0;
        m[12] = ox;
        m[13] = wy;
        m[14] = oz;
        m[15] = 1;
        v.sprite.mesh.userData.worldVersion = ++this.worldVersionSerial;
      }
    }
    if (v.building)
      this.buildings.update(
        v.building,
        e,
        target,
        this.camera,
        time,
        this.battle?.rulesVersion,
      );
    if (v.archer) {
      this.sprites.update(v.archer, e, target, false, time, this.camera);
      if (v.building?.attached) {
        const q = v.archer.mesh.quaternion;
        if (q.x !== 0 || q.y !== 0 || q.z !== 0 || q.w !== 1) q.identity();
      }
    }
    if (v.art) {
      const q = v.art.quaternion;
      const cq = this.camera.quaternion;
      if (q.x !== cq.x || q.y !== cq.y || q.z !== cq.z || q.w !== cq.w)
        q.copy(cq);
      if (e.kind !== "tower") {
        const pulse = e.attack > 0 ? Math.sin(e.attack / e.interval * Math.PI) * 0.13 : 0;
        v.art.scale.setScalar((1 + pulse) * (e.deploy > 0 ? Math.max(0.2, 1 - e.deploy) : 1));
      }
      v.art.renderOrder = 1;
    }
    if (v.nativeHealth && (e.banner || e.tunneling)) {
      v.nativeHealth.mesh.visible = false;
      v.nativeHealth.lastVisible = undefined;
    } else if (v.nativeHealth) {
      const nh = v.nativeHealth;
      if (
        nh.lastVisible === false &&
        nh.lastHp === e.hp &&
        nh.lastMaxHp === e.maxHp &&
        nh.lastShield === (e.shield ?? 0) &&
        nh.lastMaxShield === (e.maxShield ?? 0) &&
        nh.lastExposed === (!e.burrow || e.burrow.exposure > 0) &&
        nh.lastYoung === (e.age < 2.5)
      ) {
        // Hidden health bar with unchanged vitals needs no position or transform update.
      } else {
        const height = this.healthHeight(v, e);
        this.healthPosition.set(ox, oy + height + jump, oz);
        this.health.update(
          nh,
          e,
          this.camera,
          this.healthPosition,
          this.pixelsToWorld,
          this.camRot,
          this.nextWorldVersion,
        );
      }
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
      const q = v.health.quaternion;
      const cq = this.camera.quaternion;
      if (q.x !== cq.x || q.y !== cq.y || q.z !== cq.z || q.w !== cq.w)
        q.copy(cq);
      v.healthFill.scale.x = e.hp / e.maxHp;
      v.healthFill.position.x = -(1 - e.hp / e.maxHp) * 0.425;
    }
    if (e.evolved || e.spawnIndex !== undefined || e.card === "elixir-collector") {
      const battle = this.battle!;
      const status = evolutionStatus(e, battle.time, battle.rulesVersion) ?? productionStatus(e, battle);
      if (status) {
        const native = v.nativeHealth;
        const height = native?.mesh.visible ? native.lastPosY! : oy + jump + this.healthHeight(v, e);
        const center = this.screen(ox + 9, oz + 16, height);
        this.unitMeters.update(this.labels, e, status, center, native?.mesh.visible ? 11 : v.health?.visible ? 5 : 0);
      }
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
    // Sprite-only troops write world matrices directly on their child meshes.
    if (!v.sprite || v.health) {
      o.updateMatrix();
      o.matrixWorld.copy(o.matrix);
    }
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
        const p = this.screen(e.x, e.y, native && e.team === "blue" ? 0.25 : e.towerTroop ? 5.8 : 4);
        let y = native ? Math.min(this.height - 48, Math.max(18, p.y)) : p.y;
        if (native && !e.king) {
          // Keep both tower badges clear of the central crown and the controls
          // when the hand and replay timeline compress the battlefield.
          const half = this.width / 2;
          const spread = Math.min(57, half - 45);
          p.x = e.x < 9 ? Math.min(p.x, half - spread) : Math.max(p.x, half + spread);
          if (e.team === "blue") y = Math.min(y, this.height - 73);
          else if (this.width < 365) y = Math.max(y, 59);
        }
        if (v.meter && e.king) {
          v.labelCenter = { x: p.x, y };
          v.meter.place(v.labelCenter, this.height, e.team);
        }
        const transform = `translate(${p.x}px,${y}px) translate(-50%,-50%)`;
        if (v.labelTransform !== transform) {
          v.label.style.transform = transform;
          v.labelTransform = transform;
        }
      }
      if (v.meter) {
        if (!e.king) v.meter.daggers(e);
        else {
          const b = this.battle!;
          const { progress, target: unit } = v.meter.cook(e, b.entities, b.time);
          if (unit && progress !== undefined && progress >= 0) {
            const t = this.reducedMotionValue ? 1 : Math.min(1, progress);
            const position = this.screen(
              e.x + (unit.x - e.x) * t, e.y + (unit.y - e.y) * t,
              4 + (entityVisualHeight(unit, b.rulesVersion) - 2) * t + 16 * t * (1 - t),
            );
            position.x -= v.labelCenter!.x;
            position.y -= v.labelCenter!.y;
            v.meter.serve(position);
          } else v.meter.serve();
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
    this.field?.material.map?.dispose();
    this.field?.material.dispose();
    this.reducedMotion.removeEventListener?.(
      "change",
      this.onReducedMotionChange,
    );
    this.observer.disconnect();
    this.pixelRatioQuery?.removeEventListener("change", this.onPixelRatio);
    this.spriteBatcher.clear();
    this.groundBatcher.clear();
    for (const material of this.portraitMaterials.values()) {
      material.map?.dispose();
      material.dispose();
    }
    this.portraitMaterials.clear();
    this.shadowGeometry.dispose();
    this.ringGeometry.dispose();
    this.evolutionMaterial.dispose();
    this.shadowMaterial.dispose();
    this.ringMaterials.blue.dispose();
    this.ringMaterials.red.dispose();
    for (let i = 0; i < this.prewarmMaterials.length; i++)
      this.prewarmMaterials[i].dispose();
    this.prewarmMaterials.length = 0;
    this.releaseEffectWarmups();
    for (let i = 0; i < this.sceneryMaterials.length; i++)
      this.sceneryMaterials[i].dispose();
    this.sceneryMaterials.length = 0;
    for (let i = 0; i < this.sceneryTextures.length; i++)
      this.sceneryTextures[i].dispose();
    this.sceneryTextures.length = 0;
    this.visualList.length = 0;
    this.unitArr.length = 0;
    this.frameEntities.begin([]);
    this.particles.destroy();
    this.scene.traverse((o) => {
      if (o instanceof T.Mesh && !o.geometry.userData.shared)
        o.geometry.dispose();
    });
    this.blindSpot.dispose();
    this.guide.dispose();
    this.unitMeters.clear();
    this.bombFuses.clear();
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
    this.vineWraps.clear();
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
