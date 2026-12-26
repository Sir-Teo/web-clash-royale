import archived from "./combat-settings.json" with { type: "json" };
import apk from "./apk-battle-settings.json" with { type: "json" };

export const PRODUCTION_RULES = 70;
export const SPIRIT_RULES = 71;
export const FURNACE_RULES = 72;
export const SQUAD_RULES = 73;
export const TROOP_RULES = 74;
export const CHARGE_RULES = 75;
export const DEATH_RULES = 76;
export const SPECIAL_RULES = 77;
export const RAGE_RULES = 78;
export const DEFENSE_RULES = 79;
export const DIRECT_RULES = 80;
export const GRAVEYARD_RULES = 81;
export const STRIKE_RULES = 82;
export const POISON_RULES = 83;
export const TORNADO_RULES = 84;
export const LOG_RULES = 85;
export const CLONE_RULES = 86;
export const WIZARD_RULES = 87;
export const MIRROR_RULES = 88;
export const CROWN_RULES = 89;
export const EXTRA_ELIXIR_RULES = 90;
export const STAGGER_RULES = 91;
export const BODY_RULES = 92;
export const DEPLOY_CLOCK_RULES = 93;
export const RIVER_JUMP_RULES = 94;
export const HIT_RESPONSE_RULES = 95;
export const PROJECTILE_HEIGHT_RULES = 96;
export const ROSTER_RULES = 97;
export const INTERACTION_RULES = 98;
export const SUPPORT_RULES = 99;
export const EVOLUTION_RULES = 100;
export const HERO_RULES = 101;
export const FORM_RULES = 102;
export const LEVEL_RULES = 103;
export const TOWER_LEVEL_RULES = 104;
export const SUMMON_LEVEL_RULES = 105;
export const CHAIN_RULES = 106;
export const HERO_COMBAT_RULES = 107;
export const UPGRADE_RULES = 108;
export const MIRROR_LEVEL_RULES = 109;
export const SIEGE_RULES = 110;
export const BREAKFAST_RULES = 111;
export const BANNER_RULES = 112;
export const ARCHER_HERO_RULES = 113;
export const STORM_RULES = 114;
export const WHIRLWIND_RULES = 115;
export const SURGE_RULES = 116;
export const HURL_RULES = 117;
export const CUBE_RULES = 118;
export const CADET_RULES = 119;
export const WARP_RULES = 120;
export const REROLL_RULES = 121;
export const BARREL_QUEUE_RULES = 122;
export const ROLL_RULES = 123;
export const FIELD_RULES = 124;
export const TUNNEL_RULES = 125;
export const OPPONENT_EVOLUTION_RULES = 126;
export const MOUNTED_RULES = 127;
export const CARD_EFFECT_RULES = 128;
export const COMBAT_FIX_RULES = 129;
export const ARENA_EDGE_RULES = 130;
export const RIDER_AND_ABILITY_RULES = 131;
export const LEVEL_EFFECT_RULES = 132;
export const HEALING_RULES = 133;
export const WIND_RULES = 134;
export const BEAM_RULES = 135;
export const CHAMPION_LEVEL_RULES = 136;
export const PRODUCTION_EXPIRY_RULES = 137;
export const DEATH_LEVEL_RULES = 138;
export const CURRENT_RULES = DEATH_LEVEL_RULES;
export const APK_CARD_RULES = 69;
export const TICKS_PER_SECOND = 30;
export const COMBAT_STEP = 1 / TICKS_PER_SECOND;
const firstRules = {
  training: 1,
  classic: 1,
  double: 1,
  triple: EXTRA_ELIXIR_RULES,
  ramp: EXTRA_ELIXIR_RULES,
  seven: EXTRA_ELIXIR_RULES,
};
export type Mode = keyof typeof firstRules;
export const MODES = Object.keys(firstRules) as Mode[];

export function isMode(value: unknown, version: number = CURRENT_RULES): value is Mode {
  return typeof value === "string" && Object.hasOwn(firstRules, value) &&
    version >= firstRules[value as Mode];
}

export function isPeerMode(value: unknown): value is Exclude<Mode, "training"> {
  return value !== "training" && isMode(value);
}
export type MatchPacing = "standard" | "friendly";
export const REGULATION_SECONDS = apk.timelines.Default.regulation;
export const MAX_ELIXIR = apk.maxElixir;
export const ELIXIR_EPSILON = 1e-6;
export const canAfford = (balance: number, cost: number) =>
  balance + ELIXIR_EPSILON >= cost;

interface Phase {
  name: "normal" | "double" | "overtime" | "triple" | "seven";
  multiplier: number;
  gain: number;
  perSecond: number;
  drawTicks: number;
  until: number;
}

function timeline(
  start: number,
  overtime: number,
  hpTiebreaker: boolean,
  phases: Phase[],
  legacy = false,
) {
  const end = REGULATION_SECONDS + overtime;
  const last = phases.length - 1;
  // No terminal phase change. Keep the final display rate when seeking to the end.
  phases[last].until = Infinity;
  return {
    start,
    end,
    endTick: end * TICKS_PER_SECOND,
    hpTiebreaker,
    legacy,
    /** Passive regeneration only. A phase boundary can fall inside the wait.
     * Historic matches credited the phase at the end of each step. */
    ticksToAfford(tick: number, balance: number, cost: number): number {
      if (canAfford(balance, cost)) return 0;
      if (cost > MAX_ELIXIR) return Infinity;
      const first = legacy ? tick + 1 : tick;
      let waited = 0;
      for (const phase of phases) {
        const span = phase.until - first - waited;
        if (span <= 0) continue;
        const ticks = Math.ceil((cost - balance - ELIXIR_EPSILON) / phase.gain);
        if (ticks <= span) return waited + ticks;
        balance += span * phase.gain;
        waited += span;
      }
      return Infinity;
    },
    phaseAt(tick: number): Readonly<Phase> {
      for (let i = 0; i < last; i++)
        if (tick < phases[i].until) return phases[i];
      return phases[last];
    },
  };
}

// Compile package rows once. A rate can span the regulation/overtime boundary.
function packageTimeline(source: typeof apk.timelines.Default) {
  const phases: Phase[] = [];
  let start = 0;
  for (const row of source.phases) {
    const end = start + row.seconds;
    while (start < end) {
      const overtime = start >= source.regulation;
      const until = overtime ? end : Math.min(end, source.regulation);
      const gain = (MAX_ELIXIR * 1000 * COMBAT_STEP) / row.fullBarMs;
      phases.push({
        name: row.multiplier === 3 ? "triple"
          : overtime ? "overtime"
          : row.multiplier === 7 ? "seven"
          : row.multiplier === 2 ? "double" : "normal",
        until: until * TICKS_PER_SECOND,
        multiplier: row.multiplier,
        // The displayed 3× label is rounded. The full bar takes exactly 9300 ms.
        gain,
        perSecond: gain / COMBAT_STEP,
        drawTicks: Math.ceil((row.drawMs * TICKS_PER_SECOND) / 1000),
      });
      start = until;
    }
  }
  return timeline(source.start, source.overtime, true, phases);
}

const normal = packageTimeline(apk.timelines.Default);
const schedules = {
  classic: normal,
  training: normal,
  double: packageTimeline(apk.timelines.DoubleElixir),
  triple: packageTimeline(apk.timelines.TripleElixir),
  ramp: packageTimeline(apk.timelines.RampUp),
  seven: packageTimeline(apk.timelines["7xElixir"]),
} satisfies Record<Mode, typeof normal>;

// Replays through 67 use the old global settings, 5 elixir and end-of-step accrual.
function historical(
  timedDraws: boolean,
  pacing?: MatchPacing,
  boosted = false,
) {
  const ms = archived.drawCooldownMs;
  const phase = (
    name: Phase["name"],
    until: number,
    multiplier: number,
    delay: number,
  ): Phase => ({
    name,
    until: until * TICKS_PER_SECOND,
    multiplier,
    gain: (COMBAT_STEP / 2.8) * multiplier,
    perSecond: multiplier / 2.8,
    drawTicks: timedDraws ? Math.round((delay * TICKS_PER_SECOND) / 1000) : 0,
  });
  const phases = [
    phase("normal", 120, boosted ? 2 : 1, boosted ? ms.boosted : ms.normal),
    phase("double", 180, 2, ms.boosted),
    phase("overtime", 240, 2, ms.overtime),
  ];
  if (!pacing) phases.push(phase("triple", 300, 3, ms.overtime));
  return timeline(
    5,
    pacing === "standard" ? 60 : pacing === "friendly" ? 180 : 120,
    !pacing,
    phases,
    true,
  );
}
const history = [false, true].map((timed) => ({
  normal: historical(timed),
  double: historical(timed, undefined, true),
  standard: historical(timed, "standard"),
  friendly: historical(timed, "friendly"),
}));

export function matchTimeline(
  mode: Mode,
  pacing?: MatchPacing,
  version = CURRENT_RULES,
) {
  if (version >= 68) return schedules[mode];
  const old = history[version === 67 ? 1 : 0];
  return pacing ? old[pacing] : mode === "double" ? old.double : old.normal;
}

export function validMatchPacing(
  pacing: unknown,
  mode: string,
  version: number,
) {
  return (
    pacing === undefined ||
    (version >= 59 &&
      mode === "classic" &&
      (pacing === "standard" || pacing === "friendly"))
  );
}
