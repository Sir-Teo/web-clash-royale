import type { CardId } from "./cards";
import type { Entity, Point, Team } from "./engine";

export type AudioProfile = CardId | "king-tower" | "princess-tower";
export type CombatAudioPhase =
  | "attack"
  | "launch"
  | "impact"
  | "impact-special"
  | "cast"
  | "cancel"
  | "spawn"
  | "collect"
  | "summon"
  | "appear"
  | "hide"
  | "shield-lost"
  | "load-1"
  | "load-2"
  | "load-3"
  | "load-ready"
  | "dash-start"
  | "dash-travel"
  | "dash-end"
  | "death-impact"
  | "death-spawn"
  | "death";
export interface CombatAudioEvent {
  id: number;
  time: number;
  phase: CombatAudioPhase;
  team: Team;
  profile: AudioProfile;
  actor?: number;
  attack?: number;
  pitch?: number;
  rate?: number;
  pitchMultiplier?: number;
  // Optional presentation metadata anchors birth dust and muzzle effects even
  // if a coalesced snapshot arrives after the actor has moved or died.
  origin?: Point;
}
export const audioProfile = (
  entity: Pick<Entity, "card" | "king">,
): AudioProfile =>
  entity.card === "tower"
    ? entity.king
      ? "king-tower"
      : "princess-tower"
    : entity.card;

// Older browser clients only understand the original attack phases.
// Test the highest-frequency non-lifecycle phases first to exit in 1-3 checks.
export const isLifecycleAudio = (event: CombatAudioEvent) => {
  const phase = event.phase;
  if (
    phase === "attack" ||
    phase === "launch" ||
    phase === "impact" ||
    phase === "cast" ||
    phase === "cancel"
  )
    return false;
  return (
    phase === "spawn" ||
    phase === "death" ||
    phase === "death-impact" ||
    phase === "death-spawn" ||
    phase === "impact-special" ||
    phase === "summon" ||
    phase === "collect" ||
    phase === "appear" ||
    phase === "hide" ||
    phase === "shield-lost" ||
    phase === "load-1" ||
    phase === "load-2" ||
    phase === "load-3" ||
    phase === "load-ready" ||
    phase === "dash-start" ||
    phase === "dash-travel" ||
    phase === "dash-end"
  );
};
