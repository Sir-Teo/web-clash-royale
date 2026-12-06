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
  const rawDx = Math.abs(actor.x - target.x) * UNITS_PER_TILE;
  const rdx = Math.round(rawDx);
  const dx = Math.abs(rawDx - rdx) <= 1e-7 ? rdx : rawDx;
  const rawDy = Math.abs(actor.y - target.y) * UNITS_PER_TILE;
  const rdy = Math.round(rawDy);
  const dy = Math.abs(rawDy - rdy) <= 1e-7 ? rdy : rawDy;
  const maxD = dx >= dy ? dx : dy;
  const minD = dx >= dy ? dy : dx;
  const scaled = (minD * DIST_NUM) / DIST_DEN;
  const rScaled = Math.round(scaled);
  const distance =
    maxD + Math.floor(Math.abs(scaled - rScaled) <= 1e-7 ? rScaled : scaled);
  // Keep the host's quantized boundary side after a guest's 180-degree view
  // rotation: truncation at exact half-cell boundaries is not symmetric.
  let bias = 0;
  if (actor.nativeLane === target.nativeLane) {
    const rawY =
      (actor.nativeDistantMirrored ? 32 - actor.y : actor.y) * UNITS_PER_TILE;
    const ry = Math.round(rawY);
    const gridY = Math.trunc(
      (Math.abs(rawY - ry) <= 1e-7 ? ry : rawY) / UNITS_PER_CELL,
    );
    bias =
      gridY >= BOUNDARY_CELLS && gridY < MAX_INTERIOR_Y
        ? INTERIOR_LANE_BIAS
        : BOUNDARY_LANE_BIAS;
  }
  return distance * distance - 2 * distance * bias - bias * bias;
}

const scoreWithLaneBias = (
  ax: number,
  ay: number,
  actorLane: NativeLane | undefined,
  laneBias: number,
  target: Point & Pick<Entity, "nativeLane">,
) => {
  const rawDx = (ax >= target.x ? ax - target.x : target.x - ax) * UNITS_PER_TILE;
  const rdx = Math.round(rawDx);
  const dx = Math.abs(rawDx - rdx) <= 1e-7 ? rdx : rawDx;
  const rawDy = (ay >= target.y ? ay - target.y : target.y - ay) * UNITS_PER_TILE;
  const rdy = Math.round(rawDy);
  const dy = Math.abs(rawDy - rdy) <= 1e-7 ? rdy : rawDy;
  const maxD = dx >= dy ? dx : dy;
  const minD = dx >= dy ? dy : dx;
  const scaled = (minD * DIST_NUM) / DIST_DEN;
  const rScaled = Math.round(scaled);
  const distance =
    maxD + Math.floor(Math.abs(scaled - rScaled) <= 1e-7 ? rScaled : scaled);
  const bias = actorLane === target.nativeLane ? laneBias : 0;
  return distance * distance - 2 * distance * bias - bias * bias;
};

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
  if (princessCount === 0) return winner;
  const ax = actor.x,
    ay = actor.y;
  const dx = (ax - winner.x) * UNITS_PER_TILE;
  const dy = (ay - winner.y) * UNITS_PER_TILE;
  let score = dx * dx + dy * dy;
  const partial = princessCount < EXPECTED_PRINCESSES;
  const actorLane = actor.nativeLane;
  const rawY =
    (actor.nativeDistantMirrored ? 32 - ay : ay) * UNITS_PER_TILE;
  const ry = Math.round(rawY);
  const gridY = Math.trunc(
    (Math.abs(rawY - ry) <= 1e-7 ? ry : rawY) / UNITS_PER_CELL,
  );
  const laneBias =
    gridY >= BOUNDARY_CELLS && gridY < MAX_INTERIOR_Y
      ? INTERIOR_LANE_BIAS
      : BOUNDARY_LANE_BIAS;
  if (princessCount <= 2) {
    if (princess0 && (!partial || princess0.nativeLane === actorLane)) {
      const candidateScore = scoreWithLaneBias(
        ax,
        ay,
        actorLane,
        laneBias,
        princess0,
      );
      if (candidateScore < score - 1e-4) {
        winner = princess0;
        score = candidateScore;
      }
    }
    if (princess1 && (!partial || princess1.nativeLane === actorLane)) {
      const candidateScore = scoreWithLaneBias(
        ax,
        ay,
        actorLane,
        laneBias,
        princess1,
      );
      if (candidateScore < score - 1e-4) {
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
      target.hp <= 0 ||
      (partial && target.nativeLane !== actorLane)
    )
      continue;
    const candidateScore = scoreWithLaneBias(
      ax,
      ay,
      actorLane,
      laneBias,
      target,
    );
    if (candidateScore < score - 1e-4) {
      winner = target;
      score = candidateScore;
    }
  }
  return winner;
}

/** Fast path when the step index already tracks opposing King and Princess towers. */
export function distantTargetFromTowers(
  actor: Actor,
  king: Entity | undefined,
  princess0: Entity | undefined,
  princess1: Entity | undefined,
): Entity | undefined {
  if (!king) return undefined;
  const alive0 = princess0 !== undefined && princess0.hp > 0;
  const alive1 = princess1 !== undefined && princess1.hp > 0;
  const princessCount = (alive0 ? 1 : 0) + (alive1 ? 1 : 0);
  if (princessCount === 0) return king;
  const ax = actor.x,
    ay = actor.y;
  const dx = (ax - king.x) * UNITS_PER_TILE;
  const dy = (ay - king.y) * UNITS_PER_TILE;
  let score = dx * dx + dy * dy;
  let winner = king;
  const partial = princessCount < EXPECTED_PRINCESSES;
  const actorLane = actor.nativeLane;
  const rawY =
    (actor.nativeDistantMirrored ? 32 - ay : ay) * UNITS_PER_TILE;
  const ry = Math.round(rawY);
  const gridY = Math.trunc(
    (Math.abs(rawY - ry) <= 1e-7 ? ry : rawY) / UNITS_PER_CELL,
  );
  const laneBias =
    gridY >= BOUNDARY_CELLS && gridY < MAX_INTERIOR_Y
      ? INTERIOR_LANE_BIAS
      : BOUNDARY_LANE_BIAS;
  if (alive0 && (!partial || princess0.nativeLane === actorLane)) {
    const candidateScore = scoreWithLaneBias(
      ax,
      ay,
      actorLane,
      laneBias,
      princess0,
    );
    if (candidateScore < score - 1e-4) {
      winner = princess0;
      score = candidateScore;
    }
  }
  if (alive1 && (!partial || princess1.nativeLane === actorLane)) {
    const candidateScore = scoreWithLaneBias(
      ax,
      ay,
      actorLane,
      laneBias,
      princess1,
    );
    if (candidateScore < score - 1e-4) {
      winner = princess1;
      score = candidateScore;
    }
  }
  return winner;
}

