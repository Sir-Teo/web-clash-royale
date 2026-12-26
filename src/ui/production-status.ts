import type { Battle, Entity } from "../game/battle-core";
import {
  PRODUCTION_EXPIRY_RULES,
  TICKS_PER_SECOND,
} from "../game/match-pacing";
import { rageForRules } from "../game/rage";
import {
  collectorProfile,
  firingInterval,
  summonProfile,
} from "../game/summon-clock";

// Read clocks directly so pausing, seeking, and rotating a replay need no
// local timer state. The estimate assumes current speed and no new damage.
export function productionStatus(
  e: Entity,
  battle: Pick<Battle, "rulesVersion" | "hasNearbyTroop">,
) {
  if (
    battle.rulesVersion < PRODUCTION_EXPIRY_RULES ||
    e.hp <= 0 ||
    e.deploy > 0 ||
    e.capturedBy !== undefined ||
    !e.active
  )
    return;
  const wave = summonProfile(e.card);
  if (!wave && e.card !== "elixir-collector") return;
  const firing =
    e.evolved && e.card === "furnace" && (e.pendingAttack || e.attack > 0);
  const waiting = wave?.reach && !battle.hasNearbyTroop(e, wave.reach);
  const clock = firing ? (e.quickSpawn ?? 0) : e.spawnTimer;
  const cycle = firing
    ? firingInterval
    : wave
      ? e.spawnIndex
        ? wave.interval
        : wave.pause
      : collectorProfile().interval;
  const step = rageForRules().spawnStep(!!e.rage, !!e.slow);
  const ticks = Math.max(1, Math.ceil((clock - 1e-8) / step));
  const expires =
    e.decayStep !== undefined && e.hp - ticks * e.decayStep <= 1e-8;
  const phase = expires
    ? "last"
    : waiting
      ? "idle"
      : e.stun > 0
        ? "paused"
        : firing
          ? "firing"
          : "running";
  const seconds = Math.ceil((ticks * 10) / TICKS_PER_SECOND) / 10;
  const next = wave ? "Next spawn" : "Next elixir";
  const final = wave ? wave.deathCount : collectorProfile().onDeath;
  const description = expires
    ? `Only the final ${final} on destruction at this speed`
    : waiting
      ? "Waiting for an enemy troop"
      : e.stun > 0
        ? "Production paused"
        : next + " in " + seconds + " s";
  return {
    kind: wave ? ("summon" as const) : ("elixir" as const),
    phase,
    final: expires ? final : undefined,
    stopped: e.stun > 0,
    fill: expires ? 0 : Math.max(0, Math.min(1, 1 - clock / cycle)),
    description,
  };
}
