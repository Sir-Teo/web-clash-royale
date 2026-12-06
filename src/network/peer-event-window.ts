import type { BattleSnapshot, ServerMessage } from "./protocol";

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

function cloneEntityFast(e: EntityItem): EntityItem {
  const out = { ...e };
  if (out.burrow !== undefined) out.burrow = { ...out.burrow };
  if (out.pendingAttack !== undefined) {
    const pa = { ...out.pendingAttack };
    if (pa.lastPoint !== undefined)
      pa.lastPoint = { x: pa.lastPoint.x, y: pa.lastPoint.y };
    if (pa.recovery !== undefined) pa.recovery = { ...pa.recovery };
    out.pendingAttack = pa;
  }
  if (out.rage !== undefined) out.rage = { remaining: out.rage.remaining };
  if (out.slow !== undefined) out.slow = { remaining: out.slow.remaining };
  if (out.heal !== undefined)
    out.heal = { remaining: out.heal.remaining, elapsed: out.heal.elapsed };
  if (out.poison !== undefined)
    out.poison = {
      remaining: out.poison.remaining,
      elapsed: out.poison.elapsed,
    };
  if (out.inferno !== undefined) out.inferno = { ...out.inferno };
  if (out.banditRecovery !== undefined)
    out.banditRecovery = { ...out.banditRecovery };
  if (out.dash !== undefined) {
    const d = { ...out.dash };
    if (d.goal !== undefined) d.goal = { x: d.goal.x, y: d.goal.y };
    out.dash = d;
  }
  if (out.dashCharge !== undefined) out.dashCharge = { ...out.dashCharge };
  return out;
}

function cloneProjectileFast(p: ProjectileItem): ProjectileItem {
  const out = { ...p };
  if (out.flight !== undefined)
    out.flight = { x: out.flight.x, y: out.flight.y };
  if (out.rollHits !== undefined) out.rollHits = out.rollHits.slice();
  if (out.turn !== undefined) out.turn = { x: out.turn.x, y: out.turn.y };
  return out;
}

function cloneAreaFast(a: AreaItem): AreaItem {
  const out = { ...a };
  if (out.struck !== undefined) out.struck = out.struck.slice();
  return out;
}

function clonePlayerFast(p: Players["blue"]): Players["blue"] {
  const out = { ...p };
  out.hand = p.hand.slice();
  out.queue = p.queue.slice();
  return out;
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
      predEntityScratch.paChanged = false;
      predEntityScratch.paRemaining = 0;
      predEntityScratch.rageChanged = false;
      predEntityScratch.rageRemaining = 0;
      predEntityScratch.slowChanged = false;
      predEntityScratch.slowRemaining = 0;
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
      if (prev.kind === "tower" && activation !== undefined && activation > 0) {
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

function sameEntityField(
  predIdx: number,
  prev: EntityItem,
  nv: unknown,
): boolean {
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
      if (
        !pa ||
        !nv ||
        typeof nv !== "object" ||
        Array.isArray(nv)
      )
        return false;
      const nPa = nv as Record<string, unknown>;
      if (!Object.is(predEntityScratch.paRemaining, nPa.remaining))
        return false;
      const pPa = pa as unknown as Record<string, unknown>;
      let pCount = 0;
      for (const k in pPa) {
        if (pPa[k] === undefined) continue;
        pCount++;
        if (k === "remaining") continue;
        if (!sameJsonValue(pPa[k], nPa[k])) return false;
      }
      let nCount = 0;
      for (const k in nPa) if (nPa[k] !== undefined) nCount++;
      return pCount === nCount;
    }
    case 13: {
      if (!predEntityScratch.rageChanged) return sameJsonValue(prev.rage, nv);
      if (!nv || typeof nv !== "object" || Array.isArray(nv)) return false;
      const nr = nv as Record<string, unknown>;
      if (!Object.is(predEntityScratch.rageRemaining, nr.remaining))
        return false;
      let count = 0;
      for (const k in nr) if (nr[k] !== undefined) count++;
      return count === 1;
    }
    case 14: {
      if (!predEntityScratch.slowChanged) return sameJsonValue(prev.slow, nv);
      if (!nv || typeof nv !== "object" || Array.isArray(nv)) return false;
      const ns = nv as Record<string, unknown>;
      if (!Object.is(predEntityScratch.slowRemaining, ns.remaining))
        return false;
      let count = 0;
      for (const k in ns) if (ns[k] !== undefined) count++;
      return count === 1;
    }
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
    if (
      !removed ||
      removed.length === 0 ||
      (removed.length === 1 ? removed[0] !== "age" : !removed.includes("age"))
    ) {
      out.age = predEntityScratch.age;
    }
    return;
  }
  if (!removed || removed.length === 0) {
    if (predEntityScratch.x !== prev.x) out.x = predEntityScratch.x;
    if (predEntityScratch.y !== prev.y) out.y = predEntityScratch.y;
    if (predEntityScratch.hp !== prev.hp) out.hp = predEntityScratch.hp;
    if (predEntityScratch.age !== prev.age) out.age = predEntityScratch.age;
    if (predEntityScratch.move !== prev.move) out.move = predEntityScratch.move;
    if (predEntityScratch.cooldown !== prev.cooldown)
      out.cooldown = predEntityScratch.cooldown;
    if (predEntityScratch.attack !== prev.attack)
      out.attack = predEntityScratch.attack;
    if (predEntityScratch.deploy !== prev.deploy)
      out.deploy = predEntityScratch.deploy;
    if (predEntityScratch.stun !== prev.stun) out.stun = predEntityScratch.stun;
    if (
      prev.activation !== undefined &&
      predEntityScratch.activation !== prev.activation
    )
      out.activation = predEntityScratch.activation;
    if (
      prev.chargeDistance !== undefined &&
      predEntityScratch.chargeDistance !== prev.chargeDistance
    )
      out.chargeDistance = predEntityScratch.chargeDistance;
    if (predEntityScratch.paChanged && prev.pendingAttack) {
      out.pendingAttack = {
        ...prev.pendingAttack,
        remaining: predEntityScratch.paRemaining,
      };
    }
    if (predEntityScratch.rageChanged) {
      out.rage = { remaining: predEntityScratch.rageRemaining };
    }
    if (predEntityScratch.slowChanged) {
      out.slow = { remaining: predEntityScratch.slowRemaining };
    }
    return;
  }
  const has = (k: string) =>
    removed.length === 1 ? removed[0] === k : removed.includes(k);
  if (predEntityScratch.x !== prev.x && !has("x")) out.x = predEntityScratch.x;
  if (predEntityScratch.y !== prev.y && !has("y")) out.y = predEntityScratch.y;
  if (predEntityScratch.hp !== prev.hp && !has("hp"))
    out.hp = predEntityScratch.hp;
  if (predEntityScratch.age !== prev.age && !has("age"))
    out.age = predEntityScratch.age;
  if (predEntityScratch.move !== prev.move && !has("move"))
    out.move = predEntityScratch.move;
  if (predEntityScratch.cooldown !== prev.cooldown && !has("cooldown"))
    out.cooldown = predEntityScratch.cooldown;
  if (predEntityScratch.attack !== prev.attack && !has("attack"))
    out.attack = predEntityScratch.attack;
  if (predEntityScratch.deploy !== prev.deploy && !has("deploy"))
    out.deploy = predEntityScratch.deploy;
  if (predEntityScratch.stun !== prev.stun && !has("stun"))
    out.stun = predEntityScratch.stun;
  if (
    prev.activation !== undefined &&
    predEntityScratch.activation !== prev.activation &&
    !has("activation")
  )
    out.activation = predEntityScratch.activation;
  if (
    prev.chargeDistance !== undefined &&
    predEntityScratch.chargeDistance !== prev.chargeDistance &&
    !has("chargeDistance")
  )
    out.chargeDistance = predEntityScratch.chargeDistance;
  if (predEntityScratch.paChanged && prev.pendingAttack && !has("pendingAttack")) {
    out.pendingAttack = {
      ...prev.pendingAttack,
      remaining: predEntityScratch.paRemaining,
    };
  }
  if (predEntityScratch.rageChanged && !has("rage")) {
    out.rage = { remaining: predEntityScratch.rageRemaining };
  }
  if (predEntityScratch.slowChanged && !has("slow")) {
    out.slow = { remaining: predEntityScratch.slowRemaining };
  }
}

function buildPredictedEntity(
  prev: EntityItem,
  ticks: number,
  prevEntities: readonly EntityItem[],
  prevSorted: boolean,
  mirrored: boolean,
): Record<string, unknown> {
  computeEntityPrediction(prev, ticks, prevEntities, prevSorted, mirrored);
  const out = { ...(prev as unknown as Record<string, unknown>) };
  applyPredictedEntityFields(prev, out, ticks);
  return out;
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
        if (k === "x" || k === "y") continue;
        if (!sameJsonValue(pf[k], nf[k])) return false;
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

function diffModernEntity(
  prev: EntityItem,
  next: EntityItem,
): RecordDelta<EntityItem> | undefined {
  let patch: Record<string, unknown> | undefined;
  let removed: string[] | undefined;

  // Predicted scalar fields (compared against predEntityScratch).
  if (!Object.is(predEntityScratch.x, next.x)) (patch ??= {}).x = next.x;
  if (!Object.is(predEntityScratch.y, next.y)) (patch ??= {}).y = next.y;
  if (!Object.is(predEntityScratch.hp, next.hp)) (patch ??= {}).hp = next.hp;
  if (!Object.is(predEntityScratch.age, next.age)) (patch ??= {}).age = next.age;
  if (!Object.is(predEntityScratch.move, next.move))
    (patch ??= {}).move = next.move;
  if (!Object.is(predEntityScratch.cooldown, next.cooldown))
    (patch ??= {}).cooldown = next.cooldown;
  if (!Object.is(predEntityScratch.attack, next.attack))
    (patch ??= {}).attack = next.attack;
  if (!Object.is(predEntityScratch.deploy, next.deploy))
    (patch ??= {}).deploy = next.deploy;
  if (!Object.is(predEntityScratch.stun, next.stun))
    (patch ??= {}).stun = next.stun;
  if (prev.activation !== undefined || next.activation !== undefined) {
    if (next.activation === undefined) (removed ??= []).push("activation");
    else if (!Object.is(predEntityScratch.activation, next.activation))
      (patch ??= {}).activation = next.activation;
  }
  if (prev.chargeDistance !== undefined || next.chargeDistance !== undefined) {
    if (next.chargeDistance === undefined)
      (removed ??= []).push("chargeDistance");
    else if (!Object.is(predEntityScratch.chargeDistance, next.chargeDistance))
      (patch ??= {}).chargeDistance = next.chargeDistance;
  }

  // Mutable unpredicted scalar fields.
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
    if (next.animationTime === undefined)
      (removed ??= []).push("animationTime");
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

  // Nested optional objects (skipped when both undefined).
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

  // Immutable-in-practice identity/stat fields (checked only if ever altered).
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
    return undefined; // Rare fallback to full generic key diff.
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
    const prevRec = prev as unknown as Record<string, unknown>;
    const nextRec = next as unknown as Record<string, unknown>;
    let patch: Record<string, unknown> | undefined;
    for (const k in nextRec) {
      const nv = nextRec[k];
      if (nv === undefined) continue;
      const predIdx = PRED_ENTITY_KEY[k];
      if (predIdx !== undefined) {
        if (!sameEntityField(predIdx, prev, nv)) {
          (patch ??= {})[k] = nv;
        }
      } else {
        const pv = prevRec[k];
        if (!Object.is(pv, nv) && !sameJsonValue(pv, nv)) {
          (patch ??= {})[k] = nv;
        }
      }
    }
    let removed: string[] | undefined;
    for (const k in prevRec) {
      if (prevRec[k] !== undefined && nextRec[k] === undefined)
        (removed ??= []).push(k);
    }
    if (removed) {
      out[i] = [id, patch ?? {}, removed];
      allUnchanged = false;
    } else if (patch) {
      out[i] = [id, patch];
      allUnchanged = false;
    } else {
      out[i] = id;
    }
  }
  return allUnchanged ? 1 : out;
}

function unpackEntities(
  deltas: ListDelta<EntityItem>,
  prevList: readonly EntityItem[] | undefined,
  ticks: number,
  mirrored: boolean,
): EntityItem[] {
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
      ) as unknown as EntityItem;
    }
    return out;
  }
  if (!Array.isArray(deltas))
    throw new Error("Battle entity delta has no matching baseline");
  let prevMap: Map<number, EntityItem> | undefined;
  if (!sorted) {
    prevMap = new Map<number, EntityItem>();
    for (let i = 0; i < prevLen; i++) prevMap.set(prevList[i].id, prevList[i]);
  }
  const out = new Array<EntityItem>(deltas.length);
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
      out[i] = buildPredictedEntity(
        prev,
        ticks,
        prevList,
        sorted,
        mirrored,
      ) as unknown as EntityItem;
      continue;
    }
    if (!Array.isArray(entry)) {
      if (!entry || typeof entry !== "object")
        throw new Error("Invalid battle entity entry");
      out[i] = entry;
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
    let rec: Record<string, unknown>;
    if (removed && removed.length > 0) {
      const prevRec = prev as unknown as Record<string, unknown>;
      rec = {};
      if (removed.length === 1) {
        const r0 = removed[0];
        for (const k in prevRec) {
          if (k !== r0) rec[k] = prevRec[k];
        }
      } else {
        for (const k in prevRec) {
          if (!removed.includes(k)) rec[k] = prevRec[k];
        }
      }
      applyPredictedEntityFields(prev, rec, ticks, removed);
    } else {
      rec = { ...(prev as unknown as Record<string, unknown>) };
      applyPredictedEntityFields(prev, rec, ticks);
    }
    for (const k in patch) rec[k] = patch[k];
    out[i] = rec as unknown as EntityItem;
  }
  return out;
}

function packProjectiles(
  prevList: readonly ProjectileItem[],
  nextList: readonly ProjectileItem[],
  prevEntities: readonly EntityItem[],
  nextEntities: readonly EntityItem[],
  ticks: number,
  mirrored: boolean,
): ListDelta<ProjectileItem> {
  const prevLen = prevList.length;
  const nextLen = nextList.length;
  const sorted = isSortedById(prevList);
  const prevEntSorted = isSortedById(prevEntities);
  const nextEntSorted = isSortedById(nextEntities);
  let prevMap: Map<number, ProjectileItem> | undefined;
  if (!sorted) {
    prevMap = new Map<number, ProjectileItem>();
    for (let i = 0; i < prevLen; i++) prevMap.set(prevList[i].id, prevList[i]);
  }
  const out = new Array<RecordDelta<ProjectileItem>>(nextLen);
  let allUnchanged = nextLen === prevLen;
  let pi = 0;
  for (let i = 0; i < nextLen; i++) {
    const next = nextList[i];
    const id = next.id;
    let prev: ProjectileItem | undefined;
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
    computeProjectilePrediction(
      prev,
      ticks,
      prevEntities,
      prevEntSorted,
      nextEntities,
      nextEntSorted,
      mirrored,
    );
    const prevRec = prev as unknown as Record<string, unknown>;
    const nextRec = next as unknown as Record<string, unknown>;
    let patch: Record<string, unknown> | undefined;
    for (const k in nextRec) {
      const nv = nextRec[k];
      if (nv === undefined) continue;
      const predIdx = PRED_PROJ_KEY[k];
      if (predIdx !== undefined) {
        if (!sameProjField(predIdx, prev, nv)) {
          (patch ??= {})[k] = nv;
        }
      } else {
        const pv = prevRec[k];
        if (!Object.is(pv, nv) && !sameJsonValue(pv, nv)) {
          (patch ??= {})[k] = nv;
        }
      }
    }
    let removed: string[] | undefined;
    for (const k in prevRec) {
      if (prevRec[k] !== undefined && nextRec[k] === undefined)
        (removed ??= []).push(k);
    }
    if (
      predProjScratch.hasElapsed &&
      prevRec.elapsed === undefined &&
      nextRec.elapsed === undefined
    ) {
      (removed ??= []).push("elapsed");
    }
    if (removed) {
      out[i] = [id, patch ?? {}, removed];
      allUnchanged = false;
    } else if (patch) {
      out[i] = [id, patch];
      allUnchanged = false;
    } else {
      out[i] = id;
    }
  }
  return allUnchanged ? 1 : out;
}

function unpackProjectiles(
  deltas: ListDelta<ProjectileItem>,
  prevList: readonly ProjectileItem[] | undefined,
  prevEntities: readonly EntityItem[],
  nextEntities: readonly EntityItem[],
  ticks: number,
  mirrored: boolean,
): ProjectileItem[] {
  if (!prevList)
    throw new Error("Battle projectile delta has no matching baseline");
  const prevLen = prevList.length;
  const sorted = isSortedById(prevList);
  const prevEntSorted = isSortedById(prevEntities);
  const nextEntSorted = isSortedById(nextEntities);
  if (deltas === 1) {
    const out = new Array<ProjectileItem>(prevLen);
    for (let i = 0; i < prevLen; i++) {
      out[i] = buildPredictedProjectile(
        prevList[i],
        ticks,
        prevEntities,
        prevEntSorted,
        nextEntities,
        nextEntSorted,
        mirrored,
      ) as unknown as ProjectileItem;
    }
    return out;
  }
  if (!Array.isArray(deltas))
    throw new Error("Battle projectile delta has no matching baseline");
  let prevMap: Map<number, ProjectileItem> | undefined;
  if (!sorted) {
    prevMap = new Map<number, ProjectileItem>();
    for (let i = 0; i < prevLen; i++) prevMap.set(prevList[i].id, prevList[i]);
  }
  const out = new Array<ProjectileItem>(deltas.length);
  let pi = 0;
  for (let i = 0; i < deltas.length; i++) {
    const entry = deltas[i];
    if (typeof entry === "number") {
      let prev: ProjectileItem | undefined;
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
        throw new Error("Battle projectile delta has no matching baseline");
      out[i] = buildPredictedProjectile(
        prev,
        ticks,
        prevEntities,
        prevEntSorted,
        nextEntities,
        nextEntSorted,
        mirrored,
      ) as unknown as ProjectileItem;
      continue;
    }
    if (!Array.isArray(entry)) {
      if (!entry || typeof entry !== "object")
        throw new Error("Invalid battle projectile entry");
      out[i] = entry;
      continue;
    }
    const [id, patch, removed] = entry;
    let prev: ProjectileItem | undefined;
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
      throw new Error("Battle projectile delta has no matching baseline");
    const predRec = buildPredictedProjectile(
      prev,
      ticks,
      prevEntities,
      prevEntSorted,
      nextEntities,
      nextEntSorted,
      mirrored,
    );
    let rec: Record<string, unknown>;
    if (removed && removed.length > 0) {
      rec = {};
      for (const k in predRec) {
        if (!removed.includes(k)) rec[k] = predRec[k];
      }
    } else {
      rec = predRec;
    }
    for (const k in patch) rec[k] = patch[k];
    out[i] = rec as unknown as ProjectileItem;
  }
  return out;
}

function packAreas(
  prevList: readonly AreaItem[],
  nextList: readonly AreaItem[],
  ticks: number,
): ListDelta<AreaItem> {
  const prevLen = prevList.length;
  const nextLen = nextList.length;
  const sorted = isSortedById(prevList);
  let prevMap: Map<number, AreaItem> | undefined;
  if (!sorted) {
    prevMap = new Map<number, AreaItem>();
    for (let i = 0; i < prevLen; i++) prevMap.set(prevList[i].id, prevList[i]);
  }
  const out = new Array<RecordDelta<AreaItem>>(nextLen);
  let allUnchanged = nextLen === prevLen;
  let pi = 0;
  for (let i = 0; i < nextLen; i++) {
    const next = nextList[i];
    const id = next.id;
    let prev: AreaItem | undefined;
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
    const predRem = predictAreaRemaining(prev, ticks);
    const prevRec = prev as unknown as Record<string, unknown>;
    const nextRec = next as unknown as Record<string, unknown>;
    let patch: Record<string, unknown> | undefined;
    for (const k in nextRec) {
      const nv = nextRec[k];
      if (nv === undefined) continue;
      const pv = k === "remaining" ? predRem : prevRec[k];
      if (!Object.is(pv, nv) && !sameJsonValue(pv, nv)) {
        (patch ??= {})[k] = nv;
      }
    }
    let removed: string[] | undefined;
    for (const k in prevRec) {
      if (prevRec[k] !== undefined && nextRec[k] === undefined)
        (removed ??= []).push(k);
    }
    if (removed) {
      out[i] = [id, patch ?? {}, removed];
      allUnchanged = false;
    } else if (patch) {
      out[i] = [id, patch];
      allUnchanged = false;
    } else {
      out[i] = id;
    }
  }
  return allUnchanged ? 1 : out;
}

function unpackAreas(
  deltas: ListDelta<AreaItem>,
  prevList: readonly AreaItem[] | undefined,
  ticks: number,
): AreaItem[] {
  if (!prevList) throw new Error("Battle area delta has no matching baseline");
  const prevLen = prevList.length;
  const sorted = isSortedById(prevList);
  if (deltas === 1) {
    const out = new Array<AreaItem>(prevLen);
    for (let i = 0; i < prevLen; i++) {
      const prev = prevList[i];
      out[i] = { ...prev, remaining: predictAreaRemaining(prev, ticks) };
    }
    return out;
  }
  if (!Array.isArray(deltas))
    throw new Error("Battle area delta has no matching baseline");
  let prevMap: Map<number, AreaItem> | undefined;
  if (!sorted) {
    prevMap = new Map<number, AreaItem>();
    for (let i = 0; i < prevLen; i++) prevMap.set(prevList[i].id, prevList[i]);
  }
  const out = new Array<AreaItem>(deltas.length);
  let pi = 0;
  for (let i = 0; i < deltas.length; i++) {
    const entry = deltas[i];
    if (typeof entry === "number") {
      let prev: AreaItem | undefined;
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
      if (!prev) throw new Error("Battle area delta has no matching baseline");
      out[i] = { ...prev, remaining: predictAreaRemaining(prev, ticks) };
      continue;
    }
    if (!Array.isArray(entry)) {
      if (!entry || typeof entry !== "object")
        throw new Error("Invalid battle area entry");
      out[i] = entry;
      continue;
    }
    const [id, patch, removed] = entry;
    let prev: AreaItem | undefined;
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
      throw new Error("Battle area delta has no matching baseline");
    const predRec: Record<string, unknown> = {
      ...(prev as unknown as Record<string, unknown>),
      remaining: predictAreaRemaining(prev, ticks),
    };
    let rec: Record<string, unknown>;
    if (removed && removed.length > 0) {
      rec = {};
      for (const k in predRec) {
        if (!removed.includes(k)) rec[k] = predRec[k];
      }
    } else {
      rec = predRec;
    }
    for (const k in patch) rec[k] = patch[k];
    out[i] = rec as unknown as AreaItem;
  }
  return out;
}

function packPlayerSide(
  prev: Players["blue"],
  next: Players["blue"],
  predictedElixir: number | undefined,
): [Record<string, unknown>, string[]?] | undefined {
  let patch: Record<string, unknown> | undefined;
  const pRec = prev as unknown as Record<string, unknown>;
  const nRec = next as unknown as Record<string, unknown>;
  for (const k in nRec) {
    const nv = nRec[k];
    if (nv === undefined) continue;
    const baselineVal =
      k === "elixir" && predictedElixir !== undefined
        ? predictedElixir
        : pRec[k];
    if (!Object.is(baselineVal, nv) && !sameJsonValue(baselineVal, nv)) {
      (patch ??= {})[k] = nv;
    }
  }
  let removed: string[] | undefined;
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
  let rec: Record<string, unknown>;
  if (removed && removed.length > 0) {
    rec = {};
    for (const k in base) {
      if (!removed.includes(k)) rec[k] = base[k];
    }
  } else {
    rec = base;
  }
  for (const k in patch) rec[k] = patch[k];
  return rec as unknown as Players["blue"];
}

function cloneSnapshotBaseline(state: BattleSnapshot): BattleSnapshot {
  const entLen = state.entities.length;
  const entities = new Array<EntityItem>(entLen);
  for (let i = 0; i < entLen; i++) entities[i] = cloneEntityFast(state.entities[i]);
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
  let nextRec: Record<string, unknown>;
  if (removed && removed.length > 0) {
    nextRec = {};
    for (const k in prevRec) {
      if (!removed.includes(k)) nextRec[k] = prevRec[k];
    }
  } else {
    nextRec = { ...prevRec };
  }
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

  if (delta.e !== undefined) {
    nextState.entities = unpackEntities(
      delta.e,
      prevState.entities,
      tickDelta,
      mirrored,
    );
  }
  if (delta.p !== undefined) {
    nextState.projectiles = unpackProjectiles(
      delta.p,
      prevState.projectiles,
      prevState.entities,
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

