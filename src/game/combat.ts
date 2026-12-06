import data from "./combat-data.json" with { type: "json" };
import settings from "./combat-settings.json" with { type: "json" };
import heal from "./heal-data.json" with { type: "json" };
import rocket from "./rocket-data.json" with { type: "json" };
import guards from "./guards-data.json" with { type: "json" };
import darkPrince from "./dark-prince-data.json" with { type: "json" };
import freeze from "./freeze-data.json" with { type: "json" };
import rage from "./rage-data.json" with { type: "json" };
import lumberjack from "./lumberjack-data.json" with { type: "json" };
import type { CardId } from "./cards";
import type { AreaEffect, Entity, Point, Team } from "./engine";

export const COMBAT_STEP = 1 / 30;
export const LEVEL_DURATION_RULES = 66;

export function leveledAreaDuration(
  card: "freeze" | "rage" | "lumberjack",
  rulesVersion = LEVEL_DURATION_RULES,
) {
  const rules = card === "freeze" ? freeze : card === "rage" ? rage : lumberjack.deathBottle;
  // The normalized roster is level 11; Epic starts at 6 and Legendary at 9.
  const upgrades = card === "lumberjack" ? 11 - 9 : 11 - 6;
  return rulesVersion >= LEVEL_DURATION_RULES
    ? rules.duration + upgrades * rules.durationPerLevel
    : rules.duration;
}

export function rageIncludes(
  body: Entity,
  area: Pick<AreaEffect, "team" | "rageAffectsStructures">,
) {
  return (
    body.team === area.team &&
    (body.kind === "troop" ||
      (area.rageAffectsStructures === true &&
        !(body.deploy <= 0 && body.burrow?.phase === "hidden")))
  );
}

export interface CombatTraits {
  source: string;
  windup: number;
  sight: number;
  ignoresKnockback: boolean;
  projectile: {
    source: string;
    speed: number;
    homing: boolean;
    gravity: number;
  } | null;
}

const TRAITS_BY_KEY = data as Record<string, CombatTraits>;
const KING_TOWER_TRAITS = TRAITS_BY_KEY["king-tower"];
const PRINCESS_TOWER_TRAITS = TRAITS_BY_KEY["princess-tower"];

export function combatTraits(e: Pick<Entity, "card" | "king">): CombatTraits {
  if (e.card === "tower")
    return e.king ? KING_TOWER_TRAITS : PRINCESS_TOWER_TRAITS;
  return TRAITS_BY_KEY[e.card];
}

// Distances in these historical tables use 1,000 units per tile; speeds use 60.
// Preserve curated level-11 damage/health/intervals while reconstructing timing.
export const FIREBALL_SPEED = 600 / 60;
export const FIREBALL_KNOCKBACK = 1800 / 1000;
export const ARROWS_SPEED = 800 / 60;
export const SPELL_CROWN_TOWER_DAMAGE_FRACTION = 0.3;
export const ARROWS_WAVES = 3;
export const ARROWS_WAVE_GAP = 0.2;
export const KING_ACTIVATION_TIME = settings.kingActivationSeconds;
// The level-11 Rare conversion, rounded once per source healing tick.
export const HEAL_PER_TICK = Math.round(
  ((heal.sourceHealPerSecond * 1152) / 450) * heal.healInterval,
);

/** Starting shields are separate from troop body health. */
export function cardShieldHitpoints(id: CardId): number {
  if (id === "dark-prince")
    return Math.round(darkPrince.sourceShieldHitpoints * 1.1 ** 5);
  if (id === "guards")
    return Math.round(guards.sourceShieldHitpoints * 1.1 ** 5);
  return 0;
}

/** Current-rule direct spell travel, shared by casting and AI timing. */
export function directSpellFlight(card: CardId, team: Team, point: Point) {
  const origin = { x: 9, y: team === "blue" ? 30 : 2 };
  const speed =
    card === "rocket"
      ? rocket.speed
      : card === "fireball"
        ? FIREBALL_SPEED
        : ARROWS_SPEED;
  const duration =
    card === "zap"
      ? 0.15
      : Math.max(
          COMBAT_STEP,
          Math.hypot(origin.x - point.x, origin.y - point.y) / speed,
        );
  return { origin, speed, duration };
}
