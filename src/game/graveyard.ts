import type { Team } from "./engine";
import scheduled from "./apk-graveyard-settings.json" with { type: "json" };
import archived from "./graveyard-data.json" with { type: "json" };
import { CURRENT_RULES, GRAVEYARD_RULES } from "./match-pacing";

const current = { ...scheduled, spawnInitialDelay: scheduled.spawns[0].at };
export const graveyardRules = (version = CURRENT_RULES) =>
  version >= GRAVEYARD_RULES ? current : archived;

// The package mirrors horizontal offsets by lane and vertical offsets by team.
// The middle line belongs to the left half (the expression tests x > width / 2).
export function graveyardX(center: number, offset: number) {
  return Math.max(
    0.5,
    Math.min(17.5, center + (center > 9 ? -offset : offset)),
  );
}

export function graveyardY(center: number, forward: number, team: Team) {
  return Math.max(
    0.7,
    Math.min(31.3, center + (team === "blue" ? -forward : forward)),
  );
}
