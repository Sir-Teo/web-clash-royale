import effects from "./apk-card-effects.json" with { type: "json" };
import mobileFurnace from "./apk-furnace-settings.json" with { type: "json" };
import production from "./apk-production-settings.json" with { type: "json" };
import collector from "./elixir-collector-data.json" with { type: "json" };
import { CURRENT_RULES, PRODUCTION_RULES, FURNACE_RULES } from "./match-pacing";
import profiles from "./summon-clock-data.json" with { type: "json" };

export const firingInterval = effects.furnace.Interval / 1000;

export type SummonerCard = keyof typeof profiles;
export type SummonProfile = (typeof profiles)[SummonerCard] & {
  radius?: number;
  angle?: number;
  reach?: number;
  deploy?: number;
  deathCount?: number;
  deathRadius?: number;
};
const archived: Record<string, SummonProfile> = Object.assign(Object.create(null), profiles);
const rules70: Record<string, SummonProfile> = Object.assign(Object.create(null), profiles, production.waves);
const current: Record<string, SummonProfile> = Object.assign(Object.create(null), rules70, { furnace: mobileFurnace.wave });
export const summonProfile = (card: string, version = CURRENT_RULES): SummonProfile | undefined =>
  (version >= FURNACE_RULES ? current : version >= PRODUCTION_RULES ? rules70 : archived)[card];

const archivedCollector = { interval: collector.generateInterval, amount: collector.collectAmount, onDeath: 0 };
export const collectorProfile = (version = CURRENT_RULES) =>
  version >= PRODUCTION_RULES ? production.collector : archivedCollector;

export interface SummonClock {
  spawnTimer: number;
  spawnIndex?: number;
}

/** One eligible update: native interval/pause selection and carried remainder.
 * A serial wave emits at most one child per update; zero spacing emits a group. */
export function advanceSummonClock(
  clock: SummonClock,
  profile: SummonProfile,
  delta: number,
) {
  clock.spawnTimer -= delta;
  if (clock.spawnTimer > 1e-8) return;
  const index = clock.spawnIndex ?? 0;
  const count = profile.interval > 0 ? 1 : profile.count;
  clock.spawnIndex =
    profile.interval > 0 && index + 1 < profile.count ? index + 1 : 0;
  clock.spawnTimer = Math.max(
    0.001,
    clock.spawnTimer + (clock.spawnIndex ? profile.interval : profile.pause),
  );
  return { index, count, startsWave: index === 0 };
}

export const summonCycle = (profile: SummonProfile) =>
  profile.pause + Math.max(0, profile.count - 1) * profile.interval;
