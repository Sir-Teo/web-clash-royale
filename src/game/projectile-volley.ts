import { areaRandomSeed } from "./area-random";
import { combatTraits, type CombatTraits } from "./combat";
import type { Entity, Point } from "./engine";
import data from "./projectile-volley-data.json" with { type: "json" };
export interface VolleyFields {
  count: number;
  areaRadius: number;
}
// The center shot is fired separately. Its companions always use the
// same fixed-point directions, independent of the per-body random stream.
function directions(count: number) {
  const step = Math.floor(360 / count);
  return Array.from({ length: count - 1 }, (_, i) => {
    const angle = ((i + 1) * step * Math.PI) / 180;
    return { x: Math.round(Math.cos(angle) * 1024), y: Math.round(Math.sin(angle) * 1024) };
  });
}

const volleys = new Map(Object.entries(data.volleys).map(([name, fields]) =>
  [name, { ...fields, directions: directions(fields.count) }]));

function companions(
  fields: VolleyFields & { directions: Point[] },
  boundedRandom: (upperExclusive: number) => number,
  aim?: Point,
): Point[] {
  const quarter = fields.areaRadius >> 2;
  return fields.directions.map(direction => {
    const radius = quarter + boundedRandom(fields.areaRadius - quarter);
    const x = Math.trunc((radius * direction.x) / 1024);
    const y = Math.trunc((radius * direction.y) / 1024);
    return aim ? { x: aim.x + x / data.sourceUnitsPerTile, y: aim.y + y / data.sourceUnitsPerTile } : { x, y };
  });
}

/** Source offsets for tracing the whole volley, including the center. */
export function volleyOffsets(fields: VolleyFields, boundedRandom: (upperExclusive: number) => number): Point[] {
  return [{ x: 0, y: 0 }, ...companions({ ...fields, directions: directions(Math.max(1, fields.count)) }, boundedRandom)];
}
export function hasProjectileVolley({ source: sourceName }: CombatTraits): boolean {
  return volleys.has(sourceName);
}
/** Persist a combat-only stream so recorded AI actions reproduce every arrow. */
export function volleyRandom(body: Entity, seed: number): number {
  body.volleyRandomState =
    (Math.imul(
      1664525,
      body.volleyRandomState ?? areaRandomSeed(seed, body.id),
    ) +
      1013904223) >>>
    0;
  return body.volleyRandomState / 4294967296;
}
/** Only the decorative projectiles need generated goals. */
export function projectileVolley(
  body: Entity,
  aim: Point,
  boundedRandom: (upperExclusive: number) => number,
  sourceName?: string,
): Point[] | undefined {
  if (!body.nativeProjectileVolley) return;
  const fields = volleys.get(sourceName ?? combatTraits(body).source);
  return fields && companions(fields, boundedRandom, aim);
}
