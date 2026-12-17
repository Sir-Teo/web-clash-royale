import { mirrorAmount } from "./mirror";
import { CURRENT_RULES } from "./match-pacing";
import { attackReach } from "./attack-range";
import { COMBAT_STEP } from "./combat";
import type { AreaEffect, Entity, Point } from "./engine";
import { advanceInfernoClock, infernoDamage, infernoProfile } from "./inferno";
import type { DamagePacket } from "./projectile-impacts";
import {
  currentAttackAreas,
  projectAreaFrames,
  type WindupHealthEvaluator,
} from "./tornado-pull";
import rage from "./rage-data.json" with { type: "json" };
import iceWizard from "./ice-wizard-data.json" with { type: "json" };

/** Only the current uninterrupted lock, bounded to the two-second defensive
 * horizon. A cancelled beam may reacquire later; that is a new attack. */
export function infernoKingPackets(
  attacker: Entity,
  king: Entity,
  areas: readonly AreaEffect[],
  order: number,
  health: WindupHealthEvaluator,
  proposed?: Point,
  version = CURRENT_RULES,
): DamagePacket[] {
  const card = attacker.card;
  const lock = attacker.inferno;
  if (
    (card !== "inferno-tower" && card !== "inferno-dragon") ||
    !lock ||
    lock.target !== king.id ||
    attacker.target !== king.id
  )
    return [];
  const clouds = currentAttackAreas(king, areas, proposed, version);
  const frames = projectAreaFrames(attacker, clouds, 60, undefined, version);
  const statuses = health(
    attacker,
    frames,
    clouds,
    proposed ? clouds.length - 1 : undefined,
  );
  const clock = { ...lock };
  let shotSlow = 0;
  const packets: DamagePacket[] = [];
  for (const [index, frame] of frames.entries()) {
    const status = statuses[index];
    shotSlow = Math.max(0, shotSlow - COMBAT_STEP);
    if (
      (status && (!status.beforeAlive || status.beforeStun)) ||
      frame.stun > 0 ||
      Math.hypot(frame.position.x - king.x, frame.position.y - king.y) >
        attackReach(attacker, king)
    )
      break;
    if (version >= 23) {
      advanceInfernoClock(
        card,
        clock,
        COMBAT_STEP,
        frame.boost >= 1e-8,
        Math.max(frame.slow, shotSlow) >= 1e-8,
        version,
      );
    } else {
      const source = infernoProfile(card);
      clock.elapsed += COMBAT_STEP;
      clock.stage =
        clock.elapsed >= source.stageDurations[0] + source.stageDurations[1]
          ? 2
          : clock.elapsed >= source.stageDurations[0]
            ? 1
            : 0;
      clock.hitTimer -=
        COMBAT_STEP *
        (frame.boost >= 1e-8 ? rage.hitSpeedMultiplier : 1) *
        (Math.max(frame.slow, shotSlow) >= 1e-8
          ? iceWizard.hitSpeedMultiplier
          : 1);
    }
    if (clock.hitTimer <= 1e-8) {
      clock.hitTimer += attacker.interval;
      packets.push({
        step: index + 1,
        damage: mirrorAmount(infernoDamage(card, clock.stage, version), attacker.mirrorBoost),
        phase: 0.75,
        born: 0,
        order,
      });
    }
    // Projectiles update after Combat, so a pulse on this frame still lands.
    if (status && (!status.afterAlive || status.interrupt || status.afterStun)) break;
    shotSlow = Math.max(shotSlow, status?.slow ?? 0);
  }
  return packets;
}
