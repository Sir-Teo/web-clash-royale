import { heroStats } from "./heroes";
import type { AreaEffect } from "./engine";
import { COMBAT_STEP } from "./match-pacing";
import iceGolem from "./ice-golem-data.json" with { type: "json" };

// Before rules 76 Ice Golem fields could pulse once more on a fractional tail.
// New fields carry the independent target timer through snapshots and forecasts.
export function advanceAreaClock(area: AreaEffect) {
  const next = area.remaining - COMBAT_STEP;
  area.remaining = next >= 1e-8 ||
    (next > 0 && area.card === "ice-golem" && area.slowDuration === undefined) ? next : 0;
}

export const fieldSlowDuration = (area: AreaEffect) => area.slowDuration ?? iceGolem.slowDuration;

// Sample each native deadline on the first simulation tick reaching it.
// Using absolute deadlines keeps the 50 ms pulse from drifting at 30 Hz.
export function stormDue(age: number, kind: "damage" | "slow") {
  const interval = (kind === "damage" ? heroStats.storm : heroStats.stormChill).HitSpeed;
  const ms = age * 1000 + 1e-6;
  return Math.floor(ms / interval) > Math.floor((ms - COMBAT_STEP * 1000) / interval);
}
