/** Inclusive contact along one boulder or axe step. The caller supplies the
 * segment once for all victims. Keep the archived tie-break at tangency. */
export function touchesSegment(
  x: number, y: number, dx: number, dy: number, lengthSquared: number,
  targetX: number, targetY: number, radius: number,
) {
  const along = (targetX - x) * dx + (targetY - y) * dy;
  const t = along <= 0 || !lengthSquared ? 0 : along >= lengthSquared ? 1 : along / lengthSquared;
  const rx = targetX - (x + dx * t);
  if (rx > radius || rx < -radius) return false;
  const ry = targetY - (y + dy * t);
  const d2 = rx * rx + ry * ry;
  const r2 = radius * radius;
  if (d2 < r2 * (1 - 1e-12)) return true;
  if (d2 > r2 * (1 + 1e-12)) return false;
  return Math.hypot(rx, ry) <= radius;
}
