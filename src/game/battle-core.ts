import { projectileCrownDamage } from "./crown-damage";
import { poisonTickDamage } from "./poison-damage";
import { banditDashSpeed, banditDashGoal, banditGoalFrame } from "./bandit-dash";
import { advanceBanditRecovery, banditRecoveryRemaining, banditOrdinaryCommitted, bindBanditRecovery, type BanditRecoveryClock } from "./bandit-recovery";
import { banditChargeInRange } from "./bandit-startup";
import { barrelFormation } from "./barrel-formation";
import { distantTarget, distantTargetFromTowers, spawnLane, type NativeLane } from "./distant-targets";
import { attackRadius, minimumAttackDistance, NATIVE_RANGE_RADIUS_FACTOR } from "./attack-range";
import { areaRandom, areaRandomSeed } from "./area-random";
import { acquisitionSight, nativeSightRange } from "./sight-range";
import { canPauseAttack, hasOrdinaryStunPause, resumeAttackTarget } from "./attack-stun";
import { electroExtraTarget } from "./electro-bolts";
import { advanceSummonClock, summonProfile, type SummonProfile } from "./summon-clock";
import { balloonBombProfile } from "./balloon-bomb";
import { chargeRange, chargedAttackDamage, resetMovement } from "./charge";
import { advanceMovement } from "./movement";
import { isPlayableCard } from "./playable-cards";
import { LOCAL_REPLAY_CARDS } from "./replay-family";
import { captureReplayState } from "./replay-checkpoint";
import { CARD_MAP, LEGACY_BALLOON_STATS, LEGACY_BUILDING_STATS, LEGACY_CARD_SPLASH, LEGACY_CARD_STATS, LEGACY_CARD_VITALS, STARTER_DECK } from "./cards";
import type { CardId } from "./cards";
import { clonePosition, cloneShield, deploymentPositions, deploymentTime, deploymentVisualDelay, goblinGangCharacter } from "./deployment";
import { deploymentYBounds } from "./placement-bounds";
import { sparkyLoadRate } from "./sparky-preload";
import { freezeTargetWasHit } from "./freeze";
import { hasPendingRange, pendingAttackInRange } from "./pending-range";
import { targetLossMode, type TargetLossMode } from "./target-loss";
import { hasProjectileMuzzle, projectileMuzzleHeight } from "./projectile-muzzle";
import { hasProjectileVolley, projectileVolley, volleyRandom } from "./projectile-volley";
import { hasProjectileRange } from "./projectile-range";
import { advanceAnimationClock } from "./animation-clock";
import { attackFlight } from "./attack-flight";
import {
  battleEndTime,
  DOUBLE_ELIXIR_AT,
  REGULATION_SECONDS,
  TRIPLE_ELIXIR_AT,
  validMatchPacing,
  type MatchPacing,
} from "./match-pacing";
import { selectLightningTarget } from "./lightning-strikes";
import { tornadoPull } from "./tornado-pull";
import {
  combatTraits,
  cardShieldHitpoints,
  COMBAT_STEP,
  directSpellFlight,
  FIREBALL_KNOCKBACK,
  ARROWS_WAVES,
  ARROWS_WAVE_GAP,
  KING_ACTIVATION_TIME,
  HEAL_PER_TICK,
  leveledAreaDuration,
  rageIncludes,
} from "./combat";
import { towerSites } from "./arena-layout";
import { audioProfile } from "./combat-audio-events";
import flyingHeights from "./flight-heights.json" with { type: "json" };
import collisionRadii from "./archived-collision-radii.json" with { type: "json" };
import freeze from "./freeze-data.json" with { type: "json" };
import poison from "./poison-data.json" with { type: "json" };
import heal from "./heal-data.json" with { type: "json" };
import rage from "./rage-data.json" with { type: "json" };
import rocket from "./rocket-data.json" with { type: "json" };
import lightning from "./lightning-data.json" with { type: "json" };
import log from "./log-data.json" with { type: "json" };
import tornado from "./tornado-data.json" with { type: "json" };
import goblinBarrel from "./goblin-barrel-data.json" with { type: "json" };
import graveyard from "./graveyard-data.json" with { type: "json" };
import clone from "./clone-data.json" with { type: "json" };
import mirror from "./mirror-data.json" with { type: "json" };
import iceWizard from "./ice-wizard-data.json" with { type: "json" };
import { advanceInfernoClock, infernoAttackRate, infernoDamage, infernoProfile } from "./inferno";
import { attackClockRate } from "./attack-clock";
import { barrelTargetScoreBias, comparePrimaryScores, primaryTargetScore } from "./primary-score";
import { primaryCandidateVisibleWithScore, primaryViewerProfile } from "./primary-geometry";
import electroWizard from "./electro-wizard-data.json" with { type: "json" };
import miner from "./miner-data.json" with { type: "json" };
import bowler from "./bowler-data.json" with { type: "json" };
import darkPrince from "./dark-prince-data.json" with { type: "json" };
import battleRam from "./battle-ram-data.json" with { type: "json" };
import executioner from "./executioner-data.json" with { type: "json" };
import sparky from "./sparky-data.json" with { type: "json" };
import lumberjack from "./lumberjack-data.json" with { type: "json" };
import iceSpirit from "./ice-spirit-data.json" with { type: "json" };
import iceGolem from "./ice-golem-data.json" with { type: "json" };
import giantSkeleton from "./giant-skeleton-data.json" with { type: "json" };
import mortar from "./mortar-data.json" with { type: "json" };
import xBow from "./x-bow-data.json" with { type: "json" };
import elixirCollector from "./elixir-collector-data.json" with { type: "json" };
import goblinHut from "./goblin-hut-data.json" with { type: "json" };
import tombstone from "./tombstone-data.json" with { type: "json" };
import furnace from "./furnace-data.json" with { type: "json" };
import barbarianHut from "./barbarian-hut-data.json" with { type: "json" };
import nightWitch from "./night-witch-data.json" with { type: "json" };
import bandit from "./bandit-data.json" with { type: "json" };
import golem from "./golem-data.json" with { type: "json" };
import lavaHound from "./lava-hound-data.json" with { type: "json" };
import type {
  AudioProfile,
  CombatAudioEvent,
  CombatAudioPhase,
} from "./combat-audio-events";
export type Team = "blue" | "red";
export type Mode = "classic" | "training" | "double";
export const STEP = COMBAT_STEP;
export const other = (t: Team): Team => (t === "blue" ? "red" : "blue");
export interface Point {
  x: number;
  y: number;
}
export interface Entity extends Point {
  id: number;
  team: Team;
  card: CardId | "tower";
  kind: "troop" | "building" | "tower";
  hp: number;
  maxHp: number;
  shield?: number;
  maxShield?: number;
  radius: number;
  /** Rules 24: native own-radius contribution to maximum attack reach. */
  rangeRadiusFactor?: number;
  /** Rules 25: resolved source sight, including own collision radius. */
  sightRange?: number;
  /** Rules 26: source inner range, resolved against each target's body size. */
  minimumRange?: number;
  /** Rules 27: native extra-bolt scan and AllTargetsHit fallback. */
  nativeExtraTargets?: true;
  /** Rules 28: shared native integer attack-clock deltas. */
  nativeAttackClock?: true;
  /** Rules 64: pause ordinary attacks and reselect the target on recovery. */
  nativeStunPause?: true;
  attackPausedByStun?: true;
  /** Rules 29: nearby candidate ordering by adjusted squared center distance. */
  nativePrimaryScore?: true;
  /** Rules 30: source primary sight, class extensions and clipping. */
  nativePrimaryGeometry?: true;
  /** Rules 32: archived lane-aware troop movement destinations. */
  nativeDistantTargets?: true;
  nativeLane?: NativeLane;
  /** View-only flag preserving canonical boundary quantization for guests. */
  nativeDistantMirrored?: true;
  /** Native source units squared; assigned to actual Barrel children. */
  targetScoreBias?: number;
  air: boolean;
  damage: number;
  range: number;
  cooldown: number;
  interval: number;
  speed: number;
  target: number | null;
  age: number;
  deploy: number;
  /** Optional native group filter offset; presentation only. */
  deployVisualDelay?: number;
  stun: number;
  clone?: boolean;
  poison?: { remaining: number; elapsed: number };
  heal?: { remaining: number; elapsed: number };
  rage?: { remaining: number };
  /** Optional deterministic loop clock after a movement buff or stun; presentation only. */
  animationTime?: number;
  slow?: { remaining: number };
  inferno?: {
    target: number;
    elapsed: number;
    hitTimer: number;
    stage: 0 | 1 | 2;
  };
  sparkyCharge?: number;
  /** Rules 37: passive Sparky preload advances in real time. */
  nativeSparkyPreload?: true;
  /** Rules 38: source started-projectile maximum-range allowance. */
  nativePendingRange?: true;
  /** Rules 39: finish one pending attack after victim death/removal. */
  nativeLostAttack?: TargetLossMode;
  /** Rules 40: source muzzle fields and integer launch normalization. */
  nativeProjectileMuzzle?: true;
  /** Rules 41: source circular decorative projectile offsets. */
  nativeProjectileVolley?: true;
  volleyRandomState?: number;
  /** Rules 42: source caster-center projectile extension and muzzle bounds. */
  nativeProjectileRange?: true;
  /** Rules 43: shots created during combat first move on the next step. */
  nativeProjectileStep?: true;
  /** Rules 44: native integer projectile damage against Crown Towers. */
  nativeProjectileCrownDamage?: true;
  /** Rules 45: native integer area damage against Crown Towers. */
  nativeAreaCrownDamage?: true;
  /** Rules 46: native integer periodic buff damage against Crown Towers. */
  nativeBuffCrownDamage?: true;
  /** Rules 47: retained Poison still ticks after Tesla finishes burrowing. */
  nativeRetainedPoison?: true;
  /** Rules 48: native dash travel and retained-Poison damage during travel. */
  nativeBanditDash?: true;
  /** Rules 49: latched native dash destination and fixed movement frames. */
  nativeBanditGoal?: true;
  /** Rules 50: vulnerable native startup before entering dash travel. */
  nativeBanditStartup?: true;
  /** Rules 51: a distant follow-up can charge before ordinary recovery. */
  nativeBanditReentry?: true;
  /** Rules 52: native first ordinary reload after a dash landing. */
  nativeBanditRecovery?: true;
  /** Rules 53: preserve the integer clock through later ordinary cycles. */
  nativeBanditCadence?: true;
  /** Rules 54: committed post-dash ordinary hits and native fresh-charge phase. */
  nativeBanditTransitions?: true;
  /** Rules 55: use the native clock for newly admitted ordinary attacks too. */
  nativeBanditOrdinary?: true;
  /** Rules 56: retain reload and the removal finish window across references. */
  nativeBanditTargetReset?: true;
  banditRecovery?: BanditRecoveryClock;
  dashReentry?: true;
  dashCharge?: { target: number; remainingMs: number; carry: number; started?: true };
  /** Existing source Tornado attraction prevents or cancels startup. */
  dashAttraction?: number;
  dash?: { target: number; elapsed: number; remaining: number; goal?: Point; carry?: number };
  dashCooldown?: number;
  attack: number;
  move: number;
  /** Rules 17: own movement in tiles, excluding forced displacement. */
  chargeDistance?: number;
  king?: boolean;
  active: boolean;
  activation?: number;
  lane?: "left" | "right";
  lifetime?: number;
  spawnTimer: number;
  /** Rules 21: next child within a serial summon wave. */
  spawnIndex?: number;
  spawnBurst?: number;
  pendingAttack?: {
    target: number;
    remaining: number;
    damage: number;
    lastPoint?: Point;
    recovery?: BanditRecoveryClock;
    retargetedByStun?: true;
  };
  burrow?: {
    exposure: number;
    idle: number;
    phase: "hidden" | "rising" | "exposed" | "sinking";
  };
}
export interface Projectile extends Point {
  id: number;
  team: Team;
  tx: number;
  ty: number;
  target: number | null;
  damage: number;
  remaining: number;
  duration: number;
  splash: number;
  air: boolean;
  style: string;
  stun: number;
  slow?: number;
  decorative?: boolean;
  source: number;
  flight?: Point;
  speed?: number;
  homing?: boolean;
  elapsed?: number;
  delay?: number;
  fromHeight?: number;
  toHeight?: number;
  arc?: number;
  knockback?: number;
  towerDamageFraction?: number;
  rollHits?: number[];
  returning?: boolean;
  turn?: Point;
}
export interface AreaEffect extends Point {
  id: number;
  team: Team;
  card:
    | "freeze"
    | "poison"
    | "heal"
    | "rage"
    | "lightning"
    | "tornado"
    | "graveyard"
    | "clone"
    | "ice-golem";
  radius: number;
  duration: number;
  remaining: number;
  hitAt?: number;
  damageAt?: number;
  struck?: number[];
  freezeOnCast?: true;
  rageAffectsStructures?: true;
  /** Rules 24: Graveyard spawns retain their own deterministic random stream. */
  spawnRandomState?: number;
}
export interface BattleEvent extends Point {
  id: number;
  time: number;
  type: "deploy" | "hit" | "death" | "crown" | "spell" | "phase" | "finish";
  team: Team;
  card?: CardId | "tower";
  value?: number;
  origin?: Point & { height: number };
  height?: number;
  effect?: "balloon-bomb" | "giant-skeleton-bomb" | "log-die" | "graveyard-appear" | "clone-appear" | "miner-travel" | "hit:bowler" | "shield:dark-prince" | "shield:guards" | "axe-die" | "bottle:lumberjack" | "summon:night-witch" | "dash-start:bandit" | "dash-charge:bandit" | "dash-launch:bandit" | "dash-end:bandit" | "hit-special:bandit" | "ice-golem-slow";
  arrowVolley?: { projectileId: number; staggered: boolean };
}
export interface Action extends Point {
  tick: number;
  team: Team;
  card: CardId;
}
export interface Replay {
  perspective?: Team;
  rulesFamily?: "local" | "origin";
  version: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 | 24 | 25 | 26 | 27 | 28 | 29 | 30 | 31 | 32 | 33 | 34 | 35 | 36 | 37 | 38 | 39 | 40 | 41 | 42 | 43 | 44 | 45 | 46 | 47 | 48 | 49 | 50 | 51 | 52 | 53 | 54 | 55 | 56 | 57 | 58 | 59 | 60 | 61 | 62 | 63 | 64 | 65 | 66;
  seed: number;
  mode: Mode;
  pacing?: MatchPacing;
  deck: CardId[];
  enemyDeck: CardId[];
  actions: Action[];
  duration: number;
}
export interface PlayerState {
  elixir: number;
  hand: CardId[];
  queue: CardId[];
  crowns: number;
  lastPlayed?: CardId;
}
export interface EngineOptions {
  seed?: number;
  mode?: Mode;
  pacing?: MatchPacing;
  deck?: CardId[];
  enemyDeck?: CardId[];
  replay?: Replay;
  ai?: boolean;
  think?: (battle: Battle) => void;
}
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const distLt = (ax: number, ay: number, bx: number, by: number, limit: number) => {
  const dx = ax - bx;
  if (dx >= limit || dx <= -limit) return false;
  const dy = ay - by;
  if (dy >= limit || dy <= -limit) return false;
  const d2 = dx * dx + dy * dy;
  const l2 = limit * limit;
  if (d2 < l2 * (1 - 1e-12)) return true;
  if (d2 > l2 * (1 + 1e-12)) return false;
  return Math.hypot(dx, dy) < limit;
};
const distLe = (ax: number, ay: number, bx: number, by: number, limit: number) => {
  const dx = ax - bx;
  if (dx > limit || dx < -limit) return false;
  const dy = ay - by;
  if (dy > limit || dy < -limit) return false;
  const d2 = dx * dx + dy * dy;
  const l2 = limit * limit;
  if (d2 < l2 * (1 - 1e-12)) return true;
  if (d2 > l2 * (1 + 1e-12)) return false;
  return Math.hypot(dx, dy) <= limit;
};
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const GENERIC_PROJECTILE_STYLES = new Set([
  "arrow",
  "cannonball",
  "bomb",
  "giant-skeleton-bomb",
]);
const SPECIAL_PROJECTILE_STYLES: Record<string, true> = Object.assign(
  Object.create(null),
  {
    "miner-travel": true,
    "rage-bottle": true,
    "log-launch": true,
    log: true,
    bowler: true,
    executioner: true,
    "goblin-barrel": true,
  },
);
const CF_SUMMONER = 1;
const CF_BANDIT = 2;
const CF_SPARKY = 4;
const CF_INFERNO = 8;
const CF_TESLA = 16;
const CF_MORTAR = 32;
const CF_HITS_AIR = 64;
const CF_BUILDINGS_ONLY = 128;
const STEP_HAS_TROOPS = 256;
interface CardHotMeta {
  flags: number;
  rear: number;
  side: number;
  summon: SummonProfile | undefined;
  radius: number;
  sightRange: number;
  baseShield: number;
  pendingRange: true | undefined;
  projectileMuzzle: true | undefined;
  projectileVolley: true | undefined;
  projectileRange: true | undefined;
  lostAttack: TargetLossMode | undefined;
  ordinaryStunPause: true | undefined;
  isCharger: boolean;
  spawnTimer: number;
  windup: number;
}
const CARD_META: Record<string, CardHotMeta> = Object.create(null);
const CARD_FLAGS: Record<string, number> = Object.create(null);
for (const card of Object.values(CARD_MAP)) {
  const id = card.id;
  const summon = summonProfile(id);
  let flags = 0;
  if (summon !== undefined) flags |= CF_SUMMONER;
  if (id === "bandit") flags |= CF_BANDIT;
  else if (id === "sparky") flags |= CF_SPARKY;
  else if (id === "inferno-dragon" || id === "inferno-tower")
    flags |= CF_INFERNO;
  else if (id === "tesla") flags |= CF_TESLA;
  else if (id === "mortar") flags |= CF_MORTAR;
  if (card.hitsAir) flags |= CF_HITS_AIR;
  if (card.buildingsOnly) flags |= CF_BUILDINGS_ONLY;
  const isUnit = card.kind !== "spell";
  const profile = isUnit ? primaryViewerProfile({ card: id }) : undefined;
  const radius = isUnit
    ? ((collisionRadii.cards as Record<string, number>)[id] ?? 0.5)
    : 0;
  const sightRange = isUnit ? nativeSightRange({ card: id, radius }) : 0;
  const spawnTimer =
    summon?.start ??
    (id === "night-witch"
      ? nightWitch.spawn.pause
      : id === "elixir-collector"
        ? elixirCollector.generateInterval
        : id === "goblin-hut"
          ? goblinHut.spawnPause
          : id === "tombstone"
            ? tombstone.spawnPause
            : id === "furnace"
              ? furnace.spawnPause
              : id === "barbarian-hut"
                ? barbarianHut.spawnPause
                : 4);
  CARD_FLAGS[id] = flags;
  CARD_META[id] = {
    flags,
    rear: profile?.rear ?? 0,
    side: profile?.side ?? 0,
    summon,
    radius,
    sightRange,
    baseShield: isUnit ? cardShieldHitpoints(id) : 0,
    pendingRange: isUnit && hasPendingRange(id) ? true : undefined,
    projectileMuzzle: isUnit && hasProjectileMuzzle(id) ? true : undefined,
    projectileVolley: isUnit && hasProjectileVolley(id) ? true : undefined,
    projectileRange: isUnit && hasProjectileRange(id) ? true : undefined,
    lostAttack: isUnit ? targetLossMode({ card: id }) : undefined,
    ordinaryStunPause: isUnit && hasOrdinaryStunPause(id) ? true : undefined,
    isCharger: isUnit && Number.isFinite(chargeRange(id)),
    spawnTimer,
    windup: isUnit ? combatTraits({ card: id }).windup : 0,
  };
}
const KING_PROFILE_META: CardHotMeta = (() => {
  const p = primaryViewerProfile({ card: "tower", king: true });
  return {
    flags: CF_HITS_AIR,
    rear: p.rear,
    side: p.side,
    summon: undefined,
    radius: collisionRadii.towers.king,
    sightRange: nativeSightRange({
      card: "tower",
      king: true,
      radius: collisionRadii.towers.king,
    }),
    baseShield: 0,
    pendingRange: true,
    projectileMuzzle: true,
    projectileVolley: undefined,
    projectileRange: undefined,
    lostAttack: undefined,
    ordinaryStunPause: true,
    isCharger: false,
    spawnTimer: 0,
    windup: combatTraits({ card: "tower", king: true }).windup,
  };
})();
const PRINCESS_PROFILE_META: CardHotMeta = (() => {
  const p = primaryViewerProfile({ card: "tower", king: false });
  return {
    flags: CF_HITS_AIR,
    rear: p.rear,
    side: p.side,
    summon: undefined,
    radius: collisionRadii.towers.princess,
    sightRange: nativeSightRange({
      card: "tower",
      king: false,
      radius: collisionRadii.towers.princess,
    }),
    baseShield: 0,
    pendingRange: true,
    projectileMuzzle: true,
    projectileVolley: undefined,
    projectileRange: undefined,
    lostAttack: undefined,
    ordinaryStunPause: true,
    isCharger: false,
    spawnTimer: 0,
    windup: combatTraits({ card: "tower", king: false }).windup,
  };
})();
CARD_FLAGS["tower"] = CF_HITS_AIR;
const DIRECT_ID_MAX = 8192;
function trimHead<T>(list: T[], max: number) {
  const excess = list.length - max;
  if (excess <= 0) return;
  for (let i = 0; i < max; i++) list[i] = list[i + excess];
  list.length = max;
}
const initialSparkyCooldown = (deploy: number) => sparky.sourceLoadTime + deploy;

function createModernTowerEntity(
  id: number,
  team: Team,
  x: number,
  y: number,
  hp: number,
  radius: number,
  sightRange: number,
  king: boolean,
  lane: "left" | "right" | undefined,
): Entity {
  return {
    id,
    team,
    x,
    y,
    card: "tower",
    kind: "tower",
    nativeProjectileCrownDamage: true,
    nativeAreaCrownDamage: true,
    nativeBuffCrownDamage: true,
    hp,
    maxHp: hp,
    radius,
    rangeRadiusFactor: NATIVE_RANGE_RADIUS_FACTOR,
    sightRange,
    nativeAttackClock: true,
    nativeStunPause: true,
    nativePendingRange: true,
    nativeProjectileMuzzle: true,
    nativeProjectileStep: true,
    nativePrimaryScore: true,
    nativePrimaryGeometry: true,
    nativeDistantTargets: true,
    nativeLane: king ? 0 : lane === "left" ? 1 : 2,
    air: false,
    damage: 109,
    range: king ? 7 : 7.5,
    cooldown: 0,
    interval: king ? 1 : 0.8,
    speed: 0,
    target: null,
    age: 0,
    deploy: 0,
    stun: 0,
    attack: 0,
    move: 0,
    king,
    lane,
    active: !king,
    spawnTimer: 0,
    activation: king ? 0 : undefined,
    pendingAttack: undefined,
    animationTime: undefined,
    rage: undefined,
    slow: undefined,
    heal: undefined,
    poison: undefined,
    burrow: undefined,
    inferno: undefined,
    banditRecovery: undefined,
    dash: undefined,
    attackPausedByStun: undefined,
  };
}

function createModernUnitEntity(
  entityId: number,
  id: CardId,
  team: Team,
  x: number,
  y: number,
  kind: "troop" | "building",
  hp: number,
  shield: number,
  cloned: boolean,
  meta: CardHotMeta,
  c: (typeof CARD_MAP)[CardId],
  deploy: number,
  visualDelay: number,
  laneHintX: number | undefined,
): Entity {
  const isBandit = id === "bandit";
  const isSparky = id === "sparky";
  const isTesla = id === "tesla";
  return {
    id: entityId,
    team,
    x,
    y,
    card: id,
    kind,
    hp,
    maxHp: hp,
    shield: shield ? shield : undefined,
    maxShield: shield ? shield : undefined,
    clone: cloned ? true : undefined,
    radius: meta.radius,
    rangeRadiusFactor: NATIVE_RANGE_RADIUS_FACTOR,
    sightRange: meta.sightRange,
    minimumRange: id === "mortar" ? mortar.minimumRange : undefined,
    nativeExtraTargets: id === "electro-wizard" ? true : undefined,
    nativePendingRange: meta.pendingRange,
    nativeProjectileMuzzle: meta.projectileMuzzle,
    nativeProjectileVolley: meta.projectileVolley,
    nativeProjectileRange: meta.projectileRange,
    nativeProjectileStep: true,
    nativeLostAttack: meta.lostAttack,
    nativeRetainedPoison: isTesla ? true : undefined,
    nativeBanditDash: isBandit ? true : undefined,
    nativeBanditGoal: isBandit ? true : undefined,
    nativeBanditStartup: isBandit ? true : undefined,
    nativeBanditReentry: isBandit ? true : undefined,
    nativeBanditRecovery: isBandit ? true : undefined,
    nativeBanditCadence: isBandit ? true : undefined,
    nativeBanditTransitions: isBandit ? true : undefined,
    nativeBanditOrdinary: isBandit ? true : undefined,
    nativeBanditTargetReset: isBandit ? true : undefined,
    nativeAttackClock: true,
    nativeStunPause: meta.ordinaryStunPause,
    nativePrimaryScore: true,
    nativePrimaryGeometry: true,
    nativeDistantTargets: true,
    nativeLane: spawnLane(x, laneHintX),
    air: !!c.air,
    damage: c.damage,
    range: c.range,
    cooldown: isSparky ? initialSparkyCooldown(deploy) : 0.4,
    interval: c.interval,
    speed: c.speed,
    target: null,
    age: 0,
    deploy,
    deployVisualDelay: visualDelay > 0 ? visualDelay : undefined,
    stun: 0,
    attack: 0,
    sparkyCharge: isSparky ? 0 : undefined,
    nativeSparkyPreload: isSparky ? true : undefined,
    move: 0,
    chargeDistance: meta.isCharger ? 0 : undefined,
    active: true,
    lifetime: c.lifetime,
    spawnIndex: meta.summon ? 0 : undefined,
    spawnTimer: meta.spawnTimer,
    burrow: isTesla
      ? { exposure: 0, idle: 0, phase: "hidden" as const }
      : undefined,
    pendingAttack: undefined,
    animationTime: undefined,
    rage: undefined,
    slow: undefined,
    heal: undefined,
    poison: undefined,
    inferno: undefined,
    banditRecovery: undefined,
    dash: undefined,
    attackPausedByStun: undefined,
    spawnBurst: undefined,
    volleyRandomState: undefined,
    dashReentry: undefined,
    dashCharge: undefined,
    dashAttraction: undefined,
    dashCooldown: undefined,
  };
}

function cloneModernUnitEntity(
  entity: Entity,
  id: number,
  x: number,
  y: number,
  shield: number,
  resetSparky: boolean,
  resetFreeze: boolean,
): Entity {
  return {
    id,
    team: entity.team,
    x,
    y,
    card: entity.card,
    kind: entity.kind,
    hp: 1,
    maxHp: 1,
    shield,
    maxShield: shield,
    clone: true,
    radius: entity.radius,
    rangeRadiusFactor: entity.rangeRadiusFactor,
    sightRange: entity.sightRange,
    minimumRange: entity.minimumRange,
    nativeExtraTargets: entity.nativeExtraTargets,
    nativePendingRange: entity.nativePendingRange,
    nativeProjectileMuzzle: entity.nativeProjectileMuzzle,
    nativeProjectileVolley: entity.nativeProjectileVolley,
    nativeProjectileRange: entity.nativeProjectileRange,
    nativeProjectileStep: entity.nativeProjectileStep,
    nativeLostAttack: entity.nativeLostAttack,
    nativeRetainedPoison: entity.nativeRetainedPoison,
    nativeBanditDash: entity.nativeBanditDash,
    nativeBanditGoal: entity.nativeBanditGoal,
    nativeBanditStartup: entity.nativeBanditStartup,
    nativeBanditReentry: entity.nativeBanditReentry,
    nativeBanditRecovery: entity.nativeBanditRecovery,
    nativeBanditCadence: entity.nativeBanditCadence,
    nativeBanditTransitions: entity.nativeBanditTransitions,
    nativeBanditOrdinary: entity.nativeBanditOrdinary,
    nativeBanditTargetReset: entity.nativeBanditTargetReset,
    nativeAttackClock: entity.nativeAttackClock,
    nativeStunPause: entity.nativeStunPause,
    nativePrimaryScore: entity.nativePrimaryScore,
    nativePrimaryGeometry: entity.nativePrimaryGeometry,
    nativeDistantTargets: entity.nativeDistantTargets,
    nativeLane: entity.nativeDistantTargets
      ? spawnLane(x, undefined, entity.nativeDistantMirrored)
      : entity.nativeLane,
    air: entity.air,
    damage: entity.damage,
    range: entity.range,
    cooldown: resetSparky ? initialSparkyCooldown(clone.buffDuration) : 0.4,
    interval: entity.interval,
    speed: entity.speed,
    target: null,
    age: 0,
    deploy: clone.buffDuration,
    deployVisualDelay: entity.deployVisualDelay,
    stun: resetFreeze ? 0 : entity.stun,
    attack: 0,
    sparkyCharge: resetSparky ? 0 : entity.sparkyCharge,
    nativeSparkyPreload: entity.nativeSparkyPreload,
    move: 0,
    chargeDistance: entity.chargeDistance !== undefined ? 0 : undefined,
    active: entity.active,
    lifetime: entity.lifetime,
    spawnIndex: entity.spawnIndex,
    spawnTimer: entity.spawnTimer,
    burrow: undefined,
    pendingAttack: undefined,
    animationTime: entity.animationTime,
    rage: entity.rage ? { remaining: entity.rage.remaining } : undefined,
    slow: entity.slow ? { remaining: entity.slow.remaining } : undefined,
    heal: entity.heal
      ? { remaining: entity.heal.remaining, elapsed: entity.heal.elapsed }
      : undefined,
    poison: entity.poison
      ? { remaining: entity.poison.remaining, elapsed: entity.poison.elapsed }
      : undefined,
    inferno: undefined,
    banditRecovery: undefined,
    dash: undefined,
    attackPausedByStun: undefined,
    spawnBurst: undefined,
    volleyRandomState: undefined,
    dashReentry: undefined,
    dashCharge: undefined,
    dashAttraction: entity.dashAttraction,
    dashCooldown: undefined,
  };
}

// Generalize V8 field representations (Smi->Double, None->HeapObject/Tagged) once
// at module load so TurboFan never aborts or deoptimizes mid-battle on map deprecation.
{
  const wt1 = createModernTowerEntity(1, "blue", 3.5, 25.5, 3052.5, 1.4, 7.5, true, undefined);
  const wt2 = createModernTowerEntity(2, "red", 14.5, 6.5, 3052, 1.4, 7.5, false, "left");
  wt1.age = 0.5;
  wt1.cooldown = 0.5;
  wt1.attack = 0.5;
  wt1.stun = 0.5;
  wt1.deploy = 0.5;
  wt1.move = 0.5;
  wt1.spawnTimer = 0.5;
  wt1.activation = 0.5;
  wt1.target = 2;
  wt1.pendingAttack = { target: 2, remaining: 0.2, damage: 109 };
  wt1.animationTime = 0.5;
  wt1.rage = { remaining: 1 };
  wt1.slow = { remaining: 1 };
  wt1.heal = { remaining: 1, elapsed: 0.1 };
  wt1.poison = { remaining: 1, elapsed: 0.1 };
  wt1.attackPausedByStun = true;
  wt2.hp = 3000.5;

  const wu1 = createModernUnitEntity(
    3, "knight", "blue", 4.5, 20.5, "troop", 1400.5, 199.5, true,
    CARD_META.knight, CARD_MAP.knight, 1.5, 0.1, 4.5,
  );
  const wu2 = createModernUnitEntity(
    4, "bandit", "red", 14.5, 12.5, "building", 1400, 0, false,
    CARD_META.bandit, CARD_MAP.bandit, 1, 0, undefined,
  );
  wu1.range = 1.5;
  wu1.interval = 1.2;
  wu1.speed = 2.5;
  wu1.age = 0.5;
  wu1.stun = 0.5;
  wu1.attack = 0.5;
  wu1.move = 0.5;
  wu1.target = 4;
  wu1.minimumRange = 3.5;
  wu1.nativeExtraTargets = true;
  wu1.nativePendingRange = true;
  wu1.nativeProjectileMuzzle = true;
  wu1.nativeProjectileVolley = true;
  wu1.nativeProjectileRange = true;
  wu1.nativeLostAttack = "point";
  wu1.nativeRetainedPoison = true;
  wu1.nativeBanditDash = true;
  wu1.nativeBanditGoal = true;
  wu1.nativeBanditStartup = true;
  wu1.nativeBanditReentry = true;
  wu1.nativeBanditRecovery = true;
  wu1.nativeBanditCadence = true;
  wu1.nativeBanditTransitions = true;
  wu1.nativeBanditOrdinary = true;
  wu1.nativeBanditTargetReset = true;
  wu1.nativeStunPause = true;
  wu1.sparkyCharge = 0.5;
  wu1.nativeSparkyPreload = true;
  wu1.chargeDistance = 0.5;
  wu1.lifetime = 30.5;
  wu1.spawnIndex = 1;
  wu1.spawnTimer = 0.5;
  wu1.spawnBurst = 0.5;
  wu1.burrow = { exposure: 0.5, idle: 0.5, phase: "hidden" };
  wu1.pendingAttack = { target: 4, remaining: 0.2, damage: 100 };
  wu1.animationTime = 0.5;
  wu1.rage = { remaining: 1 };
  wu1.slow = { remaining: 1 };
  wu1.heal = { remaining: 1, elapsed: 0.1 };
  wu1.poison = { remaining: 1, elapsed: 0.1 };
  wu1.inferno = { target: 4, elapsed: 0.1, hitTimer: 0.4, stage: 0 };
  wu1.banditRecovery = { elapsedMs: 0, reloadMs: 0, carry: 0 };
  wu1.dash = { target: 4, elapsed: 0.1, remaining: 0.3 };
  wu1.attackPausedByStun = true;
  wu1.volleyRandomState = 1;
  wu1.dashReentry = true;
  wu1.dashCharge = { target: 4, remainingMs: 500, carry: 0 };
  wu1.dashAttraction = 0.5;
  wu1.dashCooldown = 0.5;
  wu2.hp = 1399.5;
  cloneModernUnitEntity(wu1, 5, 4.5, 20.5, 0, false, false);
}

export function entityVisualHeight(e: Pick<Entity, "card" | "air">): number {
  if (!e.air) return 0.2;
  return flyingHeights[e.card as keyof typeof flyingHeights]?.flyingHeight ?? 2.2;
}
export function entityProjectileStartHeight(e: Pick<Entity, "card" | "air">): number | null {
  if (!e.air) return null;
  const flight = flyingHeights[e.card as keyof typeof flyingHeights];
  return flight ? flight.flyingHeight + flight.projectileStartZ : null;
}
export function projectileHitHeight(e?: Pick<Entity, "card" | "air" | "kind">): number {
  return e?.air ? entityVisualHeight(e) + 0.1 : e?.kind === "tower" ? 1.8 : 0.6;
}
export class Battle {
  readonly seed: number;
  readonly mode: Mode;
  readonly deck: CardId[];
  readonly enemyDeck: CardId[];
  readonly rulesFamily: "local" | "origin" = "origin";
  readonly rulesVersion: Replay["version"];
  pacing?: MatchPacing;
  /** Rules 31 world layout; snapshots also preserve older hosts' policy. */
  nativeTowerLayout?: true;
  /** Rules 34 formation/preview policy, also carried by authoritative snapshots. */
  nativeArmyFormation?: true;
  /** Rules 35 physical lane and parity orientation for ordinary groups. */
  nativeGroupFormation?: true;
  /** Rules 36 source column bounds for ordinary ground troop requests. */
  nativeGroundDeployment?: true;
  /** View-only X reflection for previews after a guest rotates the arena. */
  nativeArmyViewMirrored?: true;
  tick = 0;
  entities: Entity[] = [];
  projectiles: Projectile[] = [];
  areas: AreaEffect[] = [];
  events: BattleEvent[] = [];
  // Presentation IDs never consume simulation/entity IDs or the battle RNG.
  audioEvents: CombatAudioEvent[] = [];
  private nextAudioId = 1;
  private audioAttacks = new Map<number, number>();
  private audioProjectiles = new Map<number, AudioProfile>();
  actions: Action[] = [];
  players: Record<Team, PlayerState>;
  winner: Team | "draw" | null = null;
  reason = "";
  private randomState: number;
  private nextId = 1;
  private aiTimer = 2.5;
  private ai: boolean;
  private replayActions: Action[] | null;
  private readonly replayDuration?: number;
  private replayIndex = 0;
  // Reusable per-step indexes and scratch buffers (cleared after step()).
  private stepActive = false;
  private stepPositionsDirty = false;
  private stepHasBurrow = false;
  private stepHasScoreBias = false;
  private stepHasBuffed = false;
  private stepHasSummoner = false;
  private stepHasBandit = false;
  private stepHasSparky = false;
  private stepHasInferno = false;
  private stepHasTroops = false;
  private stepHasDeaths = false;
  private blueMaxRadius = 0;
  private redMaxRadius = 0;
  private blueMinX = Infinity;
  private blueMaxX = -Infinity;
  private blueMinY = Infinity;
  private blueMaxY = -Infinity;
  private redMinX = Infinity;
  private redMaxX = -Infinity;
  private redMinY = Infinity;
  private redMaxY = -Infinity;
  private idDirSlots = new Int32Array(256);
  private idDirStamp = new Int32Array(256);
  private idHashUsed = false;
  private idHashKeys = new Float64Array(256);
  private idHashSlots = new Int32Array(256);
  private idHashStamp = new Int32Array(256);
  private idHashGen = 0;
  private entityMeta: CardHotMeta[] = [];
  private blueEntities: Entity[] = [];
  private redEntities: Entity[] = [];
  private blueBuildings: Entity[] = [];
  private redBuildings: Entity[] = [];
  private blueTowers: Entity[] = [];
  private redTowers: Entity[] = [];
  private blueKing: Entity | undefined;
  private bluePrincess0: Entity | undefined;
  private bluePrincess1: Entity | undefined;
  private bluePrincessCount = 0;
  private redKing: Entity | undefined;
  private redPrincess0: Entity | undefined;
  private redPrincess1: Entity | undefined;
  private redPrincessCount = 0;
  private blueX = new Float64Array(64);
  private blueY = new Float64Array(64);
  private blueR = new Float64Array(64);
  private blueFlags = new Uint8Array(64);
  private blueMaskBuilt = false;
  private blueMaskWords = 0;
  private blueXMask = new Uint32Array(18 * 4);
  private blueYMask = new Uint32Array(32 * 4);
  private blueXOcc = new Uint32Array(4);
  private blueYOcc = new Uint32Array(4);
  private blueLiveMask = new Uint32Array(4);
  private blueLiveGroundMask = new Uint32Array(4);
  private blueCellX = new Int8Array(64);
  private blueCellY = new Int8Array(64);
  private redX = new Float64Array(64);
  private redY = new Float64Array(64);
  private redR = new Float64Array(64);
  private redFlags = new Uint8Array(64);
  private redMaskBuilt = false;
  private redMaskWords = 0;
  private redXMask = new Uint32Array(18 * 4);
  private redYMask = new Uint32Array(32 * 4);
  private redXOcc = new Uint32Array(4);
  private redYOcc = new Uint32Array(4);
  private redLiveMask = new Uint32Array(4);
  private redLiveGroundMask = new Uint32Array(4);
  private redCellX = new Int8Array(64);
  private redCellY = new Int8Array(64);
  private entityTeamSlot = new Int32Array(128);
  private sepUnits: Entity[] = [];
  private sepGround: Entity[] = [];
  private sepAir: Entity[] = [];
  private sepBldgX = new Float64Array(32);
  private sepBldgY = new Float64Array(32);
  private sepBldgR = new Float64Array(32);
  private sepX = new Float64Array(128);
  private sepY = new Float64Array(128);
  private sepR = new Float64Array(128);
  private sepXMask = new Uint32Array(18 * 4);
  private sepYMask = new Uint32Array(32 * 4);
  private sepXOcc = new Uint32Array(4);
  private sepYOcc = new Uint32Array(4);
  private sepCellX = new Int8Array(128);
  private sepCellY = new Int8Array(128);
  private readonly runThink?: (battle: Battle) => void;
  constructor(options: EngineOptions = {}) {
    this.runThink = options.think;
    const family = options.replay?.rulesFamily;
    if (family !== undefined && family !== "local" && family !== "origin")
      throw new Error("Unknown replay rules family.");
    if (family === "local") {
      const replay = options.replay!;
      if (!Number.isInteger(replay.version) || replay.version < 1 || replay.version > 5)
        throw new Error("Local replay rules support versions 1 through 5.");
      if ([...replay.deck, ...replay.enemyDeck, ...replay.actions.map((action) => action.card)]
        .some((card) => !LOCAL_REPLAY_CARDS.has(card)))
        throw new Error("Local replay contains a card outside its historical roster.");
    }
    const r = options.replay;
    if (r?.actions.some((action) => !isPlayableCard(action.card)))
      throw new Error("Replay contains an unplayable card.");
    this.rulesVersion = r?.version ?? 66;
    this.nativeTowerLayout = this.rulesVersion >= 31 ? true : undefined;
    this.nativeArmyFormation = this.rulesVersion >= 34 ? true : undefined;
    this.nativeGroupFormation = this.rulesVersion >= 35 ? true : undefined;
    this.nativeGroundDeployment = this.rulesVersion >= 36 ? true : undefined;
    this.seed = r?.seed ?? options.seed ?? Date.now() % 2147483647;
    this.randomState = this.seed || 1;
    this.mode = r?.mode ?? options.mode ?? "classic";
    const pacing = r ? r.pacing : options.pacing;
    if (!validMatchPacing(pacing, this.mode, this.rulesVersion))
      throw new Error("Archived match pacing requires Classic mode and rules 59 or later.");
    this.pacing = pacing;
    this.deck = [...(r?.deck ?? options.deck ?? STARTER_DECK)];
    this.enemyDeck = [
      ...(r?.enemyDeck ??
        options.enemyDeck ?? [
          "giant",
          "archers",
          "knight",
          "bomber",
          "minions",
          "fireball",
          "mini-pekka",
          "arrows",
        ]),
    ];
    this.validateDeck(this.deck);
    this.validateDeck(this.enemyDeck);
    this.ai = !r && (options.ai ?? true);
    this.replayActions = r?.actions ?? null;
    this.replayDuration = r?.duration;
    const player = (deck: CardId[]): PlayerState => {
      const shuffled = [...deck];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      return {
        elixir: 5,
        hand: shuffled.slice(0, 4),
        queue: shuffled.slice(4),
        crowns: 0,
      };
    };
    this.players = { blue: player(this.deck), red: player(this.enemyDeck) };
    for (const site of towerSites(this.nativeTowerLayout))
      this.makeTower(site.team, site.x, site.y, site.king, site.lane);
    if (r?.rulesFamily !== "local" && this.replayDuration === 0)
      this.applyReplayActions();
  }
  private validateDeck(deck: CardId[]) {
    if (
      deck.length !== 8 ||
      new Set(deck).size !== 8 ||
      deck.some((id) => !isPlayableCard(id))
    )
      throw new Error("A deck must contain eight unique valid cards.");
  }
  random() {
    this.randomState =
      (Math.imul(1664525, this.randomState) + 1013904223) >>> 0;
    return this.randomState / 4294967296;
  }
  get time() {
    return this.tick * STEP;
  }
  get phase() {
    const time = this.time;
    return !this.pacing && time >= TRIPLE_ELIXIR_AT
      ? "triple"
      : time >= REGULATION_SECONDS
        ? "overtime"
        : time >= DOUBLE_ELIXIR_AT
          ? "double"
          : "normal";
  }
  get multiplier() {
    const time = this.time;
    if (!this.pacing && time >= TRIPLE_ELIXIR_AT) return 3;
    return this.mode === "double" || time >= DOUBLE_ELIXIR_AT ? 2 : 1;
  }
  get remaining() {
    const time = this.time;
    const deadline = time >= REGULATION_SECONDS
      ? battleEndTime(this.pacing)
      : REGULATION_SECONDS;
    return Math.max(0, deadline - time);
  }
  private makeTower(
    team: Team,
    x: number,
    y: number,
    king: boolean,
    lane?: "left" | "right",
  ) {
    // The archived King and Princess have 2,400 and 1,400 base HP.
    // Princess HP already uses the roster's 2.18 tower scale (3,052 / 1,400).
    const rv = this.rulesVersion;
    const kingHp = rv >= 11 ? Math.round((2400 * 3052) / 1400) : 4824;
    const radius =
      rv >= 15
        ? collisionRadii.towers[king ? "king" : "princess"]
        : king
          ? 1.25
          : 1.05;
    const hp = king ? kingHp : 3052;
    const sightRange =
      rv >= 25 ? nativeSightRange({ card: "tower", king, radius }) : undefined;
    if (rv >= 64) {
      // Single pre-warmed monomorphic shape shared by all King and Princess towers.
      this.addEntity(
        createModernTowerEntity(
          this.nextId++,
          team,
          x,
          y,
          hp,
          radius,
          sightRange!,
          king,
          lane,
        ),
      );
      return;
    }
    this.addEntity({
      id: this.nextId++,
      team,
      x,
      y,
      card: "tower",
      kind: "tower",
      ...(rv >= 44 ? { nativeProjectileCrownDamage: true as const } : {}),
      ...(rv >= 45 ? { nativeAreaCrownDamage: true as const } : {}),
      ...(rv >= 46 ? { nativeBuffCrownDamage: true as const } : {}),
      hp,
      maxHp: hp,
      radius,
      ...(rv >= 24 ? { rangeRadiusFactor: NATIVE_RANGE_RADIUS_FACTOR } : {}),
      ...(rv >= 25 ? { sightRange } : {}),
      ...(rv >= 28 ? { nativeAttackClock: true as const } : {}),
      ...(rv >= 64 ? { nativeStunPause: true as const } : {}),
      ...(rv >= 38 && hasPendingRange("tower", king) ? { nativePendingRange: true as const } : {}),
      ...(rv >= 40 && hasProjectileMuzzle("tower", king) ? { nativeProjectileMuzzle: true as const } : {}),
      ...(rv >= 43 ? { nativeProjectileStep: true as const } : {}),
      ...(rv >= 29 ? { nativePrimaryScore: true as const } : {}),
      ...(rv >= 30 ? { nativePrimaryGeometry: true as const } : {}),
      ...(rv >= 32 ? { nativeDistantTargets: true as const, nativeLane: king ? 0 as const : lane === "left" ? 1 as const : 2 as const } : {}),
      air: false,
      damage: 109,
      range: king ? 7 : 7.5,
      cooldown: 0,
      interval: king ? 1 : 0.8,
      speed: 0,
      target: null,
      age: 0,
      deploy: 0,
      stun: 0,
      attack: 0,
      move: 0,
      king,
      lane,
      active: !king,
      spawnTimer: 0,
      ...(king && rv >= 4 ? { activation: 0 } : {}),
    });
  }
  canPlace(
    team: Team,
    id: CardId,
    x: number,
    y: number,
  ): { ok: boolean; reason: string } {
    if (this.winner) return { ok: false, reason: "The battle has ended." };
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      x < 0.5 ||
      x > 17.5 ||
      y < 0.7 ||
      y > 31.3
    )
      return { ok: false, reason: "Place your card inside the arena." };
    const resolved = this.cardForPlay(team, id);
    if (!resolved)
      return { ok: false, reason: "Play another card before Mirror." };
    id = resolved;
    if (!isPlayableCard(id))
      return { ok: false, reason: "Unknown card." };
    const c = CARD_MAP[id];
    if (c.kind === "spell") {
      if (id === "log" && (team === "blue" ? y < 17.5 : y > 14.5))
        return {
          ok: false,
          reason: "Deploy The Log on your side of the arena.",
        };
      return { ok: true, reason: "" };
    }
    const lane = x < 9 ? "left" : "right";
    const entities = this.entities;
    let enemyPrincess = false;
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (
        e.team !== team &&
        e.kind === "tower" &&
        !e.king &&
        e.lane === lane &&
        e.hp > 0
      ) {
        enemyPrincess = true;
        break;
      }
    }
    if (
      id !== "miner" &&
      ((team === "blue" && y < (enemyPrincess ? 17.8 : 11.5)) ||
        (team === "red" && y > (enemyPrincess ? 14.2 : 20.5)))
    )
      return { ok: false, reason: "Deploy troops on your side of the arena." };
    if (y > 14.5 && y < 17.5)
      return { ok: false, reason: "Troops cannot be deployed in the river." };
    const extra = c.kind === "building" ? 1.05 : 0.35;
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (e.hp > 0 && e.kind !== "troop" && distLt(e.x, e.y, x, y, e.radius + extra))
        return { ok: false, reason: "That space is occupied by a building." };
    }
    return { ok: true, reason: "" };
  }
  cardForPlay(team: Team, id: CardId): CardId | null {
    return id === "mirror" ? (this.players[team].lastPlayed ?? null) : id;
  }
  cardCost(team: Team, id: CardId): number | null {
    const resolved = this.cardForPlay(team, id);
    return resolved
      ? (resolved === "bomber" && this.rulesVersion < 6
          ? 2
          : CARD_MAP[resolved].cost) + (id === "mirror" ? mirror.surcharge : 0)
      : null;
  }
  play(
    team: Team,
    slot: number,
    x: number,
    y: number,
  ): { ok: boolean; reason: string } {
    const p = this.players[team];
    const played = p.hand[slot];
    if (!played) return { ok: false, reason: "Select a card." };
    const id = this.cardForPlay(team, played);
    const cost = this.cardCost(team, played);
    if (!id || cost === null)
      return { ok: false, reason: "Play another card before Mirror." };
    const c = CARD_MAP[id];
    if (p.elixir + 1e-6 < cost)
      return { ok: false, reason: `You need ${cost} elixir.` };
    const allowed = this.canPlace(team, played, x, y);
    if (!allowed.ok) return allowed;
    let teamTroops = 0;
    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (e.kind === "troop" && e.team === team && e.hp > 0) teamTroops++;
    }
    if (teamTroops > 160)
      return { ok: false, reason: "Too many troops on the field." };
    p.elixir -= cost;
    p.hand[slot] = p.queue.shift()!;
    p.queue.push(played);
    if (this.rulesVersion >= 5) p.lastPlayed = id;
    this.actions.push({ tick: this.tick, team, card: played, x, y });
    if (id !== "miner")
      this.emit(
        c.kind === "spell" ? "spell" : "deploy",
        team,
        x,
        y,
        id,
        played === "mirror" ? cost : undefined,
      );
    if (played === "mirror") this.emitAudio("cast", team, "mirror");
    this.emitAudio("cast", team, id);
    if (c.kind === "spell") {
      if (id === "goblin-barrel") {
        const origin = { x: 9, y: team === "blue" ? 30 : 2 };
        const duration = Math.max(
          STEP,
          dist(origin, { x, y }) / goblinBarrel.speed,
        );
        this.projectiles.push({
          id: this.nextId++,
          team,
          x: origin.x,
          y: origin.y,
          tx: x,
          ty: y,
          target: null,
          damage: 0,
          remaining: duration,
          duration,
          splash: 0,
          air: false,
          style: id,
          stun: 0,
          source: 0,
          flight: { ...origin },
          speed: goblinBarrel.speed,
          elapsed: 0,
          fromHeight: 2.4,
          toHeight: 0.25,
          arc: 6,
        });
        this.audioProjectiles.set(this.projectiles.at(-1)!.id, id);
        return { ok: true, reason: "" };
      }
      if (id === "log") {
        const ty = y + (team === "blue" ? -1 : 1) * log.launchMinimumDistance;
        const duration = log.launchMinimumDistance / log.launchSpeed;
        this.projectiles.push({
          id: this.nextId++,
          team,
          x,
          y,
          tx: x,
          ty,
          target: null,
          damage: c.damage,
          remaining: duration,
          duration,
          splash: 0,
          air: false,
          style: "log-launch",
          stun: 0,
          source: 0,
          flight: { x, y },
          speed: log.launchSpeed,
          elapsed: 0,
          fromHeight: 2.1,
          toHeight: 0.35,
          arc: 1.2,
        });
        return { ok: true, reason: "" };
      }
      if (
        id === "freeze" ||
        id === "poison" ||
        id === "heal" ||
        id === "rage" ||
        id === "lightning" ||
        id === "tornado" ||
        id === "graveyard" ||
        id === "clone"
      ) {
        const rules =
          id === "freeze"
            ? freeze
            : id === "poison"
              ? poison
              : id === "heal"
                ? heal
              : id === "rage"
                ? rage
                : id === "lightning"
                  ? lightning
                  : id === "tornado"
                    ? tornado
                    : id === "graveyard"
                      ? graveyard
                      : clone;
        const duration = id === "freeze" || id === "rage"
          ? leveledAreaDuration(id, this.rulesVersion)
          : rules.duration;
        this.areas.push({
          id: this.nextId++,
          team,
          card: id,
          x,
          y,
          radius: rules.radius,
          duration,
          remaining: duration,
          ...(id === "freeze" && this.rulesVersion >= 63
            ? { freezeOnCast: true }
            : {}),
          ...(id === "rage" && this.rulesVersion >= 60
            ? { rageAffectsStructures: true }
            : {}),
          ...(id === "lightning"
            ? { hitAt: lightning.strikeInterval, struck: [] }
            : id === "tornado"
              ? { hitAt: 0, damageAt: tornado.damageInterval }
              : id === "graveyard"
                ? {
                    hitAt: graveyard.spawnInitialDelay,
                    ...(this.rulesVersion >= 24
                      ? { spawnRandomState: areaRandomSeed(this.seed, this.nextId - 1) }
                      : {}),
                  }
                : {}),
        });
        if (id === "poison" || id === "heal" || id === "rage")
          this.emitAudio("impact", team, id);
        return { ok: true, reason: "" };
      }
      const {
        origin,
        speed,
        duration: flightDuration,
      } = directSpellFlight(id, team, { x, y });
      const modern = this.rulesVersion >= 2;
      const duration =
        id === "zap"
          ? 0.15
          : modern
            ? flightDuration
            : id === "arrows"
              ? 0.65
              : 0.9;
      // The archived custom first arrow deals the spell's full damage; its
      // fourteen companions are visual only. Older replays keep three hits.
      const waves = modern && id === "arrows" && this.rulesVersion < 16
        ? ARROWS_WAVES : 1;
      for (let wave = 0; wave < waves; wave++) {
        this.projectiles.push({
          id: this.nextId++,
          team,
          x: team === "blue" ? 9 : 9,
          y: team === "blue" ? 30 : 2,
          tx: x,
          ty: y,
          target: null,
          damage: c.damage / waves,
          remaining: duration,
          duration,
          splash: id === "arrows" && this.rulesVersion < 6 ? 3.6 : c.radius!,
          air: true,
          style: id,
          stun: c.stun ?? 0,
          source: 0,
          ...(modern
            ? {
                flight: id === "zap" ? { x, y } : { ...origin },
                speed: id === "zap" ? undefined : speed,
                homing: false,
                elapsed: 0,
                delay: id === "arrows" && this.rulesVersion >= 16
                  ? undefined : wave * ARROWS_WAVE_GAP,
                fromHeight: id === "zap" ? 7 : 2.4,
                toHeight: 0.2,
                arc: id === "arrows" ? 9 : id === "zap" ? 0 : 6,
                knockback:
                  id === "rocket"
                    ? rocket.knockback
                    : id === "fireball"
                      ? FIREBALL_KNOCKBACK
                      : 0,
                ...(id === "rocket"
                  ? { towerDamageFraction: rocket.crownTowerDamageFraction }
                  : this.rulesVersion >= 12 &&
                    (id === "fireball" || id === "arrows" || id === "zap")
                    ? { towerDamageFraction: 0.4 }
                    : {}),
              }
            : {}),
        });
        this.audioProjectiles.set(this.projectiles.at(-1)!.id, id);
      }
    } else if (id === "miner") {
      const origin = { x: 9, y: team === "blue" ? 29 : 3 };
      const duration = Math.max(STEP, dist(origin, { x, y }) / miner.travelSpeed);
      this.projectiles.push({
        id: this.nextId++, team, x: origin.x, y: origin.y, tx: x, ty: y,
        target: null, damage: 0, remaining: duration, duration,
        splash: 0, air: false, style: "miner-travel", stun: 0, source: 0,
        flight: { ...origin }, speed: miner.travelSpeed, elapsed: 0,
      });
      this.emit("spell", team, origin.x, origin.y, "miner", 0, { effect: "miner-travel" });
    } else {
      const unitId: CardId =
        id === "minion-horde"
          ? "minions"
          : id === "three-musketeers"
            ? "musketeer"
            : id;
      const positions = deploymentPositions(
        id,
        { x, y },
        team,
        this.rulesVersion < 6
          ? id === "goblins" ? 4 : id === "skeletons" ? 3 : undefined
          : undefined,
        this.rulesVersion,
        undefined,
        this.nativeGroundDeployment ? deploymentYBounds(id, this.entities, team, x) : undefined,
      );
      for (const [index, point] of positions.entries())
        this.spawn(
          id === "goblin-gang"
            ? goblinGangCharacter(index, this.rulesVersion)
            : unitId,
          team,
          point.x,
          point.y,
          true,
          deploymentTime(id, this.rulesVersion),
          this.rulesVersion >= 18 ? deploymentVisualDelay(id, index, positions.length, this.rulesVersion) : 0,
          x,
        );
    }
    return { ok: true, reason: "" };
  }
  private spawnChild(parent: Entity, id: CardId, x: number, y: number, audio: boolean, deploy: number) {
    this.spawn(id, parent.team, x, y, audio, deploy, 0, undefined,
      this.rulesVersion >= 61 && parent.clone === true);
  }
  private spawn(id: CardId, team: Team, x: number, y: number, audio = true, deploy = 1, visualDelay = 0, laneHintX?: number, cloned = false) {
    const rv = this.rulesVersion;
    const c = CARD_MAP[id];
    const entityId = this.nextId++;
    const kind = c.kind === "building" ? "building" : "troop";
    if (rv >= 64) {
      // Single pre-warmed monomorphic V8 shape shared by every troop and building in current rules,
      // keeping exact JSON key insertion order and omitting targetScoreBias/nativeDistantMirrored.
      const meta = CARD_META[id];
      const hp = cloned ? 1 : c.hp;
      const shield = cloned ? Math.min(1, meta.baseShield) : meta.baseShield;
      this.addEntity(
        createModernUnitEntity(
          entityId,
          id,
          team,
          x,
          y,
          kind,
          hp,
          shield,
          cloned,
          meta,
          c,
          deploy,
          visualDelay,
          laneHintX,
        ),
      );
      if (audio)
        this.emitAudio("spawn", team, id, entityId, undefined, { x, y });
      return;
    }
    const stats = rv < 7 ? LEGACY_CARD_STATS[id] ?? c : c;
    const legacyBuilding = rv < 8 ? LEGACY_BUILDING_STATS[id] : undefined;
    const legacyVitals = rv < 9 ? LEGACY_CARD_VITALS[id] : undefined;
    const legacyBalloon = rv < 10 && id === "balloon"
      ? LEGACY_BALLOON_STATS : undefined;
    const hp = cloned ? 1 : legacyVitals?.hp ?? c.hp;
    const initialSummon = rv >= 21 ? summonProfile(id) : undefined;
    const baseShield = cardShieldHitpoints(id);
    const shield = cloned ? Math.min(1, baseShield) : baseShield;
    const legacyRadius = c.kind === "building" ? 0.8 :
      hp > 3000 ? 0.55 : c.count > 2 ? 0.25 : 0.37;
    const radius = rv >= 15
      ? (collisionRadii.cards as Record<string, number>)[id]
      : legacyRadius;
    const lostAttack = rv >= 39 ? targetLossMode({ card: id }) : undefined;
    const spawnTimer =
      initialSummon?.start ??
      (id === "night-witch"
        ? nightWitch.spawn.pause
        : id === "elixir-collector"
          ? elixirCollector.generateInterval
          : id === "goblin-hut"
            ? goblinHut.spawnPause
            : id === "tombstone"
              ? tombstone.spawnPause
              : id === "furnace"
                ? furnace.spawnPause
                : id === "barbarian-hut"
                  ? barbarianHut.spawnPause
                  : 4);
    {
      this.addEntity({
        id: entityId,
        team,
        x,
        y,
        card: id,
        kind,
        hp,
        maxHp: hp,
        ...(shield ? { shield, maxShield: shield } : {}),
        ...(cloned ? { clone: true } : {}),
        radius,
        ...(rv >= 24 ? { rangeRadiusFactor: NATIVE_RANGE_RADIUS_FACTOR } : {}),
        ...(rv >= 25 ? { sightRange: nativeSightRange({ card: id, radius }) } : {}),
        ...(rv >= 26 && id === "mortar" ? { minimumRange: mortar.minimumRange } : {}),
        ...(rv >= 27 && id === "electro-wizard" ? { nativeExtraTargets: true as const } : {}),
        ...(rv >= 38 && hasPendingRange(id) ? { nativePendingRange: true as const } : {}),
        ...(rv >= 40 && hasProjectileMuzzle(id) ? { nativeProjectileMuzzle: true as const } : {}),
        ...(rv >= 41 && hasProjectileVolley(id) ? { nativeProjectileVolley: true as const } : {}),
        ...(rv >= 42 && hasProjectileRange(id) ? { nativeProjectileRange: true as const } : {}),
        ...(rv >= 43 ? { nativeProjectileStep: true as const } : {}),
        ...(lostAttack ? { nativeLostAttack: lostAttack } : {}),
        ...(rv >= 47 && id === "tesla" ? { nativeRetainedPoison: true as const } : {}),
        ...(rv >= 48 && id === "bandit" ? { nativeBanditDash: true as const } : {}),
        ...(rv >= 49 && id === "bandit" ? { nativeBanditGoal: true as const } : {}),
        ...(rv >= 50 && id === "bandit" ? { nativeBanditStartup: true as const } : {}),
        ...(rv >= 51 && id === "bandit" ? { nativeBanditReentry: true as const } : {}),
        ...(rv >= 52 && id === "bandit" ? { nativeBanditRecovery: true as const } : {}),
        ...(rv >= 53 && id === "bandit" ? { nativeBanditCadence: true as const } : {}),
        ...(rv >= 54 && id === "bandit" ? { nativeBanditTransitions: true as const } : {}),
        ...(rv >= 55 && id === "bandit" ? { nativeBanditOrdinary: true as const } : {}),
        ...(rv >= 56 && id === "bandit" ? { nativeBanditTargetReset: true as const } : {}),
        ...(rv >= 28 ? { nativeAttackClock: true as const } : {}),
        ...(rv >= 64 && hasOrdinaryStunPause(id) ? { nativeStunPause: true as const } : {}),
        ...(rv >= 29 ? { nativePrimaryScore: true as const } : {}),
        ...(rv >= 30 ? { nativePrimaryGeometry: true as const } : {}),
        ...(rv >= 32 ? { nativeDistantTargets: true as const, nativeLane: spawnLane(x, laneHintX) } : {}),
        air: !!c.air,
        damage: legacyBalloon?.damage ?? legacyVitals?.damage ?? c.damage,
        range: legacyBalloon?.range ?? stats.range,
        cooldown: id === "sparky" ? initialSparkyCooldown(deploy) : 0.4,
        interval: legacyBalloon?.interval ?? legacyBuilding?.interval ?? stats.interval,
        speed: id === "balloon" && rv < 13
          ? LEGACY_CARD_STATS.balloon!.speed : stats.speed,
        target: null,
        age: 0,
        deploy,
        ...(visualDelay > 0 ? { deployVisualDelay: visualDelay } : {}),
        stun: 0,
        attack: 0,
        ...(id === "sparky" ? { sparkyCharge: 0 } : {}),
        ...(id === "sparky" && rv >= 37 ? { nativeSparkyPreload: true as const } : {}),
        move: 0,
        ...(rv >= 17 && Number.isFinite(chargeRange(id))
          ? { chargeDistance: 0 } : {}),
        active: true,
        lifetime: legacyBuilding?.lifetime ?? c.lifetime,
        ...(initialSummon ? { spawnIndex: 0 } : {}),
        spawnTimer,
        ...(id === "tesla" && rv >= 3
          ? { burrow: { exposure: 0, idle: 0, phase: "hidden" as const } }
          : {}),
      });
    }
    if (audio)
      this.emitAudio("spawn", team, id, entityId, undefined, { x, y });
  }
  private emit(
    type: BattleEvent["type"],
    team: Team,
    x: number,
    y: number,
    card?: CardId | "tower",
    value?: number,
    details?: Pick<
      BattleEvent,
      "origin" | "height" | "effect" | "arrowVolley"
    >,
  ) {
    const event: BattleEvent = {
      id: this.nextId++,
      time: this.time,
      type,
      team,
      x,
      y,
      card,
      value,
    };
    if (details) {
      if (details.origin !== undefined) event.origin = details.origin;
      if (details.height !== undefined) event.height = details.height;
      if (details.effect !== undefined) event.effect = details.effect;
      if (details.arrowVolley !== undefined)
        event.arrowVolley = details.arrowVolley;
    }
    this.events.push(event);
    if (!this.stepActive && this.events.length > 160) trimHead(this.events, 160);
  }
  private growBlueBuffers(minSize: number) {
    let cap = this.blueX.length;
    while (cap < minSize) cap *= 2;
    const nx = new Float64Array(cap),
      ny = new Float64Array(cap),
      nr = new Float64Array(cap),
      nf = new Uint8Array(cap),
      ncx = new Int8Array(cap),
      ncy = new Int8Array(cap);
    nx.set(this.blueX);
    ny.set(this.blueY);
    nr.set(this.blueR);
    nf.set(this.blueFlags);
    ncx.set(this.blueCellX);
    ncy.set(this.blueCellY);
    this.blueX = nx;
    this.blueY = ny;
    this.blueR = nr;
    this.blueFlags = nf;
    this.blueCellX = ncx;
    this.blueCellY = ncy;
  }
  private growRedBuffers(minSize: number) {
    let cap = this.redX.length;
    while (cap < minSize) cap *= 2;
    const nx = new Float64Array(cap),
      ny = new Float64Array(cap),
      nr = new Float64Array(cap),
      nf = new Uint8Array(cap),
      ncx = new Int8Array(cap),
      ncy = new Int8Array(cap);
    nx.set(this.redX);
    ny.set(this.redY);
    nr.set(this.redR);
    nf.set(this.redFlags);
    ncx.set(this.redCellX);
    ncy.set(this.redCellY);
    this.redX = nx;
    this.redY = ny;
    this.redR = nr;
    this.redFlags = nf;
    this.redCellX = ncx;
    this.redCellY = ncy;
  }
  private ensureDirectId(id: number) {
    let cap = this.idDirSlots.length;
    while (cap <= id) cap *= 2;
    if (cap > DIRECT_ID_MAX) cap = DIRECT_ID_MAX;
    const nextSlots = new Int32Array(cap);
    const nextStamp = new Int32Array(cap);
    nextSlots.set(this.idDirSlots);
    nextStamp.set(this.idDirStamp);
    this.idDirSlots = nextSlots;
    this.idDirStamp = nextStamp;
  }
  private ensureIdHash(minCount: number, rehashExisting: boolean) {
    if (minCount * 2 < this.idHashKeys.length) return;
    let cap = this.idHashKeys.length;
    while (minCount * 2 >= cap) cap *= 2;
    this.idHashKeys = new Float64Array(cap);
    this.idHashSlots = new Int32Array(cap);
    this.idHashStamp = new Int32Array(cap);
    this.idHashGen = 1;
    this.idDirStamp.fill(0);
    if (rehashExisting) {
      const entities = this.entities;
      const limit = entities.length - 1;
      for (let i = 0; i < limit; i++) this.insertIdIndex(entities[i].id, i);
    }
  }
  private insertIdIndex(id: number, entityIdx: number) {
    if ((id >>> 0) < DIRECT_ID_MAX && (id | 0) === id) {
      if (id >= this.idDirSlots.length) this.ensureDirectId(id);
      this.idDirSlots[id] = entityIdx;
      this.idDirStamp[id] = this.idHashGen;
      return;
    }
    this.idHashUsed = true;
    this.insertIdHash(id, entityIdx);
  }
  private insertIdHash(id: number, entityIdx: number) {
    const keys = this.idHashKeys;
    const slots = this.idHashSlots;
    const stamp = this.idHashStamp;
    const gen = this.idHashGen;
    const mask = keys.length - 1;
    let h = (id ^ (id >>> 8)) & mask;
    while (stamp[h] === gen) {
      if (keys[h] === id) {
        slots[h] = entityIdx;
        return;
      }
      h = (h + 1) & mask;
    }
    keys[h] = id;
    slots[h] = entityIdx;
    stamp[h] = gen;
  }
  private buildTeamMask(isBlue: boolean) {
    if (isBlue) {
      const len = this.blueEntities.length;
      const words = (len + 31) >>> 5;
      const xMaskSize = words * 18;
      const yMaskSize = words << 5;
      if (this.blueXMask.length < xMaskSize) {
        this.blueXMask = new Uint32Array(xMaskSize);
        this.blueYMask = new Uint32Array(yMaskSize);
      } else {
        this.blueXMask.fill(0, 0, xMaskSize);
        this.blueYMask.fill(0, 0, yMaskSize);
      }
      if (this.blueLiveMask.length < words) {
        this.blueLiveMask = new Uint32Array(words);
        this.blueLiveGroundMask = new Uint32Array(words);
        this.blueXOcc = new Uint32Array(words);
        this.blueYOcc = new Uint32Array(words);
      } else {
        this.blueLiveMask.fill(0, 0, words);
        this.blueLiveGroundMask.fill(0, 0, words);
        this.blueXOcc.fill(0, 0, words);
        this.blueYOcc.fill(0, 0, words);
      }
      const xs = this.blueX,
        ys = this.blueY,
        flags = this.blueFlags,
        xm = this.blueXMask,
        ym = this.blueYMask,
        xo = this.blueXOcc,
        yo = this.blueYOcc,
        lm = this.blueLiveMask,
        lgm = this.blueLiveGroundMask,
        cellX = this.blueCellX,
        cellY = this.blueCellY;
      for (let i = 0; i < len; i++) {
        const x = xs[i],
          y = ys[i];
        const cx = x < 0 ? 0 : x >= 18 ? 17 : x | 0;
        const cy = y < 0 ? 0 : y >= 32 ? 31 : y | 0;
        cellX[i] = cx;
        cellY[i] = cy;
        const w = i >>> 5;
        const bit = 1 << (i & 31);
        xm[w * 18 + cx] |= bit;
        ym[(w << 5) + cy] |= bit;
        xo[w] |= 1 << cx;
        yo[w] |= 1 << cy;
        const f = flags[i];
        if ((f & 4) === 0) {
          lm[w] |= bit;
          if ((f & 1) === 0) lgm[w] |= bit;
        }
      }
      this.blueMaskWords = words;
      this.blueMaskBuilt = true;
    } else {
      const len = this.redEntities.length;
      const words = (len + 31) >>> 5;
      const xMaskSize = words * 18;
      const yMaskSize = words << 5;
      if (this.redXMask.length < xMaskSize) {
        this.redXMask = new Uint32Array(xMaskSize);
        this.redYMask = new Uint32Array(yMaskSize);
      } else {
        this.redXMask.fill(0, 0, xMaskSize);
        this.redYMask.fill(0, 0, yMaskSize);
      }
      if (this.redLiveMask.length < words) {
        this.redLiveMask = new Uint32Array(words);
        this.redLiveGroundMask = new Uint32Array(words);
        this.redXOcc = new Uint32Array(words);
        this.redYOcc = new Uint32Array(words);
      } else {
        this.redLiveMask.fill(0, 0, words);
        this.redLiveGroundMask.fill(0, 0, words);
        this.redXOcc.fill(0, 0, words);
        this.redYOcc.fill(0, 0, words);
      }
      const xs = this.redX,
        ys = this.redY,
        flags = this.redFlags,
        xm = this.redXMask,
        ym = this.redYMask,
        xo = this.redXOcc,
        yo = this.redYOcc,
        lm = this.redLiveMask,
        lgm = this.redLiveGroundMask,
        cellX = this.redCellX,
        cellY = this.redCellY;
      for (let i = 0; i < len; i++) {
        const x = xs[i],
          y = ys[i];
        const cx = x < 0 ? 0 : x >= 18 ? 17 : x | 0;
        const cy = y < 0 ? 0 : y >= 32 ? 31 : y | 0;
        cellX[i] = cx;
        cellY[i] = cy;
        const w = i >>> 5;
        const bit = 1 << (i & 31);
        xm[w * 18 + cx] |= bit;
        ym[(w << 5) + cy] |= bit;
        xo[w] |= 1 << cx;
        yo[w] |= 1 << cy;
        const f = flags[i];
        if ((f & 4) === 0) {
          lm[w] |= bit;
          if ((f & 1) === 0) lgm[w] |= bit;
        }
      }
      this.redMaskWords = words;
      this.redMaskBuilt = true;
    }
  }
  private markStepEntityDead(e: Entity) {
    this.stepHasDeaths = true;
    if (!this.stepActive) return;
    const id = e.id;
    let entityIdx = -1;
    if ((id >>> 0) < this.idDirSlots.length && (id | 0) === id) {
      if (this.idDirStamp[id] === this.idHashGen) entityIdx = this.idDirSlots[id];
    } else if (this.idHashUsed) {
      const keys = this.idHashKeys;
      const stamp = this.idHashStamp;
      const gen = this.idHashGen;
      const mask = keys.length - 1;
      let h = (id ^ (id >>> 8)) & mask;
      while (stamp[h] === gen) {
        if (keys[h] === id) {
          entityIdx = this.idHashSlots[h];
          break;
        }
        h = (h + 1) & mask;
      }
    }
    if (entityIdx < 0) return;
    const slot = this.entityTeamSlot[entityIdx];
    const isBlue = e.team === "blue";
    if (isBlue) {
      this.blueFlags[slot] |= 4;
      if (!this.blueMaskBuilt) return;
      const w = slot >>> 5;
      if (w < this.blueMaskWords) {
        const invBit = ~(1 << (slot & 31));
        this.blueLiveMask[w] &= invBit;
        this.blueLiveGroundMask[w] &= invBit;
      }
    } else {
      this.redFlags[slot] |= 4;
      if (!this.redMaskBuilt) return;
      const w = slot >>> 5;
      if (w < this.redMaskWords) {
        const invBit = ~(1 << (slot & 31));
        this.redLiveMask[w] &= invBit;
        this.redLiveGroundMask[w] &= invBit;
      }
    }
  }
  private addEntity(entity: Entity) {
    const entityIdx = this.entities.length;
    this.entities.push(entity);
    if (!this.stepActive) return;
    if (entityIdx >= this.entityTeamSlot.length) {
      const next = new Int32Array(this.entityTeamSlot.length * 2);
      next.set(this.entityTeamSlot);
      this.entityTeamSlot = next;
    }
    this.ensureIdHash(entityIdx + 1, true);
    this.insertIdIndex(entity.id, entityIdx);
    const meta =
      entity.kind === "tower"
        ? entity.king
          ? KING_PROFILE_META
          : PRINCESS_PROFILE_META
        : CARD_META[entity.card];
    this.entityMeta[entityIdx] = meta;
    const cf = meta ? meta.flags : 0;
    if (entity.burrow !== undefined || (cf & CF_TESLA) !== 0)
      this.stepHasBurrow = true;
    if (entity.targetScoreBias !== undefined) this.stepHasScoreBias = true;
    if (!this.stepHasBuffed && (entity.rage || entity.slow || entity.heal || entity.poison))
      this.stepHasBuffed = true;
    if ((cf & CF_SUMMONER) !== 0) this.stepHasSummoner = true;
    if ((cf & CF_BANDIT) !== 0) this.stepHasBandit = true;
    if ((cf & CF_SPARKY) !== 0) this.stepHasSparky = true;
    if ((cf & CF_INFERNO) !== 0) this.stepHasInferno = true;
    if (entity.kind === "troop") this.stepHasTroops = true;
    if (entity.hp <= 0) this.stepHasDeaths = true;
    const flags =
      (entity.air ? 1 : 0) |
      (entity.kind === "tower" ? 2 : 0) |
      (entity.hp <= 0 ? 4 : 0);
    if (entity.team === "blue") {
      const slot = this.blueEntities.length;
      if (slot >= this.blueX.length) this.growBlueBuffers(slot + 1);
      this.blueEntities.push(entity);
      this.blueX[slot] = entity.x;
      this.blueY[slot] = entity.y;
      this.blueR[slot] = entity.radius;
      this.blueFlags[slot] = flags;
      this.entityTeamSlot[entityIdx] = slot;
      if (entity.radius > this.blueMaxRadius) this.blueMaxRadius = entity.radius;
      if (entity.hp > 0) {
        if (entity.x < this.blueMinX) this.blueMinX = entity.x;
        if (entity.x > this.blueMaxX) this.blueMaxX = entity.x;
        if (entity.y < this.blueMinY) this.blueMinY = entity.y;
        if (entity.y > this.blueMaxY) this.blueMaxY = entity.y;
      }
      if (this.blueMaskBuilt) {
        const w = slot >>> 5;
        if (w < this.blueMaskWords) {
          const cx = entity.x < 0 ? 0 : entity.x >= 18 ? 17 : entity.x | 0;
          const cy = entity.y < 0 ? 0 : entity.y >= 32 ? 31 : entity.y | 0;
          this.blueCellX[slot] = cx;
          this.blueCellY[slot] = cy;
          const bit = 1 << (slot & 31);
          this.blueXMask[w * 18 + cx] |= bit;
          this.blueYMask[(w << 5) + cy] |= bit;
          this.blueXOcc[w] |= 1 << cx;
          this.blueYOcc[w] |= 1 << cy;
          if (entity.hp > 0) {
            this.blueLiveMask[w] |= bit;
            if ((flags & 1) === 0) this.blueLiveGroundMask[w] |= bit;
          }
        } else {
          this.blueMaskBuilt = false;
        }
      }
      if (entity.kind !== "troop") {
        this.blueBuildings.push(entity);
        if (entity.kind === "tower") {
          this.blueTowers.push(entity);
          if (entity.king) {
            if (!this.blueKing) this.blueKing = entity;
          } else if (entity.hp > 0) {
            if (this.bluePrincessCount === 0) this.bluePrincess0 = entity;
            else if (this.bluePrincessCount === 1) this.bluePrincess1 = entity;
            this.bluePrincessCount++;
          }
        }
      }
    } else {
      const slot = this.redEntities.length;
      if (slot >= this.redX.length) this.growRedBuffers(slot + 1);
      this.redEntities.push(entity);
      this.redX[slot] = entity.x;
      this.redY[slot] = entity.y;
      this.redR[slot] = entity.radius;
      this.redFlags[slot] = flags;
      this.entityTeamSlot[entityIdx] = slot;
      if (entity.radius > this.redMaxRadius) this.redMaxRadius = entity.radius;
      if (entity.hp > 0) {
        if (entity.x < this.redMinX) this.redMinX = entity.x;
        if (entity.x > this.redMaxX) this.redMaxX = entity.x;
        if (entity.y < this.redMinY) this.redMinY = entity.y;
        if (entity.y > this.redMaxY) this.redMaxY = entity.y;
      }
      if (this.redMaskBuilt) {
        const w = slot >>> 5;
        if (w < this.redMaskWords) {
          const cx = entity.x < 0 ? 0 : entity.x >= 18 ? 17 : entity.x | 0;
          const cy = entity.y < 0 ? 0 : entity.y >= 32 ? 31 : entity.y | 0;
          this.redCellX[slot] = cx;
          this.redCellY[slot] = cy;
          const bit = 1 << (slot & 31);
          this.redXMask[w * 18 + cx] |= bit;
          this.redYMask[(w << 5) + cy] |= bit;
          this.redXOcc[w] |= 1 << cx;
          this.redYOcc[w] |= 1 << cy;
          if (entity.hp > 0) {
            this.redLiveMask[w] |= bit;
            if ((flags & 1) === 0) this.redLiveGroundMask[w] |= bit;
          }
        } else {
          this.redMaskBuilt = false;
        }
      }
      if (entity.kind !== "troop") {
        this.redBuildings.push(entity);
        if (entity.kind === "tower") {
          this.redTowers.push(entity);
          if (entity.king) {
            if (!this.redKing) this.redKing = entity;
          } else if (entity.hp > 0) {
            if (this.redPrincessCount === 0) this.redPrincess0 = entity;
            else if (this.redPrincessCount === 1) this.redPrincess1 = entity;
            this.redPrincessCount++;
          }
        }
      }
    }
  }
  private syncStepPosition(entity: Entity, entityIdx: number) {
    if (!this.stepActive) return;
    const slot = this.entityTeamSlot[entityIdx];
    const ex = entity.x,
      ey = entity.y;
    if (entity.team === "blue") {
      this.blueX[slot] = ex;
      this.blueY[slot] = ey;
      if (ex < this.blueMinX) this.blueMinX = ex;
      if (ex > this.blueMaxX) this.blueMaxX = ex;
      if (ey < this.blueMinY) this.blueMinY = ey;
      if (ey > this.blueMaxY) this.blueMaxY = ey;
      if (this.blueMaskBuilt) {
        const cx = ex < 0 ? 0 : ex >= 18 ? 17 : ex | 0;
        const ocx = this.blueCellX[slot];
        if (cx !== ocx) {
          const w = slot >>> 5;
          const bit = 1 << (slot & 31);
          const xOff = w * 18;
          if ((this.blueXMask[xOff + ocx] ^= bit) === 0)
            this.blueXOcc[w] ^= 1 << ocx;
          this.blueXMask[xOff + cx] |= bit;
          this.blueXOcc[w] |= 1 << cx;
          this.blueCellX[slot] = cx;
        }
        const cy = ey < 0 ? 0 : ey >= 32 ? 31 : ey | 0;
        const ocy = this.blueCellY[slot];
        if (cy !== ocy) {
          const w = slot >>> 5;
          const bit = 1 << (slot & 31);
          const yOff = w << 5;
          if ((this.blueYMask[yOff + ocy] ^= bit) === 0)
            this.blueYOcc[w] ^= 1 << ocy;
          this.blueYMask[yOff + cy] |= bit;
          this.blueYOcc[w] |= 1 << cy;
          this.blueCellY[slot] = cy;
        }
      }
    } else {
      this.redX[slot] = ex;
      this.redY[slot] = ey;
      if (ex < this.redMinX) this.redMinX = ex;
      if (ex > this.redMaxX) this.redMaxX = ex;
      if (ey < this.redMinY) this.redMinY = ey;
      if (ey > this.redMaxY) this.redMaxY = ey;
      if (this.redMaskBuilt) {
        const cx = ex < 0 ? 0 : ex >= 18 ? 17 : ex | 0;
        const ocx = this.redCellX[slot];
        if (cx !== ocx) {
          const w = slot >>> 5;
          const bit = 1 << (slot & 31);
          const xOff = w * 18;
          if ((this.redXMask[xOff + ocx] ^= bit) === 0)
            this.redXOcc[w] ^= 1 << ocx;
          this.redXMask[xOff + cx] |= bit;
          this.redXOcc[w] |= 1 << cx;
          this.redCellX[slot] = cx;
        }
        const cy = ey < 0 ? 0 : ey >= 32 ? 31 : ey | 0;
        const ocy = this.redCellY[slot];
        if (cy !== ocy) {
          const w = slot >>> 5;
          const bit = 1 << (slot & 31);
          const yOff = w << 5;
          if ((this.redYMask[yOff + ocy] ^= bit) === 0)
            this.redYOcc[w] ^= 1 << ocy;
          this.redYMask[yOff + cy] |= bit;
          this.redYOcc[w] |= 1 << cy;
          this.redCellY[slot] = cy;
        }
      }
    }
  }
  private findEntity(id: number | null | undefined): Entity | undefined {
    if (id === null || id === undefined) return undefined;
    if (this.stepActive) {
      const dirSlots = this.idDirSlots;
      if ((id >>> 0) < dirSlots.length && (id | 0) === id)
        return this.idDirStamp[id] === this.idHashGen
          ? this.entities[dirSlots[id]]
          : undefined;
      if (!this.idHashUsed) return undefined;
      const keys = this.idHashKeys;
      const stamp = this.idHashStamp;
      const gen = this.idHashGen;
      const mask = keys.length - 1;
      let h = (id ^ (id >>> 8)) & mask;
      while (stamp[h] === gen) {
        if (keys[h] === id) return this.entities[this.idHashSlots[h]];
        h = (h + 1) & mask;
      }
      return undefined;
    }
    const entities = this.entities;
    for (let i = 0; i < entities.length; i++)
      if (entities[i].id === id) return entities[i];
    return undefined;
  }
  private beginStepIndex() {
    this.stepActive = true;
    this.stepPositionsDirty = false;
    this.blueMaskBuilt = false;
    this.redMaskBuilt = false;
    this.idHashUsed = false;
    const entities = this.entities;
    const len = entities.length;
    if (len > this.entityTeamSlot.length) {
      let cap = this.entityTeamSlot.length;
      while (cap < len) cap *= 2;
      this.entityTeamSlot = new Int32Array(cap);
    }
    if (len > this.blueX.length) this.growBlueBuffers(len);
    if (len > this.redX.length) this.growRedBuffers(len);
    if (++this.idHashGen === 0x7fffffff) {
      this.idDirStamp.fill(0);
      this.idHashStamp.fill(0);
      this.idHashGen = 1;
    }
    let hasBurrow = false;
    let hasScoreBias = false;
    let hasBuffed = this.areas.length > 0;
    let hasDeaths = false;
    let stepFlags = 0;
    let blueMaxR = 0;
    let redMaxR = 0;
    let blueMinX = Infinity,
      blueMaxX = -Infinity,
      blueMinY = Infinity,
      blueMaxY = -Infinity;
    let redMinX = Infinity,
      redMaxX = -Infinity,
      redMinY = Infinity,
      redMaxY = -Infinity;
    const blueEntities = this.blueEntities;
    const redEntities = this.redEntities;
    const blueBuildings = this.blueBuildings;
    const redBuildings = this.redBuildings;
    const blueTowers = this.blueTowers;
    const redTowers = this.redTowers;
    const entityMeta = this.entityMeta;
    let blueCount = 0;
    let redCount = 0;
    let blueBldgCount = 0;
    let redBldgCount = 0;
    let blueTowerCount = 0;
    let redTowerCount = 0;
    let blueKing: Entity | undefined;
    let bluePrincess0: Entity | undefined;
    let bluePrincess1: Entity | undefined;
    let bluePrincessCount = 0;
    let redKing: Entity | undefined;
    let redPrincess0: Entity | undefined;
    let redPrincess1: Entity | undefined;
    let redPrincessCount = 0;
    const blueX = this.blueX;
    const blueY = this.blueY;
    const blueR = this.blueR;
    const blueFlags = this.blueFlags;
    const redX = this.redX;
    const redY = this.redY;
    const redR = this.redR;
    const redFlags = this.redFlags;
    let dirSlots = this.idDirSlots;
    let dirStamp = this.idDirStamp;
    let dirCap = dirSlots.length;
    const gen = this.idHashGen;
    const teamSlot = this.entityTeamSlot;
    for (let i = 0; i < len; i++) {
      const entity = entities[i];
      const id = entity.id;
      if ((id >>> 0) < dirCap && (id | 0) === id) {
        dirSlots[id] = i;
        dirStamp[id] = gen;
      } else if ((id >>> 0) < DIRECT_ID_MAX && (id | 0) === id) {
        this.ensureDirectId(id);
        dirSlots = this.idDirSlots;
        dirStamp = this.idDirStamp;
        dirCap = dirSlots.length;
        dirSlots[id] = i;
        dirStamp[id] = gen;
      } else {
        if (!this.idHashUsed) {
          this.ensureIdHash(len, false);
          this.idHashUsed = true;
        }
        this.insertIdHash(id, i);
      }
      const kind = entity.kind;
      if (kind !== "tower") {
        const meta = CARD_META[entity.card];
        entityMeta[i] = meta;
        if (meta) stepFlags |= meta.flags;
        if (kind === "troop") stepFlags |= STEP_HAS_TROOPS;
        if (entity.burrow !== undefined) hasBurrow = true;
        if (entity.targetScoreBias !== undefined) hasScoreBias = true;
      } else {
        entityMeta[i] = entity.king ? KING_PROFILE_META : PRINCESS_PROFILE_META;
      }
      if (!hasBuffed && (entity.rage || entity.slow || entity.heal || entity.poison))
        hasBuffed = true;
      const alive = entity.hp > 0;
      if (!alive) hasDeaths = true;
      const flags =
        (entity.air ? 1 : 0) | (kind === "tower" ? 2 : 0) | (alive ? 0 : 4);
      const ex = entity.x;
      const ey = entity.y;
      const r = entity.radius;
      if (entity.team === "blue") {
        const slot = blueCount++;
        blueEntities[slot] = entity;
        blueX[slot] = ex;
        blueY[slot] = ey;
        blueR[slot] = r;
        blueFlags[slot] = flags;
        teamSlot[i] = slot;
        if (r > blueMaxR) blueMaxR = r;
        if (alive) {
          if (ex < blueMinX) blueMinX = ex;
          if (ex > blueMaxX) blueMaxX = ex;
          if (ey < blueMinY) blueMinY = ey;
          if (ey > blueMaxY) blueMaxY = ey;
        }
        if (kind !== "troop") {
          blueBuildings[blueBldgCount++] = entity;
          if (kind === "tower") {
            blueTowers[blueTowerCount++] = entity;
            if (entity.king) {
              if (!blueKing) blueKing = entity;
            } else if (alive) {
              if (bluePrincessCount === 0) bluePrincess0 = entity;
              else if (bluePrincessCount === 1) bluePrincess1 = entity;
              bluePrincessCount++;
            }
          }
        }
      } else {
        const slot = redCount++;
        redEntities[slot] = entity;
        redX[slot] = ex;
        redY[slot] = ey;
        redR[slot] = r;
        redFlags[slot] = flags;
        teamSlot[i] = slot;
        if (r > redMaxR) redMaxR = r;
        if (alive) {
          if (ex < redMinX) redMinX = ex;
          if (ex > redMaxX) redMaxX = ex;
          if (ey < redMinY) redMinY = ey;
          if (ey > redMaxY) redMaxY = ey;
        }
        if (kind !== "troop") {
          redBuildings[redBldgCount++] = entity;
          if (kind === "tower") {
            redTowers[redTowerCount++] = entity;
            if (entity.king) {
              if (!redKing) redKing = entity;
            } else if (alive) {
              if (redPrincessCount === 0) redPrincess0 = entity;
              else if (redPrincessCount === 1) redPrincess1 = entity;
              redPrincessCount++;
            }
          }
        }
      }
    }
    if (entityMeta.length !== len) entityMeta.length = len;
    if (blueEntities.length !== blueCount) blueEntities.length = blueCount;
    if (redEntities.length !== redCount) redEntities.length = redCount;
    if (blueBuildings.length !== blueBldgCount) blueBuildings.length = blueBldgCount;
    if (redBuildings.length !== redBldgCount) redBuildings.length = redBldgCount;
    if (blueTowers.length !== blueTowerCount) blueTowers.length = blueTowerCount;
    if (redTowers.length !== redTowerCount) redTowers.length = redTowerCount;
    this.blueKing = blueKing;
    this.bluePrincess0 = bluePrincess0;
    this.bluePrincess1 = bluePrincess1;
    this.bluePrincessCount = bluePrincessCount;
    this.redKing = redKing;
    this.redPrincess0 = redPrincess0;
    this.redPrincess1 = redPrincess1;
    this.redPrincessCount = redPrincessCount;
    this.stepHasBurrow = hasBurrow || (stepFlags & CF_TESLA) !== 0;
    this.stepHasScoreBias = hasScoreBias;
    this.stepHasBuffed = hasBuffed;
    this.stepHasSummoner = (stepFlags & CF_SUMMONER) !== 0;
    this.stepHasBandit = (stepFlags & CF_BANDIT) !== 0;
    this.stepHasSparky = (stepFlags & CF_SPARKY) !== 0;
    this.stepHasInferno = (stepFlags & CF_INFERNO) !== 0;
    this.stepHasTroops = (stepFlags & STEP_HAS_TROOPS) !== 0;
    this.stepHasDeaths = hasDeaths;
    this.blueMaxRadius = blueMaxR;
    this.redMaxRadius = redMaxR;
    this.blueMinX = blueMinX;
    this.blueMaxX = blueMaxX;
    this.blueMinY = blueMinY;
    this.blueMaxY = blueMaxY;
    this.redMinX = redMinX;
    this.redMaxX = redMaxX;
    this.redMinY = redMinY;
    this.redMaxY = redMaxY;
  }
  private refreshStepPositions() {
    let bMinX = Infinity,
      bMaxX = -Infinity,
      bMinY = Infinity,
      bMaxY = -Infinity;
    for (let i = 0; i < this.blueEntities.length; i++) {
      const e = this.blueEntities[i];
      const ex = e.x,
        ey = e.y;
      this.blueX[i] = ex;
      this.blueY[i] = ey;
      if (e.hp > 0) {
        if (ex < bMinX) bMinX = ex;
        if (ex > bMaxX) bMaxX = ex;
        if (ey < bMinY) bMinY = ey;
        if (ey > bMaxY) bMaxY = ey;
      }
    }
    this.blueMinX = bMinX;
    this.blueMaxX = bMaxX;
    this.blueMinY = bMinY;
    this.blueMaxY = bMaxY;
    let rMinX = Infinity,
      rMaxX = -Infinity,
      rMinY = Infinity,
      rMaxY = -Infinity;
    for (let i = 0; i < this.redEntities.length; i++) {
      const e = this.redEntities[i];
      const ex = e.x,
        ey = e.y;
      this.redX[i] = ex;
      this.redY[i] = ey;
      if (e.hp > 0) {
        if (ex < rMinX) rMinX = ex;
        if (ex > rMaxX) rMaxX = ex;
        if (ey < rMinY) rMinY = ey;
        if (ey > rMaxY) rMaxY = ey;
      }
    }
    this.redMinX = rMinX;
    this.redMaxX = rMaxX;
    this.redMinY = rMinY;
    this.redMaxY = rMaxY;
    this.blueMaskBuilt = false;
    this.redMaskBuilt = false;
    this.stepPositionsDirty = false;
  }
  private endStepIndex() {
    this.stepActive = false;
    this.blueMaskBuilt = false;
    this.redMaskBuilt = false;
    if (this.events.length > 160) trimHead(this.events, 160);
    if (this.audioEvents.length > 256) trimHead(this.audioEvents, 256);
    if (this.stepHasDeaths) {
      this.entityMeta.length = 0;
      this.blueEntities.length = 0;
      this.redEntities.length = 0;
      this.blueBuildings.length = 0;
      this.redBuildings.length = 0;
      this.blueTowers.length = 0;
      this.redTowers.length = 0;
      this.blueKing = undefined;
      this.bluePrincess0 = undefined;
      this.bluePrincess1 = undefined;
      this.redKing = undefined;
      this.redPrincess0 = undefined;
      this.redPrincess1 = undefined;
      this.sepUnits.length = 0;
      this.sepGround.length = 0;
      this.sepAir.length = 0;
    }
  }
  private emitAudio(
    phase: CombatAudioPhase,
    team: Team,
    profile: AudioProfile,
    actor?: number,
    attack?: number,
    origin?: Point,
  ) {
    let pitchMultiplier = 1;
    if (actor !== undefined && (!this.stepActive || this.stepHasBuffed)) {
      const entity = this.findEntity(actor);
      if (entity) {
        pitchMultiplier =
          (entity.rage ? rage.audioPitchMultiplier : 1) *
          (entity.slow ? iceWizard.audioPitchMultiplier : 1);
      }
    }
    const event: CombatAudioEvent = {
      id: this.nextAudioId++,
      time: this.time,
      phase,
      team,
      profile,
      actor,
      attack,
    };
    if (pitchMultiplier !== 1) event.pitchMultiplier = pitchMultiplier;
    if (origin) event.origin = origin;
    this.audioEvents.push(event);
    if (!this.stepActive && this.audioEvents.length > 256)
      trimHead(this.audioEvents, 256);
    return event.id;
  }
  private emitImpactAudio(e: Entity, damage: number) {
    this.emitAudio(
      (e.card === "prince" || e.card === "dark-prince") && damage > e.damage
        ? "impact-special" : "impact",
      e.team,
      audioProfile(e),
      e.id,
    );
  }
  private beginAudio(e: Entity) {
    this.audioAttacks.set(
      e.id,
      this.emitAudio("attack", e.team, audioProfile(e), e.id),
    );
  }
  private cancelAudio(e: Entity) {
    if (this.audioAttacks.size === 0) return;
    const attack = this.audioAttacks.get(e.id);
    if (attack !== undefined) {
      this.emitAudio("cancel", e.team, audioProfile(e), e.id, attack);
      this.audioAttacks.delete(e.id);
    }
  }
  private projectileAudio(p: Projectile) {
    if (p.decorative) return;
    const source = this.findEntity(p.source);
    const profile =
      this.audioProjectiles.get(p.id) ??
      (source
        ? audioProfile(source)
        : p.style === "arrow"
          ? "princess-tower"
          : p.style === "cannonball"
            ? "king-tower"
            : p.style === "bomb"
              ? "balloon"
              : Object.hasOwn(CARD_MAP, p.style)
                ? (p.style as CardId)
                : null);
    if (profile)
      this.emitAudio(
        p.style === "bomb" || p.style === "rage-bottle" ? "death-impact" : "impact",
        p.team,
        profile,
        p.source || undefined,
      );
    this.audioProjectiles.delete(p.id);
  }
  private applyReplayActions() {
    if (this.winner || !this.replayActions) return;
    while (
      this.replayIndex < this.replayActions.length &&
      this.replayActions[this.replayIndex].tick === this.tick
    ) {
      const action = this.replayActions[this.replayIndex++];
      this.play(
        action.team,
        this.players[action.team].hand.indexOf(action.card),
        action.x,
        action.y,
      );
    }
  }
  captureReplayCheckpoint(): () => void {
    if (!this.replayActions || this.stepActive)
      throw new Error("Replay checkpoints require a canonical battle between steps.");
    // Keep the command/event cursors and RNG with the board. Step indexes are
    // scratch state and will be rebuilt from the restored entities.
    return captureReplayState(this, {
      tick: this.tick,
      entities: this.entities,
      projectiles: this.projectiles,
      areas: this.areas,
      nextAudioId: this.nextAudioId,
      audioAttacks: this.audioAttacks,
      audioProjectiles: this.audioProjectiles,
      players: this.players,
      winner: this.winner,
      reason: this.reason,
      randomState: this.randomState,
      nextId: this.nextId,
      replayIndex: this.replayIndex,
    });
  }
  step() {
    if (this.winner) return;
    if (this.replayActions) this.applyReplayActions();
    if (this.ai) {
      this.aiTimer -= STEP;
      if (this.aiTimer <= 0) {
        this.runThink?.(this);
        this.aiTimer =
          (this.mode === "training" ? 2.5 : 1.1) + this.random() * 1.3;
      }
    }
    const beforeTime = this.tick * STEP;
    const pacing = this.pacing;
    const beforePhase =
      !pacing && beforeTime >= TRIPLE_ELIXIR_AT
        ? 3
        : beforeTime >= REGULATION_SECONDS
          ? 2
          : beforeTime >= DOUBLE_ELIXIR_AT
            ? 1
            : 0;
    this.tick++;
    const now = this.tick * STEP;
    const multiplier =
      !pacing && now >= TRIPLE_ELIXIR_AT
        ? 3
        : this.mode === "double" || now >= DOUBLE_ELIXIR_AT
          ? 2
          : 1;
    const elixirGain = (STEP / 2.8) * multiplier;
    const bluePlayer = this.players.blue;
    const redPlayer = this.players.red;
    bluePlayer.elixir = Math.min(10, bluePlayer.elixir + elixirGain);
    redPlayer.elixir = Math.min(10, redPlayer.elixir + elixirGain);
    // The native manager admits objects before any component can spawn one.
    const snapshotBeforeAreas = this.rulesVersion >= 57;
    const entityCount = snapshotBeforeAreas ? this.entities.length : undefined;
    const projectileCount = snapshotBeforeAreas ? this.projectiles.length : undefined;
    this.beginStepIndex();
    try {
      if (this.stepHasBuffed) this.updateAreas();
      if (this.rulesVersion === 1) this.updateLegacyCombat();
      else this.updateCombat(entityCount, projectileCount);
      if (this.stepHasDeaths && this.rulesVersion >= 5) this.resolveKingLosses();
      if (this.stepHasTroops) this.separate();
    } finally {
      this.endStepIndex();
    }
    const entities = this.entities;
    if (this.stepHasDeaths) {
      let liveCount = 0;
      for (let i = 0; i < entities.length; i++) {
        const entity = entities[i];
        if (entity.hp > 0) entities[liveCount++] = entity;
      }
      entities.length = liveCount;
    }
    const afterPhase =
      !pacing && now >= TRIPLE_ELIXIR_AT
        ? 3
        : now >= REGULATION_SECONDS
          ? 2
          : now >= DOUBLE_ELIXIR_AT
            ? 1
            : 0;
    if (beforePhase !== afterPhase) this.emit("phase", "blue", 9, 16);
    if (
      now >= REGULATION_SECONDS &&
      bluePlayer.crowns !== redPlayer.crowns
    )
      this.finish(
        bluePlayer.crowns > redPlayer.crowns ? "blue" : "red",
        this.rulesVersion >= 5 && now > REGULATION_SECONDS
          ? "Sudden death"
          : "More crowns",
      );
    if (!this.winner && now >= battleEndTime(pacing)) {
      if (pacing) this.finish("draw", "Time expired");
      else {
        let blue = Infinity,
          red = Infinity;
        for (let i = 0; i < entities.length; i++) {
          const e = entities[i];
          if (e.kind !== "tower") continue;
          if (e.team === "blue") {
            if (e.hp < blue) blue = e.hp;
          } else if (e.hp < red) red = e.hp;
        }
        this.finish(
          Math.abs(blue - red) < 0.01 ? "draw" : blue > red ? "blue" : "red",
          "Tiebreaker",
        );
      }
    }
    // Consume actions accepted between steps at the final recorded tick.
    if (this.tick === this.replayDuration) this.applyReplayActions();
  }
  private updateAreas() {
    // A death can append a cloud while another area is taking its turn.
    const areaLimit = this.rulesVersion >= 58 ? this.areas.length : Infinity;
    for (let i = 0; i < this.areas.length && i < areaLimit; i++) {
      const area = this.areas[i];
      const age = area.duration - area.remaining;
      if (area.card === "ice-golem") {
        const targets = this.stepActive
          ? area.team === "blue"
            ? this.redEntities
            : this.blueEntities
          : this.entities;
        for (let t = 0; t < targets.length; t++) {
          const entity = targets[t];
          if (
            entity.hp <= 0 ||
            entity.team === area.team ||
            entity.dash ||
            !distLt(entity.x, entity.y, area.x, area.y, area.radius + entity.radius)
          )
            continue;
          entity.slow ??= { remaining: 0 };
          entity.slow.remaining = Math.max(
            entity.slow.remaining,
            iceGolem.slowDuration,
          );
        }
        area.remaining = Math.max(0, area.remaining - STEP);
        continue;
      }
      if (area.card === "clone") {
        const cloned = (area.struck ??= []);
        const targets = this.stepActive
          ? area.team === "blue"
            ? this.blueEntities
            : this.redEntities
          : this.entities;
        const entityCount = targets.length;
        for (let j = 0; j < entityCount; j++) {
          const entity = targets[j];
          if (
            entity.hp <= 0 ||
            entity.team !== area.team ||
            entity.kind !== "troop" ||
            entity.clone ||
            cloned.includes(entity.id) ||
            !distLt(entity.x, entity.y, area.x, area.y, area.radius + entity.radius)
          )
            continue;
          cloned.push(entity.id);
          // The archived area selects friendly troops but does not retain the
          // native clone offset. Keep a small forward separation in this arena.
          const { x, y } = clonePosition(entity, area, area.team);
          const shield = this.rulesVersion >= 61 ? cloneShield(entity.shield) : 0;
          const resetSparky = this.rulesVersion >= 62 && entity.card === "sparky";
          // Remove only the short stun maintained by a captured Freeze.
          const resetFreeze = entity.stun > 0 && entity.stun <= STEP * 2 &&
            this.areas.some((cloud) => freezeTargetWasHit(cloud, entity.id));
          let copy: Entity;
          if (
            this.rulesVersion >= 65 &&
            !entity.nativeDistantMirrored &&
            (!entity.banditRecovery || entity.nativeBanditCadence)
          ) {
            copy = cloneModernUnitEntity(
              entity,
              this.nextId++,
              x,
              y,
              shield,
              resetSparky,
              resetFreeze,
            );
          } else {
            copy = {
              ...structuredClone(entity),
              ...(entity.nativeDistantTargets ? { nativeLane: spawnLane(x, undefined, entity.nativeDistantMirrored) } : {}),
              id: this.nextId++,
              x,
              y,
              hp: 1,
              maxHp: 1,
              shield,
              maxShield: shield,
              target: null,
              age: 0,
              deploy: clone.buffDuration,
              cooldown: resetSparky ? initialSparkyCooldown(clone.buffDuration) : 0.4,
              attack: 0,
              move: 0,
              ...(entity.chargeDistance !== undefined ? { chargeDistance: 0 } : {}),
              ...(resetSparky ? { sparkyCharge: 0 } : {}),
              ...(this.rulesVersion >= 62 && entity.inferno ? { inferno: undefined } : {}),
              ...(resetFreeze ? { stun: 0 } : {}),
              pendingAttack: undefined,
              clone: true,
            };
            if (entity.attackPausedByStun) delete copy.attackPausedByStun;
            // A new copy has no projectile-spawn ordinal of its own.
            if (this.rulesVersion >= 29) delete copy.targetScoreBias;
            if (this.rulesVersion >= 41) delete copy.volleyRandomState;
            if (entity.nativeBanditCadence) delete copy.banditRecovery;
            if (this.rulesVersion >= 65 && entity.card === "bandit") {
              delete copy.dashCharge;
              delete copy.dash;
              delete copy.dashReentry;
              delete copy.dashCooldown;
            }
          }
          this.addEntity(copy);
          this.emit("deploy", area.team, x, y, entity.card, 0, {
            effect: "clone-appear",
          });
        }
        area.remaining = Math.max(0, area.remaining - STEP);
        if (area.remaining < 1e-8) area.remaining = 0;
        continue;
      }
      if (area.card === "graveyard") {
        if (age + 1e-8 >= (area.hitAt ?? graveyard.spawnInitialDelay)) {
          area.hitAt =
            (area.hitAt ?? graveyard.spawnInitialDelay) +
            graveyard.spawnInterval;
          // The source specifies a radius and cadence but leaves individual
          // spawn coordinates to its native runtime. Use a seeded uniform
          // area distribution so peers and replays agree on every Skeleton.
          const random = () =>
            this.rulesVersion >= 24
              ? areaRandom(area, areaRandomSeed(this.seed, area.id))
              : this.random();
          const angle = random() * Math.PI * 2;
          const radius = Math.sqrt(random()) * area.radius;
          const x = clamp(area.x + Math.cos(angle) * radius, 0.5, 17.5);
          const y = clamp(area.y + Math.sin(angle) * radius, 0.7, 31.3);
          this.spawn("skeletons", area.team, x, y, false);
          this.entities.at(-1)!.deploy = graveyard.spawnDeployTime;
          this.emit("deploy", area.team, x, y, "skeletons", 0, {
            effect: "graveyard-appear",
          });
          this.emitAudio("summon", area.team, "graveyard");
        }
        area.remaining = Math.max(0, area.remaining - STEP);
        if (area.remaining < 1e-8) area.remaining = 0;
        continue;
      }
      if (area.card === "lightning") {
        if (age + 1e-8 >= (area.hitAt ?? lightning.strikeInterval)) {
          area.hitAt =
            (area.hitAt ?? lightning.strikeInterval) + lightning.strikeInterval;
          const struck = (area.struck ??= []);
          const target = selectLightningTarget(
            area.team,
            area,
            area.radius,
            this.entities,
            struck,
          );
          if (target) {
            struck.push(target.id);
            const damage = projectileCrownDamage(
              "lightning",
              target,
              CARD_MAP.lightning.damage,
              lightning.crownTowerDamageFraction,
            );
            this.hurt(target, damage);
            if (target.hp > 0 && !target.dash) {
              target.stun = Math.max(target.stun, lightning.stunDuration);
              target.move = 0;
              this.interruptAttackForStun(target);
            }
            this.emit(
              "hit",
              area.team,
              target.x,
              target.y,
              "lightning",
              damage,
              {
                height: projectileHitHeight(target),
              },
            );
            this.emitAudio("impact", area.team, "lightning");
          }
        }
        area.remaining = Math.max(0, area.remaining - STEP);
        if (area.remaining < 1e-8) area.remaining = 0;
        continue;
      }
      if (area.card === "tornado") {
        const pull = age + 1e-8 >= (area.hitAt ?? 0);
        if (pull) area.hitAt = (area.hitAt ?? 0) + tornado.areaHitInterval;
        const damage = age + 1e-8 >= (area.damageAt ?? tornado.damageInterval);
        if (damage)
          area.damageAt =
            (area.damageAt ?? tornado.damageInterval) + tornado.damageInterval;
        if (pull || damage) {
          const targets = this.stepActive
            ? area.team === "blue"
              ? this.redEntities
              : this.blueEntities
            : this.entities;
          for (let j = 0; j < targets.length; j++) {
            const entity = targets[j];
            if (
              entity.hp <= 0 ||
              entity.team === area.team ||
              entity.kind !== "troop" ||
              this.isHidden(entity) ||
              !distLt(entity.x, entity.y, area.x, area.y, area.radius + entity.radius)
            )
              continue;
            if (pull) {
              if (entity.nativeBanditStartup) entity.dashAttraction = tornado.buffDuration;
              const position = tornadoPull(entity, area);
              if (position) {
                entity.x = position.x;
                entity.y = position.y;
                entity.move = 0;
                this.stepPositionsDirty = true;
              }
            }
            if (damage) this.hurt(entity, CARD_MAP.tornado.damage);
          }
        }
        area.remaining = Math.max(0, area.remaining - STEP);
        if (area.remaining < 1e-8) area.remaining = 0;
        continue;
      }
      if (area.freezeOnCast) {
        if (!area.struck) {
          area.struck = [];
          const targets = this.stepActive
            ? area.team === "blue"
              ? this.redEntities
              : this.blueEntities
            : this.entities;
          for (let j = 0; j < targets.length; j++) {
            const entity = targets[j];
            if (
              entity.hp > 0 &&
              entity.team !== area.team &&
              !entity.dash &&
              distLt(entity.x, entity.y, area.x, area.y, area.radius + entity.radius)
            )
              area.struck.push(entity.id);
          }
        }
        for (const id of area.struck) {
          const entity = this.findEntity(id);
          if (entity && entity.hp > 0)
            entity.stun = Math.max(entity.stun, STEP * 2);
        }
        area.remaining = Math.max(0, area.remaining - STEP);
        if (area.remaining < 1e-8) area.remaining = 0;
        continue;
      }
      const periodic = area.card === "poison" || area.card === "heal" || area.card === "rage";
      const areaHit = periodic && age + 1e-8 >= (area.hitAt ?? 0);
      if (areaHit)
        area.hitAt =
          (area.hitAt ?? 0) +
          (area.card === "poison"
            ? poison.areaHitInterval
            : area.card === "heal"
              ? heal.areaHitInterval
            : rage.areaHitInterval);
      if (!periodic || areaHit) {
        const sameTeam = area.card === "rage" || area.card === "heal";
        const targets = this.stepActive
          ? sameTeam === (area.team === "blue")
            ? this.blueEntities
            : this.redEntities
          : this.entities;
        for (let j = 0; j < targets.length; j++) {
          const entity = targets[j];
          if (
            entity.hp <= 0 ||
            (area.card === "rage"
              ? !rageIncludes(entity, area)
              : area.card === "heal"
                ? entity.team !== area.team || entity.kind !== "troop"
                : entity.team === area.team) ||
            (area.card === "poison" && this.isHidden(entity)) ||
            !distLt(entity.x, entity.y, area.x, area.y, area.radius + entity.radius)
          )
            continue;
          if (area.card === "freeze" && !entity.dash)
            entity.stun = Math.max(entity.stun, STEP * 2);
          else if (area.card === "poison")
            entity.poison ??= { remaining: 0, elapsed: 0 };
          if (area.card === "poison" && entity.poison)
            entity.poison.remaining = poison.buffDuration;
          if (area.card === "heal") {
            entity.heal ??= { remaining: 0, elapsed: 0 };
            entity.heal.remaining = heal.buffDuration;
          }
          if (area.card === "rage") {
            entity.rage ??= { remaining: 0 };
            entity.rage.remaining = Math.max(
              entity.rage.remaining,
              Math.min(rage.buffDuration, area.remaining),
            );
          }
        }
      }
      area.remaining = Math.max(0, area.remaining - STEP);
      if (area.remaining < 1e-8) area.remaining = 0;
    }
    if (this.areas.length > 0) {
      let activeAreas = 0;
      for (let i = 0; i < this.areas.length; i++) {
        const area = this.areas[i];
        if (area.remaining > 0) this.areas[activeAreas++] = area;
      }
      this.areas.length = activeAreas;
    }
    if (!this.stepHasBuffed) return;
    for (const entity of this.entities) {
      if (entity.rage) {
        entity.rage.remaining = Math.max(0, entity.rage.remaining - STEP);
        if (entity.rage.remaining < 1e-8) entity.rage = undefined;
      }
      if (entity.slow) {
        entity.slow.remaining = Math.max(0, entity.slow.remaining - STEP);
        if (entity.slow.remaining < 1e-8) entity.slow = undefined;
      }
      if (entity.heal) {
        const status = entity.heal;
        status.remaining = Math.max(0, status.remaining - STEP);
        status.elapsed += STEP;
        if (entity.hp > 0 && status.elapsed + 1e-8 >= heal.healInterval) {
          status.elapsed -= heal.healInterval;
          // The archived buff is 100 HP/s at its base Rare level. Match the
          // roster's level-11 Rare conversion used for other source values.
          entity.hp = Math.min(entity.maxHp, entity.hp + HEAL_PER_TICK);
        }
        if (status.remaining < 1e-8 || entity.hp <= 0)
          entity.heal = undefined;
      }
      const status = entity.poison;
      if (!status || entity.hp <= 0) continue;
      status.remaining = Math.max(0, status.remaining - STEP);
      status.elapsed += STEP;
      if (status.elapsed + 1e-8 >= poison.damageInterval) {
        status.elapsed -= poison.damageInterval;
        const damage = poisonTickDamage(entity);
        this.hurt(entity, damage, false, !!entity.nativeRetainedPoison, !!entity.nativeBanditDash);
      }
      if (status.remaining < 1e-8) entity.poison = undefined;
    }
  }
  private resolveKingLosses() {
    let blueFallen = false;
    let redFallen = false;
    for (let i = 0; i < this.blueTowers.length; i++) {
      const t = this.blueTowers[i];
      if (t.king && t.hp <= 0) blueFallen = true;
    }
    for (let i = 0; i < this.redTowers.length; i++) {
      const t = this.redTowers[i];
      if (t.king && t.hp <= 0) redFallen = true;
    }
    if (!blueFallen && !redFallen) return;
    // Finish after every impact in this step, so projectile order cannot
    // choose a winner when both Kings fall together.
    for (const tower of this.entities) {
      if (
        tower.kind !== "tower" ||
        tower.hp <= 0 ||
        !(tower.team === "blue" ? blueFallen : redFallen)
      )
        continue;
      tower.hp = 0;
      this.stepHasDeaths = true;
      this.cancelAttack(tower);
      this.emit("death", tower.team, tower.x, tower.y, "tower");
    }
    this.finish(
      blueFallen && redFallen ? "draw" : blueFallen ? "red" : "blue",
      blueFallen && redFallen
        ? "Both King Towers destroyed"
        : "King Tower destroyed",
    );
  }
  private attackSplash(card: CardId | "tower") {
    if (card === "tower") return 0;
    const current = CARD_MAP[card].splash ?? 0;
    return this.rulesVersion < 14 ? LEGACY_CARD_SPLASH[card] ?? current : current;
  }
  // Frozen rules for saved v1 battles. New matches use updateCombat below.
  private updateLegacyCombat() {
    for (const e of [...this.entities]) {
      if (e.hp <= 0) continue;
      e.age += STEP;
      e.attack = Math.max(0, e.attack - STEP);
      e.stun = Math.max(0, e.stun - STEP);
      if (e.deploy > 0) {
        e.deploy -= STEP;
        continue;
      }
      if (e.lifetime) {
        this.hurt(e, (e.maxHp / e.lifetime) * STEP);
        if (e.hp <= 0) continue;
      }
      if (e.stun > 0) continue;
      e.cooldown = Math.max(0, e.cooldown - STEP);
      if (!e.active) continue;
      if (e.card === "witch") {
        e.spawnTimer -= STEP;
        if (e.spawnTimer <= 0) {
          e.spawnTimer = 7;
          this.emitAudio("summon", e.team, audioProfile(e), e.id);
          for (let i = 0; i < 3; i++)
            this.spawn(
              "skeletons",
              e.team,
              clamp(e.x + (i - 1) * 0.6, 0.6, 17.4),
              clamp(e.y + (e.team === "blue" ? -0.8 : 0.8), 0.8, 31.2),
            );
        }
      }
      if (e.card === "night-witch") {
        e.spawnTimer -=
          STEP *
          (e.rage ? rage.spawnSpeedMultiplier : 1) *
          (e.slow ? iceWizard.spawnSpeedMultiplier : 1);
        if (e.spawnTimer <= 1e-8) {
          e.spawnTimer += nightWitch.spawn.pause;
          this.emitAudio("summon", e.team, "night-witch", e.id,
            undefined, { x: e.x, y: e.y });
          this.emit("spell", e.team, e.x, e.y, "night-witch", 0,
            { effect: "summon:night-witch" });
          for (let i = 0; i < nightWitch.spawn.count; i++) {
            const side = i - (nightWitch.spawn.count - 1) / 2;
            this.spawn(
              "bats", e.team,
              clamp(e.x + side * nightWitch.spawn.radius * 1.2, 0.6, 17.4),
              clamp(e.y + (e.team === "blue" ? -0.5 : 0.5), 0.8, 31.2),
              true, deploymentTime("bats", this.rulesVersion),
            );
          }
        }
      }
      const card = e.card === "tower" ? null : CARD_MAP[e.card];
      const splash = this.attackSplash(e.card);
      const canAttack = (v: Entity) =>
        v.hp > 0 &&
        v.team !== e.team &&
        (!v.air || e.kind === "tower" || card?.hitsAir) &&
        (!card?.buildingsOnly || v.kind !== "troop");
      let target = this.entities.find((v) => v.id === e.target && canAttack(v));
      if (
        target &&
        target.kind === "troop" &&
        dist(e, target) > Math.max(6.5, e.range + 2)
      )
        target = undefined;
      if (!target) {
        const inSight = this.entities.filter(
          (v) => canAttack(v) && dist(e, v) < Math.max(5.5, e.range + v.radius),
        );
        target = inSight.sort(
          (a, b) => dist(e, a) - a.radius - (dist(e, b) - b.radius),
        )[0];
        if (!target && e.kind === "troop")
          target = this.entities
            .filter((v) => canAttack(v) && v.kind !== "troop")
            .sort((a, b) => dist(e, a) - a.radius - (dist(e, b) - b.radius))[0];
        e.target = target?.id ?? null;
      }
      if (!target) continue;
      const distance = dist(e, target);
      if (distance <= e.range + target.radius + e.radius * 0.35) {
        if (e.cooldown <= 0) {
          const damage =
            e.damage * (e.card === "prince" && e.move >= 2.3 ? 2 : 1);
          resetMovement(e);
          e.cooldown = e.interval;
          e.attack = e.interval;
          this.beginAudio(e);
          this.audioAttacks.delete(e.id);
          if (e.range > 2 || e.kind === "tower" || e.card === "balloon") {
            const duration = Math.max(0.1, distance / 18);
            this.projectiles.push({
              id: this.nextId++,
              team: e.team,
              x: e.x,
              y: e.y,
              tx: target.x,
              ty: target.y,
              target: target.id,
              damage,
              remaining: duration,
              duration,
              splash,
              air: e.kind === "tower" || !!card?.hitsAir,
              style: e.kind === "tower" ? "arrow" : e.card,
              stun: 0,
              source: e.id,
            });
            this.audioProjectiles.set(
              this.projectiles.at(-1)!.id,
              audioProfile(e),
            );
            this.emitAudio("launch", e.team, audioProfile(e), e.id, undefined, {
              x: e.x,
              y: e.y,
            });
          } else if (splash) {
            for (const v of this.entities)
              if (canAttack(v) && dist(v, e) <= splash + v.radius)
                this.hurt(v, damage);
            this.emit("hit", e.team, e.x, e.y, e.card);
            this.emitImpactAudio(e, damage);
          } else {
            this.hurt(target, damage);
            this.emit("hit", e.team, target.x, target.y, e.card, damage);
            this.emitImpactAudio(e, damage);
          }
        }
      } else if (e.kind === "troop") this.moveToward(e, target);
    }
    for (const p of this.projectiles) {
      p.remaining -= STEP;
      if (p.remaining > 0) continue;
      const target = this.entities.find((e) => e.id === p.target && e.hp > 0);
      const point = target ?? { x: p.tx, y: p.ty };
      if (p.splash > 0) {
        for (const e of this.entities)
          if (
            e.hp > 0 &&
            e.team !== p.team &&
            (!e.air || p.air) &&
            dist(e, point) < p.splash + e.radius
          ) {
            this.hurt(
              e,
              p.damage * (p.source === 0 && e.kind === "tower" ? 0.3 : 1),
            );
            if (!e.dash) {
              e.stun = Math.max(e.stun, p.stun);
              if (p.stun) e.cooldown = e.interval;
            }
          }
      } else if (target) this.hurt(target, p.damage);
      this.emit(
        "hit",
        p.team,
        point.x,
        point.y,
        p.style === "arrow" || p.style === "bomb"
          ? undefined
          : (p.style as CardId),
        p.damage,
        p.style === "bomb"
          ? { effect: "balloon-bomb" }
          : p.style === "arrows"
            ? { arrowVolley: { projectileId: p.id, staggered: false } }
            : {},
      );
      this.projectileAudio(p);
    }
    this.projectiles = this.projectiles.filter((p) => p.remaining > 0);
  }
  private validTarget(e: Entity, target: Entity) {
    if (target.hp <= 0 || target.team === e.team) return false;
    if ((!this.stepActive || this.stepHasBurrow) && this.isHidden(target))
      return false;
    if (e.card === "tower") return true;
    const cf = CARD_FLAGS[e.card] | 0;
    return (
      (!target.air || (cf & CF_HITS_AIR) !== 0) &&
      ((cf & CF_BUILDINGS_ONLY) === 0 || target.kind !== "troop") &&
      ((cf & CF_MORTAR) === 0 ||
        dist(e, target) >= minimumAttackDistance(e, target, mortar.minimumRange))
    );
  }
  private inRange(e: Entity, target: Entity) {
    const reach =
      e.range + target.radius + e.radius * (e.rangeRadiusFactor ?? 0.35);
    return distLe(e.x, e.y, target.x, target.y, reach);
  }
  private acquireTarget(e: Entity, metaArg?: CardHotMeta) {
    const meta =
      metaArg ??
      (e.card === "tower"
        ? e.king
          ? KING_PROFILE_META
          : PRINCESS_PROFILE_META
        : CARD_META[e.card]);
    const cf = meta ? meta.flags : 0;
    const hitsAir = (cf & CF_HITS_AIR) !== 0 || e.kind === "tower";
    const buildingsOnly = (cf & CF_BUILDINGS_ONLY) !== 0;
    const isMortar = (cf & CF_MORTAR) !== 0;
    let current: Entity | undefined;
    if (e.target !== null) {
      const currentRaw = this.findEntity(e.target);
      if (
        currentRaw &&
        currentRaw.hp > 0 &&
        currentRaw.team !== e.team &&
        ((this.stepActive && !this.stepHasBurrow) || !this.isHidden(currentRaw)) &&
        (e.card === "tower" ||
          ((!currentRaw.air || hitsAir) &&
            (!buildingsOnly || currentRaw.kind !== "troop") &&
            (!isMortar ||
              dist(e, currentRaw) >=
                minimumAttackDistance(e, currentRaw, mortar.minimumRange))))
      ) {
        current = currentRaw;
      }
    }
    // Keep an engaged target. A distant tower is only a movement destination;
    // nearby defenders or a newly deployed building can intercept that path.
    if (
      current &&
      (this.inRange(e, current) ||
        (e.nativePendingRange &&
          e.pendingAttack?.target === current.id &&
          pendingAttackInRange(e, current)))
    )
      return current;
    const sight = e.sightRange ?? acquisitionSight(e);
    if (
      current &&
      current.kind === "troop" &&
      distLe(e.x, e.y, current.x, current.y, sight + current.radius)
    )
      return current;
    const usePrimaryScore = !!e.nativePrimaryScore;
    const usePrimaryGeometry = !!e.nativePrimaryGeometry;
    const useDistantTargets = !!e.nativeDistantTargets;
    let target: Entity | undefined;
    if (
      this.stepActive &&
      !buildingsOnly &&
      !this.stepHasScoreBias &&
      usePrimaryScore &&
      usePrimaryGeometry &&
      useDistantTargets
    ) {
      // Death blasts and area pulls can move other bodies between scans.
      if (this.stepPositionsDirty) this.refreshStepPositions();
      const isBlue = e.team === "blue";
      const candidates = isBlue ? this.redEntities : this.blueEntities;
      const len = candidates.length;
      if (len >= 16) {
        target = this.acquireTargetDense(e, meta, isBlue, hitsAir, isMortar);
      } else if (len > 0) {
        const ex = e.x,
          ey = e.y;
        const maxReach =
          sight + (isBlue ? this.redMaxRadius : this.blueMaxRadius) + 2 + 1e-6;
        const minX = isBlue ? this.redMinX : this.blueMinX;
        const maxX = isBlue ? this.redMaxX : this.blueMaxX;
        const minY = isBlue ? this.redMinY : this.blueMinY;
        const maxY = isBlue ? this.redMaxY : this.blueMaxY;
        const minDx = ex < minX ? minX - ex : ex > maxX ? ex - maxX : 0;
        const minDy = ey < minY ? minY - ey : ey > maxY ? ey - maxY : 0;
        if (minDx * minDx + minDy * minDy <= maxReach * maxReach) {
          const xs = isBlue ? this.redX : this.blueX;
          const ys = isBlue ? this.redY : this.blueY;
          const rs = isBlue ? this.redR : this.blueR;
          const flags = isBlue ? this.redFlags : this.blueFlags;
          const hasBurrow = this.stepHasBurrow;
          const minimum = isMortar ? (e.minimumRange ?? 0) : 0;
          const zeroRadiusFactor = e.rangeRadiusFactor === 0;
          const ownAttackRadius =
            minimum > 0 && !zeroRadiusFactor
              ? e.radius * (e.rangeRadiusFactor ?? 0.35)
              : 0;
          const rear = meta ? meta.rear : 0;
          const side = meta ? meta.side : 0;
          const skipMask = hitsAir ? 4 : 5;
          let bestBound = maxReach;
          let nearbyDistance = Infinity;
          for (let i = 0; i < len; i++) {
            const f = flags[i];
            if ((f & skipMask) !== 0) continue;
            const dx = xs[i] - ex;
            if (dx > bestBound || dx < -bestBound) continue;
            const dy = ys[i] - ey;
            if (dy > bestBound || dy < -bestBound) continue;
            const dxU = dx * 1000;
            const dx2 = dxU * dxU;
            if (dx2 >= nearbyDistance) continue;
            const dyU = dy * 1000;
            const nearbyScore = dx2 + dyU * dyU;
            if (nearbyScore - nearbyDistance >= -1e-4) continue;
            const cr = rs[i];
            const reach = sight + cr + ((f & 2) !== 0 ? 2 : 0);
            const reachU = reach * 1000;
            if (nearbyScore - reachU * reachU > 1e-4) continue;
            if (minimum > 0) {
              const inner = zeroRadiusFactor
                ? minimum
                : Math.abs(minimum + ownAttackRadius - cr);
              const innerU = inner * 1000;
              if (nearbyScore - innerU * innerU < -1e-4) continue;
            }
            const behind = isBlue ? dy : -dy;
            if (rear > 0 && behind > Math.max(0, reach - rear) + 1e-9) continue;
            if (
              side > 0 &&
              (dx < 0 ? -dx : dx) > Math.max(0, reach - side) + 1e-9
            )
              continue;
            const ent = candidates[i];
            if (
              ent.hp <= 0 ||
              (hasBurrow && ent.deploy <= 0 && ent.burrow?.phase === "hidden") ||
              (isMortar &&
                distLt(
                  ex,
                  ey,
                  ent.x,
                  ent.y,
                  minimumAttackDistance(e, ent, mortar.minimumRange),
                ))
            )
              continue;
            target = ent;
            nearbyDistance = nearbyScore;
            const nextBound = Math.sqrt(nearbyScore) * 0.001 + 1e-6;
            if (nextBound < bestBound) bestBound = nextBound;
          }
        }
      }
      if (!target && e.kind === "troop") {
        const destination = isBlue
          ? this.redPrincessCount <= 2
            ? distantTargetFromTowers(
                e,
                this.redKing,
                this.redPrincess0,
                this.redPrincess1,
              )
            : distantTarget(e, this.redTowers)
          : this.bluePrincessCount <= 2
            ? distantTargetFromTowers(
                e,
                this.blueKing,
                this.bluePrincess0,
                this.bluePrincess1,
              )
            : distantTarget(e, this.blueTowers);
        if (destination && destination.hp > 0) target = destination;
      }
    } else {
      target = this.acquireTargetFallback(
        e,
        meta,
        sight,
        hitsAir,
        buildingsOnly,
        isMortar,
        usePrimaryScore,
        usePrimaryGeometry,
        useDistantTargets,
      );
    }
    e.target = target?.id ?? null;
    return target;
  }
  private acquireTargetDense(
    e: Entity,
    meta: CardHotMeta | undefined,
    isBlue: boolean,
    hitsAir: boolean,
    isMortar: boolean,
  ): Entity | undefined {
    const ex = e.x,
      ey = e.y;
    const sight = e.sightRange ?? acquisitionSight(e);
    const maxReach =
      sight + (isBlue ? this.redMaxRadius : this.blueMaxRadius) + 2 + 1e-6;
    const minX = isBlue ? this.redMinX : this.blueMinX;
    const maxX = isBlue ? this.redMaxX : this.blueMaxX;
    const minY = isBlue ? this.redMinY : this.blueMinY;
    const maxY = isBlue ? this.redMaxY : this.blueMaxY;
    const minDx = ex < minX ? minX - ex : ex > maxX ? ex - maxX : 0;
    const minDy = ey < minY ? minY - ey : ey > maxY ? ey - maxY : 0;
    if (minDx * minDx + minDy * minDy > maxReach * maxReach) return undefined;
    const candidates = isBlue ? this.redEntities : this.blueEntities;
    const xs = isBlue ? this.redX : this.blueX;
    const ys = isBlue ? this.redY : this.blueY;
    const rs = isBlue ? this.redR : this.blueR;
    const flags = isBlue ? this.redFlags : this.blueFlags;
    const len = candidates.length;
    const hasBurrow = this.stepHasBurrow;
    const minimum = isMortar ? (e.minimumRange ?? 0) : 0;
    const zeroRadiusFactor = e.rangeRadiusFactor === 0;
    const ownAttackRadius =
      minimum > 0 && !zeroRadiusFactor
        ? e.radius * (e.rangeRadiusFactor ?? 0.35)
        : 0;
    const rear = meta ? meta.rear : 0;
    const side = meta ? meta.side : 0;
    const simple =
      minimum === 0 && rear === 0 && side === 0 && !hasBurrow && !isMortar;
    const sightU = sight * 1000;
    const sightSq = sightU * sightU;
    if (isBlue ? !this.redMaskBuilt : !this.blueMaskBuilt)
      this.buildTeamMask(!isBlue);
    const xMask = isBlue ? this.redXMask : this.blueXMask;
    const yMask = isBlue ? this.redYMask : this.blueYMask;
    const xOcc = isBlue ? this.redXOcc : this.blueXOcc;
    const yOcc = isBlue ? this.redYOcc : this.blueYOcc;
    const liveMask = isBlue
      ? hitsAir
        ? this.redLiveMask
        : this.redLiveGroundMask
      : hitsAir
        ? this.blueLiveMask
        : this.blueLiveGroundMask;
    const words = isBlue ? this.redMaskWords : this.blueMaskWords;
    const minDySq = minDy * minDy;
    const minDxSq = minDx * minDx;
    const minDyU = minDy * 1000;
    const minDySqU = minDyU * minDyU;
    let bestBound = maxReach;
    let sx0 = 18,
      sx1 = -1,
      sy0 = 32,
      sy1 = -1;
    let seedIdx = -1;
    let seedScore = Infinity;
    let maxSeedDxSq = maxReach * maxReach - minDySq + 1e-5;
    if (bestBound > 2.5 && words > 1) {
      // Seed bestBound from the nearest opposing cells (handling both
      // adjacent melees and cross-river lineups) to prune distant words.
      // Adding len * 1e-4 preserves every possible 1e-4 tie chain.
      if (minDx > 0) {
        const nearX = ex > maxX ? maxX : minX;
        const nx = nearX < 0 ? 0 : nearX >= 18 ? 17 : nearX | 0;
        sx0 = ex > maxX ? (nx > 0 ? nx - 1 : 0) : nx;
        sx1 = ex > maxX ? nx : nx < 17 ? nx + 1 : 17;
      } else {
        const cx0 = ex < 0 ? 0 : ex >= 18 ? 17 : ex | 0;
        sx0 = cx0 > 0 ? cx0 - 1 : 0;
        sx1 = cx0 < 17 ? cx0 + 1 : 17;
      }
      if (minDy > 0) {
        const nearY = ey > maxY ? maxY : minY;
        const ny = nearY < 0 ? 0 : nearY >= 32 ? 31 : nearY | 0;
        sy0 = ey > maxY ? (ny > 0 ? ny - 1 : 0) : ny;
        sy1 = ey > maxY ? ny : ny < 31 ? ny + 1 : 31;
      } else {
        const cy0 = ey < 0 ? 0 : ey >= 32 ? 31 : ey | 0;
        sy0 = cy0 > 0 ? cy0 - 1 : 0;
        sy1 = cy0 < 31 ? cy0 + 1 : 31;
      }
      const seedXRange = (0xffffffff >>> (31 - sx1)) & (~0 << sx0);
      const seedYRange = (0xffffffff >>> (31 - sy1)) & (~0 << sy0);
      const sySpan = sy1 - sy0;
      const sxSpan = sx1 - sx0;
      for (let w = 0; w < words; w++) {
        const lm = liveMask[w];
        if (lm === 0) continue;
        if ((yOcc[w] & seedYRange) === 0 || (xOcc[w] & seedXRange) === 0)
          continue;
        const yOff = w << 5;
        let ym =
          sySpan === 0
            ? yMask[yOff + sy0]
            : sySpan === 1
              ? yMask[yOff + sy0] | yMask[yOff + sy1]
              : yMask[yOff + sy0] | yMask[yOff + sy0 + 1] | yMask[yOff + sy1];
        ym &= lm;
        if (ym === 0) continue;
        const xOff = w * 18;
        const xm =
          sxSpan === 0
            ? xMask[xOff + sx0]
            : sxSpan === 1
              ? xMask[xOff + sx0] | xMask[xOff + sx1]
              : xMask[xOff + sx0] | xMask[xOff + sx0 + 1] | xMask[xOff + sx1];
        let bits = xm & ym;
        const base = w << 5;
        while (bits !== 0) {
          const lowest = bits & -bits;
          const tz = 31 - Math.clz32(lowest);
          bits ^= lowest;
          const i = base + tz;
          const dx = xs[i] - ex;
          if (dx * dx > maxSeedDxSq) continue;
          const dxU = dx * 1000;
          const dx2 = dxU * dxU;
          const dy = ys[i] - ey;
          const dyU = dy * 1000;
          const sc = dx2 + dyU * dyU;
          // Match exact main-loop tie-breaking so seedIdx can be returned
          // directly whenever the tightened search box stays inside [sx0..sx1] x [sy0..sy1].
          if (sc - seedScore >= -1e-4) continue;
          if (simple) {
            if (sc > sightSq) {
              const reach = sight + rs[i] + ((flags[i] & 2) !== 0 ? 2 : 0);
              const reachU = reach * 1000;
              if (sc - reachU * reachU > 1e-4) continue;
            }
            seedScore = sc;
            seedIdx = i;
            const rem = sc - minDySqU;
            maxSeedDxSq = (rem > 0 ? rem : 0) * 1e-6 + 1e-5;
            continue;
          }
          const cr = rs[i];
          const reach = sight + cr + ((flags[i] & 2) !== 0 ? 2 : 0);
          const reachU = reach * 1000;
          if (sc - reachU * reachU > 1e-4) continue;
          if (minimum > 0) {
            const inner = zeroRadiusFactor
              ? minimum
              : Math.abs(minimum + ownAttackRadius - cr);
            const innerU = inner * 1000;
            if (sc - innerU * innerU < -1e-4) continue;
          }
          const behind = isBlue ? dy : -dy;
          if (rear > 0 && behind > Math.max(0, reach - rear) + 1e-9) continue;
          if (
            side > 0 &&
            (dx < 0 ? -dx : dx) > Math.max(0, reach - side) + 1e-9
          )
            continue;
          const ent = candidates[i];
          if (
            (hasBurrow && ent.deploy <= 0 && ent.burrow?.phase === "hidden") ||
            (isMortar &&
              distLt(
                ex,
                ey,
                ent.x,
                ent.y,
                minimumAttackDistance(e, ent, mortar.minimumRange),
              ))
          )
            continue;
          seedScore = sc;
          seedIdx = i;
          const rem = sc - minDySqU;
          maxSeedDxSq = (rem > 0 ? rem : 0) * 1e-6 + 1e-5;
        }
      }
      if (seedIdx >= 0) {
        const sb = Math.sqrt(seedScore + len * 1e-4) * 0.001 + 1e-6;
        if (sb < bestBound) bestBound = sb;
      }
    }
    let xBound =
      minDy > 0
        ? bestBound * bestBound > minDySq
          ? Math.sqrt(bestBound * bestBound - minDySq) + 1e-5
          : 1e-5
        : bestBound;
    let yBound =
      minDx > 0
        ? bestBound * bestBound > minDxSq
          ? Math.sqrt(bestBound * bestBound - minDxSq) + 1e-5
          : 1e-5
        : bestBound;
    const rawExm = ex - xBound;
    const rawExp = ex + xBound;
    const rawEym = ey - yBound;
    const rawEyp = ey + yBound;
    const exm = rawExm > minX ? rawExm : minX;
    const exp = rawExp < maxX ? rawExp : maxX;
    const eym = rawEym > minY ? rawEym : minY;
    const eyp = rawEyp < maxY ? rawEyp : maxY;
    if (exm > exp || eym > eyp) return undefined;
    let x0 = exm < 0 ? 0 : exm >= 18 ? 17 : exm | 0;
    let x1 = exp < 0 ? 0 : exp >= 18 ? 17 : exp | 0;
    let y0 = eym < 0 ? 0 : eym >= 32 ? 31 : eym | 0;
    let y1 = eyp < 0 ? 0 : eyp >= 32 ? 31 : eyp | 0;
    if (
      seedIdx >= 0 &&
      x0 >= sx0 &&
      x1 <= sx1 &&
      y0 >= sy0 &&
      y1 <= sy1
    ) {
      // Every live opposing candidate within bestBound lies inside
      // [sx0..sx1] x [sy0..sy1] and was already scanned in ascending order.
      return candidates[seedIdx];
    }
    let bestIdx = -1;
    let nearbyDistance = Infinity;
    let xBoundSq = xBound * xBound;
    let xRangeMask = (0xffffffff >>> (31 - x1)) & (~0 << x0);
    let yRangeMask = (0xffffffff >>> (31 - y1)) & (~0 << y0);
    for (let w = 0; w < words; w++) {
      const lm = liveMask[w];
      if (lm === 0) continue;
      let occY = yOcc[w] & yRangeMask;
      if (occY === 0) continue;
      let occX = xOcc[w] & xRangeMask;
      if (occX === 0) continue;
      const yOff = w << 5;
      let ym: number;
      if ((occY & (occY - 1)) === 0) {
        ym = yMask[yOff + 31 - Math.clz32(occY)] & lm;
      } else if (y1 - y0 === 1) {
        ym = (yMask[yOff + y0] | yMask[yOff + y1]) & lm;
      } else if (y1 - y0 === 2) {
        ym = (yMask[yOff + y0] | yMask[yOff + y0 + 1] | yMask[yOff + y1]) & lm;
      } else {
        ym = 0;
        while (occY !== 0) {
          const lo = occY & -occY;
          occY ^= lo;
          ym |= yMask[yOff + 31 - Math.clz32(lo)];
        }
        ym &= lm;
      }
      if (ym === 0) continue;
      const xOff = w * 18;
      let xm: number;
      if ((occX & (occX - 1)) === 0) {
        xm = xMask[xOff + 31 - Math.clz32(occX)];
      } else if (x1 - x0 === 1) {
        xm = xMask[xOff + x0] | xMask[xOff + x1];
      } else if (x1 - x0 === 2) {
        xm = xMask[xOff + x0] | xMask[xOff + x0 + 1] | xMask[xOff + x1];
      } else {
        xm = 0;
        while (occX !== 0) {
          const lo = occX & -occX;
          occX ^= lo;
          xm |= xMask[xOff + 31 - Math.clz32(lo)];
        }
      }
      let bits = xm & ym;
      const base = w << 5;
      while (bits !== 0) {
        const lowest = bits & -bits;
        const tz = 31 - Math.clz32(lowest);
        bits ^= lowest;
        const i = base + tz;
        const dx = xs[i] - ex;
        if (dx * dx > xBoundSq) continue;
        const dy = ys[i] - ey;
        if (dy > yBound || dy < -yBound) continue;
        const dxU = dx * 1000;
        const dx2 = dxU * dxU;
        const dyU = dy * 1000;
        const nearbyScore = dx2 + dyU * dyU;
        // Strictly smaller keeps the first entity on ties, matching stable sort.
        if (nearbyScore - nearbyDistance >= -1e-4) continue;
        if (simple) {
          if (nearbyScore > sightSq) {
            const reach = sight + rs[i] + ((flags[i] & 2) !== 0 ? 2 : 0);
            const reachU = reach * 1000;
            if (nearbyScore - reachU * reachU > 1e-4) continue;
          }
        } else {
          const cr = rs[i];
          const reach = sight + cr + ((flags[i] & 2) !== 0 ? 2 : 0);
          const reachU = reach * 1000;
          if (nearbyScore - reachU * reachU > 1e-4) continue;
          if (minimum > 0) {
            const inner = zeroRadiusFactor
              ? minimum
              : Math.abs(minimum + ownAttackRadius - cr);
            const innerU = inner * 1000;
            if (nearbyScore - innerU * innerU < -1e-4) continue;
          }
          const behind = isBlue ? dy : -dy;
          if (rear > 0 && behind > Math.max(0, reach - rear) + 1e-9) continue;
          if (
            side > 0 &&
            (dx < 0 ? -dx : dx) > Math.max(0, reach - side) + 1e-9
          )
            continue;
          const ent = candidates[i];
          if (
            (hasBurrow && ent.deploy <= 0 && ent.burrow?.phase === "hidden") ||
            (isMortar &&
              distLt(
                ex,
                ey,
                ent.x,
                ent.y,
                minimumAttackDistance(e, ent, mortar.minimumRange),
              ))
          )
            continue;
        }
        bestIdx = i;
        nearbyDistance = nearbyScore;
        const nextBound = Math.sqrt(nearbyScore) * 0.001 + 1e-6;
        if (nextBound < bestBound) {
          bestBound = nextBound;
          xBound =
            minDy > 0
              ? bestBound * bestBound > minDySq
                ? Math.sqrt(bestBound * bestBound - minDySq) + 1e-5
                : 1e-5
              : bestBound;
          xBoundSq = xBound * xBound;
          yBound =
            minDx > 0
              ? bestBound * bestBound > minDxSq
                ? Math.sqrt(bestBound * bestBound - minDxSq) + 1e-5
                : 1e-5
              : bestBound;
          const nexmRaw = ex - xBound;
          const nexpRaw = ex + xBound;
          const neymRaw = ey - yBound;
          const neypRaw = ey + yBound;
          const nexm = nexmRaw > minX ? nexmRaw : minX;
          const nexp = nexpRaw < maxX ? nexpRaw : maxX;
          const neym = neymRaw > minY ? neymRaw : minY;
          const neyp = neypRaw < maxY ? neypRaw : maxY;
          const nx0 = nexm < 0 ? 0 : nexm >= 18 ? 17 : nexm | 0;
          const nx1 = nexp < 0 ? 0 : nexp >= 18 ? 17 : nexp | 0;
          const ny0 = neym < 0 ? 0 : neym >= 32 ? 31 : neym | 0;
          const ny1 = neyp < 0 ? 0 : neyp >= 32 ? 31 : neyp | 0;
          if (nx0 !== x0 || nx1 !== x1 || ny0 !== y0 || ny1 !== y1) {
            x0 = nx0;
            x1 = nx1;
            y0 = ny0;
            y1 = ny1;
            xRangeMask = (0xffffffff >>> (31 - x1)) & (~0 << x0);
            yRangeMask = (0xffffffff >>> (31 - y1)) & (~0 << y0);
            if ((bits & (bits - 1)) !== 0) {
              let nOccX = xOcc[w] & xRangeMask;
              let nOccY = yOcc[w] & yRangeMask;
              if (nOccX === 0 || nOccY === 0) {
                bits = 0;
              } else {
                let nxm = 0;
                while (nOccX !== 0) {
                  const lo = nOccX & -nOccX;
                  nOccX ^= lo;
                  nxm |= xMask[xOff + 31 - Math.clz32(lo)];
                }
                let nym = 0;
                while (nOccY !== 0) {
                  const lo = nOccY & -nOccY;
                  nOccY ^= lo;
                  nym |= yMask[yOff + 31 - Math.clz32(lo)];
                }
                bits &= nxm & nym;
              }
            }
          }
        }
      }
    }
    return bestIdx >= 0 ? candidates[bestIdx] : undefined;
  }
  private acquireTargetFallback(
    e: Entity,
    meta: CardHotMeta | undefined,
    sight: number,
    hitsAir: boolean,
    buildingsOnly: boolean,
    isMortar: boolean,
    usePrimaryScore: boolean,
    usePrimaryGeometry: boolean,
    useDistantTargets: boolean,
  ): Entity | undefined {
    const candidates = this.stepActive
      ? e.team === "blue"
        ? buildingsOnly
          ? this.redBuildings
          : this.redEntities
        : buildingsOnly
          ? this.blueBuildings
          : this.blueEntities
      : this.entities;
    const ex = e.x,
      ey = e.y;
    let nearby: Entity | undefined;
    let nearbyDistance = Infinity;
    let structure: Entity | undefined;
    let structureDistance = Infinity;
    if (usePrimaryScore && usePrimaryGeometry && useDistantTargets) {
      const isBlue = e.team === "blue";
      const hasBurrow = this.stepActive ? this.stepHasBurrow : true;
      const hasScoreBias = this.stepActive ? this.stepHasScoreBias : true;
      const minimum = isMortar ? (e.minimumRange ?? 0) : 0;
      const zeroRadiusFactor = e.rangeRadiusFactor === 0;
      const ownAttackRadius =
        minimum > 0 && !zeroRadiusFactor
          ? e.radius * (e.rangeRadiusFactor ?? 0.35)
          : 0;
      const rear = meta ? meta.rear : 0;
      const side = meta ? meta.side : 0;
      const maxReach =
        sight +
        (this.stepActive
          ? isBlue
            ? this.redMaxRadius
            : this.blueMaxRadius
          : 2) +
        2 +
        1e-6;
      if (this.stepActive && !buildingsOnly) {
        if (this.stepPositionsDirty) this.refreshStepPositions();
        const xs = isBlue ? this.redX : this.blueX;
        const ys = isBlue ? this.redY : this.blueY;
        const rs = isBlue ? this.redR : this.blueR;
        const flags = isBlue ? this.redFlags : this.blueFlags;
        const len = candidates.length;
        for (let i = 0; i < len; i++) {
          const f = flags[i];
          if (!hitsAir && (f & 1) !== 0) continue;
          const dx = xs[i] - ex;
          const dy = ys[i] - ey;
          const dxU = dx * 1000;
          const dyU = dy * 1000;
          const candidate = candidates[i];
          const raw = dxU * dxU + dyU * dyU - (candidate.targetScoreBias ?? 0);
          const nearbyScore = raw > 0 ? raw : 0;
          if (nearbyScore - nearbyDistance >= -1e-4) continue;
          const cr = rs[i];
          const reach = sight + cr + ((f & 2) !== 0 ? 2 : 0);
          const reachU = reach * 1000;
          if (nearbyScore - reachU * reachU > 1e-4) continue;
          if (minimum > 0) {
            const inner = zeroRadiusFactor
              ? minimum
              : Math.abs(minimum + ownAttackRadius - cr);
            const innerU = inner * 1000;
            if (nearbyScore - innerU * innerU < -1e-4) continue;
          }
          const behind = isBlue ? dy : -dy;
          if (rear > 0 && behind > Math.max(0, reach - rear) + 1e-9) continue;
          if (
            side > 0 &&
            (dx < 0 ? -dx : dx) > Math.max(0, reach - side) + 1e-9
          )
            continue;
          if (
            candidate.hp <= 0 ||
            (hasBurrow && candidate.deploy <= 0 && candidate.burrow?.phase === "hidden") ||
            (isMortar &&
              distLt(
                ex,
                ey,
                candidate.x,
                candidate.y,
                minimumAttackDistance(e, candidate, mortar.minimumRange),
              ))
          )
            continue;
          nearby = candidate;
          nearbyDistance = nearbyScore;
        }
      } else {
        const stepActive = this.stepActive;
        for (let i = 0; i < candidates.length; i++) {
          const candidate = candidates[i];
          if (
            candidate.hp <= 0 ||
            (!stepActive &&
              (candidate.team === e.team ||
                (buildingsOnly && candidate.kind === "troop"))) ||
            (!hitsAir && candidate.air) ||
            (hasBurrow &&
              candidate.deploy <= 0 &&
              candidate.burrow?.phase === "hidden")
          )
            continue;
          const cx = candidate.x;
          const dx = cx - ex;
          if (!hasScoreBias && (dx > maxReach || dx < -maxReach)) continue;
          const cy = candidate.y;
          const dy = cy - ey;
          if (!hasScoreBias && (dy > maxReach || dy < -maxReach)) continue;
          if (
            isMortar &&
            dist(e, candidate) <
              minimumAttackDistance(e, candidate, mortar.minimumRange)
          )
            continue;
          const dxU = (ex - cx) * 1000;
          const dx2 = dxU * dxU;
          if (!hasScoreBias && dx2 >= nearbyDistance) continue;
          const dyU = (ey - cy) * 1000;
          const raw = hasScoreBias
            ? dx2 + dyU * dyU - (candidate.targetScoreBias ?? 0)
            : dx2 + dyU * dyU;
          const nearbyScore = raw > 0 ? raw : 0;
          // Strictly smaller keeps the first entity on ties, matching stable sort.
          if (nearbyScore - nearbyDistance >= -1e-4) continue;
          const extra = candidate.kind === "tower" ? 2 : 0;
          const reach = sight + candidate.radius + extra;
          const reachSq = (reach * 1000) ** 2;
          if (nearbyScore - reachSq > 1e-4) continue;
          if (minimum > 0) {
            const inner = zeroRadiusFactor
              ? minimum
              : Math.abs(minimum + ownAttackRadius - candidate.radius);
            if (nearbyScore - (inner * 1000) ** 2 < -1e-4) continue;
          }
          const behind = isBlue ? dy : -dy;
          if (rear > 0 && behind > Math.max(0, reach - rear) + 1e-9) continue;
          if (
            side > 0 &&
            (dx < 0 ? -dx : dx) > Math.max(0, reach - side) + 1e-9
          )
            continue;
          nearby = candidate;
          nearbyDistance = nearbyScore;
        }
      }
    } else {
      const ownAttackRadius = usePrimaryGeometry ? attackRadius(e) : 0;
      const profile = usePrimaryGeometry ? primaryViewerProfile(e) : undefined;
      for (let i = 0; i < candidates.length; i++) {
        const candidate = candidates[i];
        if (
          candidate.hp <= 0 ||
          (candidate.deploy <= 0 && candidate.burrow?.phase === "hidden") ||
          candidate.team === e.team ||
          (candidate.air && !hitsAir) ||
          (buildingsOnly && candidate.kind === "troop") ||
          (isMortar &&
            dist(e, candidate) <
              minimumAttackDistance(e, candidate, mortar.minimumRange))
        )
          continue;
        const distance = dist(e, candidate);
        const edgeDistance = distance - candidate.radius;
        const nearbyScore = usePrimaryScore
          ? primaryTargetScore(e, candidate)
          : edgeDistance;
        // Strictly smaller keeps the first entity on ties, matching stable sort.
        if (
          comparePrimaryScores(e, nearbyScore, nearbyDistance) < 0 &&
          (usePrimaryGeometry
            ? primaryCandidateVisibleWithScore(
                e,
                candidate,
                sight,
                profile,
                usePrimaryScore
                  ? nearbyScore
                  : primaryTargetScore(e, candidate),
                ownAttackRadius,
              )
            : distance <= sight + candidate.radius)
        ) {
          nearby = candidate;
          nearbyDistance = nearbyScore;
        }
        if (
          !useDistantTargets &&
          e.kind === "troop" &&
          candidate.kind !== "troop" &&
          edgeDistance < structureDistance
        ) {
          structure = candidate;
          structureDistance = edgeDistance;
        }
      }
    }
    let target = nearby;
    if (!target) {
      if (useDistantTargets && e.kind === "troop") {
        if (this.stepActive) {
          const destination =
            e.team === "blue"
              ? this.redPrincessCount <= 2
                ? distantTargetFromTowers(
                    e,
                    this.redKing,
                    this.redPrincess0,
                    this.redPrincess1,
                  )
                : distantTarget(e, this.redTowers)
              : this.bluePrincessCount <= 2
                ? distantTargetFromTowers(
                    e,
                    this.blueKing,
                    this.bluePrincess0,
                    this.bluePrincess1,
                  )
                : distantTarget(e, this.blueTowers);
          if (destination && destination.hp > 0) target = destination;
        } else {
          const destination = distantTarget(e, this.entities);
          if (destination && destination.hp > 0) target = destination;
        }
      } else target = structure;
    }
    return target;
  }
  private cancelAttack(e: Entity) {
    this.cancelAudio(e);
    e.pendingAttack = undefined;
    if (e.attackPausedByStun) {
      if (this.rulesVersion < 64) delete e.attackPausedByStun;
      else e.attackPausedByStun = undefined;
    }
    if (e.banditRecovery) e.banditRecovery = undefined;
    e.inferno = undefined;
    e.attack = 0;
    e.cooldown = 0;
  }
  private interruptAttackForStun(e: Entity) {
    if (!canPauseAttack(e)) this.cancelAttack(e);
    else if (!e.attackPausedByStun && (e.pendingAttack || e.cooldown > 0 || e.attack > 0)) {
      this.cancelAudio(e);
      e.attackPausedByStun = true;
    }
  }
  private isHidden(e: Entity) {
    return e.deploy <= 0 && e.burrow?.phase === "hidden";
  }
  private updateTesla(e: Entity) {
    const state = e.burrow!;
    const enemies = this.stepActive
      ? e.team === "blue"
        ? this.redEntities
        : this.blueEntities
      : this.entities;
    let threat = false;
    for (let i = 0; i < enemies.length; i++) {
      const target = enemies[i];
      if (this.validTarget(e, target) && this.inRange(e, target)) {
        threat = true;
        break;
      }
    }
    if (threat) {
      state.idle = 0;
      if (state.exposure < 1) {
        if (state.phase !== "rising")
          this.emitAudio("appear", e.team, audioProfile(e), e.id);
        state.phase = "rising";
        state.exposure = Math.min(1, state.exposure + STEP / 0.8);
        if (state.exposure >= 1 - 1e-8) state.exposure = 1;
        this.cancelAttack(e);
      }
      if (state.exposure === 1) {
        state.phase = "exposed";
        return true;
      }
    } else {
      state.idle += STEP;
      this.cancelAttack(e);
      e.target = null;
      if (state.idle >= 0.8 && state.exposure > 0) {
        if (state.phase !== "sinking")
          this.emitAudio("hide", e.team, audioProfile(e), e.id);
        state.phase = "sinking";
        state.exposure = Math.max(0, state.exposure - STEP / 0.8);
        if (state.exposure < 1e-8) state.exposure = 0;
      }
      if (state.exposure === 0) state.phase = "hidden";
    }
    return false;
  }
  private stepSpecialBuilding(
    e: Entity,
    hitSpeed: number,
    raged: boolean,
    slowed: boolean,
    rulesVersion: number,
  ): boolean {
    if (e.card === "elixir-collector") {
      const productionStep =
        rulesVersion >= 60
          ? STEP *
            (raged ? rage.spawnSpeedMultiplier : 1) *
            (slowed ? iceWizard.spawnSpeedMultiplier : 1)
          : STEP;
      e.spawnTimer -= productionStep;
      if (e.spawnTimer <= 1e-8) {
        e.spawnTimer += elixirCollector.generateInterval;
        e.attack =
          (elixirCollector.frames - elixirCollector.actionFrame - 1) /
          elixirCollector.fps;
        this.players[e.team].elixir = Math.min(
          10,
          this.players[e.team].elixir + elixirCollector.collectAmount,
        );
        this.emitAudio(
          "collect",
          e.team,
          "elixir-collector",
          e.id,
          undefined,
          { x: e.x, y: e.y },
        );
      }
      return true;
    }
    if (e.card === "goblin-hut") {
      e.spawnTimer -= STEP * hitSpeed;
      if (e.spawnTimer <= 1e-8) {
        e.spawnTimer += goblinHut.spawnPause;
        this.spawn(
          "spear-goblins",
          e.team,
          e.x,
          e.y + (e.team === "blue" ? -1 : 1) * goblinHut.spawnRadius,
          true,
          1,
        );
      }
      return true;
    }
    if (e.card === "tombstone") {
      e.spawnTimer -= STEP * hitSpeed;
      if (e.spawnTimer <= 1e-8) {
        e.spawnTimer += tombstone.spawnPause;
        this.spawn(
          "skeletons",
          e.team,
          e.x,
          e.y + (e.team === "blue" ? -1 : 1) * tombstone.spawnRadius,
          true,
          1,
        );
      }
      return true;
    }
    if (e.card === "furnace" || e.card === "barbarian-hut") {
      const fire = e.card === "furnace";
      const rules = fire ? furnace : barbarianHut;
      const unit: CardId = fire ? "fire-spirits" : "barbarians";
      const deploy =
        (fire ? furnace.spiritDeployTime : barbarianHut.unitDeployTime) +
        (rulesVersion < 18
          ? fire
            ? furnace.spiritDeployDelay
            : barbarianHut.unitDeployDelay
          : 0);
      if (e.spawnBurst !== undefined) {
        e.spawnBurst -= STEP * hitSpeed;
        if (e.spawnBurst <= 1e-8) {
          e.spawnBurst = undefined;
          this.spawn(
            unit,
            e.team,
            e.x + 0.22,
            e.y + (e.team === "blue" ? -1 : 1) * rules.spawnRadius,
            true,
            deploy,
          );
        }
      }
      e.spawnTimer -= STEP * hitSpeed;
      if (e.spawnTimer <= 1e-8) {
        e.spawnTimer += rules.spawnPause + rules.spawnInterval;
        e.spawnBurst = rules.spawnInterval;
        this.spawn(
          unit,
          e.team,
          e.x - 0.22,
          e.y + (e.team === "blue" ? -1 : 1) * rules.spawnRadius,
          true,
          deploy,
        );
      }
      return true;
    }
    if (e.card === "tesla" && e.burrow && !this.updateTesla(e)) return true;
    return false;
  }
  private stepSparkyPreload(
    e: Entity,
    meta: CardHotMeta | undefined,
    cooldownBefore: number,
    hitSpeed: number,
  ): Entity | undefined {
    const preloadTarget = e.nativeSparkyPreload
      ? this.acquireTarget(e, meta)
      : undefined;
    const loadRate = sparkyLoadRate(
      e,
      !!preloadTarget && this.inRange(e, preloadTarget),
      hitSpeed,
    );
    if (e.nativeSparkyPreload && !e.pendingAttack)
      e.cooldown = Math.max(0, cooldownBefore - STEP * loadRate);
    const before = e.sparkyCharge ?? 0;
    const charge = Math.min(sparky.sourceLoadTime, before + STEP * loadRate);
    e.sparkyCharge = charge;
    const q = sparky.sourceLoadTime * 0.25;
    if (before < q && charge >= q)
      this.emitAudio("load-1", e.team, "sparky", e.id);
    if (before < q * 2 && charge >= q * 2)
      this.emitAudio("load-2", e.team, "sparky", e.id);
    if (before < q * 3 && charge >= q * 3)
      this.emitAudio("load-3", e.team, "sparky", e.id);
    if (before < sparky.sourceLoadTime && charge >= sparky.sourceLoadTime)
      this.emitAudio("load-ready", e.team, "sparky", e.id);
    return preloadTarget;
  }
  private stepLegacySummoner(
    e: Entity,
    raged: boolean,
    slowed: boolean,
    rulesVersion: number,
  ) {
    if (e.card === "witch") {
      e.spawnTimer -=
        STEP *
        (raged ? rage.spawnSpeedMultiplier : 1) *
        (slowed ? iceWizard.spawnSpeedMultiplier : 1);
      if (e.spawnTimer <= 0) {
        e.spawnTimer = 7;
        this.emitAudio("summon", e.team, audioProfile(e), e.id);
        for (let i = 0; i < 3; i++)
          this.spawn(
            "skeletons",
            e.team,
            clamp(e.x + (i - 1) * 0.6, 0.6, 17.4),
            clamp(e.y + (e.team === "blue" ? -0.8 : 0.8), 0.8, 31.2),
          );
      }
    } else if (e.card === "night-witch") {
      e.spawnTimer -=
        STEP *
        (raged ? rage.spawnSpeedMultiplier : 1) *
        (slowed ? iceWizard.spawnSpeedMultiplier : 1);
      if (e.spawnTimer <= 1e-8) {
        e.spawnTimer += nightWitch.spawn.pause;
        this.emitAudio("summon", e.team, "night-witch", e.id, undefined, {
          x: e.x,
          y: e.y,
        });
        this.emit("spell", e.team, e.x, e.y, "night-witch", 0, {
          effect: "summon:night-witch",
        });
        for (let i = 0; i < nightWitch.spawn.count; i++) {
          const side = i - (nightWitch.spawn.count - 1) / 2;
          this.spawn(
            "bats",
            e.team,
            clamp(e.x + side * nightWitch.spawn.radius * 1.2, 0.6, 17.4),
            clamp(e.y + (e.team === "blue" ? -0.5 : 0.5), 0.8, 31.2),
            true,
            deploymentTime("bats", rulesVersion),
          );
        }
      }
    }
  }
  private resumeStunnedAttack(e: Entity, rulesVersion: number) {
    if (rulesVersion < 64) delete e.attackPausedByStun;
    else e.attackPausedByStun = undefined;
    const pending = e.pendingAttack;
    e.target = null;
    if (pending) {
      const target = resumeAttackTarget(
        e,
        e.team === "blue" ? this.redEntities : this.blueEntities,
      );
      if (target) {
        e.target = target.id;
        if (pending.target !== target.id) pending.retargetedByStun = true;
        pending.target = target.id;
      } else this.cancelAttack(e);
    }
  }
  private stepBanditTargetless(e: Entity, hitSpeed: number) {
    if (e.nativeBanditTargetReset && e.banditRecovery) {
      advanceBanditRecovery(e.banditRecovery, STEP, hitSpeed, "targetless");
      resetMovement(e);
      return;
    }
    if (e.nativeBanditCadence && e.banditRecovery?.elapsedMs)
      e.banditRecovery = undefined;
    if (e.banditRecovery)
      advanceBanditRecovery(e.banditRecovery, STEP, hitSpeed, false);
    resetMovement(e);
  }
  private stepBanditDashCheck(
    e: Entity,
    target: Entity,
    hitSpeed: number,
    committedCycle: boolean,
  ): boolean {
    if (
      e.nativeBanditCadence &&
      !e.nativeBanditTransitions &&
      e.banditRecovery?.elapsedMs &&
      !this.inRange(e, target)
    )
      e.banditRecovery = undefined;
    if (e.dashReentry && this.inRange(e, target)) e.dashReentry = undefined;
    if (
      !e.pendingAttack &&
      !committedCycle &&
      ((e.nativeBanditTransitions && e.banditRecovery) ||
        e.dashReentry ||
        ((e.dashCooldown ?? 0) <= 1e-8 && e.cooldown <= 1e-8))
    ) {
      const distance = dist(e, target) - target.radius;
      const admitted = e.nativeBanditStartup
        ? !e.dashAttraction && banditChargeInRange(e, target)
        : distance >= bandit.dash.minimum && distance <= bandit.dash.maximum;
      if (admitted) {
        if (e.banditRecovery)
          advanceBanditRecovery(e.banditRecovery, STEP, hitSpeed, false);
        if (e.dashReentry) e.dashReentry = undefined;
        if (e.nativeBanditStartup) {
          const frameTime = bandit.dash.startup.stepMs / 1000;
          const before = (this.tick - 1) * STEP;
          e.dashCharge = {
            target: target.id,
            remainingMs: bandit.dash.startup.chargeMs,
            carry: Math.max(
              0,
              before - Math.floor((before + 1e-8) / frameTime) * frameTime,
            ),
          };
          this.advanceBanditCharge(e, target, hitSpeed);
        } else this.beginBanditDash(e, target);
        return true;
      }
    }
    if (
      e.nativeBanditTransitions &&
      !e.nativeBanditTargetReset &&
      e.banditRecovery?.elapsedMs &&
      !committedCycle &&
      !this.inRange(e, target)
    )
      e.banditRecovery = undefined;
    return false;
  }
  private stepBanditInRange(
    e: Entity,
    target: Entity,
    hitSpeed: number,
    banditCycleReleased: boolean,
  ): boolean {
    if (e.nativeBanditOrdinary && !e.banditRecovery && e.cooldown <= 1e-8) {
      const frameTime = bandit.dash.startup.stepMs / 1000;
      const before = (this.tick - 1) * STEP;
      e.banditRecovery = {
        elapsedMs: 0,
        reloadMs: 0,
        carry: Math.max(
          0,
          before - Math.floor((before + 1e-8) / frameTime) * frameTime,
        ),
        ...(e.nativeBanditTargetReset ? { target: target.id } : {}),
      };
    }
    if (e.banditRecovery) {
      const continuing =
        e.nativeBanditCadence && e.banditRecovery.elapsedMs > 0;
      if (continuing) {
        if (e.nativeBanditTargetReset)
          this.previewBanditRecovery(e, e.banditRecovery);
        const released =
          !banditCycleReleased &&
          advanceBanditRecovery(e.banditRecovery, STEP, hitSpeed);
        if (e.nativeBanditTargetReset && released) {
          delete e.banditRecovery.animating;
          e.cooldown = Math.max(
            0,
            e.interval - Math.min(e.interval, combatTraits(e).windup),
          );
          this.releaseAttack(e, target, chargedAttackDamage(e));
          resetMovement(e);
          return true;
        }
        this.previewBanditRecovery(e, e.banditRecovery);
        resetMovement(e);
        // Keep choosing a target until the next attack's preparation starts.
        if (!e.banditRecovery.animating) return true;
      }
      e.pendingAttack = {
        target: target.id,
        damage: chargedAttackDamage(e),
        remaining: banditRecoveryRemaining(e.banditRecovery, hitSpeed),
        recovery: e.banditRecovery,
      };
      e.banditRecovery = undefined;
      resetMovement(e);
      if (!continuing) this.advanceBanditRecoveryAttack(e, hitSpeed);
      return true;
    }
    return false;
  }
  private updateCombat(
    entityCount = this.entities.length,
    projectileCount = this.projectiles.length,
  ) {
    const rulesVersion = this.rulesVersion;
    const hasSummoner = this.stepHasSummoner;
    const hasBandit = this.stepHasBandit;
    const hasSparky = this.stepHasSparky;
    const hasInferno = this.stepHasInferno;
    const now = this.time;
    const entities = this.entities;
    const entityMeta = this.entityMeta;
    for (let entityIdx = 0; entityIdx < entityCount; entityIdx++) {
      const e = entities[entityIdx];
      if (e.hp <= 0) continue;
      // Fast path for sleeping King Towers and idle out-of-sight Princess Towers.
      if (
        e.kind === "tower" &&
        e.stun <= 0 &&
        e.deploy <= 0 &&
        (e.activation ?? 0) <= 0 &&
        !e.rage &&
        !e.slow &&
        e.pendingAttack === undefined &&
        e.attackPausedByStun === undefined
      ) {
        if (
          !e.active &&
          rulesVersion >= 64 &&
          e.attack <= 0 &&
          e.cooldown <= 0 &&
          e.inferno === undefined &&
          e.banditRecovery === undefined &&
          (this.audioAttacks.size === 0 || !this.audioAttacks.has(e.id))
        ) {
          e.age += STEP;
          continue;
        }
        if (
          e.active &&
          !this.stepHasScoreBias &&
          !this.stepPositionsDirty &&
          e.nativePrimaryScore &&
          e.nativePrimaryGeometry &&
          e.nativeDistantTargets
        ) {
          const isBlue = e.team === "blue";
          const maxSight =
            (e.sightRange ?? acquisitionSight(e)) +
            (isBlue ? this.redMaxRadius : this.blueMaxRadius) +
            2 +
            1e-6;
          const oppMinY = isBlue ? this.redMinY : this.blueMinY;
          const oppMaxY = isBlue ? this.redMaxY : this.blueMaxY;
          if (e.y + maxSight < oppMinY || e.y - maxSight > oppMaxY) {
            e.age += STEP;
            if (e.attack > 0) {
              const na = e.attack - STEP;
              e.attack = na > 0 ? na : 0;
            }
            if (e.cooldown > 0) {
              const nc = e.cooldown - STEP;
              e.cooldown = nc > 0 ? nc : 0;
            }
            e.target = null;
            e.move = 0;
            continue;
          }
        }
      }
      const meta = entityMeta[entityIdx];
      const isBandit = hasBandit && e.card === "bandit";
      const isSparky = hasSparky && e.card === "sparky";
      const raged = !!e.rage;
      const slowed = !!e.slow;
      if (
        rulesVersion >= 19 &&
        e.kind === "troop" &&
        (raged || slowed || e.stun > STEP || e.animationTime !== undefined)
      )
        advanceAnimationClock(e, now);
      const hitSpeed =
        !raged && !slowed
          ? 1
          : rulesVersion >= 23 &&
              hasInferno &&
              (e.card === "inferno-tower" || e.card === "inferno-dragon")
            ? infernoAttackRate(raged, slowed)
            : attackClockRate(e, raged, slowed);
      const nextStun = e.stun > 0 ? Math.max(0, e.stun - STEP) : e.stun;
      const paused = nextStun > 0 && canPauseAttack(e);
      e.age += STEP;
      if (!paused && e.attack > 0) {
        const nextAttack = e.attack - STEP * hitSpeed;
        e.attack = nextAttack > 0 ? nextAttack : 0;
      }
      const cooldownBefore = e.cooldown;
      if (!paused && cooldownBefore > 0) {
        const cooldownRate =
          isSparky && e.nativeSparkyPreload && !e.pendingAttack
            ? sparkyLoadRate(e, false, hitSpeed)
            : hitSpeed;
        const nextCooldown = cooldownBefore - STEP * cooldownRate;
        e.cooldown = nextCooldown > 0 ? nextCooldown : 0;
      }
      let preloadTarget: Entity | undefined;
      if (isBandit) {
        e.dashCooldown = Math.max(0, (e.dashCooldown ?? 0) - STEP);
        if (e.dashAttraction !== undefined) {
          e.dashAttraction = Math.max(0, e.dashAttraction - STEP);
          if (e.dashAttraction <= 1e-8) e.dashAttraction = undefined;
        }
      }
      if (e.stun > 0) e.stun = nextStun;
      const summoner =
        hasSummoner && rulesVersion >= 21 ? meta?.summon : undefined;
      if (e.deploy > 0) {
        e.deploy -= STEP;
        if (e.card === "electro-wizard" && e.deploy <= 1e-8) {
          e.deploy = 0;
          this.electroDeployZap(e);
        }
        // The native summoner guard can continue on deployment's expiry frame.
        if (summoner && e.deploy <= 1e-8) e.deploy = 0;
        else continue;
      }
      if (e.kind === "building" && e.lifetime) {
        this.hurt(e, (e.maxHp / e.lifetime) * STEP, true);
        if (e.hp <= 0) continue;
      }
      if (e.kind === "tower" && (e.activation ?? 0) > 0) {
        e.activation = Math.max(0, e.activation! - STEP);
        if (e.activation < 1e-8) e.activation = 0;
        this.cancelAttack(e);
        continue;
      }
      if (isBandit && e.dash) {
        if (e.nativeBanditTransitions && e.banditRecovery)
          advanceBanditRecovery(e.banditRecovery, STEP, hitSpeed, false, true);
        this.advanceBanditDash(e);
        this.syncStepPosition(e, entityIdx);
        continue;
      }
      if (e.stun > 0) {
        this.interruptAttackForStun(e);
        if (isSparky) {
          e.sparkyCharge = 0;
          e.cooldown = sparky.sourceLoadTime;
        }
        resetMovement(e);
        continue;
      }
      if (!e.active) {
        if (
          rulesVersion < 64 ||
          e.cooldown > 0 ||
          e.attack > 0 ||
          e.pendingAttack !== undefined ||
          e.inferno !== undefined ||
          e.attackPausedByStun !== undefined ||
          e.banditRecovery !== undefined ||
          (this.audioAttacks.size > 0 && this.audioAttacks.has(e.id))
        )
          this.cancelAttack(e);
        continue;
      }
      if (summoner) {
        const spawn = advanceSummonClock(
          e,
          summoner,
          STEP *
            (raged ? rage.spawnSpeedMultiplier : 1) *
            (slowed ? iceWizard.spawnSpeedMultiplier : 1),
        );
        if (spawn) this.emitSummon(e, summoner, spawn);
        if (e.kind === "building") continue;
      }
      if (
        e.kind === "building" &&
        (rulesVersion < 21 ||
          e.card === "elixir-collector" ||
          e.card === "tesla") &&
        this.stepSpecialBuilding(e, hitSpeed, raged, slowed, rulesVersion)
      )
        continue;
      if (isSparky)
        preloadTarget = this.stepSparkyPreload(e, meta, cooldownBefore, hitSpeed);
      if (
        hasInferno &&
        (e.card === "inferno-dragon" || e.card === "inferno-tower")
      ) {
        this.updateInferno(e, hitSpeed);
        continue;
      }
      if (
        rulesVersion < 21 &&
        !summoner &&
        (e.card === "witch" || e.card === "night-witch")
      )
        this.stepLegacySummoner(e, raged, slowed, rulesVersion);
      if (isBandit && e.dashCharge) {
        const chargingRaw = this.findEntity(e.dashCharge.target);
        const chargingTarget =
          chargingRaw && this.validTarget(e, chargingRaw)
            ? chargingRaw
            : undefined;
        if (this.advanceBanditCharge(e, chargingTarget, hitSpeed)) {
          if (e.banditRecovery)
            advanceBanditRecovery(e.banditRecovery, STEP, hitSpeed, false);
          continue;
        }
      }
      if (isBandit && e.nativeBanditTargetReset) this.syncBanditReference(e);
      let banditCycleReleased = false;
      if (e.attackPausedByStun) this.resumeStunnedAttack(e, rulesVersion);
      if (e.pendingAttack) {
        const pending = e.pendingAttack;
        const previous = this.findEntity(pending.target);
        const target =
          previous && this.validTarget(e, previous) ? previous : undefined;
        const lost =
          !!e.nativeLostAttack &&
          (!previous || previous.hp <= 0) &&
          (e.nativeLostAttack === "self" || !!pending.lastPoint);
        const committed =
          isBandit &&
          e.nativeBanditTransitions &&
          banditOrdinaryCommitted(pending.recovery);
        if (
          (!target && !lost) ||
          (target &&
            !committed &&
            !(e.nativePendingRange
              ? pendingAttackInRange(e, target)
              : this.inRange(e, target)))
        ) {
          const waiting =
            isBandit && e.nativeBanditTransitions && target
              ? pending.recovery
              : undefined;
          this.cancelAttack(e);
          if (waiting) {
            delete waiting.animating;
            e.banditRecovery = waiting;
          }
        } else {
          if (target && e.nativeLostAttack === "point")
            pending.lastPoint = { x: target.x, y: target.y };
          if (pending.recovery) {
            if (!this.advanceBanditRecoveryAttack(e, hitSpeed)) continue;
            // Resume the shared ordinary cadence from its post-windup phase.
            e.cooldown = Math.max(
              0,
              e.interval - Math.min(e.interval, combatTraits(e).windup),
            );
          } else {
            pending.remaining -= STEP * hitSpeed;
            if (pending.remaining > 1e-8) continue;
          }
          if (isBandit && e.nativeBanditCadence && pending.recovery) {
            delete pending.recovery.animating;
            e.banditRecovery = pending.recovery;
            banditCycleReleased = true;
          }
          e.pendingAttack = undefined;
          this.releaseAttack(
            e,
            target,
            pending.damage,
            e.nativeLostAttack === "self" ? e : pending.lastPoint,
          );
        }
      }
      if (isBandit && e.nativeBanditTransitions && banditCycleReleased) {
        resetMovement(e);
        continue;
      }
      const target =
        isSparky && e.nativeSparkyPreload
          ? preloadTarget
          : this.acquireTarget(e, meta);
      if (isBandit && e.nativeBanditTargetReset && e.banditRecovery)
        bindBanditRecovery(
          e.banditRecovery,
          target?.id,
          !!target && this.inRange(e, target),
        );
      if (!target) {
        if (isBandit) this.stepBanditTargetless(e, hitSpeed);
        else resetMovement(e);
        continue;
      }
      const committedCycle =
        isBandit &&
        !!e.nativeBanditTransitions &&
        banditOrdinaryCommitted(e.banditRecovery);
      if (
        isBandit &&
        this.stepBanditDashCheck(e, target, hitSpeed, committedCycle)
      )
        continue;
      if (this.inRange(e, target) || committedCycle) {
        if (
          isBandit &&
          this.stepBanditInRange(e, target, hitSpeed, banditCycleReleased)
        )
          continue;
        if (e.cooldown <= 1e-8) {
          const damage = chargedAttackDamage(e);
          resetMovement(e);
          e.cooldown = e.interval;
          e.attack = e.interval;
          const windup = meta
            ? meta.windup
            : e.card === "tower"
              ? e.king
                ? KING_PROFILE_META.windup
                : PRINCESS_PROFILE_META.windup
              : CARD_META[e.card].windup;
          const remaining = Math.max(STEP, Math.min(e.interval, windup));
          e.pendingAttack =
            e.nativeLostAttack === "point"
              ? {
                  target: target.id,
                  remaining,
                  damage,
                  lastPoint: { x: target.x, y: target.y },
                }
              : {
                  target: target.id,
                  remaining,
                  damage,
                };
          this.beginAudio(e);
        }
      } else if (e.kind === "troop") {
        if (isBandit && e.banditRecovery)
          advanceBanditRecovery(
            e.banditRecovery,
            STEP,
            hitSpeed,
            false,
            !!e.nativeBanditTargetReset,
          );
        const prevX = e.x,
          prevY = e.y;
        advanceMovement(e, target);
        if (e.x !== prevX || e.y !== prevY) this.syncStepPosition(e, entityIdx);
      }
    }
    this.updateProjectiles(
      rulesVersion >= 43 ? projectileCount : this.projectiles.length,
    );
  }
  private retainBanditRecovery(e: Entity, clock: BanditRecoveryClock, removed: boolean) {
    this.cancelAttack(e);
    delete clock.animating;
    bindBanditRecovery(clock, undefined, true, removed);
    e.banditRecovery = clock;
  }
  private syncBanditReference(e: Entity) {
    const clock = e.pendingAttack?.recovery ?? e.banditRecovery;
    const reference = clock?.target ?? e.pendingAttack?.target;
    if (!clock || reference === undefined) return;
    clock.target ??= reference;
    const previous = this.findEntity(reference);
    if (!previous || previous.hp <= 0 || !this.validTarget(e, previous))
      this.retainBanditRecovery(e, clock, !previous || previous.hp <= 0);
  }
  private advanceBanditRecoveryAttack(e: Entity, rate: number) {
    const pending = e.pendingAttack!, clock = pending.recovery!;
    const released = advanceBanditRecovery(clock, STEP, rate);
    this.previewBanditRecovery(e, clock);
    pending.remaining = released ? 0 : banditRecoveryRemaining(clock, rate);
    return released;
  }
  private previewBanditRecovery(e: Entity, clock: BanditRecoveryClock) {
    const elapsedMs = e.nativeBanditCadence
      ? clock.elapsedMs % (bandit.sourceHitSpeed * 1000) : clock.elapsedMs;
    const preparationMs = (bandit.sourceHitSpeed - Math.min(e.interval, combatTraits(e).windup)) * 1000;
    if (!clock.animating && elapsedMs >= preparationMs) {
      clock.animating = true;
      e.attack = Math.max(0, e.interval - (elapsedMs - preparationMs) / 1000);
      this.beginAudio(e);
    }
  }
  private advanceBanditCharge(e: Entity, target: Entity | undefined, hitSpeed: number) {
    const charge = e.dashCharge!;
    if (!target || e.dashAttraction || !banditChargeInRange(e, target, true)) {
      e.dashCharge = undefined;
      e.target = null;
      if (e.nativeBanditTargetReset && e.banditRecovery) {
        const previous = this.findEntity(e.banditRecovery.target);
        this.retainBanditRecovery(e, e.banditRecovery, !previous || previous.hp <= 0);
      }
      resetMovement(e);
      return false;
    }
    const frameTime = bandit.dash.startup.stepMs / 1000;
    charge.carry = Math.min(frameTime, Math.max(0,
      Number.isFinite(charge.carry) ? charge.carry : 0)) + STEP;
    while (charge.carry + 1e-8 >= frameTime) {
      charge.carry = Math.max(0, charge.carry - frameTime);
      if (!charge.started) {
        charge.started = true;
        this.emitAudio("dash-start", e.team, "bandit", e.id);
        this.emit("spell", e.team, e.x, e.y, "bandit", e.id,
          { effect: "dash-charge:bandit" });
      }
      charge.remainingMs = Math.max(0,
        charge.remainingMs - Math.round(bandit.dash.startup.stepMs * hitSpeed));
      if (charge.remainingMs <= 0) {
        e.dashCharge = undefined;
        this.beginBanditDash(e, target, e.nativeBanditReentry ? charge.carry : 0);
        break;
      }
    }
    resetMovement(e);
    return true;
  }
  private beginBanditDash(e: Entity, target: Entity, carry = 0) {
    if (e.banditRecovery && !e.nativeBanditTransitions) e.banditRecovery = undefined;
    e.dash = { target: target.id, elapsed: 0,
      remaining: bandit.dash.maximum / banditDashSpeed(e) + STEP,
      ...(e.nativeBanditGoal ? { goal: banditDashGoal(e, target), carry } : {}) };
    resetMovement(e);
    if (!e.nativeBanditStartup) this.emitAudio("dash-start", e.team, "bandit", e.id);
    this.emitAudio("dash-travel", e.team, "bandit", e.id);
    this.emit("spell", e.team, e.x, e.y, "bandit", e.id,
      { effect: e.nativeBanditStartup ? "dash-launch:bandit" : "dash-start:bandit" });
  }
  private advanceBanditDash(e: Entity) {
    const dash = e.dash!;
    const targetRaw = this.findEntity(dash.target);
    const target =
      targetRaw && this.validTarget(e, targetRaw) ? targetRaw : undefined;
    if (e.nativeBanditGoal && dash.goal) {
      const frameTime = bandit.dash.goal.stepMs / 1000;
      dash.carry = Math.min(frameTime, Math.max(0,
        Number.isFinite(dash.carry) ? dash.carry! : 0)) + STEP;
      while (dash.carry + 1e-8 >= frameTime) {
        dash.carry = Math.max(0, dash.carry - frameTime);
        const frame = banditGoalFrame(e, dash.goal, target, (point) => ({
          x: clamp(point.x, 0.5, 17.5), y: clamp(point.y, 0.6, 31.4),
        }));
        e.x = frame.x; e.y = frame.y;
        dash.elapsed += frameTime;
        dash.remaining -= frameTime;
        if (frame.landed || dash.remaining <= 1e-8) {
          this.finishBanditDash(e, target, frame.hit);
          break;
        }
      }
      return;
    }
    const contact = target && this.inRange(e, target);
    if (!target || contact || dash.remaining <= 1e-8) {
      this.finishBanditDash(e, target, !!contact);
      return;
    }
    const dx = target.x - e.x, dy = target.y - e.y;
    const distance = Math.hypot(dx, dy) || 1;
    const travel = Math.min(distance, banditDashSpeed(e) * STEP);
    e.x = clamp(e.x + dx / distance * travel, 0.5, 17.5);
    e.y = clamp(e.y + dy / distance * travel, 0.6, 31.4);
    dash.elapsed += STEP;
    dash.remaining -= STEP;
    if (this.inRange(e, target)) this.advanceBanditDash(e);
  }
  private finishBanditDash(e: Entity, target: Entity | undefined, hit: boolean) {
    if (e.nativeBanditRecovery) e.banditRecovery = { elapsedMs: 0,
      reloadMs: hit ? bandit.sourceLoadTime * 1000 : 0, carry: e.dash?.carry ?? 0,
      ...(e.nativeBanditTargetReset && target ? { target: target.id } : {}) };
    e.dash = undefined;
    if (e.nativeBanditReentry) e.dashReentry = true;
    e.dashCooldown = bandit.dash.cooldown;
    e.cooldown = e.interval;
    resetMovement(e);
    this.emitAudio("dash-end", e.team, "bandit", e.id);
    this.emit("spell", e.team, e.x, e.y, "bandit", e.id,
      { effect: "dash-end:bandit" });
    if (target && hit) {
      const damage = Math.round(bandit.dash.damage * 1.1 ** 2);
      this.hurt(target, damage, false, false, !!e.nativeBanditGoal);
      this.emit("hit", e.team, target.x, target.y, "bandit", damage,
        { effect: "hit-special:bandit" });
      this.emitAudio("impact-special", e.team, "bandit", e.id);
    }
  }
  /** Preserve existing child placement/art; only the source clock changes. */
  private emitSummon(e: Entity, profile: SummonProfile,
    wave: { index: number; count: number; startsWave: boolean }) {
    if (wave.startsWave && e.card === "witch")
      this.emitAudio("summon", e.team, audioProfile(e), e.id);
    if (wave.startsWave && e.card === "night-witch") {
      this.emitAudio("summon", e.team, "night-witch", e.id,
        undefined, { x: e.x, y: e.y });
      this.emit("spell", e.team, e.x, e.y, "night-witch", 0,
        { effect: "summon:night-witch" });
    }
    for (let i = 0; i < wave.count; i++) {
      const index = wave.index + i;
      let x = e.x, y = e.y;
      let deploy = 1;
      const direction = e.team === "blue" ? -1 : 1;
      if (e.card === "witch") {
        x = clamp(e.x + (index - 1) * 0.6, 0.6, 17.4);
        y = clamp(e.y + direction * 0.8, 0.8, 31.2);
      } else if (e.card === "night-witch") {
        x = clamp(e.x + (index - (profile.count - 1) / 2) * nightWitch.spawn.radius * 1.2, 0.6, 17.4);
        y = clamp(e.y + direction * 0.5, 0.8, 31.2);
        deploy = deploymentTime("bats", this.rulesVersion);
      } else {
        const rules = e.card === "goblin-hut" ? goblinHut : e.card === "tombstone" ? tombstone : e.card === "furnace" ? furnace : barbarianHut;
        y = e.y + direction * rules.spawnRadius;
        if (e.card === "furnace" || e.card === "barbarian-hut")
          x += index === 0 ? -0.22 : 0.22;
        if (e.card === "furnace") deploy = furnace.spiritDeployTime;
        if (e.card === "barbarian-hut") deploy = barbarianHut.unitDeployTime;
      }
      this.spawnChild(e, profile.child as CardId, x, y, true, deploy);
    }
  }
  private updateInferno(e: Entity, hitSpeed: number) {
    const card = e.card === "inferno-tower" ? "inferno-tower" : "inferno-dragon";
    const target = this.acquireTarget(e);
    if (!target || !this.inRange(e, target)) {
      this.cancelAttack(e);
      if (target) this.moveToward(e, target);
      else resetMovement(e);
      return;
    }
    if (!e.inferno || e.inferno.target !== target.id) {
      this.cancelAttack(e);
      e.inferno = {
        target: target.id,
        elapsed: 0,
        hitTimer: e.interval,
        stage: 0,
      };
      this.beginAudio(e);
    }
    const lock = e.inferno;
    resetMovement(e);
    if (this.rulesVersion >= 23) {
      advanceInfernoClock(card, lock, STEP, !!e.rage, !!e.slow);
    } else {
      const source = infernoProfile(card);
      lock.elapsed += STEP;
      lock.stage = lock.elapsed >= source.stageDurations[0] + source.stageDurations[1]
        ? 2 : lock.elapsed >= source.stageDurations[0] ? 1 : 0;
      lock.hitTimer -= STEP * hitSpeed;
    }
    if (lock.hitTimer > 1e-8) return;
    lock.hitTimer += e.interval;
    e.attack = e.interval;
    const damage = infernoDamage(card, lock.stage);
    this.hurt(target, damage);
    this.emit("hit", e.team, target.x, target.y, e.card, damage, {
      height: projectileHitHeight(target),
    });
    this.emitImpactAudio(e, damage);
    if (target.hp <= 0) this.cancelAttack(e);
  }
  private electroDeployZap(e: Entity) {
    // The archived spawn references Zap at level index 8. The historical
    // Common upgrade curve is reconstructed as 10% per index.
    const damage = Math.round(
      electroWizard.deployZap.sourceDamage *
      1.1 ** electroWizard.deployZap.levelIndex,
    );
    for (const target of this.entities) {
      if (!this.validTarget(e, target) ||
          dist(e, target) >= electroWizard.deployZap.radius + target.radius)
        continue;
      this.hurt(target, projectileCrownDamage("zap", target, damage, 0.4));
      if (target.hp > 0 && !target.dash) {
        target.stun = Math.max(target.stun, electroWizard.deployZap.stun);
        this.interruptAttackForStun(target);
        target.move = 0;
      }
    }
    this.emit("hit", e.team, e.x, e.y, "zap", damage);
    this.emitAudio("impact", e.team, "zap");
  }
  private releaseAttack(e: Entity, target: Entity | undefined, damage: number, point?: Point) {
    this.audioAttacks.delete(e.id);
    const aim = target ?? point;
    if (!aim || (!target && !e.nativeLostAttack)) return;
    if (e.card === "executioner") {
      // Shared flight geometry selects source range initialization for new
      // bodies and retains the historical extension for older replays.
      const { start, end: turn, duration } = attackFlight(e, aim)!;
      const height = projectileMuzzleHeight(e, entityVisualHeight(e)) ?? executioner.projectile.height;
      this.projectiles.push({
        id: this.nextId++, team: e.team, x: e.x, y: e.y,
        tx: turn.x, ty: turn.y, turn, target: null, damage,
        remaining: duration, duration, splash: 0, air: true,
        style: "executioner", stun: 0, source: e.id,
        flight: start, speed: executioner.projectile.speed,
        elapsed: 0, homing: false,
        fromHeight: height,
        toHeight: height,
        arc: 0, rollHits: [], returning: false,
      });
      this.audioProjectiles.set(this.projectiles.at(-1)!.id, audioProfile(e));
      this.emitAudio("launch", e.team, audioProfile(e), e.id, undefined, { x: e.x, y: e.y });
      return;
    }
    if (e.card === "bowler") {
      const {
        start: { x, y },
        end: { x: tx, y: ty },
        duration,
      } = attackFlight(e, aim)!;
      const height = projectileMuzzleHeight(e, entityVisualHeight(e)) ?? 0.9;
      const p: Projectile = {
        id: this.nextId++, team: e.team, x, y, tx, ty, target: null,
        damage, remaining: duration, duration, splash: 0, air: false,
        style: "bowler", stun: 0, source: e.id, flight: { x, y },
        speed: bowler.projectile.speed, elapsed: 0, homing: false,
        fromHeight: height, toHeight: height, arc: 0,
        knockback: bowler.projectile.knockback, rollHits: [],
      };
      this.projectiles.push(p);
      this.audioProjectiles.set(p.id, audioProfile(e));
      this.emitAudio("launch", e.team, audioProfile(e), e.id, undefined, { x: e.x, y: e.y });
      return;
    }
    if (!target) {
      if (e.nativeLostAttack === "self") this.releaseAreaAttack(e, damage, this.attackSplash(e.card));
      else this.releaseProjectileAttack(e, undefined, aim, damage);
      return;
    }
    if (e.card === "sparky") {
      e.sparkyCharge = 0;
      const { start, duration } = attackFlight(e, target)!;
      this.projectiles.push({
        id: this.nextId++, team: e.team, x: e.x, y: e.y,
        tx: target.x, ty: target.y, target: target.id, damage,
        remaining: duration, duration, splash: sparky.projectile.radius,
        air: false, style: "sparky", stun: 0, source: e.id,
        knockback: sparky.pushback,
        flight: start, speed: sparky.projectile.speed,
        elapsed: 0, homing: true,
        fromHeight: projectileMuzzleHeight(e, entityVisualHeight(e)) ?? sparky.projectileStart.height,
        toHeight: target.kind === "tower" ? 1.8 : 0.6, arc: 0,
      });
      this.audioProjectiles.set(this.projectiles.at(-1)!.id, audioProfile(e));
      this.emitAudio("launch", e.team, "sparky", e.id, undefined,
        { x: e.x, y: e.y });
      return;
    }
    if (e.card === "battle-ram") {
      this.hurt(target, damage);
      this.emit("hit", e.team, target.x, target.y, "battle-ram", damage);
      this.emitImpactAudio(e, damage);
      this.hurt(e, e.hp);
      return;
    }
    if (e.card === "dark-prince") {
      for (const victim of this.entities) {
        if (!this.validTarget(e, victim) ||
            dist(victim, target) > darkPrince.splash + victim.radius) continue;
        this.hurt(victim, damage);
        this.emit("hit", e.team, victim.x, victim.y, "dark-prince", damage);
        this.emitImpactAudio(e, damage);
      }
      return;
    }
    if (e.card === "electro-wizard") {
      if (e.nativeExtraTargets) {
        const strike = (victim: Entity) => {
          if (victim.hp <= 0) return;
          this.hurt(victim, damage);
          if (victim.hp > 0 && !victim.dash) {
            victim.stun = Math.max(victim.stun, electroWizard.stun);
            this.interruptAttackForStun(victim);
            victim.move = 0;
          }
          this.emit("hit", e.team, victim.x, victim.y, "electro-wizard", damage, {
            origin: { x: e.x, y: e.y, height: 1.5 },
            height: projectileHitHeight(victim),
          });
          this.emitImpactAudio(e, damage);
        };
        strike(target);
        // Primary damage/death spawns precede the native additional-hit scan.
        const extra = electroExtraTarget(e, target, this.entities);
        if (extra && e.hp > 0 && !this.winner) strike(extra);
        return;
      }
      const targets = [
        target,
        ...this.entities
          .filter((candidate) =>
            candidate.id !== target.id &&
            this.validTarget(e, candidate) &&
            this.inRange(e, candidate),
          )
          .sort((a, b) => dist(e, a) - dist(e, b))
          .slice(0, electroWizard.targets - 1),
      ];
      for (const victim of targets) {
        this.hurt(victim, damage);
        if (victim.hp > 0 && !victim.dash) {
          victim.stun = Math.max(victim.stun, electroWizard.stun);
          this.interruptAttackForStun(victim);
          victim.move = 0;
        }
        this.emit("hit", e.team, victim.x, victim.y, "electro-wizard", damage, {
          origin: { x: e.x, y: e.y, height: 1.5 },
          height: projectileHitHeight(victim),
        });
        this.emitImpactAudio(e, damage);
      }
      return;
    }
    const splash = this.attackSplash(e.card);
    const traits = combatTraits(e);
    const p = traits.projectile;
    if (p || e.card === "balloon" || e.card === "tesla") {
      this.releaseProjectileAttack(e, target, target, damage);
    } else if (splash) {
      this.releaseAreaAttack(e, damage, splash);
    } else {
      const dealt = e.card === "miner" && target.kind === "tower"
        ? Math.round(damage * miner.crownTowerDamageFraction)
        : damage;
      this.hurt(target, dealt);
      this.emit("hit", e.team, target.x, target.y, e.card, dealt);
      this.emitImpactAudio(e, dealt);
    }
  }
  private releaseProjectileAttack(e: Entity, target: Entity | undefined, aim: Point, damage: number) {
    const card = e.card === "tower" ? null : CARD_MAP[e.card];
    const splash = this.attackSplash(e.card);
    const p = combatTraits(e).projectile;
    const {
      start: { x: launchX, y: launchY },
      speed,
      duration,
    } = attackFlight(e, aim)!;
    const defaultFromHeight =
      e.kind === "tower"
        ? e.king
          ? 3.1
          : 3.5
        : e.card === "balloon"
          ? 3.8
          : e.card === "tesla"
            ? 1.8
            : e.card === "cannon"
              ? 1.1
              : e.card === "mortar"
                ? 1
                : e.card === "bomb-tower"
                  ? 4.5
                : e.card === "x-bow"
                  ? xBow.projectileStartHeight
              : e.air
                ? 2.3
                : 0.8;
    const fromHeight = projectileMuzzleHeight(e, entityVisualHeight(e)) ?? entityProjectileStartHeight(e) ?? defaultFromHeight;
    this.projectiles.push({
      id: this.nextId++,
      team: e.team,
      x: launchX,
      y: launchY,
      tx: aim.x,
      ty: aim.y,
      target: target?.id ?? null,
      damage,
      remaining: duration,
      duration,
      splash,
      air: e.kind === "tower" || !!card?.hitsAir,
      style: e.kind === "tower" ? (e.king ? "cannonball" : "arrow") : e.card,
      stun: e.card === "ice-spirit" ? iceSpirit.freezeDuration : 0,
      source: e.id,
      ...(e.card === "ice-wizard" ? { slow: iceWizard.slowDuration } : {}),
      flight: { x: launchX, y: launchY },
      speed,
      elapsed: 0,
      homing: p?.homing ?? true,
      fromHeight,
      toHeight: projectileHitHeight(target),
      arc:
        e.card === "balloon" || e.card === "tesla"
          ? 0
          : (p?.gravity ?? 0) / 100,
    });
    this.audioProjectiles.set(this.projectiles.at(-1)!.id, audioProfile(e));
    if (e.card === "ice-spirit" || e.card === "fire-spirits")
      this.hurt(e, e.hp);
    if (e.card === "princess") {
      // The archived character fires one damaging custom first projectile
      // and four copies of PrincessProjectileDeco without damage.
      const first = this.projectiles.at(-1)!;
      const goals = projectileVolley(e, aim, (bound) => Math.floor(volleyRandom(e, this.seed) * bound))?.slice(1)
        ?? [-2, -1, 1, 2].map((offset) => ({
          x: clamp(aim.x + offset * 0.38, 0.5, 17.5),
          y: clamp(aim.y + Math.abs(offset) * 0.14, 0.6, 31.4),
        }));
      for (const { x: tx, y: ty } of goals) {
        const childFlight = e.nativeProjectileMuzzle ? attackFlight(e, { x: tx, y: ty })! : undefined;
        const duration = childFlight?.duration ?? Math.max(
          STEP,
          dist(e, { x: tx, y: ty }) / (speed ?? 1),
        );
        this.projectiles.push({
          ...first,
          id: this.nextId++,
          ...(childFlight ? { x: childFlight.start.x, y: childFlight.start.y } : {}),
          tx,
          ty,
          target: null,
          damage: 0,
          splash: 0,
          remaining: duration,
          duration,
          flight: childFlight ? { ...childFlight.start } : { x: e.x, y: e.y },
          decorative: true,
        });
      }
    }
    this.emitAudio("launch", e.team, audioProfile(e), e.id, undefined, {
      x: e.x,
      y: e.y,
    });
  }
  private releaseAreaAttack(e: Entity, damage: number, splash: number) {
    const enemies = this.stepActive
      ? e.team === "blue"
        ? this.redEntities
        : this.blueEntities
      : this.entities;
    for (let i = 0; i < enemies.length; i++) {
      const v = enemies[i];
      if (this.validTarget(e, v) && distLe(v.x, v.y, e.x, e.y, splash + v.radius))
        this.hurt(v, damage);
    }
    this.emit("hit", e.team, e.x, e.y, e.card, damage);
    this.emitImpactAudio(e, damage);
  }
  private updateProjectiles(projectileLimit = this.projectiles.length) {
    if (projectileLimit === 0) return;
    let hasExpired = false;
    for (let projIdx = 0; projIdx < projectileLimit; projIdx++) {
      const p = this.projectiles[projIdx];
      if (p.delay && p.delay > 1e-8) {
        p.delay = Math.max(0, p.delay - STEP);
        continue;
      }
      const targetRaw = this.findEntity(p.target);
      const target =
        targetRaw && targetRaw.hp > 0 && !this.isHidden(targetRaw)
          ? targetRaw
          : undefined;
      const style = p.style;
      const isSpecial = SPECIAL_PROJECTILE_STYLES[style] === true;
      const prevFx = p.flight ? p.flight.x : 0;
      const prevFy = p.flight ? p.flight.y : 0;
      if (p.homing && target) {
        p.tx = target.x;
        p.ty = target.y;
        p.toHeight = projectileHitHeight(target);
      }
      p.elapsed = (p.elapsed ?? 0) + STEP;
      if (p.speed && p.flight) {
        const dx = p.tx - p.flight.x,
          dy = p.ty - p.flight.y,
          distance = Math.hypot(dx, dy);
        const travel = Math.min(distance, p.speed * STEP);
        if (distance > 0) {
          p.flight.x += (dx / distance) * travel;
          p.flight.y += (dy / distance) * travel;
        }
        p.remaining = Math.max(0, (distance - travel) / p.speed);
        p.duration = p.elapsed + p.remaining;
      } else {
        p.remaining = Math.max(0, p.remaining - STEP);
        if (p.flight) {
          const progress = Math.min(1, p.elapsed / p.duration);
          p.flight.x = p.x + (p.tx - p.x) * progress;
          p.flight.y = p.y + (p.ty - p.y) * progress;
        }
      }
      if (isSpecial) {
        if (style === "miner-travel") {
          if (p.remaining <= 1e-8) {
            hasExpired = true;
            this.spawn("miner", p.team, p.tx, p.ty);
            this.emit("deploy", p.team, p.tx, p.ty, "miner");
          }
          continue;
        }
        if (style === "rage-bottle") {
          if (p.remaining <= 1e-8) {
            p.remaining = 0;
            hasExpired = true;
            const duration = leveledAreaDuration("lumberjack", this.rulesVersion);
            this.areas.push({
              id: this.nextId++, team: p.team, card: "rage",
              x: p.tx, y: p.ty,
              radius: lumberjack.deathBottle.radius,
              duration,
              remaining: duration,
              ...(this.rulesVersion >= 60 ? { rageAffectsStructures: true } : {}),
            });
            this.emit("hit", p.team, p.tx, p.ty, "lumberjack", 0,
              { effect: "bottle:lumberjack" });
            this.emit("spell", p.team, p.tx, p.ty, "rage");
            this.projectileAudio(p);
          }
          continue;
        }
        if (style === "log-launch") {
          if (p.remaining <= 1e-8) {
            const range = Math.min(
              log.rollingRange,
              p.team === "blue" ? p.ty - 0.6 : 31.4 - p.ty,
            );
            const ty = p.ty + (p.team === "blue" ? -range : range);
            const duration = range / log.rollingSpeed;
            this.projectiles.push({
              id: this.nextId++,
              team: p.team,
              x: p.tx,
              y: p.ty,
              tx: p.tx,
              ty,
              target: null,
              damage: p.damage,
              remaining: duration,
              duration,
              splash: 0,
              air: false,
              style: "log",
              stun: 0,
              source: 0,
              flight: { x: p.tx, y: p.ty },
              speed: log.rollingSpeed,
              elapsed: 0,
              fromHeight: 0.45,
              toHeight: 0.45,
              arc: 0,
              knockback: log.knockback,
              towerDamageFraction: log.crownTowerDamageFraction,
              rollHits: [],
            });
            this.emitAudio("launch", p.team, "log");
            p.remaining = 0;
            hasExpired = true;
          }
          continue;
        }
        if (style === "log") {
          if (
            Math.floor((p.elapsed ?? 0) * 2) >
            Math.floor(((p.elapsed ?? 0) - STEP) * 2)
          )
            this.emitAudio("launch", p.team, "log");
          const oldY = p.flight ? prevFy : p.y;
          const newY = p.flight?.y ?? p.ty;
          const minY = oldY < newY ? oldY : newY;
          const maxY = oldY > newY ? oldY : newY;
          const enemies = this.stepActive
            ? p.team === "blue"
              ? this.redEntities
              : this.blueEntities
            : this.entities;
          for (let ei = 0; ei < enemies.length; ei++) {
            const e = enemies[ei];
            if (
              e.hp <= 0 ||
              e.team === p.team ||
              e.air ||
              this.isHidden(e) ||
              p.rollHits!.includes(e.id) ||
              Math.abs(e.x - p.x) >= log.collisionHalfWidth + e.radius ||
              e.y < minY - log.collisionRadius - e.radius ||
              e.y > maxY + log.collisionRadius + e.radius
            )
              continue;
            p.rollHits!.push(e.id);
            this.hurt(
              e,
              projectileCrownDamage(
                "log", e, p.damage, log.crownTowerDamageFraction,
              ),
            );
            this.emit("hit", p.team, e.x, e.y, "log", p.damage);
            this.emitAudio("impact", p.team, "log");
            if (e.hp > 0 && e.kind === "troop") {
              this.knockback(
                e,
                { x: e.x, y: e.y + (p.team === "blue" ? 1 : -1) },
                log.knockback,
              );
            }
          }
          if (p.remaining <= 1e-8) {
            this.emit("hit", p.team, p.tx, p.ty, "log", 0, { effect: "log-die" });
            this.emitAudio("impact-special", p.team, "log");
            p.remaining = 0;
            hasExpired = true;
          }
          continue;
        }
        if (style === "bowler") {
          const to = p.flight!;
          const dx = to.x - prevFx, dy = to.y - prevFy;
          const segment = dx * dx + dy * dy;
          const enemies = this.stepActive
            ? p.team === "blue"
              ? this.redEntities
              : this.blueEntities
            : this.entities;
          for (let ei = 0; ei < enemies.length; ei++) {
            const victim = enemies[ei];
            if (victim.hp <= 0 || victim.team === p.team || victim.air ||
                this.isHidden(victim) || p.rollHits!.includes(victim.id)) continue;
            const progress = segment > 0
              ? clamp(((victim.x - prevFx) * dx + (victim.y - prevFy) * dy) / segment, 0, 1)
              : 0;
            const nearestX = prevFx + dx * progress;
            const nearestY = prevFy + dy * progress;
            if (Math.hypot(victim.x - nearestX, victim.y - nearestY) >
                bowler.projectile.radius + victim.radius) continue;
            p.rollHits!.push(victim.id);
            this.hurt(victim, p.damage);
            this.emit("hit", p.team, victim.x, victim.y, "bowler", p.damage);
            this.emitAudio("impact", p.team, "bowler", p.source);
            if (victim.hp > 0 && victim.kind === "troop")
              this.knockback(victim, {
                x: victim.x - (p.tx - p.x) / p.duration / bowler.projectile.speed,
                y: victim.y - (p.ty - p.y) / p.duration / bowler.projectile.speed,
              }, p.knockback ?? 0);
          }
          if (p.remaining <= 1e-8) {
            this.emit("hit", p.team, p.tx, p.ty, "bowler", 0, { effect: "hit:bowler" });
            this.projectileAudio(p);
            if (p.remaining <= 0) hasExpired = true;
          }
          continue;
        }
        if (style === "executioner") {
          const to = p.flight!;
          const dx = to.x - prevFx, dy = to.y - prevFy;
          const segment = dx * dx + dy * dy;
          const enemies = this.stepActive
            ? p.team === "blue"
              ? this.redEntities
              : this.blueEntities
            : this.entities;
          for (let ei = 0; ei < enemies.length; ei++) {
            const victim = enemies[ei];
            if (victim.hp <= 0 || victim.team === p.team || this.isHidden(victim) ||
                p.rollHits!.includes(victim.id)) continue;
            const progress = segment > 0
              ? clamp(((victim.x - prevFx) * dx + (victim.y - prevFy) * dy) / segment, 0, 1)
              : 0;
            const nearestX = prevFx + dx * progress;
            const nearestY = prevFy + dy * progress;
            if (Math.hypot(victim.x - nearestX, victim.y - nearestY) >
                executioner.projectile.radius + victim.radius) continue;
            p.rollHits!.push(victim.id);
            this.hurt(victim, p.damage);
            this.emit("hit", p.team, victim.x, victim.y, "executioner", p.damage);
            this.emitAudio("impact", p.team, "executioner", p.source);
          }
          if (p.remaining <= 1e-8) {
            if (!p.returning) {
              p.returning = true;
              p.rollHits = [];
              p.tx = p.x;
              p.ty = p.y;
              p.remaining = Math.hypot(p.flight!.x - p.x, p.flight!.y - p.y) /
                executioner.projectile.speed;
              p.duration = p.elapsed! + p.remaining;
            } else {
              this.emit("hit", p.team, p.x, p.y, "executioner", 0,
                { effect: "axe-die" });
              p.remaining = 0;
              hasExpired = true;
            }
          }
          continue;
        }
        if (style === "goblin-barrel") {
          if (p.remaining <= 1e-8) {
            const formation = this.rulesVersion >= 33 ? barrelFormation({ x: p.tx, y: p.ty }, p.team) : undefined;
            for (let i = 0; i < goblinBarrel.spawnCount; i++) {
              const angle =
                -Math.PI / 2 + (i * Math.PI * 2) / goblinBarrel.spawnCount;
              const spread = goblinBarrel.landingRadius / 3;
              this.spawn(
                goblinBarrel.spawnCard as CardId,
                p.team,
                clamp(formation?.[i].x ?? p.tx + Math.cos(angle) * spread, 0.6, 17.4),
                clamp(formation?.[i].y ?? p.ty + Math.sin(angle) * spread, 0.8, 31.2),
                true, 1, 0, p.tx,
              );
              this.entities.at(-1)!.deploy = goblinBarrel.spawnDeployTime;
              if (this.rulesVersion >= 29) {
                this.entities.at(-1)!.targetScoreBias = barrelTargetScoreBias(i);
                if (this.stepActive) this.stepHasScoreBias = true;
              }
            }
            this.emit("hit", p.team, p.tx, p.ty, "goblin-barrel", 0);
            this.projectileAudio(p);
            p.remaining = 0;
            hasExpired = true;
          }
          continue;
        }
      }
      if (p.remaining > 1e-8) continue;
      p.remaining = 0;
      hasExpired = true;
      const point = { x: p.tx, y: p.ty };
      if (p.splash > 0) {
        // A death-triggered spawn begins after this impact. Do not include
        // newborn troops in the same damage packet that killed their parent.
        const enemies = this.stepActive
          ? p.team === "blue"
            ? this.redEntities
            : this.blueEntities
          : this.entities;
        const snapshotCount = enemies.length;
        for (let i = 0; i < snapshotCount; i++) {
          const e = enemies[i];
          if (
            e.hp <= 0 ||
            this.isHidden(e) ||
            e.team === p.team ||
            (e.air && !p.air) ||
            !distLt(e.x, e.y, point.x, point.y, p.splash + e.radius)
          )
            continue;
          this.hurt(
            e,
            p.source === 0
              ? projectileCrownDamage(
                  p.style, e, p.damage, p.towerDamageFraction ?? 0.3,
                )
              : p.damage,
          );
          if (e.hp <= 0) continue;
          if (p.stun && !e.dash) {
            e.stun = Math.max(e.stun, p.stun);
            this.interruptAttackForStun(e);
            resetMovement(e);
          }
          if (p.slow) {
            e.slow ??= { remaining: 0 };
            e.slow.remaining = Math.max(e.slow.remaining, p.slow);
            this.stepHasBuffed = true;
          }
          if (p.knockback) this.knockback(e, point, p.knockback);
        }
      } else if (target) this.hurt(target, p.damage);
      this.emit(
        "hit",
        p.team,
        point.x,
        point.y,
        GENERIC_PROJECTILE_STYLES.has(p.style)
          ? undefined
          : (p.style as CardId),
        p.damage,
        {
          origin:
            p.style === "tesla"
              ? { x: p.x, y: p.y, height: p.fromHeight ?? 1.5 }
              : undefined,
          height: p.toHeight ?? 0.6,
          ...(p.style === "bomb" ? { effect: "balloon-bomb" as const } : {}),
          ...(p.style === "giant-skeleton-bomb"
            ? { effect: "giant-skeleton-bomb" as const } : {}),
          ...(p.style === "arrows"
            ? {
                arrowVolley: {
                  projectileId: p.id,
                  staggered: p.delay !== undefined,
                },
              }
            : {}),
        },
      );
      if (p.style === "giant-skeleton-bomb")
        this.emitAudio("death-impact", p.team, "giant-skeleton", p.source,
          undefined, point);
      else this.projectileAudio(p);
    }
    if (hasExpired && this.projectiles.length > 0) {
      let activeProjectiles = 0;
      for (let i = 0; i < this.projectiles.length; i++) {
        const p = this.projectiles[i];
        if (p.remaining > 0) this.projectiles[activeProjectiles++] = p;
      }
      this.projectiles.length = activeProjectiles;
    }
  }
  private knockback(e: Entity, origin: Point, distance: number) {
    if (e.kind !== "troop" || combatTraits(e).ignoresKnockback) return;
    const dx = e.x - origin.x,
      dy = e.y - origin.y,
      length = Math.hypot(dx, dy);
    const x = clamp(
      e.x + (length > 0.001 ? dx / length : 0) * distance,
      0.5,
      17.5,
    );
    let y = clamp(
      e.y +
        (length > 0.001 ? dy / length : e.team === "blue" ? 1 : -1) * distance,
      0.6,
      31.4,
    );
    if (
      !e.air &&
      e.card !== "hog-rider" &&
      y > 14.8 &&
      y < 17.2 &&
      Math.min(Math.abs(x - 4), Math.abs(x - 14)) > 0.95
    )
      y = e.y < 16 ? 14.8 : 17.2;
    e.x = x;
    e.y = y;
    this.stepPositionsDirty = true;
    this.cancelAttack(e);
    resetMovement(e);
  }
  private moveToward(e: Entity, target: Entity) {
    advanceMovement(e, target);
  }
  private separateGroup(
    group: Entity[],
    len: number,
    nativeArmy: true | undefined,
  ) {
    if (len > this.sepX.length) {
      let cap = this.sepX.length;
      while (cap < len) cap *= 2;
      this.sepX = new Float64Array(cap);
      this.sepY = new Float64Array(cap);
      this.sepR = new Float64Array(cap);
      this.sepCellX = new Int8Array(cap);
      this.sepCellY = new Int8Array(cap);
    }
    const xs = this.sepX;
    const ys = this.sepY;
    const rs = this.sepR;
    let maxR = 0;
    let minR = Infinity;
    if (len >= 20) {
      const words = (len + 31) >>> 5;
      const xMaskSize = words * 18;
      const yMaskSize = words << 5;
      if (this.sepXMask.length < xMaskSize) {
        this.sepXMask = new Uint32Array(xMaskSize);
        this.sepYMask = new Uint32Array(yMaskSize);
      } else {
        this.sepXMask.fill(0, 0, xMaskSize);
        this.sepYMask.fill(0, 0, yMaskSize);
      }
      if (this.sepXOcc.length < words) {
        this.sepXOcc = new Uint32Array(words);
        this.sepYOcc = new Uint32Array(words);
      } else {
        this.sepXOcc.fill(0, 0, words);
        this.sepYOcc.fill(0, 0, words);
      }
      const xMask = this.sepXMask;
      const yMask = this.sepYMask;
      const xOcc = this.sepXOcc;
      const yOcc = this.sepYOcc;
      const cellX = this.sepCellX;
      const cellY = this.sepCellY;
      for (let i = 0; i < len; i++) {
        const e = group[i];
        const x = e.x;
        const y = e.y;
        const r = e.radius;
        xs[i] = x;
        ys[i] = y;
        rs[i] = r;
        if (r > maxR) maxR = r;
        if (r < minR) minR = r;
        const cx = x < 0 ? 0 : x >= 18 ? 17 : x | 0;
        const cy = y < 0 ? 0 : y >= 32 ? 31 : y | 0;
        cellX[i] = cx;
        cellY[i] = cy;
        const w = i >>> 5;
        const bit = 1 << (i & 31);
        xMask[w * 18 + cx] |= bit;
        yMask[(w << 5) + cy] |= bit;
        xOcc[w] |= 1 << cx;
        yOcc[w] |= 1 << cy;
      }
      const uniform = minR === maxR;
      const uniformMin = (maxR + maxR) * 0.86;
      const uniformMinSq = uniformMin * uniformMin * (1 + 1e-12);
      for (let i = 0; i < len - 1; i++) {
        const ar = rs[i];
        const arMaxMin = uniform ? uniformMin : (ar + maxR) * 0.86;
        const pad = arMaxMin + 1e-9;
        let ax = xs[i];
        let ay = ys[i];
        let a: Entity | undefined;
        const axm = ax - pad;
        const axp = ax + pad;
        const aym = ay - pad;
        const ayp = ay + pad;
        let x0 = axm < 0 ? 0 : axm >= 18 ? 17 : axm | 0;
        let x1 = axp < 0 ? 0 : axp >= 18 ? 17 : axp | 0;
        let y0 = aym < 0 ? 0 : aym >= 32 ? 31 : aym | 0;
        let y1 = ayp < 0 ? 0 : ayp >= 32 ? 31 : ayp | 0;
        let xRangeMask = (0xffffffff >>> (31 - x1)) & (~0 << x0);
        let yRangeMask = (0xffffffff >>> (31 - y1)) & (~0 << y0);
        const startWord = i >>> 5;
        const startBit = i & 31;
        for (let w = startWord; w < words; w++) {
          if (w === startWord && startBit === 31) continue;
          let occY = yOcc[w] & yRangeMask;
          if (occY === 0) continue;
          let occX = xOcc[w] & xRangeMask;
          if (occX === 0) continue;
          const yOff = w << 5;
          let ym: number;
          if ((occY & (occY - 1)) === 0) {
            ym = yMask[yOff + 31 - Math.clz32(occY)];
          } else if (y1 - y0 === 1) {
            ym = yMask[yOff + y0] | yMask[yOff + y1];
          } else if (y1 - y0 === 2) {
            ym = yMask[yOff + y0] | yMask[yOff + y0 + 1] | yMask[yOff + y1];
          } else {
            ym = 0;
            while (occY !== 0) {
              const lo = occY & -occY;
              occY ^= lo;
              ym |= yMask[yOff + 31 - Math.clz32(lo)];
            }
          }
          if (w === startWord) ym &= (~0) << (startBit + 1);
          if (ym === 0) continue;
          const xOff = w * 18;
          let xm: number;
          if ((occX & (occX - 1)) === 0) {
            xm = xMask[xOff + 31 - Math.clz32(occX)];
          } else if (x1 - x0 === 1) {
            xm = xMask[xOff + x0] | xMask[xOff + x1];
          } else if (x1 - x0 === 2) {
            xm = xMask[xOff + x0] | xMask[xOff + x0 + 1] | xMask[xOff + x1];
          } else {
            xm = 0;
            while (occX !== 0) {
              const lo = occX & -occX;
              occX ^= lo;
              xm |= xMask[xOff + 31 - Math.clz32(lo)];
            }
          }
          let bits = xm & ym;
          const base = w << 5;
          while (bits !== 0) {
            const lowest = bits & -bits;
            const tz = 31 - Math.clz32(lowest);
            bits ^= lowest;
            const j = base + tz;
            const bx = xs[j];
            const dxRaw = ax - bx;
            if (dxRaw >= arMaxMin || dxRaw <= -arMaxMin) continue;
            const by = ys[j];
            const dyRaw = ay - by;
            if (dyRaw >= arMaxMin || dyRaw <= -arMaxMin) continue;
            let min = arMaxMin;
            let minSq = uniformMinSq;
            if (!uniform) {
              min = (ar + rs[j]) * 0.86;
              if (dxRaw >= min || dxRaw <= -min || dyRaw >= min || dyRaw <= -min)
                continue;
              minSq = min * min * (1 + 1e-12);
            }
            if (dxRaw * dxRaw + dyRaw * dyRaw > minSq) continue;
            const d = Math.hypot(dxRaw, dyRaw);
            const coincident = d <= 0.001 && nativeArmy;
            if (d < min && (d > 0.001 || coincident)) {
              a ??= group[i];
              const b = group[j];
              const axis = (a.id ^ b.id) & 1;
              const push = (min - d) * 0.18,
                dx = (coincident ? axis : dxRaw / d) * push,
                dy = (coincident ? 1 - axis : dyRaw / d) * push;
              let t = ax + dx;
              ax = t < 0.5 ? 0.5 : t > 17.5 ? 17.5 : t;
              t = bx - dx;
              const nbx = t < 0.5 ? 0.5 : t > 17.5 ? 17.5 : t;
              xs[j] = nbx;
              b.x = nbx;
              t = ay + dy;
              ay = t < 0.6 ? 0.6 : t > 31.4 ? 31.4 : t;
              t = by - dy;
              const nby = t < 0.6 ? 0.6 : t > 31.4 ? 31.4 : t;
              ys[j] = nby;
              b.y = nby;
              const ncxJ = nbx < 0 ? 0 : nbx >= 18 ? 17 : nbx | 0;
              const ocxJ = cellX[j];
              if (ncxJ !== ocxJ) {
                if ((xMask[xOff + ocxJ] ^= lowest) === 0) xOcc[w] ^= 1 << ocxJ;
                xMask[xOff + ncxJ] |= lowest;
                xOcc[w] |= 1 << ncxJ;
                cellX[j] = ncxJ;
              }
              const ncyJ = nby < 0 ? 0 : nby >= 32 ? 31 : nby | 0;
              const ocyJ = cellY[j];
              if (ncyJ !== ocyJ) {
                if ((yMask[yOff + ocyJ] ^= lowest) === 0) yOcc[w] ^= 1 << ocyJ;
                yMask[yOff + ncyJ] |= lowest;
                yOcc[w] |= 1 << ncyJ;
                cellY[j] = ncyJ;
              }
              const naxm = ax - pad;
              const naxp = ax + pad;
              const naym = ay - pad;
              const nayp = ay + pad;
              const nx0 = naxm < 0 ? 0 : naxm >= 18 ? 17 : naxm | 0;
              const nx1 = naxp < 0 ? 0 : naxp >= 18 ? 17 : naxp | 0;
              const ny0 = naym < 0 ? 0 : naym >= 32 ? 31 : naym | 0;
              const ny1 = nayp < 0 ? 0 : nayp >= 32 ? 31 : nayp | 0;
              if (nx0 !== x0 || nx1 !== x1 || ny0 !== y0 || ny1 !== y1) {
                x0 = nx0;
                x1 = nx1;
                y0 = ny0;
                y1 = ny1;
                xRangeMask = (0xffffffff >>> (31 - x1)) & (~0 << x0);
                yRangeMask = (0xffffffff >>> (31 - y1)) & (~0 << y0);
                if (tz < 31) {
                  let nOccX = xOcc[w] & xRangeMask;
                  let nOccY = yOcc[w] & yRangeMask;
                  if (nOccX === 0 || nOccY === 0) {
                    bits = 0;
                  } else {
                    let nxm = 0;
                    while (nOccX !== 0) {
                      const lo = nOccX & -nOccX;
                      nOccX ^= lo;
                      nxm |= xMask[xOff + 31 - Math.clz32(lo)];
                    }
                    let nym = 0;
                    while (nOccY !== 0) {
                      const lo = nOccY & -nOccY;
                      nOccY ^= lo;
                      nym |= yMask[yOff + 31 - Math.clz32(lo)];
                    }
                    bits = (nxm & nym) & ((~0) << (tz + 1));
                  }
                } else {
                  bits = 0;
                }
              }
            }
          }
        }
        if (a !== undefined) {
          a.x = ax;
          a.y = ay;
        }
      }
      return;
    }
    for (let i = 0; i < len; i++) {
      const e = group[i];
      const r = e.radius;
      xs[i] = e.x;
      ys[i] = e.y;
      rs[i] = r;
      if (r > maxR) maxR = r;
      if (r < minR) minR = r;
    }
    if (minR === maxR) {
      const min = (maxR + maxR) * 0.86;
      const minSq = min * min * (1 + 1e-12);
      for (let i = 0; i < len - 1; i++) {
        let ax = xs[i];
        let ay = ys[i];
        let a: Entity | undefined;
        for (let j = i + 1; j < len; j++) {
          const bx = xs[j];
          const dxRaw = ax - bx;
          if (dxRaw >= min || dxRaw <= -min) continue;
          const by = ys[j];
          const dyRaw = ay - by;
          if (dyRaw >= min || dyRaw <= -min) continue;
          if (dxRaw * dxRaw + dyRaw * dyRaw > minSq) continue;
          const d = Math.hypot(dxRaw, dyRaw);
          const coincident = d <= 0.001 && nativeArmy;
          if (d < min && (d > 0.001 || coincident)) {
            a ??= group[i];
            const b = group[j];
            const axis = (a.id ^ b.id) & 1;
            const push = (min - d) * 0.18,
              dx = (coincident ? axis : dxRaw / d) * push,
              dy = (coincident ? 1 - axis : dyRaw / d) * push;
            let t = ax + dx;
            ax = t < 0.5 ? 0.5 : t > 17.5 ? 17.5 : t;
            t = bx - dx;
            const nbx = t < 0.5 ? 0.5 : t > 17.5 ? 17.5 : t;
            xs[j] = nbx;
            b.x = nbx;
            t = ay + dy;
            ay = t < 0.6 ? 0.6 : t > 31.4 ? 31.4 : t;
            t = by - dy;
            const nby = t < 0.6 ? 0.6 : t > 31.4 ? 31.4 : t;
            ys[j] = nby;
            b.y = nby;
          }
        }
        if (a !== undefined) {
          a.x = ax;
          a.y = ay;
        }
      }
      return;
    }
    for (let i = 0; i < len - 1; i++) {
      const ar = rs[i];
      const arMaxMin = (ar + maxR) * 0.86;
      let ax = xs[i];
      let ay = ys[i];
      let a: Entity | undefined;
      for (let j = i + 1; j < len; j++) {
        // A full distance cannot overlap when either axis is already outside.
        // Keep the existing pair order and exact distance for possible overlaps.
        const bx = xs[j];
        const dxRaw = ax - bx;
        if (dxRaw >= arMaxMin || dxRaw <= -arMaxMin) continue;
        const by = ys[j];
        const dyRaw = ay - by;
        if (dyRaw >= arMaxMin || dyRaw <= -arMaxMin) continue;
        const min = (ar + rs[j]) * 0.86;
        if (dxRaw >= min || dxRaw <= -min || dyRaw >= min || dyRaw <= -min) continue;
        if (dxRaw * dxRaw + dyRaw * dyRaw > min * min * (1 + 1e-12)) continue;
        const d = Math.hypot(dxRaw, dyRaw);
        const coincident = d <= 0.001 && nativeArmy;
        if (d < min && (d > 0.001 || coincident)) {
          // Native Army requests include coincident centers. Give the browser's
          // existing separation rule a stable axis instead of dividing by zero.
          a ??= group[i];
          const b = group[j];
          const axis = (a.id ^ b.id) & 1;
          const push = (min - d) * 0.18,
            dx = (coincident ? axis : dxRaw / d) * push,
            dy = (coincident ? 1 - axis : dyRaw / d) * push;
          let t = ax + dx;
          ax = t < 0.5 ? 0.5 : t > 17.5 ? 17.5 : t;
          t = bx - dx;
          const nbx = t < 0.5 ? 0.5 : t > 17.5 ? 17.5 : t;
          xs[j] = nbx;
          b.x = nbx;
          t = ay + dy;
          ay = t < 0.6 ? 0.6 : t > 31.4 ? 31.4 : t;
          t = by - dy;
          const nby = t < 0.6 ? 0.6 : t > 31.4 ? 31.4 : t;
          ys[j] = nby;
          b.y = nby;
        }
      }
      if (a !== undefined) {
        a.x = ax;
        a.y = ay;
      }
    }
  }
  private separate() {
    const units = this.sepUnits;
    const ground = this.sepGround;
    const air = this.sepAir;
    let unitCount = 0;
    let groundCount = 0;
    let airCount = 0;
    let buildingCount = 0;
    let bldgX = this.sepBldgX;
    let bldgY = this.sepBldgY;
    let bldgR = this.sepBldgR;
    let bldgMinX = Infinity,
      bldgMaxX = -Infinity,
      bldgMinY = Infinity,
      bldgMaxY = -Infinity,
      topBldgMaxY = -Infinity,
      botBldgMinY = Infinity;
    const hasBandit = !this.stepActive || this.stepHasBandit;
    const hasBurrow = !this.stepActive || this.stepHasBurrow;
    const entities = this.entities;
    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (e.hp <= 0) continue;
      if (e.kind === "troop") {
        if (e.deploy > 0) continue;
        const isDashingBandit = hasBandit && e.card === "bandit" && !!e.dash;
        if (!e.air && !isDashingBandit) units[unitCount++] = e;
        // The archived ram has IgnorePushback: it must pass through defenders
        // rather than become trapped behind one in front of its building.
        if (e.card !== "battle-ram" && !isDashingBandit) {
          if (e.air) air[airCount++] = e;
          else ground[groundCount++] = e;
        }
      } else if (!hasBurrow || e.card !== "tesla" || !this.isHidden(e)) {
        if (buildingCount >= bldgX.length) {
          const cap = bldgX.length * 2;
          const nx = new Float64Array(cap),
            ny = new Float64Array(cap),
            nr = new Float64Array(cap);
          nx.set(bldgX);
          ny.set(bldgY);
          nr.set(bldgR);
          this.sepBldgX = bldgX = nx;
          this.sepBldgY = bldgY = ny;
          this.sepBldgR = bldgR = nr;
        }
        const bx = e.x,
          by = e.y,
          br = e.radius;
        bldgX[buildingCount] = bx;
        bldgY[buildingCount] = by;
        bldgR[buildingCount] = br;
        buildingCount++;
        if (bx - br < bldgMinX) bldgMinX = bx - br;
        if (bx + br > bldgMaxX) bldgMaxX = bx + br;
        if (by - br < bldgMinY) bldgMinY = by - br;
        if (by + br > bldgMaxY) bldgMaxY = by + br;
        if (by < 16) {
          if (by + br > topBldgMaxY) topBldgMaxY = by + br;
        } else if (by - br < botBldgMinY) {
          botBldgMinY = by - br;
        }
      }
    }
    const nativeArmy = this.nativeArmyFormation;
    if (groundCount > 1) this.separateGroup(ground, groundCount, nativeArmy);
    if (airCount > 1) this.separateGroup(air, airCount, nativeArmy);
    if (unitCount === 0) return;
    for (let i = 0; i < unitCount; i++) {
      const unit = units[i];
      let ux = unit.x;
      let uy = unit.y;
      const ur = unit.radius;
      let moved = false;
      if (
        buildingCount > 0 &&
        !(uy - ur >= topBldgMaxY && uy + ur <= botBldgMinY) &&
        ux + ur > bldgMinX &&
        ux - ur < bldgMaxX &&
        uy + ur > bldgMinY &&
        uy - ur < bldgMaxY
      ) {
        for (let j = 0; j < buildingCount; j++) {
          const min = ur + bldgR[j];
          const dx = ux - bldgX[j];
          if (dx >= min || dx <= -min) continue;
          const dy = uy - bldgY[j];
          if (dy >= min || dy <= -min) continue;
          if (dx * dx + dy * dy > min * min * (1 + 1e-12)) continue;
          const d = Math.hypot(dx, dy);
          if (d > 0.001 && d < min) {
            ux = bldgX[j] + (dx / d) * min;
            uy = bldgY[j] + (dy / d) * min;
            moved = true;
          }
        }
      }
      if (unit.card !== "hog-rider" && uy > 14.8 && uy < 17.2) {
        const bridge = ux < 9 ? 4 : 14;
        const lo = bridge - 0.95;
        const hi = bridge + 0.95;
        const clampedX = ux < lo ? lo : ux > hi ? hi : ux;
        if (clampedX !== ux) {
          ux = clampedX;
          moved = true;
        }
      }
      if (moved) {
        unit.x = ux;
        unit.y = uy;
      }
    }
  }
  private hurt(e: Entity, amount: number, decay = false, bypassHidden = false, bypassDash = false) {
    if (e.hp <= 0 || (!decay && ((!bypassHidden && this.isHidden(e)) || (!bypassDash && e.dash)))) return;
    if (e.shield && !decay) {
      e.shield = Math.max(0, e.shield - amount);
      if (e.shield === 0) {
        this.emit("hit", e.team, e.x, e.y, e.card, 0, {
          effect: e.card === "guards" ? "shield:guards" : "shield:dark-prince",
        });
        this.emitAudio("shield-lost", e.team, audioProfile(e), e.id,
          undefined, { x: e.x, y: e.y });
      }
      return;
    }
    e.hp -= amount;
    if (e.king) this.activateKing(e);
    if (e.hp > 0) return;
    e.hp = 0;
    this.markStepEntityDead(e);
    this.cancelAudio(e);
    this.emitAudio("death", e.team, audioProfile(e), e.id);
    this.emit("death", e.team, e.x, e.y, e.card);
    if (e.card === "tombstone")
      for (let i = 0; i < tombstone.deathSpawnCount; i++) {
        const angle = (i * Math.PI * 2) / tombstone.deathSpawnCount;
        this.spawn("skeletons", e.team,
          clamp(e.x + Math.cos(angle) * tombstone.spawnRadius, 0.6, 17.4),
          clamp(e.y + Math.sin(angle) * tombstone.spawnRadius, 0.8, 31.2),
          true, 1);
      }
    if (e.card === "giant-skeleton") {
      this.projectiles.push({
        id: this.nextId++, team: e.team, x: e.x, y: e.y,
        tx: e.x, ty: e.y, target: null,
        damage: Math.round(giantSkeleton.bomb.sourceDamage * 1.1 ** 5),
        remaining: giantSkeleton.bomb.deployTime,
        duration: giantSkeleton.bomb.deployTime,
        splash: giantSkeleton.bomb.radius,
        air: giantSkeleton.bomb.hitsAir,
        style: "giant-skeleton-bomb", stun: 0,
        source: e.id, flight: { x: e.x, y: e.y }, elapsed: 0,
        fromHeight: 0.2, toHeight: 0.2, arc: 0,
        knockback: giantSkeleton.bomb.pushback,
      });
      this.emitAudio("death-spawn", e.team, "giant-skeleton", e.id,
        undefined, { x: e.x, y: e.y });
    }
    if (e.card === "ice-golem") {
      this.areas.push({
        id: this.nextId++, team: e.team, card: "ice-golem", x: e.x, y: e.y,
        radius: iceGolem.deathRadius,
        duration: iceGolem.deathAreaDuration,
        remaining: iceGolem.deathAreaDuration,
      });
      this.emit("spell", e.team, e.x, e.y, "ice-golem", 0,
        { effect: "ice-golem-slow" });
      const damage = Math.round((iceGolem.deathDamage * 218) / 100);
      const iceCount = this.entities.length;
      for (let i = 0; i < iceCount; i++) {
        const victim = this.entities[i];
        if (victim.hp <= 0 || victim.team === e.team ||
            dist(victim, e) >= iceGolem.deathRadius + victim.radius) continue;
        this.hurt(victim, damage);
        if (victim.hp > 0 && !victim.dash) {
          victim.slow ??= { remaining: 0 };
          victim.slow.remaining = Math.max(victim.slow.remaining,
            iceGolem.slowDuration);
          this.stepHasBuffed = true;
        }
      }
    }
    if (e.card === "golem" || e.card === "golemite") {
      const profile = e.card === "golem" ? golem.golem : golem.golemite;
      const death = profile.death;
      const damage = Math.round(death.damage * 1.1 ** 5);
      // Snapshot victims before a chained death can add fresh Golemites.
      const golemCount = this.entities.length;
      for (let i = 0; i < golemCount; i++) {
        const victim = this.entities[i];
        if (victim.hp <= 0 || victim.team === e.team ||
            (!death.hitsAir && victim.air) ||
            dist(victim, e) >= death.radius + victim.radius) continue;
        this.hurt(victim, damage);
        if (victim.hp > 0 && !victim.dash)
          this.knockback(victim, e, death.pushback);
      }
      if (e.card === "golem")
        for (let i = 0; i < golem.golem.deathSpawn.count; i++) {
          const side = i - (golem.golem.deathSpawn.count - 1) / 2;
          this.spawnChild(e, "golemite",
            clamp(e.x + side * golem.golem.deathSpawn.radius, 0.6, 17.4),
            clamp(e.y, 0.8, 31.2), true, golem.golemite.sourceDeployTime);
        }
    }
    if (e.card === "lava-hound")
      for (let i = 0; i < lavaHound.hound.deathSpawn.count; i++) {
        const angle = (i * Math.PI * 2) / lavaHound.hound.deathSpawn.count;
        const radius = lavaHound.hound.deathSpawn.radius;
        this.spawnChild(e, "lava-pup",
          clamp(e.x + Math.cos(angle) * radius, 0.6, 17.4),
          clamp(e.y + Math.sin(angle) * radius, 0.8, 31.2),
          true, lavaHound.pup.sourceDeployTime);
      }
    if (e.card === "battle-ram") {
      this.emitAudio("death-spawn", e.team, "battle-ram", e.id);
      for (let i = 0; i < battleRam.deathSpawnCount; i++) {
        const side = i - (battleRam.deathSpawnCount - 1) / 2;
        this.spawnChild(
          e, "barbarians",
          clamp(e.x + side * battleRam.deathSpawnRadius, 0.6, 17.4),
          clamp(e.y, 0.8, 31.2), false, battleRam.deathSpawnDeployTime,
        );
      }
    }
    if (e.card === "lumberjack") {
      this.projectiles.push({
        id: this.nextId++, team: e.team,
        x: e.x, y: e.y, tx: e.x, ty: e.y,
        target: null, damage: 0,
        remaining: 0.5, duration: 0.5,
        splash: 0, air: false, style: "rage-bottle", stun: 0,
        source: e.id, flight: { x: e.x, y: e.y },
        elapsed: 0, fromHeight: 0.2, toHeight: 0.2, arc: 0,
      });
      this.audioProjectiles.set(this.projectiles.at(-1)!.id, "lumberjack");
      this.emitAudio("death-spawn", e.team, "lumberjack", e.id);
    }
    if (e.card === "night-witch") {
      this.emitAudio("death-spawn", e.team, "night-witch", e.id);
      for (let i = 0; i < nightWitch.deathSpawn.count; i++) {
        const angle = (i * 360 / nightWitch.deathSpawn.count +
          nightWitch.deathSpawn.angleShift) * Math.PI / 180;
        this.spawnChild(
          e, "bats",
          clamp(e.x + Math.cos(angle) * nightWitch.deathSpawn.radius, 0.6, 17.4),
          clamp(e.y + Math.sin(angle) * nightWitch.deathSpawn.radius, 0.8, 31.2),
          false, deploymentTime("bats", this.rulesVersion),
        );
      }
    }
    if (e.card === "balloon") {
      const bomb = balloonBombProfile(this.rulesVersion);
      this.projectiles.push({
        id: this.nextId++,
        team: e.team,
        x: e.x,
        y: e.y,
        tx: e.x,
        ty: e.y,
        target: null,
        damage: bomb.damage,
        remaining: bomb.delay,
        duration: bomb.delay,
        splash: bomb.radius,
        air: bomb.air,
        style: "bomb",
        stun: 0,
        source: e.id,
        ...(this.rulesVersion >= 2
          ? {
              flight: { x: e.x, y: e.y },
              elapsed: 0,
              fromHeight: 3.8,
              toHeight: 0.2,
              arc: 0,
            }
          : {}),
      });
      this.audioProjectiles.set(this.projectiles.at(-1)!.id, "balloon");
      this.emitAudio("death-spawn", e.team, "balloon", e.id);
    }
    if (e.kind === "tower") {
      const enemy = other(e.team);
      const previousCrowns = this.players[enemy].crowns;
      const crowns = e.king ? 3 : previousCrowns + 1;
      this.players[enemy].crowns =
        this.rulesVersion >= 5 ? Math.min(3, crowns) : crowns;
      const earned = this.players[enemy].crowns - previousCrowns;
      if (earned > 0 || this.rulesVersion < 5)
        this.emit("crown", enemy, e.x, e.y, "tower", earned);
      for (const king of this.entities.filter(
        (t) => t.team === e.team && t.king,
      ))
        this.activateKing(king);
      if (this.rulesVersion < 5) {
        if (e.king) this.finish(enemy, "King Tower destroyed");
        else if (this.time >= REGULATION_SECONDS) this.finish(enemy, "Sudden death");
      }
    }
  }
  private activateKing(king: Entity) {
    if (this.rulesVersion < 4) {
      king.active = true;
      return;
    }
    if (king.active || king.hp <= 0) return;
    king.active = true;
    king.activation = KING_ACTIVATION_TIME;
    this.cancelAttack(king);
  }
  think() {
    this.runThink?.(this);
  }
  finish(winner: Team | "draw", reason: string) {
    if (this.winner) return;
    this.winner = winner;
    this.reason = reason;
    this.emit("finish", winner === "draw" ? "blue" : winner, 9, 16);
  }
  exportReplay(): Replay {
    return {
      rulesFamily: "origin",
      version: this.rulesVersion,
      seed: this.seed,
      mode: this.mode,
      ...(this.pacing ? { pacing: this.pacing } : {}),
      deck: [...this.deck],
      enemyDeck: [...this.enemyDeck],
      actions: this.actions.map((a) => ({ ...a })),
      duration: this.tick,
    };
  }
}
