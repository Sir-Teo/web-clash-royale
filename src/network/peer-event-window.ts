import type { BattleSnapshot, ServerMessage } from "./protocol";
import {
  cloneAreaFast,
  cloneEntityFast,
  clonePlayerFast,
  cloneProjectileFast,
} from "../game/replay-checkpoint";

const SIM_STEP = 1 / 30;
const ELIXIR_STEP = SIM_STEP / 2.8;
type State = Extract<ServerMessage, { type: "state" }>;
type Events = BattleSnapshot["events"];
type Entities = BattleSnapshot["entities"];
type EntityItem = Entities[number];
type Projectiles = BattleSnapshot["projectiles"];
type ProjectileItem = Projectiles[number];
type Areas = NonNullable<BattleSnapshot["areas"]>;
type AreaItem = Areas[number];
type Players = BattleSnapshot["players"];

export type EventCursor = {
  matchId: string;
  id?: number;
  state?: BattleSnapshot;
};
export type EventBaseline = {
  matchId?: string;
  events: Events;
  state?: BattleSnapshot;
};
type IdWindow = { first: number; through: number };
type CompactWindow<T> = [number, number] | [number, number, T[]];
type RecordDelta<T> =
  | number
  | T
  | [number, Record<string, unknown>]
  | [number, Record<string, unknown>, string[]];
type ListDelta<T> = 1 | RecordDelta<T>[];
type PlayerDeltas = {
  b?: [Record<string, unknown>, string[]?];
  r?: [Record<string, unknown>, string[]?];
};

export interface PeerStateDelta {
  r?: string[];
  dm?: 1;
  ew?: CompactWindow<Events[number]>;
  aw?: CompactWindow<NonNullable<BattleSnapshot["audioEvents"]>[number]>;
  lw?: CompactWindow<
    NonNullable<BattleSnapshot["lifecycleAudioEvents"]>[number]
  >;
  e?: ListDelta<EntityItem>;
  p?: ListDelta<ProjectileItem>;
  a?: ListDelta<AreaItem>;
  pl?: PlayerDeltas;
}

export interface PeerStatePacket {
  kind: "event";
  message: State;
  eventWindow?: IdWindow;
  delta?: PeerStateDelta;
}

const DELTA_MANAGED_KEYS: Record<string, 1> = Object.assign(
  Object.create(null),
  {
    events: 1,
    audioEvents: 1,
    lifecycleAudioEvents: 1,
    entities: 1,
    projectiles: 1,
    areas: 1,
    players: 1,
  },
);

// All keys belonging to normalized modern tower/unit hidden classes.
const NORMALIZED_ENTITY_KEYS: Record<string, 1> = Object.assign(
  Object.create(null),
  {
    id: 1,
    team: 1,
    x: 1,
    y: 1,
    card: 1,
    kind: 1,
    hp: 1,
    maxHp: 1,
    shield: 1,
    maxShield: 1,
    clone: 1,
    radius: 1,
    rangeRadiusFactor: 1,
    sightRange: 1,
    minimumRange: 1,
    nativeProjectileCrownDamage: 1,
    nativeAreaCrownDamage: 1,
    nativeBuffCrownDamage: 1,
    nativeExtraTargets: 1,
    nativePendingRange: 1,
    nativeProjectileMuzzle: 1,
    nativeProjectileVolley: 1,
    nativeProjectileRange: 1,
    nativeProjectileStep: 1,
    nativeLostAttack: 1,
    nativeRetainedPoison: 1,
    nativeBanditDash: 1,
    nativeBanditGoal: 1,
    nativeBanditStartup: 1,
    nativeBanditReentry: 1,
    nativeBanditRecovery: 1,
    nativeBanditCadence: 1,
    nativeBanditTransitions: 1,
    nativeBanditOrdinary: 1,
    nativeBanditTargetReset: 1,
    nativeAttackClock: 1,
    nativeStunPause: 1,
    nativePrimaryScore: 1,
    nativePrimaryGeometry: 1,
    nativeDistantTargets: 1,
    nativeDistantMirrored: 1,
    nativeLane: 1,
    air: 1,
    damage: 1,
    range: 1,
    cooldown: 1,
    interval: 1,
    speed: 1,
    target: 1,
    age: 1,
    deploy: 1,
    deployVisualDelay: 1,
    stun: 1,
    attack: 1,
    sparkyCharge: 1,
    nativeSparkyPreload: 1,
    move: 1,
    chargeDistance: 1,
    king: 1,
    lane: 1,
    active: 1,
    lifetime: 1,
    spawnIndex: 1,
    spawnTimer: 1,
    activation: 1,
    burrow: 1,
    pendingAttack: 1,
    animationTime: 1,
    rage: 1,
    slow: 1,
    heal: 1,
    poison: 1,
    inferno: 1,
    banditRecovery: 1,
    dash: 1,
    attackPausedByStun: 1,
    spawnBurst: 1,
    volleyRandomState: 1,
    dashReentry: 1,
    dashCharge: 1,
    dashAttraction: 1,
    dashCooldown: 1,
    targetScoreBias: 1,
  },
);

const NORMALIZED_STATES = new WeakSet<BattleSnapshot>();

function canNormalizeEntity(e: EntityItem): boolean {
  if (e.nativeAttackClock !== true) return false;
  const rec = e as unknown as Record<string, unknown>;
  for (const k in rec) {
    if (NORMALIZED_ENTITY_KEYS[k] === undefined) return false;
  }
  return true;
}

/**
 * Normalize a JSON-parsed modern entity into one of 2 fixed V8 hidden classes
 * (tower vs unit) so subsequent `{ ...prev }` spreads stay 2-map polymorphic
 * instead of degrading into megamorphic C++ `Runtime_CopyDataProperties`.
 */
function normalizeEntity(e: EntityItem): EntityItem | undefined {
  if (!canNormalizeEntity(e)) return undefined;
  if (e.kind === "tower") {
    return {
      id: e.id,
      team: e.team,
      x: e.x,
      y: e.y,
      card: e.card,
      kind: e.kind,
      nativeProjectileCrownDamage: e.nativeProjectileCrownDamage,
      nativeAreaCrownDamage: e.nativeAreaCrownDamage,
      nativeBuffCrownDamage: e.nativeBuffCrownDamage,
      hp: e.hp,
      maxHp: e.maxHp,
      radius: e.radius,
      rangeRadiusFactor: e.rangeRadiusFactor,
      sightRange: e.sightRange,
      nativeAttackClock: e.nativeAttackClock,
      nativeStunPause: e.nativeStunPause,
      nativePendingRange: e.nativePendingRange,
      nativeProjectileMuzzle: e.nativeProjectileMuzzle,
      nativeProjectileStep: e.nativeProjectileStep,
      nativePrimaryScore: e.nativePrimaryScore,
      nativePrimaryGeometry: e.nativePrimaryGeometry,
      nativeDistantTargets: e.nativeDistantTargets,
      nativeDistantMirrored: e.nativeDistantMirrored,
      nativeLane: e.nativeLane,
      air: e.air,
      damage: e.damage,
      range: e.range,
      cooldown: e.cooldown,
      interval: e.interval,
      speed: e.speed,
      target: e.target,
      age: e.age,
      deploy: e.deploy,
      stun: e.stun,
      attack: e.attack,
      move: e.move,
      king: e.king,
      lane: e.lane,
      active: e.active,
      spawnTimer: e.spawnTimer,
      activation: e.activation,
      pendingAttack: e.pendingAttack,
      animationTime: e.animationTime,
      rage: e.rage,
      slow: e.slow,
      heal: e.heal,
      poison: e.poison,
      burrow: e.burrow,
      inferno: e.inferno,
      banditRecovery: e.banditRecovery,
      dash: e.dash,
      attackPausedByStun: e.attackPausedByStun,
    };
  }
  return {
    id: e.id,
    team: e.team,
    x: e.x,
    y: e.y,
    card: e.card,
    kind: e.kind,
    hp: e.hp,
    maxHp: e.maxHp,
    shield: e.shield,
    maxShield: e.maxShield,
    clone: e.clone,
    radius: e.radius,
    rangeRadiusFactor: e.rangeRadiusFactor,
    sightRange: e.sightRange,
    minimumRange: e.minimumRange,
    nativeExtraTargets: e.nativeExtraTargets,
    nativePendingRange: e.nativePendingRange,
    nativeProjectileMuzzle: e.nativeProjectileMuzzle,
    nativeProjectileVolley: e.nativeProjectileVolley,
    nativeProjectileRange: e.nativeProjectileRange,
    nativeProjectileStep: e.nativeProjectileStep,
    nativeLostAttack: e.nativeLostAttack,
    nativeRetainedPoison: e.nativeRetainedPoison,
    nativeBanditDash: e.nativeBanditDash,
    nativeBanditGoal: e.nativeBanditGoal,
    nativeBanditStartup: e.nativeBanditStartup,
    nativeBanditReentry: e.nativeBanditReentry,
    nativeBanditRecovery: e.nativeBanditRecovery,
    nativeBanditCadence: e.nativeBanditCadence,
    nativeBanditTransitions: e.nativeBanditTransitions,
    nativeBanditOrdinary: e.nativeBanditOrdinary,
    nativeBanditTargetReset: e.nativeBanditTargetReset,
    nativeAttackClock: e.nativeAttackClock,
    nativeStunPause: e.nativeStunPause,
    nativePrimaryScore: e.nativePrimaryScore,
    nativePrimaryGeometry: e.nativePrimaryGeometry,
    nativeDistantTargets: e.nativeDistantTargets,
    nativeDistantMirrored: e.nativeDistantMirrored,
    nativeLane: e.nativeLane,
    air: e.air,
    damage: e.damage,
    range: e.range,
    cooldown: e.cooldown,
    interval: e.interval,
    speed: e.speed,
    target: e.target,
    age: e.age,
    deploy: e.deploy,
    deployVisualDelay: e.deployVisualDelay,
    stun: e.stun,
    attack: e.attack,
    sparkyCharge: e.sparkyCharge,
    nativeSparkyPreload: e.nativeSparkyPreload,
    move: e.move,
    chargeDistance: e.chargeDistance,
    active: e.active,
    lifetime: e.lifetime,
    spawnIndex: e.spawnIndex,
    spawnTimer: e.spawnTimer,
    burrow: e.burrow,
    pendingAttack: e.pendingAttack,
    animationTime: e.animationTime,
    rage: e.rage,
    slow: e.slow,
    heal: e.heal,
    poison: e.poison,
    inferno: e.inferno,
    banditRecovery: e.banditRecovery,
    dash: e.dash,
    attackPausedByStun: e.attackPausedByStun,
    spawnBurst: e.spawnBurst,
    volleyRandomState: e.volleyRandomState,
    dashReentry: e.dashReentry,
    dashCharge: e.dashCharge,
    dashAttraction: e.dashAttraction,
    dashCooldown: e.dashCooldown,
    targetScoreBias: e.targetScoreBias,
  };
}

function stepElixir(
  elixir: number,
  prevTick: number,
  nextTick: number,
  pacing: BattleSnapshot["pacing"],
  doubleMode: boolean,
) {
  let out = elixir;
  for (let t = prevTick + 1; t <= nextTick; t++) {
    const now = t * SIM_STEP;
    const mult =
      !pacing && now >= 240 ? 3 : doubleMode || now >= 120 ? 2 : 1;
    out = Math.min(10, out + ELIXIR_STEP * mult);
  }
  return out;
}

function isSortedById<T extends { id: number }>(items: readonly T[]): boolean {
  for (let i = 1; i < items.length; i++) {
    if (items[i].id <= items[i - 1].id) return false;
  }
  return true;
}

function findById<T extends { id: number }>(items: readonly T[], id: number) {
  let low = 0;
  let high = items.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (items[middle].id < id) low = middle + 1;
    else high = middle;
  }
  return items[low]?.id === id ? low : -1;
}

function lookupSortedOrLinear<T extends { id: number }>(
  items: readonly T[],
  sorted: boolean,
  id: number,
): T | undefined {
  if (sorted) {
    const idx = findById(items, id);
    return idx >= 0 ? items[idx] : undefined;
  }
  for (let i = 0; i < items.length; i++) {
    if (items[i].id === id) return items[i];
  }
  return undefined;
}

function sameJsonValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (
    a === null ||
    b === null ||
    typeof a !== "object" ||
    typeof b !== "object"
  )
    return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length)
      return false;
    for (let i = 0; i < a.length; i++)
      if (!sameJsonValue(a[i], b[i])) return false;
    return true;
  }
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  let aCount = 0;
  for (const k in ao) {
    if (ao[k] === undefined) continue;
    aCount++;
    if (!sameJsonValue(ao[k], bo[k])) return false;
  }
  let bCount = 0;
  for (const k in bo) if (bo[k] !== undefined) bCount++;
  return aCount === bCount;
}

function omitKeys(
  src: Record<string, unknown>,
  removed: readonly string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (removed.length === 1) {
    const r0 = removed[0];
    for (const k in src) if (k !== r0) out[k] = src[k];
  } else {
    for (const k in src) if (!removed.includes(k)) out[k] = src[k];
  }
  return out;
}

function hasKey(list: readonly string[] | undefined, key: string): boolean {
  if (!list || list.length === 0) return false;
  return list.length === 1 ? list[0] === key : list.includes(key);
}

// Reusable scratch buffers for allocation-free entity & projectile prediction.
const moveScratch = {
  x: 0,
  y: 0,
  air: false,
  card: "knight" as EntityItem["card"],
  speed: 0,
  rage: undefined as EntityItem["rage"],
  slow: undefined as EntityItem["slow"],
  move: 0,
  chargeDistance: undefined as number | undefined,
};
const targetPointScratch = { x: 0, y: 0 };
const homingTargetScratch = {
  x: 0,
  y: 0,
  air: false,
  card: "knight" as EntityItem["card"],
  speed: 0,
  rage: undefined as EntityItem["rage"],
  slow: undefined as EntityItem["slow"],
  move: 0,
  chargeDistance: undefined as number | undefined,
};
const homingGoalScratch = { x: 0, y: 0 };

function advanceMovement(
  e: typeof moveScratch,
  target: { x: number; y: number },
) {
  let x = target.x,
    y = target.y;
  const oldX = e.x,
    oldY = e.y;
  if (
    !e.air &&
    e.card !== "hog-rider" &&
    ((oldY < 14.8 && y > 16) ||
      (oldY > 17.2 && y < 16) ||
      (oldY >= 14.8 && oldY <= 17.2))
  ) {
    x = oldX < 9 ? 4 : 14;
    y = y < oldY ? (oldY > 17.2 ? 17.15 : 14.6) : oldY < 14.8 ? 14.85 : 17.4;
  }
  const dx = x - oldX,
    dy = y - oldY;
  const d =
    dx === 0
      ? dy < 0
        ? -dy
        : dy
      : dy === 0
        ? dx < 0
          ? -dx
          : dx
        : Math.hypot(dx, dy);
  if (d < 0.001) return;
  let speed = e.speed;
  const card = e.card;
  if (
    card === "prince" ||
    card === "dark-prince" ||
    card === "battle-ram"
  ) {
    const range = card === "battle-ram" ? 3 : 2.5;
    if (e.chargeDistance !== undefined) {
      if (e.chargeDistance >= range) speed *= 2;
    } else if (e.move > (card === "prince" ? 2.3 : range)) {
      speed *= card === "prince" ? 1.8 : 2;
    }
  }
  const step = speed * SIM_STEP;
  const move = d < step ? d : step;
  const nx = oldX + (dx / d) * move;
  const ny = oldY + (dy / d) * move;
  e.x = nx < 0.5 ? 0.5 : nx > 17.5 ? 17.5 : nx;
  e.y = ny < 0.6 ? 0.6 : ny > 31.4 ? 31.4 : ny;
  e.move += SIM_STEP;
  if (e.chargeDistance !== undefined) {
    const range =
      card === "battle-ram"
        ? 3
        : card === "prince" || card === "dark-prince"
          ? 2.5
          : Infinity;
    const distance = e.chargeDistance + Math.hypot(e.x - oldX, e.y - oldY);
    e.chargeDistance = Math.abs(distance - range) < 1e-8 ? range : distance;
  }
}

function predInRange(
  ex: number,
  ey: number,
  e: EntityItem,
  tx: number,
  ty: number,
  tr: number,
): boolean {
  const reach = e.range + tr + e.radius * (e.rangeRadiusFactor ?? 0.35);
  const dx = ex - tx;
  const dy = ey - ty;
  return dx * dx + dy * dy <= reach * reach;
}

const predEntityScratch = {
  x: 0,
  y: 0,
  hp: 0,
  age: 0,
  move: 0,
  cooldown: 0,
  attack: 0,
  deploy: 0,
  stun: 0,
  activation: undefined as number | undefined,
  chargeDistance: undefined as number | undefined,
  paChanged: false,
  paRemaining: 0,
  rageChanged: false,
  rageRemaining: 0,
  slowChanged: false,
  slowRemaining: 0,
  ageOnly: false,
};

function computeEntityPrediction(
  prev: EntityItem,
  ticks: number,
  prevEntities: readonly EntityItem[],
  prevSorted: boolean,
  mirrored: boolean,
) {
  let x = prev.x;
  let y = prev.y;
  let hp = prev.hp;
  let age = prev.age;
  let move = prev.move;
  let cooldown = prev.cooldown;
  let attack = prev.attack;
  let deploy = prev.deploy;
  let stun = prev.stun;
  let activation = prev.activation;
  let chargeDistance = prev.chargeDistance;
  let paChanged = false;
  let paRemaining = 0;
  let rageChanged = false;
  let rageRemaining = 0;
  let slowChanged = false;
  let slowRemaining = 0;

  if (ticks > 0) {
    if (
      prev.kind === "tower" &&
      deploy <= 0 &&
      stun <= 0 &&
      cooldown <= 0 &&
      attack <= 0 &&
      prev.rage === undefined &&
      prev.slow === undefined &&
      prev.pendingAttack === undefined &&
      (activation === undefined || activation <= 0)
    ) {
      for (let t = 0; t < ticks; t++) age += SIM_STEP;
      predEntityScratch.age = age;
      predEntityScratch.ageOnly = true;
      return;
    }
    const raged = prev.rage !== undefined;
    const slowed = prev.slow !== undefined;
    if (raged) {
      let r = prev.rage!.remaining;
      for (let i = 0; i < ticks; i++) r = Math.max(0, r - SIM_STEP);
      if (r >= 1e-8) {
        rageChanged = true;
        rageRemaining = r;
      }
    }
    if (slowed) {
      let s = prev.slow!.remaining;
      for (let i = 0; i < ticks; i++) s = Math.max(0, s - SIM_STEP);
      if (s >= 1e-8) {
        slowChanged = true;
        slowRemaining = s;
      }
    }
    const pa = prev.pendingAttack;
    const canTickPa =
      pa !== undefined &&
      pa.recovery === undefined &&
      typeof pa.remaining === "number" &&
      !raged &&
      !slowed;
    if (canTickPa) paRemaining = pa.remaining;
    const isSparkyPreload =
      prev.card === "sparky" &&
      prev.nativeSparkyPreload === true &&
      pa === undefined;
    const canWalk =
      prev.kind === "troop" &&
      prev.speed > 0 &&
      prev.target !== null &&
      prev.active &&
      !raged &&
      !slowed &&
      pa === undefined &&
      prev.dash === undefined &&
      prev.dashCharge === undefined &&
      prev.card !== "bandit";
    const target = canWalk
      ? lookupSortedOrLinear(prevEntities, prevSorted, prev.target!)
      : undefined;
    let cx = mirrored ? 18 - x : x;
    let cy = mirrored ? 32 - y : y;
    const tx = target ? (mirrored ? 18 - target.x : target.x) : 0;
    const ty = target ? (mirrored ? 32 - target.y : target.y) : 0;
    let movedAny = false;

    for (let t = 0; t < ticks; t++) {
      const nextStun = stun > 0 ? Math.max(0, stun - SIM_STEP) : stun;
      const paused = nextStun > 0 && prev.nativeStunPause === true;
      age += SIM_STEP;
      if (!paused && !raged && !slowed) {
        if (attack > 0) {
          const na = attack - SIM_STEP;
          attack = na > 0 ? na : 0;
        }
        if (cooldown > 0 && !isSparkyPreload) {
          const nc = cooldown - SIM_STEP;
          cooldown = nc > 0 ? nc : 0;
        }
      }
      if (stun > 0) stun = nextStun;
      if (deploy > 0) {
        deploy -= SIM_STEP;
        continue;
      }
      if (prev.kind === "building" && prev.lifetime && hp > 0) {
        hp -= (prev.maxHp / prev.lifetime) * SIM_STEP;
        if (hp <= 0) {
          hp = 0;
          continue;
        }
      }
      if (
        prev.kind === "tower" &&
        activation !== undefined &&
        activation > 0
      ) {
        activation = Math.max(0, activation - SIM_STEP);
        if (activation < 1e-8) activation = 0;
        continue;
      }
      if (stun > 0) {
        move = 0;
        if (chargeDistance !== undefined) chargeDistance = 0;
        continue;
      }
      if (!prev.active) continue;
      if (canTickPa) {
        paRemaining -= SIM_STEP;
        paChanged = true;
        if (paRemaining > 1e-8) continue;
      }
      if (target && !predInRange(cx, cy, prev, tx, ty, target.radius)) {
        moveScratch.x = cx;
        moveScratch.y = cy;
        moveScratch.air = prev.air;
        moveScratch.card = prev.card;
        moveScratch.speed = prev.speed;
        moveScratch.move = move;
        moveScratch.chargeDistance = chargeDistance;
        targetPointScratch.x = tx;
        targetPointScratch.y = ty;
        advanceMovement(moveScratch, targetPointScratch);
        cx = moveScratch.x;
        cy = moveScratch.y;
        move = moveScratch.move;
        chargeDistance = moveScratch.chargeDistance;
        movedAny = true;
      }
    }
    if (movedAny) {
      x = mirrored ? 18 - cx : cx;
      y = mirrored ? 32 - cy : cy;
    }
  }

  predEntityScratch.x = x;
  predEntityScratch.y = y;
  predEntityScratch.hp = hp;
  predEntityScratch.age = age;
  predEntityScratch.move = move;
  predEntityScratch.cooldown = cooldown;
  predEntityScratch.attack = attack;
  predEntityScratch.deploy = deploy;
  predEntityScratch.stun = stun;
  predEntityScratch.activation = activation;
  predEntityScratch.chargeDistance = chargeDistance;
  predEntityScratch.paChanged = paChanged;
  predEntityScratch.paRemaining = paRemaining;
  predEntityScratch.rageChanged = rageChanged;
  predEntityScratch.rageRemaining = rageRemaining;
  predEntityScratch.slowChanged = slowChanged;
  predEntityScratch.slowRemaining = slowRemaining;
  predEntityScratch.ageOnly = false;
}

const PRED_ENTITY_KEY: Record<string, number> = Object.assign(
  Object.create(null),
  {
    x: 1,
    y: 2,
    hp: 3,
    age: 4,
    move: 5,
    cooldown: 6,
    attack: 7,
    deploy: 8,
    stun: 9,
    activation: 10,
    chargeDistance: 11,
    pendingAttack: 12,
    rage: 13,
    slow: 14,
  },
);

function sameSingleRemaining(expected: number, nv: unknown): boolean {
  if (!nv || typeof nv !== "object" || Array.isArray(nv)) return false;
  const rec = nv as Record<string, unknown>;
  if (!Object.is(expected, rec.remaining)) return false;
  let count = 0;
  for (const k in rec) if (rec[k] !== undefined) count++;
  return count === 1;
}

function sameEntityField(
  predIdx: number,
  prev: EntityItem,
  nv: unknown,
): boolean {
  if (predEntityScratch.ageOnly) {
    if (predIdx === 4) return Object.is(predEntityScratch.age, nv);
    const pv = (prev as unknown as Record<string, unknown>)[
      Object.keys(PRED_ENTITY_KEY)[predIdx - 1]
    ];
    return Object.is(pv, nv) || sameJsonValue(pv, nv);
  }
  switch (predIdx) {
    case 1:
      return Object.is(predEntityScratch.x, nv);
    case 2:
      return Object.is(predEntityScratch.y, nv);
    case 3:
      return Object.is(predEntityScratch.hp, nv);
    case 4:
      return Object.is(predEntityScratch.age, nv);
    case 5:
      return Object.is(predEntityScratch.move, nv);
    case 6:
      return Object.is(predEntityScratch.cooldown, nv);
    case 7:
      return Object.is(predEntityScratch.attack, nv);
    case 8:
      return Object.is(predEntityScratch.deploy, nv);
    case 9:
      return Object.is(predEntityScratch.stun, nv);
    case 10:
      return Object.is(predEntityScratch.activation, nv);
    case 11:
      return Object.is(predEntityScratch.chargeDistance, nv);
    case 12: {
      const pa = prev.pendingAttack;
      if (!predEntityScratch.paChanged) return sameJsonValue(pa, nv);
      if (!pa || !nv || typeof nv !== "object" || Array.isArray(nv))
        return false;
      const nPa = nv as Record<string, unknown>;
      if (!Object.is(predEntityScratch.paRemaining, nPa.remaining))
        return false;
      const pPa = pa as unknown as Record<string, unknown>;
      let pCount = 0;
      for (const k in pPa) {
        if (pPa[k] === undefined) continue;
        pCount++;
        if (k !== "remaining" && !sameJsonValue(pPa[k], nPa[k])) return false;
      }
      let nCount = 0;
      for (const k in nPa) if (nPa[k] !== undefined) nCount++;
      return pCount === nCount;
    }
    case 13:
      return predEntityScratch.rageChanged
        ? sameSingleRemaining(predEntityScratch.rageRemaining, nv)
        : sameJsonValue(prev.rage, nv);
    case 14:
      return predEntityScratch.slowChanged
        ? sameSingleRemaining(predEntityScratch.slowRemaining, nv)
        : sameJsonValue(prev.slow, nv);
    default:
      return false;
  }
}

function applyPredictedEntityFields(
  prev: EntityItem,
  out: Record<string, unknown>,
  ticks: number,
  removed?: readonly string[],
) {
  if (ticks <= 0) return;
  if (predEntityScratch.ageOnly) {
    if (!hasKey(removed, "age")) out.age = predEntityScratch.age;
    return;
  }
  const s = predEntityScratch;
  if (s.x !== prev.x && !hasKey(removed, "x")) out.x = s.x;
  if (s.y !== prev.y && !hasKey(removed, "y")) out.y = s.y;
  if (s.hp !== prev.hp && !hasKey(removed, "hp")) out.hp = s.hp;
  if (s.age !== prev.age && !hasKey(removed, "age")) out.age = s.age;
  if (s.move !== prev.move && !hasKey(removed, "move")) out.move = s.move;
  if (s.cooldown !== prev.cooldown && !hasKey(removed, "cooldown"))
    out.cooldown = s.cooldown;
  if (s.attack !== prev.attack && !hasKey(removed, "attack"))
    out.attack = s.attack;
  if (s.deploy !== prev.deploy && !hasKey(removed, "deploy"))
    out.deploy = s.deploy;
  if (s.stun !== prev.stun && !hasKey(removed, "stun")) out.stun = s.stun;
  if (
    prev.activation !== undefined &&
    s.activation !== prev.activation &&
    !hasKey(removed, "activation")
  )
    out.activation = s.activation;
  if (
    prev.chargeDistance !== undefined &&
    s.chargeDistance !== prev.chargeDistance &&
    !hasKey(removed, "chargeDistance")
  )
    out.chargeDistance = s.chargeDistance;
  if (s.paChanged && prev.pendingAttack && !hasKey(removed, "pendingAttack")) {
    out.pendingAttack = { ...prev.pendingAttack, remaining: s.paRemaining };
  }
  if (s.rageChanged && !hasKey(removed, "rage"))
    out.rage = { remaining: s.rageRemaining };
  if (s.slowChanged && !hasKey(removed, "slow"))
    out.slow = { remaining: s.slowRemaining };
}

function buildPredictedEntity(
  prev: EntityItem,
  ticks: number,
  prevEntities: readonly EntityItem[],
  prevSorted: boolean,
  mirrored: boolean,
): EntityItem {
  computeEntityPrediction(prev, ticks, prevEntities, prevSorted, mirrored);
  const out = { ...(prev as unknown as Record<string, unknown>) };
  if (ticks > 0) {
    if (predEntityScratch.ageOnly) out.age = predEntityScratch.age;
    else applyPredictedEntityFields(prev, out, ticks);
  }
  return out as unknown as EntityItem;
}

const predProjScratch = {
  tx: 0,
  ty: 0,
  delay: 0,
  hasDelay: false,
  elapsed: 0,
  hasElapsed: false,
  remaining: 0,
  duration: 0,
  hasFlight: false,
  fx: 0,
  fy: 0,
};

function computeProjectilePrediction(
  prev: ProjectileItem,
  ticks: number,
  prevEntities: readonly EntityItem[],
  prevEntSorted: boolean,
  nextEntities: readonly EntityItem[],
  nextEntSorted: boolean,
  mirrored: boolean,
) {
  let tx = prev.tx;
  let ty = prev.ty;
  let delay = typeof prev.delay === "number" ? prev.delay : 0;
  const hasDelay = prev.delay !== undefined;
  let elapsed = typeof prev.elapsed === "number" ? prev.elapsed : 0;
  let hasElapsed = prev.elapsed !== undefined;
  let remaining = prev.remaining;
  let duration = prev.duration;
  const prevFlight = prev.flight;
  const hasFlight = prevFlight !== undefined;
  let fx = hasFlight ? prevFlight.x : 0;
  let fy = hasFlight ? prevFlight.y : 0;

  if (ticks > 0) {
    const speed = typeof prev.speed === "number" ? prev.speed : 0;
    const cx = mirrored ? 18 - prev.x : prev.x;
    const cy = mirrored ? 32 - prev.y : prev.y;
    let ctx = mirrored ? 18 - tx : tx;
    let cty = mirrored ? 32 - ty : ty;
    let cfx = hasFlight ? (mirrored ? 18 - fx : fx) : 0;
    let cfy = hasFlight ? (mirrored ? 32 - fy : fy) : 0;

    let homingPrevTarget: EntityItem | undefined;
    let homingNextTarget: EntityItem | undefined;
    let homingGoal: EntityItem | undefined;
    let homingMoving = false;
    let htx = 0;
    let hty = 0;
    if (prev.homing && prev.target !== null) {
      homingNextTarget = lookupSortedOrLinear(
        nextEntities,
        nextEntSorted,
        prev.target,
      );
      if (homingNextTarget && homingNextTarget.hp > 0) {
        homingPrevTarget = lookupSortedOrLinear(
          prevEntities,
          prevEntSorted,
          prev.target,
        );
        if (
          ticks > 1 &&
          homingPrevTarget &&
          (homingPrevTarget.x !== homingNextTarget.x ||
            homingPrevTarget.y !== homingNextTarget.y) &&
          homingPrevTarget.kind === "troop" &&
          homingPrevTarget.speed > 0 &&
          homingPrevTarget.deploy <= 0 &&
          homingPrevTarget.stun <= 0 &&
          homingPrevTarget.target !== null &&
          !homingPrevTarget.rage &&
          !homingPrevTarget.slow &&
          !homingPrevTarget.pendingAttack &&
          !homingPrevTarget.dash &&
          !homingPrevTarget.dashCharge
        ) {
          homingGoal = lookupSortedOrLinear(
            prevEntities,
            prevEntSorted,
            homingPrevTarget.target,
          );
          if (homingGoal) {
            homingMoving = true;
            homingTargetScratch.x = mirrored
              ? 18 - homingPrevTarget.x
              : homingPrevTarget.x;
            homingTargetScratch.y = mirrored
              ? 32 - homingPrevTarget.y
              : homingPrevTarget.y;
            homingTargetScratch.air = homingPrevTarget.air;
            homingTargetScratch.card = homingPrevTarget.card;
            homingTargetScratch.speed = homingPrevTarget.speed;
            homingTargetScratch.move = homingPrevTarget.move;
            homingTargetScratch.chargeDistance = homingPrevTarget.chargeDistance;
            homingGoalScratch.x = mirrored
              ? 18 - homingGoal.x
              : homingGoal.x;
            homingGoalScratch.y = mirrored
              ? 32 - homingGoal.y
              : homingGoal.y;
          }
        }
        htx = mirrored ? 18 - homingNextTarget.x : homingNextTarget.x;
        hty = mirrored ? 32 - homingNextTarget.y : homingNextTarget.y;
      }
    }

    for (let i = 0; i < ticks; i++) {
      if (delay > 1e-8) {
        delay = Math.max(0, delay - SIM_STEP);
        continue;
      }
      if (homingNextTarget && homingNextTarget.hp > 0) {
        if (i === ticks - 1 || !homingMoving) {
          ctx = htx;
          cty = hty;
        } else {
          if (
            !predInRange(
              homingTargetScratch.x,
              homingTargetScratch.y,
              homingPrevTarget!,
              homingGoalScratch.x,
              homingGoalScratch.y,
              homingGoal!.radius,
            )
          ) {
            advanceMovement(homingTargetScratch, homingGoalScratch);
          }
          ctx = homingTargetScratch.x;
          cty = homingTargetScratch.y;
        }
      }
      elapsed += SIM_STEP;
      hasElapsed = true;
      if (speed && hasFlight) {
        const dx = ctx - cfx;
        const dy = cty - cfy;
        const distance = Math.hypot(dx, dy);
        const travel = Math.min(distance, speed * SIM_STEP);
        if (distance > 0) {
          cfx += (dx / distance) * travel;
          cfy += (dy / distance) * travel;
        }
        remaining = Math.max(0, (distance - travel) / speed);
        duration = elapsed + remaining;
      } else {
        remaining = Math.max(0, remaining - SIM_STEP);
        if (hasFlight && duration > 0) {
          const progress = Math.min(1, elapsed / duration);
          cfx = cx + (ctx - cx) * progress;
          cfy = cy + (cty - cy) * progress;
        }
      }
    }
    tx = mirrored ? 18 - ctx : ctx;
    ty = mirrored ? 32 - cty : cty;
    if (hasFlight) {
      fx = mirrored ? 18 - cfx : cfx;
      fy = mirrored ? 32 - cfy : cfy;
    }
  }

  predProjScratch.tx = tx;
  predProjScratch.ty = ty;
  predProjScratch.delay = delay;
  predProjScratch.hasDelay = hasDelay;
  predProjScratch.elapsed = elapsed;
  predProjScratch.hasElapsed = hasElapsed;
  predProjScratch.remaining = remaining;
  predProjScratch.duration = duration;
  predProjScratch.hasFlight = hasFlight;
  predProjScratch.fx = fx;
  predProjScratch.fy = fy;
}

const PRED_PROJ_KEY: Record<string, number> = Object.assign(
  Object.create(null),
  {
    tx: 1,
    ty: 2,
    delay: 3,
    elapsed: 4,
    remaining: 5,
    duration: 6,
    flight: 7,
  },
);

function sameProjField(
  predIdx: number,
  prev: ProjectileItem,
  nv: unknown,
): boolean {
  switch (predIdx) {
    case 1:
      return Object.is(predProjScratch.tx, nv);
    case 2:
      return Object.is(predProjScratch.ty, nv);
    case 3:
      return predProjScratch.hasDelay
        ? Object.is(predProjScratch.delay, nv)
        : nv === undefined;
    case 4:
      return predProjScratch.hasElapsed
        ? Object.is(predProjScratch.elapsed, nv)
        : nv === undefined;
    case 5:
      return Object.is(predProjScratch.remaining, nv);
    case 6:
      return Object.is(predProjScratch.duration, nv);
    case 7: {
      if (!predProjScratch.hasFlight) return sameJsonValue(prev.flight, nv);
      if (!nv || typeof nv !== "object" || Array.isArray(nv)) return false;
      const nf = nv as Record<string, unknown>;
      if (
        !Object.is(predProjScratch.fx, nf.x) ||
        !Object.is(predProjScratch.fy, nf.y)
      )
        return false;
      const pf = prev.flight as unknown as Record<string, unknown>;
      let pCount = 0;
      for (const k in pf) {
        if (pf[k] === undefined) continue;
        pCount++;
        if (k !== "x" && k !== "y" && !sameJsonValue(pf[k], nf[k])) return false;
      }
      let nCount = 0;
      for (const k in nf) if (nf[k] !== undefined) nCount++;
      return pCount === nCount;
    }
    default:
      return false;
  }
}

function buildPredictedProjectile(
  prev: ProjectileItem,
  ticks: number,
  prevEntities: readonly EntityItem[],
  prevEntSorted: boolean,
  nextEntities: readonly EntityItem[],
  nextEntSorted: boolean,
  mirrored: boolean,
): Record<string, unknown> {
  computeProjectilePrediction(
    prev,
    ticks,
    prevEntities,
    prevEntSorted,
    nextEntities,
    nextEntSorted,
    mirrored,
  );
  const out = { ...(prev as unknown as Record<string, unknown>) };
  if (ticks <= 0) return out;
  out.tx = predProjScratch.tx;
  out.ty = predProjScratch.ty;
  if (predProjScratch.hasDelay) out.delay = predProjScratch.delay;
  if (predProjScratch.hasElapsed) out.elapsed = predProjScratch.elapsed;
  out.remaining = predProjScratch.remaining;
  out.duration = predProjScratch.duration;
  if (predProjScratch.hasFlight) {
    out.flight = {
      ...prev.flight,
      x: predProjScratch.fx,
      y: predProjScratch.fy,
    };
  }
  return out;
}

function predictAreaRemaining(prev: AreaItem, ticks: number): number {
  let out = prev.remaining;
  if (ticks > 0 && out > 0) {
    for (let i = 0; i < ticks; i++) {
      out = Math.max(0, out - SIM_STEP);
      if (out < 1e-8) out = 0;
    }
  }
  return out;
}

function packCompactWindow<T extends { id: number }>(
  prev: readonly T[] | undefined,
  next: readonly T[] | undefined,
):
  | { kind: "unchanged" }
  | { kind: "window"; value: CompactWindow<T> }
  | { kind: "full" } {
  if (prev === undefined && next === undefined) return { kind: "unchanged" };
  if (!prev || !next) return { kind: "full" };
  if (prev.length === 0 && next.length === 0) return { kind: "unchanged" };
  if (prev.length === 0 || next.length === 0) return { kind: "full" };
  const prevLast = prev[prev.length - 1].id;
  if (
    prev.length === next.length &&
    prev[0].id === next[0].id &&
    prevLast === next[next.length - 1].id
  )
    return { kind: "unchanged" };
  const overlap = findById(next, prevLast);
  if (overlap < 0) return { kind: "full" };
  const tail = next.slice(overlap + 1);
  return {
    kind: "window",
    value:
      tail.length > 0
        ? [next[0].id, prevLast, tail]
        : [next[0].id, prevLast],
  };
}

function unpackCompactWindow<T extends { id: number }>(
  window: CompactWindow<T>,
  history: readonly T[] | undefined,
  label: string,
): T[] {
  if (!Array.isArray(window) || window.length < 2 || !history)
    throw new Error(`Battle ${label} window has no matching baseline`);
  const [firstId, throughId, tail] = window;
  if (history.at(-1)?.id !== throughId)
    throw new Error(`Battle ${label} window has no matching baseline`);
  const first = findById(history, firstId);
  if (first < 0 || (tail !== undefined && !Array.isArray(tail)))
    throw new Error(`Invalid battle ${label} window`);
  return tail && tail.length > 0
    ? history.slice(first).concat(tail)
    : history.slice(first);
}

function packDeltaList<T extends { id: number }>(
  prevList: readonly T[],
  nextList: readonly T[],
  diffItem: (prev: T, next: T, sorted: boolean) => RecordDelta<T>,
): ListDelta<T> {
  const prevLen = prevList.length;
  const nextLen = nextList.length;
  const sorted = isSortedById(prevList);
  let prevMap: Map<number, T> | undefined;
  if (!sorted) {
    prevMap = new Map<number, T>();
    for (let i = 0; i < prevLen; i++) prevMap.set(prevList[i].id, prevList[i]);
  }
  const out = new Array<RecordDelta<T>>(nextLen);
  let allUnchanged = nextLen === prevLen;
  let pi = 0;
  for (let i = 0; i < nextLen; i++) {
    const next = nextList[i];
    const id = next.id;
    let prev: T | undefined;
    if (sorted) {
      if (pi < prevLen && prevList[pi].id <= id) {
        while (pi < prevLen && prevList[pi].id < id) pi++;
        if (pi < prevLen && prevList[pi].id === id) prev = prevList[pi++];
      } else {
        const idx = findById(prevList, id);
        if (idx >= 0) prev = prevList[idx];
      }
    } else {
      prev = prevMap!.get(id);
    }
    if (!prev) {
      out[i] = next;
      allUnchanged = false;
      continue;
    }
    if (allUnchanged && prev !== prevList[i]) allUnchanged = false;
    const entry = diffItem(prev, next, sorted);
    out[i] = entry;
    if (typeof entry !== "number") allUnchanged = false;
  }
  return allUnchanged ? 1 : out;
}

function unpackDeltaList<T extends { id: number }>(
  deltas: ListDelta<T>,
  prevList: readonly T[] | undefined,
  label: string,
  buildUnchanged: (prev: T, sorted: boolean) => T,
  applyDelta: (
    prev: T,
    patch: Record<string, unknown>,
    removed: readonly string[] | undefined,
    sorted: boolean,
  ) => T,
): T[] {
  if (!prevList)
    throw new Error(`Battle ${label} delta has no matching baseline`);
  const prevLen = prevList.length;
  const sorted = isSortedById(prevList);
  if (deltas === 1) {
    const out = new Array<T>(prevLen);
    for (let i = 0; i < prevLen; i++) out[i] = buildUnchanged(prevList[i], sorted);
    return out;
  }
  if (!Array.isArray(deltas))
    throw new Error(`Battle ${label} delta has no matching baseline`);
  let prevMap: Map<number, T> | undefined;
  if (!sorted) {
    prevMap = new Map<number, T>();
    for (let i = 0; i < prevLen; i++) prevMap.set(prevList[i].id, prevList[i]);
  }
  const out = new Array<T>(deltas.length);
  let pi = 0;
  const lookup = (id: number): T | undefined => {
    if (sorted) {
      if (pi < prevLen && prevList[pi].id <= id) {
        while (pi < prevLen && prevList[pi].id < id) pi++;
        if (pi < prevLen && prevList[pi].id === id) return prevList[pi++];
      }
      const idx = findById(prevList, id);
      return idx >= 0 ? prevList[idx] : undefined;
    }
    return prevMap!.get(id);
  };
  for (let i = 0; i < deltas.length; i++) {
    const entry = deltas[i];
    if (typeof entry === "number") {
      const prev = lookup(entry);
      if (!prev)
        throw new Error(`Battle ${label} delta has no matching baseline`);
      out[i] = buildUnchanged(prev, sorted);
      continue;
    }
    if (!Array.isArray(entry)) {
      if (!entry || typeof entry !== "object")
        throw new Error(`Invalid battle ${label} entry`);
      out[i] = entry;
      continue;
    }
    const [id, patch, removed] = entry;
    const prev = lookup(id);
    if (!prev || !patch || typeof patch !== "object")
      throw new Error(`Battle ${label} delta has no matching baseline`);
    out[i] = applyDelta(prev, patch, removed, sorted);
  }
  return out;
}

function diffModernEntity(
  prev: EntityItem,
  next: EntityItem,
): RecordDelta<EntityItem> | undefined {
  // Fast exit for idle towers (~65% of all entity frames) whose only change is age.
  if (
    predEntityScratch.ageOnly &&
    next.kind === "tower" &&
    Object.is(predEntityScratch.age, next.age) &&
    prev.hp === next.hp &&
    prev.x === next.x &&
    prev.y === next.y &&
    prev.target === next.target &&
    prev.active === next.active &&
    prev.cooldown === next.cooldown &&
    prev.attack === next.attack &&
    prev.deploy === next.deploy &&
    prev.stun === next.stun &&
    prev.move === next.move &&
    prev.activation === next.activation &&
    prev.spawnTimer === next.spawnTimer &&
    prev.pendingAttack === next.pendingAttack &&
    prev.rage === next.rage &&
    prev.slow === next.slow &&
    prev.poison === next.poison &&
    prev.heal === next.heal &&
    prev.attackPausedByStun === next.attackPausedByStun &&
    prev.animationTime === next.animationTime &&
    prev.team === next.team &&
    prev.card === next.card &&
    prev.maxHp === next.maxHp &&
    prev.king === next.king &&
    prev.lane === next.lane &&
    prev.nativeLane === next.nativeLane &&
    prev.nativeDistantMirrored === next.nativeDistantMirrored &&
    prev.shield === next.shield &&
    prev.burrow === next.burrow &&
    prev.inferno === next.inferno &&
    prev.banditRecovery === next.banditRecovery &&
    prev.dash === next.dash
  ) {
    return next.id;
  }

  let patch: Record<string, unknown> | undefined;
  let removed: string[] | undefined;

  if (predEntityScratch.ageOnly) {
    if (!Object.is(prev.x, next.x)) (patch ??= {}).x = next.x;
    if (!Object.is(prev.y, next.y)) (patch ??= {}).y = next.y;
    if (!Object.is(prev.hp, next.hp)) (patch ??= {}).hp = next.hp;
    if (!Object.is(predEntityScratch.age, next.age))
      (patch ??= {}).age = next.age;
    if (!Object.is(prev.move, next.move)) (patch ??= {}).move = next.move;
    if (!Object.is(prev.cooldown, next.cooldown))
      (patch ??= {}).cooldown = next.cooldown;
    if (!Object.is(prev.attack, next.attack))
      (patch ??= {}).attack = next.attack;
    if (!Object.is(prev.deploy, next.deploy))
      (patch ??= {}).deploy = next.deploy;
    if (!Object.is(prev.stun, next.stun)) (patch ??= {}).stun = next.stun;
    if (prev.activation !== next.activation) {
      if (next.activation === undefined) (removed ??= []).push("activation");
      else if (!Object.is(prev.activation, next.activation))
        (patch ??= {}).activation = next.activation;
    }
    if (prev.chargeDistance !== next.chargeDistance) {
      if (next.chargeDistance === undefined)
        (removed ??= []).push("chargeDistance");
      else if (!Object.is(prev.chargeDistance, next.chargeDistance))
        (patch ??= {}).chargeDistance = next.chargeDistance;
    }
  } else {
    const s = predEntityScratch;
    if (!Object.is(s.x, next.x)) (patch ??= {}).x = next.x;
    if (!Object.is(s.y, next.y)) (patch ??= {}).y = next.y;
    if (!Object.is(s.hp, next.hp)) (patch ??= {}).hp = next.hp;
    if (!Object.is(s.age, next.age)) (patch ??= {}).age = next.age;
    if (!Object.is(s.move, next.move)) (patch ??= {}).move = next.move;
    if (!Object.is(s.cooldown, next.cooldown))
      (patch ??= {}).cooldown = next.cooldown;
    if (!Object.is(s.attack, next.attack)) (patch ??= {}).attack = next.attack;
    if (!Object.is(s.deploy, next.deploy)) (patch ??= {}).deploy = next.deploy;
    if (!Object.is(s.stun, next.stun)) (patch ??= {}).stun = next.stun;
    if (prev.activation !== undefined || next.activation !== undefined) {
      if (next.activation === undefined) (removed ??= []).push("activation");
      else if (!Object.is(s.activation, next.activation))
        (patch ??= {}).activation = next.activation;
    }
    if (
      prev.chargeDistance !== undefined ||
      next.chargeDistance !== undefined
    ) {
      if (next.chargeDistance === undefined)
        (removed ??= []).push("chargeDistance");
      else if (!Object.is(s.chargeDistance, next.chargeDistance))
        (patch ??= {}).chargeDistance = next.chargeDistance;
    }
  }

  if (!Object.is(prev.target, next.target)) (patch ??= {}).target = next.target;
  if (!Object.is(prev.active, next.active)) (patch ??= {}).active = next.active;
  if (!Object.is(prev.spawnTimer, next.spawnTimer))
    (patch ??= {}).spawnTimer = next.spawnTimer;

  if (prev.shield !== next.shield) {
    if (next.shield === undefined) (removed ??= []).push("shield");
    else if (!Object.is(prev.shield, next.shield))
      (patch ??= {}).shield = next.shield;
  }
  if (prev.attackPausedByStun !== next.attackPausedByStun) {
    if (next.attackPausedByStun === undefined)
      (removed ??= []).push("attackPausedByStun");
    else (patch ??= {}).attackPausedByStun = next.attackPausedByStun;
  }
  if (prev.animationTime !== next.animationTime) {
    if (next.animationTime === undefined) (removed ??= []).push("animationTime");
    else if (!Object.is(prev.animationTime, next.animationTime))
      (patch ??= {}).animationTime = next.animationTime;
  }
  if (prev.sparkyCharge !== next.sparkyCharge) {
    if (next.sparkyCharge === undefined) (removed ??= []).push("sparkyCharge");
    else if (!Object.is(prev.sparkyCharge, next.sparkyCharge))
      (patch ??= {}).sparkyCharge = next.sparkyCharge;
  }
  if (prev.volleyRandomState !== next.volleyRandomState) {
    if (next.volleyRandomState === undefined)
      (removed ??= []).push("volleyRandomState");
    else (patch ??= {}).volleyRandomState = next.volleyRandomState;
  }
  if (prev.dashReentry !== next.dashReentry) {
    if (next.dashReentry === undefined) (removed ??= []).push("dashReentry");
    else (patch ??= {}).dashReentry = next.dashReentry;
  }
  if (prev.dashAttraction !== next.dashAttraction) {
    if (next.dashAttraction === undefined)
      (removed ??= []).push("dashAttraction");
    else if (!Object.is(prev.dashAttraction, next.dashAttraction))
      (patch ??= {}).dashAttraction = next.dashAttraction;
  }
  if (prev.dashCooldown !== next.dashCooldown) {
    if (next.dashCooldown === undefined) (removed ??= []).push("dashCooldown");
    else if (!Object.is(prev.dashCooldown, next.dashCooldown))
      (patch ??= {}).dashCooldown = next.dashCooldown;
  }
  if (prev.spawnIndex !== next.spawnIndex) {
    if (next.spawnIndex === undefined) (removed ??= []).push("spawnIndex");
    else (patch ??= {}).spawnIndex = next.spawnIndex;
  }
  if (prev.spawnBurst !== next.spawnBurst) {
    if (next.spawnBurst === undefined) (removed ??= []).push("spawnBurst");
    else if (!Object.is(prev.spawnBurst, next.spawnBurst))
      (patch ??= {}).spawnBurst = next.spawnBurst;
  }

  if (prev.pendingAttack !== undefined || next.pendingAttack !== undefined) {
    if (next.pendingAttack === undefined)
      (removed ??= []).push("pendingAttack");
    else if (!sameEntityField(12, prev, next.pendingAttack))
      (patch ??= {}).pendingAttack = next.pendingAttack;
  }
  if (prev.rage !== undefined || next.rage !== undefined) {
    if (next.rage === undefined) (removed ??= []).push("rage");
    else if (!sameEntityField(13, prev, next.rage))
      (patch ??= {}).rage = next.rage;
  }
  if (prev.slow !== undefined || next.slow !== undefined) {
    if (next.slow === undefined) (removed ??= []).push("slow");
    else if (!sameEntityField(14, prev, next.slow))
      (patch ??= {}).slow = next.slow;
  }
  if (prev.poison !== undefined || next.poison !== undefined) {
    if (next.poison === undefined) (removed ??= []).push("poison");
    else if (
      prev.poison === undefined ||
      !Object.is(prev.poison.remaining, next.poison.remaining) ||
      !Object.is(prev.poison.elapsed, next.poison.elapsed)
    )
      (patch ??= {}).poison = next.poison;
  }
  if (prev.heal !== undefined || next.heal !== undefined) {
    if (next.heal === undefined) (removed ??= []).push("heal");
    else if (
      prev.heal === undefined ||
      !Object.is(prev.heal.remaining, next.heal.remaining) ||
      !Object.is(prev.heal.elapsed, next.heal.elapsed)
    )
      (patch ??= {}).heal = next.heal;
  }
  if (prev.inferno !== undefined || next.inferno !== undefined) {
    if (next.inferno === undefined) (removed ??= []).push("inferno");
    else if (!sameJsonValue(prev.inferno, next.inferno))
      (patch ??= {}).inferno = next.inferno;
  }
  if (prev.banditRecovery !== undefined || next.banditRecovery !== undefined) {
    if (next.banditRecovery === undefined)
      (removed ??= []).push("banditRecovery");
    else if (!sameJsonValue(prev.banditRecovery, next.banditRecovery))
      (patch ??= {}).banditRecovery = next.banditRecovery;
  }
  if (prev.dashCharge !== undefined || next.dashCharge !== undefined) {
    if (next.dashCharge === undefined) (removed ??= []).push("dashCharge");
    else if (!sameJsonValue(prev.dashCharge, next.dashCharge))
      (patch ??= {}).dashCharge = next.dashCharge;
  }
  if (prev.dash !== undefined || next.dash !== undefined) {
    if (next.dash === undefined) (removed ??= []).push("dash");
    else if (!sameJsonValue(prev.dash, next.dash))
      (patch ??= {}).dash = next.dash;
  }
  if (prev.burrow !== undefined || next.burrow !== undefined) {
    if (next.burrow === undefined) (removed ??= []).push("burrow");
    else if (
      prev.burrow === undefined ||
      prev.burrow.phase !== next.burrow.phase ||
      !Object.is(prev.burrow.exposure, next.burrow.exposure) ||
      !Object.is(prev.burrow.idle, next.burrow.idle)
    )
      (patch ??= {}).burrow = next.burrow;
  }

  if (
    prev.team !== next.team ||
    prev.card !== next.card ||
    prev.kind !== next.kind ||
    prev.maxHp !== next.maxHp ||
    prev.maxShield !== next.maxShield ||
    prev.radius !== next.radius ||
    prev.damage !== next.damage ||
    prev.range !== next.range ||
    prev.interval !== next.interval ||
    prev.speed !== next.speed ||
    prev.air !== next.air ||
    prev.nativeLane !== next.nativeLane ||
    prev.nativeDistantMirrored !== next.nativeDistantMirrored ||
    prev.targetScoreBias !== next.targetScoreBias ||
    prev.king !== next.king ||
    prev.lane !== next.lane ||
    prev.lifetime !== next.lifetime ||
    prev.clone !== next.clone ||
    prev.deployVisualDelay !== next.deployVisualDelay
  ) {
    return undefined;
  }

  if (removed) return [next.id, patch ?? {}, removed];
  if (patch) return [next.id, patch];
  return next.id;
}

function diffGenericRecord<T extends { id: number }>(
  prev: T,
  next: T,
  predMap: Record<string, number> | null,
  samePred?: (idx: number, prev: T, nv: unknown) => boolean,
  singlePredKey?: string,
  singlePredVal?: unknown,
  extraRemovedKey?: string,
): RecordDelta<T> {
  const prevRec = prev as unknown as Record<string, unknown>;
  const nextRec = next as unknown as Record<string, unknown>;
  let patch: Record<string, unknown> | undefined;
  for (const k in nextRec) {
    const nv = nextRec[k];
    if (nv === undefined) continue;
    if (predMap && samePred) {
      const idx = predMap[k];
      if (idx !== undefined) {
        if (!samePred(idx, prev, nv)) (patch ??= {})[k] = nv;
        continue;
      }
    }
    const pv = k === singlePredKey ? singlePredVal : prevRec[k];
    if (!Object.is(pv, nv) && !sameJsonValue(pv, nv)) (patch ??= {})[k] = nv;
  }
  let removed: string[] | undefined;
  for (const k in prevRec) {
    if (prevRec[k] !== undefined && nextRec[k] === undefined)
      (removed ??= []).push(k);
  }
  if (
    extraRemovedKey !== undefined &&
    prevRec[extraRemovedKey] === undefined &&
    nextRec[extraRemovedKey] === undefined
  ) {
    (removed ??= []).push(extraRemovedKey);
  }
  if (removed) return [next.id, patch ?? {}, removed];
  if (patch) return [next.id, patch];
  return next.id;
}

function packEntities(
  prevList: readonly EntityItem[],
  nextList: readonly EntityItem[],
  ticks: number,
  mirrored: boolean,
): ListDelta<EntityItem> {
  const prevLen = prevList.length;
  const nextLen = nextList.length;
  const sorted = isSortedById(prevList);
  let prevMap: Map<number, EntityItem> | undefined;
  if (!sorted) {
    prevMap = new Map<number, EntityItem>();
    for (let i = 0; i < prevLen; i++) prevMap.set(prevList[i].id, prevList[i]);
  }
  const out = new Array<RecordDelta<EntityItem>>(nextLen);
  let allUnchanged = nextLen === prevLen;
  let pi = 0;
  for (let i = 0; i < nextLen; i++) {
    const next = nextList[i];
    const id = next.id;
    let prev: EntityItem | undefined;
    if (sorted) {
      if (pi < prevLen && prevList[pi].id <= id) {
        while (pi < prevLen && prevList[pi].id < id) pi++;
        if (pi < prevLen && prevList[pi].id === id) prev = prevList[pi++];
      } else {
        const idx = findById(prevList, id);
        if (idx >= 0) prev = prevList[idx];
      }
    } else {
      prev = prevMap!.get(id);
    }
    if (!prev) {
      out[i] = next;
      allUnchanged = false;
      continue;
    }
    if (allUnchanged && prev !== prevList[i]) allUnchanged = false;
    computeEntityPrediction(prev, ticks, prevList, sorted, mirrored);
    if (prev.nativeAttackClock === true && next.nativeAttackClock === true) {
      const fast = diffModernEntity(prev, next);
      if (fast !== undefined) {
        out[i] = fast;
        if (typeof fast !== "number") allUnchanged = false;
        continue;
      }
    }
    const entry = diffGenericRecord(
      prev,
      next,
      PRED_ENTITY_KEY,
      sameEntityField,
    );
    out[i] = entry;
    if (typeof entry !== "number") allUnchanged = false;
  }
  return allUnchanged ? 1 : out;
}

function unpackEntities(
  deltas: ListDelta<EntityItem>,
  prevList: readonly EntityItem[] | undefined,
  ticks: number,
  mirrored: boolean,
  prevNormalized: boolean,
): { entities: EntityItem[]; normalized: boolean } {
  if (!prevList)
    throw new Error("Battle entity delta has no matching baseline");
  const prevLen = prevList.length;
  const sorted = isSortedById(prevList);
  if (deltas === 1) {
    const out = new Array<EntityItem>(prevLen);
    for (let i = 0; i < prevLen; i++) {
      out[i] = buildPredictedEntity(
        prevList[i],
        ticks,
        prevList,
        sorted,
        mirrored,
      );
    }
    return { entities: out, normalized: prevNormalized };
  }
  if (!Array.isArray(deltas))
    throw new Error("Battle entity delta has no matching baseline");
  let prevMap: Map<number, EntityItem> | undefined;
  if (!sorted) {
    prevMap = new Map<number, EntityItem>();
    for (let i = 0; i < prevLen; i++) prevMap.set(prevList[i].id, prevList[i]);
  }
  const out = new Array<EntityItem>(deltas.length);
  let normalized = prevNormalized;
  let pi = 0;
  for (let i = 0; i < deltas.length; i++) {
    const entry = deltas[i];
    if (typeof entry === "number") {
      let prev: EntityItem | undefined;
      if (sorted) {
        if (pi < prevLen && prevList[pi].id <= entry) {
          while (pi < prevLen && prevList[pi].id < entry) pi++;
          if (pi < prevLen && prevList[pi].id === entry) prev = prevList[pi++];
        } else {
          const idx = findById(prevList, entry);
          if (idx >= 0) prev = prevList[idx];
        }
      } else {
        prev = prevMap!.get(entry);
      }
      if (!prev)
        throw new Error("Battle entity delta has no matching baseline");
      out[i] = buildPredictedEntity(prev, ticks, prevList, sorted, mirrored);
      continue;
    }
    if (!Array.isArray(entry)) {
      if (!entry || typeof entry !== "object")
        throw new Error("Invalid battle entity entry");
      if (normalized) {
        const norm = normalizeEntity(entry);
        if (norm) out[i] = norm;
        else {
          out[i] = entry;
          normalized = false;
        }
      } else {
        out[i] = entry;
      }
      continue;
    }
    const [id, patch, removed] = entry;
    let prev: EntityItem | undefined;
    if (sorted) {
      if (pi < prevLen && prevList[pi].id <= id) {
        while (pi < prevLen && prevList[pi].id < id) pi++;
        if (pi < prevLen && prevList[pi].id === id) prev = prevList[pi++];
      } else {
        const idx = findById(prevList, id);
        if (idx >= 0) prev = prevList[idx];
      }
    } else {
      prev = prevMap!.get(id);
    }
    if (!prev || !patch || typeof patch !== "object")
      throw new Error("Battle entity delta has no matching baseline");
    computeEntityPrediction(prev, ticks, prevList, sorted, mirrored);
    let canStayNorm = normalized;
    if (canStayNorm && removed) {
      for (let r = 0; r < removed.length; r++) {
        if (NORMALIZED_ENTITY_KEYS[removed[r]] === undefined) {
          canStayNorm = false;
          break;
        }
      }
    }
    if (canStayNorm) {
      for (const k in patch) {
        if (NORMALIZED_ENTITY_KEYS[k] === undefined) {
          canStayNorm = false;
          break;
        }
      }
    }
    let rec: Record<string, unknown>;
    if (canStayNorm) {
      rec = { ...(prev as unknown as Record<string, unknown>) };
      if (removed) {
        for (let r = 0; r < removed.length; r++) rec[removed[r]] = undefined;
      }
      if (ticks > 0) {
        if (predEntityScratch.ageOnly) {
          if (!hasKey(removed, "age")) rec.age = predEntityScratch.age;
        } else {
          applyPredictedEntityFields(prev, rec, ticks, removed);
        }
      }
      for (const k in patch) rec[k] = patch[k];
      out[i] = rec as unknown as EntityItem;
      continue;
    }
    normalized = false;
    if (removed && removed.length > 0) {
      rec = omitKeys(prev as unknown as Record<string, unknown>, removed);
      applyPredictedEntityFields(prev, rec, ticks, removed);
    } else {
      rec = { ...(prev as unknown as Record<string, unknown>) };
      applyPredictedEntityFields(prev, rec, ticks);
    }
    for (const k in patch) rec[k] = patch[k];
    out[i] = rec as unknown as EntityItem;
  }
  return { entities: out, normalized };
}

function packProjectiles(
  prevList: readonly ProjectileItem[],
  nextList: readonly ProjectileItem[],
  prevEntities: readonly EntityItem[],
  nextEntities: readonly EntityItem[],
  ticks: number,
  mirrored: boolean,
): ListDelta<ProjectileItem> {
  const prevEntSorted = isSortedById(prevEntities);
  const nextEntSorted = isSortedById(nextEntities);
  return packDeltaList(prevList, nextList, (prev, next) => {
    computeProjectilePrediction(
      prev,
      ticks,
      prevEntities,
      prevEntSorted,
      nextEntities,
      nextEntSorted,
      mirrored,
    );
    return diffGenericRecord(
      prev,
      next,
      PRED_PROJ_KEY,
      sameProjField,
      undefined,
      undefined,
      predProjScratch.hasElapsed ? "elapsed" : undefined,
    );
  });
}

function unpackProjectiles(
  deltas: ListDelta<ProjectileItem>,
  prevList: readonly ProjectileItem[] | undefined,
  prevEntities: readonly EntityItem[],
  nextEntities: readonly EntityItem[],
  ticks: number,
  mirrored: boolean,
): ProjectileItem[] {
  const prevEntSorted = isSortedById(prevEntities);
  const nextEntSorted = isSortedById(nextEntities);
  return unpackDeltaList(
    deltas,
    prevList,
    "projectile",
    (prev) =>
      buildPredictedProjectile(
        prev,
        ticks,
        prevEntities,
        prevEntSorted,
        nextEntities,
        nextEntSorted,
        mirrored,
      ) as unknown as ProjectileItem,
    (prev, patch, removed) => {
      const predRec = buildPredictedProjectile(
        prev,
        ticks,
        prevEntities,
        prevEntSorted,
        nextEntities,
        nextEntSorted,
        mirrored,
      );
      const rec =
        removed && removed.length > 0 ? omitKeys(predRec, removed) : predRec;
      for (const k in patch) rec[k] = patch[k];
      return rec as unknown as ProjectileItem;
    },
  );
}

function packAreas(
  prevList: readonly AreaItem[],
  nextList: readonly AreaItem[],
  ticks: number,
): ListDelta<AreaItem> {
  return packDeltaList(prevList, nextList, (prev, next) =>
    diffGenericRecord(
      prev,
      next,
      null,
      undefined,
      "remaining",
      predictAreaRemaining(prev, ticks),
    ),
  );
}

function unpackAreas(
  deltas: ListDelta<AreaItem>,
  prevList: readonly AreaItem[] | undefined,
  ticks: number,
): AreaItem[] {
  return unpackDeltaList(
    deltas,
    prevList,
    "area",
    (prev) => ({ ...prev, remaining: predictAreaRemaining(prev, ticks) }),
    (prev, patch, removed) => {
      const predRec: Record<string, unknown> = {
        ...(prev as unknown as Record<string, unknown>),
        remaining: predictAreaRemaining(prev, ticks),
      };
      const rec =
        removed && removed.length > 0 ? omitKeys(predRec, removed) : predRec;
      for (const k in patch) rec[k] = patch[k];
      return rec as unknown as AreaItem;
    },
  );
}

function sameStringArray(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function packPlayerSide(
  prev: Players["blue"],
  next: Players["blue"],
  predictedElixir: number | undefined,
): [Record<string, unknown>, string[]?] | undefined {
  let patch: Record<string, unknown> | undefined;
  const pRec = prev as unknown as Record<string, unknown>;
  const nRec = next as unknown as Record<string, unknown>;
  const baseElixir = predictedElixir !== undefined ? predictedElixir : prev.elixir;
  if (!Object.is(baseElixir, next.elixir)) (patch ??= {}).elixir = next.elixir;
  if (prev.crowns !== next.crowns) (patch ??= {}).crowns = next.crowns;
  if (!sameStringArray(prev.hand, next.hand)) (patch ??= {}).hand = next.hand;
  if (!sameStringArray(prev.queue, next.queue))
    (patch ??= {}).queue = next.queue;
  let removed: string[] | undefined;
  for (const k in nRec) {
    if (k === "elixir" || k === "crowns" || k === "hand" || k === "queue")
      continue;
    const nv = nRec[k];
    if (nv === undefined) continue;
    if (!Object.is(pRec[k], nv) && !sameJsonValue(pRec[k], nv))
      (patch ??= {})[k] = nv;
  }
  for (const k in pRec) {
    if (pRec[k] !== undefined && nRec[k] === undefined)
      (removed ??= []).push(k);
  }
  if (removed) return [patch ?? {}, removed];
  if (patch) return [patch];
  return undefined;
}

function unpackPlayerSide(
  prev: Players["blue"],
  delta: [Record<string, unknown>, string[]?] | undefined,
  predictedElixir: number | undefined,
): Players["blue"] {
  const base = clonePlayerFast(prev) as unknown as Record<string, unknown>;
  if (predictedElixir !== undefined && typeof base.elixir === "number")
    base.elixir = predictedElixir;
  if (!delta) return base as unknown as Players["blue"];
  const [patch, removed] = delta;
  const rec = removed && removed.length > 0 ? omitKeys(base, removed) : base;
  for (const k in patch) rec[k] = patch[k];
  return rec as unknown as Players["blue"];
}

function cloneSnapshotBaseline(state: BattleSnapshot): BattleSnapshot {
  const entLen = state.entities.length;
  const entities = new Array<EntityItem>(entLen);
  for (let i = 0; i < entLen; i++)
    entities[i] = cloneEntityFast(state.entities[i]);
  const projLen = state.projectiles.length;
  const projectiles = new Array<ProjectileItem>(projLen);
  for (let i = 0; i < projLen; i++)
    projectiles[i] = cloneProjectileFast(state.projectiles[i]);
  let areas: Areas | undefined;
  if (state.areas !== undefined) {
    const areaLen = state.areas.length;
    areas = new Array<AreaItem>(areaLen);
    for (let i = 0; i < areaLen; i++) areas[i] = cloneAreaFast(state.areas[i]);
  }
  const out: BattleSnapshot = {
    ...state,
    entities,
    projectiles,
    events: state.events.slice(),
    players: {
      blue: clonePlayerFast(state.players.blue),
      red: clonePlayerFast(state.players.red),
    },
  };
  if (areas !== undefined) out.areas = areas;
  if (state.audioEvents !== undefined)
    out.audioEvents = state.audioEvents.slice();
  if (state.lifecycleAudioEvents !== undefined)
    out.lifecycleAudioEvents = state.lifecycleAudioEvents.slice();
  return out;
}

export function battleEventCursor(
  { matchId, state }: State,
  includeStateDeltas = false,
): EventCursor | undefined {
  if (!matchId) return undefined;
  const lastEvent = state.events.at(-1)?.id;
  if (!includeStateDeltas) {
    return lastEvent !== undefined ? { matchId, id: lastEvent } : undefined;
  }
  return {
    matchId,
    id: lastEvent,
    state: cloneSnapshotBaseline(state),
  };
}

export function packPeerState(
  message: State,
  cursor: EventCursor | undefined,
  stateDeltas = false,
): PeerStatePacket {
  const event: PeerStatePacket = { kind: "event", message };
  if (!cursor || cursor.matchId !== message.matchId) return event;
  const srcState = message.state;

  if (!stateDeltas || !cursor.state) {
    if (srcState.events.length === 0 || cursor.id === undefined) return event;
    const overlap = findById(srcState.events, cursor.id);
    if (overlap < 0) return event;
    event.eventWindow = { first: srcState.events[0].id, through: cursor.id };
    event.message = {
      ...message,
      state: { ...srcState, events: srcState.events.slice(overlap + 1) },
    };
    return event;
  }

  const prevState = cursor.state;
  const delta: PeerStateDelta = {};
  const statePatch: Record<string, unknown> = {};
  const prevRec = prevState as unknown as Record<string, unknown>;
  const srcRec = srcState as unknown as Record<string, unknown>;

  for (const k in srcRec) {
    if (DELTA_MANAGED_KEYS[k] !== undefined) continue;
    const nv = srcRec[k];
    if (nv === undefined) continue;
    const pv = prevRec[k];
    if (!Object.is(pv, nv) && !sameJsonValue(pv, nv)) statePatch[k] = nv;
  }
  let removedTop: string[] | undefined;
  for (const k in prevRec) {
    if (DELTA_MANAGED_KEYS[k] !== undefined) continue;
    if (prevRec[k] !== undefined && srcRec[k] === undefined)
      (removedTop ??= []).push(k);
  }

  const evRes = packCompactWindow(prevState.events, srcState.events);
  if (evRes.kind === "window") delta.ew = evRes.value;
  else if (evRes.kind === "full") statePatch.events = srcState.events;

  const auRes = packCompactWindow(prevState.audioEvents, srcState.audioEvents);
  if (auRes.kind === "window") delta.aw = auRes.value;
  else if (auRes.kind === "full") {
    if (srcState.audioEvents !== undefined)
      statePatch.audioEvents = srcState.audioEvents;
    else (removedTop ??= []).push("audioEvents");
  }

  const lcRes = packCompactWindow(
    prevState.lifecycleAudioEvents,
    srcState.lifecycleAudioEvents,
  );
  if (lcRes.kind === "window") delta.lw = lcRes.value;
  else if (lcRes.kind === "full") {
    if (srcState.lifecycleAudioEvents !== undefined)
      statePatch.lifecycleAudioEvents = srcState.lifecycleAudioEvents;
    else (removedTop ??= []).push("lifecycleAudioEvents");
  }

  const tickDelta =
    srcState.tick > prevState.tick ? srcState.tick - prevState.tick : 0;
  const mirrored = prevState.nativeArmyViewMirrored === true;

  if (srcState.entities.length > 0 || prevState.entities.length > 0) {
    delta.e = packEntities(
      prevState.entities,
      srcState.entities,
      tickDelta,
      mirrored,
    );
  }

  if (srcState.projectiles.length > 0 || prevState.projectiles.length > 0) {
    delta.p = packProjectiles(
      prevState.projectiles,
      srcState.projectiles,
      prevState.entities,
      srcState.entities,
      tickDelta,
      mirrored,
    );
  }

  if (
    (srcState.areas && srcState.areas.length > 0) ||
    (prevState.areas && prevState.areas.length > 0)
  ) {
    if (srcState.areas !== undefined && prevState.areas !== undefined) {
      delta.a = packAreas(prevState.areas, srcState.areas, tickDelta);
    } else if (srcState.areas !== undefined) {
      statePatch.areas = srcState.areas;
    } else {
      (removedTop ??= []).push("areas");
    }
  } else if (prevState.areas === undefined && srcState.areas !== undefined) {
    statePatch.areas = srcState.areas;
  } else if (prevState.areas !== undefined && srcState.areas === undefined) {
    (removedTop ??= []).push("areas");
  }

  let predBlueElixir: number | undefined;
  let predRedElixir: number | undefined;
  if (tickDelta > 0 && !srcState.winner) {
    const b1 = stepElixir(
      prevState.players.blue.elixir,
      prevState.tick,
      srcState.tick,
      srcState.pacing,
      false,
    );
    const r1 = stepElixir(
      prevState.players.red.elixir,
      prevState.tick,
      srcState.tick,
      srcState.pacing,
      false,
    );
    const m1 =
      (Object.is(b1, srcState.players.blue.elixir) ? 1 : 0) +
      (Object.is(r1, srcState.players.red.elixir) ? 1 : 0);
    if (m1 < 2 && srcState.tick * SIM_STEP < 120) {
      const b2 = stepElixir(
        prevState.players.blue.elixir,
        prevState.tick,
        srcState.tick,
        srcState.pacing,
        true,
      );
      const r2 = stepElixir(
        prevState.players.red.elixir,
        prevState.tick,
        srcState.tick,
        srcState.pacing,
        true,
      );
      const m2 =
        (Object.is(b2, srcState.players.blue.elixir) ? 1 : 0) +
        (Object.is(r2, srcState.players.red.elixir) ? 1 : 0);
      if (m2 > m1) {
        delta.dm = 1;
        predBlueElixir = b2;
        predRedElixir = r2;
      } else {
        predBlueElixir = b1;
        predRedElixir = r1;
      }
    } else {
      predBlueElixir = b1;
      predRedElixir = r1;
    }
  }

  const bluePatch = packPlayerSide(
    prevState.players.blue,
    srcState.players.blue,
    predBlueElixir,
  );
  const redPatch = packPlayerSide(
    prevState.players.red,
    srcState.players.red,
    predRedElixir,
  );
  if (bluePatch || redPatch) {
    const pl: PlayerDeltas = {};
    if (bluePatch) pl.b = bluePatch;
    if (redPatch) pl.r = redPatch;
    delta.pl = pl;
  }

  if (removedTop) delta.r = removedTop;
  event.delta = delta;
  event.message = {
    ...message,
    state: statePatch as unknown as BattleSnapshot,
  };
  return event;
}

export function unpackPeerState(
  message: State,
  window: IdWindow | undefined,
  previous: EventBaseline | undefined,
  extras?: Pick<PeerStatePacket, "delta">,
): State {
  if (!previous || previous.matchId !== message.matchId)
    throw new Error("Battle event window has no matching baseline");

  if (!extras?.delta) {
    if (!window || previous.events.at(-1)?.id !== window.through)
      throw new Error("Battle event window has no matching baseline");
    const first = findById(previous.events, window.first);
    if (first < 0 || !Array.isArray(message.state.events))
      throw new Error("Invalid battle event window");
    return {
      ...message,
      state: {
        ...message.state,
        events: previous.events.slice(first).concat(message.state.events),
      },
    };
  }

  const prevState = previous.state;
  if (!prevState)
    throw new Error("Battle state delta has no matching baseline");
  const delta = extras.delta;
  const patchRec = message.state as unknown as Record<string, unknown>;
  const prevRec = prevState as unknown as Record<string, unknown>;
  const removed = delta.r;
  const nextRec =
    removed && removed.length > 0 ? omitKeys(prevRec, removed) : { ...prevRec };
  for (const k in patchRec) nextRec[k] = patchRec[k];

  if (delta.ew !== undefined)
    nextRec.events = unpackCompactWindow(delta.ew, prevState.events, "event");
  if (delta.aw !== undefined)
    nextRec.audioEvents = unpackCompactWindow(
      delta.aw,
      prevState.audioEvents,
      "audio",
    );
  if (delta.lw !== undefined)
    nextRec.lifecycleAudioEvents = unpackCompactWindow(
      delta.lw,
      prevState.lifecycleAudioEvents,
      "lifecycle audio",
    );

  const nextState = nextRec as unknown as BattleSnapshot;
  const tickDelta =
    nextState.tick > prevState.tick ? nextState.tick - prevState.tick : 0;
  const mirrored = prevState.nativeArmyViewMirrored === true;

  // Normalize baseline entities once on first delta frame so subsequent spreads stay 2-map polymorphic.
  let prevEntities = prevState.entities;
  let prevNormalized = NORMALIZED_STATES.has(prevState);
  if (!prevNormalized && prevEntities.length > 0) {
    let allNorm = true;
    const normalized = new Array<EntityItem>(prevEntities.length);
    for (let i = 0; i < prevEntities.length; i++) {
      const norm = normalizeEntity(prevEntities[i]);
      if (norm) normalized[i] = norm;
      else {
        allNorm = false;
        break;
      }
    }
    if (allNorm) {
      prevEntities = normalized;
      prevNormalized = true;
    }
  }

  let nextNormalized = prevNormalized;
  if (delta.e !== undefined) {
    const res = unpackEntities(
      delta.e,
      prevEntities,
      tickDelta,
      mirrored,
      prevNormalized,
    );
    nextState.entities = res.entities;
    nextNormalized = res.normalized;
  }
  if (nextNormalized) NORMALIZED_STATES.add(nextState);
  if (delta.p !== undefined) {
    nextState.projectiles = unpackProjectiles(
      delta.p,
      prevState.projectiles,
      prevEntities,
      nextState.entities,
      tickDelta,
      mirrored,
    );
  }
  if (delta.a !== undefined) {
    nextState.areas = unpackAreas(delta.a, prevState.areas, tickDelta);
  }

  const doubleMode = delta.dm === 1;
  const predBlueElixir =
    tickDelta > 0 && !nextState.winner
      ? stepElixir(
          prevState.players.blue.elixir,
          prevState.tick,
          nextState.tick,
          nextState.pacing,
          doubleMode,
        )
      : undefined;
  const predRedElixir =
    tickDelta > 0 && !nextState.winner
      ? stepElixir(
          prevState.players.red.elixir,
          prevState.tick,
          nextState.tick,
          nextState.pacing,
          doubleMode,
        )
      : undefined;
  nextState.players = {
    blue: unpackPlayerSide(prevState.players.blue, delta.pl?.b, predBlueElixir),
    red: unpackPlayerSide(prevState.players.red, delta.pl?.r, predRedElixir),
  };

  return { ...message, state: nextState };
}
