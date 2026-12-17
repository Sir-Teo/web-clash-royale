import { CURRENT_RULES, FURNACE_RULES } from "../game/match-pacing";
import type { CombatAudioEvent } from "../game/combat-audio-events";
import type { Entity, Point, Team } from "../game/engine";
import { deploymentEffect } from "./destruction";
import type { DeploymentEffect } from "./destruction";

export interface DeploymentBurst {
  effect: DeploymentEffect;
  origin: Point;
  team: Team;
  seed: number;
  age: number;
}

const EMPTY_DEPLOY_BURSTS: DeploymentBurst[] = [];

// Reuse per-entity lifecycle events. Card casts alone cannot locate individual
// Archers or summoned Skeletons, and would duplicate feedback on peer snapshots.
export class NativeDeploymentEffects {
  private cursor = 0;
  reset(events: readonly CombatAudioEvent[] = []) {
    this.cursor = events.reduce((last, event) => Math.max(last, event.id), 0);
  }
  consume(
    events: readonly CombatAudioEvent[],
    entities: readonly Entity[],
    seed: number,
    now: number,
    version = CURRENT_RULES,
  ): DeploymentBurst[] {
    const len = events.length;
    if (len === 0 || events[len - 1].id <= this.cursor)
      return EMPTY_DEPLOY_BURSTS;
    let bursts: DeploymentBurst[] | null = null;
    for (let i = 0; i < len; i++) {
      const event = events[i];
      if (event.id <= this.cursor) continue;
      this.cursor = event.id;
      if (event.phase !== "spawn") continue;
      const effect = deploymentEffect(event.profile === "furnace" && version >= FURNACE_RULES
        ? "musketeer" : event.profile);
      // Older hosts omit origin. Their still-deploying entity has not moved;
      // beyond that point skip instead of inventing its birth position.
      const actor = event.origin
        ? undefined
        : entities.find((e) => e.id === event.actor && e.deploy > 0);
      const origin = event.origin ?? actor;
      if (!effect || !origin) continue;
      (bursts ??= []).push({
        effect,
        origin: { x: origin.x, y: origin.y },
        team: event.team,
        seed: seed ^ event.id,
        age: Math.max(0, now - event.time),
      });
    }
    return bursts ?? EMPTY_DEPLOY_BURSTS;
  }
}
