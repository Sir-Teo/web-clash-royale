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
