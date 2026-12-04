import { Battle, other } from "../game/battle-core";
import type { Point, Team } from "../game/battle-core";
import type { BattleSnapshot } from "./protocol";
import { isLifecycleAudio } from "../game/combat-audio-events";

export const rotatePoint = <T extends Point>(p: T): T => ({
  ...p,
  x: 18 - p.x,
  y: 32 - p.y,
});
/** Keep simulation coordinates canonical; only the presentation rotates. */
export function perspective(s: BattleSnapshot, team: Team): BattleSnapshot {
  if (team === "blue") return s;
  const srcEntities = s.entities;
  const entities = new Array(srcEntities.length);
  for (let i = 0; i < srcEntities.length; i++) {
    const e = srcEntities[i];
    const rotated = {
      ...e,
      x: 18 - e.x,
      y: 32 - e.y,
      team: other(e.team),
      lane: e.lane
        ? e.lane === "left"
          ? ("right" as const)
          : ("left" as const)
        : undefined,
    };
    const pa = e.pendingAttack;
    if (pa && (pa.lastPoint || pa.recovery)) {
      const nextPa = { ...pa };
      if (pa.lastPoint) nextPa.lastPoint = rotatePoint(pa.lastPoint);
      if (pa.recovery) nextPa.recovery = { ...pa.recovery };
      rotated.pendingAttack = nextPa;
    }
    if (e.dash?.goal) rotated.dash = { ...e.dash, goal: rotatePoint(e.dash.goal) };
    if (e.banditRecovery) rotated.banditRecovery = { ...e.banditRecovery };
    if (e.dashCharge) rotated.dashCharge = { ...e.dashCharge };
    if (e.nativeDistantTargets) {
      rotated.nativeLane =
        e.nativeLane === 1 ? 2 : e.nativeLane === 2 ? 1 : e.nativeLane;
      if (e.nativeDistantMirrored) delete rotated.nativeDistantMirrored;
      else rotated.nativeDistantMirrored = true;
    }
    entities[i] = rotated;
  }
  const srcProjectiles = s.projectiles;
  const projectiles = new Array(srcProjectiles.length);
  for (let i = 0; i < srcProjectiles.length; i++) {
    const p = srcProjectiles[i];
    projectiles[i] = {
      ...p,
      x: 18 - p.x,
      y: 32 - p.y,
      team: other(p.team),
      tx: 18 - p.tx,
      ty: 32 - p.ty,
      flight: p.flight ? rotatePoint(p.flight) : undefined,
      turn: p.turn ? rotatePoint(p.turn) : undefined,
    };
  }
  let areas: BattleSnapshot["areas"];
  if (s.areas) {
    areas = new Array(s.areas.length);
    for (let i = 0; i < s.areas.length; i++) {
      const area = s.areas[i];
      areas[i] = {
        ...area,
        x: 18 - area.x,
        y: 32 - area.y,
        team: other(area.team),
      };
    }
  }
  const srcEvents = s.events;
  const events = new Array(srcEvents.length);
  for (let i = 0; i < srcEvents.length; i++) {
    const e = srcEvents[i];
    events[i] = {
      ...e,
      x: 18 - e.x,
      y: 32 - e.y,
      team: other(e.team),
      origin: e.origin ? rotatePoint(e.origin) : undefined,
    };
  }
  let audioEvents: BattleSnapshot["audioEvents"];
  if (s.audioEvents) {
    audioEvents = new Array(s.audioEvents.length);
    for (let i = 0; i < s.audioEvents.length; i++) {
      const e = s.audioEvents[i];
      audioEvents[i] = e.origin
        ? { ...e, team: other(e.team), origin: rotatePoint(e.origin) }
        : { ...e, team: other(e.team) };
    }
  }
  let lifecycleAudioEvents: BattleSnapshot["lifecycleAudioEvents"];
  if (s.lifecycleAudioEvents) {
    lifecycleAudioEvents = new Array(s.lifecycleAudioEvents.length);
    for (let i = 0; i < s.lifecycleAudioEvents.length; i++) {
      const e = s.lifecycleAudioEvents[i];
      lifecycleAudioEvents[i] = e.origin
        ? { ...e, team: other(e.team), origin: rotatePoint(e.origin) }
        : { ...e, team: other(e.team) };
    }
  }
  const view: BattleSnapshot = {
    ...s,
    winner: s.winner && s.winner !== "draw" ? other(s.winner) : s.winner,
    players: { blue: s.players.red, red: s.players.blue },
    entities,
    projectiles,
    areas,
    events,
    audioEvents,
    lifecycleAudioEvents,
  };
  if (s.nativeArmyFormation || s.nativeGroupFormation || s.nativeGroundDeployment) {
    if (s.nativeArmyViewMirrored) delete view.nativeArmyViewMirrored;
    else view.nativeArmyViewMirrored = true;
  }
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
  const out = { tick: b.tick } as BattleSnapshot;
  if (b.pacing) out.pacing = b.pacing;
  if (b.nativeTowerLayout) out.nativeTowerLayout = true;
  if (b.nativeArmyFormation) out.nativeArmyFormation = true;
  if (b.nativeGroupFormation) out.nativeGroupFormation = true;
  if (b.nativeGroundDeployment) out.nativeGroundDeployment = true;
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
  b.pacing = view.pacing;
  b.nativeTowerLayout = view.nativeTowerLayout;
  b.nativeArmyFormation = view.nativeArmyFormation;
  b.nativeGroupFormation = view.nativeGroupFormation;
  b.nativeGroundDeployment = view.nativeGroundDeployment;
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
