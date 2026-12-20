import type { AreaEffect, Entity, PlayerState, Projectile, Team } from "./battle-core";

type ReplayHistory = {
  events: readonly unknown[];
  audioEvents: readonly unknown[];
  actions: readonly unknown[];
};

export interface ReplayMutableState {
  tick: number;
  entities: Entity[];
  projectiles: Projectile[];
  areas: AreaEffect[];
  nextAudioId: number;
  audioAttacks: Map<number, number>;
  audioProjectiles: Map<number, unknown>;
  players: Record<Team, PlayerState>;
  winner: Team | "draw" | null;
  reason: string;
  randomState: number;
  nextId: number;
  replayIndex: number;
}

// Most contacts have a single clock. Only overlapping casts need a tail.
export function clonePoison(status: Entity["poison"]): Entity["poison"] {
  if (!status) return;
  const copy = { ...status };
  let tail = copy;
  for (let p = status.next; p; p = p.next) tail = tail.next = { ...p };
  return copy;
}

export function cloneEntityFast(e: Entity): Entity {
  // Spread uses V8 CloneObjectIC so cloned entities retain fast-property maps
  // instead of transitioning into slow dictionary mode.
  const out = { ...e };
  if (e.heals) out.heals = e.heals.map(hit => ({ ...hit }));
  if (e.vineHits) out.vineHits = e.vineHits.map(hit => ({ ...hit }));
  if (e.mountAim) out.mountAim = e.mountAim.map(point => ({ ...point }));
  if (e.chain) out.chain = { ...e.chain, visited: e.chain.visited.slice() };
  if (e.banner) out.banner = { ...e.banner };
  if (e.siege) out.siege = { ...e.siege };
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
  if (out.poison !== undefined) out.poison = clonePoison(out.poison);
  if (out.inferno !== undefined) out.inferno = { ...out.inferno };
  if (out.banditRecovery !== undefined)
    out.banditRecovery = { ...out.banditRecovery };
  if (out.jumpGoal) out.jumpGoal = { ...out.jumpGoal };
  if (out.dash !== undefined) {
    const d = { ...out.dash };
    if (d.goal !== undefined) d.goal = { x: d.goal.x, y: d.goal.y };
    out.dash = d;
  }
  if (out.dashCharge !== undefined) out.dashCharge = { ...out.dashCharge };
  return out;
}

export function cloneProjectileFast(p: Projectile): Projectile {
  const out = { ...p };
  if (out.flight !== undefined)
    out.flight = { x: out.flight.x, y: out.flight.y };
  if (out.rollHits !== undefined) out.rollHits = out.rollHits.slice();
  if (out.turn !== undefined) out.turn = { x: out.turn.x, y: out.turn.y };
  return out;
}

export function cloneAreaFast(a: AreaEffect): AreaEffect {
  const out = { ...a };
  if (a.fieldContacts) {
    out.fieldContacts = {};
    for (const key in a.fieldContacts) out.fieldContacts[key] = { ...a.fieldContacts[key] };
  }
  if (a.roll) out.roll = { ...a.roll };
  if (a.sparks) out.sparks = { ...a.sparks };
  if (out.struck !== undefined) out.struck = out.struck.slice();
  return out;
}

export function clonePlayerFast(p: PlayerState): PlayerState {
  const out = { ...p };
  out.hand = p.hand.slice();
  out.queue = p.queue.slice();
  if (p.draws) out.draws = p.draws.map((draw) => draw && { ...draw });
  return out;
}

export function cloneEntities(list: readonly Entity[]): Entity[] {
  const len = list.length;
  const out = new Array<Entity>(len);
  for (let i = 0; i < len; i++) out[i] = cloneEntityFast(list[i]);
  return out;
}

export function cloneProjectiles(list: readonly Projectile[]): Projectile[] {
  const len = list.length;
  const out = new Array<Projectile>(len);
  for (let i = 0; i < len; i++) out[i] = cloneProjectileFast(list[i]);
  return out;
}

export function cloneAreas(list: readonly AreaEffect[]): AreaEffect[] {
  const len = list.length;
  const out = new Array<AreaEffect>(len);
  for (let i = 0; i < len; i++) out[i] = cloneAreaFast(list[i]);
  return out;
}

/** One append-only log per replay timeline. Events and audio are sliding
 * windows, while commands grow from the start of the recording. */
export type CheckpointLog = { [K in keyof ReplayHistory]: unknown[] };

function appendWindow(log: unknown[], entries: readonly unknown[]) {
  // Only reuse the same objects. After a rewind the events may have been
  // regenerated with matching IDs, in which case save the whole new window.
  const start = log.length ? entries.lastIndexOf(log[log.length - 1]) + 1 : 0;
  for (let i = start; i < entries.length; i++) log.push(entries[i]);
  return log.length - entries.length;
}

export function captureReplayState(
  battle: ReplayHistory,
  mutable: ReplayMutableState,
  log: CheckpointLog = { events: [], audioEvents: [], actions: [] },
  destination: ReplayHistory = battle,
) {
  const tick = mutable.tick;
  const entities = cloneEntities(mutable.entities);
  const projectiles = cloneProjectiles(mutable.projectiles);
  const areas = cloneAreas(mutable.areas);
  const nextAudioId = mutable.nextAudioId;
  const audioAttacks = new Map(mutable.audioAttacks);
  const audioProjectiles = new Map(mutable.audioProjectiles);
  const bluePlayer = clonePlayerFast(mutable.players.blue);
  const redPlayer = clonePlayerFast(mutable.players.red);
  const winner = mutable.winner;
  const reason = mutable.reason;
  const randomState = mutable.randomState;
  const nextId = mutable.nextId;
  const replayIndex = mutable.replayIndex;
  const eventStart = appendWindow(log.events, battle.events), eventEnd = log.events.length;
  const audioStart = appendWindow(log.audioEvents, battle.audioEvents), audioEnd = log.audioEvents.length;
  const actionStart = appendWindow(log.actions, battle.actions), actionEnd = log.actions.length;
  const target = destination as ReplayHistory & ReplayMutableState;
  return () => {
    target.tick = tick;
    target.entities = cloneEntities(entities);
    target.projectiles = cloneProjectiles(projectiles);
    target.areas = cloneAreas(areas);
    target.nextAudioId = nextAudioId;
    target.audioAttacks = new Map(audioAttacks);
    target.audioProjectiles = new Map(audioProjectiles);
    target.players = {
      blue: clonePlayerFast(bluePlayer),
      red: clonePlayerFast(redPlayer),
    };
    target.winner = winner;
    target.reason = reason;
    target.randomState = randomState;
    target.nextId = nextId;
    target.replayIndex = replayIndex;
    target.events = log.events.slice(eventStart, eventEnd);
    target.audioEvents = log.audioEvents.slice(audioStart, audioEnd);
    target.actions = log.actions.slice(actionStart, actionEnd);
  };
}

