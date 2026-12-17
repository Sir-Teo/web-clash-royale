import type { Entity, Point } from "./engine";
import melee from "./apk-charge-settings.json" with { type: "json" };
import { CURRENT_RULES, CHARGE_RULES } from "./match-pacing";
import bandit from "./bandit-data.json" with { type: "json" };

const oldDash = {
  minimum: bandit.dash.minimum, maximum: bandit.dash.maximum,
  damage: Math.round(bandit.dash.damage * 1.1 ** 2), chargeMs: bandit.dash.startup.chargeMs,
};
export const dashProfile = (version = CURRENT_RULES) =>
  version >= CHARGE_RULES ? melee.dash : oldDash;

/** Native initial and pending windows use the target's virtual radius. */
export function banditChargeInRange(
  actor: Point & Pick<Entity, "radius">,
  target: Point & Pick<Entity, "radius" | "dash">,
  pending = false,
  version = CURRENT_RULES,
) {
  const dash = dashProfile(version);
  const scale = bandit.dash.goal.unitsPerTile;
  const radius = target.dash ? 0 : Math.round(target.radius * scale);
  const lower = pending ? 0 : Math.max(0,
    Math.round(dash.minimum * scale) + Math.round(actor.radius * scale) - radius);
  const upper = Math.round(dash.maximum * scale) + radius +
    (pending ? bandit.dash.startup.retentionExtensionUnits : 0);
  const dx = Math.round(actor.x * scale) - Math.round(target.x * scale),
    dy = Math.round(actor.y * scale) - Math.round(target.y * scale);
  return dx * dx + dy * dy >= lower * lower && dx * dx + dy * dy <= upper * upper;
}
