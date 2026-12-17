import type { Entity, Point, Team } from "./engine";
import { CURRENT_RULES } from "./match-pacing";
import { logForRules, rollingRange } from "./log-roll";
export { logSpellProjectile } from "./log-roll";

/** Full swept rolling corridor against a fixed body, after the landing. */
export function logSpellContains(team: Team, point: Point, body: Entity, version = CURRENT_RULES) {
  const log = logForRules(version);
  const direction = team === "blue" ? -1 : 1;
  const landing = point.y + direction * log.launchMinimumDistance;
  const range = rollingRange(team, landing, log.rollingRange);
  const end = landing + direction * range;
  return (
    range > 0 &&
    Math.abs(body.x - point.x) < log.collisionHalfWidth + body.radius &&
    body.y >= Math.min(landing, end) - log.collisionRadius - body.radius &&
    body.y <= Math.max(landing, end) + log.collisionRadius + body.radius
  );
}

/** Body centers and overlapping horizontal intervals supply legal lanes.
 * Each body supplies landing positions at its front, center and rear. */
export function logCandidatePoints(team: Team, bodies: readonly Entity[], version = CURRENT_RULES) {
  const log = logForRules(version);
  const direction = team === "blue" ? -1 : 1;
  const points = new Map<number, Point>();
  const minY = team === "blue" ? 17.5 : 0.7;
  const maxY = team === "blue" ? 31.3 : 14.5;
  const add = (x: number, body: Entity) => {
    const px = x < 0.5 ? 0.5 : x > 17.5 ? 17.5 : x;
    const kx = Math.round(px * 1000) * 32768;
    const span = log.collisionRadius + body.radius;
    for (let o = 0; o < 3; o++) {
      const offset = o === 0 ? span : o === 1 ? 0 : -span;
      const rawY = body.y + direction * (offset - log.launchMinimumDistance);
      const py = rawY < minY ? minY : rawY > maxY ? maxY : rawY;
      points.set(kx + Math.round(py * 1000), { x: px, y: py });
    }
  };
  for (const body of bodies) add(body.x, body);
  for (let i = 0; i < bodies.length; i++)
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i],
        b = bodies[j];
      if (
        Math.abs(a.y - b.y) >
        log.rollingRange + 2 * log.collisionRadius + a.radius + b.radius
      )
        continue;
      const left = Math.max(
        a.x - a.radius - log.collisionHalfWidth,
        b.x - b.radius - log.collisionHalfWidth,
      );
      const right = Math.min(
        a.x + a.radius + log.collisionHalfWidth,
        b.x + b.radius + log.collisionHalfWidth,
      );
      if (left >= right) continue;
      const x = (left + right) / 2;
      add(x, a);
      add(x, b);
    }
  return [...points.values()];
}
