import { EXTRA_CARDS, EXTRA_CHILDREN } from "../game/extra-card-ids";
import { spiritHealing } from "../game/spirit-healing";
import archivedHeal from "../game/heal-data.json" with { type: "json" };
import * as T from "three";
import definitions from "./destruction-data.json" with { type: "json" };
import { makeMaterial, effectMaterials, spriteGeometry } from "./sprites";
import type { EffectLibrary } from "./effects";
import type { Team } from "../game/engine";
import {
  particleTailPoseInto,
  rotatedSpriteHeight,
  type ParticleTailOut,
} from "./particle-tail";

type Emitter = (typeof definitions.emitters)[keyof typeof definitions.emitters];
export type DeathEffect = keyof typeof definitions.effects;
export type ImpactEffect = keyof typeof definitions.impacts;
export type TrailEffect = `trail:${keyof typeof definitions.trails}`;
export type LaunchEffect = `launch:${keyof typeof definitions.launches}`;
export type MovementEffect = `move:${keyof typeof definitions.movements}`;
export type ContinuousEffect =
  `continuous:${keyof typeof definitions.continuities}`;
export type ChargeEffect = `charge:${keyof typeof definitions.charges}`;
export type LandingEffect = `land:${keyof typeof definitions.landings}`;
type DeploymentCard = keyof typeof definitions.deployments;
export type DeploymentEffect = `deploy:${DeploymentCard}`;
type NativeEffect =
  | "heal-spirit"
  | DeathEffect
  | ImpactEffect
  | TrailEffect
  | LaunchEffect
  | MovementEffect
  | ContinuousEffect
  | ChargeEffect
  | LandingEffect
  | DeploymentEffect;
// Two native Zaps plus a full Skeleton Army swarm schedule 1,028 particles.
// Keep the cap bounded while retaining every authored fragment in that scene.
const MAX_NATIVE_PARTICLES = 1280;
let effectMapsReady = false;
const DEPLOYMENT_EFFECT_MAP: Record<string, DeploymentEffect> =
  Object.create(null);
const IMPACT_EFFECT_MAP: Record<string, ImpactEffect> = Object.create(null);
const LAUNCH_EFFECT_MAP: Record<string, LaunchEffect> = Object.create(null);
const MOVEMENT_EFFECT_MAP: Record<string, MovementEffect> = Object.create(null);
const CONTINUOUS_EFFECT_MAP: Record<string, ContinuousEffect> =
  Object.create(null);
const CHARGE_EFFECT_MAP: Record<string, ChargeEffect> = Object.create(null);
const LANDING_EFFECT_MAP: Record<string, LandingEffect> = Object.create(null);
const DEATH_EFFECT_MAP: Record<string, DeathEffect> = Object.create(null);

function ensureEffectMaps() {
  if (effectMapsReady) return;
  effectMapsReady = true;
  for (const card in definitions.deployments)
    DEPLOYMENT_EFFECT_MAP[card] = `deploy:${card as DeploymentCard}`;
  for (const key in definitions.impacts) {
    IMPACT_EFFECT_MAP[key] = key as ImpactEffect;
    if (key.startsWith("hit:")) {
      const bare = key.slice(4);
      if (!Object.hasOwn(definitions.impacts, bare))
        IMPACT_EFFECT_MAP[bare] = key as ImpactEffect;
    }
  }
  IMPACT_EFFECT_MAP.furnace = IMPACT_EFFECT_MAP.wizard;
  if (IMPACT_EFFECT_MAP.musketeer)
    IMPACT_EFFECT_MAP["three-musketeers"] = IMPACT_EFFECT_MAP.musketeer;
  if (IMPACT_EFFECT_MAP.minions)
    IMPACT_EFFECT_MAP["minion-horde"] = IMPACT_EFFECT_MAP.minions;
  for (const card in definitions.launches)
    LAUNCH_EFFECT_MAP[card] = `launch:${card as keyof typeof definitions.launches}`;
  for (const card in definitions.movements)
    MOVEMENT_EFFECT_MAP[card] = `move:${card as keyof typeof definitions.movements}`;
  for (const card in definitions.continuities)
    CONTINUOUS_EFFECT_MAP[card] =
      `continuous:${card as keyof typeof definitions.continuities}`;
  for (const card in definitions.charges)
    CHARGE_EFFECT_MAP[card] = `charge:${card as keyof typeof definitions.charges}`;
  for (const card in definitions.landings)
    LANDING_EFFECT_MAP[card] = `land:${card as keyof typeof definitions.landings}`;
  for (const key in definitions.effects)
    DEATH_EFFECT_MAP[key] = key as DeathEffect;
  // Use the shared small-troop effects until the SC5 emitters are available.
  DEPLOYMENT_EFFECT_MAP.heal = DEPLOYMENT_EFFECT_MAP["ice-spirit"];
  for (const id of [...EXTRA_CARDS, ...EXTRA_CHILDREN]) {
    if (["void", "vines", "goblin-curse", "earthquake", "giant-snowball", "barbarian-barrel", "royal-delivery"].includes(id)) continue;
    const source = id === "goblin-cage" || id === "goblin-drill" ? "cannon" : "knight";
    DEATH_EFFECT_MAP[id] = DEATH_EFFECT_MAP[source];
    DEPLOYMENT_EFFECT_MAP[id] = DEPLOYMENT_EFFECT_MAP[source];
  }
  DEATH_EFFECT_MAP.heal = DEATH_EFFECT_MAP["ice-spirit"];
}

export function deploymentEffect(card: string): DeploymentEffect | undefined {
  if (!effectMapsReady) ensureEffectMaps();
  return DEPLOYMENT_EFFECT_MAP[card];
}
// Historical local replays label swarm bodies by their card; the archived
// roster labels them by the underlying actor. Both use the same native hit.
export function impactEffect(card: string): ImpactEffect | undefined {
  if (!effectMapsReady) ensureEffectMaps();
  return IMPACT_EFFECT_MAP[card];
}
export function launchEffect(card: string): LaunchEffect | undefined {
  if (!effectMapsReady) ensureEffectMaps();
  return LAUNCH_EFFECT_MAP[card];
}
export function movementEffect(card: string): MovementEffect | undefined {
  if (!effectMapsReady) ensureEffectMaps();
  return MOVEMENT_EFFECT_MAP[card];
}
export function continuousEffect(card: string): ContinuousEffect | undefined {
  if (!effectMapsReady) ensureEffectMaps();
  return CONTINUOUS_EFFECT_MAP[card];
}
export function chargeEffect(card: string): ChargeEffect | undefined {
  if (!effectMapsReady) ensureEffectMaps();
  return CHARGE_EFFECT_MAP[card];
}
export function landingEffect(card: string): LandingEffect | undefined {
  if (!effectMapsReady) ensureEffectMaps();
  return LANDING_EFFECT_MAP[card];
}
export function deathEffect(
  card: string,
  king = false,
): DeathEffect | undefined {
  if (!effectMapsReady) ensureEffectMaps();
  const key = card === "tower" ? (king ? "king" : "tower") : card;
  return DEATH_EFFECT_MAP[key];
}
export interface DebrisPlan {
  component: number;
  emitter: Emitter;
  clip: string;
  delay: number;
  life: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  vy: number;
  tailDelay: number;
  angle: number;
  ground: boolean;
  layer: string;
  scale: number;
  speed?: number;
}
// Cosmetic RNG is separate from Battle's RNG and is stable during replay.
export function destructionPlan(
  effect: NativeEffect,
  seed: number,
  team: Team = "blue",
): DebrisPlan[] {
  const spirit = effect === "heal-spirit";
  if (effect === "heal-spirit") effect = "heal";
  let state = seed | 0;
  // A separate cosmetic stream preserves existing clip, lifetime and motion
  // choices when adding source tails. Neither stream touches the combat RNG.
  let tailState = (seed ^ 0x5bd1e995) | 0;
  const tailRandom = () => {
    tailState = (Math.imul(tailState, 1664525) + 1013904223) | 0;
    return (tailState >>> 0) / 4294967296;
  };
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return (state >>> 0) / 4294967296;
  };
  const between = (range: number[]) =>
    range[0] + random() * (range[1] - range[0]);
  const definition = effect.startsWith("trail:")
    ? definitions.trails[effect.slice(6) as keyof typeof definitions.trails]
    : effect.startsWith("deploy:")
      ? definitions.deployments[effect.slice(7) as DeploymentCard]
      : effect.startsWith("launch:")
        ? definitions.launches[
            effect.slice(7) as keyof typeof definitions.launches
          ]
        : effect.startsWith("move:")
          ? definitions.movements[
              effect.slice(5) as keyof typeof definitions.movements
            ]
          : effect.startsWith("continuous:")
            ? definitions.continuities[
                effect.slice(11) as keyof typeof definitions.continuities
              ]
            : effect.startsWith("charge:")
              ? definitions.charges[
                  effect.slice(7) as keyof typeof definitions.charges
                ]
              : effect.startsWith("land:")
                ? definitions.landings[
                    effect.slice(5) as keyof typeof definitions.landings
                  ]
                : Object.hasOwn(definitions.impacts, effect)
                  ? definitions.impacts[effect as ImpactEffect]
                  : definitions.effects[effect as DeathEffect];
  const components =
    definition[team === "red" ? "enemyComponents" : "components"];
  const result: DebrisPlan[] = [];
  for (let componentIndex = 0; componentIndex < components.length; componentIndex++) {
    const component = components[componentIndex];
    const emitter =
      definitions.emitters[
        component.emitter as keyof typeof definitions.emitters
      ];
    const sampledDuration = between(emitter.emissionLife);
    // A blank source emitter lifetime has no end time; its authored particle
    // intervals still spread a finite ParticleCount across the flight.
    const duration = sampledDuration > 0 ? sampledDuration : Infinity;
    let delay = 0;
    const count = emitter.count;
    const clips = emitter.clips;
    const clipsLen = clips.length;
    const tailMin = emitter.tailDelayMs[0];
    const tailSpan = emitter.tailDelayMs[1] - tailMin;
    for (let i = 0; i < count; i++) {
      const angle = between(emitter.angle),
        radius = between(emitter.radius),
        speed = between(emitter.speed);
      if (i) delay += between(emitter.interval);
      const cosA = Math.cos(angle),
        sinA = Math.sin(angle);
      const vx = cosA * speed,
        vz = sinA * speed;
      result.push({
        component: componentIndex,
        emitter,
        angle,
        ground: component.ground,
        layer: component.layer,
        scale: component.scale,
        clip: clips[Math.floor(random() * clipsLen)],
        delay: component.delay + (delay < duration ? delay : duration),
        life: between(emitter.life),
        x: cosA * radius,
        z: sinA * radius,
        vx,
        vz,
        vy: between(emitter.verticalSpeed),
        tailDelay: Math.floor(tailMin + tailRandom() * tailSpan) / 1000,
        ...(emitter.inertia ? { speed: Math.hypot(vx, vz) } : {}),
      });
    }
  }
  if (spirit) {
    // Adapt the old ring to the troop burst. Drop emitters scheduled after
    // expiry so late snapshots and replay seeks cannot restart the effect.
    const scale = spiritHealing.radius / archivedHeal.radius;
    let count = 0;
    for (const plan of result) {
      if (plan.delay >= spiritHealing.duration) continue;
      plan.x *= scale;
      plan.z *= scale;
      plan.scale *= scale;
      plan.life = Math.min(plan.life, spiritHealing.duration - plan.delay);
      result[count++] = plan;
    }
    result.length = count;
  }
  return result;
}
interface DebrisPose {
  x: number;
  y: number;
  z: number;
  scale: number;
  opacity: number;
}
function debrisPoseInto(p: DebrisPlan, age: number, out: DebrisPose) {
  const t = age > 0 ? age : 0,
    e = p.emitter;
  // Native helper 0x7b554 subtracts Inertia from horizontal speed and integrates
  // Z using half the current-age gravity term. Nonzero inertia uses 16-ms steps
  // (0x7b65e). Evaluate that sum directly so late snapshots/replays need no history.
  // See reference/client/particle-physics-static-probe.json. Zero-inertia Z uses
  // the continuous limit; the native variable-frame correction is not retained.
  const step = 0.016;
  let motionTime = t;
  let distance = t;
  if (e.inertia) {
    const steps = Math.floor(t / step + 1e-9);
    motionTime = steps * step;
    const speed = p.speed ?? Math.hypot(p.vx, p.vz);
    const movingSteps = Math.min(
      steps,
      Math.max(0, Math.ceil(speed / (e.inertia * step)) - 1),
    );
    distance = speed
      ? (step *
          (movingSteps * speed -
            (e.inertia * step * movingSteps * (movingSteps + 1)) / 2)) /
        speed
      : 0;
  }
  const opacity = Math.min(
    1,
    e.fadeIn ? t / e.fadeIn : 1,
    e.fadeOut ? (p.life - t) / e.fadeOut : 1,
  );
  const rawY =
    e.height +
    p.vy * motionTime +
    (e.gravity * (motionTime * motionTime + (e.inertia ? motionTime * step : 0))) /
      4;
  out.x = p.x + p.vx * distance;
  out.z = p.z + p.vz * distance;
  out.y = rawY > 0.04 ? rawY : 0.04;
  out.scale =
    p.scale *
    T.MathUtils.lerp(e.startScale, e.endScale, Math.min(1, t / p.life));
  out.opacity = opacity > 0 ? opacity : 0;
}
export function debrisPose(p: DebrisPlan, age: number) {
  const out: DebrisPose = { x: 0, y: 0, z: 0, scale: 0, opacity: 0 };
  debrisPoseInto(p, age, out);
  return out;
}
interface Debris {
  plan: DebrisPlan;
  clip: { fps: number; frames: number[] };
  origin: T.Vector3;
  start: number;
  boundsFrame?: number;
  boundsHeight?: number;
}
interface Batch {
  mesh: T.InstancedMesh<T.BufferGeometry, T.MeshBasicMaterial[]>;
  opacity: T.InstancedBufferAttribute;
  capacity: number;
  lastUsed: number;
}
interface Instance {
  position: T.Vector3;
  quaternion: T.Quaternion;
  scale: T.Vector3;
  childAngle: number;
  opacity: number;
  depth: number;
}
interface InstanceGroup {
  key: number;
  frame: number;
  ground: boolean;
  order: number;
  instances: Instance[];
}
const GROUND_QUAT = new T.Quaternion().setFromEuler(
  new T.Euler(-Math.PI / 2, 0, 0),
);
const Z_AXIS = new T.Vector3(0, 0, 1);
const compareInstanceDepth = (a: Instance, b: Instance) => a.depth - b.depth;
export function particleMaterial(texture: T.Texture, ground: boolean) {
  const material = makeMaterial(texture);
  const sourceCompile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    sourceCompile.call(material, shader, renderer);
    shader.vertexShader =
      "attribute float particleOpacity; varying float vParticleOpacity;\n" +
      shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvParticleOpacity = particleOpacity;",
    );
    shader.fragmentShader =
      "varying float vParticleOpacity;\n" + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <alphatest_fragment>",
      "diffuseColor.a *= vParticleOpacity;\n#include <alphatest_fragment>",
    );
  };
  material.customProgramCacheKey = () => "sc1-particle-opacity-v1";
  material.depthTest = !ground;
  return material;
}
export class DestructionEffects {
  private particles: Debris[] = [];
  private batches = new Map<number, Batch>();
  private visibleBatches: Batch[] = [];
  private materials = new Map<boolean, T.MeshBasicMaterial[]>();
  private groups = new Map<number, InstanceGroup>();
  private activeGroups: InstanceGroup[] = [];
  private groupPool: InstanceGroup[] = [];
  private instancePool: Instance[] = [];
  private instanceUsed = 0;
  private normalVec = new T.Vector3();
  private delayedVec = new T.Vector3();
  private invViewQuat = new T.Quaternion();
  private tailQuat = new T.Quaternion();
  private poseOut: DebrisPose = { x: 0, y: 0, z: 0, scale: 0, opacity: 0 };
  private delayedPoseOut: DebrisPose = { x: 0, y: 0, z: 0, scale: 0, opacity: 0 };
  private tailOut: ParticleTailOut = {
    position: new T.Vector3(),
    angle: 0,
    stretch: 1,
  };
  private clock = 0;
  private dirty = false;
  private viewQuaternion = new T.Quaternion();
  private tails = { active: 0, stretched: 0, maxStretch: 1 };
  constructor(
    private scene: T.Scene,
    private library: EffectLibrary,
  ) {}
  get count() {
    return this.particles.length;
  }
  get time() {
    return this.clock;
  }
  get tailState() {
    return { ...this.tails };
  }
  // Advance before consuming this frame's events; upload after all bursts so
  // new effects are visible in the same rendered frame, including on pause.
  advance(dt: number) {
    if (dt > 0) {
      this.clock += dt;
      this.dirty = true;
    }
  }
  get groundCount() {
    return this.particles.filter((p) => p.plan.ground).length;
  }
  get activeClips() {
    const counts: Record<string, number> = {};
    for (const particle of this.particles)
      if (this.clock >= particle.start)
        counts[particle.plan.clip] = (counts[particle.plan.clip] ?? 0) + 1;
    return counts;
  }
  get drawCount() {
    return [...this.batches.values()].reduce(
      (sum, b) => sum + (b.mesh.visible ? b.mesh.geometry.groups.length : 0),
      0,
    );
  }
  burst(
    effect: NativeEffect,
    origin: T.Vector3,
    seed: number,
    team: Team = "blue",
    age = 0,
  ) {
    const clips = this.library.asset?.data.clips;
    if (!clips) return;
    const sharedOrigin = origin.clone();
    const plans = destructionPlan(effect, seed, team);
    for (let i = 0; i < plans.length; i++) {
      if (this.particles.length >= MAX_NATIVE_PARTICLES) break;
      const plan = plans[i];
      if (age - plan.delay >= plan.life) continue;
      const clip = clips[plan.clip];
      if (!clip) continue;
      this.particles.push({
        plan,
        clip,
        origin: sharedOrigin,
        start: this.clock - age + plan.delay,
      });
      this.dirty = true;
    }
  }
  burstContinuous(
    effect: ContinuousEffect,
    component: number,
    origin: T.Vector3,
    seed: number,
    team: Team,
    age: number,
  ) {
    const clips = this.library.asset?.data.clips;
    if (!clips) return;
    const definition =
      definitions.continuities[
        effect.slice(11) as keyof typeof definitions.continuities
      ];
    const sourceDelay = definition.components[component]?.delay;
    if (sourceDelay === undefined) return;
    const sharedOrigin = origin.clone();
    const plans = destructionPlan(effect, seed, team);
    for (let i = 0; i < plans.length; i++) {
      const plan = plans[i];
      if (plan.component !== component) continue;
      if (this.particles.length >= MAX_NATIVE_PARTICLES) break;
      const elapsed = age - (plan.delay - sourceDelay);
      if (elapsed >= plan.life) continue;
      const clip = clips[plan.clip];
      if (!clip) continue;
      this.particles.push({
        plan,
        clip,
        origin: sharedOrigin,
        start: this.clock - age + plan.delay - sourceDelay,
      });
      this.dirty = true;
    }
  }
  // Emit one archived looping trail cycle along the fixed projectile path.
  // Its particles keep their exact authored delays, motion and lifetimes;
  // only the moving attachment point is reconstructed from the flight rule.
  burstAlong(
    effect: TrailEffect,
    positionAt: (seconds: number) => T.Vector3,
    flightDuration: number,
    cycleStart: number,
    seed: number,
    team: Team,
    age: number,
  ) {
    const clips = this.library.asset?.data.clips;
    if (!clips) return;
    const plans = destructionPlan(effect, seed, team);
    for (let i = 0; i < plans.length; i++) {
      const plan = plans[i];
      const emission = cycleStart + plan.delay;
      if (emission > flightDuration || age - emission >= plan.life) continue;
      if (this.particles.length >= MAX_NATIVE_PARTICLES) break;
      const clip = clips[plan.clip];
      if (!clip) continue;
      this.particles.push({
        plan,
        clip,
        origin: positionAt(emission),
        start: this.clock - age + emission,
      });
      this.dirty = true;
    }
  }
  private batch(
    key: number,
    frame: number,
    count: number,
    ground: boolean,
    order: number,
  ) {
    let batch = this.batches.get(key);
    if (batch && batch.capacity < count) {
      this.removeBatch(key, batch);
      batch = undefined;
    }
    if (!batch) {
      const asset = this.library.asset!;
      const capacity = Math.max(8, 2 ** Math.ceil(Math.log2(count)));
      // Share static source vertex/index buffers from spriteGeometry so each
      // particle batch only owns its dynamic per-instance particleOpacity buffer.
      const source = spriteGeometry(asset, frame);
      const geometry = new T.BufferGeometry();
      const srcAttrs = source.attributes;
      for (const name in srcAttrs) geometry.attributes[name] = srcAttrs[name];
      geometry.index = source.index;
      geometry.groups = source.groups;
      geometry.boundingSphere = source.boundingSphere;
      geometry.userData.shared = true; // DestructionEffects owns this lifecycle.
      const opacity = new T.InstancedBufferAttribute(
        new Float32Array(capacity),
        1,
      );
      opacity.setUsage(T.DynamicDrawUsage);
      geometry.setAttribute("particleOpacity", opacity);
      let materials = this.materials.get(ground);
      if (!materials) {
        materials = effectMaterials(asset.textures, (t) =>
          particleMaterial(t, ground),
        );
        this.materials.set(ground, materials);
      }
      const mesh = new T.InstancedMesh(geometry, materials, capacity);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.matrixWorldAutoUpdate = false;
      mesh.renderOrder = order;
      this.scene.add(mesh);
      batch = { mesh, opacity, capacity, lastUsed: this.clock };
      this.batches.set(key, batch);
    }
    return batch;
  }
  update(dt: number, camera: T.Camera) {
    this.advance(dt);
    if (!this.dirty && dt <= 0 && this.viewQuaternion.equals(camera.quaternion))
      return;
    this.dirty = false;
    this.viewQuaternion.copy(camera.quaternion);
    this.tails.active = 0;
    this.tails.stretched = 0;
    this.tails.maxStretch = 1;
    if (!this.particles.length && !this.batches.size) return;
    let liveCount = 0;
    const particles = this.particles;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (this.clock - p.start < p.plan.life) particles[liveCount++] = p;
    }
    particles.length = liveCount;
    for (let i = 0; i < this.visibleBatches.length; i++)
      this.visibleBatches[i].mesh.visible = false;
    this.visibleBatches.length = 0;
    const groups = this.groups;
    const activeGroups = this.activeGroups;
    const normal = this.normalVec.set(0, 0, 1).applyQuaternion(camera.quaternion);
    const groundScale = 1 / Math.max(0.1, Math.abs(normal.y));
    const asset = this.library.asset!;
    let invViewReady = false;
    const pose = this.poseOut;
    const delayed = this.delayedPoseOut;
    const tail = this.tailOut;
    this.instanceUsed = 0;
    for (let i = 0; i < liveCount; i++) {
      const p = particles[i];
      const age = this.clock - p.start;
      if (age < 0) continue;
      debrisPoseInto(p.plan, age, pose);
      const clip = p.clip;
      const index = Math.floor(age * clip.fps);
      const frame =
        clip.frames[
          p.plan.emitter.loop
            ? index % clip.frames.length
            : Math.min(index, clip.frames.length - 1)
        ];
      const layer = p.plan.layer;
      let order: number, orderCode: number;
      if (layer === "Shadow") {
        order = 0.1;
        orderCode = 0;
      } else if (p.plan.ground || layer === "Ground") {
        order = 0.2;
        orderCode = 1;
      } else if (layer === "Base") {
        order = 0.5;
        orderCode = 2;
      } else {
        order = 2;
        orderCode = 3;
      }
      const key = (frame << 3) | (orderCode << 1) | (p.plan.ground ? 1 : 0);
      let group = groups.get(key);
      if (!group) {
        const pooled = this.groupPool.pop();
        if (pooled) {
          pooled.key = key;
          pooled.frame = frame;
          pooled.ground = p.plan.ground;
          pooled.order = order;
          pooled.instances.length = 0;
          group = pooled;
        } else {
          group = { key, frame, ground: p.plan.ground, order, instances: [] };
        }
        groups.set(key, group);
        activeGroups.push(group);
      }
      let inst = this.instancePool[this.instanceUsed];
      if (!inst) {
        inst = {
          position: new T.Vector3(),
          quaternion: new T.Quaternion(),
          scale: new T.Vector3(),
          childAngle: 0,
          opacity: 1,
          depth: 0,
        };
        this.instancePool[this.instanceUsed] = inst;
      }
      this.instanceUsed++;
      const position = inst.position.set(
        p.origin.x + pose.x,
        p.plan.ground ? 0.195 : p.origin.y + pose.y,
        p.origin.z + pose.z,
      );
      const quaternion = p.plan.ground
        ? inst.quaternion.copy(GROUND_QUAT)
        : inst.quaternion.copy(camera.quaternion);
      // spriteGeometry reflects native Y-down coordinates into local Y-up.
      // Reflect the child's emission rotation too; it remains separate from
      // the parent tail affine, whose nonuniform scale may produce shear.
      const childAngle = p.plan.emitter.rotate ? -p.plan.angle : 0;
      const scale = inst.scale.set(
        pose.scale,
        pose.scale * (p.plan.ground ? groundScale : 1),
        pose.scale,
      );
      if (p.plan.tailDelay > 0 && !p.plan.ground) {
        if (p.boundsFrame !== frame) {
          p.boundsHeight = rotatedSpriteHeight(
            spriteGeometry(asset, frame),
            childAngle,
          );
          p.boundsFrame = frame;
        }
        if (!invViewReady) {
          this.invViewQuat.copy(camera.quaternion).invert();
          invViewReady = true;
        }
        // Evaluate both motion states by age, without a render-history buffer.
        // The delayed state stays at birth until its sampled age offset elapses.
        debrisPoseInto(p.plan, age - p.plan.tailDelay, delayed);
        particleTailPoseInto(
          position,
          this.delayedVec.set(
            p.origin.x + delayed.x,
            p.origin.y + delayed.y,
            p.origin.z + delayed.z,
          ),
          this.invViewQuat,
          p.boundsHeight!,
          tail,
        );
        position.copy(tail.position);
        quaternion.multiply(this.tailQuat.setFromAxisAngle(Z_AXIS, tail.angle));
        scale.x *= tail.stretch;
        this.tails.active++;
        if (tail.stretch > 1) this.tails.stretched++;
        if (tail.stretch > this.tails.maxStretch)
          this.tails.maxStretch = tail.stretch;
      }
      inst.childAngle = childAngle;
      inst.opacity = pose.opacity;
      inst.depth = position.dot(normal);
      group.instances.push(inst);
    }
    for (let g = 0; g < activeGroups.length; g++) {
      const group = activeGroups[g];
      const instances = group.instances;
      const count = instances.length;
      const batch = this.batch(
        group.key,
        group.frame,
        count,
        group.ground,
        group.order,
      );
      // Transparent instances are drawn from far to near within each native frame.
      if (count > 1) instances.sort(compareInstanceDepth);
      const matArr = batch.mesh.instanceMatrix.array as Float32Array;
      const opArr = batch.opacity.array as Float32Array;
      for (let i = 0; i < count; i++) {
        const instance = instances[i];
        const q = instance.quaternion;
        const s = instance.scale;
        const pos = instance.position;
        const qx = q.x,
          qy = q.y,
          qz = q.z,
          qw = q.w;
        const x2 = qx + qx,
          y2 = qy + qy,
          z2 = qz + qz;
        const xx = qx * x2,
          xy = qx * y2,
          xz = qx * z2;
        const yy = qy * y2,
          yz = qy * z2,
          zz = qz * z2;
        const wx = qw * x2,
          wy = qw * y2,
          wz = qw * z2;
        const sx = s.x,
          sy = s.y,
          sz = s.z;
        let m0 = (1 - (yy + zz)) * sx;
        let m1 = (xy + wz) * sx;
        let m2 = (xz - wy) * sx;
        let m4 = (xy - wz) * sy;
        let m5 = (1 - (xx + zz)) * sy;
        let m6 = (yz + wx) * sy;
        const angle = instance.childAngle;
        if (angle) {
          const c = Math.cos(angle);
          const si = Math.sin(angle);
          const n0 = m0 * c + m4 * si;
          const n1 = m1 * c + m5 * si;
          const n2 = m2 * c + m6 * si;
          m4 = m4 * c - m0 * si;
          m5 = m5 * c - m1 * si;
          m6 = m6 * c - m2 * si;
          m0 = n0;
          m1 = n1;
          m2 = n2;
        }
        const o = i * 16;
        matArr[o] = m0;
        matArr[o + 1] = m1;
        matArr[o + 2] = m2;
        matArr[o + 3] = 0;
        matArr[o + 4] = m4;
        matArr[o + 5] = m5;
        matArr[o + 6] = m6;
        matArr[o + 7] = 0;
        matArr[o + 8] = (xz + wy) * sz;
        matArr[o + 9] = (yz - wx) * sz;
        matArr[o + 10] = (1 - (xx + yy)) * sz;
        matArr[o + 11] = 0;
        matArr[o + 12] = pos.x;
        matArr[o + 13] = pos.y;
        matArr[o + 14] = pos.z;
        matArr[o + 15] = 1;
        opArr[i] = instance.opacity;
      }
      batch.mesh.count = count;
      batch.mesh.visible = true;
      batch.mesh.instanceMatrix.clearUpdateRanges();
      batch.mesh.instanceMatrix.addUpdateRange(0, count * 16);
      batch.mesh.instanceMatrix.needsUpdate = true;
      batch.opacity.clearUpdateRanges();
      batch.opacity.addUpdateRange(0, count);
      batch.opacity.needsUpdate = true;
      batch.lastUsed = this.clock;
      this.visibleBatches.push(batch);
      instances.length = 0;
      this.groupPool.push(group);
    }
    activeGroups.length = 0;
    groups.clear();
    // Keep a small geometry pool across frame changes, then release it at rest.
    if (!this.particles.length) {
      for (const [key, batch] of this.batches)
        if (!batch.mesh.visible) this.removeBatch(key, batch);
    } else if (this.batches.size > 96) {
      const unused = [...this.batches]
        .filter(([, b]) => !b.mesh.visible)
        .sort((a, b) => a[1].lastUsed - b[1].lastUsed);
      for (const [key, batch] of unused) {
        if (this.batches.size <= 96) break;
        this.removeBatch(key, batch);
      }
    }
  }
  private removeBatch(key: number, batch: Batch) {
    this.scene.remove(batch.mesh);
    // Detach shared static attributes before disposing so Three.js only frees
    // this batch's owned particleOpacity attribute and leaves cached sprite buffers intact.
    const geometry = batch.mesh.geometry;
    geometry.index = null;
    for (const name in geometry.attributes) {
      if (name !== "particleOpacity") delete geometry.attributes[name];
    }
    geometry.dispose();
    batch.mesh.dispose();
    this.batches.delete(key);
  }
  clear() {
    for (const [key, batch] of this.batches) this.removeBatch(key, batch);
    this.visibleBatches.length = 0;
    for (const materials of this.materials.values())
      materials.forEach((m) => m.dispose());
    this.materials.clear();
    this.particles = [];
    this.clock = 0;
    this.dirty = false;
    this.tails.active = 0;
    this.tails.stretched = 0;
    this.tails.maxStretch = 1;
  }
}
