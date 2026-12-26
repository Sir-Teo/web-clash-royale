import { Battle } from "../game/battle-core";
import type { BattleEvent, Point, Team } from "../game/battle-core";
import type { CombatAudioEvent } from "../game/combat-audio-events";
import type { BattleSnapshot } from "./protocol";
import { isLifecycleAudio } from "../game/combat-audio-events";

export const rotatePoint = <T extends Point>(p: T): T => ({
  ...p,
  x: 18 - p.x,
  y: 32 - p.y,
});

// Battle events and combat audio events are append-only presentation records.
// Direct-mapped ring caches avoid re-cloning up to ~400 historical objects
// at 15 Hz without WeakMap lookup overhead, while still re-rotating if a
// synthetic caller mutates fields in place.
const CACHE_SIZE = 512;
const CACHE_MASK = CACHE_SIZE - 1;
const eventCacheSrc = new Array<BattleEvent | undefined>(CACHE_SIZE);
const eventCacheRot = new Array<BattleEvent | undefined>(CACHE_SIZE);
const audioCacheSrc = new Array<CombatAudioEvent | undefined>(CACHE_SIZE);
const audioCacheRot = new Array<CombatAudioEvent | undefined>(CACHE_SIZE);

function rotateEvent(e: BattleEvent): BattleEvent {
  const rx = 18 - e.x;
  const ry = 32 - e.y;
  const rteam: Team = e.team === "blue" ? "red" : "blue";
  const slot = e.id & CACHE_MASK;
  if (eventCacheSrc[slot] === e) {
    const cached = eventCacheRot[slot]!;
    if (
      cached.x === rx &&
      cached.y === ry &&
      cached.team === rteam &&
      (e.origin === undefined
        ? cached.origin === undefined
        : cached.origin !== undefined &&
          cached.origin.x === 18 - e.origin.x &&
          cached.origin.y === 32 - e.origin.y)
    )
      return cached;
  }
  const rotated: BattleEvent = {
    ...e,
    x: rx,
    y: ry,
    team: rteam,
    ...(e.voidPulse && { voidPulse: { ...e.voidPulse, targets: e.voidPulse.targets.map(rotatePoint) } }),
    origin: e.origin ? rotatePoint(e.origin) : undefined,
  };
  eventCacheSrc[slot] = e;
  eventCacheRot[slot] = rotated;
  return rotated;
}

function rotateAudioEvent(e: CombatAudioEvent): CombatAudioEvent {
  const rteam: Team = e.team === "blue" ? "red" : "blue";
  const slot = e.id & CACHE_MASK;
  if (audioCacheSrc[slot] === e) {
    const cached = audioCacheRot[slot]!;
    if (
      cached.team === rteam &&
      (e.origin === undefined
        ? cached.origin === undefined
        : cached.origin !== undefined &&
          cached.origin.x === 18 - e.origin.x &&
          cached.origin.y === 32 - e.origin.y)
    )
      return cached;
  }
  const rotated: CombatAudioEvent = e.origin
    ? { ...e, team: rteam, origin: rotatePoint(e.origin) }
    : { ...e, team: rteam };
  audioCacheSrc[slot] = e;
  audioCacheRot[slot] = rotated;
  return rotated;
}

let lastEvSrc: readonly BattleEvent[] = [];
let lastEvRot: BattleEvent[] = [];
let lastEvLen = 0;
let lastEvFirst: BattleEvent | undefined;
let lastEvLast: BattleEvent | undefined;

function rotateEventList(srcEvents: readonly BattleEvent[]): BattleEvent[] {
  const evLen = srcEvents.length;
  if (evLen === 0) return [];
  const first = srcEvents[0];
  const last = srcEvents[evLen - 1];
  // Fast path: identical event window as previous snapshot (common between plays/hits).
  if (
    evLen === lastEvLen &&
    first === lastEvFirst &&
    last === lastEvLast &&
    lastEvRot[0].x === 18 - first.x &&
    lastEvRot[0].y === 32 - first.y &&
    lastEvRot[evLen - 1].x === 18 - last.x &&
    lastEvRot[evLen - 1].y === 32 - last.y
  ) {
    return lastEvRot.slice();
  }
  // Incremental slide: copy overlapping rotated prefix when window shifted/appended.
  if (lastEvLen > 0) {
    let shift = -1;
    if (lastEvSrc[0] === first) shift = 0;
    else if (lastEvLen > 1 && lastEvSrc[1] === first) shift = 1;
    else if (lastEvLen > 2 && lastEvSrc[2] === first) shift = 2;
    else {
      const idx = lastEvSrc.indexOf(first);
      if (idx >= 0) shift = idx;
    }
    if (shift >= 0) {
      const overlap = Math.min(lastEvLen - shift, evLen);
      // Verify the overlap tail matches by reference before copying the rotated slice.
      if (
        overlap > 0 &&
        lastEvSrc[shift + overlap - 1] === srcEvents[overlap - 1] &&
        lastEvRot[shift].x === 18 - first.x &&
        lastEvRot[shift].y === 32 - first.y
      ) {
        const events = new Array<BattleEvent>(evLen);
        for (let i = 0; i < overlap; i++) events[i] = lastEvRot[shift + i];
        for (let i = overlap; i < evLen; i++)
          events[i] = rotateEvent(srcEvents[i]);
        lastEvSrc = srcEvents.slice();
        lastEvRot = events;
        lastEvLen = evLen;
        lastEvFirst = first;
        lastEvLast = last;
        return events.slice();
      }
    }
  }
  const events = new Array<BattleEvent>(evLen);
  for (let i = 0; i < evLen; i++) {
    const e = srcEvents[i];
    const slot = e.id & CACHE_MASK;
    if (eventCacheSrc[slot] === e) {
      const c = eventCacheRot[slot]!;
      if (
        c.x === 18 - e.x &&
        c.y === 32 - e.y &&
        c.team !== e.team &&
        (e.origin === undefined
          ? c.origin === undefined
          : c.origin !== undefined &&
            c.origin.x === 18 - e.origin.x &&
            c.origin.y === 32 - e.origin.y)
      ) {
        events[i] = c;
        continue;
      }
    }
    events[i] = rotateEvent(e);
  }
  lastEvSrc = srcEvents.slice();
  lastEvRot = events;
  lastEvLen = evLen;
  lastEvFirst = first;
  lastEvLast = last;
  return events.slice();
}

type AudioListCache = {
  src: readonly CombatAudioEvent[];
  rot: CombatAudioEvent[];
  len: number;
  first: CombatAudioEvent | undefined;
  last: CombatAudioEvent | undefined;
};

const regularAudioListCache: AudioListCache = {
  src: [],
  rot: [],
  len: 0,
  first: undefined,
  last: undefined,
};
const lifecycleAudioListCache: AudioListCache = {
  src: [],
  rot: [],
  len: 0,
  first: undefined,
  last: undefined,
};

function rotateAudioList(
  srcAudio: readonly CombatAudioEvent[],
  cache: AudioListCache,
): CombatAudioEvent[] {
  const aLen = srcAudio.length;
  if (aLen === 0) return [];
  const first = srcAudio[0];
  const last = srcAudio[aLen - 1];
  if (
    aLen === cache.len &&
    first === cache.first &&
    last === cache.last &&
    cache.rot[0].team !== first.team &&
    cache.rot[aLen - 1].team !== last.team
  ) {
    return cache.rot.slice();
  }
  if (cache.len > 0) {
    let shift = -1;
    if (cache.src[0] === first) shift = 0;
    else if (cache.len > 1 && cache.src[1] === first) shift = 1;
    else if (cache.len > 2 && cache.src[2] === first) shift = 2;
    else {
      const idx = cache.src.indexOf(first);
      if (idx >= 0) shift = idx;
    }
    if (shift >= 0) {
      const overlap = Math.min(cache.len - shift, aLen);
      if (
        overlap > 0 &&
        cache.src[shift + overlap - 1] === srcAudio[overlap - 1] &&
        cache.rot[shift].team !== first.team
      ) {
        const out = new Array<CombatAudioEvent>(aLen);
        for (let i = 0; i < overlap; i++) out[i] = cache.rot[shift + i];
        for (let i = overlap; i < aLen; i++)
          out[i] = rotateAudioEvent(srcAudio[i]);
        cache.src = srcAudio.slice();
        cache.rot = out;
        cache.len = aLen;
        cache.first = first;
        cache.last = last;
        return out.slice();
      }
    }
  }
  const out = new Array<CombatAudioEvent>(aLen);
  for (let i = 0; i < aLen; i++) {
    const e = srcAudio[i];
    const slot = e.id & CACHE_MASK;
    if (audioCacheSrc[slot] === e) {
      const c = audioCacheRot[slot]!;
      if (
        c.team !== e.team &&
        (e.origin === undefined
          ? c.origin === undefined
          : c.origin !== undefined &&
            c.origin.x === 18 - e.origin.x &&
            c.origin.y === 32 - e.origin.y)
      ) {
        out[i] = c;
        continue;
      }
    }
    out[i] = rotateAudioEvent(e);
  }
  cache.src = srcAudio.slice();
  cache.rot = out;
  cache.len = aLen;
  cache.first = first;
  cache.last = last;
  return out.slice();
}

/** Keep simulation coordinates canonical; only the presentation rotates. */
export function perspective(s: BattleSnapshot, team: Team): BattleSnapshot {
  if (team === "blue") return s;
  const srcEntities = s.entities;
  const entLen = srcEntities.length;
  const entities = new Array(entLen);
  for (let i = 0; i < entLen; i++) {
    const e = srcEntities[i];
    const rteam: Team = e.team === "blue" ? "red" : "blue";
    let rotated;
    if (e.nativeDistantTargets && e.nativeDistantMirrored) {
      // Omit nativeDistantMirrored without `delete` to preserve V8 fast-object mode.
      const { nativeDistantMirrored: _, ...base } = e;
      rotated = base as typeof e;
      rotated.x = 18 - e.x;
      rotated.y = 32 - e.y;
      rotated.team = rteam;
      if (e.lane !== undefined)
        rotated.lane = e.lane === "left" ? "right" : "left";
      if (e.nativeLane === 1) rotated.nativeLane = 2;
      else if (e.nativeLane === 2) rotated.nativeLane = 1;
    } else {
      rotated = { ...e };
      rotated.x = 18 - e.x;
      rotated.y = 32 - e.y;
      rotated.team = rteam;
      if (e.lane !== undefined)
        rotated.lane = e.lane === "left" ? "right" : "left";
      if (e.nativeDistantTargets) {
        if (e.nativeLane === 1) rotated.nativeLane = 2;
        else if (e.nativeLane === 2) rotated.nativeLane = 1;
        rotated.nativeDistantMirrored = true;
      }
    }
    if (e.returnX !== undefined) rotated.returnX = 18 - e.returnX;
    if (e.returnY !== undefined) rotated.returnY = 32 - e.returnY;
    if (e.mountAim) rotated.mountAim = e.mountAim.map(rotatePoint);
    if (e.cubeAim) rotated.cubeAim = rotatePoint(e.cubeAim);
    if (e.poisonTeam) rotated.poisonTeam = e.poisonTeam === "blue" ? "red" : "blue";
    if (e.hurl) {
      const { team, direction, from } = e.hurl;
      rotated.hurl = {
        ...e.hurl,
        team: team === "blue" ? "red" : "blue",
        direction: -direction,
        ...(from !== undefined && { from: 18 - from }),
      };
    }
    const pa = e.pendingAttack;
    if (pa && (pa.lastPoint || pa.recovery)) {
      const nextPa = { ...pa };
      if (pa.lastPoint) nextPa.lastPoint = rotatePoint(pa.lastPoint);
      if (pa.recovery) nextPa.recovery = { ...pa.recovery };
      rotated.pendingAttack = nextPa;
    }
    if (e.jumpGoal) rotated.jumpGoal = rotatePoint(e.jumpGoal);
    if (e.dash?.goal)
      rotated.dash = { ...e.dash, goal: rotatePoint(e.dash.goal) };
    if (e.banditRecovery) rotated.banditRecovery = { ...e.banditRecovery };
    if (e.dashCharge) rotated.dashCharge = { ...e.dashCharge };
    entities[i] = rotated;
  }
  const srcProjectiles = s.projectiles;
  const projLen = srcProjectiles.length;
  const projectiles = new Array(projLen);
  for (let i = 0; i < projLen; i++) {
    const p = srcProjectiles[i];
    const rp = { ...p };
    rp.x = 18 - p.x;
    rp.y = 32 - p.y;
    rp.team = p.team === "blue" ? "red" : "blue";
    rp.tx = 18 - p.tx;
    rp.ty = 32 - p.ty;
    if (p.flight) rp.flight = rotatePoint(p.flight);
    if (p.turn) rp.turn = rotatePoint(p.turn);
    projectiles[i] = rp;
  }
  let areas: BattleSnapshot["areas"];
  if (s.areas) {
    const areaLen = s.areas.length;
    areas = new Array(areaLen);
    for (let i = 0; i < areaLen; i++) {
      const area = s.areas[i];
      const ra = { ...area };
      ra.x = 18 - area.x;
      ra.y = 32 - area.y;
      ra.team = area.team === "blue" ? "red" : "blue";
      if (area.roll) {
        // Deflection changes the current team, but the original owner stays
        // attached to the path. Rotate the two independently.
        const { owner, originY, turnY } = area.roll;
        ra.roll = {
          ...area.roll,
          owner: owner === "blue" ? "red" : "blue",
          originY: 32 - originY,
          ...(turnY !== undefined && { turnY: 32 - turnY }),
        };
      }
      areas[i] = ra;
    }
  }
  const events = rotateEventList(s.events);
  const audioEvents = s.audioEvents
    ? rotateAudioList(s.audioEvents, regularAudioListCache)
    : undefined;
  const lifecycleAudioEvents = s.lifecycleAudioEvents
    ? rotateAudioList(s.lifecycleAudioEvents, lifecycleAudioListCache)
    : undefined;
  const winner: BattleSnapshot["winner"] =
    s.winner && s.winner !== "draw"
      ? s.winner === "blue"
        ? "red"
        : "blue"
      : s.winner;
  const mirrorArmy =
    s.nativeArmyFormation ||
    s.nativeGroupFormation ||
    s.nativeGroundDeployment;
  if (mirrorArmy && s.nativeArmyViewMirrored) {
    const { nativeArmyViewMirrored: _, ...base } = s;
    return {
      ...base,
      winner,
      players: { blue: s.players.red, red: s.players.blue },
      entities,
      projectiles,
      areas,
      events,
      audioEvents,
      lifecycleAudioEvents,
    };
  }
  const view: BattleSnapshot = {
    ...s,
    winner,
    players: { blue: s.players.red, red: s.players.blue },
    entities,
    projectiles,
    areas,
    events,
    audioEvents,
    lifecycleAudioEvents,
  };
  if (mirrorArmy) view.nativeArmyViewMirrored = true;
  return view;
}
export function snapshot(b: Battle): BattleSnapshot {
  const srcAudio = b.audioEvents;
  const audioEvents: Battle["audioEvents"] = [];
  const lifecycleAudioEvents: Battle["audioEvents"] = [];
  const audioCutoff = b.time - 1;
  const lifecycleCutoff = b.time - 4;
  const len = srcAudio.length;
  let start = len;
  while (start > 0 && srcAudio[start - 1].time >= lifecycleCutoff) start--;
  for (let i = start; i < len; i++) {
    const event = srcAudio[i];
    if (isLifecycleAudio(event)) {
      lifecycleAudioEvents.push(event);
    } else if (event.time >= audioCutoff) {
      audioEvents.push(event);
    }
  }
  const out = { tick: b.tick, mode: b.mode } as BattleSnapshot;
  if (b.pacing) out.pacing = b.pacing;
  if (b.nativeTowerLayout) out.nativeTowerLayout = true;
  if (b.nativeArmyFormation) out.nativeArmyFormation = true;
  if (b.nativeGroupFormation) out.nativeGroupFormation = true;
  if (b.nativeGroundDeployment) out.nativeGroundDeployment = true;
  out.deploymentVersion = b.deploymentVersion ?? b.rulesVersion;
  if (
    (b.nativeArmyFormation || b.nativeGroupFormation || b.nativeGroundDeployment) &&
    b.nativeArmyViewMirrored
  ) {
    out.nativeArmyViewMirrored = true;
  }
  out.entities = b.entities;
  out.projectiles = b.projectiles;
  if (b.areas.length) out.areas = b.areas;
  out.events = b.events;
  // Older cues are already too late to play. Keep overlap for deduplication
  // without retransmitting the full presentation history at 15 Hz.
  out.audioEvents = audioEvents;
  // Keep new phases out of the field consumed by older browser builds.
  if (lifecycleAudioEvents.length) out.lifecycleAudioEvents = lifecycleAudioEvents;
  out.players = b.players;
  out.winner = b.winner;
  out.reason = b.reason;
  out.actionCount = b.actions.length;
  return out;
}
export function applySnapshot(b: Battle, s: BattleSnapshot, team: Team) {
  const view = perspective(s, team);
  b.tick = view.tick;
  b.mode = view.mode;
  b.pacing = view.pacing;
  b.nativeTowerLayout = view.nativeTowerLayout;
  b.nativeArmyFormation = view.nativeArmyFormation;
  b.nativeGroupFormation = view.nativeGroupFormation;
  b.nativeGroundDeployment = view.nativeGroundDeployment;
  b.deploymentVersion = view.deploymentVersion;
  b.nativeArmyViewMirrored = view.nativeArmyViewMirrored;
  b.entities = view.entities;
  b.projectiles = view.projectiles;
  b.areas = view.areas ?? [];
  b.events = view.events;
  const regularAudio = view.audioEvents;
  const lifecycleAudio = view.lifecycleAudioEvents;
  if (!lifecycleAudio || lifecycleAudio.length === 0) {
    b.audioEvents = regularAudio ? regularAudio.slice() : [];
  } else if (!regularAudio || regularAudio.length === 0) {
    b.audioEvents = lifecycleAudio.slice();
  } else {
    const merged = new Array(regularAudio.length + lifecycleAudio.length);
    let i = 0,
      j = 0,
      k = 0;
    while (i < regularAudio.length && j < lifecycleAudio.length) {
      merged[k++] =
        regularAudio[i].id <= lifecycleAudio[j].id
          ? regularAudio[i++]
          : lifecycleAudio[j++];
    }
    while (i < regularAudio.length) merged[k++] = regularAudio[i++];
    while (j < lifecycleAudio.length) merged[k++] = lifecycleAudio[j++];
    b.audioEvents = merged;
  }
  b.players = view.players;
  b.winner = view.winner;
  b.reason = view.reason;
}
