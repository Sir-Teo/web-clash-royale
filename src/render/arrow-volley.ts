import type { Team } from "../game/engine";

import direct from "../game/apk-direct-settings.json" with { type: "json" };

// One immutable pattern per wave and perspective. The package supplies the
// count and footprint. Scatter within the footprint is a browser approximation.
function pattern(
  count: number,
  waves: number,
  radius: number,
  wave: number,
  sign: number,
  interleave: boolean,
) {
  return Array.from({ length: count }, (_, i) => {
    const slot = interleave ? i * waves + wave : wave * count + i;
    const angle = slot * 2.399963229728653;
    const r = radius * Math.sqrt((slot + 0.5) / (count * waves));
    return { x: sign * Math.cos(angle) * r, y: sign * Math.sin(angle) * r };
  });
}
function patterns(
  count: number,
  waves: number,
  radius: number,
  interleave = false,
) {
  const side = (sign: number) =>
    Array.from({ length: waves }, (_, i) =>
      pattern(count, waves, radius, i, sign, interleave),
    );
  return { blue: side(1), red: side(-1) };
}
const single = patterns(15, 1, 4);
const archived = patterns(5, 3, 4);
const current = patterns(
  direct.volley.count,
  direct.volley.waves,
  direct.cards.arrows.radius,
  true,
);

export function arrowOffsets(
  projectileId: number,
  staggered: boolean,
  team: Team,
  modern = false,
) {
  const waves = (modern ? current : staggered ? archived : single)[team];
  return waves[((projectileId % waves.length) + waves.length) % waves.length];
}
