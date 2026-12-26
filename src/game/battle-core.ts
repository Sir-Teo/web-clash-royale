import { MasteryTally, type HitSource } from "./mastery";
import { lessons, validLesson, waveAt } from "./training";
import { validTowerLevel, powerRatio, levelAmount, deployedAmount, validLevels, type DeckLevels } from "./battle-levels";
import { heroes, heroStats, isHero, type Hero } from "./heroes";
import { evolvedBatHp, firstForms, evo, isEvolution, type Evolution } from "./evolutions";
import {cook,towers,tickDaggers,isTowerTroop,type TowerTroop} from "./tower-troops";
import interaction from "./apk-interactions.json" with { type: "json" };
import { abilities, abilityCharges, championStats, drillStats, skeletonCount, isChampion, type Champion } from "./champions";
import { durations, fields, fieldPulses, isExtraSpell, pulses, type ExtraSpell } from "./extra-spells";
import { TroopSeparation } from "./troop-separation";
import { TeamSpatialIndex } from "./team-spatial-index";
import wizards from "./apk-wizard-settings.json" with { type: "json" };
import { advanceDeploy, decayDamage } from "./building-clock";
import defense from "./apk-defense-settings.json" with { type: "json" };
import { spiritHealing, spiritPulseAmount, spiritPulseDue } from "./spirit-healing";
import effects from "./apk-card-effects.json" with { type: "json" };
import mountedData from "./apk-mounted.json" with { type: "json" };
import { nativeCrownAmount, minerCrownDamage, projectileCrownDamage, splashDamage } from "./crown-damage";
import { poisonTickDamage } from "./poison-damage";
import { banditDashSpeed, banditDashGoal, banditGoalFrame } from "./bandit-dash";
import { advanceBanditRecovery, banditRecoveryRemaining, banditOrdinaryCommitted, bindBanditRecovery, type BanditRecoveryClock } from "./bandit-recovery";
import { banditChargeInRange, dashProfile } from "./bandit-startup";
import { barrelDeployTime, barrelLanding } from "./barrel-formation";
import { distantTarget, distantTargetFromTowers, spawnLane, type NativeLane } from "./distant-targets";
import { attackRadius, attackReach, minimumAttackDistance, NATIVE_RANGE_RADIUS_FACTOR } from "./attack-range";
import { areaRandom, areaRandomSeed } from "./area-random";
import { acquisitionSight, nativeSightRange, resolvedSight } from "./sight-range";
import { canPauseAttack, hasOrdinaryStunPause, resumeAttackTarget } from "./attack-stun";
import { electroExtraTarget, surgeTowerDamage } from "./electro-bolts";
import { advanceSummonClock, collectorProfile, summonProfile, type SummonProfile } from "./summon-clock";
import { deathBombFor, deathEffects } from "./death-effects";
import { recruitCharge } from "./movement-step";
import { chargeRange, chargedAttackDamage, ramBreakup, resetMovement } from "./charge";
import { advanceMovement } from "./movement";
import { deal, cycle } from "./hand";
import { isPlayableCard, validDeck } from "./playable-cards";
import { captureReplayState, clonePoison, type CheckpointLog } from "./replay-checkpoint";
import { cardsForRules, CARD_MAP, STARTER_DECK } from "./cards";
import { replayEntity } from "./replay-entities";
import type { CardId } from "./cards";
import { cloneForRules, cloneParentY, clonePosition, cloneShield, deployedBody, deploymentRadius, mortarMinimum, deploymentPositions, deploymentTime, deploymentVisualDelay, deploymentBody } from "./deployment";
import { BRIDGE_HALF_WIDTH, bridgeCenter, canJumpRiver, overWater, NORTH_BANK, passedRider, SOUTH_BANK } from "./river";
import { displacedY, deploymentYBounds, HOME_SPELL_LIMIT, isHomeSpell } from "./placement-bounds";
import { sparkyLoadRate } from "./sparky-preload";
import { freezeDamage, freezeTargetWasHit } from "./freeze";
import { pendingAttackInRange } from "./pending-range";
import { targetLossMode, type TargetLossMode } from "./target-loss";
import { hasProjectileMuzzle, projectileMuzzleHeight } from "./projectile-muzzle";
import { hasProjectileVolley, projectileVolley, volleyRandom } from "./projectile-volley";
import { hasProjectileRange } from "./projectile-range";
import { advanceAnimationClock } from "./animation-clock";
import { attackFlight, projectileFlight, usesProjectile } from "./attack-flight";
import {
  APK_CARD_RULES,
  PRODUCTION_RULES,
  SPIRIT_RULES,
  FURNACE_RULES,
  DEATH_RULES,
  SPECIAL_RULES,
  RAGE_RULES,
  DEFENSE_RULES,
  GRAVEYARD_RULES,
  CLONE_RULES,
  WIZARD_RULES,
  CROWN_RULES,
  STRIKE_RULES,
  POISON_RULES,
  BODY_RULES,
  HIT_RESPONSE_RULES,
  PROJECTILE_HEIGHT_RULES,
  CURRENT_RULES,
  RIDER_AND_ABILITY_RULES,
  LEVEL_EFFECT_RULES,
  HEALING_RULES,
  WIND_RULES,
  BEAM_RULES,
  CHAMPION_LEVEL_RULES, TICKS_PER_SECOND,
  INTERACTION_RULES,
  SUPPORT_RULES,
  LEVEL_RULES, TOWER_LEVEL_RULES, SUMMON_LEVEL_RULES, CHAIN_RULES, HERO_COMBAT_RULES, UPGRADE_RULES, MIRROR_LEVEL_RULES, SIEGE_RULES, BREAKFAST_RULES, BANNER_RULES, ARCHER_HERO_RULES, STORM_RULES, WHIRLWIND_RULES, SURGE_RULES, HURL_RULES, CUBE_RULES, CADET_RULES, WARP_RULES, REROLL_RULES, BARREL_QUEUE_RULES, ROLL_RULES, FIELD_RULES, TUNNEL_RULES, OPPONENT_EVOLUTION_RULES, MOUNTED_RULES, CARD_EFFECT_RULES, COMBAT_FIX_RULES, ARENA_EDGE_RULES,
  FORM_RULES,
  HERO_RULES,
  EVOLUTION_RULES,
  isMode,
  MAX_ELIXIR,
  canAfford,
  matchTimeline,
  REGULATION_SECONDS,
  type Mode,
  validMatchPacing,
  type MatchPacing,
} from "./match-pacing";
import { lightningDamage, lightningRules } from "./strike-spells";
import { selectLightningTarget } from "./lightning-strikes";
import { tornadoPull } from "./tornado-pull";
import {
  attackWindup,
  combatTraits,
  beginSquadAttack,
  cardShieldHitpoints,
  COMBAT_STEP,
  KING_ACTIVATION_TIME,
  HEAL_PER_TICK,
  leveledAreaDuration,
  rageIncludes,
} from "./combat";
import { towerSites } from "./arena-layout";
import { audioProfile } from "./combat-audio-events";
import deathSettings from "./apk-death-settings.json" with { type: "json" };
import flyingHeights from "./flight-heights.json" with { type: "json" };
import crowns from "./apk-crown-settings.json" with { type: "json" };
import freeze from "./freeze-data.json" with { type: "json" };
import { advancePoison, applyPoison, poisonForRules, poisonPulse, type PoisonStatus } from "./poison-clock";
import heal from "./heal-data.json" with { type: "json" };
import rage from "./rage-data.json" with { type: "json" };
import { appendDirectShots, deploymentShock } from "./direct-spells";
import { logForShot, logHit, logSpellProjectile, pushesAllTroops, rollingLog } from "./log-roll";
import { fireVortex, pullDue, tornadoClocks, tornadoDamage, tornadoForRules, tornadoHitDue, tornadoRules, whirlwind, type WindPulse } from "./tornado-clock";
import goblinBarrel from "./goblin-barrel-data.json" with { type: "json" };
import { graveyardRules, graveyardX, graveyardY } from "./graveyard";
import graveyard from "./graveyard-data.json" with { type: "json" };
import scheduled from "./apk-graveyard-settings.json" with { type: "json" };
import mirror from "./apk-mirror-settings.json" with { type: "json" };
import { copiedAmount, copyLevel, mirrorAmount, mirrorBoost } from "./mirror";
import iceWizard from "./ice-wizard-data.json" with { type: "json" };
import { advanceInfernoClock, infernoDamage, retainedHits, tankDeadline, tankDuration, tankDamage, tankStage } from "./inferno";
import { attackClockRate, nativeAttackRate } from "./attack-clock";
import { barrelTargetScoreBias, comparePrimaryScores, primaryTargetScore, SCORE_EPSILON } from "./primary-score";
import { CROWN_SIGHT_EXTRA, primaryCandidateVisibleWithScore, primaryViewerProfile } from "./primary-geometry";
import electroWizard from "./electro-wizard-data.json" with { type: "json" };
import miner from "./miner-data.json" with { type: "json" };
import { specialAttacks } from "./special-attacks";
import { touchesSegment } from "./projectile-contact";
import executioner from "./executioner-data.json" with { type: "json" };
import sparky from "./sparky-data.json" with { type: "json" };
import bottle from "./apk-rage-settings.json" with { type: "json" };
import { rageForRules } from "./rage";
import { advanceAreaClock, fieldSlowDuration, stormDue } from "./area-clock";
import mortar from "./mortar-data.json" with { type: "json" };
import xBow from "./x-bow-data.json" with { type: "json" };
import elixirCollector from "./elixir-collector-data.json" with { type: "json" };
import goblinHut from "./goblin-hut-data.json" with { type: "json" };
import tombstone from "./tombstone-data.json" with { type: "json" };
import furnace from "./furnace-data.json" with { type: "json" };
import barbarianHut from "./barbarian-hut-data.json" with { type: "json" };
import nightWitch from "./night-witch-data.json" with { type: "json" };
import bandit from "./bandit-data.json" with { type: "json" };
import type {
  AudioProfile,
  CombatAudioEvent,
  CombatAudioPhase,
} from "./combat-audio-events";
export type Team = "blue" | "red";
export type { Mode } from "./match-pacing";
export const STEP = COMBAT_STEP;
export const other = (t: Team): Team => (t === "blue" ? "red" : "blue");
export interface Point {
  x: number;
  y: number;
}
export interface Entity extends Point {
  cursedHogUntil?: number;
  goblinCurseUntil?: number;
  curseBoost?: true;
  vineStarted?: number;
  vineHits?: { due: number; damage: number; mirrorBoost?: true }[];
  groundedUntil?: number;
  cloneFlightUntil?: number;
  specialAt?: number;
  mountReload?: number;
  mountAim?: (Point & { id: number })[];
  specialTarget?: number;
  rushing?: boolean;
  runeSource?: number;
  runeHits?: number;
  combo?: number;
  comboTarget?: number;
  snaredUntil?: number;
  invisibleUntil?: number;
  protectedUntil?: number;
  chain?: { visited:number[]; target?:number; ready:number };
  bossNextDash?:number;
  abilityUses?: number;
  battleLevel?: number;
  levelSource?: CardId;
  towerTroop?: TowerTroop;
  hero?: Hero;
  heroUntil?: number;
  normalInterval?: number;
  surgeTarget?: number;
  instantBeam?: true;
  siege?: { start: number; ready: number; range: number; sight?: number; interval: number; speed: number };
  heroPulse?: number;
  cadetLaunch?: number;
  cadetLanding?: true;
  refundUntilTick?: number;
  hurlPending?: true;
  hurlStart?: number;
  // Immutable so a replay checkpoint can share a launch without sharing its progress.
  hurl?: Readonly<{ caster:number; team:Team; launch:number; direction:number; damage:number; from?:number }>;
  hurlHeight?: number;
  whirlwindPaidAt?: number;
  spinTicks?: number;
  spinStops?: number;
  heroQueen?: number;
  heroMount?: true;
  // Summons can share Hero art without inheriting the caster's ability.
  heroAppearance?: "musketeer-turret" | "balloon-skydiver" | "dark-prince-dismounted" |
    "ice-wizard-snowman" | "tombstone-skeleton" | "goblins" | "magic-archer" | "magic-archer-decoy";
  bannerUntil?: number;
  bannerGroup?: number;
  banner?: { secondAt?: number };
  invincibleUntil?: number;
  frozenBy?: number;
  cubeOwners?: readonly number[];
  coldMarks?: Readonly<Record<number,number>>;
  cubeScanAt?: number;
  cubeAim?: Readonly<Point & { tick:number }>;
  cubeFreezeAt?: number;
  cubeCheckAt?: number;
  taunt?: number;
  tauntUntil?: number;
  queuedBarrel?: true;
  tunneling?: boolean;
  rerollStart?: number;
  rerolled?: true;
  warpSearchAt?: number;
  warpTarget?: number;
  warpLeg?: "out" | "back";
  warpStarted?: number;
  warpReturnAt?: number;
  warpBoostUntil?: number;
  returnX?: number;
  returnY?: number;
  cooked?: number;
  breakfastLevels?: number;
  triple?: true;
  tripleUntil?: number;
  vanishTick?: number;
  decoyHitAt?: number;
  formAt?: number;
  formAttacks?: number;
  shots?: number;
  leader?: number;
  spectral?: true;
  runner?: true;
  connected?: true;
  beamHits?: number;
  veilUntil?: number;
  emberUntil?: number;
  windUntil?: number;
  windFactor?: number;
  gustUntil?: number;
  quickSpawn?: number;
  snowball?: number;
  heals?: { at: number; amount: number; healer?: true }[];
  captive?: number;
  capturedBy?: number;
  witchId?: number;
  fadeAt?: number;
  tank?: number;
  tankUntil?: number;
  recruitCharge?: boolean;
  deleveled?: true;
  veil?: true;
  poisonStacks?: number;
  poisonAt?: number;
  poisonEnd?: number;
  poisonTeam?: Team;
  evolved?: true;
  fortifyAt?: number;
  frenzyUntil?: number;
  evolutionGroup?: number;
  duplicateAt?: number;
  healingAt?: number;
  healingLeft?: number;
  healingAmount?: number;
  healingLimit?: number;
  daggers?: number;
  reload?: number;
  cooking?: number;
  pancakeAt?: number;
  pancakeTarget?: number;
  chefBoosts?: number;
  freezeTick?: number;
  quakeUntil?: number;
  castUntil?: number;
  triggerTick?: number;
  partnerId?: number;
  warpTick?: number;
  guardianTick?: number;
  abilityReady?: number;
  souls?: number;
  linkUntil?: number;
  linkAt?: number;
  mirrorBoost?: true;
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
  barrelGoblin?: true;
  /** Stable position in the package character list, independent of entity IDs. */
  squadSlot?: number;
  /** Attack selected at windup. Keep it through the follow-through animation. */
  melee?: true;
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
  poison?: PoisonStatus;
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
    /** Current Evolution pulse. The underlying elapsed clock still drives animation. */
    tankStage?: number;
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
  /** Fixed takeoff heading until the rider reaches the opposite bank. */
  jumpGoal?: Point;
  king?: boolean;
  active: boolean;
  activation?: number;
  lane?: "left" | "right";
  lifetime?: number;
  /** Per-tick health loss for rules 79 defenses. */
  decayStep?: number;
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
    surge?: true;
  };
  burrow?: {
    exposure: number;
    idle: number;
    phase: "hidden" | "rising" | "exposed" | "sinking";
  };
}
export interface Projectile extends Point {
  healPerPulse?: number;
  vortexDamage?: number;
  fireVortex?: true;
  net?: true;
  previousChain?: number;
  followBlast?: number;
  burst?: true;
  pellet?: true;
  snowRoll?: true;
  evolved?: true;
  decoy?: true;
  arrowRadius?: number;
  heroArrow?: true;
  muzzleTravel?: number;
  chainCount?: number;
  reflected?: true;
  mirrorBoost?: true;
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
  dropHeight?: number;
  speed?: number;
  homing?: boolean;
  elapsed?: number;
  delay?: number;
  fromHeight?: number;
  toHeight?: number;
  arc?: number;
  knockback?: number;
  towerDamageFraction?: number;
  /** Exact per-wave tower hit in direct spells from rules 80. */
  towerDamage?: number;
  rollHits?: number[];
  returning?: boolean;
  turn?: Point;
}
export interface AreaEffect extends Point {
  healPerPulse?: number;
  mirrorBoost?: true;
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
    | "ice-golem"
    | "firecracker"
    | ExtraSpell;
  radius: number;
  duration: number;
  remaining: number;
  hitAt?: number;
  damageAt?: number;
  struck?: number[];
  freezeOnCast?: true;
  /** Lightning and Freeze from rules 82 use the package damage and clock. */
  nativeStrikes?: true;
  /** Rules 83 retain independent Poison clocks per source. */
  stackingPoison?: true;
  nativeTornado?: true;
  rider?: number;
  queuedBarrel?: true;
  refundUntilTick?: number;
  heroBarrel?: true;
  fieldContacts?: Record<number,{until:number;next:number}>;
  roll?: { owner: Team; launch: number; originY: number; turnY?: number };
  sparks?: { damage:number; towerDamage:number };
  wind?: WindPulse;
  vortexOwner?: number;
  fireVortex?: true;
  /** Ice Golem fields before rules 76 retain their original slow and expiry. */
  slowDuration?: number;
  storm?: Readonly<{ owner: number; damage: number; towerDamage: number }>;
  rageAffectsStructures?: true;
  /** Index of the next scheduled Graveyard action from rules 81. */
  spawnIndex?: number;
  /** Rules 24–80 retain their own deterministic random stream. */
  spawnRandomState?: number;
}
export interface BattleEvent extends Point {
  id: number;
  time: number;
  type: "deploy" | "hit" | "death" | "crown" | "spell" | "phase" | "finish";
  team: Team;
  card?: CardId | "tower";
  value?: number;
  /** Present only on the command that paid for a card. Secondary effects
   * may also be deploy/spell events and use value for unrelated data. */
  elixirCost?: number;
  origin?: Point & { height: number };
  height?: number;
  effect?: "hit:squad-melee" | "balloon-bomb" | "giant-skeleton-bomb" | "log-die" | "graveyard-appear" | "clone-appear" | "miner-travel" | "hit:bowler" | "shield:dark-prince" | "shield:guards" | "axe-die" | "bottle:lumberjack" | "summon:night-witch" | "dash-start:bandit" | "dash-charge:bandit" | "dash-launch:bandit" | "dash-end:bandit" | "hit-special:bandit" | "ice-golem-slow";
  voidPulse?: { targets: Point[]; last: boolean; exitDelay: number };
  arrowVolley?: { projectileId: number; staggered: boolean };
}
export interface Action extends Point {
  ability?: true;
  tick: number;
  team: Team;
  card: CardId;
}
// The validator and the replay type share one upper bound.
type ReplayVersions<Previous extends number[] = []> =
  Previous["length"] extends typeof CURRENT_RULES
    ? Exclude<Previous[number], 0> | typeof CURRENT_RULES
    : ReplayVersions<[...Previous, Previous["length"]]>;

export function validBattlefield(id: number) {
  return Number.isInteger(id) && id >= 0 && id <= 32;
}

export interface Replay {
  lesson?: number;
  collectorSkin?: true;
  battlefield?: number;
  towerLevel?:number;
  opponentTower?:TowerTroop;
  levels?: DeckLevels;
  hero?: Hero;
  evolution?: Evolution;
  opponentEvolution?: Evolution;
  towerTroop?: TowerTroop;
  perspective?: Team;
  rulesFamily?: "origin";
  version: ReplayVersions;
  seed: number;
  mode: Mode;
  pacing?: MatchPacing;
  deck: CardId[];
  enemyDeck: CardId[];
  actions: Action[];
  duration: number;
}
export interface PlayerState {
  lessonStep?: number;
  lessonSince?: number;
  evolutionCharge?: number;
  elixir: number;
  hand: CardId[];
  queue: CardId[];
  crowns: number;
  lastPlayed?: CardId;
  /** Absolute simulation ticks. Other cards stay available during a draw. */
  draws?: ({ card: CardId; readyAt: number; durationTicks?: number } | null)[];
}
export interface PlayResult {
  ok: boolean;
  reason: string;
  unaffordable?: true;
}

export interface EngineOptions {
  lesson?: number;
  collectorSkin?: true;
  battlefield?: number;
  trackMastery?:boolean;
  towerLevel?:number;
  opponentTower?:TowerTroop;
  levels?: DeckLevels;
  hero?: Hero;
  evolution?: Evolution;
  opponentEvolution?: Evolution;
  towerTroop?: TowerTroop;
  seed?: number;
  mode?: Mode;
  pacing?: MatchPacing;
  deck?: CardId[];
  enemyDeck?: CardId[];
  replay?: Replay;
  /** Tag card commands for the HUD. Headless runs preserve historical event records. */
  showPayments?: boolean;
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
const archivedTesla = { rise: 0.8, hide: 0.8 };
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
  card: CardId | "tower";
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
  decayStep: number | undefined;
  spawnTimer: number;
}
function cardMeta(card: (typeof CARD_MAP)[CardId], version: number): CardHotMeta {
  const id = card.id;
  const summon = summonProfile(id, version);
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
  const profile = isUnit ? primaryViewerProfile({ card: id }, version) : undefined;
  const radius = isUnit
    ? (deploymentRadius(id, version) ?? 0.5)
    : 0;
  const attack = isUnit ? combatTraits({ card: id }, version) : undefined;
  // Heal Spirit gained extended projectile reach one release after its rework.
  const pendingRange = attack?.projectile && !(id === "heal" && version === SPIRIT_RULES);
  const spawnTimer = summon?.start ?? (id === "elixir-collector" ? collectorProfile(version).interval : 4);
  return {
    card: id,
    flags,
    rear: profile?.rear ?? 0,
    side: profile?.side ?? 0,
    summon,
    radius,
    sightRange: attack ? resolvedSight(attack.sight, radius) : 0,
    baseShield: isUnit ? cardShieldHitpoints(id, version) : 0,
    pendingRange: pendingRange ? true : undefined,
    projectileMuzzle: attack && hasProjectileMuzzle(attack) ? true : undefined,
    projectileVolley: attack && hasProjectileVolley(attack) ? true : undefined,
    projectileRange: isUnit && hasProjectileRange(id) ? true : undefined,
    lostAttack: attack ? targetLossMode(attack) : undefined,
    ordinaryStunPause: isUnit && card.damage > 0 && hasOrdinaryStunPause(id) ? true : undefined,
    isCharger: isUnit && id !== "royal-recruits" && Number.isFinite(chargeRange(id, version)),
    decayStep: version >= DEFENSE_RULES && card.lifetime && id in defense.deploy
      ? (card.hp / card.lifetime) * STEP : undefined,
    spawnTimer,
  };
}
// Select one shared table per battle. Only changed bodies need extra metadata.
// This keeps replay policy and spawn-clock lookups out of the combat loop.
const CARD_META: Record<string, CardHotMeta> = Object.create(null);
for (const card of Object.values(CARD_MAP)) CARD_META[card.id] = cardMeta(card, CURRENT_RULES);
// The versioned roster shares unchanged cards and whole tables. Preserve
// those identities in replay metadata instead of rebuilding every release.
const archivedTables = new WeakMap<typeof CARD_MAP, typeof CARD_META>();
const archivedProfiles = new WeakMap<(typeof CARD_MAP)[CardId], CardHotMeta>();
let initialSpirit: CardHotMeta | undefined;

function metadataForRules(version: number, cards: typeof CARD_MAP) {
  if (cards === CARD_MAP) return CARD_META;
  // Earlier recordings apply their additional flags in replayEntity.
  const roster = version < APK_CARD_RULES ? cardsForRules(APK_CARD_RULES) : cards;
  const cached = archivedTables.get(roster);
  if (cached) return cached;
  const table: typeof CARD_META = Object.create(null);
  for (const card of Object.values(roster)) {
    const id = card.id;
    if (id === "heal" && version < FURNACE_RULES) {
      // Only this flag changed without a replacement card. Rules 71 still
      // use the short reach, and older Heal spells never spawn this body.
      initialSpirit ??= cardMeta(cardsForRules(SPIRIT_RULES).heal, SPIRIT_RULES);
      table[id] = initialSpirit;
    } else if (card === CARD_MAP[id]) {
      table[id] = CARD_META[id];
    } else {
      let profile = archivedProfiles.get(card);
      if (!profile) {
        profile = cardMeta(card, Math.max(version, APK_CARD_RULES));
        archivedProfiles.set(card, profile);
      }
      table[id] = profile;
    }
  }
  archivedTables.set(roster, table);
  return table;
}
function towerMeta(king: boolean): CardHotMeta {
  const tower = { card: "tower" as const, king };
  const p = primaryViewerProfile(tower);
  const { radius } = king ? crowns.king : crowns.princess;
  return {
    card: "tower",
    flags: CF_HITS_AIR,
    rear: p.rear,
    side: p.side,
    summon: undefined,
    radius,
    sightRange: nativeSightRange({ ...tower, radius }),
    baseShield: 0,
    pendingRange: true,
    projectileMuzzle: true,
    projectileVolley: undefined,
    projectileRange: undefined,
    lostAttack: undefined,
    ordinaryStunPause: true,
    isCharger: false,
    decayStep: undefined,
    spawnTimer: 0,
  };
}
// Rules 11–88 scaled King HP at the Princess rate. Earlier worlds use
// the original health in replayEntity.
const sharedScaleKing = { ...crowns.king, hp: 5232 };
const KING_PROFILE_META = towerMeta(true);
const PRINCESS_PROFILE_META = towerMeta(false);

// Read-only placeholders for views that never simulate. Each growth path
// replaces its own empty buffer before the first write.
const emptyInts = new Int32Array(0);
const emptyCoordinates = new Float64Array(0);
const DIRECT_ID_MAX = 8192;
function trimHead<T>(list: T[], max: number) {
  const excess = list.length - max;
  if (excess <= 0) return;
  if (excess === 1) list.shift();
  else list.splice(0, excess);
}
const initialSparkyCooldown = (deploy: number, version: number) => specialAttacks(version).sparky.load + deploy;

function createTowerEntity(
  id: number,
  team: Team,
  x: number,
  y: number,
  profile: typeof crowns.king,
  meta: CardHotMeta,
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
    hp: profile.hp,
    maxHp: profile.hp,
    radius: meta.radius,
    rangeRadiusFactor: NATIVE_RANGE_RADIUS_FACTOR,
    sightRange: meta.sightRange,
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
    damage: profile.damage,
    range: profile.range,
    cooldown: 0,
    interval: profile.interval,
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

function createUnitEntity(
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
  version = CURRENT_RULES,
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
    minimumRange: id === "mortar" ? mortarMinimum(version) : undefined,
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
    cooldown: isSparky ? initialSparkyCooldown(deploy, version) : 0.4,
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
    decayStep: meta.decayStep,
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
  version = CURRENT_RULES,
): Entity {
  const clone = cloneForRules(version);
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
    ...(entity.heroAppearance === "magic-archer-decoy" && {
      heroAppearance: entity.heroAppearance, fadeAt: entity.fadeAt,
    }),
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
    barrelGoblin: entity.barrelGoblin,
    squadSlot: entity.squadSlot,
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
    cooldown: resetSparky ? initialSparkyCooldown(clone.buffDuration, version) : 0.4,
    interval: version >= HURL_RULES ? entity.normalInterval ?? entity.interval : entity.interval,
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
    jumpGoal: entity.jumpGoal,
    active: entity.active,
    lifetime: entity.lifetime,
    decayStep: entity.decayStep,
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
    poison: clonePoison(entity.poison),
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
  const wt1 = createTowerEntity(1, "blue", 3.5, 25.5, crowns.king, KING_PROFILE_META, true, undefined);
  const wt2 = createTowerEntity(2, "red", 14.5, 6.5, crowns.princess, PRINCESS_PROFILE_META, false, "left");
  wt1.hp = wt1.maxHp = 3052.5;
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

  const wu1 = createUnitEntity(
    3, "knight", "blue", 4.5, 20.5, "troop", 1400.5, 199.5, true,
    CARD_META.knight, CARD_MAP.knight, 1.5, 0.1, 4.5,
  );
  const wu2 = createUnitEntity(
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

const liveHeights = { ...flyingHeights, ...deathSettings.flight };
function flightProfile(e: Pick<Entity, "card">, version: number) {
  return (version >= DEATH_RULES ? liveHeights : flyingHeights)[e.card as keyof typeof flyingHeights];
}
export function entityVisualHeight(e: Pick<Entity, "card" | "air">, version = CURRENT_RULES): number {
  if (!e.air) return 0.2;
  return flightProfile(e, version)?.flyingHeight ?? 2.2;
}
export function entityProjectileStartHeight(e: Pick<Entity, "card" | "air">, version = CURRENT_RULES): number | null {
  if (!e.air) return null;
  const flight = flightProfile(e, version);
  return flight ? flight.flyingHeight + flight.projectileStartZ : null;
}
export function projectileHitHeight(e?: Pick<Entity, "card" | "air" | "kind">, version = CURRENT_RULES): number {
  return e?.air ? entityVisualHeight(e, version) + 0.1 : e?.kind === "tower" ? 1.8 : 0.6;
}
export class Battle {
  readonly mastery?:MasteryTally;
  readonly seed: number;
  mode: Mode;
  readonly levels?: DeckLevels;
  private readonly averageLevel: number;
  readonly hero?: Hero;
  readonly evolution?: Evolution;
  readonly opponentEvolution?: Evolution;
  readonly towerTroop?: TowerTroop;
  readonly collectorSkin?: true;
  readonly lesson?: number;
  readonly battlefield?: number;
  readonly opponentTower?:TowerTroop;
  readonly towerLevel?:number;
  readonly deck: CardId[];
  readonly enemyDeck: CardId[];
  readonly rulesFamily: "origin" = "origin";
  private readonly cards: typeof CARD_MAP;
  readonly #rage: ReturnType<typeof rageForRules>;
  readonly #metadata: typeof CARD_META;
  readonly #showPayments: boolean;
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
  /** A remote host can use a different set of deployment rules. */
  deploymentVersion?: Replay["version"];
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
  private readonly deathSpawns: Entity[] = [];
  private stepActive = false;
  private stepPositionsDirty = false;
  private stepHasBurrow = false;
  private stepHasScoreBias = false;
  private stepHasBuffed = false;
  private stepHasSummoner = false;
  private stepHasBandit = false;
  private stepHasSparky = false;
  private stepHasTroops = false;
  private stepHasDeaths = false;
  private readonly blueIndex = new TeamSpatialIndex();
  private readonly redIndex = new TeamSpatialIndex();
  private idDirSlots = emptyInts;
  // Only out-of-range IDs need a sparse index. A normal match allocates none.
  private overflowSlots?: Map<number, number>;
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
  private lastAcquiredInRange: boolean | undefined;
  private entityTeamSlot = emptyInts;
  private sepUnits: Entity[] = [];
  private sepGround: Entity[] = [];
  private sepAir: Entity[] = [];
  private sepBldgX = emptyCoordinates;
  private sepBldgY = emptyCoordinates;
  private sepBldgR = emptyCoordinates;
  private sepBldgTeam: Team[] = [];
  private readonly troopSeparation = new TroopSeparation();
  private readonly runThink?: (battle: Battle) => void;
  constructor(options: EngineOptions = {}) {
    this.runThink = options.think;
    this.#showPayments = options.showPayments === true;
    const family = options.replay?.rulesFamily;
    if (family !== undefined && family !== "origin")
      throw new Error("Unknown replay rules family.");
    const r = options.replay;
    if (r?.actions.some((action) => !isPlayableCard(action.card)))
      throw new Error("Replay contains an unplayable card.");
    this.rulesVersion = r?.version ?? CURRENT_RULES;
    const form = r ? r.evolution : options.evolution;
    if (form !== undefined && (!isEvolution(form) || this.rulesVersion < EVOLUTION_RULES || (this.rulesVersion < FORM_RULES && !firstForms.includes(form))))
      throw new Error("Unavailable Evolution.");
    this.evolution = form;
    const hero = r ? r.hero : options.hero;
    if (hero !== undefined && (!isHero(hero) || this.rulesVersion < HERO_RULES || hero === form))
      throw new Error("Unavailable Hero.");
    this.hero = hero;
    const troop = r ? r.towerTroop : options.towerTroop;
    if (troop !== undefined && (!isTowerTroop(troop) || this.rulesVersion < SUPPORT_RULES))
      throw new Error("Unavailable tower troop.");
    if (troop && troop !== "princess") this.towerTroop = troop;
    this.cards = cardsForRules(this.rulesVersion);
    this.#metadata = metadataForRules(this.rulesVersion, this.cards);
    this.#rage = rageForRules(this.rulesVersion);
    this.nativeTowerLayout = this.rulesVersion >= 31 ? true : undefined;
    this.nativeArmyFormation = this.rulesVersion >= 34 ? true : undefined;
    this.nativeGroupFormation = this.rulesVersion >= 35 ? true : undefined;
    this.nativeGroundDeployment = this.rulesVersion >= 36 ? true : undefined;
    this.seed = r?.seed ?? options.seed ?? Date.now() % 2147483647;
    this.randomState = this.seed || 1;
    if ((r ? r.collectorSkin : options.collectorSkin) === true) this.collectorSkin = true;
    const field = r ? r.battlefield : options.battlefield;
    if (field !== undefined) {
      if (!validBattlefield(field)) throw new Error("Invalid battlefield.");
      this.battlefield = field;
    }
    this.mode = r?.mode ?? options.mode ?? "classic";
    if (!isMode(this.mode, this.rulesVersion))
      throw new Error("Invalid battle mode for this rules version.");
    const pacing = r ? r.pacing : options.pacing;
    if (!validMatchPacing(pacing, this.mode, this.rulesVersion))
      throw new Error("Archived match pacing requires Classic mode and rules 59 or later.");
    this.pacing = pacing;
    this.deck = [...(r?.deck ?? options.deck ?? STARTER_DECK)];
    if (options.trackMastery && !r) this.mastery=new MasteryTally(this.deck);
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
    if (r && (r.actions.some(a => !this.cards[a.card]) || [...this.deck, ...this.enemyDeck].some(id => !this.cards[id])))
      throw new Error("Card unavailable in this replay version.");
    if (!validDeck(this.deck) || !validDeck(this.enemyDeck))
      throw new Error("A deck must contain eight unique valid cards.");
    const opponentForm = r ? r.opponentEvolution : options.opponentEvolution;
    if (opponentForm !== undefined && (this.rulesVersion < OPPONENT_EVOLUTION_RULES ||
        !isEvolution(opponentForm) || !this.enemyDeck.includes(opponentForm)))
      throw new Error("Unavailable opponent Evolution.");
    this.opponentEvolution = opponentForm;
    const levels = r ? r.levels : options.levels;
    const opponentTower=r?r.opponentTower:options.opponentTower;
    const towerLevel=r?r.towerLevel:options.towerLevel;
    if(opponentTower!==undefined && (this.rulesVersion<TOWER_LEVEL_RULES||!isTowerTroop(opponentTower)))
      throw new Error("Invalid opponent tower.");
    if(towerLevel!==undefined && (this.rulesVersion<TOWER_LEVEL_RULES||!levels||!validTowerLevel(troop,towerLevel)))
      throw new Error("Invalid tower level.");
    if(opponentTower!=="princess")this.opponentTower=opponentTower;
    this.towerLevel=towerLevel;
    if(levels !== undefined) {
      if(this.rulesVersion<LEVEL_RULES || !validLevels(levels,this.deck))
        throw new Error("Invalid deck levels.");
      this.levels=Object.freeze({...levels});
    }
    this.averageLevel = levels ? Math.round(this.deck.reduce((sum,id)=>sum+levels[id]!,0)/8) : 11;
    const lesson = r ? r.lesson : options.lesson;
    if (lesson !== undefined) {
      if (!validLesson(lesson) || this.mode !== "training" || !levels ||
          !lessons[lesson-1].prompts.every(p => this.deck.includes(p.card)))
        throw new Error("Invalid Training Camp lesson.");
      this.lesson = lesson;
    }
    this.ai = !lesson && !r && (options.ai ?? true);
    this.replayActions = r?.actions ?? null;
    this.replayDuration = r?.duration;
    const { start, legacy } = this.timeline;
    const random = () => this.random();
    this.players = {
      blue: deal(this.deck, random, start, legacy),
      red: deal(this.enemyDeck, random, start, legacy),
    };
    if (lesson) {
      const stage = lessons[lesson-1];
      this.players.red.elixir = stage.mana;
      const player = this.players.blue;
      const order = [...new Set([...stage.prompts.map(p=>p.card), ...player.hand, ...player.queue])];
      player.hand = order.slice(0,4);
      player.queue = order.slice(4);
    }
    for (const site of towerSites(this.nativeTowerLayout))
      this.makeTower(site.team, site.x, site.y, site.king, site.lane);
    if (this.replayDuration === 0) this.applyReplayActions();
  }
  random() {
    this.randomState =
      (Math.imul(1664525, this.randomState) + 1013904223) >>> 0;
    return this.randomState / 4294967296;
  }
  get time() {
    return this.tick * STEP;
  }
  private get timeline() {
    return matchTimeline(this.mode, this.pacing, this.rulesVersion);
  }
  get hpTiebreaker() {
    return this.timeline.hpTiebreaker;
  }
  get phase() {
    return this.timeline.phaseAt(this.tick).name;
  }
  get multiplier() {
    return this.timeline.phaseAt(this.tick).multiplier;
  }
  get elixirRate() {
    return this.timeline.phaseAt(this.tick).perSecond;
  }
  get remaining() {
    const time = this.time;
    return Math.max(0, (time >= REGULATION_SECONDS ? this.timeline.end : REGULATION_SECONDS) - time);
  }
  battleLevel(team:Team,id:CardId|"tower") {
    if (this.lesson && (team === "red" || id === "tower")) return 1;
    if (!this.levels) return 11;
    return team==="blue" && id!=="tower" ? this.levels[id]??this.averageLevel : this.averageLevel;
  }
  private scaled(team: Team,id: CardId|"tower",amount:number, copied = false) {
    if(!this.levels || !amount) return amount;
    if (copied && this.rulesVersion >= MIRROR_LEVEL_RULES)
      return copiedAmount(amount,copyLevel(this.battleLevel(team,"mirror")));
    return levelAmount(id, this.battleLevel(team,id), amount);
  }
  private get combatFixes() { return this.rulesVersion >= COMBAT_FIX_RULES; }
  private get cardEffects() { return this.rulesVersion >= CARD_EFFECT_RULES; }

  private effectAmount(e: Entity, base: number) {
    return this.secondaryAmount(e, Math.floor(base * 256 / 100));
  }

  // Use the level at release, including Royal Chef boosts. A copied body
  // stores the Mirror level before its +1 bonus.
  private releaseAmount(e: Entity, amount: number) {
    if (this.rulesVersion < HEALING_RULES || e.battleLevel === undefined)
      return this.secondaryAmount(e, amount);
    return deployedAmount(e, amount);
  }

  private queueHeal(ally: Entity, amount: number, delay: number, healer = false) {
    const heals = ally.heals ??= [];
    heals.push({ at: this.time + delay, amount, ...(healer && { healer: true as const }) });
    heals.sort((a,b) => a.at - b.at);
  }

  private healerBurst(e: Entity, arrival: boolean) {
    const { Radius, HitFrequency, BuffTime } = effects.healer;
    const base = (arrival ? effects.arrival : effects.healing).BaseHealing;
    const amount = this.releaseAmount(e, Math.floor(base * 256 / 100));
    for (const ally of this.entities) {
      if (ally.team !== e.team || ally.kind !== "troop" || ally.hp <= 0 ||
          ally.card === "battle-healer" || dist(e, ally) > Radius / 1000 + ally.radius) continue;
      for (let ms = HitFrequency; ms <= BuffTime; ms += HitFrequency)
        this.queueHeal(ally, amount, ms / 1000, !e.mirrorBoost && !e.clone);
    }
  }

  private secondaryAmount(e: Entity, base: number) {
    const hit = mirrorAmount(base,e.mirrorBoost);
    return e.levelSource && this.rulesVersion >= MIRROR_LEVEL_RULES
      ? this.scaled(e.team,e.levelSource,hit,e.mirrorBoost) : hit;
  }
  private makeTower(
    team: Team,
    x: number,
    y: number,
    king: boolean,
    lane?: "left" | "right",
  ) {
    const equipped = king ? undefined : team==="blue" ? this.towerTroop : this.opponentTower;
    const profile = equipped ? towers[equipped] : !king ? crowns.princess :
      this.rulesVersion >= CROWN_RULES ? crowns.king : sharedScaleKing;
    const tower = createTowerEntity(
      this.nextId++, team, x, y, profile, king ? KING_PROFILE_META : PRINCESS_PROFILE_META, king, lane,
    );
    if (this.levels) {
      tower.battleLevel = this.lesson ? 1 : !king && team==="blue" ? this.towerLevel??this.averageLevel : this.averageLevel;
      const ratio=powerRatio("tower",tower.battleLevel);
      tower.hp=tower.maxHp=Math.max(1,Math.round(tower.hp*ratio));
      tower.damage=Math.max(1,Math.round(tower.damage*ratio));
    }
    if (this.lesson && team === "red")
      tower.hp = tower.maxHp = Math.round(tower.hp * lessons[this.lesson-1].hp / 100);
    if (equipped) {
      tower.towerTroop = equipped;
      if (equipped === "duchess") tower.daggers = towers.duchess.charges;
    }
    this.addEntity(this.rulesVersion < 64 ? replayEntity(tower, this.rulesVersion) : tower);
  }
  get instruction() {
    return this.lesson ? lessons[this.lesson - 1].steps[this.players.blue.lessonStep ?? 0] : undefined;
  }

  get prompt() {
    return this.lesson && this.instruction?.until === "CastSpell"
      ? lessons[this.lesson - 1].prompts[this.actions.length] : undefined;
  }

  private advanceLesson(played: boolean) {
    const step = this.instruction;
    if (!step) return;
    const p = this.players.blue;
    if (step.until === "CastSpell") {
      if (!played) return;
    } else if (step.until === "EnemyTroopsDead") {
      if (this.entities.some(e => e.team === "red" && e.kind === "troop" && e.hp > 0)) return;
    } else {
      // Dialogue without a package duration gets a local reading interval.
      const ms = Math.max(step.wait, step.message ? 2000 : 0);
      if ((this.tick - (p.lessonSince ?? 0)) * 1000 < ms * 30) return;
    }
    p.lessonSince = this.tick;
    p.lessonStep = (p.lessonStep ?? 0) + 1;
  }

  private trainingWave(lesson: number) {
    for (const {card, x, y} of waveAt(this.tick, lesson)) {
      const positions = deploymentPositions(card, {x,y}, "red", undefined, this.rulesVersion);
      this.emit("deploy", "red", x, y, card);
      this.emitAudio("cast", "red", card);
      for (const [i, point] of positions.entries()) {
        const body = this.spawn(card, "red", point.x, point.y, true, deploymentTime(card, this.rulesVersion), {
          visualDelay: deploymentVisualDelay(card,i,positions.length,this.rulesVersion), laneHintX:x,
        });
        this.scaleBody(body, card);
      }
    }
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
    if (this.lesson && team === "red") return { ok:false, reason:"The trainer uses scripted waves." };
    const prompt = this.prompt;
    if (this.instruction && !prompt) return { ok:false, reason:"Wait for the trainer." };
    if (prompt) {
      if (prompt.card !== id) return { ok:false, reason:"Select " + this.cards[prompt.card].name + "." };
      if (Math.hypot(x-prompt.x,y-prompt.y) > 1.5) return { ok:false, reason:"Aim at the highlighted tile." };
      return { ok:true, reason:"" };
    }
    const resolved = this.cardForPlay(team, id);
    if (!resolved)
      return { ok: false, reason: "Play another card before Mirror." };
    id = resolved;
    if (!isPlayableCard(id))
      return { ok: false, reason: "Unknown card." };
    const c = this.cards[id];
    if (c.kind === "spell") {
      if (isHomeSpell(id) && (team === "blue" ? y < HOME_SPELL_LIMIT.blue : y > HOME_SPELL_LIMIT.red))
        return {
          ok: false,
          reason: `Deploy ${c.name} on your side of the arena.`,
        };
      return { ok: true, reason: "" };
    }
    const lane = x < 9 || (x === 9 && this.nativeArmyViewMirrored) ? "left" : "right";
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
      id !== "miner" && id !== "goblin-drill" &&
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
    if (id === "spirit-empress" && this.players[team].elixir < 6) return 3;
    return resolved
      ? this.cards[resolved].cost + (id === "mirror" ? mirror.surcharge : 0)
      : null;
  }
  drawDurationTicks(team: Team, slot: number) {
    return this.players[team].draws?.[slot]?.durationTicks ??
      this.timeline.phaseAt(this.tick).drawTicks;
  }
  drawTicksLeft(team: Team, slot: number) {
    const player = this.players[team];
    const draw = player.draws?.[slot];
    return draw && draw.card === player.hand[slot]
      ? Math.max(0, draw.readyAt - this.tick)
      : 0;
  }
  private doctorFor(actor: Entity) {
    return this.entities.find(e => e.card === "goblinstein-doctor" &&
      e.team === actor.team && e.hp > 0 &&
      (this.rulesVersion < INTERACTION_RULES || (actor.partnerId === e.id && e.deploy <= 0)));
  }

  private captive(e?: Entity) {
    return this.combatFixes && e?.capturedBy !== undefined && (this.findEntity(e.capturedBy)?.hp ?? 0) > 0;
  }

  // Choose ownership before checking availability. Stun, deployment and
  // spent charges must not send an activation to the other lane.
  ownsChampionAbility(unit: Entity) {
    if (this.rulesVersion < RIDER_AND_ABILITY_RULES) return true;
    return unit.hp > 0 && !unit.clone &&
      !this.entities.some(other => other.id > unit.id && other.team === unit.team &&
        other.card === unit.card && other.hp > 0 && !other.clone);
  }

  abilityActor(team: Team, card: Champion | Hero) {
    if (isHero(card)) return this.entities.find(e => e.hero === card && e.team === team && !this.captive(e) &&
      e.hp > 0 && e.deploy <= 0 && !e.clone && !e.abilityUses && !e.queuedBarrel &&
      (card !== "goblins" || e.bannerUntil !== undefined) &&
      (card !== "mega-minion" || this.rulesVersion < WARP_RULES || !!this.warpMark(e)) &&
      (e.banner ? this.time < e.bannerUntil! : e.stun <= 0 || e.freezeTick === this.tick));
    return this.entities.find(e => {
      if (e.team !== team || e.card !== card || e.hp <= 0 || e.clone || e.deploy > 0 || this.captive(e) ||
          (e.abilityUses ?? 0) >= abilityCharges(card) || (e.abilityReady ?? 0) > this.time ||
          !this.ownsChampionAbility(e)) return false;
      const caster = card === "goblinstein" && this.rulesVersion >= INTERACTION_RULES ? this.doctorFor(e) : e;
      return caster && !this.captive(caster) && (caster.stun <= 0 || (caster.freezeTick === this.tick && caster.stun <= STEP + 1e-8));
    });
  }

  breakfastBoost(actor: Entity) {
    const { delay, hit, interval, boosts, first, power } = heroStats.breakfast;
    const elapsed = Math.max(0, Math.round(actor.age * 1000) - delay);
    const stage = Math.floor((elapsed + (actor.cooked ?? 0) * hit) / interval);
    const available = first + power.length - 1 - (actor.battleLevel ?? 11);
    return Math.min(available, boosts[Math.min(stage, boosts.length - 1)]);
  }

  precastBarrel(team: Team) {
    if (this.rulesVersion < BARREL_QUEUE_RULES || this.hero !== "barbarian-barrel") return;
    return this.areas.find(a=>a.team===team && a.roll?.turnY === undefined && a.heroBarrel && !a.queuedBarrel) ??
      this.entities.find(e=>e.team===team && e.hero==="barbarian-barrel" && e.hp>0 &&
        e.deploy>0 && !this.captive(e) && !e.clone && !e.abilityUses && !e.queuedBarrel);
  }

  activateAbility(team: Team, card: CardId): PlayResult {
    const unavailable = { ok: false, reason: "Ability unavailable." };
    if (this.winner || !(isChampion(card) || isHero(card))) return unavailable;
    const actor = this.abilityActor(team, card);
    const barrel = !actor && card === "barbarian-barrel" ? this.precastBarrel(team) : undefined;
    const source = actor ?? barrel;
    if (!source || (card === "goblinstein" && (!actor || !this.doctorFor(actor)))) return unavailable;
    const { cost } = isHero(card) ? heroes[card] : abilities[card];
    if (!canAfford(this.players[team].elixir, cost))
      return { ok: false, reason: `You need ${cost} elixir.`, unaffordable: true };
    this.players[team].elixir -= cost;
    this.actions.push({ team, card, tick: this.tick, x: clamp(source.x, 0.5, 17.5), y: clamp(source.y, 0.7, 31.3), ability: true });
    this.emit("spell", team, source.x, source.y, card, cost);
    if (!actor) {
      source.queuedBarrel = true;
      source.refundUntilTick = this.tick + Math.ceil(heroStats.refundMs["barbarian-barrel"]/(STEP*1000));
      return {ok:true,reason:""};
    }
    actor.abilityUses = (actor.abilityUses ?? 0) + 1;
    actor.abilityReady = this.rulesVersion >= CHAMPION_LEVEL_RULES && card === "boss-bandit"
      ? (this.tick + championStats.cooldown * TICKS_PER_SECOND) * STEP
      : this.time + championStats.cooldown;
    if (isHero(card)) {
      const timing = heroes[card];
      if (this.rulesVersion >= HURL_RULES && Object.hasOwn(heroStats.refundMs,card)) {
        const ms = heroStats.refundMs[card as keyof typeof heroStats.refundMs];
        actor.refundUntilTick = this.tick + Math.ceil(ms/(STEP*1000));
      }
      // The cooking quest stops on payment, before the delayed trigger.
      if (card === "mini-pekka" && this.rulesVersion >= BREAKFAST_RULES)
        actor.breakfastLevels = this.breakfastBoost(actor);
      this.cancelAttack(actor);
      actor.castUntil = this.tick + Math.ceil(timing.cast / (STEP*1000));
      if (timing.trigger) actor.triggerTick = this.tick + Math.ceil(timing.trigger / (STEP*1000));
      else this.resolveHero(actor,card);
      return {ok:true,reason:""};
    }
    const timing = interaction.casts[card];
    if (this.rulesVersion >= INTERACTION_RULES && timing.cast > 0) {
      // Trigger and recovery clocks both start at payment. Use integral simulation ticks.
      const caster = card === "goblinstein" ? this.doctorFor(actor)! : actor;
      caster.castUntil = this.tick + Math.ceil(timing.cast / (STEP * 1000));
      this.cancelAttack(caster);
      actor.triggerTick = this.tick + Math.ceil(timing.trigger / (STEP * 1000));
    } else this.resolveAbility(actor, card);
    return { ok: true, reason: "" };
  }

  private resolveAbility(actor: Entity, card: Champion) {
    const team = actor.team;
    const live = this.rulesVersion >= INTERACTION_RULES;
    const enemies = this.entities.filter(v => v.team !== team && v.hp > 0 && !this.isHidden(v));
    const forward = team === "blue" ? -1 : 1;
    switch (card) {
      case "archer-queen":
        actor.invisibleUntil = this.time + (this.cardEffects ? effects.queen.BuffTime/1000 : 3.5);
        actor.cooldown = 0;
        break;
      case "monk": actor.protectedUntil = this.time + interaction.protection / 1000; break;
      case "boss-bandit":
        actor.invisibleUntil = this.time + 1;
        if (live) actor.warpTick = this.tick + Math.ceil(interaction.warp / (STEP * 1000));
        else this.displace(actor, { x: actor.x, y: actor.y + forward }, 4);
        break;
      case "mighty-miner":
        if (live) {
          const bomb=interaction.miner;
          const fuse=bomb.deploy/1000;
          const damage=this.rulesVersion>=CHAIN_RULES?this.championDamage(actor, drillStats.bomb):332;
          this.projectiles.push({
            id: this.nextId++, team, x: actor.x, y: actor.y, tx: actor.x, ty: actor.y,
            target: null, damage, remaining:fuse, duration:fuse, splash:bomb.Radius/1000, air: true,
            style: "giant-skeleton-bomb", stun: 0, source: actor.id, knockback:bomb.Pushback/1000,
            flight: { x: actor.x, y: actor.y }, elapsed: 0, fromHeight: 0.2, toHeight: 0.2, arc: 0,
          });
        } else this.extraBlast(actor, 332, 3, 1, true);
        const exit = 18 - actor.x;
        if (this.rulesVersion >= TUNNEL_RULES && exit !== actor.x) {
          const speed = interaction.miner.travelSpeed;
          const duration = Math.abs(exit - actor.x) / speed;
          actor.tunneling = true;
          actor.target = null;
          resetMovement(actor);
          this.projectiles.push({
            id: this.nextId++, team, x: actor.x, y: actor.y, tx: exit, ty: actor.y,
            target: null, damage: 0, remaining: duration, duration, speed,
            splash: 0, air: false, style: "miner-travel", stun: 0, source: actor.id,
            flight: { x: actor.x, y: actor.y }, elapsed: 0,
          });
        } else actor.x = exit;
        this.cancelAttack(actor);
        actor.combo = 0;
        break;
      case "little-prince":
        if (live) {
          actor.guardianTick = this.tick + Math.ceil(interaction.guardianDelay / (STEP * 1000));
          break;
        }
        this.spawnChild(actor, "champion-guard", actor.x, clamp(actor.y + forward * 2, 0.8, 31.2), true, 0.5);
        for (const v of enemies) if (!v.air && dist(v, actor) <= 3) {
          this.hitFrom(actor, v, 320);
          this.knockback(v, actor, 2);
        }
        break;
      case "skeleton-king": {
        const count = skeletonCount(actor.souls);
        const spawn = { spawnRandomState: areaRandomSeed(this.seed, actor.id) };
        for (let i = 0; i < count; i++) {
          const angle = i * Math.PI * 2 / count;
          const radius = live ? 2.5 + areaRandom(spawn, this.seed) : 2;
          this.spawnChild(actor, "skeletons", clamp(actor.x + Math.cos(angle) * radius, 0.6, 17.4),
            clamp(actor.y + Math.sin(angle) * radius, 0.8, 31.2), true,
            live ? (interaction.skeletonDelay + i * interaction.skeletonInterval) / 1000 : 0.5 + i * 0.2);
        }
        break;
      }
      case "golden-knight": {
        if (this.rulesVersion >= CHAIN_RULES) {
          this.cancelAttack(actor);
          actor.chain={visited:[],ready:this.tick};
          break;
        }
        const targets = enemies.filter(v => !v.air);
        for (let i = 0; i < 10; i++) {
          targets.sort((a, b) => dist(actor, a) - dist(actor, b) || a.id - b.id);
          const v = targets.shift();
          if (!v || dist(actor, v) > 5 + v.radius) break;
          this.displace(actor, v, -Math.max(0, dist(actor, v) - v.radius - actor.radius));
          this.mastery?.creditBody(actor, "HitAnythingWithCharge");
          this.hitFrom(actor, v, 335);
          if (v.kind !== "troop") break;
        }
        break;
      }
      case "goblinstein":
        if (!this.doctorFor(actor)) break;
        actor.linkUntil = this.time + championStats.linkSeconds;
        actor.linkAt = this.time;
        break;
      case "barbarian-king":
        for (const v of enemies) if (v.kind === "troop" && dist(v, actor) <= championStats.grabRadius) {
          this.displace(v, actor, -Math.max(0, dist(v, actor) - 1));
          this.hitFrom(actor, v, this.championEffect(actor, championStats.grab));
        }
        break;
    }
  }

  private heroStat(team: Team, id: Hero, base: number) {
    return this.scaled(team, id, Math.floor(base * 256 / 100));
  }

  private turretHitsAir(e: Entity) {
    return e.heroAppearance === "musketeer-turret" &&
      this.rulesVersion >= HERO_COMBAT_RULES && heroStats.turret.AttacksAir;
  }

  private resolveHero(a: Entity, id: Hero) {
    const enemies = this.entities.filter(e => e.team !== a.team && e.hp > 0 &&
      !this.isHidden(e) && !e.dash).sort((x,y) => dist(a,x)-dist(a,y) || x.id-y.id);
    const troops = enemies.filter(e => e.kind === "troop");
    const summon = (card: CardId, x=a.x, y=a.y-1) =>
      this.scaledSpawn(id,card,a.team,clamp(x,0.6,17.4),clamp(y,0.7,31.3),true,0.25);
    const now = this.time;
    const current = this.rulesVersion >= HERO_COMBAT_RULES;
    const stat = (base: number) => this.heroStat(a.team, id, base);
    const configure = (body: Entity, profile: typeof heroStats.queen) => {
      body.hp = body.maxHp = stat(profile.Hitpoints);
      body.damage = stat(profile.Damage);
      body.interval = profile.HitSpeed / 1000;
      body.range = profile.Range / 1000;
      body.speed = profile.Speed / 60;
    };
    switch (id) {
      case "knight":
        a.shield = a.maxShield = current ? stat(heroStats.shield.ShieldHitpoints) : 512;
        a.heroUntil = now + heroStats.shieldBuff.SpawnTime / 1000;
        for (const v of enemies) if (dist(a,v) <= heroStats.tauntArea.Radius / 1000 && this.validTarget(v,a)) {
          this.cancelAttack(v);
          v.target = a.id;
          v.taunt = a.id;
          const clock = v.kind === "tower" ? heroStats.taunt.CrownTowerDuration : heroStats.taunt.ValidDuration;
          v.tauntUntil = now + (current ? clock / 1000 : 1.1);
        }
        break;
      case "musketeer": {
        const turret = summon("cannon");
        turret.heroAppearance = "musketeer-turret";
        const { turret: profile, shot, turretDeploy } = heroStats;
        turret.hp = turret.maxHp = current ? stat(profile.Hitpoints) : 1536;
        turret.range = profile.Range / 1000;
        turret.damage = current ? stat(shot.Damage) : 148;
        turret.interval = profile.HitSpeed / 1000;
        if (current) {
          turret.lifetime = profile.LifeTime / 1000;
          turret.decayStep = turret.maxHp * STEP / turret.lifetime;
          turret.sightRange = turret.range;
          this.extraBlast(turret, Math.floor(turretDeploy.Damage * 256 / 100),
            turretDeploy.Radius / 1000, turretDeploy.Pushback / 1000);
        }
        break;
      }
      case "giant": {
        if (this.rulesVersion >= HURL_RULES) {
          a.hurlPending = true;
          this.seekHurl(a);
          break;
        }
        const victim = troops.filter(v=>!v.air && dist(a,v)<=2.5+v.radius)
          .sort((x,y)=>y.hp-x.hp)[0];
        if(victim) {
          this.cancelAttack(victim);
          victim.x = victim.x < 9 ? 14 : 4;
          this.shock(victim,current ? heroStats.stun.SpawnTime / 1000 : 1);
          this.hitFrom(a, victim,current ? stat(heroStats.slap.BaseDamage) : 135);
        }
        break;
      }
      case "balloon": {
        if (this.rulesVersion >= CADET_RULES) {
          a.cadetLaunch = this.tick + Math.ceil(heroStats.dropFallback.StartCounterAt/(STEP*1000));
          break;
        }
        const goal = enemies.find(v=>!v.air && dist(a,v)<=6.5);
        const cadet = summon("skeletons",goal?.x,goal?.y);
        cadet.heroAppearance = "balloon-skydiver";
        if (current) {
          configure(cadet, heroStats.cadet);
          this.extraBlast(cadet, Math.floor(heroStats.landing.BaseDamage * 2.56),
            heroStats.landingArea.Radius / 1000, 0, false, { towerDamage: Math.floor(heroStats.landing.TowerDamage * 2.56) });
        } else {
          cadet.hp = cadet.maxHp = 473;
          cadet.damage = 204;
          this.extraBlast(cadet,230,2);
        }
        break;
      }
      case "barbarian-barrel":
        if (this.rulesVersion >= REROLL_RULES) {
          const {reroll,rerollHeal,rerollShot,barrel} = heroStats;
          a.hp += Math.floor((a.maxHp-a.hp)*rerollHeal.DefaultValue/100);
          a.rerollStart = now;
          a.target = null;
          resetMovement(a);
          const duration = reroll.SpawnDelay/1000 + rerollShot.ProjectileRange/1000 * 60/barrel.Speed;
          this.areas.push({id:this.nextId++,card:id,team:a.team,x:a.x,y:a.y,rider:a.id,
            ...(this.rulesVersion >= ROLL_RULES && {roll:{owner:a.team,launch:reroll.SpawnDelay/1000,originY:a.y}}),
            radius:barrel.ProjectileRadius/1000,duration,remaining:duration});
          break;
        }
        this.areas.push({id:this.nextId++, card:id, team:a.team, x:a.x,y:a.y,
          radius:this.cards[id].radius!, duration:durations[id],remaining:durations[id]});
        a.hp = 0; this.markStepEntityDead(a);
        break;
      case "berserker":
        a.heroUntil = a.frenzyUntil = now + heroStats.rage.SpawnTime / 1000;
        if (!this.cardEffects) a.invincibleUntil = a.heroUntil;
        break;
      case "bowler":
        a.heroUntil = now + heroStats.siege.SpawnTime / 1000;
        if (this.rulesVersion >= SIEGE_RULES) {
          const attack = heroStats.siegeAttack;
          a.siege = { start: now, ready: now + heroStats.siegeLock.ActionDuration / 1000,
            range: a.range, sight: a.sightRange, interval: a.interval, speed: a.speed };
          a.range = attack.CustomRange / 1000;
          a.sightRange = attack.CustomSightRange / 1000;
          a.interval = a.interval * 100 / attack.HitSpeedMultiplier;
          a.speed = 0;
          a.target = null;
          resetMovement(a);
        } else {
          a.range += 4;
          a.interval /= 2;
        }
        break;
      case "dark-prince": {
        const blast = heroStats.dismount;
        if (current) this.extraBlast(a, Math.floor(blast.Damage * 2.56), blast.Radius / 1000,
          0, false, { towerDamage: Math.floor(blast.Damage * 2.56 * (100 + blast.CrownTowerDamagePercent) / 100) });
        else this.extraBlast(a,307,3);
        const mount = summon("battle-ram");
        if (current) {
          configure(mount, heroStats.rhino);
          configure(a, heroStats.walker);
          resetMovement(a);
        } else {
          mount.hp = mount.maxHp = 1356;
          mount.damage = 179;
          a.hp = a.maxHp = 1200;
          a.damage = 266;
        }
        mount.heroMount = true;
        a.heroAppearance = "dark-prince-dismounted";
        a.shield = 0;
        break;
      }
      case "electro-wizard":
        if (this.rulesVersion >= SURGE_RULES) {
          a.heroUntil = now + heroStats.surgeTime.SpawnTime / 1000;
          a.normalInterval = a.interval;
          a.interval = a.normalInterval * 100 / heroStats.surge.HitSpeedMultiplier;
          break;
        }
        a.heroUntil = now + 3;
        for (const v of enemies) if (dist(a,v)<=3+v.radius) {
          this.hitFrom(a, v,192);
          this.shock(v,1);
        }
        break;
      case "magic-archer": {
        if (this.rulesVersion >= ARCHER_HERO_RULES) {
          const {decoy, decoyDuration, magicArrow, tripleWindow} = heroStats;
          const dummy = this.spawnChild(a,id,a.x,a.y,true,decoy.DeployTime/1000);
          dummy.heroAppearance = "magic-archer-decoy";
          dummy.hp = dummy.maxHp = stat(decoy.Hitpoints);
          dummy.radius = decoy.CollisionRadius/1000;
          dummy.speed = dummy.damage = 0;
          dummy.fadeAt = now + decoyDuration.Interval/1000;
          a.vanishTick = this.tick + Math.ceil(magicArrow.buffDelay/(STEP*1000));
          a.triple = true;
          a.tripleUntil = now + tripleWindow.ActionDuration/1000;
          break;
        }
        const decoy = summon(id,a.x,a.y);
        decoy.heroAppearance = "magic-archer";
        decoy.hp = decoy.maxHp = current ? stat(heroStats.decoy.Hitpoints) : 271;
        decoy.damage = current ? stat(heroStats.triple.Damage) : 46;
        a.y = Math.min(31,a.y+2);
        a.triple = true;
        break;
      }
      case "goblins":
        if (a.banner) {
          this.deployBrigade(a, 0);
          a.banner.secondAt = now + heroStats.banner.delays[1]/1000;
          a.bannerUntil = now + heroStats.banner.remove/1000;
          break;
        }
        for(let i=0;i<4;i++) summon(id,a.x+Math.cos(i*Math.PI/2),a.y+Math.sin(i*Math.PI/2)).heroAppearance="goblins";
        a.hp=0; this.markStepEntityDead(a);
        break;
      case "ice-golem":
        if (this.rulesVersion >= STORM_RULES) {
          const { storm, stormSlow, stormDamage } = heroStats;
          const duration = storm.LifeDuration / 1000;
          this.areas.push({
            id:this.nextId++, card:id, team:a.team, x:a.x, y:a.y,
            duration, remaining:duration, radius:storm.Radius/1000,
            slowDuration:stormSlow.duration/1000,
            storm:{owner:a.id, damage:stat(stormDamage.BaseDamage), towerDamage:stat(stormDamage.TowerDamage)},
          });
          break;
        }
        // Older replays share the original fixed pulse loop with Valkyrie.
      case "valkyrie":
        if (this.rulesVersion >= WHIRLWIND_RULES) {
          a.whirlwindPaidAt = this.tick;
          this.acquireWhirlwind(a);
          break;
        }
        a.heroPulse = now;
        a.heroUntil = now+3;
        break;
      case "ice-wizard": {
        if (this.rulesVersion >= CUBE_RULES) {
          a.cubeScanAt = now;
          this.seekCube(a);
          break;
        }
        const snowman = summon("ice-golem");
        snowman.heroAppearance = "ice-wizard-snowman";
        snowman.speed = snowman.damage = 0;
        snowman.hp = snowman.maxHp = current ? stat(heroStats.snowman.Hitpoints) : 266;
        if (current) snowman.fadeAt = now + heroStats.snowman.LifeTime / 1000;
        const radius = heroStats.freezeArea.Radius / 1000;
        for (const v of current ? enemies : troops) if (dist(a,v)<=radius+v.radius) {
          if (current) {
            this.hitFrom(a, v, stat(v.kind === "tower" ? heroStats.freeze.TowerDamage : heroStats.freeze.BaseDamage));
            if (v.kind !== "troop" || v.hp <= 0) continue;
          }
          v.frozenBy = snowman.id;
          this.shock(v);
        }
        break;
      }
      case "mega-minion": {
        if (this.rulesVersion >= WARP_RULES) {
          a.returnX = a.x;
          a.returnY = a.y;
          this.startWarp(a,this.warpMark(a) ? "out" : "back");
          break;
        }
        const v = troops.sort((x,y)=>x.hp-y.hp)[0];
        if(v) {
          a.returnX=a.x; a.returnY=a.y;
          a.heroUntil=now+0.5;
          a.x=v.x; a.y=v.y;
          this.hitFrom(a, v,current ? stat(heroStats.warp.Damage) : 422);
        }
        break;
      }
      case "mini-pekka": {
        if (this.rulesVersion >= BREAKFAST_RULES) {
          const { first, power } = heroStats.breakfast;
          const gain = a.breakfastLevels ?? this.breakfastBoost(a);
          const level = Math.min(first + power.length - 1, (a.battleLevel ?? 11) + gain);
          const ratio = power[level - first] / power[11 - first];
          const base = CARD_MAP["mini-pekka"];
          const missing = a.maxHp - a.hp;
          a.battleLevel = level;
          a.damage = Math.round(base.damage * ratio);
          a.maxHp = Math.round(base.hp * ratio);
          a.hp = a.maxHp - missing + Math.floor(missing * heroStats.breakfastHeal.DefaultValue / 100);
          break;
        }
        const steps = [1,2,3,5][Math.min(3,Math.floor((a.age+(a.cooked??0))/5))];
        const hp = Math.floor(a.maxHp * 1.1 ** steps);
        a.hp += hp - a.maxHp;
        a.maxHp = hp;
        a.damage = Math.floor(a.damage * 1.1 ** steps);
        break;
      }
      case "tombstone": {
        const queen = summon("giant");
        if (current) configure(queen, heroStats.queen);
        else queen.hp = queen.maxHp = 4224;
        queen.heroQueen = now+1;
        a.hp=0; this.markStepEntityDead(a);
        break;
      }
      case "wizard":
        a.air=true;
        a.heroUntil=now+heroStats.flight.SpawnTime/1000;
        break;
    }
    this.stepPositionsDirty=true;
    this.emit("hit",a.team,a.x,a.y,id,0);
  }

  private deployBrigade(flag: Entity, wave: number) {
    const { offsets, forward, deploy } = heroStats.banner;
    const x = flag.x + (flag.x > 9 ? -1 : 1) * offsets[wave]/1000;
    const y = flag.y + (flag.team === "blue" ? -1 : 1) * forward/1000;
    const troop = this.spawnChild(flag, "goblins", clamp(x,0.6,17.4), clamp(y,0.7,31.3), true, deploy/1000);
    troop.heroAppearance = "goblins";
  }

  private warpEligible(actor: Entity, v: Entity) {
    return v.hp > 0 && v.team !== actor.team && v.kind !== "tower" &&
      !this.isHidden(v) && (v.invisibleUntil ?? 0) <= this.time && !(v.clone && v.deploy > 0);
  }

  warpMark(actor: Entity) {
    const marked = this.findEntity(actor.warpTarget);
    return marked && this.warpEligible(actor,marked) ? marked : undefined;
  }

  private trackWarp(actor: Entity) {
    if (actor.warpTarget !== undefined) {
      if (this.warpMark(actor)) return;
      actor.warpTarget = undefined;
      actor.warpSearchAt = this.time + heroStats.warpMark.search/1000;
    }
    if (this.time + 1e-8 < actor.warpSearchAt!) return;
    let best: Entity | undefined;
    for (const v of this.entities) {
      if (!this.warpEligible(actor,v)) continue;
      if (!best || v.maxHp < best.maxHp ||
          (v.maxHp === best.maxHp && dist(actor,v) > dist(actor,best))) best = v;
    }
    actor.warpTarget = best?.id;
  }

  private startWarp(actor: Entity, leg: "out" | "back") {
    this.cancelAttack(actor);
    resetMovement(actor);
    actor.target = null;
    actor.warpLeg = leg;
    actor.warpStarted = this.time;
    actor.warpReturnAt = actor.warpBoostUntil = undefined;
    if (leg === "back") actor.invisibleUntil = undefined;
  }

  private advanceWarp(actor: Entity) {
    const marked = this.warpMark(actor);
    if (actor.warpLeg !== "back" && (!marked || this.time + 1e-8 >= (actor.warpReturnAt ?? Infinity)))
      this.startWarp(actor,"back");
    if (!actor.warpLeg) return;
    const back = actor.warpLeg === "back";
    const flight = back ? heroStats.warpBack : heroStats.warpFlight;
    const x = back ? actor.returnX! : marked!.x;
    const y = back ? actor.returnY! : marked!.y;
    const distance = Math.hypot(x-actor.x,y-actor.y);
    const elapsed = this.time - actor.warpStarted!;
    const travel = (flight.Speed + flight.Acceleration * (elapsed + STEP/2)) * STEP / 60;
    const ratio = distance <= travel ? 1 : travel / distance;
    actor.x += (x-actor.x)*ratio;
    actor.y += (y-actor.y)*ratio;
    if (ratio < 1) return;
    actor.warpStarted = actor.warpLeg = undefined;
    if (back) {
      actor.warpTarget = actor.returnX = actor.returnY = undefined;
      actor.castUntil = this.tick + 1;
      return;
    }
    actor.warpReturnAt = this.time + heroStats.warpWindow.ReturnDelay/1000;
    actor.warpBoostUntil = actor.invisibleUntil = this.time + heroStats.warpBuff.SpawnTime/1000;
    actor.target = marked!.id;
    if (actor.stun <= 0 && dist(actor,marked!) <= heroStats.warpMark.reach/1000) {
      actor.cooldown = actor.attack = actor.interval;
      this.beginAudio(actor);
      this.releaseAttack(actor,marked,actor.damage);
    }
  }

  private launchCadet(balloon: Entity) {
    balloon.cadetLaunch = undefined;
    const {dropRange,dropShot,dropMuzzle} = heroStats;
    let goal: Entity | undefined;
    let nearest = Infinity;
    for (const v of this.entities) {
      if (v.team === balloon.team || v.hp <= 0 || v.air || v.kind === "tower" ||
          this.isHidden(v) || (v.invisibleUntil ?? 0)>this.time) continue;
      const distance = dist(balloon,v);
      if (distance > dropRange.Radius/1000+v.radius || distance > nearest ||
          (distance === nearest && goal && goal.hp >= v.hp)) continue;
      goal = v;
      nearest = distance;
    }
    const {team,x,y} = balloon;
    const tx = goal?.x ?? x, ty = goal?.y ?? y;
    const height = entityVisualHeight(balloon,this.rulesVersion) + dropMuzzle.StartPositionZOffset/1000;
    const offset = goal && nearest ? Math.min(1,dropMuzzle.ProjectileStartOffset/1000/nearest) : 0;
    this.projectiles.push({
      id:this.nextId++, team, source:balloon.id, style:"hero-balloon-drop",
      x,y,tx,ty,target:goal?.id ?? null,homing:dropShot.Homing,
      flight:{x:x+(tx-x)*offset,y:y+(ty-y)*offset}, dropHeight:height,
      speed:dropShot.Speed/60, duration:1, remaining:1, damage:0, splash:0, stun:0, air:false,
    });
  }

  private advanceCadet(p: Projectile) {
    const {dropRamp,dropShot,cadet} = heroStats;
    const ms = p.elapsed!*1000 + 1e-6;
    if (ms >= dropRamp.StartCounterAt) {
      const count = 1 + Math.floor((ms-dropRamp.StartCounterAt)/dropRamp.Interval);
      // ActionOverrideProjectileSpeed uses the package's fixed-point logarithm.
      p.speed = Math.floor(Math.log(Math.max(5,count*2-1))*10000/80)/60;
    }
    const point = p.flight!;
    const dx = p.tx-point.x, dy = p.ty-point.y, dz = p.dropHeight!-0.2;
    const distance = Math.hypot(dx,dy,dz);
    const travel = p.speed! * STEP;
    if (distance > travel) {
      point.x += dx * travel/distance;
      point.y += dy * travel/distance;
      p.dropHeight! -= dz * travel/distance;
      p.remaining = (distance-travel)/p.speed!;
      p.duration = p.elapsed! + p.remaining;
      return;
    }
    p.remaining = 0;
    const body = this.scaledSpawn("balloon","skeletons",p.team,p.tx,p.ty,true,dropShot.SpawnCharacterDeployTime/1000);
    body.heroAppearance = "balloon-skydiver";
    body.cadetLanding = true;
    body.hp = body.maxHp = this.heroStat(p.team,"balloon",cadet.Hitpoints);
    body.damage = this.heroStat(p.team,"balloon",cadet.Damage);
    body.speed = cadet.Speed/60;
    body.radius = cadet.CollisionRadius/1000;
    body.sightRange = cadet.SightRange/1000;
    body.range = cadet.Range/1000;
    body.interval = cadet.HitSpeed/1000;
    this.emit("deploy",p.team,body.x,body.y,"skeletons");
  }

  private markCold(wizard: Entity, victim: Entity, duration: number) {
    const marks: Record<number,number> = {};
    for (const [id,expiry] of Object.entries(victim.coldMarks ?? {}))
      if (expiry > this.time) marks[Number(id)] = expiry;
    marks[wizard.id] = this.time + duration;
    victim.coldMarks = marks;
  }

  private seekCube(wizard: Entity) {
    let closest: Entity | undefined;
    let distance = Infinity;
    for (const v of this.entities) {
      if (v.team === wizard.team || v.hp <= 0 || this.isHidden(v) ||
          (v.coldMarks?.[wizard.id] ?? 0) <= this.time) continue;
      const d = dist(wizard,v);
      if (d < distance) { distance = d; closest = v; }
    }
    if (closest) this.aimCube(wizard,closest);
    else wizard.cubeScanAt = (wizard.cubeScanAt ?? this.time) + heroStats.cubeScan.Interval/1000;
  }

  private aimCube(wizard: Entity, target: Entity, immediate = false) {
    const direction = target.team === "blue" ? -1 : 1;
    const x = target.x;
    const near = target.y + target.radius * direction;
    const far = near + heroStats.cube.offset/1000 * direction;
    const y = far < 0.6 || far > 31.4 || overWater(x,far) ? clamp(near,0.6,31.4) : far;
    wizard.cubeScanAt = undefined;
    wizard.cubeAim = {x,y,tick:this.tick + (immediate ? 0 : Math.ceil(heroStats.cube.delay/(STEP*1000)))};
    if (immediate) this.placeCube(wizard);
  }

  private placeCube(wizard: Entity) {
    const {x,y} = wizard.cubeAim!;
    wizard.cubeAim = undefined;
    const {snowman,cubeDummy,freezeArea} = heroStats;
    const cube = this.scaledSpawn("ice-wizard","ice-golem",wizard.team,x,y,true,
      (cubeDummy.LifeDuration+snowman.DeployTime)/1000,
      {visualDelay:(cubeDummy.LifeDuration+snowman.DeployDelay)/1000,onDeath:wizard.hp<=0});
    cube.heroAppearance = "ice-wizard-snowman";
    cube.speed = cube.damage = 0;
    cube.radius = snowman.CollisionRadius/1000;
    cube.hp = cube.maxHp = this.heroStat(wizard.team,"ice-wizard",snowman.Hitpoints);
    cube.cubeFreezeAt = this.time + cubeDummy.LifeDuration/1000;
    for (const v of this.entities) if (v.team !== wizard.team && v.hp > 0 && !v.banner &&
      dist(cube,v) <= freezeArea.Radius/1000 + v.radius) this.shock(v,cubeDummy.BuffTime/1000);
  }

  private advanceCube(cube: Entity) {
    const {snowman,freezeArea,freeze,cubeScan} = heroStats;
    if (cube.cubeFreezeAt !== undefined && this.time+1e-8 >= cube.cubeFreezeAt) {
      cube.cubeFreezeAt = undefined;
      cube.fadeAt = this.time + snowman.LifeTime/1000;
      cube.cubeCheckAt = this.time + 0.1;
      const limit = this.entities.length;
      for (let i=0;i<limit;i++) {
        const victim = this.entities[i];
        if (victim.team === cube.team || victim.hp <= 0 || victim.banner || victim.dash ||
            dist(cube,victim) > freezeArea.Radius/1000 + victim.radius) continue;
        const base = victim.kind === "tower" ? freeze.TowerDamage : freeze.BaseDamage;
        this.hitFrom(cube,victim,this.heroStat(cube.team,"ice-wizard",base),false,true);
        if (victim.hp <= 0) continue;
        victim.cubeOwners = [...(victim.cubeOwners ?? []),cube.id];
        victim.frozenBy = cube.id;
        this.shock(victim,2*STEP);
      }
      this.emit("spell",cube.team,cube.x,cube.y,"freeze",0);
    }
    if (cube.cubeCheckAt !== undefined && this.time+1e-8 >= cube.cubeCheckAt) {
      if (this.entities.some(v=>v.hp > 0 && v.cubeOwners?.includes(cube.id)))
        cube.cubeCheckAt += cubeScan.Interval/1000;
      else {
        cube.cubeCheckAt = undefined;
        cube.fadeAt = Math.min(cube.fadeAt!,this.time+heroStats.cube.emptyDelay/1000);
      }
    }
  }

  private seekHurl(giant: Entity) {
    if (giant.stun > 0 || (giant.castUntil ?? 0) > this.tick) return;
    let target: Entity | undefined;
    let highest = -1;
    for (const v of this.entities) {
      if (v.team === giant.team || v.kind !== "troop" || v.hp <= 0 || v.hurl ||
          v.dash || v.jumpGoal || this.isHidden(v) || (v.invisibleUntil ?? 0) > this.time ||
          dist(giant,v) > heroStats.hurlRange.Radius / 1000 + v.radius) continue;
      const health = v.hp + (v.shield ?? 0);
      if (health > highest || (health === highest && target && v.id < target.id)) {
        target = v;
        highest = health;
      }
    }
    if (!target) return;
    giant.hurlPending = undefined;
    giant.hurlStart = this.time;
    giant.castUntil = this.tick + Math.ceil(heroStats.hurlLock.ActionDuration/(STEP*1000));
    this.cancelAttack(giant);
    resetMovement(giant);
    target.hurl = {
      caster:giant.id, team:giant.team, direction:giant.x < 9 ? 1 : -1,
      launch:this.tick + Math.ceil(heroStats.hurlPush.PushbackDelay/(STEP*1000)),
      damage:this.heroStat(giant.team,"giant",heroStats.slap.BaseDamage),
    };
  }

  private advanceHurl(v: Entity) {
    const h = v.hurl!;
    if (this.tick < h.launch) return;
    if (h.from === undefined) {
      if (v.dash || v.jumpGoal || this.isHidden(v)) {
        const giant = this.findEntity(h.caster);
        if (giant && giant.hp > 0) giant.hurlPending = true;
        v.hurl = undefined;
        return;
      }
      this.cancelAttack(v);
      this.shock(v,heroStats.stun.SpawnTime/1000);
      v.hurl = {...h,from:v.x};
    }
    const from = h.from ?? v.x;
    const end = clamp(from + h.direction * heroStats.hurlPush.PushbackStrength/1000,0.5,17.5);
    const t = Math.min(1,(this.tick-h.launch)*STEP*1000/heroStats.hurlFlight.Duration);
    v.x = from + (end-from)*t;
    v.hurlHeight = 4*t*(1-t)*heroStats.hurlFlight.Height/1000;
    if (t < 1) return;
    v.hurl = v.hurlHeight = undefined;
    v.y = displacedY(v,v.x,v.y,this.rulesVersion);
    const source = this.findEntity(h.caster) ?? "giant";
    const limit = this.entities.length;
    for (let i=0;i<limit;i++) {
      const enemy = this.entities[i];
      if (enemy.hp <= 0 || enemy.team === h.team || enemy.air || enemy.dash || enemy.jumpGoal ||
          this.isHidden(enemy) || dist(v,enemy)>heroStats.hurlImpact.Radius/1000+enemy.radius) continue;
      this.hitFrom(source,enemy,h.damage);
      this.emit("hit",h.team,enemy.x,enemy.y,"giant",h.damage);
    }
  }

  private advanceHero(e: Entity) {
    if (e.hurlStart !== undefined && (e.castUntil ?? 0) <= this.tick) e.hurlStart = undefined;
    if (e.hurlPending) this.seekHurl(e);
    if (e.banner) {
      // A payment inside the window protects both waves through cast recovery.
      if (e.triggerTick !== undefined) return;
      if (e.banner.secondAt !== undefined && this.time + 1e-8 >= e.banner.secondAt) {
        this.deployBrigade(e, 1);
        e.banner.secondAt = undefined;
      }
    }
    if (e.tripleUntil !== undefined && this.time + 1e-8 >= e.tripleUntil) {
      e.triple = e.tripleUntil = undefined;
    }
    if (e.heroQueen !== undefined && e.heroQueen <= this.time) {
      this.spawnChild(e,"skeletons",e.x,e.y,true,0.2);
      e.heroQueen=this.time+1;
    }
    if (e.frozenBy !== undefined) {
      if (this.entities.some(v=>v.id===e.frozenBy && v.hp>0)) e.stun=Math.max(e.stun,2*STEP);
      else e.frozenBy=undefined;
    }
    if (e.bannerUntil !== undefined && this.time >= e.bannerUntil) { e.hp=0; this.markStepEntityDead(e); return; }
    if (e.heroUntil === undefined) return;
    if (this.time >= e.heroUntil) {
      if (e.normalInterval !== undefined) {
        e.interval = e.normalInterval;
        e.normalInterval = e.surgeTarget = undefined;
      }
      if(e.hero==="knight") e.shield=0;
      if(e.hero==="wizard") e.air=false;
      if (e.siege) {
        this.cancelAttack(e);
        e.target = null;
        e.range = e.siege.range;
        e.sightRange = e.siege.sight;
        e.interval = e.siege.interval;
        e.speed = e.siege.speed;
        e.siege = undefined;
      } else if (e.hero === "bowler") {
        e.range -= 4;
        e.interval *= 2;
      }
      if(e.hero==="mega-minion"){e.x=e.returnX!; e.y=e.returnY!; this.stepPositionsDirty=true;}
      e.heroUntil=e.heroPulse=undefined;
    } else if(e.heroPulse !== undefined && e.heroPulse<=this.time) {
      const spin=e.hero==="valkyrie";
      e.heroPulse=this.time+(spin?0.4:1.5);
      if(spin) {
        const goal=this.entities.filter(v=>v.team!==e.team && !v.air && v.hp>0 && dist(e,v)<5.5)
          .sort((a,b)=>dist(a,e)-dist(b,e))[0];
        if(goal) this.displace(e,goal,-Math.max(0,dist(e,goal)-1));
      }
      for(const v of this.entities) if(v.team!==e.team && v.hp>0 &&
          (!spin||!v.air) && dist(e,v)<=(spin?2.5:4)+v.radius) {
        if(!spin) this.chill(v,2);
        this.hitFrom(e, v,spin?97:84);
      }
    }
  }

  private resolveCasts() {
    for (const actor of this.entities) {
      if (actor.hp <= 0 || actor.clone) continue;
      if (this.captive(actor) || (actor.card === "goblinstein" && this.combatFixes &&
          this.captive(this.doctorFor(actor)))) {
        // A paid cast waits for release rather than moving a captive out of its cage.
        for (const key of ["triggerTick", "castUntil", "vanishTick", "warpTick", "guardianTick"] as const)
          if (actor[key] !== undefined && actor[key] >= this.tick) actor[key]++;
        continue;
      }
      if (actor.queuedBarrel && actor.deploy <= 0 && actor.stun <= 0) {
        actor.queuedBarrel = undefined;
        actor.abilityUses = 1;
        const timing = heroes["barbarian-barrel"];
        actor.triggerTick = this.tick + Math.ceil(timing.trigger/(STEP*1000));
        actor.castUntil = this.tick + Math.ceil(timing.cast/(STEP*1000));
        this.cancelAttack(actor);
      }
      if (actor.warpSearchAt !== undefined && !actor.abilityUses) this.trackWarp(actor);
      if (actor.returnX !== undefined && this.rulesVersion >= WARP_RULES) this.advanceWarp(actor);
      if (actor.cadetLaunch !== undefined && this.tick >= actor.cadetLaunch) this.launchCadet(actor);
      if (actor.cubeScanAt !== undefined && this.time+1e-8 >= actor.cubeScanAt) this.seekCube(actor);
      if (actor.cubeAim && this.tick >= actor.cubeAim.tick) this.placeCube(actor);
      if (actor.triggerTick === this.tick && actor.hero) {
        actor.triggerTick=undefined;
        this.resolveHero(actor, actor.hero);
      }
      if (actor.triggerTick === this.tick && isChampion(actor.card)) {
        actor.triggerTick = undefined;
        this.resolveAbility(actor, actor.card);
      }
      if (actor.vanishTick === this.tick) {
        actor.vanishTick = undefined;
        actor.invisibleUntil = this.time + heroStats.archerHide.SpawnTime/1000;
        actor.warpTick = this.tick + Math.ceil(heroStats.archerDelay.WarpDelay/(STEP*1000));
      }
      if (actor.warpTick === this.tick) {
        actor.warpTick = undefined;
        const archer = actor.hero === "magic-archer";
        if (archer && heroStats.archerWarp.ResetTarget) actor.target = null;
        const offset = archer ? heroStats.archerWarp.WarpY : interaction.warpY;
        this.displace(actor, {x: actor.x, y: actor.y + (actor.team === "blue" ? -1 : 1)}, -offset / 1000);
      }
      if (actor.guardianTick === this.tick) {
        actor.guardianTick = undefined;
        this.spawnChild(actor, "champion-guard", actor.x,
          clamp(actor.y + (actor.team === "blue" ? -2 : 2), 0.8, 31.2), true, 0.3);
        this.extraBlast(actor, championStats.rescue, interaction.guardRadius / 1000, interaction.guardPush / 1000);
      }
    }
  }

  play(
    team: Team,
    slot: number,
    x: number,
    y: number,
  ): PlayResult {
    const p = this.players[team];
    const played = p.hand[slot];
    if (!played) return { ok: false, reason: "Select a card." };
    if (this.drawTicksLeft(team, slot))
      return { ok: false, reason: "That card is still being drawn." };
    const id = this.cardForPlay(team, played);
    const boosted = mirrorBoost(played, this.rulesVersion);
    const cost = this.cardCost(team, played);
    if (!id || cost === null)
      return { ok: false, reason: "Play another card before Mirror." };
    const c = this.cards[id];
    if (!canAfford(p.elixir, cost))
      return { ok: false, unaffordable: true, reason: `You need ${cost} elixir.` };
    const allowed = this.canPlace(team, played, x, y);
    if (!allowed.ok) return allowed;
    const prompt = this.prompt;
    if (prompt) { x = prompt.x; y = prompt.y; }
    let teamTroops = 0;
    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (e.kind === "troop" && e.team === team && e.hp > 0) teamTroops++;
    }
    if (teamTroops > 160)
      return { ok: false, reason: "Too many troops on the field." };
    let evolved = false;
    const evolution = team === "blue" ? this.evolution : this.opponentEvolution;
    if (evolution && evolution === played) {
      const charge = p.evolutionCharge ?? 0;
      evolved = charge >= evo.cycles[evolution];
      p.evolutionCharge = evolved ? 0 : charge + 1;
      if (played === "mirror" && !isEvolution(id)) evolved=false;
    }
    p.elixir -= cost;
    if(team==="blue")this.mastery?.play(played,cost);
    cycle(p, slot, this.tick, this.timeline.phaseAt(this.tick));
    if (this.rulesVersion >= 5) p.lastPlayed = id;
    this.actions.push({ tick: this.tick, team, card: played, x, y });
    if (prompt) this.advanceLesson(true);
    if (id !== "miner")
      this.emit(
        c.kind === "spell" ? "spell" : "deploy",
        team,
        x,
        y,
        id,
        played === "mirror" ? cost : undefined,
        undefined,
        cost,
      );
    if (played === "mirror") this.emitAudio("cast", team, "mirror");
    if (id !== "heal" || c.kind === "spell") this.emitAudio("cast", team, id);
    if (c.kind === "spell") {
      if (isExtraSpell(id)) {
        if (this.rulesVersion >= INTERACTION_RULES && id === "giant-snowball") {
          const origin = {x: 9, y: team === "blue" ? 30 : 2};
          const speed = interaction.snowballSpeed / 60;
          const duration = Math.max(STEP, dist(origin, {x, y}) / speed);
          this.projectiles.push({
            ...origin, id: this.nextId++, team, tx:x, ty:y, target:null, source:0,
            speed, duration, remaining:duration, elapsed:0, flight:{...origin},
            ...(this.combatFixes && boosted && {mirrorBoost: true as const}),
            damage:this.scaled(team,id,mirrorAmount(c.damage,boosted),boosted), towerDamage:this.scaled(team,id,mirrorAmount(45,boosted),boosted),
            splash:c.radius!, air:true, style:id, stun:0, slow:3, knockback:evolved?0:1.8,
            ...(evolved && {evolved:true as const}),
            fromHeight:2.4, toHeight:0.25, arc:4,
          });
          return {ok:true,reason:""};
        }
        const {barrelLaunch,barrel} = heroStats;
        const roll = id==="barbarian-barrel" && this.rulesVersion>=ROLL_RULES ?
          {owner:team,launch:barrelLaunch.distance/1000*60/barrelLaunch.speed,originY:y} : undefined;
        const duration = roll ? roll.launch + barrel.ProjectileRange/1000*60/barrel.Speed :
          this.rulesVersion >= INTERACTION_RULES && id === "royal-delivery"
          ? interaction.delivery / 1000 : durations[id];
        this.areas.push({ id: this.nextId++, team, card: id, x, y, duration, remaining: duration,
          ...(roll && {roll}),
          ...(team==="blue" && played==="barbarian-barrel" && this.hero===played && {heroBarrel:true as const}),
          radius: c.radius!, ...(boosted && { mirrorBoost: true as const }) });
        return { ok: true, reason: "" };
      }
      if (id === "rage" && this.rulesVersion >= RAGE_RULES) {
        this.dropRage(team, x, y, 0, boosted);
        return { ok: true, reason: "" };
      }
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
          ...(boosted && { mirrorBoost: true as const }),
          elapsed: 0,
          fromHeight: 2.4,
          toHeight: 0.25,
          arc: 6,
        });
        this.audioProjectiles.set(this.projectiles.at(-1)!.id, id);
        if (evolved) {
          const barrel=this.projectiles.at(-1)!;
          this.projectiles.push({...barrel,id:this.nextId++,tx:18-x,flight:{...origin},decoy:true});
        }
        return { ok: true, reason: "" };
      }
      if (id === "log") {
        const log = logSpellProjectile(team, { x, y }, this.rulesVersion, this.nextId++, boosted);
        if (this.levels && this.rulesVersion >= UPGRADE_RULES) {
          log.damage = this.scaled(team,id,log.damage,boosted);
          log.towerDamage = this.scaled(team,id,log.towerDamage!,boosted);
        }
        if (this.combatFixes && boosted) log.mirrorBoost = true;
        this.projectiles.push(log);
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
              ? poisonForRules(this.rulesVersion)
              : id === "heal"
                ? heal
              : id === "rage"
                ? rage
                : id === "lightning"
                  ? lightningRules(this.rulesVersion)
                  : id === "tornado"
                    ? tornadoForRules(this.rulesVersion)
                    : id === "graveyard"
                      ? graveyardRules(this.rulesVersion)
                      : cloneForRules(this.rulesVersion);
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
          ...(boosted && { mirrorBoost: true as const }),
          duration,
          remaining: duration,
          ...((id === "freeze" || id === "lightning") && this.rulesVersion >= STRIKE_RULES
            ? { nativeStrikes: true } : {}),
          ...(id === "poison" && this.rulesVersion >= POISON_RULES ? { stackingPoison: true } : {}),
          ...(id === "freeze" && this.rulesVersion >= 63
            ? { freezeOnCast: true }
            : {}),
          ...(id === "rage" && this.rulesVersion >= 60
            ? { rageAffectsStructures: true }
            : {}),
          ...(id === "lightning"
            ? { hitAt: lightningRules(this.rulesVersion).strikeInterval, struck: [] }
            : id === "tornado"
              ? {
                  ...tornadoClocks(this.rulesVersion),
                  ...(this.levels && this.rulesVersion >= WIND_RULES && {
                    wind: {
                      style: "tornado" as const, source: 0,
                      damage: this.scaled(team, id, mirrorAmount(tornadoRules.damage, boosted), boosted),
                      towerDamage: this.scaled(team, id, mirrorAmount(tornadoRules.towerDamage, boosted), boosted),
                      interval: tornadoRules.damageInterval, attraction: tornadoRules.attractPercentage,
                    },
                  }),
                }
              : id === "graveyard"
                ? this.rulesVersion >= GRAVEYARD_RULES
                  ? { spawnIndex: 0 }
                  : {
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
      const waves = appendDirectShots(this.projectiles, this.nextId, c, team, { x, y }, this.rulesVersion, boosted);
      for (let i = this.projectiles.length - waves; i < this.projectiles.length; i++) {
        this.audioProjectiles.set(this.nextId++, id);
        if (this.combatFixes && boosted) this.projectiles[i].mirrorBoost = true;
      }
      if(this.levels) for(let i=this.projectiles.length-waves;i<this.projectiles.length;i++) {
        const shot=this.projectiles[i];
        shot.damage=this.scaled(team,id,shot.damage,boosted);
        if(shot.towerDamage) shot.towerDamage=this.scaled(team,id,shot.towerDamage,boosted);
      }
      if(evolved && id==="zap") {
        const zap=this.projectiles.at(-1)!;
        this.projectiles.push({...zap,id:this.nextId++,splash:zap.splash+0.5,delay:1.45,flight:{x,y}});
      }
    } else if (id === "miner") {
      const origin = { x: 9, y: team === "blue" ? 29 : 3 };
      const duration = Math.max(STEP, dist(origin, { x, y }) / miner.travelSpeed);
      this.projectiles.push({
        id: this.nextId++, team, x: origin.x, y: origin.y, tx: x, ty: y,
        target: null, damage: 0, remaining: duration, duration,
        splash: 0, air: false, style: "miner-travel", stun: 0, source: 0,
        flight: { ...origin }, speed: miner.travelSpeed, elapsed: 0,
        ...(boosted && { mirrorBoost: true as const }),
      });
      this.emit("spell", team, origin.x, origin.y, "miner", 0, { effect: "miner-travel" }, cost);
    } else {
      const unitId = deployedBody(id, this.rulesVersion);
      const positions = deploymentPositions(
        id,
        { x, y },
        team,
        undefined,
        this.rulesVersion,
        undefined,
        this.nativeGroundDeployment ? deploymentYBounds(id, this.entities, team, x, undefined, this.rulesVersion) : undefined,
      );
      const deploy = deploymentTime(id, this.rulesVersion);
      // The General is listed separately from the regular fifteen soldiers.
      const general = this.cardEffects && evolved && id === "skeleton-army" ? 1 : 0;
      if (general) positions.unshift({x, y:clamp(y + (team === "blue" ? 1 : -1),0.8,31.2)});
      const stagger = positions.length > 1 && this.rulesVersion >= 18;
      const squadId = this.nextId;
      let monster: Entity | undefined;
      for (let index = 0; index < positions.length; index++) {
        const point = positions[index];
        const deployed = this.spawn(
          deploymentBody(id, index, this.rulesVersion, cost),
          team,
          point.x,
          point.y,
          true,
          deploy,
          {
            visualDelay: general && !index ? effects.general.DeployDelay/1000 :
              stagger ? deploymentVisualDelay(id, index - general, positions.length - general, this.rulesVersion) : 0,
            laneHintX: x,
            boosted,
            squadSlot: unitId === "three-musketeers" ? index : undefined,
          },
        );
        this.mastery?.bind(deployed,played);
        if(this.levels) this.scaleBody(deployed,id);
        if (team === "blue" && this.hero === played) {
          deployed.hero=this.hero;
          if (played === "mega-minion" && this.rulesVersion >= WARP_RULES)
            deployed.warpSearchAt = this.time + heroStats.warpMark.start/1000;
          if (played === "goblins" && this.rulesVersion >= BANNER_RULES) deployed.bannerGroup = squadId;
        }
        if (evolved) {
          deployed.evolved = true;
          if(id==="minion-horde") deployed.veil=true;
          if(id==="royal-hogs") deployed.air=true;
          if(id==="witch") deployed.healingLimit=Math.floor(deployed.maxHp*(this.cardEffects ? effects.witch.MaxHealPercent/100 : 1.73));
          if (this.cardEffects) {
            if (id === "mortar") deployed.interval = effects.mortarInterval/1000;
            if (id === "skeleton-barrel") deployed.hp = deployed.maxHp = this.effectAmount(deployed, effects.skeletonBarrel.Hitpoints);
            const initial = id === "elite-barbarians" ? effects.spearClock.StartCounterAt :
              id === "hunter" ? effects.net.InitialCooldown :
              id === "electro-giant" ? effects.pulse.StartCounterAt : undefined;
            if (initial !== undefined) deployed.formAt = this.time + deploy + initial/1000;
          }
          if(id==="skeleton-army") {
            if(this.cardEffects && index === 0) {
              const g = effects.general;
              deployed.hp = deployed.maxHp = this.effectAmount(deployed,g.Hitpoints);
              deployed.shield = deployed.maxShield = this.effectAmount(deployed,g.ShieldHitpoints);
              deployed.damage = this.effectAmount(deployed,g.Damage);
              deployed.range = g.Range/1000;
              deployed.interval = g.HitSpeed/1000;
              deployed.radius = g.CollisionRadius/1000;
            } else if(index===0) {
              deployed.hp=deployed.maxHp=deployed.hp*4;
              deployed.shield=deployed.maxShield=this.rulesVersion >= UPGRADE_RULES ? this.scaled(team,id,180) : 180;
            } else {
              deployed.leader=squadId;
              if (!this.cardEffects) deployed.invincibleUntil=deployed.invisibleUntil=1e6;
            }
          }
          if (id === "skeletons") deployed.evolutionGroup = squadId;
          if (id === "wizard") deployed.shield = deployed.maxShield = this.rulesVersion >= UPGRADE_RULES ? this.scaled(team,id,evo.shield) : evo.shield;
          if (id === "bats") {
            deployed.hp = deployed.maxHp = evolvedBatHp(deployed.hp);
            deployed.healingLimit = Math.floor(deployed.hp * evo.batCap / 100);
          }
          if (id === "pekka") deployed.healingLimit = Math.floor(deployed.hp * evo.soulCap / 100);
          if (id === "archers") {
            deployed.range *= evo.range / 100;
            if (deployed.sightRange) deployed.sightRange *= evo.sight / 100;
          }
          if (id === "knight") deployed.fortifyAt = this.time + deploy + evo.fortify / 1000;
        }
        if (id === "goblinstein" && this.rulesVersion >= INTERACTION_RULES) {
          if (!index) monster = deployed;
          else if (monster) monster.partnerId = deployed.id;
        }
      }
    }
    return { ok: true, reason: "" };
  }
  private scaleBody(e:Entity,card:CardId,levelTeam = e.team) {
    if (this.rulesVersion >= SUMMON_LEVEL_RULES) e.levelSource = card;
    // Health badges and Chef store the source level and apply Mirror once.
    e.battleLevel = this.battleLevel(levelTeam,
      e.mirrorBoost && this.rulesVersion >= MIRROR_LEVEL_RULES ? "mirror" : card);
    e.damage=this.scaled(levelTeam,card,e.damage,e.mirrorBoost);
    if (e.clone && this.rulesVersion >= SUMMON_LEVEL_RULES) return;
    e.hp=e.maxHp=this.scaled(levelTeam,card,e.maxHp,e.mirrorBoost);
    if(e.shield) e.shield=e.maxShield=this.scaled(levelTeam,card,e.shield,e.mirrorBoost);
    if(e.lifetime) e.decayStep=e.maxHp/e.lifetime*STEP;
  }
  private spawnChild(parent: Entity, id: CardId, x: number, y: number, audio: boolean, deploy: number) {
    const child = this.spawn(id, parent.team, x, y, audio, deploy, {
      cloned: this.rulesVersion >= 61 && parent.clone === true,
      boosted: parent.mirrorBoost,
      onDeath: parent.hp <= 0,
    });
    if (id === "skeletons" && (parent.hero === "tombstone" || parent.heroQueen !== undefined))
      child.heroAppearance = "tombstone-skeleton";
    if (id === "goblin-brawler" && parent.evolved) child.evolved = true;
    this.mastery?.bind(child,parent);
    if (parent.levelSource) this.scaleBody(child, parent.levelSource);
    return child;
  }
  private scaledSpawn(source: CardId, ...args: Parameters<Battle["spawn"]>) {
    const body = this.spawn(...args);
    this.mastery?.bind(body,body.mirrorBoost ? "mirror" : source);
    if (this.levels && this.rulesVersion >= SUMMON_LEVEL_RULES) this.scaleBody(body, source);
    return body;
  }
  private spawn(
    id: CardId, team: Team, x: number, y: number, audio = true, deploy = 1,
    {
      visualDelay = 0, laneHintX, cloned = false, boosted = false, squadSlot, onDeath = false,
    }: {
      visualDelay?: number;
      laneHintX?: number;
      cloned?: boolean;
      boosted?: boolean;
      squadSlot?: number;
      onDeath?: boolean;
    } = {},
  ) {
    const c = this.cards[id];
    const meta = this.#metadata[id];
    const entityId = this.nextId++;
    const kind = c.kind === "building" ? "building" : "troop";
    const hp = cloned ? 1 : mirrorAmount(c.hp, boosted);
    const shield = cloned ? Math.min(1, meta.baseShield) : mirrorAmount(meta.baseShield, boosted);
    const unit = createUnitEntity(
      entityId, id, team, x, y, kind, hp, shield, cloned, meta, c, deploy, visualDelay, laneHintX, this.rulesVersion,
    );
    if (boosted) {
      unit.mirrorBoost = true;
      unit.damage = mirrorAmount(c.damage, true);
      if (meta.decayStep !== undefined) unit.decayStep = (hp / c.lifetime!) * STEP;
    }
    if (id === "royal-ghost" || id === "suspicious-bush") unit.invisibleUntil = 1e6;
    if (id === "goblin-drill") unit.spawnTimer = this.cardEffects ? effects.drill.SpawnStartTime/1000 : 1;
    if (squadSlot !== undefined) unit.squadSlot = squadSlot;
    const entity = this.rulesVersion < 64 ? replayEntity(unit, this.rulesVersion, c.count) : unit;
    // Keep death children out of every targeting, area and impact list for
    // the rest of this step. Living summoners still join combat immediately.
    if (onDeath && this.stepActive && this.rulesVersion >= HIT_RESPONSE_RULES)
      this.deathSpawns.push(entity);
    else this.addEntity(entity);
    if (audio)
      this.emitAudio("spawn", team, id, entityId, undefined, { x, y });
    return entity;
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
      "origin" | "height" | "effect" | "arrowVolley" | "voidPulse"
    >,
    elixirCost?: number,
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
      if (details.voidPulse) event.voidPulse = details.voidPulse;
      if (details.origin !== undefined) event.origin = details.origin;
      if (details.height !== undefined) event.height = details.height;
      if (details.effect !== undefined) event.effect = details.effect;
      if (details.arrowVolley !== undefined)
        event.arrowVolley = details.arrowVolley;
    }
    if (elixirCost !== undefined && this.#showPayments) event.elixirCost = elixirCost;
    this.events.push(event);
    if (!this.stepActive && this.events.length > 160) trimHead(this.events, 160);
  }
  private indexNewId(id: number, slot: number) {
    if ((id >>> 0) >= DIRECT_ID_MAX || (id | 0) !== id) {
      (this.overflowSlots ??= new Map()).set(id, slot);
      return;
    }
    if (id >= this.idDirSlots.length) {
      let cap = this.idDirSlots.length || 256;
      while (cap <= id) cap *= 2;
      const next = new Int32Array(cap);
      next.set(this.idDirSlots);
      this.idDirSlots = next;
    }
    this.idDirSlots[id] = slot;
  }
  // The roster is compacted between ticks. Checking the occupant avoids a
  // parallel generation array and makes removed IDs harmless after a restore.
  private indexedSlot(id: number) {
    const slot = (id >>> 0) < this.idDirSlots.length && (id | 0) === id
      ? this.idDirSlots[id]
      : this.overflowSlots?.get(id);
    return slot !== undefined && this.entities[slot]?.id === id ? slot : -1;
  }
  private markStepEntityDead(e: Entity) {
    this.stepHasDeaths = true;
    this.excludeFromCombatIndex(e);
  }
  private excludeFromCombatIndex(e: Entity) {
    if (!this.stepActive) return;
    const entityIdx = this.indexedSlot(e.id);
    if (entityIdx < 0) return;
    const index = e.team === "blue" ? this.blueIndex : this.redIndex;
    index.markDead(this.entityTeamSlot[entityIdx]);
  }
  private addEntity(entity: Entity) {
    this.mastery?.observeSpawn(entity);
    const entityIdx = this.entities.length;
    this.entities.push(entity);
    if (!this.stepActive) return;
    if (entityIdx >= this.entityTeamSlot.length) {
      const next = new Int32Array(this.entityTeamSlot.length * 2 || 32);
      next.set(this.entityTeamSlot);
      this.entityTeamSlot = next;
    }
    this.indexNewId(entity.id, entityIdx);
    const meta =
      entity.kind === "tower"
        ? entity.king
          ? KING_PROFILE_META
          : PRINCESS_PROFILE_META
        : this.#metadata[entity.card];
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
    if (entity.kind === "troop") this.stepHasTroops = true;
    if (entity.hp <= 0) this.stepHasDeaths = true;
    const flags =
      (entity.air ? 1 : 0) |
      (entity.kind === "tower" ? 2 : 0) |
      (entity.hp <= 0 ? 4 : 0);
    if (entity.team === "blue") {
      const slot = this.blueEntities.length;
      this.blueEntities.push(entity);
      this.blueIndex.append(slot, entity, flags);
      this.entityTeamSlot[entityIdx] = slot;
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
      this.redEntities.push(entity);
      this.redIndex.append(slot, entity, flags);
      this.entityTeamSlot[entityIdx] = slot;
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
    const index = entity.team === "blue" ? this.blueIndex : this.redIndex;
    index.move(this.entityTeamSlot[entityIdx], entity.x, entity.y);
  }
  private findEntity(id: number | null | undefined): Entity | undefined {
    if (id === null || id === undefined) return undefined;
    if (this.stepActive) {
      const slot = this.indexedSlot(id);
      return slot < 0 ? undefined : this.entities[slot];
    }
    const entities = this.entities;
    for (let i = 0; i < entities.length; i++)
      if (entities[i].id === id) return entities[i];
    return undefined;
  }
  private beginStepIndex() {
    this.stepActive = true;
    this.stepPositionsDirty = false;
    this.blueIndex.colBuilt = false;
    this.redIndex.colBuilt = false;
    this.overflowSlots?.clear();
    const entities = this.entities;
    const len = entities.length;
    if (len > this.entityTeamSlot.length) {
      let cap = this.entityTeamSlot.length || 32;
      while (cap < len) cap *= 2;
      this.entityTeamSlot = new Int32Array(cap);
    }
    if (len > this.blueIndex.x.length) this.blueIndex.grow(len);
    if (len > this.redIndex.x.length) this.redIndex.grow(len);
    let hasBurrow = false;
    let hasScoreBias = false;
    let hasBuffed = false;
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
    const blueX = this.blueIndex.x;
    const blueY = this.blueIndex.y;
    const blueR = this.blueIndex.radius;
    const blueFlags = this.blueIndex.flags;
    const redX = this.redIndex.x;
    const redY = this.redIndex.y;
    const redR = this.redIndex.radius;
    const redFlags = this.redIndex.flags;
    let dirSlots = this.idDirSlots;
    const teamSlot = this.entityTeamSlot;
    for (let i = 0; i < len; i++) {
      const entity = entities[i];
      const id = entity.id;
      const kind = entity.kind;
      if ((id >>> 0) < dirSlots.length && (id | 0) === id) dirSlots[id] = i;
      else {
        this.indexNewId(id, i);
        dirSlots = this.idDirSlots;
      }
      // Keep metadata proportional to the live roster, never the event ID.
      let meta = entityMeta[i];
      if (kind === "tower")
        meta = entity.king ? KING_PROFILE_META : PRINCESS_PROFILE_META;
      else if (meta?.card !== entity.card)
        meta = this.#metadata[entity.card];
      entityMeta[i] = meta;
      if (kind !== "tower") {
        if (meta) stepFlags |= meta.flags;
        if (kind === "troop") stepFlags |= STEP_HAS_TROOPS;
        if (entity.burrow !== undefined || entity.tunneling) hasBurrow = true;
        if (entity.targetScoreBias !== undefined) hasScoreBias = true;
      }
      if (!hasBuffed && (entity.rage || entity.slow || entity.heal || entity.poison))
        hasBuffed = true;
      const alive = entity.hp > 0 && !entity.banner && !entity.tunneling && entity.rerollStart === undefined;
      if (entity.hp <= 0) hasDeaths = true;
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
    this.stepHasTroops = (stepFlags & STEP_HAS_TROOPS) !== 0;
    this.stepHasDeaths = hasDeaths;
    this.blueIndex.maxRadius = blueMaxR;
    this.redIndex.maxRadius = redMaxR;
    this.blueIndex.minX = blueMinX;
    this.blueIndex.maxX = blueMaxX;
    this.blueIndex.minY = blueMinY;
    this.blueIndex.maxY = blueMaxY;
    this.redIndex.minX = redMinX;
    this.redIndex.maxX = redMaxX;
    this.redIndex.minY = redMinY;
    this.redIndex.maxY = redMaxY;
  }
  private refreshStepPositions() {
    this.blueIndex.refresh(this.blueEntities);
    this.redIndex.refresh(this.redEntities);
    this.stepPositionsDirty = false;
  }
  private endStepIndex() {
    this.stepActive = false;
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
          (entity.rage ? this.#rage.audioPitchMultiplier : 1) *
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
        p.style === "bomb" || (p.style === "rage-bottle" && p.source !== 0) ? "death-impact" : "impact",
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
      if (action.ability) {
        this.activateAbility(action.team, action.card);
        continue;
      }
      this.play(
        action.team,
        this.players[action.team].hand.indexOf(action.card),
        action.x,
        action.y,
      );
    }
  }
  captureReplayCheckpoint(log?: CheckpointLog, destination: Battle = this): () => void {
    if (
      !this.replayActions ||
      destination.replayActions !== this.replayActions ||
      this.stepActive
    )
      throw new Error(
        "Replay checkpoints require a canonical battle between steps.",
      );
    return this.captureBattleState(destination, log);
  }

  /** Live practice also needs the time until the next AI decision. Replays
   * instead consume recorded commands and never run the decision callback. */
  capturePracticeCheckpoint(): () => void {
    if (
      this.replayActions ||
      !this.ai ||
      !this.runThink ||
      this.stepActive ||
      this.winner
    )
      throw new Error("Practice checkpoints require an active solo game between steps.");
    const timer = this.aiTimer;
    const restore = this.captureBattleState(this);
    return () => {
      restore();
      this.aiTimer = timer;
    };
  }

  private captureBattleState(destination: Battle, log?: CheckpointLog) {
    // Keep the command/event cursors and RNG with the board. Step indexes are
    // scratch state and will be rebuilt from the restored entities.
    return captureReplayState(
      this,
      {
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
      },
      log, destination,
    );
  }
  step() {
    if (this.winner) return;
    if (this.replayActions) this.applyReplayActions();
    if (this.ai) {
      this.aiTimer -= STEP;
      if (this.aiTimer <= 0) {
        if (this.runThink) for (const actor of this.entities) {
          if (actor.team === "red" && isChampion(actor.card) && actor.target !== null &&
              this.ownsChampionAbility(actor) &&
              this.activateAbility("red", actor.card).ok) break;
        }
        this.runThink?.(this);
        this.aiTimer =
          (this.mode === "training" ? 2.5 : 1.1) + this.random() * 1.3;
      }
    }
    const timeline = this.timeline;
    const phase = timeline.phaseAt(this.tick);
    this.tick++;
    if (this.lesson) {
      this.advanceLesson(false);
      this.trainingWave(this.lesson);
    }
    const now = this.time;
    const transition = this.tick === phase.until;
    const elixirGain = transition && timeline.legacy ? timeline.phaseAt(this.tick).gain : phase.gain;
    const bluePlayer = this.players.blue;
    const redPlayer = this.players.red;
    bluePlayer.elixir = Math.min(MAX_ELIXIR, bluePlayer.elixir + elixirGain);
    redPlayer.elixir = Math.min(MAX_ELIXIR, redPlayer.elixir + (this.lesson ? STEP * 1000 / lessons[this.lesson-1].regen : elixirGain));
    // The native manager admits objects before any component can spawn one.
    const snapshotBeforeAreas = this.rulesVersion >= 57;
    const entityCount = snapshotBeforeAreas ? this.entities.length : undefined;
    const projectileCount = snapshotBeforeAreas ? this.projectiles.length : undefined;
    if (this.rulesVersion >= INTERACTION_RULES) this.resolveCasts();
    this.beginStepIndex();
    try {
      if (this.areas.length || this.stepHasBuffed) this.updateAreas();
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
      // A later regular summon or barrel landing may have joined this tick.
      // Merge only that suffix, preserving creation order for targeting ties.
      const births = this.deathSpawns;
      if (births.length) {
        for (let i = 0; i < births.length; i++) entities.push(births[i]);
        if (liveCount && entities[liveCount - 1].id > births[0].id) {
          let end = entities.length;
          for (let i = births.length - 1; i >= 0; i--) {
            const child = births[i];
            while (liveCount && entities[liveCount - 1].id > child.id)
              entities[--end] = entities[--liveCount];
            entities[--end] = child;
          }
        }
        births.length = 0;
      }
    }
    if (transition) this.emit("phase", "blue", 9, 16);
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
    if (!this.winner && this.tick >= timeline.endTick) {
      if (!timeline.hpTiebreaker) this.finish("draw", "Time expired");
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
  readonly #poisonLevels: boolean[] = [];
  private advanceBarrel(area: AreaEffect, age: number) {
    const roll = area.roll!;
    const {barrelLaunch,barrel,reroll,rerollShot} = heroStats;
    const direction = roll.owner === "blue" ? -1 : 1;
    const offset = (area.rider ? reroll.OffsetY : barrelLaunch.distance)/1000;
    if (age + 1e-8 < roll.launch) {
      if (!area.rider) area.y = roll.originY + direction * offset * age/roll.launch;
      return false;
    }
    const range = (area.rider ? rerollShot.ProjectileRange : barrel.ProjectileRange)/1000;
    const travel = area.remaining ? (age-roll.launch)*barrel.Speed/60 : range;
    const forwardY = roll.originY + direction*(offset+travel);
    if (roll.turnY === undefined && this.deflectingMonk(area.team,area.x,forwardY)) {
      roll.turnY = forwardY;
      area.team = area.team==="blue" ? "red" : "blue";
      if (area.queuedBarrel && this.tick < (area.refundUntilTick ?? 0)) {
        const p = this.players[roll.owner];
        p.elixir = Math.min(MAX_ELIXIR,p.elixir + heroes["barbarian-barrel"].cost);
      }
      area.queuedBarrel = undefined;
    }
    area.y = clamp(roll.turnY === undefined ? forwardY : 2*roll.turnY-forwardY,0.8,31.2);
    return true;
  }

  // Earthquake takes its damage clock from the field. Curse starts a separate
  // damage clock on each affected body, refreshed by the faster area scan.
  private sampleField(area: AreaEffect, id: "goblin-curse" | "earthquake", age: number) {
    const quake = id === "earthquake";
    const profile = quake ? fields.quake : fields.curse;
    const index = area.spawnIndex ?? 0;
    if (age*1000 + 1e-6 < index*profile.scan || index*profile.scan >= profile.life) return;
    area.spawnIndex = index+1;
    const contacts = area.fieldContacts ??= {};
    const end = this.time+area.remaining;
    const limit = this.entities.length;
    let hit = false;
    for (let i=0; i<limit; i++) {
      const e = this.entities[i];
      if (e.team === area.team || e.hp <= 0 || e.dash || e.tunneling || e.rerollStart !== undefined ||
          e.banner || (quake ? e.air : this.isHidden(e))) continue;
      let contact = contacts[e.id];
      if (distLe(e.x,e.y,area.x,area.y,area.radius+e.radius)) {
        if (!contact || contact.until + 1e-8 < this.time)
          contact = contacts[e.id] = {until:0,next:index*profile.scan};
        contact.until = this.time + profile.linger/1000;
        if (quake) {
          contact.until = Math.min(contact.until,end);
          if (e.kind==="troop") e.quakeUntil = Math.max(e.quakeUntil ?? 0,contact.until);
        } else if (e.kind==="troop") {
          e.goblinCurseUntil = contact.until;
          e.curseBoost = area.mirrorBoost;
        }
      }
      if (!contact || contact.until <= this.time+1e-8) continue;
      if (quake ? (index*profile.scan)%profile.tick !== 0 : contact.next > index*profile.scan) continue;
      contact.next += profile.tick;
      const damage = e.kind==="tower" ? profile.TowerDamage :
        quake && e.kind==="building" ? fields.quake.BuildingDamage : profile.BaseDamage;
      this.hitFrom(area.mirrorBoost ? "mirror" : id,e,this.scaled(area.team,id,mirrorAmount(damage,area.mirrorBoost),area.mirrorBoost),false,quake);
      hit = true;
    }
    if (hit) this.emit("hit",area.team,area.x,area.y,id,profile.BaseDamage);
  }

  private extraSpellTick(area: AreaEffect, id: ExtraSpell) {
    const age = area.duration - area.remaining;
    const current = this.rulesVersion >= FIELD_RULES;
    if (current && (id==="goblin-curse" || id==="earthquake")) return this.sampleField(area,id,age);
    const rider = area.rider === undefined ? undefined : this.findEntity(area.rider);
    if (area.rider !== undefined && (!rider || age + 1e-8 < heroStats.reroll.SpawnDelay/1000)) return;
    const index = area.spawnIndex ?? 0;
    if (area.roll && !this.advanceBarrel(area,age)) return;
    const times = current && (id==="void" || id==="vines") ? fieldPulses[id] : pulses[id];
    const at = rider || area.roll ? age : this.rulesVersion >= INTERACTION_RULES && index === 0 &&
      id === "royal-delivery" ? area.duration : times[index];
    if (at === undefined || age + 1e-8 < at) return;
    area.spawnIndex = index + 1;
    const card = this.cards[id];
    const barrel = id === "barbarian-barrel";
    const direction = area.team === "blue" ? -1 : 1;
    const y = area.roll ? area.y : rider ? clamp(area.y + direction * (heroStats.reroll.OffsetY/1000 +
      (area.remaining ? (age - heroStats.reroll.SpawnDelay/1000)*heroStats.barrel.Speed/60 :
          heroStats.rerollShot.ProjectileRange/1000)),0.8,31.2) :
      area.y + (barrel ? direction * 4.5 * at : 0);
    if (rider) rider.y = y;
    const point = { x: area.x, y };
    const targets = this.entities.filter(e => e.team !== area.team && e.hp > 0 &&
      (!e.air || card.hitsAir) && !e.dash && (!this.isHidden(e) || id === "earthquake") &&
      !area.struck?.includes(e.id) &&
      (rider || area.roll ? ((e.x-area.x)/(area.radius+e.radius))**2 +
        ((e.y-y)/(heroStats.barrel.ProjectileRadiusY/1000+e.radius))**2 <= 1 :
        distLe(e.x, e.y, area.x, y, area.radius + e.radius)));
    if (id === "vines") {
      targets.sort((a, b) => b.hp - a.hp || a.id - b.id);
      targets.splice(1);
    }
    for (const e of targets) {
      const tower = e.kind === "tower";
      let damage = card.damage;
      if (rider && tower) damage = Math.floor(damage * (100+heroStats.rerollShot.CrownTowerDamagePercent)/100);
      if (tower && area.roll?.turnY !== undefined)
        damage = Math.floor(damage*heroStats.barrelLaunch.reflectedTowerPercent/100);
      if (barrel || id === "vines") (area.struck ??= []).push(e.id);
      if (id === "earthquake") damage = tower ? 48 : e.kind === "building" ? 286 : damage;
      if (id === "void") {
        const tier = fields.void.tiers[targets.length <= fields.void.limits[0] ? 0 :
          targets.length <= fields.void.limits[1] ? 1 : 2];
        damage = tower ? tier.TowerDamage : tier.BaseDamage;
      }
      if (id === "giant-snowball" && tower) damage = 45;
      if (id === "vines") damage = tower ? fields.vines.TowerDamage : fields.vines.BaseDamage;
      if (id === "goblin-curse") {
        if (tower) damage = 10;
        if (e.kind === "troop") e.goblinCurseUntil = this.time + 1;
      }
      const scaled = this.scaled(area.roll?.owner ?? area.team,id,mirrorAmount(damage, area.mirrorBoost),area.mirrorBoost);
      if (id === "royal-delivery" && !area.mirrorBoost) this.arrivalHit(id, e, scaled);
      else this.hitFrom(area.mirrorBoost ? "mirror" : id,e,scaled,false,id==="earthquake");
      if (e.hp <= 0) continue;
      if (id === "vines") {
        // area.struck admits a target only once. Damage pulses are not new debuffs.
        if (area.team === "blue" && !area.mirrorBoost && e.kind === "troop")
          this.mastery?.add("vines", "DebuffUnitsSingleDeploy", 1, area.id);
        e.vineStarted = this.time;
        const duration = fields.vines.duration/1000;
        if (current) {
          for (let ms=fields.vines.tick; ms<fields.vines.duration; ms+=fields.vines.tick)
            (e.vineHits ??= []).push({due:this.time+ms/1000,damage:scaled,...(this.combatFixes && area.mirrorBoost && { mirrorBoost: true as const })});
        }
        if (e.air || e.groundedUntil !== undefined) {
          e.air = false;
          e.groundedUntil = Math.max(current ? e.groundedUntil ?? 0 : 0,this.time+duration);
        }
        e.stun = Math.max(e.stun, duration);
        this.interruptAttackForStun(e);
      }
      if (id === "earthquake" && e.kind === "troop") {
        if (this.rulesVersion >= INTERACTION_RULES) e.quakeUntil = this.time + 1;
        else this.chill(e, 1);
      }
      if (id === "giant-snowball") {
        this.chill(e, 3);
        if (e.kind === "troop") this.knockback(e, point, 1.8);
      }
    }
    if (rider) {
      if (targets.length) this.emit("hit",area.team,area.x,y,id,card.damage);
      if (!area.remaining) {
        rider.rerollStart = undefined;
        rider.rerolled = true;
        rider.deploy = heroStats.reroll.DeployDuration/1000;
        rider.target = null;
        resetMovement(rider);
      }
      return;
    }
    if (!area.roll || targets.length) this.emit("hit", area.team, area.x, y, id, card.damage,
      id === "void" ? {voidPulse:{targets:targets.map(({x,y})=>({x,y})),last:index===times.length-1,exitDelay:area.remaining}} : undefined);
    if (id === "royal-delivery" || (barrel && (area.roll ? !area.remaining : index === pulses[id].length - 1))) {
      const body=this.spawn(barrel ? "barbarians" : "royal-recruits", area.team, area.x,
        clamp(y, 0.8, 31.2), true, area.roll || (area.heroBarrel && this.rulesVersion >= REROLL_RULES) ?
          heroStats.barrel.SpawnCharacterDeployTime/1000 : 0.25, { boosted: area.mirrorBoost });
      this.mastery?.bind(body,area.mirrorBoost ? "mirror" : id);
      if (this.levels && this.rulesVersion >= SUMMON_LEVEL_RULES) this.scaleBody(body,id,area.roll?.owner);
      if (area.heroBarrel && area.roll?.turnY !== undefined) body.rerolled = true;
      else if (barrel && area.heroBarrel) {
        body.hero="barbarian-barrel";
        if (area.queuedBarrel) {
          body.queuedBarrel = true;
          body.refundUntilTick = area.refundUntilTick;
        }
      }
    }
  }
  private updateAreas() {
    // A death can append a cloud while another area is taking its turn.
    let firstExpired = -1;
    const areaLimit = this.rulesVersion >= 58 ? this.areas.length : Infinity;
    for (let i = 0; i < this.areas.length && i < areaLimit; i++) {
      const area = this.areas[i];
      // Use the start-of-step lifetime for every effect and expire once.
      const remaining = area.remaining;
      const age = area.duration - remaining;
      advanceAreaClock(area);
      if (!area.remaining && firstExpired < 0) firstExpired = i;
      if (area.sparks) {
        if ((area.hitAt ?? 0) <= age + 1e-8) {
          const {damage,towerDamage} = area.sparks;
          area.hitAt = (area.hitAt ?? 0) + effects.fire.HitFrequency/1000;
          for (const v of this.entities.slice()) {
            if (v.hp <= 0 || v.team === area.team || this.isHidden(v) || v.dash ||
                dist(area,v) > area.radius + v.radius || (v.emberUntil??0) > this.time+1e-8) continue;
            v.emberUntil = this.time + effects.fire.HitFrequency/1000;
            this.hitFrom(area.mirrorBoost ? "mirror" : "firecracker",v,v.kind === "tower" ? towerDamage : damage);
          }
        }
        continue;
      }
      if (isExtraSpell(area.card)) {
        this.extraSpellTick(area, area.card);
        continue;
      }
      if (area.card === "ice-golem") {
        const storm = area.storm;
        const owner = storm ? this.findEntity(storm.owner) : undefined;
        if (owner) { area.x = owner.x; area.y = owner.y; }
        const refresh = !storm || stormDue(age,"slow");
        const hit = storm && stormDue(age,"damage");
        if (!refresh && !hit) continue;
        const targets = this.stepActive
          ? area.team === "blue"
            ? this.redEntities
            : this.blueEntities
          : this.entities;
        const limit = targets.length;
        for (let t = 0; t < limit; t++) {
          const entity = targets[t];
          if (
            entity.hp <= 0 ||
            entity.team === area.team ||
            entity.dash || (storm && this.isHidden(entity)) ||
            !distLt(entity.x, entity.y, area.x, area.y, area.radius + entity.radius)
          )
            continue;
          if (refresh) this.chill(entity, fieldSlowDuration(area));
          if (storm && hit) {
            const damage = entity.kind === "tower" ? storm.towerDamage : storm.damage;
            this.hitFrom(owner ?? area.card, entity, damage);
            this.emit("hit",area.team,entity.x,entity.y,area.card,damage);
          }
        }
        continue;
      }
      if (area.card === "clone") {
        const clone = cloneForRules(this.rulesVersion);
        const split = this.rulesVersion >= CLONE_RULES;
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
            entity.tunneling || entity.rerollStart !== undefined || entity.clone ||
            cloned.includes(entity.id) ||
            !distLt(entity.x, entity.y, area.x, area.y, area.radius + entity.radius)
          )
            continue;
          cloned.push(entity.id);
          const { x, y } = clonePosition(entity, area, this.rulesVersion);
          // Moving the parent is not a hit. Keep its target, windup and charge.
          if (split) {
            entity.y = cloneParentY(entity, this.rulesVersion);
            this.stepPositionsDirty = true;
          }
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
              this.rulesVersion,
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
              cooldown: resetSparky ? initialSparkyCooldown(clone.buffDuration, this.rulesVersion) : 0.4,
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
          if (this.combatFixes) {
            if (entity.groundedUntil !== undefined) copy.groundedUntil = entity.groundedUntil;
            if (entity.hero === "wizard" && entity.heroUntil !== undefined)
              copy.cloneFlightUntil = entity.heroUntil;
          }
          // A Clone spell sets the copy level independently of the parent.
          if (area.mirrorBoost || entity.mirrorBoost) {
            // A rotated guest may have copied the parent's flag along with its lane.
            copy.mirrorBoost = area.mirrorBoost;
            copy.damage = mirrorAmount(this.cards[entity.card as CardId].damage, area.mirrorBoost);
          }
          if (this.levels && this.rulesVersion >= SUMMON_LEVEL_RULES) {
            copy.mirrorBoost = area.mirrorBoost;
            copy.damage = mirrorAmount(this.cards[entity.card as CardId].damage, area.mirrorBoost);
            this.scaleBody(copy,"clone");
          }
          this.mastery?.bind(copy,area.mirrorBoost ? "mirror" : "clone");
          if(copy.team==="blue" && !area.mirrorBoost)this.mastery?.add("clone","CloneUnits");
          this.addEntity(copy);
          this.emit("deploy", area.team, x, y, entity.card, 0, {
            effect: "clone-appear",
          });
        }
        continue;
      }
      if (area.card === "graveyard") {
        let x: number, y: number, deploy: number;
        if (area.spawnIndex !== undefined) {
          // Advance by one action on the tick that reaches the authored time.
          // The importer validates that adjacent actions are over a tick apart.
          const spawn = scheduled.spawns[area.spawnIndex];
          if (!spawn || area.duration - area.remaining + 1e-8 < spawn.at) continue;
          area.spawnIndex++;
          x = graveyardX(area.x, spawn.x);
          y = graveyardY(area.y, spawn.forward, area.team);
          deploy = scheduled.spawnDeployTime;
        } else {
          const due = area.hitAt ?? graveyard.spawnInitialDelay;
          if (age + 1e-8 < due) continue;
          area.hitAt = due + graveyard.spawnInterval;
          const seed = areaRandomSeed(this.seed, area.id);
          const angle = (this.rulesVersion >= 24 ? areaRandom(area, seed) : this.random()) * Math.PI * 2;
          const radius = Math.sqrt(this.rulesVersion >= 24 ? areaRandom(area, seed) : this.random()) * area.radius;
          x = clamp(area.x + Math.cos(angle) * radius, 0.5, 17.5);
          y = clamp(area.y + Math.sin(angle) * radius, 0.7, 31.3);
          deploy = graveyard.spawnDeployTime;
        }
        this.scaledSpawn("graveyard","skeletons", area.team, x, y, false, deploy, { boosted: area.mirrorBoost });
        this.emit("deploy", area.team, x, y, "skeletons", 0, { effect: "graveyard-appear" });
        this.emitAudio("summon", area.team, "graveyard");
        continue;
      }
      if (area.card === "lightning") {
        const lightning = lightningRules(area.nativeStrikes ? STRIKE_RULES : STRIKE_RULES - 1);
        const due = area.hitAt ?? lightning.strikeInterval;
        const elapsed = area.nativeStrikes ? area.duration - area.remaining : age;
        if (elapsed + 1e-8 >= due) {
          area.hitAt = due + lightning.strikeInterval;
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
            const damage = this.scaled(area.team,"lightning",lightningDamage(target, area.nativeStrikes, area.mirrorBoost),area.mirrorBoost);
            this.hitFrom(area.mirrorBoost ? "mirror" : "lightning", target, damage);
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
                height: projectileHitHeight(target, this.rulesVersion),
              },
            );
            this.emitAudio("impact", area.team, "lightning");
          }
        }
        continue;
      }
      if (area.card === "tornado") {
        const vortex = area.vortexOwner !== undefined;
        if (vortex) {
          const owner = this.entities.find((unit) => unit.id === area.vortexOwner);
          if (owner) { area.x = owner.x; area.y = owner.y; }
        }
        const pull = pullDue(area, age);
        const due = area.damageAt;
        const damage = (!area.fireVortex || !!area.wind) && tornadoHitDue(area, age);
        if (damage && vortex && !area.wind) area.damageAt = due! + evo.windInterval / 1000;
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
              (entity.kind !== "troop" && !(area.nativeTornado && damage)) ||
              this.isHidden(entity) ||
              !distLt(entity.x, entity.y, area.x, area.y, area.radius + entity.radius)
            )
              continue;
            if (pull && entity.kind === "troop") {
              if (entity.nativeBanditStartup) entity.dashAttraction = tornadoForRules(this.rulesVersion).buffDuration;
              const position = tornadoPull(entity, area, !!area.nativeTornado,
                area.wind?.attraction ?? (area.fireVortex ? fireVortex.attraction : vortex ? whirlwind.attraction : undefined));
              if (position) {
                entity.x = position.x;
                entity.y = position.y;
                entity.move = 0;
                this.stepPositionsDirty = true;
              }
            }
            if (!damage) continue;
            if (area.wind) {
              this.hitFrom(area.mirrorBoost ? "mirror" : area.wind, entity, tornadoDamage(entity, area));
            } else {
              this.hitFrom(area.mirrorBoost ? "mirror" : vortex ? "valkyrie" : "tornado", entity, vortex
                ? entity.kind === "tower" ? evo.windTower : evo.windDamage
                : this.scaled(area.team, "tornado", tornadoDamage(entity, area), area.mirrorBoost));
            }
          }
        }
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
            ) {
              area.struck.push(entity.id);
              if (area.team==="blue" && !area.mirrorBoost) this.mastery?.freeze(entity.id,this.time+area.remaining);
              if (area.nativeStrikes) this.hitFrom(area.mirrorBoost ? "mirror" : "freeze", entity, this.scaled(area.team,"freeze",freezeDamage(entity, area.mirrorBoost),area.mirrorBoost), false, true);
            }
          }
        }
        for (const id of area.struck) {
          const entity = this.findEntity(id);
          if (entity && entity.hp > 0) {
            if (this.rulesVersion >= INTERACTION_RULES) entity.freezeTick = this.tick;
            entity.stun = Math.max(entity.stun, STEP * 2);
          }
        }
        continue;
      }
      if (area.card === "heal" && area.struck) {
        if (spiritPulseDue(area, age)) {
          for (const id of area.struck) {
            const body = this.findEntity(id);
            if (body && body.hp > 0 && body.hp < body.maxHp) {
              body.hp = Math.min(body.maxHp, body.hp + spiritPulseAmount(area));
              this.mastery?.spiritHeal(area, id);
            }
          }
        }
        continue;
      }
      const periodic = area.card === "poison" || area.card === "heal" || area.card === "rage";
      const areaHit = area.card === "poison"
        ? poisonPulse(area, age)
        : periodic && age + 1e-8 >= (area.hitAt ?? 0);
      if (areaHit && area.card !== "poison")
        area.hitAt = (area.hitAt ?? 0) + (area.card === "heal" ? heal.areaHitInterval : this.#rage.areaHitInterval);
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
            entity.tunneling ||
            (area.card === "rage"
              ? !rageIncludes(entity, area)
              : area.card === "heal"
                ? entity.team !== area.team || entity.kind !== "troop"
                : entity.team === area.team) ||
            (area.card === "poison" && this.isHidden(entity)) ||
            !distLt(entity.x, entity.y, area.x, area.y, area.radius + entity.radius)
          )
            continue;
          if (periodic) this.stepHasBuffed = true;
          if (area.card === "freeze" && !entity.dash)
            entity.stun = Math.max(entity.stun, STEP * 2);
          else if (area.card === "poison") applyPoison(entity, area);
          if (area.card === "heal") {
            entity.heal ??= { remaining: 0, elapsed: 0 };
            entity.heal.remaining = heal.buffDuration;
          }
          if (area.card === "rage") {
            const duration = Math.min(this.#rage.buffDuration, remaining);
            if (entity.team === "blue")
              this.mastery?.enrage(area.id, entity.id, this.time + duration);
            entity.rage ??= { remaining: 0 };
            entity.rage.remaining = Math.max(entity.rage.remaining, duration);
          }
        }
      }
    }
    if (firstExpired >= 0) {
      let activeAreas = firstExpired;
      for (let i = firstExpired + 1; i < this.areas.length; i++) {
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
      const hits = advancePoison(entity, this.#poisonLevels);
      for (let i = 0; i < hits && entity.hp > 0; i++) {
        const damage = poisonTickDamage(entity, status.source !== undefined, this.#poisonLevels[i]);
        this.hitFrom(this.#poisonLevels[i] ? "mirror" : "poison", entity, this.scaled(entity.team==="red"?"blue":"red","poison",damage,this.#poisonLevels[i]), false, !!entity.nativeRetainedPoison, !!entity.nativeBanditDash);
      }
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
    return card === "tower" ? 0 : this.cards[card].splash ?? 0;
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
        e.spawnTimer -= this.#rage.spawnStep(!!e.rage, !!e.slow);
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
      const card = e.card === "tower" ? null : this.cards[e.card];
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
    if (target.tunneling || target.rerollStart !== undefined || target.banner || target.hp <= 0 || target.team === e.team || (target.invisibleUntil ?? 0) > this.time) return false;
    if ((!this.stepActive || this.stepHasBurrow) && this.isHidden(target))
      return false;
    if (e.card === "tower") return true;
    const cf = this.#metadata[e.card].flags;
    return (
      (!target.air || (cf & CF_HITS_AIR) !== 0 || this.turretHitsAir(e)) &&
      ((cf & CF_BUILDINGS_ONLY) === 0 || target.kind !== "troop") &&
      ((cf & CF_MORTAR) === 0 ||
        dist(e, target) >= minimumAttackDistance(e, target, mortar.minimumRange))
    );
  }
  private inRange(e: Entity, target: Entity) {
    return distLe(e.x, e.y, target.x, target.y, attackReach(e, target));
  }
  // Cache only for this acquisition. A supplied or newly selected target
  // needs a check, while lock retention already measured ordinary reach.
  private acquireForAttack(e: Entity, meta: CardHotMeta | undefined) {
    this.lastAcquiredInRange = undefined;
    const forced = (e.tauntUntil??0)>this.time ? this.entities.find(v=>v.id===e.taunt && v.hp>0) : undefined;
    const target = forced ?? this.acquireTarget(e, meta);
    this.lastAcquiredInRange ??= !!target && this.inRange(e, target);
    return target;
  }
  private acquireTarget(e: Entity, metaArg?: CardHotMeta) {
    const meta =
      metaArg ??
      (e.card === "tower"
        ? e.king
          ? KING_PROFILE_META
          : PRINCESS_PROFILE_META
        : this.#metadata[e.card]);
    const cf = meta ? meta.flags : 0;
    const hitsAir = (cf & CF_HITS_AIR) !== 0 || e.kind === "tower" || this.turretHitsAir(e);
    const buildingsOnly = (cf & CF_BUILDINGS_ONLY) !== 0;
    const isMortar = (cf & CF_MORTAR) !== 0;
    let current: Entity | undefined;
    if (e.target !== null) {
      const currentRaw = this.findEntity(e.target);
      if (
        currentRaw &&
        currentRaw.hp > 0 && (currentRaw.invisibleUntil ?? 0) <= this.time &&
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
    if (current) {
      this.lastAcquiredInRange = this.inRange(e, current);
      if (this.lastAcquiredInRange) return current;
      if (
        e.nativePendingRange &&
        e.pendingAttack?.target === current.id &&
        pendingAttackInRange(e, current)
      )
        return current;
    }
    const sight = e.sightRange ?? acquisitionSight(e, this.rulesVersion);
    if (
      current &&
      current.kind === "troop" &&
      !(meta?.isCharger && passedRider(e, current, this.rulesVersion)) &&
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
      const index = isBlue ? this.redIndex : this.blueIndex;
      const len = candidates.length;
      if (len >= 16) {
        target = this.acquireTargetDense(
          e, meta, sight, isBlue, hitsAir, isMortar, index, candidates,
        );
      } else if (len > 0) {
        const ex = e.x,
          ey = e.y;
        const maxReach = sight + index.maxRadius + CROWN_SIGHT_EXTRA + 1e-6;
        const minX = index.minX;
        const maxX = index.maxX;
        const minY = index.minY;
        const maxY = index.maxY;
        const minDx = ex < minX ? minX - ex : ex > maxX ? ex - maxX : 0;
        const minDy = ey < minY ? minY - ey : ey > maxY ? ey - maxY : 0;
        if (minDx * minDx + minDy * minDy <= maxReach * maxReach) {
          const xs = index.x;
          const ys = index.y;
          const rs = index.radius;
          const flags = index.flags;
          const hasBurrow = this.stepHasBurrow;
          const minimum = isMortar ? (e.minimumRange ?? 0) : 0;
          const zeroRadiusFactor = e.rangeRadiusFactor === 0;
          const ownAttackRadius =
            minimum > 0 && !zeroRadiusFactor
              ? attackRadius(e)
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
            if (nearbyScore - nearbyDistance >= -SCORE_EPSILON) continue;
            const cr = rs[i];
            const reach = sight + cr + ((f & 2) !== 0 ? CROWN_SIGHT_EXTRA : 0);
            const reachU = reach * 1000;
            if (nearbyScore - reachU * reachU > SCORE_EPSILON) continue;
            if (minimum > 0) {
              const inner = zeroRadiusFactor
                ? minimum
                : Math.abs(minimum + ownAttackRadius - cr);
              const innerU = inner * 1000;
              if (nearbyScore - innerU * innerU < -SCORE_EPSILON) continue;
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
              ent.hp <= 0 || (ent.invisibleUntil ?? 0) > this.time ||
              (meta?.isCharger && passedRider(e, ent, this.rulesVersion)) ||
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
      if (!target && e.kind === "troop") target = this.destination(e);
    } else {
      target = this.acquireTargetFallback(
        e,
        meta,
        sight,
        hitsAir,
        buildingsOnly,
        isMortar,
      );
    }
    e.target = target?.id ?? null;
    if (target !== current) this.lastAcquiredInRange = undefined;
    return target;
  }
  private acquireTargetDense(
    e: Entity,
    meta: CardHotMeta | undefined,
    sight: number,
    isBlue: boolean,
    hitsAir: boolean,
    isMortar: boolean,
    index: TeamSpatialIndex,
    candidates: Entity[],
  ): Entity | undefined {
    const ex = e.x,
      ey = e.y;
    const maxReach = sight + index.maxRadius + CROWN_SIGHT_EXTRA + 1e-6;
    const minX = index.minX;
    const maxX = index.maxX;
    const minY = index.minY;
    const maxY = index.maxY;
    const minDx = ex < minX ? minX - ex : ex > maxX ? ex - maxX : 0;
    const minDy = ey < minY ? minY - ey : ey > maxY ? ey - maxY : 0;
    if (minDx * minDx + minDy * minDy > maxReach * maxReach) return undefined;
    if (!index.colBuilt) index.buildColumns(candidates.length);
    const occCount = index.colOccCount;
    if (occCount === 0) return undefined;
    const colStart = index.colStart;
    const occCols = index.colOcc;
    const colX = index.colX;
    const colY = index.colY;
    const colR = index.colR;
    const colFlags = index.colFlags;
    const colSlot = index.colSlot;
    const hasBurrow = this.stepHasBurrow;
    const minimum = isMortar ? (e.minimumRange ?? 0) : 0;
    const zeroRadiusFactor = e.rangeRadiusFactor === 0;
    const ownAttackRadius =
      minimum > 0 && !zeroRadiusFactor
        ? attackRadius(e)
        : 0;
    const rear = meta ? meta.rear : 0;
    const side = meta ? meta.side : 0;
    const simple =
      minimum === 0 && rear === 0 && side === 0 && !hasBurrow && !isMortar;
    const skipMask = hitsAir ? 4 : 5;
    const sightU = sight * 1000;
    const sightSq = sightU * sightU;
    const c0 = ex <= 0 ? 0 : ex >= 18 ? 35 : (ex * 2) | 0;
    const lo = index.colLowerBound[c0];
    let leftO = lo - 1;
    let rightO = lo;
    let ldx = Infinity;
    if (leftO >= 0) {
      const edge = (occCols[leftO] + 1) * 0.5;
      ldx = ex > edge ? ex - edge : 0;
    }
    let rdx = Infinity;
    if (rightO < occCount) {
      const rc = occCols[rightO];
      if (rc === c0) rdx = 0;
      else {
        const edge = rc * 0.5;
        rdx = edge > ex ? edge - ex : 0;
      }
    }
    const minDyU = minDy * 1000;
    const minDySqU = minDyU * minDyU;
    const maxReachU = maxReach * 1000;
    const maxReachSqU = maxReachU * maxReachU;
    let bestIdx = -1;
    let bestScore = Infinity;
    let bestLimit = maxReachSqU + SCORE_EPSILON;
    let ambiguous = false;
    for (;;) {
      let curCol: number;
      let curDx: number;
      if (ldx <= rdx) {
        if (ldx === Infinity) break;
        const dU = ldx * 1000;
        if (ldx > maxReach || dU * dU + minDySqU > bestLimit) break;
        curCol = occCols[leftO];
        curDx = ldx;
        if (--leftO >= 0) {
          const edge = (occCols[leftO] + 1) * 0.5;
          ldx = ex > edge ? ex - edge : 0;
        } else {
          ldx = Infinity;
        }
      } else {
        const dU = rdx * 1000;
        if (rdx > maxReach || dU * dU + minDySqU > bestLimit) break;
        curCol = occCols[rightO];
        curDx = rdx;
        if (++rightO < occCount) {
          const edge = occCols[rightO] * 0.5;
          rdx = edge > ex ? edge - ex : 0;
        } else {
          rdx = Infinity;
        }
      }
      const start = colStart[curCol];
      const end = colStart[curCol + 1];
      const colDxU = curDx * 1000;
      const colDx2 = colDxU * colDxU;
      const yFirst = colY[start];
      const yLast = colY[end - 1];
      let k: number, kEnd: number, kStep: number;
      if (ey < yFirst) {
        const dyU = (yFirst - ey) * 1000;
        if (colDx2 + dyU * dyU > bestLimit) continue;
        k = start;
        kEnd = end;
        kStep = 1;
      } else if (ey > yLast) {
        const dyU = (ey - yLast) * 1000;
        if (colDx2 + dyU * dyU > bestLimit) continue;
        k = end - 1;
        kEnd = start - 1;
        kStep = -1;
      } else {
        k = start;
        kEnd = end;
        kStep = 1;
      }
      for (; k !== kEnd; k += kStep) {
        const dy = colY[k] - ey;
        const dyU = dy * 1000;
        const dy2 = dyU * dyU;
        if (colDx2 + dy2 > bestLimit) {
          if (kStep < 0 || dy > 0) break;
          continue;
        }
        const f = colFlags[k];
        if ((f & skipMask) !== 0) continue;
        const dx = colX[k] - ex;
        const dxU = dx * 1000;
        const sc = dxU * dxU + dy2;
        if (sc > bestLimit) continue;
        if (simple) {
          if (sc > sightSq) {
            const reach = sight + colR[k] + ((f & 2) !== 0 ? CROWN_SIGHT_EXTRA : 0);
            const reachU = reach * 1000;
            if (sc - reachU * reachU > SCORE_EPSILON) continue;
          }
        } else {
          const cr = colR[k];
          const reach = sight + cr + ((f & 2) !== 0 ? CROWN_SIGHT_EXTRA : 0);
          const reachU = reach * 1000;
          if (sc - reachU * reachU > SCORE_EPSILON) continue;
          if (minimum > 0) {
            const inner = zeroRadiusFactor
              ? minimum
              : Math.abs(minimum + ownAttackRadius - cr);
            const innerU = inner * 1000;
            if (sc - innerU * innerU < -SCORE_EPSILON) continue;
          }
          const behind = isBlue ? dy : -dy;
          if (rear > 0 && behind > Math.max(0, reach - rear) + 1e-9) continue;
          if (
            side > 0 &&
            (dx < 0 ? -dx : dx) > Math.max(0, reach - side) + 1e-9
          )
            continue;
          const ent = candidates[colSlot[k]];
          if (
            (hasBurrow &&
              ent.deploy <= 0 &&
              ent.burrow?.phase === "hidden") ||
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
        if ((candidates[colSlot[k]].invisibleUntil ?? 0) > this.time) continue;
        if (meta?.isCharger && passedRider(e, candidates[colSlot[k]], this.rulesVersion)) continue;
        if (sc < bestScore) {
          ambiguous = bestScore - sc <= SCORE_EPSILON;
          bestIdx = colSlot[k];
          bestScore = sc;
          bestLimit = sc + SCORE_EPSILON;
        } else if (sc - bestScore <= SCORE_EPSILON) {
          ambiguous = true;
        }
      }
    }
    // Near-equality is non-transitive. Only a contested minimum needs the
    // original roster order, so avoid recording and sorting candidate ties.
    if (ambiguous)
      return this.acquireTargetFallback(e, meta, sight, hitsAir, false, isMortar);
    return bestIdx >= 0 ? candidates[bestIdx] : undefined;
  }
  private acquireTargetFallback(
    e: Entity,
    meta: CardHotMeta | undefined,
    sight: number,
    hitsAir: boolean,
    buildingsOnly: boolean,
    isMortar: boolean,
  ): Entity | undefined {
    const usePrimaryScore = !!e.nativePrimaryScore;
    const usePrimaryGeometry = !!e.nativePrimaryGeometry;
    const useDistantTargets = !!e.nativeDistantTargets;
    const candidates = this.stepActive
      ? e.team === "blue"
        ? buildingsOnly
          ? this.redBuildings
          : this.redEntities
        : buildingsOnly
          ? this.blueBuildings
          : this.blueEntities
      : this.entities;
    let nearby: Entity | undefined;
    let nearbyDistance = Infinity;
    let structure: Entity | undefined;
    let structureDistance = Infinity;
    // Older rules use distance for sight, ranking or distant structures.
    const needsDistance = !usePrimaryScore || !usePrimaryGeometry || !useDistantTargets;
    const ownAttackRadius = usePrimaryGeometry ? attackRadius(e) : 0;
    const profile = meta ?? (usePrimaryGeometry ? primaryViewerProfile(e, this.rulesVersion) : undefined);
    for (let i = 0; i < candidates.length; i++) {
      const candidate = candidates[i];
      if (
        candidate.hp <= 0 || (candidate.invisibleUntil ?? 0) > this.time ||
        (candidate.deploy <= 0 && candidate.burrow?.phase === "hidden") ||
        candidate.team === e.team ||
        (meta?.isCharger && passedRider(e, candidate, this.rulesVersion)) ||
        (candidate.air && !hitsAir) ||
        (buildingsOnly && candidate.kind === "troop") ||
        (isMortar &&
          dist(e, candidate) <
            minimumAttackDistance(e, candidate, mortar.minimumRange))
      )
        continue;
      const distance = needsDistance ? dist(e, candidate) : 0;
      const edgeDistance = distance - candidate.radius;
      const nearbyScore = usePrimaryScore ? primaryTargetScore(e, candidate) : edgeDistance;
      // Strictly smaller keeps the first entity on ties, matching stable sort.
      if (
        comparePrimaryScores(e, nearbyScore, nearbyDistance) < 0 &&
        (usePrimaryGeometry
          ? primaryCandidateVisibleWithScore(
              e,
              candidate,
              sight,
              profile,
              nearbyScore,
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
    if (nearby) return nearby;
    if (useDistantTargets && e.kind === "troop") return this.destination(e);
    return structure;
  }
  private destination(e: Entity) {
    if (!this.stepActive) {
      const tower = distantTarget(e, this.entities);
      return tower && tower.hp > 0 ? tower : undefined;
    }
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
    return destination && destination.hp > 0 ? destination : undefined;
  }
  private cancelAttack(e: Entity) {
    this.cancelAudio(e);
    if (e.melee) e.melee = undefined;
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
    if (e.combo) {
      e.combo = 0;
      if (e.card === "little-prince") e.interval = 1.2;
    }
    if (!canPauseAttack(e, this.rulesVersion)) this.cancelAttack(e);
    else if (!e.attackPausedByStun && (e.pendingAttack || e.cooldown > 0 || e.attack > 0)) {
      this.cancelAudio(e);
      e.attackPausedByStun = true;
    }
  }
  private isHidden(e: Entity) {
    return e.tunneling || e.rerollStart !== undefined || !!e.banner || (e.deploy <= 0 && e.burrow?.phase === "hidden");
  }
  private outsideEnemyBounds(e: Entity, isBlue: boolean, reach: number) {
    return e.y + reach < (isBlue ? this.redIndex.minY : this.blueIndex.minY) ||
      e.y - reach > (isBlue ? this.redIndex.maxY : this.blueIndex.maxY) ||
      e.x + reach < (isBlue ? this.redIndex.minX : this.blueIndex.minX) ||
      e.x - reach > (isBlue ? this.redIndex.maxX : this.blueIndex.maxX);
  }
  // Tesla can wake for any visible enemy, including aircraft. This is only
  // a presence check. acquireTarget still resolves priority and ties.
  private teslaThreat(e: Entity) {
    const blue = e.team === "blue";
    const enemies = this.stepActive ? (blue ? this.redEntities : this.blueEntities) : this.entities;
    if (this.stepActive) {
      if (e.target != null) {
        const locked = this.findEntity(e.target);
        if (locked && this.validTarget(e, locked) && this.inRange(e, locked)) return true;
      }
      if (!this.stepPositionsDirty) {
        const reach = e.range + (blue ? this.redIndex.maxRadius : this.blueIndex.maxRadius)
          + attackRadius(e) + 1e-6;
        if (this.outsideEnemyBounds(e, blue, reach)) return false;
      }
    }
    for (let i = 0; i < enemies.length; i++) {
      const target = enemies[i];
      if (this.inRange(e, target) && this.validTarget(e, target)) return true;
    }
    return false;
  }
  private updateTesla(e: Entity) {
    const state = e.burrow!;
    const { rise, hide } = this.rulesVersion >= DEFENSE_RULES ? defense.tesla : archivedTesla;
    const threat = this.teslaThreat(e);
    if (threat) {
      state.idle = 0;
      if (state.exposure < 1) {
        if (state.phase !== "rising")
          this.emitAudio("appear", e.team, audioProfile(e), e.id);
        if (this.cardEffects && e.evolved && state.phase === "hidden") {
          const t = effects.tesla;
          this.evolutionHit(e.team,e,"tesla",this.effectAmount(e,t.BaseDamage),t.MaxRadius/1000,rise,
            {stun:t.SpawnTime/1000,towerDamage:this.effectAmount(e,t.TowerDamage)});
        }
        state.phase = "rising";
        state.exposure = Math.min(1, state.exposure + STEP / rise);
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
      if (state.idle >= hide && state.exposure > 0) {
        if (state.phase !== "sinking")
          this.emitAudio("hide", e.team, audioProfile(e), e.id);
        state.phase = "sinking";
        state.exposure = Math.max(0, state.exposure - STEP / hide);
        if (state.exposure < 1e-8) state.exposure = 0;
      }
      if (state.exposure === 0) state.phase = "hidden";
    }
    return false;
  }
  private collect(e: Entity, amount: number) {
    const owner = this.players[e.team];
    this.mastery?.creditBody(e, "GenerateElixir", amount);
    owner.elixir = Math.min(MAX_ELIXIR, owner.elixir + amount);
    this.emitAudio("collect", e.team, "elixir-collector", e.id, undefined, { x: e.x, y: e.y });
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
          ? this.#rage.spawnStep(raged, slowed)
          : STEP;
      e.spawnTimer -= productionStep;
      if (e.spawnTimer <= 1e-8) {
        const economy = collectorProfile(rulesVersion);
        e.spawnTimer += economy.interval;
        e.attack =
          (elixirCollector.frames - elixirCollector.actionFrame - 1) /
          elixirCollector.fps;
        this.collect(e, economy.amount);
      }
      return true;
    }
    if (e.card === "goblin-hut" || e.card === "tombstone") {
      const goblins = e.card === "goblin-hut";
      const rules = goblins ? goblinHut : tombstone;
      e.spawnTimer -= STEP * hitSpeed;
      if (e.spawnTimer <= 1e-8) {
        e.spawnTimer += rules.spawnPause;
        this.spawn(goblins ? "spear-goblins" : "skeletons", e.team, e.x,
          e.y + (e.team === "blue" ? -1 : 1) * rules.spawnRadius);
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
      ? this.acquireForAttack(e, meta)
      : undefined;
    const loadRate = sparkyLoadRate(
      e,
      !!preloadTarget && !!this.lastAcquiredInRange,
      hitSpeed,
    );
    if (e.nativeSparkyPreload && !e.pendingAttack)
      e.cooldown = Math.max(0, cooldownBefore - STEP * loadRate);
    const load = specialAttacks(this.rulesVersion).sparky.load;
    const before = e.sparkyCharge ?? 0;
    const next = before + STEP * loadRate;
    const charge = this.rulesVersion >= SPECIAL_RULES && next + 1e-8 >= load ? load : Math.min(load, next);
    e.sparkyCharge = charge;
    const q = load * 0.25;
    if (before < q && charge >= q)
      this.emitAudio("load-1", e.team, "sparky", e.id);
    if (before < q * 2 && charge >= q * 2)
      this.emitAudio("load-2", e.team, "sparky", e.id);
    if (before < q * 3 && charge >= q * 3)
      this.emitAudio("load-3", e.team, "sparky", e.id);
    if (before < load && charge >= load)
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
      e.spawnTimer -= this.#rage.spawnStep(raged, slowed);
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
      e.spawnTimer -= this.#rage.spawnStep(raged, slowed);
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
        this.rulesVersion,
      );
      if (target) {
        e.target = target.id;
        if (pending.target !== target.id) {
          pending.retargetedByStun = true;
          if (e.squadSlot !== undefined) pending.damage = beginSquadAttack(e, target);
        }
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
    inRange: boolean,
  ): boolean {
    if (
      e.nativeBanditCadence &&
      !e.nativeBanditTransitions &&
      e.banditRecovery?.elapsedMs &&
      !inRange
    )
      e.banditRecovery = undefined;
    if (e.dashReentry && inRange) e.dashReentry = undefined;
    if (
      !e.pendingAttack &&
      !committedCycle &&
      ((e.nativeBanditTransitions && e.banditRecovery) ||
        e.dashReentry ||
        ((e.dashCooldown ?? 0) <= 1e-8 && e.cooldown <= 1e-8))
    ) {
      let admitted: boolean;
      if (e.nativeBanditStartup) {
        admitted = !e.dashAttraction && banditChargeInRange(e, target, false, this.rulesVersion);
      } else {
        const distance = dist(e, target) - target.radius;
        admitted = distance >= bandit.dash.minimum && distance <= bandit.dash.maximum;
      }
      if (admitted) {
        if (e.banditRecovery)
          advanceBanditRecovery(e.banditRecovery, STEP, hitSpeed, false);
        if (e.dashReentry) e.dashReentry = undefined;
        if (e.nativeBanditStartup) {
          const frameTime = bandit.dash.startup.stepMs / 1000;
          const before = (this.tick - 1) * STEP;
          e.dashCharge = {
            target: target.id,
            remainingMs: dashProfile(this.rulesVersion).chargeMs,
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
      !inRange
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
            e.interval - attackWindup(e.interval, combatTraits(e, this.rulesVersion)),
          );
          this.releaseAttack(e, target, chargedAttackDamage(e, this.rulesVersion));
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
        damage: chargedAttackDamage(e, this.rulesVersion),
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
  // Secondary effects have independent flights so the parent can die before impact.
  private evolutionHit(team: Team, point: Point, style: CardId, damage: number, radius: number,
    delay: number, modifiers: Partial<Projectile> = {}) {
    this.projectiles.push({
      id:this.nextId++, team, style, source:0, target:null, damage, splash:radius,
      x:point.x,y:point.y,tx:point.x,ty:point.y,air:true,stun:0,
      remaining:STEP,duration:STEP,delay,...modifiers,
    });
  }

  private landHog(e: Entity) {
    e.air = false;
    if (!this.cardEffects) return this.extraBlast(e,84,1.6);
    const damage = this.effectAmount(e,effects.hog.BaseDamage);
    for (const v of this.entities.slice())
      if (v.team !== e.team && v.kind === "troop" && v.hp > 0 && !v.air &&
          dist(e,v) <= effects.hog.Radius/1000 + v.radius) this.hitFrom(e,v,damage);
  }

  private formAttack(e: Entity, aim: Point, target: Entity | undefined, damage: number) {
    const count = e.formAttacks = (e.formAttacks??0)+1;
    const now = this.time;
    switch(e.card) {
      case "royal-giant":
        if (this.cardEffects) this.extraBlast(e, Math.floor(effects.recoil.BaseDamage*2.56),3,
          effects.recoil.Pushback/1000, false, { towerDamage: effects.recoil.TowerDamage });
        else this.extraBlast(e,81,3,1);
        break;
      case "bomber": {
        if (this.cardEffects) break; // Bounce from the impact, after the original flight.
        const length=Math.max(0.1,dist(e,aim));
        for(let i=1;i<=2;i++) {
          const x=aim.x+(aim.x-e.x)*2.6*i/length, y=aim.y+(aim.y-e.y)*2.6*i/length;
          if(x>=0 && x<18 && y>=0 && y<32)
            this.evolutionHit(e.team,{x,y},"bomber",212,1.5,0.35+i*0.4,{air:false,source:e.id});
        }
        break;
      }
      case "baby-dragon":
        if (this.cardEffects) {
          e.gustUntil=now+effects.wind.LifeDuration/1000;
          break;
        }
        for(const v of this.entities) if (v.kind==="troop" && v.hp>0 && dist(e,v)<=4) {
          if(v.team===e.team) v.frenzyUntil=now+1.8;
          else this.chill(v,1.8);
        }
        break;
      case "princess":
        if(!this.cardEffects && count%2===0) this.evolutionHit(e.team,aim,"ice-wizard",0,2,0.45,{slow:2});
        break;
      case "hunter":
        if(!this.cardEffects && target?.kind==="troop" && (e.formAt??0)<=now && dist(e,target)<=4+target.radius) {
          this.shock(target,3);
          if(target.air) { target.air=false; target.groundedUntil=now+3; }
          e.formAt=now+5;
        }
        break;
      case "mega-knight":
        if(count%2===0 && target?.kind==="troop") {
          const crown=this.entities.filter(v=>v.team===target.team && v.kind==="tower" && v.hp>0)
            .sort((a,b)=>dist(target,a)-dist(target,b))[0];
          const range = this.cardEffects ? effects.uppercut.PushBackStrength/1000 : 4;
          if(crown) this.displace(target,crown,-Math.min(range,dist(target,crown)));
          this.shock(target,this.cardEffects ? effects.uppercut.Duration/1000 : 0.6);
        }
        break;
      case "royal-ghost":
        if (this.cardEffects && (e.invisibleUntil ?? 0) > now) {
          const {ghost,ghostSpawn,ghostArea} = effects;
          for (const side of [-1,1]) {
            const x = clamp(e.x+side*ghostSpawn.SummonDistance/1000,0.6,17.4);
            const guard = this.spawnChild(e,"royal-ghost",x,e.y,true,ghost.DeployTime/1000);
            guard.invisibleUntil = undefined;
            guard.specialAt = this.time + 2;
            guard.hp = guard.maxHp = guard.clone ? 1 : this.effectAmount(e,ghost.Hitpoints);
            guard.damage = this.effectAmount(e,ghost.Damage);
            guard.interval = ghost.HitSpeed/1000;
            this.evolutionHit(e.team,guard,"royal-ghost",this.effectAmount(e,ghostArea.BaseDamage),
              ghostArea.Radius/1000,ghostSpawn.DamageAEOSpawnDelay/1000,{source:e.id,air:false});
          }
        } else if((e.invisibleUntil??0)>now) {
          this.extraBlast(e,95,1.8);
          for(const dx of [-1,1]) {
            const guard=this.spawnChild(e,"guards",clamp(e.x+dx,0.6,17.4),e.y,true,0.2);
            guard.fadeAt=now+3;
          }
        }
        break;
      case "firecracker":
        if (this.cardEffects) break;
        for(let i=0;i<5;i++) this.evolutionHit(e.team,aim,"firecracker",35,2.5,0.4+i*0.4,{slow:0.5});
        break;
      case "royal-hogs":
        if(e.air) this.landHog(e);
        break;
      case "royal-recruits":
        if(!this.cardEffects && e.recruitCharge) {e.speed/=1.7;e.recruitCharge=false; return damage*2;}
        break;
    }
    return damage;
  }

  private advanceForm(e: Entity) {
    const now=this.time;
    if(e.leader !== undefined && !this.entities.some(v=>v.id===e.leader && v.hp>0)) {
      if (e.spectral) {
        this.hurt(e,e.hp,true);
        return;
      }
      e.leader=e.invincibleUntil=e.invisibleUntil=undefined;
    }
    if ((e.gustUntil ?? 0) > now) {
      const wind = effects.wind;
      const center = e.y + (e.team === "blue" ? -1 : 1)*wind.OffsetY/1000;
      for (const v of this.entities) {
        if (v.kind !== "troop" || v.hp<=0 || Math.abs(v.x-e.x)>wind.Width/2000+v.radius ||
            Math.abs(v.y-center)>wind.Height/2000+v.radius) continue;
        v.windFactor = v.team === e.team ? effects.tailwind.SpeedMultiplier/100 :
          1+effects.headwind.SpeedMultiplier/100;
        v.windUntil = now + wind.SpawnTime/1000;
      }
    }
    if(e.deploy>0 || e.stun>0 || (e.formAt??0)>(this.cardEffects ? now+1e-8 : now)) return;
    switch(e.card) {
      case "giant":
        if(e.hp<=e.maxHp*effects.giant.HealthPercentages[0]/100) {
          const radius=this.cardEffects ? effects.giantRadii[Math.min(3,e.formAttacks??0)]/1000 :
            Math.min(3.5,2+(e.formAttacks??0)*0.5);
          this.areas.push({id:this.nextId++,team:e.team,x:e.x,y:e.y,card:"rage",
            radius,duration:1.5,remaining:1.5,rageAffectsStructures:true});
          e.formAt=now+(this.cardEffects ? effects.giantClock.Interval/1000 : 0.5);
        }
        break;
      case "goblin-giant":
        if(e.hp<=e.maxHp/2) {
          this.spawnChild(e,"goblins",e.x,e.y,true,0.3);
          e.formAt=now+(this.cardEffects ? effects.goblins.Interval/1000 : 1.5);
        }
        break;
      case "musketeer": {
        const sniper = effects.musketeer;
        if((e.shots??0)>=(this.cardEffects ? sniper.AmmoCount : 3)) break;
        const forward = e.team === "blue" ? -1 : 1;
        const v=this.entities.filter(v=>v.hp>0 && v.team!==e.team && v.kind!=="tower" &&
          Math.abs(v.x-e.x)<(this.cardEffects ? sniper.SnipeSideClip/1000 : 1.1)+v.radius &&
          forward*(v.y-e.y)>(this.cardEffects ? sniper.SnipeMinRange/1000 : e.range) && !this.isHidden(v) &&
          (!this.cardEffects || (dist(e,v)<=sniper.SnipeMaxRange/1000 && !v.dash && (v.invisibleUntil??0)<=now)))
          .sort((a,b)=>forward*(a.y-b.y))[0];
        if(v) {
          const traits = combatTraits(e,this.rulesVersion);
          this.releaseProjectileAttack(e,v,v,Math.floor(e.damage*1.8),this.cardEffects && traits.projectile
            ? {...traits,projectile:{...traits.projectile,speed:sniper.Speed/60}} : traits);
          e.shots=(e.shots??0)+1;
          e.formAt=now+1.1;
          e.cooldown=e.interval;
        }
        break;
      }
      case "elite-barbarians": {
        const v=this.entities.find(v=>v.team!==e.team && v.hp>0 && !v.air && dist(e,v)>(this.cardEffects ? 3 : 2) && dist(e,v)<(this.cardEffects ? effects.spear.CustomRange/1000+v.radius : 7));
        if(!v) break;
        for(let i=0;i<=3;i++) this.areas.push({id:this.nextId++,team:e.team,
          x:e.x+(v.x-e.x)*i/3,y:e.y+(v.y-e.y)*i/3,card:"rage",
          radius:this.cardEffects ? effects.spear.Radius/1000 : 1.4,
          duration:effects.spear.LifeDuration/1000,remaining:effects.spear.LifeDuration/1000,rageAffectsStructures:true});
        this.hitFrom(e, v,this.cardEffects ? this.effectAmount(e,effects.spearHit.Damage) : Math.floor(e.damage/2));
        e.formAt=now+effects.spearClock.Interval/1000;
        break;
      }
      case "cannon":
        if (this.cardEffects) {
          const c = effects.cannon, direction = e.team === "blue" ? -1 : 1;
          c.BombAbsoluteHorizontalOffsets.forEach((x,i) => {
            const y = clamp(e.y + direction*c.BombVerticalOffsets[i]/2,0.5,31.5);
            this.evolutionHit(e.team,{x:x/2,y},"cannon",this.effectAmount(e,c.BaseDamage),
              effects.cannonShot.Radius/1000,effects.cannonDelays[i]/1000,
              {knockback:c.Pushback/1000,towerDamage:this.effectAmount(e,c.TowerDamage)});
          });
          e.formAt=Infinity;
          break;
        }
        for(const offset of [-3,0,3]) for(const lane of [4,9,14])
          this.evolutionHit(e.team,{x:lane,y:clamp(e.y+(e.team==="blue" ? -5+offset : 5-offset),1,31)},"cannon",160,2,
            0.2+lane/24+offset/20,{knockback:1,air:false});
        e.formAt=Infinity;
        break;
      case "tesla":
        if (this.cardEffects) break;
        if(this.entities.some(v=>v.team!==e.team && v.hp>0 && dist(e,v)<5)) {
          this.evolutionHit(e.team,e,"tesla",148,5,0.1,{stun:0.5});
          e.formAt=now+3;
        }
        break;
      case "battle-ram":
        if((e.chargeDistance??0)>(this.cardEffects ? chargeRange("battle-ram",this.rulesVersion) : 1.5)) {
          for(const v of this.entities) if(v.team!==e.team && v.kind==="troop" &&
              !v.air && v.hp>0 && dist(v,e)<1+v.radius) {
            this.hitFrom(e, v,this.cardEffects ? this.effectAmount(e,effects.ram.BaseDamage) : 212);
            this.knockback(v,e,this.cardEffects ? effects.ram.PushBackStrength/1000 : 1.5);
            e.formAt=now+0.4;
          }
        }
        break;
      case "hunter": {
        if (!this.cardEffects) break;
        const net = effects.net;
        const prey = this.entities.filter(v => v.team !== e.team && v.kind === "troop" &&
          this.validTarget(e,v) && !v.dash && dist(e,v) <= net.Range/1000 + v.radius)
          .sort((a,b) => dist(e,a)-dist(e,b) || a.id-b.id)[0];
        if (!prey) break;
        const speed = net.Speed/60, duration = Math.max(STEP,dist(e,prey)/speed);
        this.projectiles.push({id:this.nextId++,team:e.team,source:e.id,style:"hunter",net:true,
          target:prey.id,x:e.x,y:e.y,tx:prey.x,ty:prey.y,flight:{x:e.x,y:e.y},speed,homing:true,
          damage:0,stun:net.TotalDuration/1000,splash:0,air:true,duration,remaining:duration,
          delay:net.TrapCastTime/1000,elapsed:0});
        e.formAt=now+net.Cooldown/1000;
        break;
      }
      case "goblin-cage": {
        if (this.cardEffects) {
          const c = effects.cage;
          if (e.captive === undefined) {
            const prey = this.entities.filter(v=>v.team!==e.team && v.kind==="troop" && v.hp>0 &&
              !v.air && !v.dash && !v.capturedBy && !this.isHidden(v) && (v.invisibleUntil??0)<=now &&
              dist(e,v) <= c.CaptureRadius/1000 + v.radius)
              .sort((a,b)=>dist(e,a)-dist(e,b) || a.id-b.id)[0];
            if (!prey) break;
            e.captive = prey.id;
            prey.capturedBy = e.id;
            this.cancelAttack(prey);
            e.formAt = now + c.CaptureDragTime/1000;
            break;
          }
          const prey = this.findEntity(e.captive);
          if (prey && prey.hp > 0) {
            prey.x=e.x; prey.y=e.y;
            this.stepPositionsDirty=true;
            this.hitFrom(e,prey,this.effectAmount(e,c.DamagePerHit));
            e.formAt=now+c.HitFrequency/1000;
          }
          if (!prey || prey.hp <= 0) {
            e.captive=undefined;
            e.formAt=now+c.CaptureCooldown/1000;
          }
          break;
        }
        const v=this.entities.find(v=>v.hp>0 && v.team!==e.team && v.kind==="troop" &&
          !v.air && !v.dash && dist(e,v)<3+v.radius && !this.isHidden(v));
        if(v) {
          v.x=e.x;v.y=e.y;
          this.stepPositionsDirty=true;
          this.shock(v,0.9);
          this.hitFrom(e, v,260);
          e.formAt=now+0.8;
        }
        break;
      }
      case "goblin-drill": {
        const digs=e.shots??0;
        if(digs>=2 || e.hp>e.maxHp*(this.cardEffects ? effects.drillEvo.HideHpThresholds[digs]/100 : (2-digs)/3)) break;
        const crown=this.entities.find(v=>v.hp>0 && v.team!==e.team && v.kind==="tower" && dist(v,e)<5);
        if(crown) {
          if (this.cardEffects) {
            for (const spawn of digs ? effects.drillGuards.slice(2) : effects.drillGuards.slice(0,2))
              this.spawnChild(e,"goblins",clamp(e.x+spawn.RelativeX/2,0.6,17.4),e.y,true,spawn.DeployTime/1000);
          } else this.spawnChild(e,"goblins",e.x,e.y,true,0.2);
          e.x=clamp(crown.x+(digs?2.5:-2.5),0.6,17.4);
          e.y=crown.y;
          e.deploy=this.cardEffects ? effects.drillEvo.HideTime/1000 : 0.6;
          e.shots=digs+1;
          this.stepPositionsDirty=true;
        }
        break;
      }
      case "electro-giant":
        for(const v of this.entities) if(v.team!==e.team && v.kind==="troop" && v.hp>0 &&
          dist(e,v)<=(this.cardEffects ? effects.pulse.MaxRadius/1000 : 5) && !v.deleveled) {
          v.deleveled=true;
          v.damage=Math.floor(v.damage/1.1);
          v.maxHp=Math.max(1,Math.floor(v.maxHp/1.1));
          if (this.rulesVersion >= HEALING_RULES && v.healingLimit)
            v.healingLimit = Math.max(v.maxHp, Math.floor(v.healingLimit / 1.1));
          v.hp=Math.min(v.hp,v.maxHp);
          if (this.cardEffects) {
            if (v.battleLevel) v.battleLevel=Math.max(1,v.battleLevel-1);
          } else this.shock(v);
        }
        e.formAt=now+(this.cardEffects ? effects.pulse.Interval/1000 : 3);
        break;
    }
  }

  private tickEvolution(e: Entity) {
    if (this.rulesVersion >= FORM_RULES) this.advanceForm(e);
    if (e.duplicateAt !== undefined && this.time + 1e-8 >= e.duplicateAt) {
      e.duplicateAt = undefined;
      let count = 0;
      for (const other of this.entities)
        if (other.hp > 0 && other.evolutionGroup === e.evolutionGroup) count++;
      if (count < evo.groupLimit) {
        const child = this.scaledSpawn("skeletons","skeletons", e.team, e.x, e.y, true, 0);
        child.evolved = true;
        child.evolutionGroup = e.evolutionGroup;
      }
    }
    if (e.healingAt !== undefined && this.time + 1e-8 >= e.healingAt) {
      e.hp = Math.min(Math.max(e.maxHp, e.healingLimit!), e.hp + e.healingAmount!);
      e.maxHp = Math.max(e.hp, e.maxHp);
      e.healingLeft = (e.healingLeft ?? 1) - 1;
      e.healingAt = e.healingLeft ? e.healingAt + evo.batInterval / 1000 : undefined;
    }
  }

  private updateCombat(
    entityCount = this.entities.length,
    projectileCount = this.projectiles.length,
  ) {
    const rulesVersion = this.rulesVersion;
    const hasSummoner = this.stepHasSummoner;
    const hasBandit = this.stepHasBandit;
    const hasSparky = this.stepHasSparky;
    const now = this.time;
    const entities = this.entities;
    const entityMeta = this.entityMeta;
    for (let entityIdx = 0; entityIdx < entityCount; entityIdx++) {
      const e = entities[entityIdx];
      if (e.hp <= 0) continue;
      if (e.heals) {
        while (e.heals.length && e.heals[0].at <= now + 1e-8) {
          const before = e.hp;
          const pulse = e.heals.shift()!;
          e.hp = Math.min(e.healingLimit ?? e.maxHp, e.hp + pulse.amount);
          e.maxHp = Math.max(e.maxHp, e.hp);
          if (pulse.healer && e.team === "blue") this.mastery?.heal(e.id, now, e.hp - before);
        }
        if (!e.heals.length) e.heals = undefined;
      }
      if (e.capturedBy !== undefined) {
        const cage = this.findEntity(e.capturedBy);
        if (cage && cage.hp > 0) { resetMovement(e); continue; }
        e.capturedBy = undefined;
      }
      if (e.vineStarted !== undefined && now+1e-8 >= e.vineStarted+fields.vines.duration/1000) e.vineStarted = undefined;
      if (e.vineHits) {
        while (e.vineHits.length && now+1e-8 >= e.vineHits[0].due && e.hp>0) {
          const pulse = e.vineHits.shift()!;
          this.hitFrom(pulse.mirrorBoost ? "mirror" : "vines", e, pulse.damage);
        }
        if (!e.vineHits.length) e.vineHits = undefined;
        if (e.hp<=0) continue;
      }
      if (e.cloneFlightUntil !== undefined && now + 1e-8 >= e.cloneFlightUntil) {
        e.air = false;
        e.cloneFlightUntil = undefined;
      }
      if (e.groundedUntil !== undefined && now + 1e-8 >= e.groundedUntil) {
        e.air = !this.combatFixes || e.card !== "wizard" || (e.heroUntil ?? e.cloneFlightUntil ?? 0) > now;
        e.groundedUntil = undefined;
      }
      if (e.cubeFreezeAt !== undefined || e.cubeCheckAt !== undefined) this.advanceCube(e);
      if (e.hurl) {
        this.advanceHurl(e);
        if (e.hp <= 0) continue;
        this.syncStepPosition(e,entityIdx);
      }
      if (e.hero || e.heroQueen !== undefined || e.frozenBy !== undefined) this.advanceHero(e);
      if (e.bannerUntil !== undefined) continue;
      if(e.fadeAt!==undefined && e.fadeAt<=now) {
        this.hurt(e,e.hp,true);
        continue;
      }
      if (this.cardEffects && e.poisonAt !== undefined && e.poisonAt <= now+1e-8 && e.poisonEnd!+1e-8 >= now) {
        const tier = effects.poison.StackAmountChecks.filter(n=>n<=e.poisonStacks!).length-1;
        const damage = this.scaled(e.poisonTeam!,"dart-goblin",Math.floor(effects.poison.DamageList[tier]*2.56));
        this.evolutionHit(e.poisonTeam!,e,"dart-goblin",damage,1.5,0,
          {towerDamage:Math.floor(damage*effects.poison.CrownDamageDamageMultiplier/100)});
        e.poisonAt += effects.poisonClock.SpawnInterval/1000;
      } else if (!this.cardEffects && e.poisonAt!==undefined && e.poisonAt<=now && e.poisonEnd!>=now) {
        this.evolutionHit(e.poisonTeam!,e,"dart-goblin",20*e.poisonStacks!,1.5,0);
        e.poisonAt=now+0.5;
      }
      if (e.evolved) {
        this.tickEvolution(e);
        if (e.hp <= 0) continue;
      }
      if (e.towerTroop === "duchess") tickDaggers(e);
      if (e.king && (e.team==="blue"?this.towerTroop:this.opponentTower)==="chef") {
        const boosted = cook(e, entities, now, this.rulesVersion);
        if (boosted) this.emit("hit", e.team, boosted.x, boosted.y, "heal", 1);
      }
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
            (e.sightRange ?? acquisitionSight(e, this.rulesVersion)) +
            (isBlue ? this.redIndex.maxRadius : this.blueIndex.maxRadius) +
            CROWN_SIGHT_EXTRA +
            1e-6;
          if (this.outsideEnemyBounds(e, isBlue, maxSight)) {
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
      const isInferno = meta && (meta.flags & CF_INFERNO) !== 0;
      const isBandit = hasBandit && e.card === "bandit";
      const isSparky = hasSparky && e.card === "sparky";
      const raged = !!e.rage;
      const slowed = !!e.slow;
      if (
        rulesVersion >= 19 &&
        e.kind === "troop" &&
        (raged || slowed || e.stun > STEP || e.animationTime !== undefined)
      )
        advanceAnimationClock(e, now, rulesVersion);
      const hitSpeed =
        (!raged && !slowed
          ? 1
          : isInferno && !e.nativeAttackClock && rulesVersion >= 23
            ? nativeAttackRate(raged, slowed, rulesVersion)
            : attackClockRate(e, raged, slowed, rulesVersion)) *
              ((e.frenzyUntil ?? 0) > this.time ?
                (this.cardEffects && e.hero === "berserker" ? effects.bear.HitSpeedMultiplier : evo.attack) / 100 : 1) *
              ((e.veilUntil ?? 0) > now ? 1 + effects.veil.HitSpeedMultiplier/100 : 1) *
              (e.card === "archer-queen" && (e.invisibleUntil ?? 0) > this.time ? (this.cardEffects ? effects.queen.HitSpeedMultiplier/100 : 3.8) : 1);
      const nextStun = e.stun > 0 ? Math.max(0, e.stun - STEP) : e.stun;
      const paused = nextStun > 0 && canPauseAttack(e, this.rulesVersion);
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
        e.deploy = advanceDeploy(e, e.deploy, rulesVersion);
        if (e.deploy <= 1e-8 && (e.card === "electro-wizard" ||
            (rulesVersion >= WIZARD_RULES && e.card === "ice-wizard"))) {
          e.deploy = 0;
          // The arrival area belongs to the spell cast, not to a copied body.
          if (!e.clone || rulesVersion < WIZARD_RULES) this.wizardArrival(e);
          if (rulesVersion >= SURGE_RULES && e.hero === "electro-wizard" && !e.clone)
            e.instantBeam = true;
        }
        if (e.deploy <= 0 && !e.clone) {
          if (e.cadetLanding) {
            e.cadetLanding = undefined;
            const {landing,landingArea} = heroStats;
            this.extraBlast(e,Math.floor(landing.BaseDamage*256/100),landingArea.Radius/1000,
              0, false, { towerDamage: Math.floor(landing.TowerDamage*256/100) });
          }
          if (e.card === "mega-knight") this.extraBlast(e, 430, 2.2, 1, false, { arrival: true });
          if (this.cardEffects && e.card === "battle-healer") this.healerBurst(e, true);
          if (e.card === "goblin-drill") {
            const d = effects.drill;
            if (this.cardEffects) this.extraBlast(e, Math.floor(d.BaseDamage*2.56), d.Radius/1000,
              d.Pushback/1000, false, { towerDamage: Math.floor(d.TowerDamage*2.56) });
            else this.extraBlast(e, 84, 2, 0.5);
          }
        }
        // The native summoner guard can continue on deployment's expiry frame.
        if (summoner && e.deploy <= 1e-8) e.deploy = 0;
        else continue;
      }
      if (e.heroAppearance === "magic-archer-decoy" ||
          (rulesVersion >= CUBE_RULES && e.heroAppearance === "ice-wizard-snowman")) continue;
      if (e.kind === "building" && e.lifetime) {
        this.hurt(e, decayDamage(e, e.hp), true);
        if (e.hp <= 0) continue;
      }
      if (e.kind === "tower" && (e.activation ?? 0) > 0) {
        e.activation = Math.max(0, e.activation! - STEP);
        if (e.activation < 1e-8) e.activation = 0;
        this.cancelAttack(e);
        continue;
      }
      if (e.warpLeg || e.tunneling || e.rerollStart !== undefined) continue;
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
          e.cooldown = specialAttacks(rulesVersion).sparky.load;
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
      if ((e.castUntil ?? 0) > this.tick || (e.siege && now + 1e-8 < e.siege.ready) ||
          (rulesVersion >= INTERACTION_RULES && (e.protectedUntil ?? 0) > this.time)) {
        resetMovement(e);
        continue;
      }
      if (e.whirlwindPaidAt !== undefined || e.spinTicks !== undefined) {
        if (this.tickWhirlwind(e)) {
          this.syncStepPosition(e,entityIdx);
          continue;
        }
      }
      if (e.chain && this.tickChain(e)) {
        this.syncStepPosition(e,entityIdx);
        continue;
      }
      if (e.card === "royal-ghost" && (e.specialAt ?? 0) <= this.time && !e.pendingAttack)
        e.invisibleUntil = 1e6;
      if (e.linkUntil && e.linkUntil > this.time && e.linkAt! <= this.time) {
        e.linkAt! += championStats.linkInterval;
        const doctor = this.doctorFor(e);
        if (doctor) {
          const dx = e.x - doctor.x, dy = e.y - doctor.y;
          for (const v of entities) {
            if (v.team === e.team || v.hp <= 0) continue;
            const t = clamp(((v.x - doctor.x) * dx + (v.y - doctor.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
            if (distLe(v.x, v.y, doctor.x + t * dx, doctor.y + t * dy, v.radius + 0.5))
            {
              if(e.team==="blue")this.mastery?.add("goblinstein","HitAnythingWithCharge");
              const damage = v.kind === "tower" ? championStats.linkTower : championStats.link;
              this.hitFrom(e, v, this.championEffect(e, damage));
            }
          }
        }
      }
      if (e.card === "goblin-giant" || e.card === "ram-rider" || e.card === "goblin-machine") {
        if (rulesVersion >= MOUNTED_RULES) this.mountedAttack(e, e.card, hitSpeed);
        else this.passengerAttack(e);
      }
      if (e.card === "goblin-cage") continue;
      if (e.card === "goblin-drill") {
        e.spawnTimer -= STEP * hitSpeed;
        if (e.spawnTimer <= 1e-8) {
          e.spawnTimer += this.cardEffects ? effects.drill.SpawnPauseTime/1000 : 3;
          this.spawnChild(e, "goblins", e.x, e.y + (e.team === "blue" ? -0.6 : 0.6), true, 0.5);
        }
        continue;
      }
      if (e.card === "phoenix-egg") {
        if (e.age >= 3.8 - 1e-8) {
          this.hurt(e, e.hp, true);
          this.spawnChild(e, "phoenix-no-respawn", e.x, e.y, true, this.cardEffects ? effects.hatch.DeployTime/1000 : 0.5);
        }
        continue;
      }
      if (e.card === "rune-giant" && this.time >= (e.specialAt ?? 0)) {
        e.specialAt = this.time + 3;
        const friends = entities.filter(v => v !== e && v.hp > 0 && v.team === e.team && v.kind === "troop");
        const slots = 2 - friends.filter(v => v.runeSource === e.id).length;
        const nearby = friends.filter(v => v.runeSource === undefined && dist(e, v) <= 7)
          .sort((a, b) => dist(e, a) - dist(e, b) || a.id - b.id);
        for (const friend of nearby.slice(0, slots)) {
          friend.runeSource = e.id;
          friend.runeHits = 0;
        }
      }
      if (e.rushing) {
        let goal: Entity | undefined;
        for (const v of entities) {
          if (v.kind === "troop" || !this.validTarget(e, v)) continue;
          if (!goal || dist(e, v) < dist(e, goal)) goal = v;
        }
        if (goal) {
          e.target = goal.id;
          if (dist(e, goal) <= e.radius + goal.radius + 0.5) this.hurt(e, e.hp, true);
          else {
            this.moveToward(e, goal);
            this.syncStepPosition(e, entityIdx);
          }
        }
        continue;
      }
      // A rider must reach the bank before retargeting or starting a hit.
      if (e.jumpGoal) {
        advanceMovement(e, e.jumpGoal, rulesVersion);
        this.syncStepPosition(e, entityIdx);
        continue;
      }
      if (summoner) {
        // Freeze the clock while idle so a quiet lane never banks a burst.
        if (summoner.reach && !this.hasNearbyTroop(e, summoner.reach)) continue;
        if (this.cardEffects && e.evolved && e.card === "furnace") {
          const delta = this.#rage.spawnStep(raged,slowed);
          if (e.pendingAttack || e.attack>0) {
            e.quickSpawn = (e.quickSpawn ?? 0) - delta;
            if (e.quickSpawn <= 1e-8) {
              e.quickSpawn += effects.furnace.Interval/1000;
              this.emitSummon(e,summoner,{index:0,count:1,startsWave:true});
            }
          } else {
            if (e.move>0) e.quickSpawn=undefined;
            const wave = advanceSummonClock(e,summoner,delta);
            if (wave) this.emitSummon(e,summoner,wave);
          }
        } else {
          const spawn = advanceSummonClock(
            e,
            summoner,
            this.#rage.spawnStep(raged, slowed) * (e.evolved && e.card==="furnace" && e.attack>0 ? 2 : 1),
          );
          if (spawn) this.emitSummon(e, summoner, spawn);
        }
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
      if (isInferno) {
        this.updateInferno(e, meta, hitSpeed);
        continue;
      }
      if (
        rulesVersion < 21 &&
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
          if (target && e.nativeLostAttack === "point") {
            if (pending.lastPoint) {
              pending.lastPoint.x = target.x;
              pending.lastPoint.y = target.y;
            } else {
              pending.lastPoint = { x: target.x, y: target.y };
            }
          }
          if (pending.recovery) {
            if (!this.advanceBanditRecoveryAttack(e, hitSpeed)) continue;
            // Resume the shared ordinary cadence from its post-windup phase.
            e.cooldown = Math.max(
              0,
              e.interval - attackWindup(e.interval, combatTraits(e, this.rulesVersion)),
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
            pending.surge,
          );
          // Sparky selected before launch. Recoil can move the shooter
          // outside reach before this tick's movement decision.
          if (preloadTarget) this.lastAcquiredInRange = this.inRange(e, preloadTarget);
        }
      }
      if (isBandit && e.nativeBanditTransitions && banditCycleReleased) {
        resetMovement(e);
        continue;
      }
      const target =
        isSparky && e.nativeSparkyPreload
          ? preloadTarget
          : this.acquireForAttack(e, meta);
      const inRange = !!this.lastAcquiredInRange;
      if (e.instantBeam) {
        e.instantBeam = undefined;
        if (target && inRange && dist(e,target) <= heroStats.surge.instantRange/1000 + target.radius) {
          resetMovement(e);
          e.cooldown = e.attack = e.interval;
          this.beginAudio(e);
          this.releaseAttack(e,target,e.damage);
          continue;
        }
      }
      if (e.evolved && e.card === "knight" && target && inRange)
        e.fortifyAt = this.time + evo.fortify / 1000;
      if (isBandit && e.nativeBanditTargetReset && e.banditRecovery)
        bindBanditRecovery(e.banditRecovery, target?.id, inRange);
      if (e.card === "mega-knight" || e.card === "boss-bandit" || e.card === "fisherman") {
        if (target && (!inRange || (rulesVersion>=CHAIN_RULES && e.card==="boss-bandit" && e.specialTarget===target.id)) && this.stepApproach(e, target)) {
          this.syncStepPosition(e, entityIdx);
          continue;
        }
        e.specialTarget = undefined;
      }
      if (!target) {
        if (isBandit) this.stepBanditTargetless(e, hitSpeed);
        else if (e.move !== 0 || e.chargeDistance !== undefined)
          resetMovement(e);
        continue;
      }
      const committedCycle =
        isBandit &&
        !!e.nativeBanditTransitions &&
        banditOrdinaryCommitted(e.banditRecovery);
      if (
        isBandit &&
        this.stepBanditDashCheck(e, target, hitSpeed, committedCycle, inRange)
      )
        continue;
      if (inRange || committedCycle) {
        if (
          isBandit &&
          this.stepBanditInRange(e, target, hitSpeed, banditCycleReleased)
        )
          continue;
        if (e.cooldown <= 1e-8) {
          if (e.towerTroop === "duchess") {
            if (!e.daggers) continue;
            e.daggers--;
          }
          const surge = e.normalInterval !== undefined;
          const damage = surge ? this.heroStat(e.team,"electro-wizard",heroStats.surge.Damage)
            : e.evolved && e.card === "archers" && dist(e, target) >= evo.distance / 1000
            ? Math.floor(e.damage * evo.power / 100)
            : e.squadSlot !== undefined ? beginSquadAttack(e, target) :
            this.cardEffects && e.card === "royal-recruits" && e.evolved &&
              (e.chargeDistance ?? 0) >= recruitCharge.range ?
              this.effectAmount(e,effects.charge.DamageSpecial) :
            meta && meta.isCharger ? chargedAttackDamage(e, this.rulesVersion) : e.damage;
          if (e.move !== 0 || e.chargeDistance !== undefined) resetMovement(e);
          e.cooldown = e.interval;
          e.attack = e.interval;
          const windup = rulesVersion >= CADET_RULES && e.heroAppearance === "balloon-skydiver"
            ? (heroStats.cadet.HitSpeed-heroStats.cadet.LoadTime)/1000
            : attackWindup(e.normalInterval ?? e.interval, combatTraits(e, rulesVersion));
          const remaining = Math.max(STEP, surge ? windup * 100 / heroStats.surge.HitSpeedMultiplier : windup);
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
          if (surge) e.pendingAttack.surge = true;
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
        this.moveToward(e, target);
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
    const preparationMs = (bandit.sourceHitSpeed - attackWindup(e.interval, combatTraits(e, this.rulesVersion))) * 1000;
    if (!clock.animating && elapsedMs >= preparationMs) {
      clock.animating = true;
      e.attack = Math.max(0, e.interval - (elapsedMs - preparationMs) / 1000);
      this.beginAudio(e);
    }
  }
  private advanceBanditCharge(e: Entity, target: Entity | undefined, hitSpeed: number) {
    const charge = e.dashCharge!;
    if (!target || e.dashAttraction || !banditChargeInRange(e, target, true, this.rulesVersion)) {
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
    e.dashCooldown = dashProfile(this.rulesVersion).chargeMs / 1000;
    e.cooldown = e.interval;
    resetMovement(e);
    this.emitAudio("dash-end", e.team, "bandit", e.id);
    this.emit("spell", e.team, e.x, e.y, "bandit", e.id,
      { effect: "dash-end:bandit" });
    if (target && hit) {
      const damage = this.secondaryAmount(e,dashProfile(this.rulesVersion).damage);
      this.mastery?.creditBody(e, "HitAnythingWithCharge");
      this.hitFrom(e, target, damage, false, false, !!e.nativeBanditGoal);
      this.emit("hit", e.team, target.x, target.y, "bandit", damage,
        { effect: "hit-special:bandit" });
      this.emitAudio("impact-special", e.team, "bandit", e.id);
    }
  }
  private hasNearbyTroop(hut: Entity, reach: number) {
    const enemies = hut.team === "blue" ? this.redEntities : this.blueEntities;
    for (let i = 0; i < enemies.length; i++) {
      const target = enemies[i];
      if (target.hp > 0 && target.kind === "troop" && !target.dash &&
          !this.isHidden(target) && distLe(hut.x, hut.y, target.x, target.y, reach + target.radius))
        return true;
    }
    return false;
  }
  private emitSummon(e: Entity, profile: SummonProfile,
    wave: { index: number; count: number; startsWave: boolean }) {
    if (wave.startsWave && (e.card === "witch" || (e.card === "furnace" && e.kind === "troop")))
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
      if (profile.radius !== undefined) {
        const angle = (index * 360 / profile.count + (profile.angle ?? 0)) * Math.PI / 180;
        x = clamp(e.x - direction * Math.sin(angle) * profile.radius, 0.6, 17.4);
        y = clamp(e.y + direction * Math.cos(angle) * profile.radius, 0.8, 31.2);
        deploy = profile.deploy ?? deploymentTime(profile.child as CardId, this.rulesVersion);
      } else if (e.card === "witch") {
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
          x += (index - (profile.count - 1) / 2) * 0.44;
        if (e.card === "furnace") deploy = furnace.spiritDeployTime;
        if (e.card === "barbarian-hut") deploy = barbarianHut.unitDeployTime;
        // A hut on the outer tile must not release a troop beyond the edge.
        if (this.rulesVersion >= ARENA_EDGE_RULES) {
          x = clamp(x, 0.6, 17.4);
          y = clamp(y, 0.8, 31.2);
        }
      }
      const child=this.spawnChild(e, profile.child as CardId, x, y, true, deploy);
      if(e.evolved && e.card==="witch") child.witchId=e.id;
    }
  }
  private updateInferno(e: Entity, meta: CardHotMeta, hitSpeed: number) {
    const card = e.card === "inferno-tower" ? "inferno-tower" : "inferno-dragon";
    const target = this.acquireForAttack(e, meta);
    if(!this.cardEffects && e.evolved && e.inferno && e.stun<=0) {
      e.tank=e.inferno.elapsed;
      e.tankUntil=this.time+3;
    }
    if (!target || !this.lastAcquiredInRange) {
      this.cancelAttack(e);
      if (target) this.moveToward(e, target);
      else resetMovement(e);
      return;
    }
    if (!e.inferno || e.inferno.target !== target.id) {
      this.cancelAttack(e);
      e.inferno = {
        target: target.id,
        // Rules 128+ carry damage via beamHits, independently of the new visual clock.
        elapsed: !this.cardEffects && (e.tankUntil ?? 0) > this.time ? e.tank ?? 0 : 0,
        hitTimer: e.interval,
        stage: 0,
      };
      this.beginAudio(e);
    }
    const lock = e.inferno;
    resetMovement(e);
    const pulse = advanceInfernoClock(lock, STEP, STEP * hitSpeed, e.interval, this.rulesVersion);
    const tank = this.cardEffects && e.evolved && card === "inferno-dragon";
    const hits = tank ? retainedHits(e.beamHits, e.tankUntil, this.time) : 0;
    // A new lock should show its retained strength even before the first pulse.
    if (tank && this.rulesVersion >= BEAM_RULES) lock.tankStage = tankStage(hits);
    if (!pulse) return;
    e.attack = e.interval;
    const base = tank ? tankDamage[lock.tankStage ?? tankStage(hits)]
      : infernoDamage(card, lock.stage, this.rulesVersion);
    const damage = this.rulesVersion >= BEAM_RULES ? deployedAmount(e, base) : this.secondaryAmount(e, base);
    if (tank) {
      e.beamHits = hits + 1;
      e.tankUntil = this.rulesVersion >= BEAM_RULES ? tankDeadline(this.tick) : this.time + tankDuration;
    }
    this.hitFrom(e, target, damage);
    this.emit("hit", e.team, target.x, target.y, e.card, damage, {
      height: projectileHitHeight(target, this.rulesVersion),
    });
    this.emitImpactAudio(e, damage);
    if (target.hp <= 0) this.cancelAttack(e);
  }
  private chill(target: Entity, duration: number) {
    if (target.slow) target.slow.remaining = Math.max(target.slow.remaining, duration);
    else target.slow = { remaining: duration };
    this.stepHasBuffed = true;
  }
  // Credit the deployment that actually dealt damage. Upgrades change the hit
  // amount, and a shield can take the entire hit without a change in health.
  private arrivalHit(source: Entity | "royal-delivery", target: Entity, damage: number) {
    const before = target.hp + (target.shield ?? 0);
    this.hitFrom(source, target, damage);
    if (!this.mastery || target.team !== "red" || target.kind !== "troop" ||
        target.hp + (target.shield ?? 0) >= before) return;
    if (typeof source === "string") this.mastery.add(source, "HitUnitsWithSpawn");
    else if (!source.mirrorBoost && !source.clone) this.mastery.add(source.card, "HitUnitsWithSpawn");
  }
  private wizardArrival(e: Entity) {
    const shock = e.card === "ice-wizard" ? wizards.spawn : deploymentShock(this.rulesVersion);
    const { radius } = shock;
    const damage = this.secondaryAmount(e,shock.damage);
    for (const target of this.entities) {
      if (!this.validTarget(e, target) ||
          !distLt(e.x, e.y, target.x, target.y, radius + target.radius))
        continue;
      const hit = target.kind === "tower" && "towerDamage" in shock
        ? this.secondaryAmount(e,shock.towerDamage) : projectileCrownDamage("zap", target, damage, 0.4);
      if (hit > 0) this.arrivalHit(e, target, hit);
      if (target.hp <= 0 || target.dash) continue;
      if ("stun" in shock) {
        target.stun = Math.max(target.stun, shock.stun);
        this.interruptAttackForStun(target);
        target.move = 0;
      } else {
        this.chill(target, wizards.slowDuration);
        if (e.hero === "ice-wizard" && this.rulesVersion >= CUBE_RULES)
          this.markCold(e,target,wizards.slowDuration);
      }
    }
    const effect = e.card === "ice-wizard" ? "ice-wizard" : "zap";
    this.emit("hit", e.team, e.x, e.y, effect, damage);
    this.emitAudio("impact", e.team, effect);
  }
  private reflectHit(giant: Entity, attacker: Entity) {
    if (attacker.hp <= 0 || dist(giant, attacker) > 2 + attacker.radius) return;
    this.hitFrom(giant, attacker, this.secondaryAmount(giant,attacker.kind === "tower" ? 97 : 192));
    this.shock(attacker);
  }
  private shock(victim: Entity, duration = 0.5) {
    if (victim.hp <= 0 || victim.dash) return;
    victim.stun = Math.max(victim.stun, duration);
    this.interruptAttackForStun(victim);
    resetMovement(victim);
  }

  private chainHit(p: Projectile, first: Entity) {
    if (this.cardEffects && p.evolved && p.style === "electro-dragon") {
      const hit = p.chainCount ?? 0;
      this.hitFrom(p,first,p.damage);
      if (hit < 3) this.shock(first,effects.lightning.BuffTime/1000);
      const next = this.entities.filter(v => v !== first && v.hp > 0 && v.team !== p.team &&
        !v.dash && !this.isHidden(v) && (hit < 2 || v.kind !== "tower") &&
        dist(v,first) <= effects.dragon.ChainRange/1000)
        .sort((a,b) => Number(a.id === p.previousChain)-Number(b.id === p.previousChain) ||
          dist(first,a)-dist(first,b) || a.id-b.id)[0];
      if (!next) return;
      const speed = (hit >= 2 ? effects.chain.Speed : effects.lightning.Speed)/60;
      const duration = Math.max(STEP,dist(first,next)/speed);
      const damage = hit === 2 ? Math.floor(p.damage * effects.chain.Damage / effects.lightning.Damage) : p.damage;
      this.projectiles.push({...p,id:this.nextId++,target:next.id,tx:next.x,ty:next.y,
        x:first.x,y:first.y,flight:{x:first.x,y:first.y},damage,chainCount:hit+1,previousChain:first.id,
        remaining:duration,duration,speed,elapsed:0,homing:true});
      return;
    }
    if(p.evolved && p.style==="electro-dragon") {
      this.hitFrom(p, first,p.damage);
      this.shock(first);
      const next=this.entities.filter(v=>v!==first && v.hp>0 && v.team!==p.team && !this.isHidden(v) &&
        !v.dash && dist(v,first)<=4).sort((a,b)=>dist(first,a)-dist(first,b))[0];
      const index=(p.chainCount??0)+1;
      if(next) this.projectiles.push({...p,id:this.nextId++,target:next.id,tx:next.x,ty:next.y,
        x:first.x,y:first.y,flight:{x:first.x,y:first.y},damage:index>=3?64:p.damage,chainCount:index,
        remaining:0.2,duration:0.2,speed:undefined,elapsed:0,homing:true});
      return;
    }
    const spirit = p.style === "electro-spirit";
    const limit = spirit ? 9 : 3;
    const struck = new Set<Entity>();
    let next: Entity | undefined = first;
    while (next && struck.size < limit) {
      const victim: Entity = next;
      struck.add(victim);
      this.hitFrom(p, victim, p.damage);
      this.shock(victim);
      this.emit("hit", p.team, victim.x, victim.y, "zap", p.damage);
      next = undefined;
      let best = spirit ? 3 : 4;
      for (const e of this.entities) {
        if (e.hp <= 0 || e.team === p.team || struck.has(e) || this.isHidden(e) || e.dash) continue;
        const d = dist(victim, e);
        if (d <= best) {
          next = e;
          best = d;
        }
      }
    }
  }

  private launchMagicArrows(e: Entity, aim: Point, damage: number) {
    const {magicArrow, triple, tripleMiddle, tripleGroup} = heroStats;
    const powered = !!e.triple && (e.tripleUntil ?? 0) > this.time + 1e-8;
    const profile = powered ? triple : magicArrow;
    const reach = profile.ProjectileRange/1000;
    const launch = (e.hero ? magicArrow.heroStart : magicArrow.start)/1000;
    const height = magicArrow.ConstantHeight/1000;
    const distance = dist(e,aim);
    const ux = distance ? (aim.x-e.x)/distance : 0;
    const uy = distance ? (aim.y-e.y)/distance : e.team === "blue" ? -1 : 1;
    const sideCount = powered ? tripleGroup.ProjectileCount/2 : 0;
    for (let i=-sideCount; i<=sideCount; i++) {
      const offset = i * tripleGroup.ProjectileDistance/1000;
      const x = e.x - uy*offset, y = e.y + ux*offset;
      const speed = (powered && i === 0 ? tripleMiddle.Speed : magicArrow.Speed)/60;
      const duration = (reach-launch)/speed;
      // Include the muzzle segment on the first tick so adjacent bodies are hit.
      this.projectiles.push({
        id:this.nextId++, team:e.team, source:e.id, style:"magic-archer",
        x,y, tx:x+ux*reach, ty:y+uy*reach, target:null, flight:{x,y},
        speed, duration, remaining:duration, elapsed:0, homing:false,
        damage, splash:0, arrowRadius:profile.ProjectileRadius/1000, muzzleTravel:launch,
        ...(e.hero && {heroArrow:true as const}),
        fromHeight:height, toHeight:height, arc:0, air:true, stun:0, rollHits:[],
      });
    }
    e.triple = e.tripleUntil = undefined;
    this.emitAudio("launch", e.team, audioProfile(e), e.id, undefined, {x:e.x,y:e.y});
  }

  // Resolve each ray against the front of the nearest eligible body. A piercing
  // arrow can cross several bodies. Hunter pellets stop at the first one.
  private launchPellets(team: Team, source: number, origin: Point, aim: Point, damage: number,
    style: "hunter" | "firecracker", parent?: Projectile) {
    const hunter = style === "hunter";
    const profile = hunter ? effects.trap : effects.fragments;
    const count = hunter ? effects.trap.MultipleProjectiles : effects.fragments.SpawnCount;
    const speed = (hunter ? effects.pellet : effects.fragments).Speed/60;
    const range = profile.ProjectileRange/1000, duration = range/speed;
    const facing = Math.atan2(aim.y-origin.y,aim.x-origin.x);
    for (let i=0;i<count;i++) {
      // Keep the fan symmetric and stagger pellets without consuming the match RNG.
      const a = facing+(i-(count-1)/2)*(hunter ? 0.105 : 0.22);
      const x=origin.x, y=origin.y;
      this.projectiles.push({id:this.nextId++,team,source,style,damage,air:true,
        x,y,tx:x+range*Math.cos(a),ty:y+range*Math.sin(a),flight:{x,y},elapsed:0,
        delay:hunter ? i*effects.trap.RandomDelay/(count-1)/1000 : 0,
        target:null,speed,homing:false,remaining:duration,duration,stun:0,splash:0,
        arrowRadius:profile.ProjectileRadius/1000,rollHits:[],pellet:true,
        ...(parent?.mirrorBoost && this.combatFixes && { mirrorBoost: true as const }),
        ...(parent?.evolved && {evolved:true as const})});
      if (parent) this.mastery?.trackFragment(this.projectiles.at(-1)!, parent);
    }
  }

  private leaveSparks(p: Projectile, at: Point) {
    const field = p.burst ? effects.sparks : effects.sparkEnds;
    const duration = field.LifeDuration/1000;
    const amount = (value: number) => this.scaled(p.team,"firecracker",mirrorAmount(Math.floor(value*2.56), this.combatFixes && p.mirrorBoost),p.mirrorBoost);
    this.areas.push({ id:this.nextId++,team:p.team,card:"firecracker",x:at.x,y:at.y,
      radius:field.Radius/1000,duration,remaining:duration,
      ...(this.combatFixes && p.mirrorBoost && {mirrorBoost: p.mirrorBoost}),
      sparks:{damage:amount(effects.fire.BaseDamage),towerDamage:amount(effects.fire.TowerDamage)} });
  }

  private fanAttack(e: Entity, aim: Point, damage: number, pellets: number, reach: number, width: number) {
    const facing = Math.atan2(aim.y - e.y, aim.x - e.x);
    for (let i = 0; i < pellets; i++) {
      const angle = facing + (i - (pellets - 1) / 2) * 0.105;
      const ux = Math.cos(angle), uy = Math.sin(angle);
      let hit: Entity | undefined, nearest = reach;
      for (const v of this.entities) {
        if (!this.validTarget(e, v)) continue;
        const x = v.x - e.x, y = v.y - e.y;
        const along = x * ux + y * uy;
        const across = Math.abs(x * uy - y * ux);
        const radius = width + v.radius;
        if (along <= 0 || across > radius) continue;
        const contact = along - Math.sqrt(Math.max(0, radius * radius - across * across));
        if (contact > nearest) continue;
        if (pellets === 1) this.hitFrom(e, v, damage);
        else {
          nearest = contact;
          hit = v;
        }
      }
      if (hit) this.hitFrom(e, hit, damage);
    }
    this.emit("hit", e.team, aim.x, aim.y, e.card, damage);
  }

  private mountedAttack(e: Entity, card: keyof typeof mountedData.mounted, rate: number) {
    const shot = mountedData.mounted[card];
    const rider = card === "ram-rider";
    const machine = card === "goblin-machine";
    const dt = STEP * rate;
    e.mountReload = (e.mountReload ?? shot.load) - dt;
    if (e.mountReload > 1e-8) return;
    if (!e.mountAim) {
      const nearby = this.entities.filter(v => {
        if (v.team === e.team || v.hp <= 0 || v.dash || this.isHidden(v) ||
            (this.combatFixes && (v.invisibleUntil ?? 0) > this.time) ||
            (rider && v.kind !== "troop")) return false;
        const distance = dist(e, v);
        return distance >= shot.minimum && distance <= shot.range + v.radius;
      });
      const snared = (v: Entity) => Number(rider && (v.snaredUntil ?? 0) > this.time);
      nearby.sort((a,b) => snared(a) - snared(b) || dist(e,a) - dist(e,b) || a.id - b.id);
      const first = nearby[0];
      if (!first) return;
      const targets = card === "goblin-giant" ? [first, nearby[1] ?? first] : [first];
      e.mountAim = targets.map(({ id, x, y }) => ({ id, x, y }));
      e.mountReload = shot.windup;
      return;
    }

    // The rocket commits to the marked ground position. Bolas and spears
    // follow live targets and cannot transfer to a replacement mid-flight.
    const damage = this.secondaryAmount(e, shot.damage);
    let launched = false;
    for (const lock of e.mountAim) {
      const target = this.findEntity(lock.id);
      if (shot.homing && (!target || target.hp <= 0 || target.dash || this.isHidden(target))) continue;
      const aim = shot.homing ? target! : lock;
      const distance = dist(e, aim);
      const fraction = distance ? Math.min(distance, shot.offset) / distance : 0;
      const x = e.x + (aim.x - e.x) * fraction, y = e.y + (aim.y - e.y) * fraction;
      const duration = Math.max(STEP, Math.hypot(aim.x - x, aim.y - y) / shot.speed);
      const p: Projectile = {
        id: this.nextId++, team: e.team, source: e.id, style: card,
        x, y, tx: aim.x, ty: aim.y, flight: { x, y }, elapsed: 0,
        speed: shot.speed, duration, remaining: duration, homing: shot.homing,
        target: shot.homing ? lock.id : null, damage, splash: shot.radius,
        ...(machine && { towerDamage: nativeCrownAmount(damage, shot.crown) }),
        air: true, stun: 0, fromHeight: shot.height,
        toHeight: machine ? 0 : projectileHitHeight(target, this.rulesVersion),
        arc: shot.gravity * duration * duration / 80,
      };
      this.projectiles.push(p);
      this.audioProjectiles.set(p.id, audioProfile(e));
      launched = true;
    }
    e.mountAim = undefined;
    e.mountReload = launched ? shot.interval - shot.windup : 0;
  }

  private passengerAttack(e: Entity) {
    if (this.time < (e.specialAt ?? 0)) return;
    const ram = e.card === "ram-rider", machine = e.card === "goblin-machine";
    const range = ram ? 5.5 : 5;
    const nearby = this.entities.filter(v => v.team !== e.team && v.hp > 0 &&
      (!ram || v.kind === "troop") && !this.isHidden(v) && !v.dash &&
      (!machine || dist(e, v) >= 2.5) && dist(e, v) <= range + v.radius);
    nearby.sort((a, b) => dist(e, a) - dist(e, b) || a.id - b.id);
    const first = nearby[0];
    if (!first) return;
    e.specialAt = this.time + (ram ? 1.1 : machine ? 4 : 1.6);
    const damage = this.secondaryAmount(e,ram ? 104 : machine ? 304 : 81);
    if (machine) {
      for (const v of this.entities)
        if (v.team !== e.team && v.hp > 0 && dist(v, first) <= 1.5 + v.radius) this.hitFrom(e, v, damage);
    } else {
      this.hitFrom(e, first, damage);
      if (ram) first.snaredUntil = this.time + 2;
      else this.hitFrom(e, nearby[1] ?? first, damage);
    }
    this.emit("hit", e.team, first.x, first.y, e.card, damage);
  }

  private releaseAttack(e: Entity, target: Entity | undefined, damage: number, point?: Point, surge = false) {
    this.audioAttacks.delete(e.id);
    const aim = target ?? point;
    if (!aim || (!target && !e.nativeLostAttack)) return;
    if (e.warpBoostUntil !== undefined) {
      if (this.time < e.warpBoostUntil)
        damage = this.heroStat(e.team,"mega-minion",heroStats.warp.Damage);
      e.invisibleUntil = e.warpBoostUntil = undefined;
    }
    if(e.team==="blue" && this.mastery) {
      if(e.card==="royal-ghost" && target?.kind === "troop" && (e.invisibleUntil??0)>this.time)this.mastery.creditBody(e, "SneakAttack");
      if(e.chargeDistance!==undefined&&damage>e.damage)this.mastery.creditBody(e, "HitAnythingWithCharge");
    }
    if(e.evolved && this.rulesVersion>=FORM_RULES) damage=this.formAttack(e,aim,target,damage);
    if (e.hero === "mini-pekka" && (this.rulesVersion < BREAKFAST_RULES ||
        (!e.abilityUses && target && target.hp > 0))) e.cooked = (e.cooked ?? 0) + 1;
    if (this.cardEffects && e.hero === "berserker" && (e.heroUntil ?? 0) > this.time) {
      damage = Math.floor(damage * effects.bear.DamageMultiplier / 100);
      if (target?.kind === "tower") damage = Math.floor(damage * effects.bear.CharacterCrownTowerDamagePercent / 100);
    }
    if (this.cardEffects && e.hero === "wizard" && e.air)
      damage = this.rulesVersion >= WIND_RULES
        ? this.releaseAmount(e, fireVortex.shot)
        : this.heroStat(e.team, "wizard", effects.airShot.Damage);
    if(!this.cardEffects && e.hero==="wizard" && e.air && target) {
      for(const v of this.entities) if(v.team!==e.team && v.hp>0 && dist(target,v)<4) {
        this.hitFrom(e, v,this.rulesVersion >= HERO_COMBAT_RULES ? this.heroStat(e.team,"wizard",heroStats.tornado.BaseDamage) : 44);
        if(v.kind==="troop") this.displace(v,target,-Math.min(1,dist(v,target)));
      }
    }
    if(this.rulesVersion < SURGE_RULES && e.hero==="electro-wizard" && (e.heroUntil??0)>this.time)
      for(const v of this.entities) if(v.team!==e.team && v.hp>0 && dist(e,v)<3) this.shock(v);
    if (e.evolved && e.card === "barbarians" && target && target.hp > 0)
      e.frenzyUntil = this.time + evo.duration / 1000;
    if (e.card === "magic-archer" && this.rulesVersion >= ARCHER_HERO_RULES && e.triple)
      damage = this.heroStat(e.team,"magic-archer",heroStats.triple.Damage);
    if (e.runeSource !== undefined && ++e.runeHits! % 3 === 0) {
      // Split the bonus across pellets, fragments and paired bolts.
      const parts = e.triple && this.rulesVersion >= ARCHER_HERO_RULES ? 1 + heroStats.tripleGroup.ProjectileCount : e.card === "hunter" ? 10 : e.card === "firecracker" ? 5 : e.card === "electro-wizard" ? 2 : 1;
      damage += Math.floor(220 / parts);
    }
    if (e.card === "magic-archer" && this.rulesVersion >= ARCHER_HERO_RULES) {
      this.launchMagicArrows(e, aim, damage);
      return;
    }
    if (e.card === "executioner") {
      // Shared flight geometry selects source range initialization for new
      // bodies and retains the historical extension for older replays.
      const { start, end: turn, duration, speed } = attackFlight(e, aim, this.rulesVersion)!;
      const height = projectileMuzzleHeight(e, entityVisualHeight(e, this.rulesVersion)) ?? executioner.projectile.height;
      this.projectiles.push({
        id: this.nextId++, team: e.team, x: e.x, y: e.y,
        tx: turn.x, ty: turn.y, turn, target: null, damage,
        remaining: duration, duration, splash: 0, air: true,
        style: "executioner", stun: 0, source: e.id, ...(e.evolved && {evolved:true as const}),
        flight: start, speed,
        elapsed: 0, homing: false,
        fromHeight: height,
        toHeight: height,
        arc: 0, rollHits: [], returning: false,
      });
      this.audioProjectiles.set(this.projectiles.at(-1)!.id, audioProfile(e));
      this.emitAudio("launch", e.team, audioProfile(e), e.id, undefined, { x: e.x, y: e.y });
      return;
    }
    if (e.siege) {
      const { siegeAttack: attack, siegeShot: shot, siegeClose: near } = heroStats;
      const distance = dist(e,aim);
      const close = distance <= attack.closeRange / 1000;
      const offset = Math.min(distance, (close ? attack.closeRadius : attack.CustomProjectileStartRadius) / 1000);
      const fraction = distance ? offset / distance : 0;
      const x = e.x + (aim.x-e.x)*fraction, y = e.y + (aim.y-e.y)*fraction;
      const speed = shot.Speed / 60;
      const duration = Math.max(STEP, (distance-offset)/speed);
      const damage = this.heroStat(e.team,"bowler",shot.Damage);
      const p: Projectile = {
        id:this.nextId++, team:e.team, source:e.id, style:"bowler", target:null,
        x, y, tx:aim.x, ty:aim.y, flight:{x,y}, elapsed:0, speed, duration,
        remaining:duration, homing:false, damage, stun:0, air:false,
        towerDamage:nativeCrownAmount(damage,shot.CrownTowerDamagePercent),
        splash:shot.Radius/1000,
        fromHeight: (close ? attack.closeHeight : attack.CustomProjectileStartZ)/1000,
        toHeight:0, arc: close ? near.ConstantHeight/1000 : shot.Gravity * duration * duration / 80,
      };
      this.projectiles.push(p);
      this.audioProjectiles.set(p.id,audioProfile(e));
      this.emitAudio("launch",e.team,audioProfile(e),e.id,undefined,{x,y});
      return;
    }
    if (e.card === "bowler") {
      const {
        start: { x, y },
        end: { x: tx, y: ty },
        duration, speed,
      } = attackFlight(e, aim, this.rulesVersion)!;
      const height = projectileMuzzleHeight(e, entityVisualHeight(e, this.rulesVersion)) ?? 0.9;
      const p: Projectile = {
        id: this.nextId++, team: e.team, x, y, tx, ty, target: null,
        damage, remaining: duration, duration, splash: 0, air: false,
        style: "bowler", stun: 0, source: e.id, flight: { x, y },
        speed, elapsed: 0, homing: false,
        fromHeight: height, toHeight: height, arc: 0,
        knockback: specialAttacks(this.rulesVersion).bowler.knockback, rollHits: [],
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
    if (e.card === "royal-ghost") {
      e.invisibleUntil = this.time;
      e.specialAt = this.time + 2;
    }
    if (this.cardEffects && e.card === "hunter") {
      this.launchPellets(e.team,e.id,e,target,damage,"hunter");
      return;
    }
    if (this.cardEffects && e.card === "firecracker") {
      this.releaseProjectileAttack(e,target,target,damage);
      this.projectiles.at(-1)!.burst=true;
      this.displace(e,target,effects.rocket.AttackPushBack/1000);
      return;
    }
    if (e.card === "hunter" || e.card === "magic-archer" || e.card === "firecracker") {
      if (e.card === "hunter") this.fanAttack(e, target, damage, 10, 6.5, 0.3);
      if (e.card === "magic-archer") { this.fanAttack(e, target, damage, e.triple ? 3 : 1, 11, 0.25); e.triple=undefined; }
      if (e.card === "firecracker") {
        this.fanAttack(e, target, damage, 5, dist(e, target) + 4, 0.4);
        this.displace(e, target, 2);
      }
      return;
    }
    if (e.card === "zappies") this.shock(target);
    if (this.cardEffects && e.card === "battle-healer") this.healerBurst(e, false);
    else if (e.card === "battle-healer") {
      for (const ally of this.entities)
        if (ally.team === e.team && ally.kind === "troop" && ally.hp > 0 && dist(e, ally) <= 3)
        {
          const before=ally.hp;
          ally.hp = Math.min(ally.maxHp, ally.hp + this.secondaryAmount(e,100));
          if(e.team==="blue")this.mastery?.heal(ally.id,this.time,ally.hp-before);
        }
    }
    if (e.card === "monk" || e.card === "mighty-miner" || e.card === "little-prince") {
      e.combo = e.comboTarget === target.id ? (e.combo ?? 0) + 1 : 1;
      e.comboTarget = target.id;
      if (e.card === "monk" && e.combo % 3 === 0) {
        damage = this.rulesVersion >= CHAMPION_LEVEL_RULES ? this.releaseAmount(e, championStats.punch)
          : this.secondaryAmount(e, championStats.punch);
        this.knockback(target, e, 1.8, true);
      }
      if (e.card === "mighty-miner") {
        const miner=interaction.miner;
        const elapsed=(e.combo-1)*miner.HitSpeed;
        if(this.rulesVersion>=CHAIN_RULES){
          if(elapsed>=miner.VariableDamageTime1)
            damage=this.championDamage(e,elapsed>=miner.VariableDamageTime1+miner.VariableDamageTime2?
              drillStats.maximum:drillStats.middle);
        } else if(e.combo>5) damage = mirrorAmount(e.combo > 10 ? 409 : 204, e.mirrorBoost);
      }
      if (e.card === "little-prince") e.interval = e.combo >= 6 ? 0.4 : e.combo >= 3 ? 0.6 : 1.2;
    }
    if (e.card === "skeleton-barrel" || e.card === "suspicious-bush" || e.card === "wall-breakers") {
      if (e.card === "wall-breakers") {
        if (this.cardEffects) {
          e.connected = true;
          const blast = e.runner ? effects.runnerHit : effects.breaker;
          this.extraBlast(e,Math.floor(blast.Damage*2.56),blast.Radius/1000,0,true);
        } else this.extraBlast(e, 302, 1.5);
      }
      this.hurt(e, e.hp, true);
      return;
    }
    if (e.card === "sparky") {
      e.sparkyCharge = 0;
      const { start, duration, speed } = attackFlight(e, target, this.rulesVersion)!;
      const cannon = specialAttacks(this.rulesVersion).sparky;
      this.projectiles.push({
        id: this.nextId++, team: e.team, x: e.x, y: e.y,
        tx: target.x, ty: target.y, target: target.id, damage,
        remaining: duration, duration, splash: this.cards.sparky.splash!,
        air: false, style: "sparky", stun: 0, source: e.id,
        ...(cannon.pushback ? { knockback: cannon.pushback } : {}),
        flight: start, speed,
        elapsed: 0, homing: true,
        fromHeight: projectileMuzzleHeight(e, entityVisualHeight(e, this.rulesVersion)) ?? sparky.projectileStart.height,
        toHeight: target.kind === "tower" ? 1.8 : 0.6, arc: 0,
      });
      this.audioProjectiles.set(this.projectiles.at(-1)!.id, audioProfile(e));
      this.emitAudio("launch", e.team, "sparky", e.id, undefined,
        { x: e.x, y: e.y });
      // AttackPushBack belongs to the shooter. Recoil neither interrupts
      // the firing animation nor grants the blast a victim knockback.
      if (cannon.recoil) this.displace(e, target, cannon.recoil);
      return;
    }
    if (e.card === "battle-ram") {
      this.hitFrom(e, target, damage);
      this.emit("hit", e.team, target.x, target.y, "battle-ram", damage);
      this.emitImpactAudio(e, damage);
      if (e.heroMount && this.rulesVersion >= HERO_COMBAT_RULES) {
        resetMovement(e);
        return;
      }
      if(e.evolved && e.card==="battle-ram") {
        this.displace(e,target,this.cardEffects ? effects.ram.AttackPushBack/1000 : 3);
        resetMovement(e);
        e.cooldown=e.interval;
        return;
      }
      this.hurt(e, e.hp);
      return;
    }
    if (e.card === "dark-prince") {
      const radius = this.cards[e.card].splash!;
      for (const victim of this.entities) {
        if (!this.validTarget(e, victim) ||
            dist(victim, target) > radius + victim.radius) continue;
        this.hitFrom(e, victim, damage);
        this.emit("hit", e.team, victim.x, victim.y, "dark-prince", damage);
        this.emitImpactAudio(e, damage);
      }
      return;
    }
    if (e.card === "electro-wizard") {
      if (e.nativeExtraTargets) {
        const strike = (victim: Entity) => {
          if (victim.hp <= 0) return;
          const hit = surge && victim.kind === "tower" ? surgeTowerDamage(damage) : damage;
          this.hitFrom(e, victim, hit);
          if (victim.hp > 0 && !victim.dash) {
            victim.stun = Math.max(victim.stun, surge ? heroStats.surge.CustomBuffOnDamageTime/1000 : electroWizard.stun);
            this.interruptAttackForStun(victim);
            victim.move = 0;
          }
          this.emit("hit", e.team, victim.x, victim.y, "electro-wizard", hit, {
            origin: { x: e.x, y: e.y, height: 1.5 },
            height: projectileHitHeight(victim, this.rulesVersion),
          });
          this.emitImpactAudio(e, hit);
        };
        strike(target);
        // Primary damage/death spawns precede the native additional-hit scan.
        const extra = electroExtraTarget(e, target, this.entities, surge ? e.surgeTarget : undefined);
        if (surge && e.normalInterval !== undefined)
          e.surgeTarget = extra !== target ? extra?.id : undefined;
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
        this.hitFrom(e, victim, damage);
        if (victim.hp > 0 && !victim.dash) {
          victim.stun = Math.max(victim.stun, electroWizard.stun);
          this.interruptAttackForStun(victim);
          victim.move = 0;
        }
        this.emit("hit", e.team, victim.x, victim.y, "electro-wizard", damage, {
          origin: { x: e.x, y: e.y, height: 1.5 },
          height: projectileHitHeight(victim, this.rulesVersion),
        });
        this.emitImpactAudio(e, damage);
      }
      return;
    }
    const traits = combatTraits(e, this.rulesVersion);
    if (!e.melee && usesProjectile(e.card, traits, this.rulesVersion)) {
      this.releaseProjectileAttack(e, target, target, damage, traits);
      return;
    }
    if (target.card === "ronin" && e.kind === "troop" && (target.specialAt ?? 0) <= this.time) {
      target.specialAt = this.time + 3.5;
      this.shock(e);
      this.hitFrom(target, e, damage * 2);
      return;
    }
    const splash = this.attackSplash(e.card);
    if (splash) {
      this.releaseAreaAttack(e, damage, splash);
    } else {
      const dealt = e.heroAppearance === "balloon-skydiver" && target.kind === "tower" && this.rulesVersion >= HERO_COMBAT_RULES
        ? Math.floor(damage * (100 + heroStats.cadet.CrownTowerDamagePercent) / 100)
        : e.card === "miner" && target.kind === "tower"
        ? minerCrownDamage(damage, this.rulesVersion)
        : damage;
      const before = target.hp + (target.shield ?? 0);
      this.hitFrom(e, target, dealt);
      if (e.evolved && target.hp + (target.shield ?? 0) < before) {
        if (e.card === "skeletons") e.duplicateAt = this.time + evo.duplicate / 1000;
        if (e.card === "bats") {
          e.healingAt ??= this.time + evo.batInterval / 1000;
          e.healingAmount = this.rulesVersion >= HEALING_RULES ? this.releaseAmount(e, evo.batHeal) : evo.batHeal;
          e.healingLeft = evo.batDuration / evo.batInterval;
        }
        if (e.card === "pekka" && target.kind === "troop" && target.hp <= 0) {
          const health = target.maxHp + (target.maxShield ?? 0);
          const tier = evo.soulThresholds.filter((threshold) => health >= threshold).length;
          e.healingAt = this.time + evo.soulDelay / 1000;
          e.healingLeft = 1;
          const heal = evo.soulHealing[tier];
          e.healingAmount = this.rulesVersion >= HEALING_RULES ? this.releaseAmount(e, heal) : heal;
        }
      }
      if (target.card === "electro-giant") this.reflectHit(target, e);
      this.emit("hit", e.team, target.x, target.y, e.card, dealt,
        e.melee ? { effect: "hit:squad-melee" } :
        e.card === "tesla" ? { origin: { x: e.x, y: e.y, height: 1.8 },
          height: projectileHitHeight(target, this.rulesVersion) } : undefined);
      if (e.melee) this.emitAudio("impact-special", e.team, audioProfile(e), e.id);
      else this.emitImpactAudio(e, dealt);
    }
  }
  private releaseProjectileAttack(
    e: Entity, target: Entity | undefined, aim: Point, damage: number,
    traits = combatTraits(e, this.rulesVersion),
  ) {
    const card = e.card === "tower" ? null : this.cards[e.card];
    const special = this.cardEffects && e.evolved;
    const splash = special && e.card === "ice-spirit" ? effects.ice.Radius/1000 : this.attackSplash(e.card);
    const p = traits.projectile;
    const {
      start: { x: launchX, y: launchY },
      speed,
      duration,
    } = projectileFlight(e, aim, traits, this.rulesVersion)!;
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
    const fromHeight = projectileMuzzleHeight(e, entityVisualHeight(e, this.rulesVersion), traits.source, this.rulesVersion) ?? entityProjectileStartHeight(e, this.rulesVersion) ?? defaultFromHeight;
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
      air: e.kind === "tower" || !!card?.hitsAir || this.turretHitsAir(e),
      style: e.kind === "tower" ? (e.king || e.towerTroop === "cannoneer" ? "cannonball" : "arrow") : e.card,
      stun: e.card === "ice-spirit" ? (special ? effects.ice.BuffTime/1000 : deathEffects(this.rulesVersion).freeze) : 0,
      ...(special && e.card === "princess" && e.formAttacks! % 2 === 0 && { slow:effects.princess.BuffTime/1000 }),
      ...(e.card === "heal" && e.battleLevel !== undefined && this.rulesVersion >= HEALING_RULES &&
        { healPerPulse: this.releaseAmount(e, spiritHealing.amount) }),
      ...((e.card === "heal" || (this.cardEffects && e.evolved)) && e.mirrorBoost && { mirrorBoost: true as const }),
      source: e.id,
      ...(e.evolved && {evolved:true as const}),
      ...(this.cardEffects && e.hero === "wizard" && e.air && {
        fireVortex: true as const,
        ...(this.rulesVersion >= WIND_RULES && { vortexDamage: this.releaseAmount(e, fireVortex.damage) }),
      }),
      ...(e.card === "ice-wizard" ? { slow: this.rulesVersion >= WIZARD_RULES ? wizards.slowDuration : iceWizard.slowDuration } : {}),
      flight: { x: launchX, y: launchY },
      speed,
      elapsed: 0,
      homing: p?.homing ?? true,
      fromHeight,
      toHeight: e.card === "royal-giant" && this.rulesVersion >= PROJECTILE_HEIGHT_RULES
        ? fromHeight : projectileHitHeight(target, this.rulesVersion),
      arc:
        e.card === "balloon" || e.card === "tesla"
          ? 0
          : (p?.gravity ?? 0) / 100,
    });
    this.audioProjectiles.set(this.projectiles.at(-1)!.id, audioProfile(e));
    if (e.card === "electro-spirit" || e.card === "ice-spirit" || e.card === "fire-spirits" || e.card === "heal")
      this.hurt(e, e.hp);
    if (e.card === "princess") {
      // The archived character fires one damaging custom first projectile
      // and four copies of PrincessProjectileDeco without damage.
      const first = this.projectiles.at(-1)!;
      const goals = projectileVolley(e, aim, (bound) => Math.floor(volleyRandom(e, this.seed) * bound), traits.source)
        ?? [-2, -1, 1, 2].map((offset) => ({
          x: clamp(aim.x + offset * 0.38, 0.5, 17.5),
          y: clamp(aim.y + Math.abs(offset) * 0.14, 0.6, 31.4),
        }));
      for (const { x: tx, y: ty } of goals) {
        const childFlight = e.nativeProjectileMuzzle ? projectileFlight(e, { x: tx, y: ty }, traits, this.rulesVersion)! : undefined;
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
    if (e.evolved && e.card === "valkyrie") {
      const { duration, radius, interval, attraction } = whirlwind;
      this.areas.push({
        id: this.nextId++, team: e.team, card: "tornado", x: e.x, y: e.y,
        radius, duration, remaining: duration,
        vortexOwner: e.id, ...tornadoClocks(this.rulesVersion),
        ...(this.rulesVersion >= WIND_RULES && {
          wind: {
            style: "valkyrie" as const, source: e.id, interval, attraction,
            damage: this.releaseAmount(e, whirlwind.damage),
            towerDamage: this.releaseAmount(e, whirlwind.towerDamage),
          },
        }),
      });
    }
    const enemies = this.stepActive
      ? e.team === "blue"
        ? this.redEntities
        : this.blueEntities
      : this.entities;
    for (let i = 0; i < enemies.length; i++) {
      const v = enemies[i];
      if (this.validTarget(e, v) && distLe(v.x, v.y, e.x, e.y, splash + v.radius))
        this.hitFrom(e, v, damage);
    }
    this.emit("hit", e.team, e.x, e.y, e.card, damage);
    this.emitImpactAudio(e, damage);
  }
  private healSpiritImpact(shot: Projectile, x: number, y: number) {
    const { team, mirrorBoost, healPerPulse } = shot;
    const { radius, duration } = spiritHealing;
    // Each impact grants its own buff. Capture recipients once, so movement
    // cannot transfer later pulses to a different troop.
    const allies = this.stepActive
      ? team === "blue" ? this.blueEntities : this.redEntities
      : this.entities;
    const struck: number[] = [];
    for (const e of allies) {
      if (e.team === team && e.kind === "troop" && e.hp > 0 &&
          distLt(e.x, e.y, x, y, radius + e.radius)) struck.push(e.id);
    }
    if (struck.length) {
      const area: AreaEffect = { id: this.nextId++, team, card: "heal", x, y, radius,
        duration, remaining: duration, struck, ...(mirrorBoost && { mirrorBoost }),
        ...(healPerPulse !== undefined && { healPerPulse }) };
      this.areas.push(area);
      this.mastery?.trackSpirit(shot, area);
    }
    this.emitAudio("cast", team, "heal", undefined, undefined, { x, y });
  }

  private dropRage(team: Team, x: number, y: number, source: number, boosted = false) {
    const id = this.nextId++;
    const card = this.cards.rage;
    const live = this.rulesVersion >= RAGE_RULES;
    const duration = live ? bottle.deploy : 0.5;
    const leveled = this.levels && this.rulesVersion >= UPGRADE_RULES;
    const owner = source ? "lumberjack" : "rage";
    const amount = (value: number) => {
      const hit = mirrorAmount(value, boosted);
      return leveled ? this.scaled(team,owner,hit,boosted) : hit;
    };
    this.projectiles.push({
      id, team, x, y, tx: x, ty: y, target: null, damage: amount(card.damage),
      ...((boosted || leveled) && { towerDamage: amount(bottle.towerDamage) }),
      remaining: duration, duration, splash: live ? card.radius! : 0,
      ...(this.combatFixes && boosted && { mirrorBoost: true as const }),
      air: live, style: "rage-bottle", stun: 0, source, flight: { x, y },
      elapsed: 0, fromHeight: 0.2, toHeight: 0.2, arc: 0,
    });
    this.audioProjectiles.set(id, source ? "lumberjack" : "rage");
  }

  private landRage(p: Projectile) {
    const { team, tx: x, ty: y } = p;
    const card = p.source ? "lumberjack" : "rage";
    const duration = leveledAreaDuration(card, this.rulesVersion);
    if (team === "blue" && !p.mirrorBoost) this.mastery?.rage(this.nextId, p.source);
    this.areas.push({
      id: this.nextId++, team, card: "rage", x, y,
      radius: this.cards.rage.radius!, duration, remaining: duration,
      ...(this.rulesVersion >= 60 ? { rageAffectsStructures: true } : {}),
    });
    this.emit("hit", team, x, y, card, p.damage, { effect: "bottle:lumberjack" });
    if (p.source) this.emit("spell", team, x, y, "rage");
    this.projectileAudio(p);
  }

  private deflectingMonk(team: Team, x: number, y: number) {
    return this.entities.find(e => e.team !== team && e.card === "monk" &&
      e.hp > 0 && (e.protectedUntil ?? 0) > this.time &&
      distLe(e.x, e.y, x, y, interaction.monkRadius / 1000));
  }

  private tryDeflect(p: Projectile, point: Point) {
    if (p.snowRoll || p.reflected || p.decorative || !p.speed || p.style === "rage-bottle" ||
        p.style === "miner-travel" || p.style === "log-launch") return false;
    const monk = this.deflectingMonk(p.team,point.x,point.y);
    if (!monk) return false;
    const source = this.findEntity(p.source);
    // Return the flight, preserving splash, spell tower damage and on-hit behavior.
    p.tx = source?.x ?? p.x;
    p.ty = source?.y ?? p.y;
    p.x = point.x;
    p.y = point.y;
    p.team = monk.team;
    p.target = source?.id ?? null;
    if (p.source !== 0) p.source = monk.id;
    p.homing = !!source;
    p.reflected = true;
    p.elapsed = 0;
    p.duration = p.remaining = Math.max(STEP, dist(point, {x:p.tx, y:p.ty}) / p.speed);
    return true;
  }

  private rollSnowball(p: Projectile, point: Point) {
    for (const v of this.entities.slice()) {
      if (v.team===p.team || v.hp<=0 || v.dash || this.isHidden(v)) continue;
      if (!p.rollHits!.includes(v.id) && dist(v,point)<=effects.rolls.Radius/1000+v.radius) {
        p.rollHits!.push(v.id);
        this.hitFrom(p,v,splashDamage(p,v));
        if (v.hp<=0) continue;
        if (v.kind==="troop") {
          this.shock(v,p.remaining);
          v.snowball=p.id;
        } else this.chill(v,effects.rolls.BuffTime/1000);
      }
      if (v.snowball!==p.id) continue;
      v.x=point.x; v.y=point.y;
      this.stepPositionsDirty=true;
      if (p.remaining<=1e-8) {
        v.snowball=undefined;
        this.chill(v,effects.rolls.BuffTime/1000);
      }
    }
  }

  private updateProjectiles(projectileLimit = this.projectiles.length) {
    if (projectileLimit === 0) return;
    const projectiles = this.projectiles;
    const checkHidden = !this.stepActive || this.stepHasBurrow;
    let hasExpired = false;
    for (let projIdx = 0; projIdx < projectileLimit; projIdx++) {
      const p = projectiles[projIdx];
      if (p.followBlast !== undefined) {
        const victim = this.findEntity(p.followBlast);
        if (victim && victim.hp > 0) { p.tx=victim.x; p.ty=victim.y; }
      }
      if (p.delay && p.delay > 1e-8) {
        p.delay = Math.max(0, p.delay - STEP);
        continue;
      }
      const style = p.style;
      // Stone Swish shares the boulder art, but lands at a fixed point.
      const isSpecial = SPECIAL_PROJECTILE_STYLES[style] === true && !(style === "bowler" && p.splash);
      const flight = p.flight;
      const prevFx = flight ? flight.x : 0;
      const prevFy = flight ? flight.y : 0;
      let target: Entity | undefined;
      if (p.homing) {
        const candidate = this.findEntity(p.target);
        if (
          candidate &&
          candidate.hp > 0 &&
          (!checkHidden || !this.isHidden(candidate))
        ) {
          target = candidate;
          p.tx = target.x;
          p.ty = target.y;
          if (style !== "royal-giant" || this.rulesVersion < PROJECTILE_HEIGHT_RULES)
            p.toHeight = projectileHitHeight(target, this.rulesVersion);
        }
      }
      p.elapsed = (p.elapsed ?? 0) + STEP;
      if (p.dropHeight !== undefined) {
        this.advanceCadet(p);
        if (!p.remaining) hasExpired = true;
        continue;
      }
      if (p.speed && flight) {
        const dx = p.tx - prevFx,
          dy = p.ty - prevFy,
          distance = Math.hypot(dx, dy);
        const travel = Math.min(distance, p.speed * STEP + (p.muzzleTravel ?? 0));
        if (p.muzzleTravel) p.muzzleTravel = undefined;
        if (distance > 0) {
          flight.x += (dx / distance) * travel;
          flight.y += (dy / distance) * travel;
        }
        p.remaining = Math.max(0, (distance - travel) / p.speed);
        p.duration = p.elapsed + p.remaining;
      } else {
        p.remaining = Math.max(0, p.remaining - STEP);
        if (flight) {
          const progress = Math.min(1, p.elapsed / p.duration);
          flight.x = p.x + (p.tx - p.x) * progress;
          flight.y = p.y + (p.ty - p.y) * progress;
        }
      }
      if (this.rulesVersion >= INTERACTION_RULES && flight &&
          (!isSpecial || style === "goblin-barrel") && this.tryDeflect(p, flight)) continue;
      if (p.snowRoll && flight) {
        this.rollSnowball(p,flight);
        if (p.remaining <= 1e-8) { p.remaining=0; hasExpired=true; }
        continue;
      }
      if (p.pellet && flight) {
        const dx=flight.x-prevFx,dy=flight.y-prevFy,segment=dx*dx+dy*dy;
        let first: Entity | undefined, nearest=Infinity;
        for (const v of this.entities) {
          if (v.hp<=0 || v.team===p.team || this.isHidden(v) || v.dash ||
              !touchesSegment(prevFx,prevFy,dx,dy,segment,v.x,v.y,p.arrowRadius!+v.radius)) continue;
          const gap=Math.hypot(v.x-prevFx,v.y-prevFy)-v.radius;
          if (gap<nearest) { first=v; nearest=gap; }
        }
        if (first) {
          this.hitFrom(p,first,p.damage);
          this.emit("hit",p.team,first.x,first.y,style==="hunter" ? "hunter" : "firecracker",p.damage);
        }
        if (first || p.remaining<=1e-8) {
          if (style==="firecracker" && p.evolved) this.leaveSparks(p,flight);
          p.remaining=0;
          hasExpired=true;
        }
        continue;
      }
      if (p.arrowRadius !== undefined && flight) {
        const dx = flight.x-prevFx, dy = flight.y-prevFy;
        const segment = dx*dx+dy*dy;
        const hits = p.rollHits!;
        const limit = this.entities.length;
        for (let i=0; i<limit; i++) {
          const v = this.entities[i];
          if (v.hp <= 0 || v.team === p.team || this.isHidden(v) || v.dash || hits.includes(v.id) ||
              !touchesSegment(prevFx,prevFy,dx,dy,segment,v.x,v.y,p.arrowRadius+v.radius)) continue;
          hits.push(v.id);
          this.hitFrom(p,v,p.damage);
          this.emit("hit",p.team,v.x,v.y,"magic-archer",p.damage);
          this.emitAudio("impact",p.team,"magic-archer",p.source);
        }
        if (p.remaining <= 1e-8) { p.remaining = 0; hasExpired = true; }
        continue;
      }
      if (isSpecial) {
        if (style === "miner-travel") {
          // A lane switch preserves the Champion, his HP and spent charge.
          // Normal Miner deployments have no source body and spawn on arrival.
          if (p.source) {
            const actor = this.findEntity(p.source);
            const arrived = p.remaining <= 1e-8;
            if (actor?.tunneling) {
              actor.x = arrived ? p.tx : flight!.x;
              if (arrived) actor.tunneling = undefined;
            }
            if (arrived || !actor) { p.remaining = 0; hasExpired = true; }
            continue;
          }
          if (p.remaining <= 1e-8) {
            hasExpired = true;
            const minerBody=this.spawn("miner", p.team, p.tx, p.ty, true,
              deploymentTime("miner", this.rulesVersion), { boosted: p.mirrorBoost });
            this.mastery?.bind(minerBody,p.mirrorBoost ? "mirror" : "miner");
            if(this.levels) this.scaleBody(minerBody,"miner");
            this.emit("deploy", p.team, p.tx, p.ty, "miner");
          }
          continue;
        }
        if (style === "log-launch") {
          if (p.remaining <= 1e-8) {
            this.projectiles.push(rollingLog(p, this.nextId++));
            this.emitAudio("launch", p.team, "log");
            p.remaining = 0;
            hasExpired = true;
          }
          continue;
        }
        if (style === "log") {
          const log = logForShot(p);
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
            this.hitFrom(p, e, logHit(e, p.damage, p.towerDamage));
            this.emit("hit", p.team, e.x, e.y, "log", p.damage);
            this.emitAudio("impact", p.team, "log");
            if (e.hp > 0 && e.kind === "troop") {
              this.knockback(
                e,
                { x: e.x, y: e.y + (p.team === "blue" ? 1 : -1) },
                log.knockback,
                pushesAllTroops(p), p,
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
        if (style === "bowler" || style === "executioner") {
          const axe = style === "executioner";
          const profile = specialAttacks(this.rulesVersion)[style];
          const to = p.flight!;
          const dx = to.x - prevFx, dy = to.y - prevFy;
          const segment = dx * dx + dy * dy;
          const enemies = this.stepActive
            ? p.team === "blue" ? this.redEntities : this.blueEntities
            : this.entities;
          const hits = p.rollHits!;
          // Snapshot new spawns only on the next shot step, as with splash.
          const limit = this.rulesVersion >= SPECIAL_RULES ? enemies.length : Infinity;
          for (let ei = 0; ei < enemies.length && ei < limit; ei++) {
            const victim = enemies[ei];
            if (victim.hp <= 0 || victim.team === p.team || (!axe && victim.air) ||
                !touchesSegment(prevFx, prevFy, dx, dy, segment, victim.x, victim.y, profile.radius + victim.radius) ||
                this.isHidden(victim) || hits.includes(victim.id)) continue;
            hits.push(victim.id);
            const close=axe && p.evolved && dist(victim,p)<=(this.cardEffects ? effects.axe.StrongDamageRange/1000 : 3.5);
            const damage = close ? Math.floor(p.damage*(this.cardEffects ? effects.axe.StrongDamage/effects.axe.Damage : 1.5)) : p.damage;
            this.hitFrom(p, victim, damage);
            if(close && victim.kind==="troop" && victim.hp>0 && (!this.cardEffects || !p.returning))
              this.knockback(victim,p,this.cardEffects ? effects.axe.FirstStrongHitPushback/1000 : 1.5);
            this.emit("hit", p.team, victim.x, victim.y, style, this.cardEffects ? damage : p.damage);
            this.emitAudio("impact", p.team, style, p.source);
            if (!axe && victim.hp > 0 && victim.kind === "troop")
              this.knockback(victim, {
                x: victim.x - (p.tx - p.x) / p.duration / profile.speed,
                y: victim.y - (p.ty - p.y) / p.duration / profile.speed,
              }, p.knockback ?? 0, false, p);
          }
          if (p.remaining > 1e-8) continue;
          if (!axe) {
            this.emit("hit", p.team, p.tx, p.ty, "bowler", 0, { effect: "hit:bowler" });
            this.projectileAudio(p);
            if (p.remaining <= 0) hasExpired = true;
          } else if (!p.returning) {
            p.returning = true;
            p.rollHits = [];
            p.tx = p.x;
            p.ty = p.y;
            p.remaining = Math.hypot(to.x - p.x, to.y - p.y) / profile.speed;
            p.duration = p.elapsed! + p.remaining;
          } else {
            this.emit("hit", p.team, p.x, p.y, "executioner", 0, { effect: "axe-die" });
            p.remaining = 0;
            hasExpired = true;
          }
          continue;
        }
        if (style === "goblin-barrel") {
          if (p.remaining <= 1e-8) {
            const formation = barrelLanding({ x: p.tx, y: p.ty }, p.team, this.rulesVersion);
            const deploy = barrelDeployTime(this.rulesVersion);
            for (let i = 0; i < formation.length; i++) {
              const point = formation[i];
              const child = this.spawn(goblinBarrel.spawnCard as CardId, p.team, point.x, point.y,
                true, deploy, { laneHintX: p.tx, boosted: p.mirrorBoost });
              this.mastery?.bind(child,p.mirrorBoost ? "mirror" : "goblin-barrel");
              if(this.levels) this.scaleBody(child,"goblin-barrel");
              if(p.decoy) child.hp=child.maxHp=1;
              if (this.rulesVersion >= APK_CARD_RULES) child.barrelGoblin = true;
              if (this.rulesVersion >= 29) {
                child.targetScoreBias = barrelTargetScoreBias(i);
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
      const ptx = p.tx,
        pty = p.ty;
      if (this.rulesVersion < INTERACTION_RULES && target && (target.protectedUntil ?? 0) > this.time) {
        const attacker = this.findEntity(p.source);
        if (attacker && attacker.team !== target.team) this.hurt(attacker, p.damage);
        continue;
      }
      if (p.burst) {
        this.launchPellets(p.team,p.source,{x:ptx,y:pty},{x:2*ptx-p.x,y:2*pty-p.y},p.damage,"firecracker",p);
        if (this.combatFixes) this.projectileAudio(p);
        else this.audioProjectiles.delete(p.id);
        if (p.evolved) this.leaveSparks(p,{x:ptx,y:pty});
        continue;
      }
      if (this.cardEffects && p.evolved && style === "giant-snowball") {
        const speed=effects.rolls.Speed/60;
        const ty=clamp(pty+(p.team==="blue"?-1:1)*effects.rolls.DistanceY/1000,0.8,31.2);
        const duration=Math.max(STEP,Math.abs(ty-pty)/speed);
        const roll: Projectile={...p,id:this.nextId++,snowRoll:true,rollHits:[],target:null,homing:false,
          x:ptx,y:pty,tx:ptx,ty,flight:{x:ptx,y:pty},elapsed:0,remaining:duration,duration,speed,
          fromHeight:1,toHeight:1,arc:0};
        this.rollSnowball(roll,roll);
        this.projectiles.push(roll);
        continue;
      }
      if (p.net) {
        if (target && !target.dash && target.kind === "troop") {
          this.shock(target,p.stun);
          if (target.air || target.groundedUntil !== undefined) {
            target.air=false;
            target.groundedUntil=Math.max(target.groundedUntil ?? 0,this.time+p.stun);
          }
        }
        continue;
      }
      if (p.fireVortex) {
        const { duration, radius, interval, attraction } = fireVortex;
        const damage = p.vortexDamage ?? this.heroStat(p.team, "wizard", effects.wizard.BaseDamage);
        // The impact below is the first hit. Start the next deadline one
        // full damage interval later, independently of the 50 ms pull clock.
        this.areas.push({
          id: this.nextId++, team: p.team, card: "tornado", x: ptx, y: pty,
          radius, duration, remaining: duration, fireVortex: true, ...tornadoClocks(this.rulesVersion),
          ...(this.rulesVersion >= WIND_RULES && {
            damageAt: interval,
            wind: { style: "wizard" as const, source: p.source, damage, towerDamage: damage, interval, attraction },
          }),
        });
        const inside = this.rulesVersion >= WIND_RULES ? distLt : distLe;
        for (const v of this.entities.slice()) if (v.team !== p.team && v.hp > 0 &&
            inside(v.x, v.y, ptx, pty, radius + v.radius)) this.hitFrom(p, v, damage);
      }
      if (this.cardEffects && p.evolved && style === "bomber") {
        const b = effects.bomber, d = Math.max(0.1,dist(p,{x:ptx,y:pty}));
        const step = b.ProjectileRange/1000, duration = step*60/b.Speed;
        for (let i=1;i<=b.SpawnChain;i++) {
          const x=ptx+(ptx-p.x)*step*i/d, y=pty+(pty-p.y)*step*i/d;
          if (x<0 || x>=18 || y<0 || y>=32) break;
          this.evolutionHit(p.team,{x,y},"bomber",p.damage,b.Radius/1000,(i-1)*duration,
            {x:x-(ptx-p.x)*step/d,y:y-(pty-p.y)*step/d,source:p.source,air:false,duration,remaining:duration,arc:1});
        }
      }
      if(p.evolved && style==="mortar") this.scaledSpawn("mortar","goblins",p.team,ptx,pty,true,
        this.cardEffects ? effects.mortar.SpawnCharacterDeployTime/1000 : 0.4, {boosted:p.mirrorBoost});
      if (this.cardEffects && p.evolved && style==="ice-spirit") {
        const ice = effects.ice;
        this.evolutionHit(p.team,{x:ptx,y:pty},"ice-spirit",p.damage,ice.Radius/1000,ice.HitSpeedOffset/1000,
          {source:p.source,stun:ice.BuffTime/1000,followBlast:p.target ?? undefined});
      } else if(p.evolved && style==="ice-spirit")
        for(const delay of [1.5,3]) this.evolutionHit(p.team,{x:ptx,y:pty},"ice-spirit",110,2,delay,{stun:1});
      if (p.splash > 0) {
        // A death-triggered spawn begins after this impact. Do not include
        // newborn troops in the same damage packet that killed their parent.
        const enemies = this.stepActive
          ? p.team === "blue"
            ? this.redEntities
            : this.blueEntities
          : this.entities;
        const snapshotCount = enemies.length;
        const bottleHit = style === "rage-bottle";
        const hasBurrow = !bottleHit && (!this.stepActive || this.stepHasBurrow);
        let kbPoint: Point | undefined;
        for (let i = 0; i < snapshotCount; i++) {
          const e = enemies[i];
          if (
            e.hp <= 0 ||
            (hasBurrow && this.isHidden(e)) ||
            (!this.stepActive && e.team === p.team) ||
            (e.air && !p.air) ||
            !distLt(e.x, e.y, ptx, pty, p.splash + e.radius)
          )
            continue;
          if (p.slow && p.style === "ice-wizard" && this.rulesVersion >= CUBE_RULES) {
            const wizard = this.findEntity(p.source);
            if (wizard?.hero === "ice-wizard" && wizard.hp > 0) this.markCold(wizard,e,p.slow);
          }
          this.hitFrom(p, e, splashDamage(p, e), false, bottleHit);
          if (e.hp <= 0) continue;
          if (p.stun && !e.dash) {
            e.stun = Math.max(e.stun, p.stun);
            this.interruptAttackForStun(e);
            resetMovement(e);
          }
          if(p.evolved && style==="giant-snowball" && e.kind==="troop") {
            e.x=ptx; e.y=clamp(pty+(p.team==="blue"?-3:3),0.8,31.2);
            this.shock(e,0.8);
            this.stepPositionsDirty=true;
          }
          if (p.slow) this.chill(e, p.slow);
          if (p.knockback) {
            kbPoint ??= { x: ptx, y: pty };
            this.knockback(e, kbPoint, p.knockback);
          }
        }
      } else {
        // Fixed-aim projectiles only need their target for direct damage.
        if (!p.homing) {
          const candidate = this.findEntity(p.target);
          if (
            candidate &&
            candidate.hp > 0 &&
            (!checkHidden || !this.isHidden(candidate))
          )
            target = candidate;
        }
        if (target) {
          if (this.cardEffects && p.evolved && style==="dart-goblin") {
            const clock = effects.poisonClock;
            if ((target.poisonEnd??0) <= this.time || target.poisonTeam !== p.team) {
              target.poisonAt = this.time + clock.SpawnInterval/1000;
              target.poisonStacks = 0;
            }
            target.poisonStacks = (target.poisonStacks ?? 0) + 1;
            target.poisonEnd = this.time + (target.kind==="tower" ? clock.CrownTowerDuration : clock.Duration)/1000;
            target.poisonTeam = p.team;
          } else if(p.evolved && style==="dart-goblin") {
            target.poisonStacks=Math.min(4,(target.poisonEnd??0)>this.time ? target.poisonStacks!+1 : 1);
            target.poisonAt=this.time+0.25;
            target.poisonEnd=this.time+3;
            target.poisonTeam=p.team;
          }
          if (style === "ram-rider" && target.kind === "troop")
            target.snaredUntil = this.time + mountedData.mounted["ram-rider"].snare;
          if (style === "mother-witch" && target.kind === "troop") target.cursedHogUntil = this.time + 5;
          if (style === "electro-spirit" || style === "electro-dragon") this.chainHit(p, target);
          else this.hitFrom(p, target, p.damage);
          if (style === "goblinstein-doctor") this.shock(target);
          if (target.card === "electro-giant") {
            const source = this.findEntity(p.source);
            if (source) this.reflectHit(target, source);
          }
        }
      }
      if (style === "rage-bottle") {
        this.landRage(p);
        continue;
      }
      if (p.style === "heal") this.healSpiritImpact(p, ptx, pty);
      this.emit(
        "hit",
        p.team,
        ptx,
        pty,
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
          undefined, { x: ptx, y: pty });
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
  private knockback(e: Entity, origin: Point | Entity, distance: number, pushAll = false, shot?: Projectile) {
    if (e.kind !== "troop" || (!pushAll && combatTraits(e, this.rulesVersion).ignoresKnockback)) return;
    if (this.mastery && e.team === "red" && distance > 0) {
      if (shot) this.mastery.knockback(shot);
      else if ("card" in origin) this.mastery.knockback(origin);
    }
    this.displace(e, origin, distance);
    this.cancelAttack(e);
    resetMovement(e);
  }
  private displace(e: Entity, origin: Point, distance: number) {
    if (e.banner || e.tunneling) return;
    const dx = e.x - origin.x,
      dy = e.y - origin.y,
      length = Math.hypot(dx, dy);
    const x = clamp(
      e.x + (length > 0.001 ? dx / length : 0) * distance,
      0.5,
      17.5,
    );
    const y = displacedY(e, x, e.y +
      (length > 0.001 ? dy / length : e.team === "blue" ? 1 : -1) * distance, this.rulesVersion);
    e.x = x;
    e.y = y;
    this.stepPositionsDirty = true;
  }
  private moveToward(e: Entity, target: Entity) {
    if (e.siege || (this.lesson && this.instruction?.hold)) return;
    let multiplier = e.snaredUntil && e.snaredUntil > this.time ? 0.3 : 1;
    if (e.normalInterval !== undefined) multiplier *= 1 + heroStats.surgeBuff.SpeedMultiplier / 100;
    if (e.spinTicks !== undefined) multiplier *= 1 + heroStats.spinMove.SpeedMultiplier / 100;
    else if (e.whirlwindPaidAt !== undefined && (this.tick-e.whirlwindPaidAt)*STEP*1000 >= heroStats.spinStart.delay)
      multiplier *= 1 + heroStats.spinCharge.SpeedMultiplier / 100;
    if (e.chain && !e.chain.visited.length) multiplier *= 1 + interaction.golden.speed / 100;
    if ((e.frenzyUntil ?? 0) > this.time) multiplier *=
      (this.cardEffects && e.hero === "berserker" ? effects.bear.SpeedMultiplier : evo.movement) / 100;
    if ((e.veilUntil ?? 0) > this.time) multiplier *= 1 + effects.veil.SpeedMultiplier/100;
    if ((e.windUntil ?? 0) > this.time) multiplier *= e.windFactor!;
    if ((e.emberUntil ?? 0) > this.time) multiplier *= 1 + effects.fire.SpeedMultiplier/100;
    if (this.cardEffects && e.hero === "wizard" && e.air) multiplier *= effects.wizard.SpeedMultiplier/100;
    if ((e.quakeUntil ?? 0) > this.time) multiplier *= 1 + interaction.earthquake / 100;
    if ((e.goblinCurseUntil ?? 0) > this.time) multiplier *= 1+fields.curse.slow/100;
    if (e.card === "archer-queen" && (e.invisibleUntil ?? 0) > this.time) multiplier *= this.cardEffects ? 1 + effects.queen.SpeedMultiplier/100 : 0.75;
    advanceMovement(e, target, this.rulesVersion, undefined, multiplier);
  }
  private separate() {
    const weighted = this.rulesVersion >= BODY_RULES;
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
      if (e.hp <= 0 || e.banner || e.tunneling || e.rerollStart !== undefined) continue;
      if (e.kind === "troop") {
        if (e.deploy > 0) continue;
        if (e.jumpGoal || e.hurlHeight !== undefined || e.warpLeg) continue;
        const isDashingBandit = hasBandit && e.card === "bandit" && !!e.dash;
        if (!e.air && !isDashingBandit) units[unitCount++] = e;
        // Rams need a clear path to their building even when a defender
        // stands directly in front of it. Spell knockback is independent.
        if (!isDashingBandit && e.card !== "battle-ram") {
          if (e.air) air[airCount++] = e;
          else ground[groundCount++] = e;
        }
      } else if (!hasBurrow || e.card !== "tesla" || !this.isHidden(e)) {
        if (buildingCount >= bldgX.length) {
          const cap = bldgX.length * 2 || 8;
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
        this.sepBldgTeam[buildingCount] = e.team;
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
    if (groundCount > 1) this.troopSeparation.resolve(ground, groundCount, nativeArmy, weighted);
    if (airCount > 1) this.troopSeparation.resolve(air, airCount, nativeArmy, weighted);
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
            // A straight approach behind a friendly building loses its entire
            // step to radial separation. Slide that blocked distance along the
            // rim instead. Break exact ties toward midfield on either lane.
            if (this.rulesVersion >= RIDER_AND_ABILITY_RULES &&
                this.sepBldgTeam[j] === unit.team && unit.move > 0 && unit.stun <= 0 &&
                (unit.team === "blue" ? dy > 0 : dy < 0) && Math.abs(dx) < ur &&
                canJumpRiver(unit.card, this.rulesVersion)) {
              const inward = bldgX[j] === 9 ? (unit.team === "blue" ? 1 : -1) : Math.sign(9 - bldgX[j]);
              const side = Math.sign(dx) || inward;
              const offset = dx + side * (min - d);
              ux = bldgX[j] + offset;
              uy = bldgY[j] + Math.sign(dy) * Math.sqrt(Math.max(0, min * min - offset * offset));
            } else {
              ux = bldgX[j] + (dx / d) * min;
              uy = bldgY[j] + (dy / d) * min;
            }
            moved = true;
          }
        }
      }
      if (uy > NORTH_BANK && uy < SOUTH_BANK && !canJumpRiver(unit.card, this.rulesVersion)) {
        const bridge = bridgeCenter(ux);
        const lo = bridge - BRIDGE_HALF_WIDTH;
        const hi = bridge + BRIDGE_HALF_WIDTH;
        const clampedX = ux < lo ? lo : ux > hi ? hi : ux;
        if (clampedX !== ux) {
          ux = clampedX;
          moved = true;
        }
      }
      if (moved) {
        // A building beside the edge can only push a body along the edge.
        unit.x = this.rulesVersion >= ARENA_EDGE_RULES ? clamp(ux, 0.5, 17.5) : ux;
        unit.y = this.rulesVersion >= ARENA_EDGE_RULES ? clamp(uy, 0.6, 31.4) : uy;
      }
    }
  }
  private championEffect(actor: Entity, damage: number) {
    if (this.rulesVersion >= CHAMPION_LEVEL_RULES) return this.releaseAmount(actor, damage);
    return this.rulesVersion >= LEVEL_EFFECT_RULES ? this.secondaryAmount(actor, damage) : damage;
  }

  // Older dashes and drill hits used only the deck level. Other ability
  // damage followed the separate secondary-effect rules above.
  private championDamage(actor: Entity, damage: number) {
    if (this.rulesVersion >= CHAMPION_LEVEL_RULES) return this.releaseAmount(actor, damage);
    return actor.levelSource ? this.scaled(actor.team,actor.levelSource,damage) : damage;
  }
  // The charge waits for a target. Reacquire after each landing, since targets
  // can die, move, cloak or become airborne while a dash is in progress.
  private acquireWhirlwind(e: Entity) {
    const radius = heroStats.spinRange.Radius / 1000;
    let nearest: Entity | undefined;
    let best = radius;
    for (const v of this.entities) {
      if (!v.active || v.dash || v.jumpGoal || v.air || !this.validTarget(e,v)) continue;
      const gap = dist(e,v);
      if (gap < best || (gap === best && (!nearest || v.id < nearest.id))) {
        best = gap;
        nearest = v;
      }
    }
    if (nearest && e.whirlwindPaidAt !== undefined) {
      this.cancelAttack(e);
      e.whirlwindPaidAt = undefined;
      e.spinTicks = e.spinStops = 0;
    }
    return nearest;
  }

  private tickWhirlwind(e: Entity) {
    const target = this.acquireWhirlwind(e);
    if (e.spinTicks === undefined) return false;
    const { spinClock, spinPulse, spinDamage, spinRecovery, spinChain, whirlwind } = heroStats;
    const ms = e.spinTicks * STEP * 1000 + 1e-6;
    if (ms >= spinClock.DefaultValue || e.spinStops! >= spinChain.ChainCount) {
      e.spinTicks = e.spinStops = undefined;
      e.target = null;
      e.castUntil = this.tick + Math.ceil(spinRecovery.SpawnTime / (STEP*1000));
      resetMovement(e);
      return true;
    }
    e.spinTicks++;
    if (Math.floor(ms / spinPulse.Interval) > Math.floor((ms-STEP*1000) / spinPulse.Interval)) {
      const limit = this.entities.length;
      for (let i=0; i<limit; i++) {
        const victim = this.entities[i];
        if (victim.team === e.team || victim.hp <= 0 || victim.air || victim.dash || victim.banner ||
            this.isHidden(victim) || dist(e,victim) > whirlwind.Radius/1000 + victim.radius) continue;
        const base = victim.kind === "tower" ? spinDamage.TowerDamage : spinDamage.BaseDamage;
        const damage = this.heroStat(e.team,"valkyrie",base);
        this.hitFrom(e,victim,damage);
        this.emit("hit",e.team,victim.x,victim.y,e.card,damage);
      }
      if (e.hp <= 0) return true;
    }
    if (target && target.hp > 0 && dist(e,target) > e.radius + target.radius + 0.05) {
      e.target = target.id;
      this.moveToward(e,target);
    } else {
      if (target && e.target === target.id) e.spinStops!++;
      e.target = null;
      resetMovement(e);
    }
    return true;
  }

  private tickChain(e:Entity) {
    const chain=e.chain!, cfg=interaction.golden;
    if(this.tick<chain.ready)return true;
    const eligible=(v:Entity)=>!v.air && !v.dash && !chain.visited.includes(v.id) && this.validTarget(e,v);
    let target=this.findEntity(chain.target);
    if(!target||!eligible(target)){
      const radius=(chain.visited.length?cfg.DashSecondaryRange:cfg.range)/1000;
      target=this.entities.filter(v=>eligible(v)&&dist(e,v)<=radius+v.radius)
        .sort((a,b)=>dist(e,a)-dist(e,b)||a.id-b.id)[0];
      if(!target){
        if(chain.visited.length)e.chain=undefined;
        chain.target=undefined;
        return false;
      }
      this.cancelAttack(e);
      chain.target=target.id;
      e.invincibleUntil=this.time+cfg.DashImmuneToDamageTime/1000;
    }
    e.target=target.id;
    const gap=Math.max(0,dist(e,target)-e.radius-target.radius);
    const travel=cfg.JumpSpeed/60*STEP;
    if(gap>0)this.displace(e,target,-Math.min(gap,travel));
    if(gap>travel+1e-8)return true;
    chain.visited.push(target.id);
    chain.target=undefined;
    chain.ready=this.tick+Math.ceil(cfg.DashLandingTime/(STEP*1000));
    const damage=this.championDamage(e, championStats.goldenDash);
    this.hitFrom(e,target,damage);
    this.emit("hit",e.team,target.x,target.y,e.card,damage);
    this.emitImpactAudio(e,damage);
    this.mastery?.creditBody(e, "HitAnythingWithCharge");
    if(target.hp>0)this.knockback(target,e,cfg.DashPushBack/1000);
    if(target.kind!=="troop"||chain.visited.length>=cfg.DashCount){
      e.chain=undefined;
      e.cooldown=cfg.DashLandingTime/1000;
    }
    return true;
  }

  // Resolve the hook or dash at contact after its windup and travel time.
  private stepApproach(e: Entity, target: Entity) {
    const hook = e.card === "fisherman";
    const leap = e.card === "mega-knight";
    const distance = dist(e, target);
    if(!hook&&!leap&&this.rulesVersion>=CHAIN_RULES){
      const cfg=interaction.boss;
      if(e.specialTarget!==target.id){
        if((e.bossNextDash??0)>this.time||distance<cfg.DashMinRange/1000||distance>cfg.DashMaxRange/1000)return false;
        e.specialTarget=target.id;
        e.invincibleUntil=this.time+cfg.DashImmuneToDamageTime/1000;
        resetMovement(e);
      }
      const travel=cfg.JumpSpeed/60*STEP;
      const gap=Math.max(0,distance-e.radius-target.radius);
      this.displace(e,target,-Math.min(gap,travel));
      if(gap>travel+1e-8)return true;
      e.specialTarget=undefined;
      e.bossNextDash=this.time+cfg.DashCooldown/1000;
      const damage=this.championDamage(e, championStats.bossDash);
      this.hitFrom(e,target,damage);
      this.emit("hit",e.team,target.x,target.y,e.card,damage);
      this.mastery?.creditBody(e, "HitAnythingWithCharge");
      e.cooldown=e.interval;
      return true;
    }
    if (e.specialTarget !== target.id) {
      if (distance < 3.5 || distance > (hook ? 7 : leap ? 5 : 6)) return false;
      e.specialTarget = target.id;
      e.specialAt = this.time + (hook ? 1.3 : leap ? 1.7 : 0.8);
      resetMovement(e);
    }
    if (this.time + 1e-8 < e.specialAt!) return true;
    e.specialTarget = undefined;
    const pull = hook && target.kind === "troop";
    this.displace(pull ? target : e, pull ? e : target, -Math.max(0, distance - e.radius - target.radius));
    if (pull) this.chill(target, 2.5);
    if (leap) this.extraBlast(e, 537, 2.2, 1);
    if (!hook && !leap) {
      this.mastery?.creditBody(e, "HitAnythingWithCharge");
      this.hitFrom(e, target, this.secondaryAmount(e,491));
    }
    e.cooldown = hook ? 0 : e.interval;
    return true;
  }

  private extraBlast(e: Entity, damage: number, radius: number, push = 0, air = false,
    options?: { towerDamage?: number; arrival?: boolean }) {
    const copied = e.mirrorBoost && this.rulesVersion >= MIRROR_LEVEL_RULES;
    let towerDamage = options?.towerDamage;
    if (towerDamage !== undefined) {
      if (copied && this.rulesVersion >= LEVEL_EFFECT_RULES)
        towerDamage = this.secondaryAmount(e, towerDamage);
      else if (e.levelSource) towerDamage = this.scaled(e.team, e.levelSource, towerDamage);
    }
    if (e.card === "little-prince" && this.rulesVersion >= CHAMPION_LEVEL_RULES)
      damage = this.releaseAmount(e, damage);
    else if (copied) damage = this.secondaryAmount(e,damage);
    else if (e.levelSource) damage = this.scaled(e.team,e.levelSource,damage);
    for (const v of this.entities) {
      if (v.hp <= 0 || v.team === e.team || (v.air && !air) || !distLe(e.x, e.y, v.x, v.y, radius + v.radius)) continue;
      if (e.card === "little-prince") this.mastery?.creditBody(e, "HitAnythingWithCharge");
      const dealt = v.kind === "tower" ? towerDamage ?? damage : damage;
      const hit = copied ? dealt : mirrorAmount(dealt, e.mirrorBoost);
      if (hit && options?.arrival) this.arrivalHit(e, v, hit);
      else if (hit) this.hitFrom(e, v, hit);
      if (push && v.hp > 0 && v.kind === "troop") this.knockback(v, e, push);
    }
    this.emit("hit", e.team, e.x, e.y, e.card, damage);
  }

  private dropSkeletons(e: Entity) {
    const b = effects.barrel;
    this.extraBlast(e,Math.floor(b.BaseDamage*2.56),b.Radius/1000,b.Pushback/1000);
    for (let i=0; i<b.Count; i++) {
      const a = 2*Math.PI*i/b.Count;
      this.spawnChild(e,"skeletons",clamp(e.x+b.SpawnRadius/1000*Math.cos(a),0.6,17.4),
        clamp(e.y+b.SpawnRadius/1000*Math.sin(a),0.8,31.2),true,0.5);
    }
  }

  private extraDeath(e: Entity) {
    const split = (id: CardId, count: number, radius: number, delay = 0.5) => {
      for (let i = 0; i < count; i++) {
        const angle = 2 * Math.PI * i / count;
        this.spawnChild(e, id, clamp(e.x + radius * Math.cos(angle), 0.6, 17.4),
          clamp(e.y + radius * Math.sin(angle), 0.8, 31.2), true, delay);
      }
    };
    switch (e.card) {
      case "goblin-cage": split("goblin-brawler", 1, 0); break;
      case "goblin-drill": split("goblins", 2, 0.5); break;
      case "goblin-giant": split("spear-goblins", 2, 0.5, 0.7); break;
      case "skeleton-barrel":
        if (this.cardEffects) { this.dropSkeletons(e); break; }
        this.extraBlast(e, 163, 2, 0.5);
        split("skeletons", 7, 1.48);
        break;
      case "suspicious-bush": split("bush-goblin", 2, 0.5); break;
      case "goblin-demolisher":
        if (this.cardEffects) {
          const d = effects.demolisher;
          this.extraBlast(e, Math.floor(d.Damage*2.56), d.Radius/1000, d.Pushback/1000, true);
        } else this.extraBlast(e, 404, 2.5);
        break;
      case "phoenix":
        if (this.cardEffects) {
          const d = effects.phoenix;
          this.extraBlast(e, Math.floor(d.Damage*2.56), d.Radius/1000, d.Pushback/1000, true);
        } else this.extraBlast(e, 163, 2, 0.5, true);
        split("phoenix-egg", 1, 0, 0);
        break;
      case "elixir-golem":
      case "elixir-golem2":
      case "elixir-golem4": {
        if (e.card !== "elixir-golem4") split(e.card === "elixir-golem" ? "elixir-golem2" : "elixir-golem4", 2, 0.75);
        const opponent = this.players[e.team === "blue" ? "red" : "blue"];
        if (!e.clone) opponent.elixir = Math.min(MAX_ELIXIR, opponent.elixir + (e.card === "elixir-golem" ? 1 : 0.5));
        break;
      }
    }
  }

  private hitFrom(source: HitSource, target:Entity, amount:number, decay=false, bypassHidden=false, bypassDash=false) {
    this.hurt(target,amount,decay,bypassHidden,bypassDash,source);
  }
  private hurt(e: Entity, amount: number, decay = false, bypassHidden = false, bypassDash = false, source?:HitSource) {
    if (e.tunneling || e.rerollStart !== undefined || e.banner || e.hp <= 0 || (!decay && ((!bypassHidden && this.isHidden(e)) || (!bypassDash && e.dash)))) return;
    if (!decay && (e.invincibleUntil??0)>this.time) return;
    if(!decay && amount>0 && e.veil) {
      e.veil=undefined;
      e.invincibleUntil=this.time+(this.cardEffects ? effects.veilLife.SpawnTime/1000 : 3);
      if (this.cardEffects) e.veilUntil = e.invisibleUntil = e.invincibleUntil;
      return;
    }
    if(e.evolved && !decay && amount>0 && e.card==="royal-hogs" && e.air) {
      this.landHog(e);
    }
    if (!decay && !e.pendingAttack && e.fortifyAt !== undefined && e.fortifyAt <= this.time)
      amount = Math.ceil(amount * (100 - evo.reduction) / 100);
    if (!decay && e.spinTicks !== undefined)
      amount = Math.ceil(amount * (100 - heroStats.spinDefense.DamageReduction) / 100);
    if (!decay && (e.protectedUntil ?? 0) > this.time) amount = Math.ceil(amount * 0.35);
    if (source && !decay && this.mastery) this.mastery.hit(e,amount,source,this.time);
    if (e.shield && !decay) {
      e.shield = Math.max(0, e.shield - amount);
      if (e.shield === 0) {
        if (this.rulesVersion >= HIT_RESPONSE_RULES) {
          // Any source can break the shield. Reset all attached beams once
          // at the transition, preserving pulse cadence and target locks.
          const enemies = this.stepActive
            ? e.team === "blue" ? this.redEntities : this.blueEntities
            : this.entities;
          for (const attacker of enemies) {
            const lock = attacker.inferno;
            if (lock?.target !== e.id) continue;
            lock.elapsed = 0;
            lock.stage = 0;
          }
        }
        this.emit("hit", e.team, e.x, e.y, e.card, 0, {
          effect: e.card === "guards" ? "shield:guards" : "shield:dark-prince",
        });
        if(e.evolved && e.card==="royal-recruits") {
          if (this.cardEffects) e.chargeDistance = 0;
          else { e.speed*=1.7; e.recruitCharge=true; }
        }
        if (e.evolved && e.card === "wizard")
          this.extraBlast(e, evo.burst, evo.burstRadius / 1000, evo.push / 1000, true);
        this.emitAudio("shield-lost", e.team, audioProfile(e), e.id,
          undefined, { x: e.x, y: e.y });
      }
      return;
    }
    e.hp -= amount;
    if (this.cardEffects && e.hero === "berserker" && (e.heroUntil ?? 0) > this.time)
      e.hp = Math.max(1, e.hp);
    if (e.heroAppearance === "magic-archer-decoy" && amount > 0 &&
        this.time - (e.decoyHitAt ?? -Infinity) >= heroStats.decoyReaction.TimeThreshold/1000)
      e.decoyHitAt = this.time;
    if (this.cardEffects && e.evolved && e.card === "skeleton-barrel" && !e.shots &&
        e.hp <= e.maxHp*effects.skeletonBarrel.HealthPercentages[0]/100) {
      e.shots = 1;
      this.dropSkeletons(e);
    } else if(!this.cardEffects && e.evolved && e.card==="skeleton-barrel" && !e.shots && e.hp<=e.maxHp/2) {
      e.shots=1;
      this.extraBlast(e,163,2,0.5);
      for(let i=0;i<7;i++) this.spawnChild(e,"skeletons",e.x+0.5*Math.cos(i),e.y+0.5*Math.sin(i),true,0.4);
    }
    if (e.card === "goblin-demolisher" && !e.rushing && e.hp > 0 && e.hp <= e.maxHp / 2) {
      this.cancelAttack(e);
      e.rushing = true;
      e.speed = 2;
      e.range = 0.5;
    }
    // MovingCannon changes data at 50%. Preserve identity, damage and incoming shots.
    if (e.card === "cannon-cart" && e.hp > 0 && e.hp <= e.maxHp / 2) {
      e.card = "broken-cannon";
      e.kind = "building";
      e.speed = 0;
      e.lifetime = this.cards[e.card].lifetime;
      resetMovement(e);
    }
    if (e.king) this.activateKing(e);
    if (e.hp > 0) return;
    e.hp = 0;
    this.markStepEntityDead(e);
    if (this.rulesVersion >= CUBE_RULES) {
      if (e.heroAppearance === "ice-wizard-snowman") {
        for (const v of this.entities) if (v.hp > 0 && v.cubeOwners?.includes(e.id)) {
          const owners = v.cubeOwners.filter(id=>id!==e.id);
          v.cubeOwners = owners.length ? owners : undefined;
          v.frozenBy = owners.at(-1);
          this.chill(v,heroStats.cubeSlow.SpawnTime/1000);
        }
      }
      if (source && typeof source !== "string" && "source" in source && source.style === "ice-wizard") {
        const wizard = this.findEntity(source.source);
        if (wizard && wizard.hp > 0 && wizard.cubeScanAt !== undefined) this.aimCube(wizard,e,true);
      }
      if (e.cubeScanAt !== undefined || e.cubeAim) {
        // Death re-resolves the target. Never deliver to a stale queued point.
        e.cubeAim = undefined;
        this.seekCube(e);
        if (e.cubeAim) {
          e.cubeScanAt = undefined;
          this.placeCube(e);
        }
      }
    }
    if (e.hurl && e.hurl.from === undefined) {
      const giant = this.findEntity(e.hurl.caster);
      if (giant && giant.hp > 0) giant.hurlPending = true;
    }
    if (e.hero && (e.whirlwindPaidAt !== undefined || e.hurlPending || e.cadetLaunch !== undefined || e.cubeScanAt !== undefined ||
        this.tick < (e.refundUntilTick ?? 0))) {
      const player = this.players[e.team];
      player.elixir = Math.min(MAX_ELIXIR, player.elixir + heroes[e.hero].cost);
      e.refundUntilTick = e.hurlPending = undefined;
      e.whirlwindPaidAt = undefined;
    }
    if (e.hero === "ice-golem") {
      for (const field of this.areas) if (field.storm?.owner === e.id) {
        field.x = e.x;
        field.y = e.y;
      }
    }
    if (e.cursedHogUntil && e.cursedHogUntil >= this.time)
      this.scaledSpawn("mother-witch","voodoo-hog", e.team === "blue" ? "red" : "blue", e.x, e.y, true, 0.5, { onDeath: true });
    if (e.kind === "troop") for (const king of this.entities)
      if (king.card === "skeleton-king" && king.hp > 0) king.souls = Math.min(championStats.soulLimit, (king.souls ?? 0) + 1);
    if (e.card === "rune-giant") {
      for (const ally of this.entities)
        if (ally.runeSource === e.id) ally.runeSource = ally.runeHits = undefined;
    }
    if (e.hero==="goblins" && e.bannerUntil===undefined &&
        !this.entities.some(other=>other.hero==="goblins" && other.hp>0 && other.bannerUntil===undefined &&
          other.bannerGroup===e.bannerGroup)) {
      const banner=this.spawnChild(e,"goblins",e.x,e.y,false,0);
      banner.hero="goblins";
      if (this.rulesVersion >= BANNER_RULES) {
        banner.banner = {};
        banner.kind = "building";
        banner.bannerUntil = this.time + heroStats.banner.window/1000;
        // The flag remains visible, but is absent from combat queries even on its first tick.
        this.excludeFromCombatIndex(banner);
      } else banner.bannerUntil=this.time+5;
      banner.hp=banner.maxHp=1000;
    }
    if (this.cardEffects && e.leader !== undefined && !e.spectral && !e.clone &&
        this.entities.some(v => v.id === e.leader && v.hp > 0)) {
      const ghost = this.spawnChild(e,"skeleton-army",e.x,e.y,false,0);
      ghost.evolved = ghost.spectral = true;
      ghost.leader = e.leader;
      ghost.hp = ghost.maxHp = effects.spectral.Hitpoints;
      ghost.speed = effects.spectral.Speed/60;
      ghost.invincibleUntil = ghost.invisibleUntil = 1e6;
    }
    if(e.witchId!==undefined) {
      const witch=this.findEntity(e.witchId);
      if (this.cardEffects && witch && witch.hp > 0) {
        this.queueHeal(witch, this.releaseAmount(witch, Math.floor(effects.witch.BaseHealing * 256 / 100)),
          effects.witch.ConstantFlightDuration / 1000);
      } else if(witch && witch.hp>0) {
        witch.hp=Math.min(witch.healingLimit!,witch.hp+153);
        witch.maxHp=Math.max(witch.maxHp,witch.hp);
      }
    }
    if(e.evolved) {
      if (this.cardEffects && e.card === "wall-breakers" && !e.connected) {
        const { brokenBarrel,runner } = effects;
        const damage = Math.floor(brokenBarrel.Damage*2.56);
        this.extraBlast(e,damage,brokenBarrel.Radius/1000,0,true,
          { towerDamage: nativeCrownAmount(damage,brokenBarrel.CrownTowerDamagePercent) });
        const unit = this.spawnChild(e,"wall-breakers",e.x,e.y,true,runner.DeployTime/1000);
        unit.runner = true;
        unit.hp = unit.maxHp = unit.clone ? 1 : this.effectAmount(e,runner.Hitpoints);
        unit.speed = runner.Speed/60;
      } else if(!this.cardEffects && e.card==="wall-breakers") {
        const runner=this.spawnChild(e,"wall-breakers",e.x,e.y,true,0.2);
        runner.hp=runner.maxHp=Math.floor(runner.hp/2);
        runner.speed*=1.3;
      }
      if (this.cardEffects && e.card === "princess") {
        const f = effects.princess;
        for (let ms=0; ms<f.LifeDuration; ms+=f.HitSpeed)
          this.evolutionHit(e.team,e,"ice-wizard",ms ? 0 : this.effectAmount(e,effects.frost.BaseDamage),
            f.Radius/1000,ms/1000,{source:e.id,slow:Math.min(f.BuffTime,f.LifeDuration-ms)/1000});
      } else if(e.card==="princess") for(let i=0;i<5;i++)
        this.evolutionHit(e.team,e,"ice-wizard",40,3,i*0.5,{slow:1});
      if(e.card==="lumberjack") {
        const ghost=this.spawnChild(e,"lumberjack",e.x,e.y,true,0.2);
        ghost.fadeAt=ghost.invisibleUntil=ghost.invincibleUntil=this.time+
          (this.cardEffects ? effects.ghostLife.SpawnTime/1000 : 6);
      }
    }
    if (e.captive !== undefined) {
      const prey = this.findEntity(e.captive);
      if (prey) prey.capturedBy = undefined;
    }
    if (this.cardEffects && e.heroQueen !== undefined) {
      for (const pos of effects.tombGuard)
        this.spawnChild(e,"skeletons",clamp(e.x + pos.RelativeX/2,0.6,17.4),
          clamp(e.y + (e.team === "blue" ? 1 : -1)*pos.RelativeY/2,0.8,31.2),true,pos.DeployTime/1000);
    }
    this.extraDeath(e);
    if (e.goblinCurseUntil && e.goblinCurseUntil >= this.time)
      this.scaledSpawn("goblin-curse","goblins", e.team === "blue" ? "red" : "blue", e.x, e.y, true, 0.5, { onDeath: true, boosted:e.curseBoost });
    this.cancelAudio(e);
    this.emitAudio("death", e.team, audioProfile(e), e.id);
    this.emit("death", e.team, e.x, e.y, e.card);
    if (this.rulesVersion >= PRODUCTION_RULES) {
      if (e.card === "elixir-collector") this.collect(e, collectorProfile().onDeath);
      const wave = e.kind === "tower" ? undefined : this.#metadata[e.card]?.summon;
      if (wave?.deathCount) {
        const count = wave.deathCount;
        const child = wave.child as CardId;
        if (e.card === "night-witch") this.emitAudio("death-spawn", e.team, e.card, e.id);
        for (let i = 0; i < count; i++) {
          const angle = (i * 360 / count + (wave.angle ?? 0)) * Math.PI / 180;
          const radius = wave.deathRadius ?? 0;
          this.spawnChild(e, child,
            clamp(e.x + Math.cos(angle) * radius, 0.6, 17.4),
            clamp(e.y + Math.sin(angle) * radius, 0.8, 31.2),
            e.card !== "night-witch", deploymentTime(child, this.rulesVersion));
        }
      }
    } else if (e.card === "tombstone")
      for (let i = 0; i < tombstone.deathSpawnCount; i++) {
        const angle = (i * Math.PI * 2) / tombstone.deathSpawnCount;
        this.scaledSpawn("tombstone","skeletons", e.team,
          clamp(e.x + Math.cos(angle) * tombstone.spawnRadius, 0.6, 17.4),
          clamp(e.y + Math.sin(angle) * tombstone.spawnRadius, 0.8, 31.2),
          true, 1);
      }
    const bomb = deathBombFor(e.card, this.rulesVersion);
    if (bomb) {
      // The tower drops the same stationary bomb sprite and deploy sound as Giant Skeleton.
      const falling = e.card === "balloon";
      const id = this.nextId++;
      this.projectiles.push({
        id, team: e.team, x: e.x, y: e.y, tx: e.x, ty: e.y, target: null,
        damage: this.rulesVersion >= MIRROR_LEVEL_RULES ? this.secondaryAmount(e,bomb.damage) : mirrorAmount(e.levelSource ? this.scaled(e.team,e.levelSource,bomb.damage) : bomb.damage, e.mirrorBoost), remaining: bomb.delay, duration: bomb.delay,
        splash: bomb.radius, air: bomb.air,
        style: falling ? "bomb" : "giant-skeleton-bomb", stun: 0, source: e.id,
        ...(!falling || this.rulesVersion >= 2 ? {
          flight: { x: e.x, y: e.y }, elapsed: 0,
          fromHeight: falling ? 3.8 : 0.2, toHeight: 0.2, arc: 0,
        } : {}),
        ...(bomb.knockback ? { knockback: bomb.knockback } : {}),
      });
      if (falling) this.audioProjectiles.set(id, "balloon");
      this.emitAudio("death-spawn", e.team, falling ? "balloon" : "giant-skeleton", e.id,
        undefined, falling ? undefined : { x: e.x, y: e.y });
    }
    if ((e.card === "ice-golem" && (e.heroAppearance !== "ice-wizard-snowman" ||
        this.rulesVersion < HERO_COMBAT_RULES)) || e.card === "golem" || e.card === "golemite") {
      const effects = deathEffects(this.rulesVersion);
      const blast = e.card === "ice-golem" ? undefined : effects.blasts[e.card];
      const { radius } = blast ?? effects.ice;
      const base = (blast ?? effects.ice).damage;
      const damage = this.rulesVersion >= MIRROR_LEVEL_RULES ? this.secondaryAmount(e,base) : mirrorAmount(e.levelSource ? this.scaled(e.team,e.levelSource,base) : base, e.mirrorBoost);
      if (!blast) {
        const { duration, slow } = effects.ice;
        this.areas.push({
          id: this.nextId++, team: e.team, card: "ice-golem", x: e.x, y: e.y,
          radius, duration, remaining: duration,
          ...(this.rulesVersion >= DEATH_RULES ? { slowDuration: slow } : {}),
        });
        this.emit("spell", e.team, e.x, e.y, "ice-golem", 0, { effect: "ice-golem-slow" });
      }
      // Snapshot victims before chained deaths can add new children.
      const count = this.entities.length;
      for (let i = 0; i < count; i++) {
        const victim = this.entities[i];
        if (victim.hp <= 0 || victim.team === e.team ||
            (blast && !blast.air && victim.air) ||
            !distLt(victim.x, victim.y, e.x, e.y, radius + victim.radius)) continue;
        this.hitFrom(e, victim, damage);
        if (victim.hp <= 0 || victim.dash) continue;
        if (blast) this.knockback(victim, e, blast.knockback);
        else this.chill(victim, effects.ice.slow);
      }
    }
    if (e.card === "golem" || e.card === "lava-hound") {
      const split = deathEffects(this.rulesVersion)[e.card];
      for (const offset of split.offsets) {
        this.spawnChild(e, split.card,
          clamp(e.x + offset.x, 0.6, 17.4), clamp(e.y + offset.y, 0.8, 31.2),
          true, split.deploy);
      }
    }
    if (e.card === "battle-ram" && !e.heroMount) {
      this.emitAudio("death-spawn", e.team, "battle-ram", e.id);
      const split = ramBreakup(this.rulesVersion);
      for (let i = 0; i < split.count; i++) {
        const side = i === 0 ? -1 : 1;
        const barbarian = this.spawnChild(
          e, "barbarians",
          clamp(e.x + side * split.radius, 0.6, 17.4),
          clamp(e.y, 0.8, 31.2), false, split.deploy,
        );
        if (this.cardEffects && e.evolved) barbarian.evolved = true;
      }
    }
    if (e.card === "lumberjack" && !e.fadeAt) {
      this.dropRage(e.team, e.x, e.y, e.id, e.mirrorBoost);
      this.emitAudio("death-spawn", e.team, "lumberjack", e.id);
    }
    if (e.card === "night-witch" && this.rulesVersion < PRODUCTION_RULES) {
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
      ...(this.levels ? {levels:{...this.levels}} : {}),
      ...(this.hero ? {hero:this.hero} : {}),
      ...(this.evolution ? {evolution:this.evolution} : {}),
      ...(this.opponentEvolution ? {opponentEvolution:this.opponentEvolution} : {}),
      ...(this.collectorSkin && { collectorSkin: true as const }),
      ...(this.lesson && { lesson:this.lesson }),
      ...(this.battlefield !== undefined && { battlefield: this.battlefield }),
      ...(this.towerLevel!==undefined?{towerLevel:this.towerLevel}:{}),
      ...(this.opponentTower?{opponentTower:this.opponentTower}:{}),
      ...(this.towerTroop ? {towerTroop:this.towerTroop} : {}),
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
