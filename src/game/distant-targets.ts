import type { Entity, Point } from "./engine";
import source from "./distant-target-data.json" with { type: "json" };

export type NativeLane = 0 | 1 | 2;
type Actor = Point & Pick<Entity, "nativeLane" | "nativeDistantMirrored">;

const UNITS_PER_TILE = source.sourceUnitsPerTile;
const UNITS_PER_CELL = source.sourceUnitsPerCell;
const HALF_GRID_WIDTH = source.gridWidth / 2;
const HINT_X_BIAS = source.hintXBias;
const DIST_NUM = source.distanceNumerator;
const DIST_DEN = source.distanceDenominator;
const BOUNDARY_CELLS = source.boundaryCells;
const MAX_INTERIOR_Y = source.gridHeight - source.boundaryCells;
const INTERIOR_LANE_BIAS = source.interiorLaneBias;
const BOUNDARY_LANE_BIAS = source.boundaryLaneBias;
const EXPECTED_PRINCESSES = source.expectedPrincesses;

// These tolerances only absorb browser coordinate translation noise, far below
// one source coordinate or score unit. They do not quantize world movement.
const sourceInteger = (value: number) => {
  const integer = Math.round(value);
  return Math.abs(value - integer) <= 1e-7 ? integer : value;
};
const cell = (coordinate: number) =>
  Math.trunc(sourceInteger(coordinate) / UNITS_PER_CELL);
const laneAt = (column: number): NativeLane =>
  column < HALF_GRID_WIDTH ? 1 : 2;

/** Both archived maps have exactly mirrored positive lane cells confined to
 * their respective X halves. Their nearest-lane search reduces to this half
 * test at every Y. Undefined hint means the native -1 sentinel. */
export function spawnLane(
  x: number,
  hintX?: number,
  mirrored?: true,
): NativeLane {
  const sx = sourceInteger((mirrored ? 18 - x : x) * UNITS_PER_TILE);
  let lane = laneAt(cell(sx));
  if (hintX !== undefined) {
    const hint = sourceInteger(
      (mirrored ? 18 - hintX : hintX) * UNITS_PER_TILE,
    );
    const hx = cell(hint),
      gx5 = cell(sx + HINT_X_BIAS);
    const crossed =
      (hint < sx && hx < HALF_GRID_WIDTH && gx5 >= HALF_GRID_WIDTH) ||
      (hint > sx && hx > HALF_GRID_WIDTH && gx5 <= HALF_GRID_WIDTH);
    if (crossed && lane === laneAt(hx)) lane = (3 - lane) as NativeLane;
  }
  return mirrored ? ((3 - lane) as NativeLane) : lane;
}

export function distantTargetScore(
  actor: Actor,
  target: Point & Pick<Entity, "nativeLane">,
) {
  const dx = sourceInteger(Math.abs(actor.x - target.x) * UNITS_PER_TILE);
  const dy = sourceInteger(Math.abs(actor.y - target.y) * UNITS_PER_TILE);
  const distance =
    Math.max(dx, dy) +
    Math.floor(sourceInteger((Math.min(dx, dy) * DIST_NUM) / DIST_DEN));
  // Keep the host's quantized boundary side after a guest's 180-degree view
  // rotation: truncation at exact half-cell boundaries is not symmetric.
  const y = actor.nativeDistantMirrored ? 32 - actor.y : actor.y;
  const gridY = cell(y * UNITS_PER_TILE);
  const bias =
    actor.nativeLane === target.nativeLane
      ? gridY >= BOUNDARY_CELLS && gridY < MAX_INTERIOR_Y
        ? INTERIOR_LANE_BIAS
        : BOUNDARY_LANE_BIAS
      : 0;
  return distance * distance - 2 * distance * bias - bias * bias;
}

/** Archived two-account regular arena: seed with the opposing King, then
 * consider alive Princess Towers in collection order. The caller separately
 * applies common eligibility and nearby acquisition/retained-lock policies. */
export function distantTarget(
  actor: Actor & Pick<Entity, "team">,
  entities: readonly Entity[],
) {
  let winner: Entity | undefined;
  let princess0: Entity | undefined;
  let princess1: Entity | undefined;
  let princessCount = 0;
  const actorTeam = actor.team;
  for (let i = 0; i < entities.length; i++) {
    const body = entities[i];
    if (body.team === actorTeam || body.kind !== "tower") continue;
    if (body.king) {
      if (!winner) winner = body;
    } else if (body.hp > 0) {
      if (princessCount === 0) princess0 = body;
      else if (princessCount === 1) princess1 = body;
      princessCount++;
    }
  }
  if (!winner) return;
  const dx = (actor.x - winner.x) * UNITS_PER_TILE;
  const dy = (actor.y - winner.y) * UNITS_PER_TILE;
  let score = dx * dx + dy * dy;
  const partial = princessCount < EXPECTED_PRINCESSES;
  if (princessCount <= 2) {
    if (princess0) {
      const candidateScore = distantTargetScore(actor, princess0);
      if (
        candidateScore < score - 1e-4 &&
        (!partial || princess0.nativeLane === actor.nativeLane)
      ) {
        winner = princess0;
        score = candidateScore;
      }
    }
    if (princess1) {
      const candidateScore = distantTargetScore(actor, princess1);
      if (
        candidateScore < score - 1e-4 &&
        (!partial || princess1.nativeLane === actor.nativeLane)
      ) {
        winner = princess1;
        score = candidateScore;
      }
    }
    return winner;
  }
  for (let i = 0; i < entities.length; i++) {
    const target = entities[i];
    if (
      target.team === actorTeam ||
      target.kind !== "tower" ||
      target.king ||
      target.hp <= 0
    )
      continue;
    const candidateScore = distantTargetScore(actor, target);
    if (
      candidateScore < score - 1e-4 &&
      (!partial || target.nativeLane === actor.nativeLane)
    ) {
      winner = target;
      score = candidateScore;
    }
  }
  return winner;
}
