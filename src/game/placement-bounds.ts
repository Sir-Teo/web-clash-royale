import { CURRENT_RULES, FURNACE_RULES } from "./match-pacing";
import type { Entity, Team } from "./engine";
import type { CardId } from "./cards";
import { canJumpRiver, NORTH_BANK, overWater, SOUTH_BANK } from "./river";
import source from "./placement-bounds-data.json" with { type: "json" };

export type DeploymentYBounds = readonly [number, number];
type Footprint = {
  tileSize: number;
  noDeployWidth: number;
  noDeployHeight: number;
};
type Body = Pick<Entity, "card" | "kind" | "team" | "hp" | "x" | "y" | "king">;
// Absorb view-rotation noise far below one source unit before integer stores.
const coordinate = (tiles: number) => {
  const value = tiles * source.sourceUnitsPerTile,
    integer = Math.round(value);
  return Math.trunc(Math.abs(value - integer) <= 1e-7 ? integer : value);
};
/** Project the captured mask/column helper onto current browser bodies. */
export function deploymentYBounds(
  card: CardId,
  entities: readonly Body[],
  team: Team,
  x: number,
  viewMirrored?: true,
  version = CURRENT_RULES,
): DeploymentYBounds | undefined {
  const profile = (
    source.cards as Record<
      string,
      { flying: boolean; canDeployOnEnemySide: boolean }
    >
  )[card === "heal" ? "ice-spirit" : card === "furnace" && version >= FURNACE_RULES ? "musketeer" : card];
  if (!profile || profile.flying) return;
  const canonicalTeam = viewMirrored
    ? team === "blue"
      ? "red"
      : "blue"
    : team;
  const column = Math.trunc(
    coordinate(viewMirrored ? source.width - x : x) / 1000,
  );
  if (column < 0 || column >= source.width) return;
  // The arena has 32 rows. Bit y marks a free tile in the queried column.
  let allowed = -1;
  for (const entity of entities) {
    if (entity.hp <= 0 || entity.kind === "troop") continue;
    const key =
      entity.card === "tower"
        ? entity.king
          ? "king"
          : "princess"
        : entity.card;
    const footprint = (source.bodies as Record<string, Footprint>)[key];
    if (!footprint) continue;
    const restricted =
      !profile.canDeployOnEnemySide &&
      entity.team !== team &&
      footprint.noDeployWidth > 0;
    const width = restricted ? footprint.noDeployWidth : footprint.tileSize;
    const height = restricted ? footprint.noDeployHeight : footprint.tileSize;
    const ex = coordinate(viewMirrored ? source.width - entity.x : entity.x);
    const left = Math.trunc((ex - width * 500) / 1000),
      right = Math.trunc((ex + width * 500) / 1000);
    if (column < left || column >= right) continue;
    const ey = coordinate(viewMirrored ? source.height - entity.y : entity.y);
    const top = Math.max(0, Math.trunc((ey - height * 500) / 1000));
    const bottom = Math.min(
      source.height,
      Math.trunc((ey + height * 500) / 1000),
    );
    if (top >= bottom) continue;
    allowed &= ~((-1 << top) & (-1 >>> (32 - bottom)));
    if (!allowed) return;
  }
  // Isolate the lowest set bit for the first row. clz32 also handles row 31.
  const first = 31 - Math.clz32(allowed & -allowed),
    last = 31 - Math.clz32(allowed);
  const lo = first * 1000 + (canonicalTeam === "blue" ? 499 : 0),
    hi = last * 1000 + (canonicalTeam === "red" ? 500 : 0);
  if (hi - lo >= source.height * 500) return;
  return viewMirrored
    ? [source.height - hi / 1000, source.height - lo / 1000]
    : [lo / 1000, hi / 1000];
}

export function clampDeploymentY(
  y: number,
  bounds?: DeploymentYBounds,
): number {
  return bounds ? Math.max(bounds[0], Math.min(bounds[1], y)) : y;
}

/** Constrain a displacement without applying knockback's combat resets. */
export function displacedY(
  e: Pick<Entity, "y" | "air" | "card">, x: number, y: number, version = CURRENT_RULES,
) {
  if (!e.air && overWater(x, y) && !canJumpRiver(e.card, version))
    return e.y < 16 ? NORTH_BANK : SOUTH_BANK;
  return Math.max(0.6, Math.min(31.4, y));
}

/** Spells that land on their owner's side, and the last row each team may aim at. */
export const isHomeSpell = (id: CardId) =>
  id === "log" || id === "barbarian-barrel" || id === "royal-delivery";
export const HOME_SPELL_LIMIT = { blue: 17.5, red: 14.5 } as const;
