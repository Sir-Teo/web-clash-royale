import modeTitles from "./ui/apk-mode-titles.json";
import resultText from "./ui/apk-result-text.json";
import { lessons, lessonOptions } from "./game/training";
import {classicDeckName,classicEvolution,classicLabels,classicRotation,Draft,draftDescriptions,formats,type ClassicPool,type Format} from "./game/draft";
import { HERO_COMBAT_RULES, SURGE_RULES } from "./game/match-pacing";
import { playChestOpening } from "./ui/chest-opening";
import { levelComparison } from "./ui/level-comparison";
import type { UpgradeTarget } from "./game/collection";
import { bindProductionPreview, productionPreview } from "./ui/production-preview";
import { beamPreview } from "./ui/beam-preview";
import { championStatus, soulHint } from "./ui/champion-status";
import type { AbilityStatus } from "./ui/ability-status";
import { heroStatus } from "./ui/hero-status";
import { breakfastProgress } from "./game/breakfast";
import { abilityPreview } from "./ui/ability-preview";
import { windPreview } from "./ui/wind-preview";
import { collectionStats, upgradeStats, heroDetails, type CardForm } from "./ui/upgrade-stats";
import {deckLevels, levelAmount} from "./game/battle-levels";
import {heroes, heroStats, isHero, type Hero} from "./game/heroes";
import {evo, evolutions, isEvolution, type Evolution} from "./game/evolutions";
import { towerDetails } from "./ui/tower-status";
import {towers, type TowerTroop} from "./game/tower-troops";
import { masteryProgress } from "./game/mastery";
import { battleMastery } from "./ui/battle-mastery";
import {upgradeAvailable, towerChances, victoryCardInfo, type Inventory,type CosmeticSlot,type RewardStack,lessonRequirement,cosmetic,upgradeQuote,towerUpgradeInfo,shopDay,shopOffers,collectionTrack,collectionScore,maxLevelBonus,emptyInventory,cardCrystals,milestoneLabel,roadChest,milestones,upgradeInfo} from "./game/collection";
import { settleInventory, type InventoryAction, type ChestReceipt } from "./game/profile";
import {
  arenaAt,
  arenas,
  chestArt, chestGoldRange, unlockSeconds,
  chestName,
  chestTitle,
  chestSpeedUp, nextChestPriceChange, type ChestQuote,
  unlockRemaining,
  cycleLength,
  victoryCycle,
  goldCap,
  road,
  trophyCap,
} from "./game/progression";
import { abilities, abilityCharges, exceedsChampionLimit, isChampion, type Champion } from "./game/champions";
import { mirrorBoost } from "./game/mirror";
import { deckAverageCostLabel } from "./ui/deck-average-cost";
import "./ui/deck-elixir-curve.css";
import "./ui/daily-practice.css";
import "./ui/card-trial.css";
import "./ui/battle-controls.css";
import { exportFileName } from "./game/export-name";
import { NativeConnectionWarning } from "./ui/connection";
import { OfflineUpdates } from "./ui/offline-updates";
import { displayed, ModalFocus } from "./ui/modal-focus";
import { replayDeckUsage } from "./ui/replay-deck-usage";
import {
  studyChoices,
  studyDialog,
  studyMarkers,
  studyStops,
  type StudyMode,
} from "./ui/replay-study";
import { replayCardPlays } from "./ui/replay-card-plays";
import { dailyPractice, recordedDailyDate, dailyPracticeResults } from "./ui/daily-practice";
import { DeckEditHistory, copyDeckSelection } from "./ui/deck-edit-history";
import { collectionCards, cardRarities, cardTraits, emptyFilters, collectionArena, type CardFilters, type CardTrait } from "./ui/card-collection";
import type { CollectionKind, CollectionOrder } from "./ui/card-collection";
import { historyMatches, type HistoryQuery } from "./ui/battle-history";
import "./ui/fonts.css";
import "./style.css";
import "./ui/keyboard-deployment.css";
import {
  DEFAULT_KEYBOARD_TARGET,
  moveKeyboardTarget,
} from "./ui/keyboard-deployment";
import "./ui/match-details.css";
import "./ui/practice-opponents.css";
import "./ui/battle-history.css";
import "./ui/replay-files.css";
import "./ui/replay-controls.css";
import "./ui/deck-codes.css";
import "./ui/announcements.css";
import { NativeAnnouncements, battleClock } from "./ui/announcements";
import "./ui/rooms.css";
import "./ui/lobby.css";
import "./ui/ending.css";
import { crownSound, handSounds } from "./game/apk-audio";
import { NativeEnding } from "./ui/ending";
import { NativeEmotes, rewardEmotePreview } from "./ui/emotes";
import { isEmote, isRewardEmote } from "./game/emotes";
import { endResult } from "./ui/ending-data";
import { network, signalLink } from "./network/session";
import { applySnapshot } from "./network/perspective";
import { NativeIntro, INTRO_ACTION_TIME } from "./ui/intro";
import { canAfford, CURRENT_RULES, isMode, MODES } from "./game/match-pacing";
import { isHomeSpell } from "./game/placement-bounds";
import { NativeElixir, displayElixir, elixirMarkup } from "./ui/elixir";
import { NativeBattleHud } from "./ui/hud";
import "./ui/elixir.css";
import { NativeCards, nativeCardArt } from "./ui/cards";
import "./ui/cards.css";
import "./ui/dialogs.css";
import "./ui/deck-builder.css";
import { bindDeckDrag } from "./ui/deck-drag";
import {
  createElement,
  Crown,
  Bookmark,
  Undo2,
  Swords,
  Layers2,
  Copy,
  History,
  Coins,
  Volume2,
  VolumeX,
  Shield,
  Pencil,
  LockKeyhole,
  HardDriveDownload,
  Upload,
  ChevronDown,
  Settings2,
  ChevronRight,
  ShieldCheck,
  Smile,
  Pause,
  Play,
  ArrowUpRight,
  ScrollText,
  Droplet,
  Timer,
  ArrowRight,
  ArrowLeft,
  ArrowLeftRight,
  ExternalLink,
  X,
  Plus,
  Check,
  CalendarDays,
  Shuffle,
  RotateCcw,
  RotateCw,
  Target,
  CircleCheck,
  Heart,
  Scan,
  Crosshair,
  Users,
  Search,
  Equal,
  Music2,
  Maximize,
  Expand,
  MonitorX,
} from "lucide";
const icons = {
  crown: Crown,
  bookmark: Bookmark,
  "undo-2": Undo2,
  swords: Swords,
  "layers-2": Layers2,
  copy: Copy,
  history: History,
  coins: Coins,
  "volume-2": Volume2,
  "volume-x": VolumeX,
  shield: Shield,
  pencil: Pencil,
  "lock-keyhole": LockKeyhole,
  "hard-drive-download": HardDriveDownload,
  upload: Upload,
  "chevron-down": ChevronDown,
  "settings-2": Settings2,
  "chevron-right": ChevronRight,
  "shield-check": ShieldCheck,
  smile: Smile,
  pause: Pause,
  play: Play,
  "arrow-up-right": ArrowUpRight,
  "scroll-text": ScrollText,
  droplet: Droplet,
  timer: Timer,
  "arrow-right": ArrowRight,
  "arrow-left": ArrowLeft,
  "arrow-left-right": ArrowLeftRight,
  "external-link": ExternalLink,
  x: X,
  plus: Plus,
  check: Check,
  "calendar-days": CalendarDays,
  shuffle: Shuffle,
  "rotate-ccw": RotateCcw,
  "rotate-cw": RotateCw,
  target: Target,
  "circle-check": CircleCheck,
  heart: Heart,
  scan: Scan,
  crosshair: Crosshair,
  users: Users,
  search: Search,
  equal: Equal,
  "music-2": Music2,
  maximize: Maximize,
  expand: Expand,
  "monitor-x": MonitorX,
};
import { Arena } from "./render/arena";
import { setArtworkPaused } from "./render/texture";
import { PracticeRewind } from "./game/practice-rewind";
import { bindRewind, rewindControls } from "./ui/practice-rewind";
import {
  framePolicy,
  simulationBudget,
  MAX_TICKS_PER_FRAME,
} from "./render/frame-policy";
import { FramePacer } from "./render/quality";
import { SnapshotClock } from "./render/motion";
import {
  completeRecordedReplay,
  replayComplete,
} from "./game/replay-completion";
import { Battle, STEP } from "./game/battle-core";
type Think = (battle: Battle) => void;
let aiThink: Think | undefined;
let aiLoad: Promise<Think> | undefined;
function ensureAI(): Promise<Think> {
  if (aiThink) return Promise.resolve(aiThink);
  return (aiLoad ??= import("./game/ai")
    .then(({ thinkAI }) => {
      if (typeof thinkAI !== "function") throw new Error("Missing AI");
      return (aiThink = thinkAI);
    })
    .finally(() => {
      aiLoad = undefined;
    }));
}
import { ReplayTimeline } from "./replay-playback-core";
import { ReplaySeekQueue, replaySliderTick } from "./ui/replay-seek-queue";
import {
  continuedPracticeChoices,
  practiceDeckChoices,
  practiceOpponents,
  practiceRoster,
  swapPracticeDecks,
} from "./ui/practice-opponents";
import { latestPracticeRecord, practiceResults } from "./ui/practice-results";
import { replayView } from "./ui/replay-view";
import {
  buildReplayPlays,
  adjacentReplayPlay,
  type ReplayPlay,
} from "./ui/replay-plays";
import {
  SOLO_OPPONENTS,
  previousSoloOpponent,
  soloOpponent,
} from "./game/opponents";
import {
  recordedDecks, recordedCard, recordedTower,
  recordedPractice, recordedEvolution,
  restoreDeckSelection,
  useDeck,
  isActiveDeck,
  type PracticeOpponent,
  type PracticeSourceDeck,
} from "./game/match-decks";
import {
  decodeDeckCode,
  encodeDeckCode,
  encodeArenaDeckLink,
  encodeGameDeckLink,
  gameLinkProblem,
  MAX_DECK_CODE_BYTES,
} from "./game/deck-code";
import type { DeckSelection } from "./game/match-decks";
import type { Mode, Point, Replay } from "./game/battle-core";
import { CARDS, CARD_MAP, cardsForRules, PRESETS, cardArt } from "./game/cards";
import type { CardId } from "./game/cards";
import {
  loadProfile,
  repairTimers,
  readProfileUpdate,
  HISTORY_UPGRADE_COST,
  historyCapacity,
  expandHistory,
  PROFILE_STORAGE_KEY,
  CHEST_SLOTS,
  applySettingsDraft,
  saveProfile as persistProfile,
  saveBattleResult,
  saveEmotePreference,
  refreshProfileForDeckEdit,
  markTutorialSeen,
  claimSavedChest,
  saveSoundPreference,
  selectSavedDeck,
  storageAvailable,
  exportProgress,
  importProgress,
  MAX_BACKUP_BYTES,
} from "./game/profile";
import {
  exportReplayFile,
  replayFileName,
  readSharedReplay,
  MAX_REPLAY_BYTES,
  type SharedReplay,
} from "./game/replay-file";
import type { Profile, RecordEntry } from "./game/profile";
import { GameAudio } from "./game/audio";
import { matchAudioFiles } from "./game/match-audio";
import { NativeDeathAudio } from "./game/death-audio";
import { NativeCombatAudio } from "./game/combat-audio";
import { DeploymentFeedback } from "./ui/deployment-feedback";
import { setAttribute, setText } from "./ui/dom";

const $ = <T extends HTMLElement = HTMLElement>(s: string) =>
  document.querySelector<T>(s)!;
const iconMarkup = new Map<keyof typeof icons, string>();
function icon(name: keyof typeof icons) {
  const cached = iconMarkup.get(name);
  if (cached !== undefined) return cached;
  const [tag, attrs, children] = icons[name];
  const markup = createElement([
    tag,
    {
      ...attrs,
      "data-lucide": name,
      "stroke-width": 1.8,
      class: `lucide lucide-${name}`,
    },
    children,
  ]).outerHTML;
  iconMarkup.set(name, markup);
  return markup;
}
const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const fmt = new Intl.NumberFormat().format;
const clock = (seconds: number) =>
  `${Math.floor(Math.max(0, seconds) / 60)}:${Math.floor(
    Math.max(0, seconds) % 60,
  )
    .toString()
    .padStart(2, "0")}`;
const profile = loadProfile(),
  audio = new GameAudio();
repairTimers(profile);
function saveProfile(value: Profile) {
  persistProfile(value);
  network.updatePlayer({ name: value.name, deck: value.deck });
}
let battlePlayerName = profile.name;
const deathAudio = new NativeDeathAudio(audio);
const combatAudio = new NativeCombatAudio(audio);
const deploymentFeedback = new DeploymentFeedback();
audio.setVolumes(profile.soundVolume, profile.musicVolume);
audio.setEnabled(profile.sound);
audio.musicEnabled = profile.music;
document.addEventListener("pointerdown", (event) => {
  if (event.isTrusted && event.pointerType === "mouse") audio.unlock();
}, true);
document.addEventListener("pointerup", (event) => {
  if (event.isTrusted && event.pointerType !== "mouse") audio.unlock();
}, true);
document.addEventListener("keydown", (event) => {
  if (event.isTrusted) audio.unlock();
}, true);
document.addEventListener("click", (event) => {
  if (event.isTrusted) audio.unlock();
}, true);
let initialized = false;
let multiplayer = false;
let networkReplay: Replay | undefined;
let replayTimeline: ReplayTimeline | null = null;
let endingBattle: Battle | null = null;
let endingFrameTime = 0;
let roomError = "";
let connectionStatus = "";
let networkBattleCode = "";
let friendWaiting = false;
let opponentName = "Royal Trainer";
let practiceMatch: PracticeOpponent | null = null;
let practiceRewind: PracticeRewind | null = null;
let practiceOpponentIndex = 0;
let practiceOpponentSearch = "";
let practiceDeckChoice: string | null = null;
let practicePreviousDeck: PracticeSourceDeck | undefined;
let practiceSetupBack: { label: string; restore: () => void } | null = null;
let practiceMode: Mode = "training";
let repeatPracticeOpening = true;
let practiceSpeed = 1;
let arena: Arena;
let battle: Battle;
let screen: "lobby" | "battle" | "replay" = "lobby";
let mode: Mode = "classic";
let selected = -1;
let paused = false;
let fullscreenPending = false;
let graphicsAvailable = true;
let soundPaused = false;
let modalPausedBattle = false;
let speed = 1;
let accumulator = 0;
// Time a friendly battle has run past its latest snapshot.
const snapshotClock = new SnapshotClock();
let discardedSimulationSeconds = 0;
let frameTime = performance.now();
let frameHandle: number | undefined;
let frameAsleep = true;
let frameSuspended = false;
let lastRenderTime = frameTime;
const renderPacer = new FramePacer();
let renderedBattle: Battle | undefined;
let renderedTick = -1;
let renderedFrozen = false;
let lastFpsTime = frameTime;
let fpsFrames = 0;
let animationTime = 0;
let eventCursor = 0;
let resultShown = false;
let pendingResult: { battle: Battle; time: number; show: () => void } | null =
  null;
let replayData: Replay | null = null;
let replayRecord: RecordEntry | null = null;
let replayOwnerName: string | null = null;
let replayRecordedName: string | null = null;
let replayOpponentView = false;
let replayReturn: { restore: () => void; label: string } | null = null;
let replayPlays: ReplayPlay[] = [];
let studyMode: StudyMode = "off";
let studyFrames: Map<number, string> | null = null;
const replaySeeks = new ReplaySeekQueue((tick) => seekReplay(tick));
let replayScrubPointer: number | null = null;
let lastUi = 0;
let hover: Point | null = null;
let keyboardTarget: Point | null = null;
let keyboardAiming = false;
let modalKey = "";
let shopTimer: number | undefined;
let editSlot = -1;
let filter: CollectionKind = "all";
let search = "";
let collectionFilters = emptyFilters();
let collectionCost: number | "all" = "all";
let collectionOrder: CollectionOrder = "collection";
let deckCurveOpen = false;
let historyFiltersOpen = false;
const historyQuery: HistoryQuery = {
  search: "",
  result: "all",
  mode: "all",
  type: "all",
};
let historyReturn: {
  records: RecordEntry[];
  panel: number;
  list: number;
  focus: string;
  viewport: string;
} | null = null;
// Rows belong to their builder grid, including during a read-only inspection.
const collectionProgress = new WeakMap<HTMLElement, Pick<Profile, "inventory" | "gold" | "hero" | "evolution" | "useLevels">>();
function rememberCollectionProgress(grid: HTMLElement) {
  const { inventory, gold, hero, evolution, useLevels } = profile;
  collectionProgress.set(grid, { inventory, gold, hero, evolution, useLevels });
}
const collectionRows = new WeakMap<HTMLElement, Map<CardId, HTMLDivElement>>();
const deckEdits = new DeckEditHistory();
let deckEditNotice = "";
const deckPreviewConflictNotice = "Saved decks changed in another tab. Review the current selection before changing decks.";
let dragging = false;
let pointerDown = false;
let activePointerId: number | null = null;
let pointerStart = { x: 0, y: 0 };
let activeSlot = -1;
let toastTimer = 0;
let frameCount = 0;
let fps = 60;

const modeNames: Record<Mode, string> = {
  classic: "Classic 1v1",
  training: "Training camp",
  double: "Double elixir",
  triple: "Triple elixir",
  ramp: "Ramp Up",
  seven: "7× elixir",
};
// Setting src starts a request even if the native SVG hides the image in
// the same frame. Keep the fallback while artwork is pending or unavailable.
function formArt(id: CardId, version: number, form: CardForm) {
  return form ? `${import.meta.env.BASE_URL}assets/ui/cards/portrait-${form}-${id}.webp` : cardArt(id, version);
}
function cardPicture(id: CardId, version: number, alt: string, form: CardForm) {
  if (nativeCards.hasPortrait(id)) return nativeCardArt;
  return `<img src="${formArt(id, version, form)}" alt="${alt}" draggable="false"/>${nativeCardArt}`;
}
function updateFormPortrait(element: HTMLElement, id: CardId, form: CardForm, version: number) {
  element.dataset.cardForm = form;
  if (nativeCards.hasPortrait(id)) return;
  const fallback = element.querySelector("img");
  if (fallback) fallback.src = formArt(id, version, form);
}
function equippedForm(loadout: {hero?: Hero; evolution?: Evolution}, id: CardId): CardForm {
  return loadout.hero === id ? "hero" : loadout.evolution === id ? "evo" : "";
}
function trialForms(id: CardId, form: CardForm) {
  return {
    hero: form === "hero" && isHero(id) ? id : profile.hero === id ? undefined : profile.hero,
    evolution: form === "evo" && isEvolution(id) ? id : profile.evolution === id ? undefined : profile.evolution,
  };
}
function practiceForms(choice?: string, source?: PracticeSourceDeck) {
  if (choice === "previous" && source?.recordedEvolution)
    return { evolution: source.recordedEvolution, hero: undefined };
  return choice === "previous" && source?.category === "Card trial" && source.trialForms
    ? source.trialForms : profile;
}
// Replay hands are projected onto blue, but loadouts keep their original sides.
function viewedEvolution() {
  return screen === "replay" && replayData?.perspective === "red"
    ? battle.opponentEvolution : battle.evolution;
}
function evolutionLabel(badge: string) {
  return badge === "◆" ? ", Evolution ready" : ", Evolution " + badge;
}
function battleForm(id: CardId): CardForm {
  if (battle.hero === id && !(screen === "replay" && replayData?.perspective === "red")) return "hero";
  const form = viewedEvolution();
  return form === id && (battle.players.blue.evolutionCharge ?? 0) >= evo.cycles[form] ? "evo" : "";
}
function rankedLevel(id: CardId) {
  return profile.useLevels ? deckLevels([id], profile.inventory?.levels ?? {})[id] : undefined;
}
function cardLabel(id: CardId, version: number, form: CardForm, level?: number) {
  const c = cardsForRules(version)[id];
  const costLabel = id === "mirror" ? "variable elixir cost" : `${c.cost} elixir`;
  return `${c.name}, ${form === "hero" ? "Hero, " : form ? "Evolution, " : ""}${costLabel}${level ? ", level " + level : ""}`;
}
const cardHTML = (id: CardId, attrs = "", extra = "", version = CURRENT_RULES, form: CardForm = "", level?: number) => {
  const c = cardsForRules(version)[id];
  return `<button class="game-card ${c.rarity.toLowerCase()} ${extra}" data-native-card="${id}" data-card-level="${level ?? 11}" data-card-form="${form}" data-card-version="${version}" data-card-variant="${extra.includes("hand-card") ? "hand" : "deck"}" ${attrs} aria-label="${cardLabel(id, version, form, level)}"><span class="cost">${c.cost}</span>${cardPicture(id, version, c.name, form)}<span class="card-level">Level ${level ?? 11}</span><span class="card-name">${c.name}</span></button>`;
};

function modeIcon(id: keyof typeof modeTitles) {
  const rate = id === "double" ? 2 : id === "triple" ? 3 : id === "seven" ? 7 : 0;
  return `<span class="mode-art" aria-hidden="true"><svg viewBox="0 0 144 144"><image width="144" height="144" href="${import.meta.env.BASE_URL}assets/ui/lobby/mode-${rate ? "elixir" : id}.webp"/></svg>${rate ? `<b>${rate}x</b>` : ""}</span>`;
}

function lobbyIcon(key: "shop" | "cards" | "battle" | "upgrades" | "history" | "gold" | "gems" | "trophy" | "crown") {
  return `<svg class="lobby-icon" viewBox="0 0 144 144" aria-hidden="true"><image width="144" height="144" href="${import.meta.env.BASE_URL}assets/ui/lobby/${key}.webp"/></svg>`;
}

$("#app").innerHTML = `
 <div class="app-shell">
  <header class="topbar">
   <button class="player-card" data-settings aria-label="Edit profile">
    <span class="player-insignia">${icon("shield")}<span>1</span></span>
    <span class="player-details"><span class="player-name">${esc(profile.name)}</span><span class="player-score">${lobbyIcon("trophy")}<b id="trophies">${fmt(profile.trophies)}</b></span></span>
    ${icon("pencil")}
   </button>
   <a class="brand" href="#" aria-label="Clash Royale home"><span class="brand-shield">${icon("crown")}</span><span><b>CLASH <em>ROYALE</em></b><small>BROWSER ARENA</small></span></a>
   <nav class="primary-nav" aria-label="Main navigation">
    <button data-nav="shop" aria-haspopup="dialog">${lobbyIcon("shop")}<span>Shop</span></button>
    <button data-nav="cards" aria-label="Cards ${CARDS.length}" aria-haspopup="dialog">${lobbyIcon("cards")}<span>Cards</span></button>
    <button data-nav="battle" class="active" aria-current="page">${lobbyIcon("battle")}<span>Battle</span></button>
    <button data-nav="upgrades" aria-haspopup="dialog">${lobbyIcon("upgrades")}<span>Upgrades</span></button>
    <button data-nav="history" aria-haspopup="dialog">${lobbyIcon("history")}<span>Battle log</span></button>
   </nav>
   <div class="top-actions"><button class="gold-wallet" id="open-road" aria-haspopup="dialog" title="Trophy Road and rewards"><span class="wallet-balance">${lobbyIcon("gold")}<b id="gold">${fmt(profile.gold)}</b></span><span class="wallet-balance">${lobbyIcon("gems")}<b id="gems"></b></span></button><button class="icon-button sound-toggle" aria-label="Toggle sound effects" aria-keyshortcuts="m" title="Sound effects (M)">${icon(profile.sound ? "volume-2" : "volume-x")}</button></div>
  </header>
  <div class="workspace">
   <aside class="left-sidebar">
    <section class="journey panel">
     <div class="section-heading"><h3>Trophy Road</h3>${lobbyIcon("trophy")}</div>
     <div class="next-arena"></div>
     <div class="road-line"><span id="road-progress"></span><b>1</b><b>2</b></div>
     <div class="road-caption"><span>Goblin Stadium</span><b id="road-count">0 / 300</b></div>
    </section>
    <div class="local-save"><b></b><span></span></div>
    <button id="how-to-play" class="lobby-help"><img src="${import.meta.env.BASE_URL}assets/characters/knight.png" alt=""/><span>How to play</span>${icon("chevron-right")}</button>
   </aside>
   <main class="arena-panel">
    <div class="arena-heading"><div><span class="eyebrow">ARENA 1</span><button id="cancel-replay-seek" type="button" aria-label="Cancel replay jump" aria-describedby="seek-status" hidden><span id="seek-status" role="status"></span>${icon("x")}</button><div id="study-notice" role="status" aria-atomic="true"></div><h1>Goblin Stadium</h1></div><button class="mode-select" aria-haspopup="dialog" aria-labelledby="mode-label mode-name">${modeIcon("classic")}<span id="mode-label" class="sr-only">Battle mode:</span><span id="mode-name">Classic 1v1</span>${icon("chevron-down")}</button><button class="icon-button hidden" id="replay-side" aria-label="View opponent side" aria-pressed="false" aria-controls="arena-canvas" title="View opponent side">${icon("arrow-left-right")}</button><button class="icon-button" id="arena-settings" aria-label="Battle settings">${icon("settings-2")}</button></div>
    <div class="arena-stage" id="arena-stage"><div class="arena-vignette"></div><div class="arena-canvas" id="arena-canvas"></div><p class="keyboard-deployment-a11y" id="keyboard-deployment-instructions">Battle controls: keys 1 through 4 select a card. Arrow keys aim in half-tile steps. Hold Shift for two-tile steps. Enter deploys. Escape cancels a selection or pauses. Space pauses. M toggles sound effects. Question mark opens controls. Tab leaves the battlefield.</p><p class="keyboard-deployment-a11y" id="keyboard-deployment-status" role="status" aria-live="polite" aria-atomic="true"></p>
     <div class="arena-corner top-left"></div><div class="arena-corner bottom-right"></div>
     <div class="lobby-bottom">
      <div class="battle-button-wrap"><button id="battle-button" class="battle-button" aria-label="Battle">${icon("swords")}<span>Battle<small id="battle-form-note" hidden></small></span></button></div>
      <button id="friend-button" class="friend-button" aria-label="Play with a friend">${icon("users")}<span>Friendly <br/>battle</span></button>
     </div>
     <button class="arena-preview" aria-label="Show battlefield" aria-pressed="false" aria-controls="arena-canvas">
      <span class="stadium-tile">
       <span class="stadium-art"><svg viewBox="0 0 512 512" aria-hidden="true"><image href="${import.meta.env.BASE_URL}assets/ladder/arena1.png" width="512" height="512"/></svg></span>
       <span class="stadium-score">${lobbyIcon("trophy")}<b id="stadium-trophies"></b></span>
      </span>
      <span class="preview-icon">${icon("scan")}</span>
     </button>
     <div class="match-top hidden"><div class="competitor enemy"><span class="mini-shield red">${icon("shield")}</span><div><b>Royal Trainer</b><span>Training guild</span><div id="opponent-elixir" role="meter" aria-label="Opponent elixir" aria-valuemin="0" aria-valuemax="10" aria-valuenow="5"><strong>5</strong><i></i></div></div></div><div class="match-timer"><span id="phase-label">TIME LEFT</span><b id="match-clock">3:00</b></div><div id="connection-status" class="connection-status hidden" role="status"></div></div>
     <div class="match-crowns hidden"><div class="red">${icon("crown")}<b id="red-crowns">0</b></div><span>:</span><div class="blue"><b id="blue-crowns">0</b>${icon("crown")}</div></div>
     <div class="match-bottom hidden"><div class="competitor"><span class="mini-shield blue">${icon("shield")}</span><div><b class="player-name">${esc(profile.name)}</b><span>Browser kingdom</span></div></div><div id="champion-abilities" role="group" aria-label="Hero and Champion abilities"></div><div class="battle-tools"><button id="battle-sound-button" class="small-icon" aria-label="${profile.sound ? "Mute sound effects" : "Enable sound effects"}" aria-keyshortcuts="m" title="Sound effects (M)">${icon(profile.sound ? "volume-2" : "volume-x")}</button><button id="emote-button" class="small-icon" aria-label="King emotes">${icon("smile")}</button><button id="pause-button" class="small-icon" aria-label="Pause battle">${icon("pause")}</button></div></div>
    <div id="lesson-target" hidden aria-hidden="true"></div>
     <div class="battle-announcements hidden" id="battle-announcements" role="img" aria-label="Battle announcement"></div>
     <div class="battle-intro hidden" id="battle-intro" role="img" aria-label="Battle introduction"></div>
     <section class="battle-ending hidden" id="battle-ending" aria-label="Battle ended"></section>
     <div id="emote-layer"></div><div id="connection-warning"></div><p id="graphics-warning" class="graphics-warning" role="status" aria-live="polite" aria-atomic="true" hidden></p>
    </div>
    <div id="lobby-footer" class="chest-tray"><div class="chest-heading"><h3 id="chest-title" tabindex="-1">Victory chests</h3><b id="chest-count">0 / ${CHEST_SLOTS}</b></div><div class="chest-slots" id="chest-slots"></div></div>
    <div id="battle-tray" class="battle-tray hidden"><div class="hand-row"><div class="next-card"><span>NEXT</span><div class="next-card-picture" role="img" data-native-card="" data-card-variant="thumbnail"><img id="next-card-img" alt="Next card"/>${nativeCardArt}</div><div class="native-next-cost" data-native-card="" data-card-variant="cost"><b id="next-card-cost"></b>${nativeCardArt}</div></div><div class="hand" id="hand"></div></div><div class="elixir-row">${elixirMarkup}</div><div id="deploy-hint" class="deploy-hint hidden">Select a card to deploy</div><div class="tray-caption"><span id="hand-caption">Select a card, then tap your side of the arena</span><span><kbd>1</kbd>–<kbd>4</kbd> SELECT</span></div></div>
    <div class="replay-controls hidden" role="group" aria-label="Replay controls"><div class="replay-position"><button id="replay-study" aria-label="Replay study" aria-haspopup="dialog" aria-describedby="study-label replay-clock"><span id="replay-clock">0:00 / 0:00</span><b id="study-label">Study</b></button><div class="replay-timeline"><div id="study-markers" aria-hidden="true"></div><input id="replay-seek" aria-label="Replay timeline" aria-describedby="replay-timeline-help replay-keyboard-help" type="range" min="0" max="100" step="any" value="0"/></div></div><div class="replay-actions"><button id="replay-back" class="icon-button replay-jump" aria-label="Back 10 seconds" title="Back 10 seconds (Left arrow)">${icon("rotate-ccw")}<span>10</span></button><button id="replay-play" class="icon-button" aria-label="Pause replay">${icon("pause")}</button><button id="replay-forward" class="icon-button replay-jump" aria-label="Forward 10 seconds" title="Forward 10 seconds (Right arrow)">${icon("rotate-cw")}<span>10</span></button><button id="replay-speed" class="text-button" aria-label="Playback speed: 1×">1×</button><label class="text-button replay-plays" title="Jump to a recorded card play"><span aria-hidden="true">Plays</span><select id="replay-plays" aria-label="Card plays"><option value="">No recorded plays</option></select></label><button id="replay-exit" class="text-button">Exit</button></div><span id="replay-frame-feedback" class="sr-only" role="status" aria-live="polite" aria-atomic="true"></span><span id="replay-timeline-help" class="sr-only">On the timeline, arrow keys step one frame without changing playback state.</span><span id="replay-keyboard-help" class="sr-only">Outside controls: Left or Right arrow skips ten seconds; hold Shift for one-second steps. Home goes to the beginning and End to the end. Square brackets jump to the previous or next card play. Comma and Period step back or forward one frame and pause playback. Minus slows playback; Plus or Equals speeds it up. M toggles sound effects. Space pauses, resumes or restarts a completed replay. Question mark opens controls. Keys 1 through 4 inspect hand cards. Tab to a hand card and press Enter or Space to inspect its current stats.</span></div>
   </main>
   <aside class="right-sidebar"><section class="deck-panel panel"><div class="section-heading"><div><span class="eyebrow">YOUR WINNING EIGHT</span><h3>Battle deck</h3></div><span class="deck-number">01</span></div><div class="deck-tabs" id="deck-tabs" role="group" aria-label="Saved battle decks"></div><div class="deck-grid" id="deck-preview"></div><div class="deck-summary"><span><i class="tiny-drop"></i> Average elixir <b id="average-elixir">3.5</b></span><span>8 / 8</span></div><div class="deck-actions"><button id="edit-deck" class="secondary-button">${icon("layers-2")} Edit deck ${icon("arrow-up-right")}</button><button id="share-deck" class="secondary-button" aria-label="Share battle deck code">${icon("copy")} Share code</button></div></section>
   </aside>
  </div>
  <footer class="app-footer"><span><i></i> BUILT FOR THE BROWSER. MADE FOR THE CROWN.</span><button id="about-button">Independent fan project ${icon("external-link")}</button><span class="fps-label">WEB ARENA · v0.1</span></footer>
 </div><div id="modal-root"></div><div class="toast" id="toast" role="status"></div><div id="drag-card" class="drag-card hidden"></div>`;

const arenaPreview = $(".arena-preview");
arenaPreview.onclick = () => {
  const showing = arenaPreview.getAttribute("aria-pressed") === "true";
  arenaPreview.setAttribute("aria-pressed", String(!showing));
  if (!showing) refreshLobbyBattle();
  arena.requestFrame();
};
const replayTimelineEl = $(".replay-timeline");
const studyButton = $<HTMLButtonElement>("#replay-study");
const studyNotice = $("#study-notice");
const replaySeek = $<HTMLInputElement>("#replay-seek");
const cancelSeekButton = $<HTMLButtonElement>("#cancel-replay-seek");
let paintedReplayProgress = 0;
const artworkKey = "browser-royale.artwork";
const edgesKey = "browser-royale.edges";
function displayPreferences() {
  try {
    return {
      all: localStorage.getItem(artworkKey) === "all",
      smooth: localStorage.getItem(edgesKey) !== "off",
    };
  } catch {
    return { all: false, smooth: true };
  }
}
const startupDisplay = displayPreferences();
const deviceKey = "browser-royale.device";
function readDeviceSettings(): DeviceSettings {
  const defaults = { highFrameRate: !matchMedia("(pointer: coarse)").matches, haptics: false };
  try {
    const saved = JSON.parse(localStorage.getItem(deviceKey) ?? "null");
    return {
      highFrameRate: typeof saved?.highFrameRate === "boolean" ? saved.highFrameRate : defaults.highFrameRate,
      haptics: saved?.haptics === true,
    };
  } catch {
    return defaults;
  }
}
let device = readDeviceSettings();
const nativeCards = new NativeCards(wakeFrame, startupDisplay.all);
const updateHost = document.createElement("aside");
updateHost.className = "offline-update";
updateHost.setAttribute("role", "status");
updateHost.setAttribute("aria-label", "Game update");
document.body.append(updateHost);
const modalFocus = new ModalFocus(
  $("#modal-root"),
  [$(".app-shell"), updateHost],
  () => $("#battle-button"),
);
const offlineUpdates = new OfflineUpdates(
  updateHost,
  () => screen === "lobby" && !modalKey && !network.room,
  (busy) => {
    $("#app").inert = busy;
  },
);
const matchHud = new NativeBattleHud(
  $(".match-timer"),
  $(".match-crowns"),
  wakeFrame,
);
const hudCrownCounts = { blue: 0, red: 0 };
const crownCounts = () => {
  hudCrownCounts.blue = battle.players.blue.crowns;
  hudCrownCounts.red = battle.players.red.crowns;
  return hudCrownCounts;
};
const announcements = new NativeAnnouncements(
  $("#battle-announcements"),
  wakeFrame,
);
const intro = new NativeIntro($("#battle-intro"), wakeFrame);
const elixir = new NativeElixir($("#elixir-hud"), wakeFrame);
const ending = new NativeEnding($("#battle-ending"));
const connectionWarning = new NativeConnectionWarning($("#connection-warning"));
const emotes = new NativeEmotes(
  $("#emote-layer"),
  $("#emote-button") as HTMLButtonElement,
  profile.emotesMuted,
  wakeFrame,
);
emotes.onCue = (file, volume) => audio.play(file, volume);
emotes.onMute = (muted) => {
  saveEmotePreference(profile, muted);
  applyProfilePreferences();
  refreshProfile();
};
emotes.onSend = (kind) => {
  if (screen !== "battle" || paused || battle.winner || intro.clock.blocking)
    return false;
  if (multiplayer)
    return (
      network.connected &&
      network.send(
        isRewardEmote(kind) ? { type: "reward-emote", name: kind }
          : isEmote(kind) ? { type: "emote", kind }
          : { type: "quick-chat", phrase: kind },
      )
    );
  return emotes.show("blue", kind);
};
function playCrown(total: number) {
  if (graphicsAvailable && !document.hidden && total > 0)
    audio.play(crownSound(total, battle.rulesVersion), 0.35);
}
ending.onCrown = playCrown;
ending.onContinue = () => {
  if (pendingResult && arena.effectTime >= pendingResult.time) ending.skip();
};
function resetEnding() {
  deathAudio.reset();
  combatAudio.reset();
  connectionWarning.reset();
  emotes.reset();
  ending.reset();
  endingBattle = null;
}
function startEnding(hold = false) {
  if (endingBattle === battle || !battle.winner) return;
  emotes.reset();
  endingBattle = battle;
  endingFrameTime = arena.effectTime;
  const player =
    screen === "battle" ? battlePlayerName : (replayOwnerName ?? profile.name);
  ending.start(endResult(battle, player, opponentName), hold);
}
$(".match-timer").append($("#elixir-rate"));
announcements.onCue = (file, volume) => {
  if (graphicsAvailable) audio.play(file, volume);
};

function toast(message: string, announce = true) {
  $("#toast").setAttribute("aria-hidden", String(!announce));
  $("#toast").textContent = message;
  $("#toast").classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(
    () => $("#toast").classList.remove("visible"),
    3000,
  );
}
const graphicsWarningEl = $("#graphics-warning");
const battleButtonEl = $<HTMLButtonElement>("#battle-button");
const replaySideEl = $<HTMLButtonElement>("#replay-side");
const keyboardDeployStatusEl = $("#keyboard-deployment-status");
let modalRevision = 0;

let cardDetails: typeof import("./ui/card-details").cardDetails | undefined;

// Imports share the browser module cache. Only the latest request may open
// a dialog or start a match, even if another screen appeared in the meantime.
function loadForView<T>(promise: Promise<T>, label: string, open: (module: T) => void) {
  const request = ++modalRevision;
  const message = "Loading " + label + "…";
  let notice: number | undefined;
  const slow = window.setTimeout(() => {
    if (request !== modalRevision) return;
    toast(message);
    notice = toastTimer;
  }, 500);
  const clearLoading = () => {
    window.clearTimeout(slow);
    if (notice !== undefined && notice === toastTimer) {
      window.clearTimeout(notice);
      $("#toast").classList.remove("visible");
    }
  };
  void promise.then(
    (module) => {
      clearLoading();
      if (request === modalRevision) open(module);
    },
    () => {
      clearLoading();
      if (request === modalRevision)
        toast("Couldn’t load " + label + ". Check your connection and reload.");
    },
  );
}
let lastGfxAvail: boolean | null = null;
let lastGfxScreen = "";
let lastGfxModal = "";
let lastGfxModalRev = -1;
let lastGfxMulti: boolean | null = null;

function syncGraphicsStatus() {
  if (
    graphicsAvailable &&
    lastGfxAvail === graphicsAvailable &&
    lastGfxScreen === screen &&
    lastGfxModal === modalKey &&
    lastGfxModalRev === modalRevision &&
    lastGfxMulti === multiplayer
  )
    return;
  lastGfxAvail = graphicsAvailable;
  lastGfxScreen = screen;
  lastGfxModal = modalKey;
  lastGfxModalRev = modalRevision;
  lastGfxMulti = multiplayer;
  const warning = graphicsWarningEl;
  const resultOpen = modalKey === "result";
  const message =
    screen === "lobby"
      ? "Graphics interrupted. Waiting for the arena to recover. Reload if it does not recover."
      : screen === "replay"
        ? "Graphics interrupted. Replay paused until the arena recovers."
        : "Graphics interrupted. Battle paused while the arena recovers. Reload if it does not recover.";
  const hideWarning = graphicsAvailable || resultOpen;
  if (warning.hidden !== hideWarning) warning.hidden = hideWarning;
  if (warning.textContent !== message) warning.textContent = message;
  if (battleButtonEl.disabled !== !graphicsAvailable)
    battleButtonEl.disabled = !graphicsAvailable;
  if (replaySideEl.disabled !== !graphicsAvailable)
    replaySideEl.disabled = !graphicsAvailable;
  if (!modalKey && graphicsAvailable) return;
  const ready = document.querySelector<HTMLButtonElement>("#room-ready");
  if (ready && !graphicsAvailable && !ready.disabled) ready.disabled = true;
  const resume = document.querySelector<HTMLButtonElement>("#resume-button");
  const rewind = document.querySelector<HTMLFieldSetElement>(".practice-rewind");
  if (rewind) rewind.disabled = !graphicsAvailable;
  const restart = document.querySelector<HTMLButtonElement>("#restart-practice");
  if (restart && restart.disabled !== !graphicsAvailable)
    restart.disabled = !graphicsAvailable;
  if (resultOpen) {
    const notice = $("#result-graphics-note");
    if (notice.hidden !== graphicsAvailable) {
      notice.hidden = graphicsAvailable;
      setText(
        notice,
        graphicsAvailable
          ? ""
          : multiplayer
            ? "Graphics interrupted. Wait for the arena to recover before watching the replay."
            : "Graphics interrupted. Wait for the arena to recover before retrying or watching the replay.",
      );
      for (const control of multiplayer
        ? ["#watch-replay"]
        : ["#watch-replay", "#rematch"]) {
        const button = $(control);
        if (graphicsAvailable) {
          button.removeAttribute("aria-disabled");
          button.removeAttribute("aria-describedby");
        } else {
          setAttribute(button, "aria-disabled", "true");
          setAttribute(button, "aria-describedby", notice.id);
        }
      }
    }
  }
  if (resume) {
    if (resume.disabled !== !graphicsAvailable)
      resume.disabled = !graphicsAvailable;
    let note = document.querySelector<HTMLElement>("#graphics-pause-note");
    if (!graphicsAvailable && !note) {
      note = document.createElement("p");
      note.id = "graphics-pause-note";
      note.className = "room-note";
      note.setAttribute("role", "status");
      resume.after(note);
    }
    if (note) {
      const text = graphicsAvailable
        ? "Graphics restored. Resume when ready."
        : message;
      if (note.textContent !== text) note.textContent = text;
    }
  }
}
function modal(
  title: string,
  body: string,
  key = "generic",
  wide = false,
  opener?: HTMLElement,
) {
  if (
    !multiplayer &&
    !modalKey &&
    screen !== "lobby" &&
    !paused &&
    !battle.winner
  ) {
    paused = true;
    modalPausedBattle = true;
    audio.stopMusic();
    audio.stopEffects();
  }
  emotes.stopPreview();
  clearTimeout(shopTimer);
  modalKey = key;
  modalRevision++;
  const root = $("#modal-root");
  modalFocus.render(
    key,
    () => {
      root.innerHTML =
        `<div class="modal-backdrop"><section class="modal ${wide ? "wide" : ""}" data-view="${esc(key)}" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-heading"><div><span class="eyebrow"></span><h2 id="modal-title">${title}</h2></div><button class="icon-button close-modal" aria-label="Close dialog">${icon("x")}</button></div>${body}</section></div>`;
    },
    opener,
  );
  nativeCards.hydrate(root);
  $(".close-modal").addEventListener("click", dismissModal);
  const backdrop = $(".modal-backdrop");
  // A press in the panel and release outside can click their common ancestor.
  let start: { x: number; y: number } | null = null;
  backdrop.addEventListener("pointerdown", (e) => {
    start = e.target === backdrop && e.isPrimary && e.button === 0
      ? { x: e.clientX, y: e.clientY } : null;
  }, true);
  backdrop.addEventListener("pointercancel", () => { start = null; });
  backdrop.addEventListener("click", (e) => {
    const tap = start && Math.hypot(e.clientX - start.x, e.clientY - start.y) <= 10;
    start = null;
    if (e.target === backdrop && (tap || e.detail === 0)) dismissModal();
  });
  syncGraphicsStatus();
  wakeFrame();
}
function dismissModal() {
  const back = document.querySelector<HTMLButtonElement>("#modal-root [data-dismiss-back]");
  if (back) back.click();
  else closeModal();
}
function closeModal() {
  emotes.stopPreview();
  clearTimeout(shopTimer);
  modalRevision++;
  const revealDeck = screen === "lobby" && !!modalKey;
  const wasResult = modalKey === "result";
  const wasPause = modalKey === "pause";
  const wasChest = modalKey === "chest";
  modalKey = "";
  if (screen === "lobby") {
    practiceSetupBack = null;
    roadReturn = null;
    queueMicrotask(syncIdleProfile);
  }
  modalFocus.close();
  if (revealDeck) revealLobbyDeckControl(document.activeElement);
  if (wasChest)
    document.activeElement
      ?.closest(".chest-tray button, #chest-title")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  if (modalPausedBattle || wasPause) {
    modalPausedBattle = false;
    paused = false;
    accumulator = 0;
    if (
      graphicsAvailable &&
      screen !== "lobby" &&
      !battle.winner &&
      replayTimeline?.pendingTick === undefined
    )
      audio.startMusic(battle.time);
  }
  if (wasResult && screen === "battle" && battle.winner) {
    lobby();
    return;
  }
  if (screen === "battle" && !paused)
    arena.renderer.domElement.focus({ preventScroll: true });
  wakeFrame();
}
function revealLobbyDeckControl(target: Element | null) {
  if (!target?.matches(".deck-panel button")) return;
  const { top, bottom } = target.getBoundingClientRect();
  const nav = $(".primary-nav");
  const visibleBottom =
    getComputedStyle(nav).position === "fixed"
      ? nav.getBoundingClientRect().top
      : document.documentElement.clientHeight;
  if (top < 8 || bottom > visibleBottom - 8)
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
}
const modalViewport = () => `${window.innerWidth}x${window.innerHeight}`;

function returnToModal(opener: HTMLElement, nestedScroller?: HTMLElement) {
  const key = modalKey;
  const view = $("#modal-root").firstElementChild!;
  const panel = view.querySelector<HTMLElement>(".modal")!;
  nestedScroller ??= panel.querySelector<HTMLElement>(".recording-scroll, .battle-deck-scroll, .pause-scroll") ?? undefined;
  const scroll = panel.scrollTop;
  const nestedScroll = nestedScroller?.scrollTop ?? 0;
  const viewport = modalViewport();
  return () => {
    modalKey = key;
    modalRevision++;
    modalFocus.render(key, () => $("#modal-root").replaceChildren(view));
    nativeCards.hydrate(view);
    syncGraphicsStatus();
    panel.scrollTop = scroll;
    if (nestedScroller) nestedScroller.scrollTop = nestedScroll;
    opener.focus({ preventScroll: true });
    if (viewport !== modalViewport())
      opener.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
}
function refreshSaveStatus() {
  setText(
    $(".local-save b"),
    storageAvailable ? "YOUR PROGRESS, SAVED" : "SESSION ONLY",
  );
  setText(
    $(".local-save span"),
    storageAvailable ? "Stored on this browser" : "Export a backup in settings",
  );
  $(".local-save").classList.toggle("unsaved", !storageAvailable);
}
window.addEventListener("arena-storage-change", refreshSaveStatus);
const milestone = $(".next-arena");
const wallet = $("#open-road");
wallet.onclick = () => showRoad();

function inventoryResult(action: InventoryAction) {
  const receipt = settleInventory(profile, action);
  applyProfilePreferences();
  refreshProfile();
  if (receipt) audio.play("gold_chest_open_01");
  return receipt;
}

function applyInventoryAction(action: InventoryAction) {
  return inventoryResult(action)?.message ?? null;
}

function purchaseError() {
  return storageAvailable
    ? "Progress changed. Check the updated amounts."
    : "Could not save. No purchase was made.";
}

function spend(action: InventoryAction) {
  return applyInventoryAction(action) ?? purchaseError();
}

function collectionRewardReady() {
  const bag = profile.inventory;
  if (!bag) return false;
  const prize = collectionTrack[bag.collectionClaimed ?? 0];
  return !!prize && collectionScore(bag) >= prize.at;
}

function showLessons(receipt = "", backToPractice?: () => void, chest?: ChestReceipt) {
  const chests = profile.inventory?.lessonChests ?? [];
  const requirement = lessonRequirement(profile.inventory);
  const previous = profile.name;
  const knight = upgradeInfo(profile.inventory ?? emptyInventory(), "knight");
  const names = ["Defend the left lane", "Support your Giant", "Stop the Giant"];
  const current = requirement || chests.at(-1) ? chests.length - 1 : Math.min(chests.length, lessons.length - 1);
  const notice = receipt ? `<p role="status" tabindex="-1" class="road-receipt">${esc(receipt)}</p>` : "";
  modal("Training Camp", `<section class="road-details lessons">
    <div class="lesson-progress"><strong>${chests.length} / ${lessons.length} won</strong>
      <progress aria-label="Training battles won" max="${lessons.length}" value="${chests.length}"></progress></div>
    <p>Play highlighted cards on marked tiles. No trophies at stake.</p>
    ${lessons.map((stage, i) => {
      const done = i < chests.length;
      const locked = !done && (i > chests.length || !!requirement);
      const step = i === chests.length - 1 ? requirement : undefined;
      const { reward } = stage;
      const wooden = reward.seconds === 1;
      const gold = fmt(reward.min * reward.count) + (reward.max === reward.min ? "" : "–" + fmt(reward.max * reward.count));
      const collected = done && !chests[i];
      const action = step === "EnterName" ? `<form id="lesson-name-form">
        <label for="lesson-name">Choose your player name to continue</label>
        <input id="lesson-name" class="name-input" maxlength="18" required autocomplete="off" value="${esc(previous)}">
        <button class="primary-button" type="submit">Confirm name</button>
      </form>` : step === "FuseSpell" ? `<p>Upgrade a card to continue. Your starter Knight counts toward the upgrade.</p>
        <button class="secondary-button" id="lesson-upgrade" ${profile.gold < knight.cost || knight.gems ? "disabled" : 'data-payment="gold"'}>Upgrade Knight · ${knight.cost} gold</button>
        ${profile.gold < knight.cost ? "<p>Earn more gold on Trophy Road.</p>" : ""}` :
        chests[i] ? `<button class="primary-button" data-lesson-chest="${i+1}"></button>` : "";
      return `<section class="lesson" aria-labelledby="lesson-title-${i}" ${i === current && (!collected || step) ? 'aria-current="step"' : ""}>
        <h3 id="lesson-title-${i}">${i+1} · ${names[i]}${done ? icon("check") : locked ? icon("lock-keyhole") : ""}</h3>
        <div class="lesson-reward">
          <img width="40" height="40" alt="" src="${import.meta.env.BASE_URL}assets/chests/${chestArt(wooden ? "wooden" : "silver")}.png">
          <div><strong>${collected ? "Collected" : wooden ? "Wooden chest" : "Silver chest"}</strong>
          <small>${gold} gold · ${reward.count} cards</small></div>
          ${reward.cards.map(id => `<img class="lesson-drop" src="${cardArt(id as CardId)}" alt="${esc(CARD_MAP[id as CardId].name)}">`).join("")}
        </div>
        ${i === current && !action ? notice : ""}
        <div class="lesson-sequence">${stage.prompts.map(p=>`<img src="${cardArt(p.card)}" alt="${esc(CARD_MAP[p.card].name)}">`).join("")}
          <button data-lesson="${i+1}" aria-describedby="lesson-title-${i}" class="${done || locked ? "secondary" : "primary"}-button" ${locked?"disabled":""}>${done?"Replay lesson":locked?"Locked":"Battle"}</button></div>
        ${action ? `<div class="lesson-step" tabindex="-1">${i === current ? notice : ""}${action}</div>` : ""}
      </section>`;
    }).join("")}
    <button id="lesson-back" class="secondary-button" ${backToPractice ? "data-dismiss-back" : ""}>${backToPractice?"Back to practice":"Trophy Road"}</button>
  </section>`, "lessons", false, backToPractice ? $(".mode-select") : wallet);
  $("#lesson-back").onclick = backToPractice ?? (() => showRoad());
  if (requirement === "FuseSpell")
    $("#lesson-upgrade").onclick = () =>
      confirmCardUpgrade("knight", message => showLessons(message, backToPractice));
  if (requirement === "EnterName") {
    const input = $<HTMLInputElement>("#lesson-name");
    input.oninput = () => input.setCustomValidity("");
    $("#lesson-name-form").onsubmit = (event) => {
      event.preventDefault();
      if (!input.value.trim()) {
        input.setCustomValidity("Enter a player name.");
        input.reportValidity();
        return;
      }
      showLessons(spend({type:"lessonName", name:input.value, previous}), backToPractice);
    };
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-lesson]"))
    button.onclick = () => startBattle(false, null, undefined, Number(button.dataset.lesson));
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-lesson-chest]")) {
    const id = Number(button.dataset.lessonChest);
    const update = () => {
      if (!button.isConnected) return;
      const seconds = Math.ceil((chests[id-1] - Date.now())/1000);
      button.disabled = seconds > 0;
      const name = lessons[id-1].reward.seconds === 1 ? "wooden" : "silver";
      setText(button, seconds > 0 ? `Unlocks in ${unlockClock(seconds)}` : `Open ${name} chest`);
      if (seconds > 0) setTimeout(update, nextChestTick(chests[id-1], seconds, false));
    };
    update();
    button.onclick = () => {
      const result = inventoryResult({ type: "lessonChest", id });
      showLessons(result?.message ?? purchaseError(), backToPractice, result?.chest);
    };
  }
  if (chest) attachRewardReview($(".lesson .road-receipt"), chest);
  if (chests.length) {
    const lesson = document.querySelectorAll<HTMLElement>(".lesson")[current];
    const step = lesson.querySelector<HTMLElement>(".lesson-step");
    // Focus the name form's container so opening the camp doesn't summon a keyboard.
    const focus = lesson.querySelector<HTMLElement>(".road-receipt, #lesson-upgrade:enabled, [data-lesson-chest]:enabled") ??
      step ?? lesson.querySelector<HTMLElement>("[data-lesson]")!;
    focus.focus({preventScroll:true});
    const available = $(".modal").clientHeight - $(".modal-heading").offsetHeight - 12;
    (lesson.clientHeight <= available ? lesson : step ?? focus).scrollIntoView({block:"center"});
    focus.scrollIntoView({block:"nearest"});
  }
}

type RoadReward = (typeof milestones)[number];
const roadEntries = [
  ...milestones.map(reward => ({ at: reward.at, reward })),
  ...road.map(({ trophies, gold }) => ({ at: trophies, gold })),
].sort((a, b) => a.at - b.at);
const arenaRewards = arenas.map(arena =>
  roadEntries.filter(r => r.at >= arena.floor && r.at < arena.upper),
);

function roadRewardArt(reward: Pick<RoadReward, "kind">, key: string) {
  if (reward.kind === "skin")
    return `<img src="${import.meta.env.BASE_URL}assets/collection/${key}-preview.png" alt="">`;
  if (reward.kind === "banner")
    return `<img src="${import.meta.env.BASE_URL}assets/collection/${key}.webp" alt="">`;
  if (reward.kind === "gems") return lobbyIcon("gems");
  if (reward.kind === "card" || reward.kind === "shards")
    return `<img src="${cardArt(key as CardId)}" alt="">`;
  if (reward.kind === "wild") return `<img src="${wildArt(key)}" alt="">`;
  if (reward.kind === "emote") return `<span class="road-emote" aria-hidden="true" style="${esc(rewardEmotePreview(key))}"></span>`;
  const chest = roadChest(key);
  if (chest) return `<img src="${import.meta.env.BASE_URL}assets/chests/road-${chest.art}.webp" alt="">`;
  return icon("crown");
}

function roadShortcut(entry: (typeof roadEntries)[number]) {
  const reward = "reward" in entry ? entry.reward : undefined;
  const keys = reward ? [reward.key, reward.alt].filter(Boolean) : [];
  const label = "gold" in entry ? fmt(entry.gold) + " gold"
    : keys.map(key => milestoneLabel(entry.reward, key)).join(" or ");
  const remaining = fmt(entry.at - profile.trophies) + " more trophies";
  return `<button id="road-upcoming" aria-controls="road-track"
    aria-label="Next reward at ${fmt(entry.at)} trophies · ${esc(label)} · ${remaining}">
    <span class="road-preview-art">${reward ? keys.map(key => roadRewardArt(reward, key)).join("") : lobbyIcon("gold")}</span>
    <span>Next reward · ${fmt(entry.at)}<small>${remaining}</small></span>
    ${icon("chevron-down")}
  </button>`;
}

function showEmotePreview(button: HTMLElement, reward: RoadReward) {
  const { key, at } = reward;
  if (!isRewardEmote(key)) return;
  const restore = returnToModal(button);
  const owned = profile.inventory?.claimed.includes(at);
  // Reaching the threshold once unlocks a reward. Until then, count from today.
  const status = owned ? "Available in battle" : at > Math.max(profile.best, profile.trophies)
    ? `${fmt(at - profile.trophies)} more trophies to unlock` : "Ready to claim on Trophy Road";
  const muted = profile.emotesMuted || !profile.sound || profile.soundVolume === 0;
  modal(esc(key), `<section class="emote-preview">
    <strong>Emote · ${fmt(at)} trophies</strong>
    ${roadRewardArt(reward, key)}
    <p>${status}</p>
    ${muted ? `<small>${icon("volume-x")} ${profile.emotesMuted ? "Emotes muted" : "Sound off"}</small>` : ""}
    </section>
    <div class="card-detail-footer">
      <button class="secondary-button" id="emote-preview-back" data-dismiss-back>${icon("arrow-left")} Back</button>
      <button class="primary-button" id="emote-preview-play">Play</button>
    </div>`, "emote-preview");
  $("#emote-preview-back").onclick = () => {
    emotes.stopPreview();
    restore();
  };
  emotes.previewReward(key, $(".emote-preview .road-emote"), $<HTMLButtonElement>("#emote-preview-play"));
}

// Child windows can change balances and equipped cards. Rebuild the road
// from the current profile and keep only the navigation state across visits.
let roadReturn: { arena: number; control: string; scroll: number } | null = null;

function showRoad(receipt = "", selected = arenaAt(profile.trophies).number, claimedAt?: number, chest?: ChestReceipt) {
  if (screen !== "lobby") return;
  const returning = roadReturn;
  roadReturn = null;
  if (returning) selected = returning.arena;
  const arena = arenaAt(profile.trophies);
  const next = arenas[arena.number];
  const peak = Math.max(profile.trophies, profile.best);
  const bag = profile.inventory ?? emptyInventory();
  const claimed = new Set(bag.claimed);
  const upcoming = roadEntries.find(entry => entry.at > peak);
  const pending = milestones.filter(r => r.at <= peak && !claimed.has(r.at));
  const ready = new Map<number, number>();
  for (const r of pending) {
    const number = arenaAt(r.at).number;
    ready.set(number, (ready.get(number) ?? 0) + 1);
  }
  const cursor =
    profile.chestCursor ?? (profile.rankedWins ?? profile.wins) % cycleLength;
  const nextChest = chestName({ index: cursor, arena: arena.number, roll: 0 });
  modal(
    "Trophy Road",
    `<section class="road-details">
    <div class="road-overview">
      <img src="${import.meta.env.BASE_URL}assets/ladder/arena${arena.number}.png" alt="">
      <div><h3>Arena ${arena.number} · ${esc(arena.name)}</h3>
      <strong>${lobbyIcon("trophy")} ${fmt(profile.trophies)} · Best ${fmt(peak)}</strong>
      <progress aria-label="Arena progress" max="${arena.upper - arena.floor}" value="${Math.min(arena.upper, profile.trophies) - arena.floor}"></progress></div>
      <small>${next ? `${esc(next.name)} unlocks at ${fmt(next.floor)} trophies.` : `Trophy limit · ${fmt(trophyCap)}.`} Ranked losses stop at ${fmt(arena.demotion)} trophies.</small>
    </div>
    ${upcoming ? roadShortcut(upcoming) : ""}
    <div class="bag-balances"><b>${lobbyIcon("gold")} ${fmt(profile.gold)} gold</b><b>${lobbyIcon("gems")} ${fmt(bag.gems)} gems</b></div>
    ${receipt && !claimedAt ? `<p class="road-receipt" role="status">${esc(receipt)}</p>` : ""}
    <div class="road-actions road-jumps">
      <button class="secondary-button" id="road-current">Arena rewards</button>
      <button class="primary-button" id="road-ready" ${pending.length ? "" : "disabled"}>Ready to claim · ${pending.length}</button>
    </div>
    ${bag.bank ? `${bankAction("bank-claim")}<small>Includes mastery rewards and overflow. Wallet limit ${fmt(goldCap)}.</small>` : ""}
    <div class="road-actions">
    <button class="secondary-button" id="open-inventory">Card upgrades &amp; inventory${collectionRewardReady() ? " · Claim reward" : ""}</button>
    <button class="secondary-button" id="open-lessons">Training Camp · ${bag.lessonChests?.length ?? 0}/${lessons.length}</button>
    <button class="secondary-button" id="open-shop">Daily Deals</button>
    <button class="secondary-button" id="hero-picker">Hero · ${profile.hero ? CARD_MAP[profile.hero].name : "None"}</button>
    <button class="secondary-button" id="evolution-picker">Evolution · ${profile.evolution ? CARD_MAP[profile.evolution].name : "None"}</button>
    <button class="secondary-button" id="tower-picker">Tower troop · ${towers[profile.towerTroop??"princess"].name}</button>
    </div>
    <div class="road-browser">
      <div class="road-selector">
        <button class="secondary-button" id="road-prev" aria-label="Previous arena">${icon("arrow-left")}</button>
        <div class="road-picker">
          <span id="road-selected" aria-hidden="true"></span>${icon("chevron-down")}
          <select id="road-arena" aria-label="Browse arena rewards">${arenas.map(a =>
          `<option value="${a.number}">${a.number} · ${esc(a.name)}${ready.has(a.number) ? " (" + ready.get(a.number) + " ready)" : ""}</option>`).join("")}</select>
        </div>
        <button class="secondary-button" id="road-next" aria-label="Next arena">${icon("arrow-right")}</button>
      </div>
      <div id="road-track"></div>
    </div>
    <h3 class="road-chest"><img alt="" src="${import.meta.env.BASE_URL}assets/chests/${chestArt(nextChest)}.png">Next ranked win · ${chestTitle(nextChest).toLowerCase()}</h3>
    <p>${profile.chests.length === CHEST_SLOTS ? "Open a chest to free a slot. Your next chest waits while all slots are full." : "Open victory chests in the lobby for gold and cards."} Practice, training and friendly matches give no rewards.</p>
    <button id="road-done" class="primary-button">Done</button>
  </section>`,
    "road",
    false,
    wallet,
  );
  $("#road-done").onclick = closeModal;
  refreshWalletRewards();
  const picker = $<HTMLSelectElement>("#road-arena");
  const visit = (control: string, open: () => void) => {
    $(control).onclick = () => {
      roadReturn = { arena: Number(picker.value), control, scroll: $(".modal").scrollTop };
      open();
    };
  };
  visit("#open-lessons", () => showLessons());
  visit("#open-shop", () => showShop());
  visit("#open-inventory", () => showInventory());
  visit("#hero-picker", () => showForms("hero"));
  visit("#evolution-picker", () => showForms("evolution"));
  visit("#tower-picker", () => showTowers());
  if (bag.bank)
    $("#bank-claim").onclick = () => showRoad(spend({ type: "bank" }), Number(picker.value));
  const track = $("#road-track");
  const prev = $<HTMLButtonElement>("#road-prev");
  const later = $<HTMLButtonElement>("#road-next");
  const renderTrack = (number: number) => {
    const target = arenas[number - 1];
    picker.value = String(number);
    setText($("#road-selected"), `${number} · ${target.name}`);
    prev.disabled = number === 1;
    later.disabled = number === arenas.length;
    const previews = new Map<number, RoadReward>();
    const rows = arenaRewards[number - 1].map(entry => {
      const { at } = entry;
      const locked = at > peak;
      const done = claimed.has(at);
      const state = locked ? "locked" : "gold" in entry ? "automatic" : done ? "claimed" : "ready";
      const status = locked ? icon("lock-keyhole") + (entry === upcoming ? ` ${fmt(at - profile.trophies)} more trophies` : " Locked") : "gold" in entry ? "Automatic"
        : done ? icon("check") + (entry.reward.alt ? " Choice claimed" : " Claimed")
        : entry.reward.alt ? "Choose one" : "Claim";
      const chosen = bag.roadChoices?.[at];
      const message = claimedAt === at ? receipt : "";
      let prizes: string;
      if ("gold" in entry) {
        prizes = `<span>${lobbyIcon("gold")} ${fmt(entry.gold)} gold</span>`;
      } else {
        const { reward } = entry;
        const keys = chosen ? [chosen] : reward.alt ? [reward.key, reward.alt] : [reward.key];
        prizes = keys.map(key => {
          const name = esc(milestoneLabel(reward, key));
          const emote = reward.kind === "emote";
          if (emote || reward.kind === "card" || reward.kind === "shards") {
            previews.set(at, reward);
            const received = done && message && keys.length === 1;
            const extra = done && message && message !== milestoneLabel(reward, key) ? esc(message) : "";
            return `<div class="road-card${received ? " road-receipt" : ""}"${received ? ' tabindex="-1" role="status"' : ""}>
              <button class="offer-inspect" ${emote ? "data-road-emote" : "data-road-card"}="${esc(key)}" data-preview-at="${at}"
                aria-label="${emote ? "Preview" : "Inspect"} ${name}" aria-describedby="reward-${at}" aria-haspopup="dialog">
                <b>${roadRewardArt(reward, key)}<span aria-hidden="true">${emote ? "▶" : "i"}</span></b>${name}
              </button>
              ${state === "ready" ? `<button class="primary-button" data-claim="${at}" data-choice="${esc(key)}"
                aria-label="Claim ${name}" aria-describedby="reward-${at}">Claim</button>` : ""}
              ${received && extra ? `<small>${extra}</small>` : ""}
            </div>`;
          }
          const label = roadRewardArt(reward, key) + name;
          if (state === "ready")
            return `<button class="primary-button" data-claim="${at}" data-choice="${esc(key)}" aria-describedby="reward-${at}">${label}</button>`;
          if (done && message && keys.length === 1) {
            const summary = chest && chest.stacks.length > 1 ? chestSummary(chest) : message;
            const extra = summary === milestoneLabel(reward, key) ? "" : `<small>${esc(summary)}</small>`;
            return `<p tabindex="-1" class="road-receipt road-award" role="status">${label}${extra}</p>`;
          }
          return `<span>${label}</span>`;
        }).join("");
      }
      return `<li data-threshold="${at}" class="${state}"${entry === upcoming ? ' tabindex="-1" aria-current="step"' : ""}>
        <div id="reward-${at}"><strong>${lobbyIcon("trophy")} ${fmt(at)}</strong><small>${status}</small></div>
        <div class="road-prizes">${prizes}</div>
        ${message && (!done || ("reward" in entry && entry.reward.alt && !chosen)) ? `<p tabindex="-1" class="road-receipt" role="status">${esc(message)}</p>` : ""}
      </li>`;
    });
    track.innerHTML = `<div class="road-destination" role="status">
      <img alt="" src="${import.meta.env.BASE_URL}assets/ladder/arena${number}.png">
      <div><h3>${esc(target.name)}</h3><strong>${fmt(target.floor)} – ${fmt(target.upper)} trophies</strong>
      <small>${peak < target.floor ? fmt(target.floor - profile.trophies) + " more to unlock" : number === arena.number ? "Current arena" : "Unlocked"} · ${ready.get(number) ?? 0} ready</small></div>
      </div><ol>${rows.join("")}</ol>`;
    const award = track.querySelector<HTMLElement>(".road-award");
    if (chest && award) attachRewardReview(award, chest);
    for (const button of track.querySelectorAll<HTMLButtonElement>("[data-road-emote]")) {
      button.onclick = () => showEmotePreview(button, previews.get(Number(button.dataset.previewAt))!);
    }
    for (const button of track.querySelectorAll<HTMLButtonElement>("[data-road-card]")) {
      button.onclick = () => {
        const id = button.dataset.roadCard as CardId;
        const reward = previews.get(Number(button.dataset.previewAt))!;
        const restore = returnToModal(button);
        const back = () => {
          const saved = readProfileUpdate(profile);
          if (!saved) return restore();
          Object.assign(profile, saved);
          applyProfilePreferences();
          refreshProfile();
          showRoad("", number);
          const row = $(`[data-threshold="${reward.at}"]`);
          reveal(row.querySelector<HTMLElement>(`[data-road-card="${id}"]`) ?? row.querySelector<HTMLElement>("[data-road-card]")!);
        };
        showCard(id, back, "Back to Trophy Road", {
          form: reward.kind === "shards" ? "evo" : equippedForm(profile, id),
          level: rankedLevel(id),
          afterRender: () => {
            $("#card-back").setAttribute("data-dismiss-back", "");
            $(".card-detail").insertAdjacentHTML("afterend", roadCardPreview(reward, id, claimed.has(reward.at)));
          },
        });
      };
    }
    for (const button of track.querySelectorAll<HTMLButtonElement>("[data-claim]")) {
      button.onclick = () => {
        const at = Number(button.dataset.claim);
        const result = inventoryResult({ type: "claim", at, choice: button.dataset.choice! });
        showRoad(result?.message ?? purchaseError(), number, at, result?.chest);
      };
    }
  };
  const reveal = (element: HTMLElement) => {
    element.focus({ preventScroll: true });
    const row = element.closest<HTMLElement>("[data-threshold]");
    (row ?? element).scrollIntoView({ block: "center" });
    element.scrollIntoView({ block: "nearest" });
  };
  const browse = (number: number, control: HTMLButtonElement | HTMLSelectElement) => {
    renderTrack(number);
    const focus = control.disabled ? picker : control;
    focus.focus({ preventScroll: true });
    $(".road-browser").scrollIntoView({ block: "start" });
  };
  picker.onchange = () => browse(Number(picker.value), picker);
  prev.onclick = () => browse(Number(picker.value) - 1, prev);
  later.onclick = () => browse(Number(picker.value) + 1, later);
  $("#road-current").onclick = () => browse(arena.number, picker);
  if (upcoming) $("#road-upcoming").onclick = () => {
    renderTrack(arenaAt(upcoming.at).number);
    reveal($(`[data-threshold="${upcoming.at}"]`));
  };
  if (pending.length) $("#road-ready").onclick = () => {
    renderTrack(arenaAt(pending[0].at).number);
    reveal($("[data-claim]"));
  };
  renderTrack(selected);
  if (claimedAt) reveal($(".road-receipt"));
  else if (returning) {
    const control = $(returning.control);
    $(".modal").scrollTop = returning.scroll;
    control.focus({ preventScroll: true });
    control.scrollIntoView({ block: "nearest" });
    if (receipt) toast(receipt);
  }
}

function abilityIcon(id: CardId) {
  return `<img class="ability-icon" src="${import.meta.env.BASE_URL}assets/ui/abilities/${id}.png" alt="" draggable="false">`;
}

function wireCardSearch(
  selector: string,
  entries: string,
  names: (node: HTMLElement) => string[],
  initial = "",
  subset?: (row: HTMLElement) => boolean,
  emptyMessage = () => "No upgrades available without gems.",
) {
  const input = $<HTMLInputElement>(selector);
  const panel = input.closest(".road-details")!;
  const jump = document.createElement("button");
  jump.className = "icon-button jump-to-search";
  jump.setAttribute("aria-label", "Jump to search");
  jump.setAttribute("aria-controls", input.id);
  jump.innerHTML = icon("search");
  jump.onclick = () => {
    input.focus({ preventScroll: true });
    input.scrollIntoView({ block: "start" });
    input.select();
  };
  $(".close-modal").before(jump);
  const normalize = (s: string) => s.toLowerCase().replace(/[\s.·’'\-]+/g,"");
  const rows = Array.from(panel.querySelectorAll<HTMLElement>(entries), node => ({
    row: node.closest<HTMLElement>(".upgrade-entry")!,
    keys: names(node).map(normalize),
  }));
  const status = document.createElement("p");
  status.className = "search-status";
  status.setAttribute("role","status");
  (panel.querySelector(".upgrade-filters, .form-filters") ?? input).after(status);
  let previous: string | undefined;
  const filter = (force = false) => {
    const query = normalize(input.value);
    if (!force && query === previous) return;
    previous = query;
    let count = 0;
    for (const {row,keys} of rows) {
      const match = (!subset || subset(row)) && (!query || keys.some(key=>key.includes(query)));
      if (match) count++;
      if (row.hidden === match) row.hidden = !match;
    }
    const filtering = !!query || count !== rows.length;
    panel.classList.toggle("filtering", filtering);
    status.textContent = !filtering ? "" : count ? count+" of "+rows.length+" cards"
      : query ? "No cards found. Try a different search." : emptyMessage();
  };
  input.value = initial;
  input.oninput = () => filter();
  if (initial || subset) filter();
  return { input, refresh: () => filter(true) };
}

function inspectForm(id: CardId, form: "hero" | "evo", portrait: HTMLElement, label: string, refresh: () => void) {
  const restore = returnToModal(portrait);
  const { hero, evolution, inventory, deck } = profile;
  const back = () => {
    const changed = refreshProfileForDeckEdit(profile);
    if (changed !== "none") {
      applyProfilePreferences();
      refreshProfile();
    }
    if (changed !== "none" || profile.hero !== hero || profile.evolution !== evolution ||
        profile.inventory !== inventory || deck !== profile.deck) refresh();
    else restore();
  };
  showCard(id, back, label, {
    form,
    level: rankedLevel(id),
    compareForms: true,
    afterRender: () => $("#card-back").setAttribute("data-dismiss-back", ""),
  });
}

function showForms(
  kind: "hero" | "evolution",
  backToBuilder?: () => void,
  notice = "",
  view?: { query: string; filter: string; origin: CardId; help: boolean },
) {
  const hero = kind === "hero";
  const title = hero ? "Heroes" : "Evolutions";
  const prompt = hero ? "Find a Hero or ability" : "Find an Evolution";
  const equipped = profile[kind];
  const other = hero ? profile.evolution : profile.hero;
  const cards: (Hero | Evolution)[] = hero ? Object.keys(heroes) as Hero[] : [...evolutions];
  const inDeck = (id: CardId) => profile.deck.includes(id);
  const shards = (id: CardId) => profile.inventory?.shards[id] ?? 0;
  const priority = (id: CardId) => id === equipped ? 2 : Number(inDeck(id));
  cards.sort((a, b) => priority(b) - priority(a));
  const filters = [
    { key: "all", label: "All", matches: () => true },
    { key: "deck", label: "My deck", matches: inDeck },
    ...(hero ? [] : [{ key: "ranked", label: "Ranked", matches: (id: CardId) => shards(id) >= 6 }]),
  ];
  const activeFilter = view?.filter ?? "all";
  const entries = cards.map(id => {
    const name = esc(CARD_MAP[id].name);
    const selected = equipped === id;
    const ability = hero && isHero(id) ? heroes[id] : null;
    const cycles = !hero && isEvolution(id) ? evo.cycles[id] : 0;
    const description = ability ? ability.description : isEvolution(id) ? evo.descriptions[id] : "";
    const conflict = other === id ? `Removes this card’s ${hero ? "Evolution" : "Hero"}.` : "";
    const displaced = equipped && !selected ? `Replaces ${CARD_MAP[equipped].name}.` : "";
    const warning = [displaced, conflict].filter(Boolean).join(" ");
    return `<div class="upgrade-entry form-entry${selected ? " equipped" : ""}" data-form-card="${id}">
      <button class="offer-inspect" data-inspect-form="${id}" aria-haspopup="dialog"
        aria-label="Inspect ${name} ${hero ? "Hero" : "Evolution"}">
        <img alt="" src="${formArt(id, CURRENT_RULES, hero ? "hero" : "evo")}"><span aria-hidden="true">i</span>
      </button>
      <div><strong>${name} · ${ability ? CARD_MAP[id].cost + " elixir" : cycles + (cycles === 1 ? " cycle" : " cycles")}</strong>
        <small>${selected ? "Equipped · " : ""}${inDeck(id) ? "In deck" : "Outside deck"}</small>
        ${ability ? `<small class="hero-skill">${abilityIcon(id)}${esc(ability.name)} · ${ability.cost} elixir</small>`
          : `<small>${shards(id) >= 6 ? "Ranked unlocked" : shards(id) + "/6 shards"}</small>
          <progress aria-label="${name} Evolution shards" value="${Math.min(6, shards(id))}" max="6"></progress>`}
      </div>
      <p>${esc(description)}</p>
      ${warning ? `<small class="form-conflict" id="conflict-${id}">${esc(warning)}</small>` : ""}
      <div class="form-actions">
        <button class="secondary-button" data-form-trial="${id}" aria-label="Try ${name} ${hero ? "Hero" : "Evolution"} in practice">Try in practice</button>
        <button class="${selected ? "secondary-button" : "primary-button"}" data-${kind}="${id}" ${warning ? `aria-describedby="conflict-${id}"` : ""}>${selected ? "Remove" : "Equip " + name}</button>
      </div>
    </div>`;
  });
  modal(title, `<section class="road-details form-picker">
    <div class="form-summary"><span>${equipped ? "Equipped · " + esc(CARD_MAP[equipped].name) : "None equipped"}</span>
      <button class="secondary-button" id="${kind}-back" ${backToBuilder ? "data-dismiss-back" : ""}>${backToBuilder ? "Back to deck" : "Trophy Road"}</button></div>
    ${notice ? `<p class="road-receipt" role="status">${esc(notice)}</p>` : ""}
    <input type="search" class="name-input" id="form-search" placeholder="${prompt}" aria-label="${prompt}">
    <div class="form-filters" role="group" aria-label="Filter ${title}">${filters.map(filter =>
      `<button class="secondary-button" data-form-filter="${filter.key}" aria-pressed="${filter.key === activeFilter}">${filter.label}</button>`
    ).join("")}</div>
    <details class="form-help" ${view?.help ? "open" : ""}><summary>How ${title} work</summary>
      <p>${hero ? "Equip one Hero and include its base card in your solo deck. Tap the ability beside the battle controls after deployment." : "Equip one Evolution and include its base card in your deck. Six shards unlock ranked play. Training and open practice need no shards."} A card can have only one form. Daily and friendly battles use base cards. Trials leave your saved deck unchanged.</p>
    </details>
    ${entries.join("")}
  </section>`, hero ? "heroes" : "evolutions", false, wallet);
  let active = filters.find(f => f.key === activeFilter)!;
  const search = wireCardSearch("#form-search", "[data-form-card]", row => {
    const id = row.dataset.formCard as CardId;
    return hero && isHero(id) ? [CARD_MAP[id].name, heroes[id].name] : [CARD_MAP[id].name];
  }, view?.query, row => active.matches(row.dataset.formCard as CardId),
    () => active.key === "ranked" ? "No ranked Evolutions yet. Collect six shards for one card." : "No matching cards in your active deck.");
  const buttons = document.querySelectorAll<HTMLButtonElement>("[data-form-filter]");
  buttons.forEach((button, i) => button.onclick = () => {
    active = filters[i];
    buttons.forEach(item => item.setAttribute("aria-pressed", String(item === button)));
    search.refresh();
  });
  $(`#${kind}-back`).onclick = backToBuilder ?? (() => showRoad());
  if (view) {
    const portrait = $(`[data-inspect-form="${view.origin}"]`);
    const target = notice ? $(".form-picker .road-receipt") :
      portrait.closest("[hidden]") ? $(`[data-form-filter="${activeFilter}"]`) : portrait;
    if (notice) target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "center" });
  }
  const help = $<HTMLDetailsElement>(".form-help");
  const refresh = (origin: CardId, notice = "") => showForms(kind, backToBuilder, notice, {
    origin, filter: active.key, query: search.input.value, help: help.open,
  });
  for (const id of cards) {
    const portrait = $(`[data-inspect-form="${id}"]`);
    portrait.onclick = () => inspectForm(id, hero ? "hero" : "evo", portrait, "Back to " + title, () => refresh(id));
    const trial = $(`[data-form-trial="${id}"]`);
    trial.onclick = () => showCardTrial(id, trial, hero ? "hero" : "evo", "Back to " + title);
    $(`[data-${kind}="${id}"]`).onclick = () => {
      if (refreshProfileForDeckEdit(profile) !== "none") {
        applyProfilePreferences();
        refreshProfile();
        if (equipped !== profile[kind] || other !== (hero ? profile.evolution : profile.hero)) {
          refresh(id, "Forms changed in another tab. Review your selection.");
          return;
        }
      }
      const remove = id === equipped;
      let message: string;
      if (hero && isHero(id)) message = spend({ type: "hero", id: remove ? undefined : id });
      else if (!hero && isEvolution(id)) message = spend({ type: "evolution", id: remove ? undefined : id });
      else return;
      if (!backToBuilder) showRoad(message);
      else if (profile[kind] === (remove ? undefined : id)) backToBuilder();
      else refresh(id, message);
    };
  }
}

const crystalArt = `${import.meta.env.BASE_URL}assets/ui/cards/crystals.png`;
function crystalBalance(count = 0) {
  return `<b title="Earn Crystals from copies of max-level cards"><img width="19" height="19" src="${crystalArt}" alt="">${fmt(count)} Crystals</b>`;
}
// Rotation can move the focused action outside the visible part of a dialog.
let dialogResizeFrame = 0;
window.addEventListener("resize", () => {
  cancelAnimationFrame(dialogResizeFrame);
  if (!modalKey) return;
  const revision = modalRevision;
  // WebKit adjusts the scroller after the resize event and before the next paint.
  dialogResizeFrame = requestAnimationFrame(() => {
    dialogResizeFrame = requestAnimationFrame(() => {
      if (revision === modalRevision) revealDialogAction();
    });
  });
});

function revealDialogAction() {
  const quote = modalKey === "towers" && document.querySelector(".tower-quote");
  if (quote) {
    quote.scrollIntoView({ block: "center" });
    return;
  }
  const active = document.activeElement;
  const panel = active?.closest("#modal-root .modal");
  // Leave the reading position alone when the sticky title has focus.
  if (!active || !panel || active.closest(".modal-heading")) return;
  const target = active.closest(".shop-offer:is(.quoting, .settled)") ?? active;
  const bounds = panel.getBoundingClientRect();
  const box = target.getBoundingClientRect();
  const heading = panel.querySelector(".modal-heading")!.getBoundingClientRect();
  if (box.top < heading.bottom || box.bottom > bounds.bottom)
    target.scrollIntoView({ block: "center", inline: "nearest" });
}

function rewardCardProgress(id: CardId, count: number, sold: boolean) {
  const { level, owned, required } = upgradeInfo(profile.inventory ?? emptyInventory(), id);
  if (!required) return { level, owned, required, summary: "Max level", target: "", bar: "" };
  const after = sold ? owned : owned + count;
  const summary = sold ? `${fmt(owned)} copies` : `${fmt(owned)} → ${fmt(after)} copies`;
  const target = `${fmt(required)} copies required for Level ${level + 1}`;
  const percent = (value: number) => Math.min(100, value * 100 / required);
  const bar = `<div class="offer-progress" aria-hidden="true">
    <span style="width:${percent(after)}%"></span><b style="width:${percent(owned)}%"></b>
  </div>`;
  return { level, owned, required, summary, target, bar };
}

function roadCardPreview(reward: RoadReward, id: CardId, claimed: boolean) {
  const bag = profile.inventory;
  const { amount, at } = reward;
  let detail: string;
  if (reward.kind === "shards") {
    const owned = bag?.shards[id] ?? 0;
    const after = claimed ? owned : owned + amount;
    detail = `<div>${claimed ? owned : owned + " → " + after} shards · ${after >= 6 ? "Ranked Evolution unlocked" : (6 - after) + " more for Ranked Evolution"}</div>`;
  } else {
    const progress = rewardCardProgress(id, amount, claimed);
    const crystals = claimed ? 0 : cardCrystals(bag, id, amount);
    detail = `<div>Collection Lv. ${progress.level} · ${progress.summary}</div>
      ${progress.bar}
      ${progress.target ? `<small>${progress.target}</small>` : ""}
      ${crystals ? `<small>Converts to ${fmt(crystals)} Crystals</small>` : ""}`;
  }
  return `<section class="offer-preview" aria-label="Trophy Road reward">
    <strong>${esc(milestoneLabel(reward, id))} · ${fmt(at)} trophies</strong>
    <small>${claimed ? "Claimed" : "If claimed"}</small>${detail}
  </section>`;
}

function shopCopyMeter(progress: ReturnType<typeof rewardCardProgress>) {
  const { level, owned, required } = progress;
  if (!required) return '<span class="shop-copies complete">Max level</span>';
  const text = `${fmt(owned)} / ${fmt(required)}`;
  return `<span class="shop-copies${owned >= required ? " complete" : ""}" role="meter"
    aria-label="Copies for Level ${level + 1}" aria-valuemin="0" aria-valuemax="${required}"
    aria-valuenow="${Math.min(owned, required)}" aria-valuetext="${text} copies"
    style="--owned:${Math.min(100, 100 * owned / required)}%">${text}</span>`;
}

function showShop(opener = wallet, receipt = "", purchasedSlot?: number, chest?: ChestReceipt) {
  const day = shopDay();
  const offers = shopOffers(profile, day);
  const gold = profile.gold;
  const gems = profile.inventory?.gems ?? emptyInventory().gems;
  const settled = offers.find(o => o.slot === purchasedSlot && o.sold);
  const projections = new Map(offers.flatMap(o => o.card
    ? [[o.card, rewardCardProgress(o.card, o.count, o.sold)] as const]
    : []));
  modal("Daily Deals",`<section class="road-details shop-details">
    <div class="bag-balances"><b>${lobbyIcon("gold")}${fmt(gold)} gold</b><b>${lobbyIcon("gems")}${fmt(gems)} gems</b>${crystalBalance(profile.inventory?.crystals)}</div>
    <div class="shop-refresh">New offers in <b id="shop-countdown"></b> · Midnight UTC</div>
    ${receipt && !settled ? `<p class="road-receipt" tabindex="-1" role="status">${esc(receipt)}</p>` : ""}
    <div class="shop-grid">${offers.map(o => {
      const currency = o.gold ? "gold" : o.gems ? "gems" : null;
      const price = currency ? fmt(o.gold || o.gems) + " " + currency : "Free";
      const remaining = o.gold ? gold - o.gold : gems - o.gems;
      const art = o.kind === "gold" || o.kind === "gems" ? lobbyIcon(o.kind)
        : `<img alt="" src="${o.card ? cardArt(o.card) : import.meta.env.BASE_URL + "assets/chests/" + chestArt("wooden") + ".png"}">`;
      const detail = !o.sold && remaining < 0 ? `Need ${fmt(-remaining)} more ${currency}`
        : o.slot === 6 ? "Epic Sunday" : o.card ? CARD_MAP[o.card].rarity : "";
      const split = !o.sold && o.banked ? `${fmt(o.count - o.banked)} to wallet · ${fmt(o.banked)} to bank` : "";
      const state = o === settled ? "settled" : o.sold ? "sold" : currency ? "" : "gift";
      const progress = o.card && projections.get(o.card);
      return `<div class="shop-slot"><div class="shop-offer ${state}">
        ${o.card ? `<button class="offer-inspect" data-offer-card="${o.card}" aria-label="Inspect ${esc(CARD_MAP[o.card].name)}" aria-haspopup="dialog">${art}<span aria-hidden="true">i</span></button>` : art}
        <div id="offer-label-${o.slot}"><strong>${esc(o.label)}</strong>
          ${detail ? `<small class="offer-detail">${detail}</small>` : ""}
          ${split ? `<small>${split}</small>` : ""}
          ${progress ? shopCopyMeter(progress) : ""}
          ${progress && !o.sold ? `<small class="offer-copies">${progress.summary}</small>` : ""}
          ${currency && !o.sold && remaining >= 0 ? `<small class="offer-balance">After purchase · ${fmt(remaining)} ${currency}</small>` : ""}
        </div>
        <button class="${currency ? "secondary" : "primary"}-button" data-offer="${o.slot}" ${currency && !o.sold ? `data-currency="${currency}"` : ""} aria-describedby="offer-label-${o.slot}" ${o.sold || remaining < 0 ? "disabled" : ""}>${o.sold ? currency ? "Purchased!" : "Collected!" : price}</button>
        ${o === settled ? `<p class="road-receipt" tabindex="-1" role="status">${esc(receipt)}</p>` : ""}
      </div></div>`;
    }).join("")}</div>
    <small>One purchase per offer.</small>
    <button class="secondary-button" id="shop-back">Trophy Road</button>
  </section>`, "shop", false, opener);
  const countdown = $("#shop-countdown");
  const renew = () => showShop(opener, "New daily offers are available.");
  const update = () => {
    if (!countdown.isConnected) return;
    const now = Date.now();
    const remaining = (day + 1) * 86400000 - now;
    if (remaining <= 0 || remaining > 86400000) return renew();
    const seconds = remaining >= 3600000 ? Math.floor(remaining / 1000) : Math.ceil(remaining / 1000);
    setText(countdown, unlockClock(seconds));
    // The label omits seconds above one hour.
    const interval = remaining > 3600000 ? 60000 : 1000;
    const delay = interval === 60000 ? remaining % interval + 1 : remaining % interval || interval;
    shopTimer = window.setTimeout(update, delay);
  };
  const panel = $(".modal");
  if (receipt) {
    const status = $(".shop-details .road-receipt");
    if (chest) attachRewardReview(status, chest, update);
    status.focus({ preventScroll: true });
    (status.closest(".settled") ?? status).scrollIntoView({ block: "nearest" });
  }
  // Quote in place so opening a price never restarts the countdown or
  // detaches the other offers, and Cancel can return to the same row.
  let clearQuote: (() => void) | undefined;
  $("#shop-back").onclick = () => showRoad();
  for (const o of offers) {
    const button = $<HTMLButtonElement>(`[data-offer="${o.slot}"]`);
    const tile = button.closest<HTMLElement>(".shop-offer")!;
    const price = button.textContent!;
    const inspect = tile.querySelector<HTMLButtonElement>("[data-offer-card]");
    const id = o.card;
    if (inspect && id) inspect.onclick = () => {
      if (!inspect.isConnected) return;
      if (shopDay() !== day) return renew();
      const restore = returnToModal(inspect);
      const progress = projections.get(id)!;
      const back = () => {
        const saved = readProfileUpdate(profile);
        if (saved) {
          Object.assign(profile, saved);
          applyProfilePreferences();
          refreshProfile();
        }
        if (shopDay() !== day) return renew();
        if (saved) return showShop(opener, "Progress changed. Review the updated offers.");
        restore();
        if (tile.matches(".quoting, .settled")) revealDialogAction();
        // Opening a card stops the shop clock. Resume from wall time on return.
        update();
      };
      showCard(id, back, "Back to Daily Deals", {
        form: equippedForm(profile, id),
        level: rankedLevel(id),
        afterRender: () => {
          $("#card-back").setAttribute("data-dismiss-back", "");
          $(".card-detail").insertAdjacentHTML("afterend", `<section class="offer-preview" aria-label="Daily Deal">
            <strong>${esc(o.label)} · ${esc(price)}</strong>
            <div>Collection Lv. ${progress.level} · ${progress.summary}</div>
            ${progress.bar}
            ${progress.target ? `<small>${progress.target}</small>` : ""}
            ${!o.sold && gold < o.gold ? `<small class="offer-shortfall">Need ${fmt(o.gold - gold)} more gold</small>` : ""}
          </section>`);
        },
      });
    };
    button.onkeydown = event => {
      if (event.key === "Enter" && event.repeat) event.preventDefault();
    };
    button.onclick = () => {
      if (!button.isConnected || button.disabled) return;
      if (shopDay() !== day) return renew();
      if ((o.gold || o.gems) && !tile.classList.contains("quoting")) {
        clearQuote?.();
        const scroll = panel.scrollTop;
        const viewport = modalViewport();
        tile.classList.add("quoting");
        button.className = "primary-button";
        button.textContent = "Confirm " + price;
        const cancel = document.createElement("button");
        cancel.id = "cancel-offer";
        cancel.className = "secondary-button";
        cancel.textContent = "Cancel purchase";
        cancel.setAttribute("data-dismiss-back", "");
        tile.append(cancel);
        clearQuote = () => {
          cancel.remove();
          tile.classList.remove("quoting");
          button.className = "secondary-button";
          button.textContent = price;
          clearQuote = undefined;
        };
        cancel.onclick = () => {
          clearQuote?.();
          if (viewport === modalViewport()) panel.scrollTop = scroll;
          button.focus({ preventScroll: true });
          button.scrollIntoView({ block: "nearest" });
        };
        button.focus({ preventScroll: true });
        tile.scrollIntoView({ block: "nearest" });
        return;
      }
      const quotedBalance = o.gold ? gold : o.gems ? gems : undefined;
      const result = inventoryResult({ type: "shop", token: o.token, quotedBalance });
      if (!result) {
        showShop(opener, purchaseError());
        return;
      }
      const balance = o.gold ? `${fmt(profile.gold)} gold left`
        : o.gems ? `${fmt(profile.inventory!.gems)} gems left`
        : o.kind === "gold" ? `${fmt(profile.gold)} gold in wallet`
        : o.kind === "gems" ? `${fmt(profile.inventory!.gems)} gems in wallet` : "";
      const payout = o.banked ? `${fmt(o.count - o.banked)} to wallet · ${fmt(o.banked)} banked`
        : o.crystals ? `${fmt(o.crystals)} Crystals received`
        : o.kind === "chest" ? result.message : "";
      showShop(opener, [payout, balance].filter(Boolean).join(" · ") || result.message, o.slot, result.chest);
    };
  }
  update();
}

const wildArt = (rarity: string) => `${import.meta.env.BASE_URL}assets/ui/cards/wild-${rarity.toLowerCase()}.png`;
function chestSummary({ stacks, gold, banked }: ChestReceipt) {
  const cards = stacks.reduce((n, s) => n + (s.kind === "card" || s.kind === "wild" ? s.count : 0), 0);
  const crystals = stacks.find(s => s.kind === "crystals")?.count;
  return [
    gold + banked > 0 && fmt(gold + banked) + " gold",
    cards && fmt(cards) + (cards === 1 ? " card" : " cards"),
    crystals && fmt(crystals) + " Crystals",
  ].filter(Boolean).join(" · ");
}

function attachRewardReview(status: HTMLElement, chest: ChestReceipt, resume?: () => void) {
  const button = document.createElement("button");
  button.className = "review-rewards";
  button.type = "button";
  button.setAttribute("aria-haspopup", "dialog");
  button.innerHTML = `View rewards ${icon("arrow-right")}`;
  button.onclick = () => {
    const restore = returnToModal(button);
    showChestReceipt(chest, () => {
      restore();
      resume?.();
    });
  };
  status.append(button);
}

function luckyHistory(tiers: string[]) {
  const final = tiers.at(-1)!;
  if (final === "EVO_Shard_5Star") return "";
  if (tiers.length === 2) return `<strong class="lucky-final">Tier · ${esc(final)}</strong>`;
  return `<details class="lucky-history">
    <summary>Tier · ${esc(final)} · ${tiers.length - 1} spins</summary>
    <ol>${tiers.map((tier, i) => `<li ${i && tiers[i-1] !== tier ? 'class="raised"' : ""}>
      <span>${i ? "Spin " + i : "Start"}</span>
      <b>${i && tiers[i-1] !== tier ? "↑ " : ""}${esc(tier)}</b>
    </li>`).join("")}</ol>
  </details>`;
}

function showChestReceipt(chest: ChestReceipt, back: () => void) {
  const { key, stacks, gold, banked, tiers } = chest;
  const type = key === "wooden" || key === "silver" ? key : undefined;
  const art = roadChest(key);
  const title = type ? chestTitle(type) : art?.title ?? "Chest";
  const image = art ? `road-${art.art}.webp` : chestArt(type ?? "wooden") + ".png";
  const total = gold + banked;
  modal("Rewards", `<section class="chest-receipt">
    <div class="reward-art"><img class="reward-chest" src="${import.meta.env.BASE_URL}assets/chests/${image}" alt=""></div>
    <h3>${esc(title)}</h3>
    ${tiers ? luckyHistory(tiers) : ""}
    ${total ? `<div class="chest-gold">
      <strong>${lobbyIcon("gold")}+${fmt(total)} gold</strong>
      <span>${banked ? fmt(gold) + " to wallet · " + fmt(banked) + " banked" : "Added to wallet"}</span>
    </div>` : ""}
    ${stacks.length ? `<ul class="chest-cards" aria-label="Rewards received">${stacks.map(chestStackHTML).join("")}</ul>` : ""}
  </section>
  <button class="primary-button" data-dismiss-back id="receipt-done">Done ${icon("check")}</button>`, "chest-receipt");
  bindChestStacks(stacks);
  if (type) void playChestOpening(type, $<HTMLImageElement>(".reward-chest"), reduceArenaMotion);
  $("#receipt-done").onclick = back;
}

function bindChestStacks(stacks: RewardStack[]) {
  document.querySelectorAll<HTMLButtonElement>(".chest-cards li button").forEach((button, i) => {
    button.onclick = () => inspectChestStack(stacks[i], button);
  });
}

function rewardPortrait(s: RewardStack) {
  if (s.kind === "crystals") return crystalArt;
  if (s.kind === "wild") return wildArt(s.id);
  if (s.kind === "tower") return towerPortrait(s.id);
  return cardArt(s.id);
}
function towerPortrait(id: TowerTroop) {
  return `${import.meta.env.BASE_URL}assets/ui/cards/portrait-tower-${id}.webp`;
}
function chestStackHTML(s: RewardStack) {
  const wide = s.name.split(" ").some(word => word.length >= 9);
  return `<li data-reward-kind="${s.kind}" data-reward-id="${s.id}"${wide ? ' class="wide-label"' : ""}>
    <button aria-haspopup="dialog" aria-label="Inspect ${esc(s.name)}, ×${fmt(s.count)}">
      <img src="${rewardPortrait(s)}" alt=""><b>×${fmt(s.count)}</b><small>${esc(s.name)}</small>
    </button></li>`;
}

function showRewardDetail(title: string, art: string, body: string, back: () => void, label: string) {
  modal(esc(title), `<section class="received-detail">
    <img class="received-art" src="${art}" alt="">${body}</section>
    <div class="card-detail-footer"><button class="secondary-button" id="stack-back" data-dismiss-back>${icon("arrow-left")} ${label}</button></div>`, "reward-detail");
  $("#stack-back").onclick = back;
}

function towerRewardStats(id: TowerTroop) {
  const tower = towers[id];
  const { level, required } = towerUpgradeInfo(profile.inventory ?? emptyInventory(), id);
  const stats = (lv: number) => `<span>Level ${lv} · ${fmt(levelAmount("tower",lv,tower.hp))} HP · ${fmt(levelAmount("tower",lv,tower.damage))} damage</span>`;
  return `<div class="received-stats">${stats(level)}
    ${required ? stats(level + 1) : "<strong>Max level</strong>"}
    <span>${tower.range} tiles · ${tower.interval}s per hit</span>
    ${towerDetails(id).map(note => `<span>${esc(note)}</span>`).join("")}
    </div><p>${esc(tower.description)}</p>`;
}

function inspectChestStack(stack: RewardStack, button: HTMLButtonElement) {
  const back = returnToModal(button);
  const bag = profile.inventory ?? emptyInventory();
  const received = (total: number) => `<div class="received-balance">
    <strong>+${fmt(stack.count)} received</strong>
    <span>${fmt(total - stack.count)} → ${fmt(total)}</span></div>`;
  const copies = (level: number, owned: number, required: number) =>
    `<div class="received-copies">Collection Lv. ${level} · ${fmt(owned)} / ${fmt(required)} copies
       <progress aria-label="Copies for Level ${level + 1}" value="${Math.min(owned, required)}" max="${required}"></progress></div>`;
  if (stack.kind === "shards") {
    const total = bag.shards[stack.id] ?? 0;
    const enabled = isEvolution(stack.id);
    showCard(stack.id, back, "Back to rewards", {
      level: rankedLevel(stack.id),
      form: enabled ? "evo" : "",
      afterRender: () => {
        $("#card-back").setAttribute("data-dismiss-back", "");
        $(".card-detail").insertAdjacentHTML("afterend", `<section class="received-card" aria-label="Evolution shards">
          ${received(total)}<p>${enabled ? "Evolution available · " + fmt(total) + " shards" : "Shards saved. This Evolution is unavailable."}</p></section>`);
      },
    });
    return;
  }
  if (stack.kind === "card") {
    const { level, owned, required } = upgradeInfo(bag, stack.id);
    const total = bag.copies[stack.id] ?? 0;
    showCard(stack.id, back, "Back to rewards", {
      level: rankedLevel(stack.id),
      form: equippedForm(profile, stack.id),
      afterRender: () => {
        $("#card-back").setAttribute("data-dismiss-back", "");
        $(".card-detail").insertAdjacentHTML("afterend", `<section class="received-card" aria-label="Chest reward">
          ${received(total)}${copies(level, owned, required)}</section>`);
      },
    });
    return;
  }
  let body: string;
  if (stack.kind === "wild") {
    body = `${received(bag.wild[stack.id])}
      <p>${stack.id} Wild Cards cover missing copies when you upgrade ${stack.id} cards. The game uses them before gems. Check the cost before confirming.</p>`;
  } else if (stack.kind === "tower") {
    const { level, owned, required } = towerUpgradeInfo(bag, stack.id);
    body = `${received(owned)}${copies(level, owned, required)}${towerRewardStats(stack.id)}`;
  } else {
    body = `${received(bag.crystals ?? 0)}
      <p>These max-level copies converted to Crystals.</p>
      <ul class="received-sources">${stack.sources.map(source => {
        const card = source.kind === "card" ? CARD_MAP[source.id] : towers[source.id];
        const art = source.kind === "card" ? cardArt(source.id) : towerPortrait(source.id);
        return `<li><button aria-haspopup="dialog"><img src="${art}" alt=""><span>${esc(card.name)}<small>${fmt(source.copies)} × ${fmt(source.crystals / source.copies)} each</small></span><b>+${fmt(source.crystals)}</b>${icon("arrow-right")}</button></li>`;
      }).join("")}</ul>`;
  }
  showRewardDetail(stack.name, rewardPortrait(stack), body, back, "Back to rewards");
  if (stack.kind === "crystals") {
    document.querySelectorAll<HTMLButtonElement>(".received-sources button").forEach((row, i) => {
      const source = stack.sources[i];
      row.onclick = () => {
        const restore = returnToModal(row);
        const conversion = `<div class="received-balance"><strong>+${fmt(source.crystals)} Crystals</strong>
          <span>${fmt(source.copies)} × ${fmt(source.crystals / source.copies)} each</span></div>`;
        if (source.kind === "tower") {
          showRewardDetail(towers[source.id].name, towerPortrait(source.id), conversion + towerRewardStats(source.id),
            restore, "Back to Crystals");
        } else {
          showCard(source.id, restore, "Back to Crystals", {
            collectionLevel: true,
            form: equippedForm(profile, source.id),
            afterRender: () => {
              $("#card-back").setAttribute("data-dismiss-back", "");
              $(".card-detail").insertAdjacentHTML("afterend", `<section class="received-card">${conversion}</section>`);
            },
          });
        }
      };
    });
  }
}

const towerIds = Object.keys(towers) as TowerTroop[];
function inspectTower(id: TowerTroop) {
  const info = $<HTMLDetailsElement>("#tower-info-"+id);
  info.open = true;
  info.querySelector("summary")!.focus({preventScroll:true});
  const entry = info.closest(".tower-entry")!;
  const available = $(".modal").clientHeight - $(".modal-heading").offsetHeight - 12;
  // A long ability description can extend below the fold. Keep the portrait
  // and the upgrade figures together whenever that part of the entry fits.
  const stats = info.querySelector(".tower-stats")!;
  const throughStats = stats.getBoundingClientRect().bottom - entry.getBoundingClientRect().top;
  if (entry.clientHeight <= available) entry.scrollIntoView({block:"center"});
  else if (throughStats <= available) entry.scrollIntoView({block:"start"});
  else info.scrollIntoView({block:"start"});
}
function showTowers(receipt="",target?:TowerTroop,onBack?:()=>void,fromInventory=false){
  const pending = receipt ? undefined : target;
  const redraw = (message="",id?:TowerTroop) => {
    const opened = Array.from(document.querySelectorAll<HTMLDetailsElement>(".tower-details details[open]"), d => d.id);
    showTowers(message,id,onBack,fromInventory);
    for (const key of opened) $<HTMLDetailsElement>("#"+key).open = true;
  };
  const bag=profile.inventory??emptyInventory();
  const opponent=bag.opponentTower??"princess";
  const selected=profile.towerTroop??"princess";
  const ids=towerIds;
  const levels=deckLevels(profile.deck,bag.levels);
  const opponentLevel=profile.useLevels ? Math.round(profile.deck.reduce((sum,id)=>sum+levels[id]!,0)/profile.deck.length) : 11;
  const playerLevel=profile.useLevels ? towerUpgradeInfo(bag,selected).level : 11;
  const summary=(id:TowerTroop,level:number,label:string)=>`
    <button data-inspect-tower="${id}" aria-controls="tower-info-${id}"><img alt="" src="${towerPortrait(id)}">
      <small>${label} · Lv. ${level}</small><strong>${towers[id].name}</strong>
      <small>${fmt(levelAmount("tower",level,towers[id].hp))} HP</small></button>`;
  modal("Tower troops", `<section class="road-details tower-details">
    <div class="tower-matchup" aria-label="Ranked towers">
      ${summary(selected,playerLevel,"You")}${summary(opponent,opponentLevel,"Opponent")}
    </div>
    <label class="tower-opponent">Opponent
      <select class="name-input" id="opponent-tower">${ids.map(id=>`<option value="${id}" ${opponent===id?"selected":""}>${towers[id].name}</option>`).join("")}</select>
    </label>
    <details id="tower-rules"><summary>Ranked · ${profile.useLevels?"Collection levels":"Tournament level 11"}</summary>
      <p>${profile.useLevels?"Opponent towers use your average deck level. ":""}Training and open practice use level 11. Daily practice, drafts and friendlies use Tower Princess.</p></details>
    <div class="bag-balances"><b>${fmt(profile.gold)} gold</b><b>${fmt(bag.prestige)} prestige</b>${crystalBalance(bag.crystals)}</div>
    ${receipt && !target?`<p class="road-receipt" role="status" tabindex="-1">${esc(receipt)}</p>`:""}
    ${[selected,...ids.filter(id=>id!==selected)].map(id=>{
      const t=towers[id],u=towerUpgradeInfo(bag,id);
      const stats=(level:number)=>`${fmt(levelAmount("tower",level,t.hp))} HP · ${fmt(levelAmount("tower",level,t.damage))} damage`;
      const missing = [
        u.required > u.owned ? fmt(u.required-u.owned)+" more "+(u.required-u.owned===1?"copy":"copies") : "",
        u.cost > profile.gold ? fmt(u.cost-profile.gold)+" more gold" : "",
      ].filter(Boolean);
      const quoting=pending===id && u.required;
      return `<div class="upgrade-entry tower-entry ${id===selected?"equipped":""}" data-tower-stats="${id}">
        <button class="offer-inspect" data-inspect-tower="${id}" aria-controls="tower-info-${id}" aria-label="Inspect ${t.name}">
          <img alt="" src="${towerPortrait(id)}"><span aria-hidden="true">i</span>
        </button>
        <div><strong>${t.name} · Lv. ${u.level}</strong>
          <small>${t.rarity} · ${u.required?fmt(u.owned)+"/"+fmt(u.required)+" copies":"Max level"}</small>
          ${u.required ? `<progress aria-label="${t.name} copies" max="${u.required}" value="${Math.min(u.required,u.owned)}"></progress>` : ""}
          <small>${t.range} tiles · ${t.interval}s per hit</small>
        </div>
        <div class="tower-actions ${quoting?"tower-quote":""}">
          ${receipt && target===id ? `<div class="road-receipt" role="status" tabindex="-1">${esc(receipt)}<small>${stats(u.level)} · ${fmt(profile.gold)} gold</small></div>` : ""}
          ${quoting?`<div id="tower-price"><strong>${t.name} · Lv. ${u.level+1} · ${stats(u.level+1)}</strong>
            ${u.finalUpgrade ? `<small>Max level · +${maxLevelBonus} bonus collection points</small>` : ""}
            <small>After upgrade · ${fmt(profile.gold-u.cost)} gold · ${fmt(u.crystals ? 0 : u.owned-u.required)} copies · ${fmt(bag.prestige+u.prestige)} prestige${u.crystals ? " · "+fmt((bag.crystals??0)+u.crystals)+" Crystals" : ""}</small></div>`:""}
          ${u.required?`<button class="${quoting?"primary":"secondary"}-button" data-tower-upgrade="${id}" ${missing.length ? "disabled" : 'data-payment="gold"'} ${quoting ? 'aria-describedby="tower-price"' : ""}><span>${quoting?"Confirm":"Upgrade"} · ${fmt(u.cost)} gold</span></button>`:""}
          ${quoting?'<button class="secondary-button" id="cancel-tower-upgrade" data-dismiss-back>Cancel upgrade</button>':
          `<button class="${id===selected?"secondary-button":"primary-button"}" data-tower="${id}" ${id===selected?"disabled":""}>${id===selected?"Equipped":"Equip "+t.name}</button>`}
        </div>
        <details id="tower-info-${id}"><summary>Stats &amp; abilities · ${t.name}</summary><div class="tower-stats">
          <small>Collection Lv. ${u.level} · ${stats(u.level)}</small>
          ${u.required ? `<small class="tower-next">Next Lv. ${u.level+1} · ${stats(u.level+1)}</small>
          <small>${missing.length ? "Need "+missing.join(" and ") : "Ready to upgrade"} · +${fmt(u.prestige)} prestige</small>` : ""}
          <small>Tournament Lv. 11 · ${stats(11)}</small>
          ${id===opponent && opponentLevel!==11 ? `<small>Opponent Lv. ${opponentLevel} · ${stats(opponentLevel)}</small>` : ""}
          ${u.crystals ? `<small>Extra copies convert to ${fmt(u.crystals)} Crystals.</small>` : ""}
        </div>
          <button data-compare-tower="${id}" class="secondary-button" aria-haspopup="dialog">Compare levels</button>
          <p>${esc(t.description)}</p>
          ${towerDetails(id).map(note => `<small>${esc(note)}</small>`).join("")}
        </details></div>`
    }).join("")}
    <button class="secondary-button" id="tower-back" ${onBack && !pending?"data-dismiss-back":""}>${fromInventory?"Back to upgrades":onBack?"Back to deck":"Trophy Road"}</button>
  </section>`,"towers",false,wallet);
  if (onBack) setText($(".modal-heading .eyebrow"), "ALL SOLO DECKS");
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-inspect-tower]"))
    button.onclick = () => inspectTower(button.dataset.inspectTower as TowerTroop);
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-compare-tower]"))
    button.onclick = () => compareLevels(button, { tower: button.dataset.compareTower as TowerTroop });
  const select=$<HTMLSelectElement>("#opponent-tower");
  select.onchange=()=>{
    redraw(spend({type:"opponentTower",id:select.value as TowerTroop}));
    $("#opponent-tower").focus({preventScroll:true});
  };
  for(const button of document.querySelectorAll<HTMLButtonElement>("[data-tower-upgrade]")){
    const id=button.dataset.towerUpgrade as TowerTroop;
    const level=towerUpgradeInfo(bag,id).level;
    const quote=upgradeQuote(profile,{type:"towerUpgrade",id});
    const cancel=document.getElementById("cancel-tower-upgrade");
    if (pending===id && cancel) cancel.onclick=()=>{
      redraw();
      const restored = $<HTMLButtonElement>(`[data-tower-upgrade="${id}"]`);
      restored.focus({preventScroll:true});
      restored.scrollIntoView({block:"center"});
    };
    button.onclick=()=>{
      if (pending===id) {
        const result = applyInventoryAction({type:"towerUpgrade",id,level,quote});
        redraw(result ?? purchaseError(),id);
        const receipt = $(".tower-actions .road-receipt");
        if (!result) receipt.classList.add("upgrade-warning");
        receipt.focus({preventScroll:true});
        receipt.scrollIntoView({block:"center"});
      } else {
        redraw("",id);
        $(".tower-quote").scrollIntoView({block:"center"});
        $(".tower-quote [data-tower-upgrade]").focus({preventScroll:true});
      }
    };
  }
  $("#tower-back").onclick=onBack ?? (()=>showRoad());
  for(const button of document.querySelectorAll<HTMLButtonElement>("[data-tower]"))
    button.onclick=()=>{
      const id=button.dataset.tower as TowerTroop;
      const message=spend({type:"tower",id});
      if (!onBack) showRoad(message);
      else if (profile.towerTroop===id) {
        onBack();
        toast(towers[id].name+" equipped");
      } else redraw(message);
    };
}

function bannerLayers(equipped = profile.inventory?.equipped) {
  return [equipped?.foreground, equipped?.background]
    .filter(Boolean).map(id => `url("${import.meta.env.BASE_URL}assets/collection/${id}.webp")`).join(",");
}

function upgradeReady(u: ReturnType<typeof upgradeInfo>) {
  return upgradeAvailable(u, profile.gold);
}

function upgradePrice(u: ReturnType<typeof upgradeInfo>) {
  return fmt(u.cost) + " gold" + (u.wild ? " + " + fmt(u.wild) + " wild" : "") +
    (u.gems ? " + " + fmt(u.gems) + " gems" : "");
}

function upgradePayment(u: ReturnType<typeof upgradeInfo>, gems: number) {
  if (profile.gold < u.cost || gems < u.gems) return "preview";
  return u.gems ? "gems" : "gold";
}

function bankAction(id = "mastery-bank") {
  const bank = profile.inventory?.bank ?? 0;
  if (!bank) return "";
  const available = Math.min(bank, Math.max(0, goldCap - profile.gold));
  return `<button class="${id === "bank-claim" ? "primary-button" : "secondary-button"}" id="${id}" ${available ? "" : "disabled"}>
    ${lobbyIcon("gold")}${available ? "Collect " + fmt(available) + " banked gold" : "Gold full · " + fmt(bank) + " banked"}</button>`;
}

function masteryTasks(progress: ReturnType<typeof masteryProgress>) {
  return progress.rows.map(row => {
    const tag = row.kind === "WinMatches" ? "div" : "p";
    const requirements = [
      row.needsWins && progress.winsRequired + " wins",
      row.needsLevel && "level " + row.unlockLevel,
    ].filter(Boolean).join(" and ");
    return `<${tag} class="mastery-task" data-task="${row.kind}">
      <b>${esc(row.title)}</b>
      <span class="mastery-target" aria-live="polite">${row.tiers.map(tier =>
        `<span ${tier === row.target ? "" : "hidden"}>
          <small>${esc(tier.description)}</small>
          <span class="mastery-count">${tier.earned ? "Complete" : fmt(row.score) + " / " + fmt(tier.goal)}
            <span>${tier.earned ? "✓ " : "+"}${fmt(tier.gold)} gold</span></span>
          <progress aria-label="${esc(row.title)}" value="${Math.min(row.score,tier.goal)}" max="${tier.goal}"></progress>
        </span>`).join("")}</span>
      ${requirements ? `<small class="mastery-lock">Requires ${requirements}</small>` : ""}
      ${row.tiers.length > 1 ? `<span class="mastery-tiers" role="group" aria-label="${esc(row.title)} tiers">${row.tiers.map((tier,i) =>
        `<button type="button" data-tier="${i}" class="${tier.earned ? "earned" : ""}" aria-pressed="${tier === row.target}">
        ${tier.earned ? "✓ " : ""}Tier ${i+1}</button>`).join("")}</span>` : ""}
    </${tag}>`;
  }).join("");
}

function bindMastery(details: Element) {
  details.addEventListener("click", event => {
    const button = event.target instanceof Element ? event.target.closest("button[data-tier]") : null;
    const task = button?.closest(".mastery-task");
    if (!task || !button) return;
    const index = Number(button.getAttribute("data-tier"));
    task.querySelectorAll("[data-tier]").forEach(item =>
      setAttribute(item, "aria-pressed", String(item === button)));
    task.querySelectorAll<HTMLElement>(".mastery-target > span").forEach((target, i) => {
      target.hidden = i !== index;
    });
    task.scrollIntoView({ block: "nearest" });
  });
}

function cardMasteryHTML(id: CardId, bag: Inventory, level: number) {
  const progress = masteryProgress(id,level,bag);
  return `<details class="mastery-list card-mastery">
    <summary>${lobbyIcon("upgrades")}Card Mastery <strong>${progress.earned} / ${progress.total}</strong></summary>
    <small>Ranked solo battles · Rewards go to the bank.</small>
    ${bankAction()}${masteryTasks(progress)}
  </details>`;
}

function upgradeShortfall(u: ReturnType<typeof upgradeInfo>, bag: Inventory) {
  return [
    profile.gold < u.cost ? fmt(u.cost - profile.gold) + " gold" : "",
    bag.gems < u.gems ? fmt(u.gems - bag.gems) + " gems" : "",
  ].filter(Boolean);
}

function compareLevels(opener: HTMLElement, target: UpgradeTarget, form: CardForm = "") {
  const restore = returnToModal(opener);
  const name = "card" in target ? CARD_MAP[target.card].name : towers[target.tower].name;
  const portrait = "card" in target ? formArt(target.card, CURRENT_RULES, form) : towerPortrait(target.tower);
  const preview = levelComparison(target, profile.inventory ?? emptyInventory(), profile.gold,
    form, esc(name), portrait, { gold: lobbyIcon("gold"), gems: lobbyIcon("gems") });
  modal("Compare levels", preview.html, "compare-levels");
  preview.bind($(".modal"), restore);
}

function cardUpgradeHTML(id: CardId, receipt: string) {
  const bag = profile.inventory ?? emptyInventory();
  const u = upgradeInfo(bag,id);
  const missing = upgradeShortfall(u, bag);
  return `<section class="card-upgrade" aria-label="Collection upgrade">
    <div><strong>Collection Lv. ${u.level}</strong>
      ${u.required ? `<small>${fmt(u.owned)}/${fmt(u.required)} copies</small>
        <progress aria-label="Card copies" value="${Math.min(u.owned,u.required)}" max="${u.required}"></progress>` : ""}</div>
    ${u.required ? `<button id="card-upgrade" data-payment="${upgradePayment(u, bag.gems)}" class="secondary-button" aria-haspopup="dialog" ${missing.length ? "disabled" : ""}>
      Upgrade · ${upgradePrice(u)}</button>` : "<strong>Max level</strong>"}
    ${missing.length ? `<small id="upgrade-needed">Still needed · ${missing.join(" and ")}</small>
      <button id="preview-upgrade" class="secondary-button" aria-haspopup="dialog" aria-describedby="upgrade-needed">Preview upgrade</button>` : ""}
    <button id="compare-levels" class="secondary-button" aria-haspopup="dialog">Compare levels</button>
    ${receipt ? `<small role="status" tabindex="-1">${esc(receipt)} · ${fmt(profile.gold)} gold · ${fmt(bag.gems)} gems</small>` : ""}
  </section>${cardMasteryHTML(id, bag, u.level)}`;
}

function confirmCardUpgrade(
  id: CardId,
  back: (message: string, purchased: boolean) => void,
  form = equippedForm(profile, id),
) {
  const bag = profile.inventory ?? emptyInventory();
  const u = upgradeInfo(bag, id);
  const missing = upgradeShortfall(u, bag);
  const quote = upgradeQuote(profile,{type:"upgrade",id});
  const changes = upgradeStats(id, u.level, form);
  const shards = bag.shards[id] ?? 0;
  const locked = form === "evo" && shards < 6;
  const upgradeMode = !profile.useLevels ? "Tournament battles stay at level 11."
    : form && !locked && equippedForm(profile, id) !== form ? "Equip this form to use its stats in ranked battles."
    : "Ranked battles use your collection level.";
  const copies = Math.min(u.required, u.owned);
  const materials = [
    fmt(u.cost) + " gold",
    copies ? fmt(copies) + (copies === 1 ? " copy" : " copies") : "",
    u.wild ? fmt(u.wild) + " " + u.rarity + (u.wild === 1 ? " Wild Card" : " Wild Cards") : "",
    u.gems ? fmt(u.gems) + " gems" : "",
  ].filter(Boolean);
  const balance = (art: string, name: string, have: number, after: number) => {
    const short = after < 0;
    return `<div class="upgrade-resource${short ? " short" : ""}">${art}
      <span>${fmt(have)}${short ? " " + name : ""}</span>
      <b>${short ? "Need " + fmt(-after) + " more" : fmt(after) + " " + name}</b></div>`;
  };
  const balances = [
    balance(lobbyIcon("gold"), "gold", profile.gold, profile.gold - u.cost),
    balance(lobbyIcon("gems"), "gems", bag.gems, bag.gems - u.gems),
    balance(`<img src="${cardArt(id)}" alt="">`, "copies", u.owned, u.crystals ? 0 : u.owned - copies),
    u.wild ? balance(`<img src="${wildArt(u.rarity)}" alt="">`, u.rarity + " Wild Cards", bag.wild[u.rarity], bag.wild[u.rarity] - u.wild) : "",
  ];
  const rewards = [
    fmt(bag.prestige + u.prestige) + " prestige",
    ...(u.crystals ? [fmt((bag.crystals ?? 0) + u.crystals) + " Crystals"] : []),
  ];
  modal(
    missing.length ? esc(CARD_MAP[id].name) + " upgrade preview" : "Upgrade " + esc(CARD_MAP[id].name) + "?",
    `<section class="road-details upgrade-quote">
 <div class="upgrade-comparison"><div class="upgrade-card-heading"><img src="${formArt(id, CURRENT_RULES, form)}" alt="">
   <div><h3>Level ${u.level} → ${u.level + 1}</h3><small>${form ? formName(form) + " preview · " : ""}${u.finalUpgrade ? "Max level · +" + maxLevelBonus + " bonus collection points" : "+" + fmt(u.prestige) + " prestige"}</small></div></div>
 ${locked ? `<small id="upgrade-form-note">Upgrades the base card. Ranked Evolution needs ${6 - shards} more shard${shards === 5 ? "" : "s"}.</small>` : ""}
 ${changes.length ? `<ul class="upgrade-stats" aria-label="Collection level changes">${changes.map(row =>
   `<li><span>${esc(row.label)}</span><b>${fmt(row.before)} → <strong>${fmt(row.after)}</strong></b></li>`).join("")}</ul>` : ""}
 </div><div class="upgrade-payment">
 ${u.gems ? `<p>${fmt(u.gems)} gems for ${fmt(u.missing)} missing ${u.missing === 1 ? "copy" : "copies"}.</p>` : ""}
 ${u.crystals ? `<p>Extra copies convert to ${fmt(u.crystals)} Crystals.</p>` : ""}
 <div class="upgrade-balance">
   <div class="upgrade-columns"><span>Now</span><span>After upgrade</span></div>
   ${balances.join("")}
   <div class="upgrade-rewards">${rewards.join(" · ")}</div>
 </div>
 </div>
 <small class="upgrade-mode">${upgradeMode}</small>
 </section><div class="upgrade-decisions"><strong id="upgrade-price">${materials.map(item => `<span>${item}</span>`).join(" · ")}</strong>
 ${missing.length ? `<span class="upgrade-shortfall">Short by ${missing.join(" and ")}</span>` :
   `<button class="primary-button" id="confirm-upgrade" data-payment="${upgradePayment(u, bag.gems)}" aria-describedby="upgrade-price${locked ? " upgrade-form-note" : ""}">Confirm upgrade</button>`}
 <button class="secondary-button" id="cancel-upgrade" data-dismiss-back>${missing.length ? "Back" : "Cancel"}</button></div>`,
    "confirm-upgrade",
    false,
    wallet,
  );
  $("#cancel-upgrade").onclick = () => back("", false);
  if (missing.length) return;
  const confirm = $("#confirm-upgrade");
  confirm.onclick = () => {
    if (!confirm.isConnected) return;
    const receipt = applyInventoryAction({ type: "upgrade", id, level: u.level, gems: u.gems, quote });
    back(receipt ?? purchaseError(), !!receipt);
  };
}

const cosmeticLabels = {
  foreground: "Banner decoration",
  background: "Banner background",
  skin: "Tower skin",
};

function cosmeticThumb(id: string) {
  const item = cosmetic(id)!;
  const skin = item.slot === "skin";
  return `<button class="style-thumb ${item.slot}" data-try-style="${id}" aria-haspopup="dialog"
    aria-label="Preview ${esc(item.title)}">
    ${roadRewardArt({ kind: skin ? "skin" : "banner" }, id)}
    <span aria-hidden="true">i</span></button>`;
}

function showCosmeticPreview(button: HTMLElement, apply: (id: string, enabled: boolean) => void) {
  const id = button.dataset.tryStyle!;
  const item = cosmetic(id)!;
  const slot = item.slot as CosmeticSlot;
  const bag = profile.inventory ?? emptyInventory();
  const equipped = bag.equipped ?? {};
  const active = equipped[slot] === id;
  const index = collectionTrack.findIndex(r => r.key === id);
  const owned = index < (bag.collectionClaimed ?? 0);
  const at = collectionTrack[index].at;
  const remaining = at - collectionScore(bag);
  const restore = returnToModal(button);
  const banner = (layers: Inventory["equipped"], label: string) => `
    <div class="style-sample"><small>${label}</small>
    <div class="collector-preview" style="background-image:${esc(bannerLayers(layers) || "none")}">
      <strong>${esc(profile.name)}</strong><span>${lobbyIcon("trophy")}${fmt(profile.trophies)}</span>
    </div></div>`;
  const state = active ? "Equipped" : owned ? "Owned" : remaining > 0
    ? `${fmt(remaining)} more points to unlock` : "Claim in collection rewards";
  modal(esc(item.title), `
    <section class="style-preview">
      <strong>${cosmeticLabels[slot]} · ${fmt(at)} pts</strong>
      ${slot === "skin" ? roadRewardArt(collectionTrack[index], id) :
        banner(equipped, "Current banner") +
        banner({ ...equipped, [slot]: active ? undefined : id }, active ? "After removal" : "Preview")}
      <p>${state}</p>
    </section>
    <div class="card-detail-footer">
      <button class="secondary-button" id="style-back" data-dismiss-back>${icon("arrow-left")} Back</button>
      ${owned ? `<button class="primary-button" id="style-apply">${active ? "Remove" : "Equip"}</button>` : ""}
    </div>`, "style-preview");
  $("#style-back").onclick = restore;
  if (owned) $("#style-apply").onclick = () => {
    restore();
    apply(id, !active);
  };
}

const collectionPageSize = 10;
const collectionRanges = Array.from({ length: Math.ceil(collectionTrack.length / collectionPageSize) }, (_, page) => {
  const start = page * collectionPageSize;
  const end = Math.min(start + collectionPageSize, collectionTrack.length);
  return `<option value="${page}">${fmt(collectionTrack[start].at)}–${fmt(collectionTrack[end - 1].at)}</option>`;
}).join("");

function wireCollectionRewards(points: number, cursor: number, initialPage?: number) {
  const details = $<HTMLDetailsElement>("#collection-rewards");
  const current = Math.floor(Math.min(cursor, collectionTrack.length - 1) / collectionPageSize);
  const picker = $<HTMLSelectElement>("#collection-range");
  const prev = $<HTMLButtonElement>("#collection-prev");
  const next = $<HTMLButtonElement>("#collection-next");
  const jump = $<HTMLButtonElement>("#collection-current");
  const list = $("#collection-list");
  const render = (page: number, control?: HTMLElement) => {
    const start = page * collectionPageSize;
    picker.value = String(page);
    prev.disabled = page === 0;
    next.disabled = start + collectionPageSize >= collectionTrack.length;
    jump.disabled = page === current;
    list.innerHTML = collectionTrack.slice(start, start + collectionPageSize).map((r, offset) => {
      const index = start + offset;
      const state = index < cursor ? "claimed" : r.at > points ? "locked" : index === cursor ? "ready" : "earned";
      const status = state === "claimed" ? "Claimed" : state === "ready" ? "Ready to claim"
        : state === "earned" ? "Claim earlier rewards first" : `${fmt(r.at - points)} more points`;
      return `<li data-collection-at="${r.at}" class="${state}">
        ${cosmetic(r.key) ? cosmeticThumb(r.key) : roadRewardArt(r, r.key)}
        <div><strong>${esc(milestoneLabel(r))}</strong><small>${fmt(r.at)} pts · ${status}</small></div>
      </li>`;
    }).join("");
    if (control) {
      (control.matches(":disabled") ? picker : control).focus({ preventScroll: true });
      picker.parentElement!.scrollIntoView({ block: "start" });
    }
  };
  prev.onclick = () => render(Number(picker.value) - 1, prev);
  next.onclick = () => render(Number(picker.value) + 1, next);
  picker.onchange = () => render(Number(picker.value), picker);
  jump.onclick = () => render(current, jump);
  details.ontoggle = () => {
    if (details.open && !list.childElementCount) render(current);
  };
  if (initialPage !== undefined) {
    render(initialPage);
    details.open = true;
  }
  return () => details.open ? Number(picker.value) : undefined;
}

type UpgradeFilter = "all" | "deck" | "ready";
type WildFilter = typeof cardRarities[number];
function showInventory(receipt = "", query = "", opener = wallet, scope: UpgradeFilter = "all", expanded = false, rewardPage?: number, wild?: WildFilter) {
  const bag = profile.inventory ?? emptyInventory();
  const points = collectionScore(bag);
  const cursor = bag.collectionClaimed ?? 0;
  const prize = collectionTrack[cursor];
  const cosmetics = collectionTrack.slice(0,cursor).filter(x=>x.kind==="banner"||x.kind==="skin");
  const owned = milestones.filter(
    (r) => r.kind === "emote" && bag.claimed.includes(r.at),
  );
  const cards = CARDS.map((c) => ({ ...c, ...upgradeInfo(bag, c.id) })).sort(
    (a, b) =>
      Number(b.owned > 0) - Number(a.owned > 0) || a.name.localeCompare(b.name),
  );
  const ready = new Set(cards.filter(upgradeReady).map(c => c.id));
  const usable = new Set(cards.filter(c => c.wild > 0).map(c => c.id));
  const balances = cardRarities.filter(r => bag.wild[r] || r === wild);
  const filters: [UpgradeFilter, string][] = [
    ["all", "All"], ["deck", "My deck"], ["ready", "Ready · " + ready.size],
  ];
  const shards = CARDS.filter(c => bag.shards[c.id])
    .sort((a, b) => Number(profile.evolution === b.id) - Number(profile.evolution === a.id)
      || Number(isEvolution(b.id)) - Number(isEvolution(a.id))
      || bag.shards[b.id] - bag.shards[a.id] || a.name.localeCompare(b.name));
  modal(
    "Card upgrades",
    `<section class="road-details">
 <div class="bag-balances"><b>${lobbyIcon("gold")}${fmt(profile.gold)} gold</b><b>${lobbyIcon("gems")}${fmt(bag.gems)} gems</b><b>${fmt(bag.prestige)} prestige</b>${crystalBalance(bag.crystals)}</div>
 ${receipt ? `<p role="status" class="road-receipt">${esc(receipt)}</p>` : ""}
 ${bankAction()}
 <input id="upgrade-search" class="name-input" type="search" aria-label="Search upgrades" placeholder="Search ${cards.length} cards" autocomplete="off">
 <div class="upgrade-filters" role="group" aria-label="Show upgrades">
 ${filters.map(([value,label]) => `<button class="secondary-button" data-upgrade-filter="${value}" aria-pressed="${value === scope}">${label}</button>`).join("")}
 </div>
 <small class="ready-hint">Ready upgrades need no gems.</small>
 ${balances.length ? `<div class="wild-filter">
 <strong>Filter by Wild Card</strong>
 <div class="wild-balances" role="group" aria-label="Wild Cards">
 ${balances.map(r => `<button type="button" data-wild-filter="${r}" aria-pressed="${r === wild}"
   aria-label="${r} Wild Cards, ${fmt(bag.wild[r] ?? 0)} available">
   <img src="${wildArt(r)}" alt="${r} Wild Cards"><span>×${fmt(bag.wild[r] ?? 0)}</span></button>`).join("")}
 </div>
 <small id="wild-hint" role="status"></small></div>` : ""}
 <div class="upgrade-tools">
 <button class="secondary-button" id="show-inventory" aria-controls="inventory-info" aria-expanded="${expanded}">${expanded ? "Hide inventory" : "Show inventory"}</button>
 <button class="secondary-button" id="reset-upgrades">Clear filters</button>
 </div>
 <div class="inventory-info" id="inventory-info">
 <div class="collection-prize">
 <strong>Collection · ${fmt(points)} points</strong>
 ${prize ? `<progress aria-label="Next collection reward" value="${Math.min(prize.at,points)}" max="${prize.at}"></progress>
 <button class="primary-button" id="claim-collection" ${points<prize.at?"disabled":""}>
 ${roadRewardArt(prize, prize.key)}<span>${points < prize.at ? "At " + fmt(prize.at) + " points" : "Claim"}<br>${esc(milestoneLabel(prize))}</span></button>`:"All rewards collected"}
 <details id="collection-rewards"><summary>Rewards · ${cursor} of ${collectionTrack.length}</summary>
 <p>Starter cards, collected cards and tower troops add their levels. Each max-level card or tower troop earns ${maxLevelBonus} bonus points. Collecting six Evolution shards earns five points once per card.</p>
 <div class="road-selector">
 <button class="secondary-button" id="collection-prev" aria-label="Previous collection rewards">${icon("arrow-left")}</button>
 <select id="collection-range" aria-label="Collection point range">${collectionRanges}</select>
 <button class="secondary-button" id="collection-next" aria-label="Next collection rewards">${icon("arrow-right")}</button>
 </div>
 <button class="secondary-button" id="collection-current">${prize ? "Next reward · " + fmt(prize.at) + " pts" : "Last reward"}</button>
 <ul id="collection-list" aria-live="polite"></ul>
 </details></div>
 ${cosmetics.length ? `<section class="collector-styles" aria-label="Collection cosmetics">
 <strong>Collection cosmetics</strong>
 <div class="collector-preview" id="equipped-banner" role="img" aria-label="Equipped banner"></div>
 ${cosmetics.map(r => {
   const item = cosmetic(r.key)!;
   const active = bag.equipped?.[item.slot as CosmeticSlot] === r.key;
   return `<div class="collector-item">
     ${cosmeticThumb(r.key)}
     <div><strong>${esc(item.title)}</strong><small>${cosmeticLabels[item.slot as CosmeticSlot]}</small></div>
     <button class="secondary-button" data-cosmetic="${r.key}" aria-pressed="${active}"
       aria-label="${active ? "Remove" : "Equip"} ${esc(item.title)}">${active ? "Remove" : "Equip"}</button>
   </div>`;
 }).join("")}</section>` : ""}
 <div class="road-actions">
 <button class="secondary-button" id="inventory-back">Trophy Road</button>
 <button class="secondary-button" id="level-toggle" aria-pressed="${!!profile.useLevels}">Ranked levels · ${profile.useLevels?"Collection":"Tournament (11)"}</button>
 </div>
 <details><summary>Ranked levels and mastery</summary>
 <p>Tap Ranked levels to switch. Collection levels scale your main units and spells. Side towers use their own levels. The King and AI use your average deck level. Practice, Training and friendlies stay at 11.</p>
 <p>Play a card in three ranked wins to bank 1,000 gold and unlock mastery. Further goals use collection levels. Rewards go to the bank.</p></details>
 ${shards.length ? `<details class="inventory-items inventory-shards" ${shards.length <= 3 ? "open" : ""}>
 <summary>Evolution shards · ${shards.length} ${shards.length === 1 ? "card" : "cards"}</summary>
 <div>${shards.map(({id, name}) => {
   const count = bag.shards[id];
   const enabled = isEvolution(id);
   const status = !enabled ? "Evolution unavailable" : count >= 6 ? "Ranked unlocked" : "Training and practice";
   const body = `<img alt="" loading="lazy" src="${formArt(id, CURRENT_RULES, enabled ? "evo" : "")}">
     <span>${esc(name)}${profile.evolution === id ? " · Equipped" : ""}
       <small>${fmt(count)}${enabled && count <= 6 ? "/6" : " shards"} · ${status}</small>
       ${enabled ? `<progress aria-label="${esc(name)} Evolution shards" max="6" value="${Math.min(6, count)}"></progress>` : ""}
     </span>`;
   return enabled ? `<button data-shard-card="${id}" aria-haspopup="dialog">${body}${icon("arrow-right")}</button>`
     : `<div>${body}</div>`;
 }).join("")}</div></details>` : ""}
 <details class="inventory-items inventory-towers">
 <summary>Tower troops · ${towers[profile.towerTroop ?? "princess"].name} equipped</summary>
 <div>${towerIds.map(id => {
   const u = towerUpgradeInfo(bag,id);
   const ready = u.required && u.owned >= u.required && profile.gold >= u.cost;
   return `<button data-inventory-tower="${id}" aria-haspopup="dialog">
     <img alt="" loading="lazy" src="${towerPortrait(id)}">
     <span>${towers[id].name} · Lv. ${u.level}
       <small>${u.required ? fmt(u.owned)+"/"+fmt(u.required)+" copies" : "Max level"}${ready ? " · Ready" : ""}</small>
       ${u.required ? `<progress aria-label="${towers[id].name} copies" max="${u.required}" value="${Math.min(u.owned,u.required)}"></progress>` : ""}
     </span>${icon("arrow-right")}</button>`;
 }).join("")}</div></details>
 ${owned.length ? `<section class="inventory-emotes" aria-label="Unlocked emotes">
 <strong>Emotes</strong>
 ${owned.map(r => `<button data-inventory-emote="${r.at}" aria-haspopup="dialog" aria-label="Preview ${esc(r.key)} emote">
   ${roadRewardArt(r, r.key)}${esc(r.key)}</button>`).join("")}</section>` : ""}
 </div>
 <div class="upgrade-list">${cards
   .map(
     (c) => {
       const payment = upgradePayment(c, bag.gems);
       return `<div class="upgrade-entry" data-upgrade="${c.id}">
 <button class="offer-inspect" data-inspect-upgrade="${c.id}" aria-label="Inspect ${esc(c.name)}" aria-haspopup="dialog">
 <img src="${formArt(c.id, CURRENT_RULES, equippedForm(profile,c.id))}" alt="" loading="lazy"><span aria-hidden="true">i</span></button>
 <div><strong>${esc(c.name)} · Lv. ${c.level}</strong>
 <small>${fmt(c.owned)}${c.required ? "/" + fmt(c.required) : ""} copies · ${bag.wins[c.id] ?? 0}/3 wins</small>
 ${c.required ? `<progress aria-label="Copies for ${esc(c.name)}" value="${Math.min(c.owned,c.required)}" max="${c.required}"></progress>` : ""}
 </div><details class="mastery-list"><summary>Card Mastery</summary></details>
 ${c.required ? `<button class="secondary-button" data-buy="${c.id}" data-payment="${payment}" aria-haspopup="dialog">${payment === "preview" ? "Preview" : "Upgrade"} · ${upgradePrice(c)}</button>` : "<b>Max level</b>"}
 </div>`;
     },
   )
   .join("")}</div></section>`,
    "inventory",
    false,
    opener,
  );
  for (const reward of owned) {
    const button = $(`[data-inventory-emote="${reward.at}"]`);
    button.onclick = () => showEmotePreview(button, reward);
  }
  const disclosure = $("#show-inventory");
  disclosure.onclick = () => {
    expanded = !expanded;
    disclosure.setAttribute("aria-expanded", String(expanded));
    setText(disclosure, expanded ? "Hide inventory" : "Show inventory");
  };
  const rewardView = wireCollectionRewards(points, cursor, rewardPage);
  const towerList = $<HTMLDetailsElement>(".inventory-towers");
  const shardList = document.querySelector<HTMLDetailsElement>(".inventory-shards");
  const redraw = (message: string) => {
    showInventory(message, search.input.value, opener, scope, expanded, rewardView(), wild);
    const updated = document.querySelector<HTMLDetailsElement>(".inventory-shards");
    if (updated && shardList) updated.open = shardList.open;
    $<HTMLDetailsElement>(".inventory-towers").open = towerList.open;
  };
  for (const button of towerList.querySelectorAll<HTMLButtonElement>("[data-inventory-tower]")) {
    button.onclick = () => {
      const id = button.dataset.inventoryTower as TowerTroop;
      const restore = returnToModal(button);
      const before = profile.inventory;
      const equipped = profile.towerTroop;
      showTowers("", undefined, () => {
        if (before === profile.inventory && equipped === profile.towerTroop) return restore();
        redraw("");
        const target = $(`[data-inventory-tower="${id}"]`);
        target.focus({preventScroll:true});
        target.scrollIntoView({block:"center"});
      }, true);
      inspectTower(id);
    };
  }
  if (shardList) shardList.onclick = event => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("[data-shard-card]") : null;
    const id = button?.dataset.shardCard;
    if (!button || !isEvolution(id)) return;
    inspectForm(id, "evo", button, "Back to upgrades", () => {
      redraw("");
      const target = document.querySelector<HTMLElement>(`[data-shard-card="${id}"]`) ?? $("#upgrade-search");
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "center" });
    });
  };
  const updateBanner = () => {
    const preview = $("#equipped-banner");
    const layers = bannerLayers();
    preview.hidden = !layers;
    preview.style.backgroundImage = layers;
  };
  if (cosmetics.length) updateBanner();
  const changeStyle = (id: string, enabled: boolean) => {
    const saved = readProfileUpdate(profile);
    if (saved) {
      Object.assign(profile, saved);
      applyProfilePreferences();
      refreshProfile();
      redraw("Progress changed. Review your collection.");
      return;
    }
    const receipt = applyInventoryAction({ type: "cosmetic", id, enabled });
    if (!receipt) return redraw(purchaseError());
    // A style change leaves the 124 upgrade rows and their mastery disclosures intact.
    for (const control of document.querySelectorAll<HTMLButtonElement>("[data-cosmetic]")) {
      const key = control.dataset.cosmetic!;
      const item = cosmetic(key)!;
      const active = profile.inventory?.equipped?.[item.slot as CosmeticSlot] === key;
      control.setAttribute("aria-pressed", String(active));
      const action = active ? "Remove" : "Equip";
      setText(control, action);
      control.setAttribute("aria-label", action + " " + item.title);
    }
    updateBanner();
    toast(receipt);
  };
  $("#inventory-info").onclick = event => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("[data-try-style], [data-cosmetic]") : null;
    if (button?.dataset.tryStyle) showCosmeticPreview(button, changeStyle);
    else if (button?.dataset.cosmetic) changeStyle(button.dataset.cosmetic, button.getAttribute("aria-pressed") !== "true");
  };
  if (prize) $("#claim-collection").onclick = () => {
    const result = inventoryResult({ type: "collection", at: prize.at });
    redraw(result?.message ?? purchaseError());
    const receipt = $(".road-receipt");
    $(".collection-prize strong").after(receipt);
    if (result?.chest) attachRewardReview(receipt, result.chest);
    receipt.tabIndex = -1;
    receipt.focus({ preventScroll: true });
    receipt.scrollIntoView({ block: "center" });
  };
  $("#level-toggle").onclick=()=>redraw(spend({type:"levels",enabled:!profile.useLevels}));
  $("#inventory-back").onclick = () => showRoad();
  const search = wireCardSearch("#upgrade-search", "[data-upgrade]", row =>
    [CARD_MAP[row.dataset.upgrade as CardId].name], query, row => {
      const id = row.dataset.upgrade as CardId;
      if (wild && (CARD_MAP[id].rarity !== wild || !usable.has(id))) return false;
      return scope === "all" || (scope === "deck" ? profile.deck.includes(id) : ready.has(id));
    }, () => wild ? `No ${wild} upgrades match these filters.` : "No upgrades available without gems.");
  const wildButtons = document.querySelectorAll<HTMLButtonElement>("[data-wild-filter]");
  const selectWild = (value?: WildFilter) => {
    wild = value;
    const matchingReady = wild
      ? cards.filter(c => c.rarity === wild && c.wild && ready.has(c.id)).length
      : ready.size;
    setText($('[data-upgrade-filter="ready"]'), "Ready · " + matchingReady);
    for (const button of wildButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.wildFilter === wild));
    }
    const hint = document.getElementById("wild-hint");
    if (hint) setText(hint, !wild ? "" : bag.wild[wild]
      ? `${wild} Wild Cards are shared and spent before gems.`
      : `No ${wild} Wild Cards left. Clear the filter to see other upgrades.`);
  };
  selectWild(wild);
  for (const button of wildButtons) button.onclick = () => {
    const value = button.dataset.wildFilter as WildFilter;
    selectWild(value === wild ? undefined : value);
    search.refresh();
    button.scrollIntoView({ block: "nearest" });
  };
  const buttons = document.querySelectorAll<HTMLButtonElement>("[data-upgrade-filter]");
  const selectScope = (value: UpgradeFilter) => {
    scope = value;
    for (const item of buttons) item.setAttribute("aria-pressed", String(item.dataset.upgradeFilter === scope));
    search.refresh();
  };
  for (const button of buttons) button.onclick = () => {
    selectScope(button.dataset.upgradeFilter as UpgradeFilter);
    button.scrollIntoView({ block: "nearest" });
  };
  $("#reset-upgrades").onclick = () => {
    search.input.value = "";
    selectWild();
    selectScope("all");
    search.input.focus({ preventScroll: true });
    search.input.scrollIntoView({ block: "nearest" });
  };
  const bank = document.getElementById("mastery-bank");
  if (bank) bank.onclick = () => redraw(spend({type:"bank"}));
  const listRoot = $(".upgrade-list");
  listRoot.addEventListener("toggle", event => {
    const details = event.target;
    if (!(details instanceof HTMLDetailsElement) || !details.open || details.childElementCount > 1) return;
    const id = details.closest<HTMLElement>("[data-upgrade]")!.dataset.upgrade as CardId;
    const {level} = upgradeInfo(bag,id);
    details.insertAdjacentHTML("beforeend", masteryTasks(masteryProgress(id, level, bag)));
    bindMastery(details);
  }, true);
  listRoot.onclick = event => {
    const button = event.target instanceof Element
      ? event.target.closest<HTMLButtonElement>("[data-buy], [data-inspect-upgrade]") : null;
    if (!button || button.disabled) return;
    const id = (button.dataset.buy ?? button.dataset.inspectUpgrade) as CardId;
    const restore = returnToModal(button);
    const masteryOpen = button.closest(".upgrade-entry")?.querySelector("details")?.open;
    if (button.dataset.inspectUpgrade) {
      const { inventory, gold } = profile;
      const back = () => {
        const saved = readProfileUpdate(profile);
        if (saved) {
          Object.assign(profile, saved);
          applyProfilePreferences();
          refreshProfile();
        }
        if (!saved && profile.inventory === inventory && profile.gold === gold) return restore();
        // An upgrade can change the sort order or remove every matching card.
        redraw("");
        const row = $(`[data-upgrade="${id}"]`);
        if (masteryOpen && !row.hidden) row.querySelector("details")!.open = true;
        const target = row.hidden
          ? document.querySelector<HTMLElement>('[data-upgrade]:not([hidden]) [data-inspect-upgrade]') ??
            document.querySelector<HTMLElement>('[data-wild-filter][aria-pressed="true"]') ?? $("#upgrade-search")
          : row.querySelector<HTMLElement>("[data-inspect-upgrade]")!;
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "center" });
      };
      showCard(id, back, "Back to upgrades", {
        form: equippedForm(profile, id),
        allowUpgrade: true,
        collectionLevel: true,
        afterRender: () => $("#card-back").setAttribute("data-dismiss-back", ""),
      });
      return;
    }
    confirmCardUpgrade(id, (message, purchased) => {
      if (!message) return restore();
      // The sort order and Ready filter both change when shared materials are spent.
      // Anchor the receipt to the card's new position, or the remaining results.
      redraw(`${CARD_MAP[id].name} · ${message} · ${fmt(profile.gold)} gold · ${fmt(profile.inventory?.gems ?? emptyInventory().gems)} gems`);
      const receipt = $(".road-receipt");
      if (!purchased) receipt.classList.add("upgrade-warning");
      const row = $(`[data-upgrade="${id}"]`);
      if (row.hidden) {
        $(".search-status").after(receipt);
      } else {
        const mastery = row.querySelector("details")!;
        if (masteryOpen) mastery.open = true;
        mastery.before(receipt);
      }
      receipt.tabIndex = -1;
      receipt.focus({ preventScroll: true });
      receipt.scrollIntoView({ block: "center", inline: "nearest" });
    });
  };
}
function refreshBattlefieldHeading() {
  const id = screen === "lobby" || !battle
    ? arenaAt(profile.trophies).number
    : battle.battlefield ?? (battle.mode === "training" ? 0 : 1);
  const name = id ? arenas[id - 1].name : "Training Camp";
  setText($(".arena-heading .eyebrow"), id ? `ARENA ${id}` : "TRAINING");
  const heading = $(".arena-heading h1");
  setText(heading, name);
  heading.classList.toggle("long-arena-name", name.length > 14);
}
let rewardAlarm: number | undefined;
function refreshProfile() {
  refreshBattlefieldHeading();
  refreshSaveStatus();
  const banner = $(".player-card");
  const layers = bannerLayers();
  banner.classList.toggle("has-banner", !!layers);
  banner.style.backgroundImage = layers;
  const current = arenaAt(profile.trophies);
  const next = arenas[current.number];
  if (milestone.dataset.arena !== String(current.number)) {
    milestone.dataset.arena = String(current.number);
    $(".stadium-art image").setAttribute(
      "href",
      `${import.meta.env.BASE_URL}assets/ladder/arena${current.number}.png`,
    );
    milestone.innerHTML = next
      ? `<img src="${import.meta.env.BASE_URL}assets/ladder/arena${next.number}.png" alt=""/><div><small>NEXT ARENA</small><b>${esc(next.name)}</b><span>${icon("lock-keyhole")} ${fmt(next.floor)} trophies</span></div>`
      : `<div><small>FINAL ARENA</small><b>${esc(current.name)}</b><span>${fmt(trophyCap)} trophy limit</span></div>`;
    setText($(".road-caption span"), current.name);
    setText($(".road-line b"), String(current.number));
    setText($(".road-line b:last-child"), next ? String(next.number) : "★");
  }
  refreshWalletRewards();
  $("#gold").textContent = fmt(profile.gold);
  $("#trophies").textContent = fmt(profile.trophies);
  document
    .querySelectorAll(".player-name")
    .forEach(
      (e) =>
        (e.textContent = e.closest(".match-bottom")
          ? screen === "replay"
            ? (replayOwnerName ?? profile.name)
            : screen === "battle"
              ? battlePlayerName
              : profile.name
          : profile.name),
    );
  $("#road-progress").style.width =
    `${Math.min(100, ((profile.trophies - current.floor) / (current.upper - current.floor)) * 100)}%`;
  const progress = `${fmt(profile.trophies)} / ${fmt(current.upper)}`;
  setText($("#road-count"), progress);
  setText($("#stadium-trophies"), progress);
  const slots = $("#chest-slots");
  const chestTypes = JSON.stringify(profile.chests);
  if (slots.dataset.chestTypes !== chestTypes) {
    slots.dataset.chestTypes = chestTypes;
    setText($("#chest-count"), `${profile.chests.length} / ${CHEST_SLOTS}`);
    slots.innerHTML = Array.from({ length: CHEST_SLOTS }, (_, i) => {
      const type = profile.chests[i] && chestName(profile.chests[i]);
      return type
        ? `<button class="chest-slot filled ${type}" data-chest="${i}" aria-label="Open ${chestTitle(type).toLowerCase()}"><img src="${import.meta.env.BASE_URL}assets/chests/${chestArt(type)}.png" alt=""/><span>Open chest</span><b>${type === "star" ? "crown" : type}</b></button>`
        : `<div class="chest-slot empty">${i === 0 ? `<img src="${import.meta.env.BASE_URL}assets/chests/cycle-wooden.png" alt=""/>` : icon("plus")}<b>${i === 0 ? "Win a battle" : "Empty slot"}</b></div>`;
    }).join("");
    slots
      .querySelectorAll<HTMLButtonElement>("[data-chest]")
      .forEach(bindChest);
  }
  refreshDeck();
}
function refreshWalletRewards() {
  if (rewardAlarm !== undefined) window.clearTimeout(rewardAlarm);
  const chests = profile.inventory?.lessonChests ?? [];
  const now = Date.now();
  const pending = chests.filter(time => time > now);
  const ready = chests.some(time => time > 0 && time <= now);
  const today = shopDay();
  const free = shopOffers(profile, today).some(o => !o.sold && !o.gold && !o.gems);
  const reward = collectionRewardReady();
  const shopButton = $('[data-nav="shop"]');
  const upgrades = $('[data-nav="upgrades"]');
  shopButton.classList.toggle("reward-ready", free);
  upgrades.classList.toggle("reward-ready", reward);
  shopButton.setAttribute("aria-label", free ? "Shop, free offer available" : "Shop");
  upgrades.setAttribute("aria-label", reward ? "Upgrades, collection reward ready" : "Upgrades");
  if (!free) pending.push((today + 1) * 86400000);
  if (pending.length)
    rewardAlarm = window.setTimeout(refreshWalletRewards, Math.min(2147483647, Math.min(...pending) - now));
  const button = document.querySelector("#open-lessons");
  if (button) button.textContent = "Training Camp · " + (ready ? "Chest ready" : chests.length + "/" + lessons.length);
  wallet.classList.toggle(
    "reward-ready",
    ready || !!profile.inventory?.bank || reward ||
      milestones.some(r => r.at <= Math.max(profile.trophies, profile.best) && !profile.inventory?.claimed.includes(r.at)),
  );
  const gems = fmt(profile.inventory?.gems ?? emptyInventory().gems);
  setText($("#gems"), gems);
  wallet.setAttribute("aria-label", `Trophy Road, ${fmt(profile.gold)} gold, ${gems} gems${ready ? ", Training Camp chest ready" : ""}`);
}
function applyProfilePreferences() {
  audio.setVolumes(profile.soundVolume, profile.musicVolume);
  audio.setEnabled(profile.sound);
  audio.musicEnabled = profile.music;
  emotes.setMuted(profile.emotesMuted, false);
  refreshSound();
}
function syncIdleProfile() {
  if (!initialized || screen !== "lobby" || modalKey || network.room) return;
  const saved = readProfileUpdate(profile);
  if (!saved) return;
  const active =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  const attribute = ["data-deck", "data-card-info"].find((name) =>
    active?.hasAttribute(name),
  );
  const selector = active?.id
    ? `#${CSS.escape(active.id)}`
    : attribute
      ? `[${attribute}="${CSS.escape(active!.getAttribute(attribute)!)}"]`
      : null;
  Object.assign(profile, saved);
  applyProfilePreferences();
  refreshProfile();
  if (active && !active.isConnected) {
    if (active.dataset.chest !== undefined) {
      const target = chestReturnTarget(Number(active.dataset.chest));
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "nearest", inline: "nearest" });
      return;
    }
    const replacement = selector
      ? document.querySelector<HTMLElement>(selector)
      : null;
    (replacement ?? $("#battle-button")).focus({ preventScroll: true });
    revealLobbyDeckControl(replacement);
  }
}
const practiceDeckNote = "Ranked decks allow up to two Champions. This deck plays in practice without trophies or rewards.";
function rankedSolo() {
  return mode !== "training" && !exceedsChampionLimit(profile.deck);
}

function soloEvolution(id?: Evolution) {
  if (!id || !rankedSolo()) return id;
  return (profile.inventory?.shards[id] ?? 0) >= 6 ? id : undefined;
}

function refreshBattleFormNote() {
  const note = $("#battle-form-note");
  const id = profile.evolution;
  if (mode !== "training" && exceedsChampionLimit(profile.deck)) {
    setText(note, "Practice · No trophies");
    note.hidden = false;
    battleButtonEl.title = practiceDeckNote;
    battleButtonEl.setAttribute("aria-describedby", note.id);
  } else if (id && profile.deck.includes(id) && !soloEvolution(id)) {
    const shards = profile.inventory?.shards[id] ?? 0;
    setText(note, `Evo locked · ${shards}/6`);
    note.hidden = false;
    battleButtonEl.title = `${CARD_MAP[id].name} will use its base form. Collect six shards or switch to Training.`;
    battleButtonEl.setAttribute("aria-describedby", note.id);
  } else {
    note.hidden = true;
    setText(note, "");
    battleButtonEl.removeAttribute("title");
    battleButtonEl.removeAttribute("aria-describedby");
  }
}

function refreshDeck() {
  refreshBattleFormNote();
  if (screen === "lobby" && arenaPreview.getAttribute("aria-pressed") === "true") refreshLobbyBattle();
  const tabs = $("#deck-tabs");
  const disabled = screen !== "lobby";
  const deckName =
    PRESETS.find((preset) => profile.deck.every((id) => preset.deck.includes(id)))
      ?.name ?? "Custom deck";
  const tabKey = String(profile.decks.length);
  if (tabs.dataset.deckTabs !== tabKey) {
    tabs.dataset.deckTabs = tabKey;
    tabs.innerHTML =
      profile.decks
        .map(
          (_, i) =>
            `<button data-deck="${i}" aria-label="Battle deck ${i + 1}">${i + 1}</button>`,
        )
        .join("") + "<span></span>";
    tabs.querySelectorAll<HTMLButtonElement>("[data-deck]").forEach(
      (e) =>
        (e.onclick = () => {
          if (screen !== "lobby") return;
          if (!selectSavedDeck(profile, Number(e.dataset.deck))) return;
          network.updatePlayer({ name: profile.name, deck: profile.deck });
          applyProfilePreferences();
          refreshProfile();
          e.focus({ preventScroll: true });
          revealLobbyDeckControl(e);
          audio.play("button_click_02");
        }),
    );
  }
  tabs.querySelectorAll<HTMLButtonElement>("[data-deck]").forEach((button) => {
    const active = Number(button.dataset.deck) === profile.activeDeck;
    if (button.classList.contains("active") !== active)
      button.classList.toggle("active", active);
    setAttribute(button, "aria-pressed", String(active));
    if (button.disabled !== disabled) button.disabled = disabled;
  });
  setText(tabs.querySelector("span")!, deckName);
  const preview = $("#deck-preview");
  const level = rankedSolo() ? rankedLevel : () => undefined;
  const deckKey = [profile.hero, profile.evolution, ...profile.deck, ...profile.deck.map(level)].join(",");
  if (preview.dataset.deckCards !== deckKey) {
    preview.dataset.deckCards = deckKey;
    preview.innerHTML = profile.deck
      .map((id) => cardHTML(id, `data-card-info="${id}"`, "", CURRENT_RULES, equippedForm(profile,id), level(id)))
      .join("");
    preview
      .querySelectorAll<HTMLButtonElement>("[data-card-info]")
      .forEach((e) => {
        e.onclick = () =>
          showCard(e.dataset.cardInfo as CardId, undefined, undefined, {
            opener: e,
            allowUpgrade: true,
            allowPracticeTrial: isHero(e.dataset.cardInfo) || isEvolution(e.dataset.cardInfo),
            form: equippedForm(profile,e.dataset.cardInfo as CardId),
            level: level(e.dataset.cardInfo as CardId),
          });
      });
    nativeCards.hydrate(preview);
  }
  setText($("#average-elixir"), deckAverageCostLabel(profile.deck));
  setText($(".deck-number"), `0${profile.activeDeck + 1}`);
  ($("#edit-deck") as HTMLButtonElement).disabled = screen !== "lobby";
  ($("#share-deck") as HTMLButtonElement).disabled = screen !== "lobby";
}
function unlockClock(seconds: number) {
  return seconds < 3600 ? clock(seconds) :
    Math.floor(seconds / 3600) + "h " + Math.floor(seconds % 3600 / 60) + "m";
}

// The long clock drops a minute just below each whole minute. Gem prices
// change at whole ten-minute boundaries, one second before that display tick.
function nextChestTick(readyAt: number, seconds: number, showPrice = true) {
  const clockChange = seconds < 3600 ? seconds - 1 : seconds - seconds % 60 - 1;
  const priceChange = showPrice ? nextChestPriceChange(seconds) : 0;
  return Math.max(1, readyAt - Date.now() - Math.max(clockChange, priceChange) * 1000);
}

function bindChest(button: HTMLButtonElement) {
  const index = Number(button.dataset.chest);
  const slot = profile.chests[index];
  button.onclick = () => claimChest(index);
  if (typeof slot === "string" || !unlockRemaining(slot)) return;
  const label = button.querySelector("span")!;
  const title = chestTitle(chestName(slot));
  const update = () => {
    if (!button.isConnected) return;
    const seconds = unlockRemaining(slot);
    const text = !seconds ? "Open chest" : slot.readyAt ? unlockClock(seconds) : "Unlock";
    setText(label, text);
    button.setAttribute("aria-label", !seconds ? "Open " + title.toLowerCase() :
      (slot.readyAt ? title + " ready in " : "Unlock " + title.toLowerCase() + " in ") + unlockClock(seconds));
    if (seconds && slot.readyAt) setTimeout(update, nextChestTick(slot.readyAt, seconds));
  };
  update();
}

function chestReturnTarget(index: number) {
  const nextIndex = Math.min(index, profile.chests.length - 1);
  return (
    $("#chest-slots").querySelector<HTMLButtonElement>(
      `[data-chest="${nextIndex}"]`,
    ) ?? $("#chest-title")
  );
}
function showChestTimer(index: number, opener: HTMLElement, refreshed = false) {
  const slot = profile.chests[index];
  if (typeof slot === "string" || !slot.readyAt) return;
  const readyAt = slot.readyAt;
  const name = chestName(slot);
  const balance = profile.inventory?.gems ?? emptyInventory().gems;
  const duration = unlockSeconds(slot);
  const [low, high] = chestGoldRange(slot);
  const gold = low === high ? fmt(low) : fmt(low) + "–" + fmt(high);
  const cards = victoryCardInfo(name, slot.arena)?.count;
  modal(chestTitle(name), `<section class="road-details">
    <div class="upgrade-card-heading"><img src="${import.meta.env.BASE_URL}assets/chests/${chestArt(name)}.png" alt="">
      <div class="chest-unlock-info">
        <small>Arena ${slot.arena} · <span>${gold} gold</span>${cards ? ` · <span>${fmt(cards)} cards</span>` : ""}</small>
        <h3 id="chest-countdown"></h3>
        <progress aria-label="Chest unlock progress" max="${duration}"></progress>
      </div></div>
    <p id="chest-price" role="status"></p>
    <button id="finish-chest" aria-describedby="chest-price" class="primary-button"></button>
    <button id="wait-chest" class="secondary-button">Keep unlocking</button>
    </section>`, "chest-timer", false, opener);
  const finish = $<HTMLButtonElement>("#finish-chest");
  const countdown = $("#chest-countdown");
  const progress = $<HTMLProgressElement>(".chest-unlock-info progress");
  const priceLabel = $("#chest-price");
  let price = chestSpeedUp(slot)!;
  finish.onclick = () => {
    if (!finish.isConnected || finish.disabled) return;
    closeModal();
    claimChest(index, { ...price, quotedBalance: balance });
  };
  const update = () => {
    if (!finish.isConnected) return;
    price = chestSpeedUp(slot)!;
    const remaining = balance - price.gems;
    progress.value = Math.max(0, duration - price.seconds);
    setText(countdown, price.seconds ? unlockClock(price.seconds) + " left" : "Ready to open");
    setText(priceLabel, !price.gems ? "No gems needed." : remaining < 0
      ? `You have ${fmt(balance)} gems. You need ${fmt(-remaining)} more to open now.`
      : `${refreshed ? "Balance changed" : "Gem balance"} · ${fmt(balance)} → ${fmt(remaining)}`);
    setText(finish, price.gems ? `Open now · ${fmt(price.gems)} ${price.gems === 1 ? "gem" : "gems"}` : "Open free");
    if (finish.disabled !== (remaining < 0)) finish.disabled = remaining < 0;
    if (price.seconds) setTimeout(update, nextChestTick(readyAt, price.seconds));
    else $("#wait-chest").textContent = "Later";
  };
  $("#wait-chest").onclick = closeModal;
  update();
}
function claimChest(index: number, quote?: ChestQuote) {
  const result = claimSavedChest(profile, index, quote);
  applyProfilePreferences();
  refreshProfile();
  const returnTarget = chestReturnTarget(index);
  if (result.status === "changed") {
    toast("Chest slots changed in another tab. Choose a current chest.");
    returnTarget.focus({ preventScroll: true });
    returnTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
    return;
  }
  const reward = result.reward;
  if (!reward) {
    if (result.status === "busy") toast("Another chest is unlocking.");
    if (result.status === "waiting") return showChestTimer(index, returnTarget);
    if (result.status === "funds") return showChestTimer(index, returnTarget, true);
    if (result.status === "unsaved") toast("Could not save. No gems spent.");
    if (result.status === "started")
      toast(chestTitle(chestName(profile.chests[index])) + " ready in " + unlockClock(unlockRemaining(profile.chests[index])));
    returnTarget.focus({ preventScroll: true });
    return;
  }
  audio.play("gold_chest_open_01");
  let count = 0, crystals = 0;
  for (const stack of reward.stacks) {
    if (stack.kind === "crystals") crystals += stack.count;
    else count += stack.count;
  }
  const cardSummary = count ? `<span>${icon("layers-2")}<b>+${fmt(count)}</b><small>${count===1?"Card":"Cards"}</small></span>` : "";
  const crystalSummary = crystals ? `<span><img src="${crystalArt}" alt=""><b>+${fmt(crystals)}</b><small>Crystals</small></span>` : "";
  const summary = cardSummary + crystalSummary ||
    `<span>${icon("crown")}<b>Well played!</b><small>Reward claimed</small></span>`;
  const wallet = reward.gold ? `${fmt(reward.gold)} to wallet · ` : "";
  const message = reward.banked ? `${wallet}${fmt(reward.banked)} gold sent to your bank.` : "Added to your wallet.";
  const items = reward.stacks.length ? `<ul class="chest-cards" aria-label="${crystals ? "Rewards received" : "Cards received"}">
    ${reward.stacks.map(chestStackHTML).join("")}</ul>` : "";
  modal(
    reward.stacks.length ? "Rewards" : "Victory tastes golden.",
    `<div class="chest-reward">
      <div class="reward-art"><div class="reward-rays"></div><img class="reward-chest" src="${import.meta.env.BASE_URL}assets/chests/${chestArt(reward.type)}.png" alt=""></div>
      <div class="reward-copy"><h3>${chestTitle(reward.type)}</h3><p>${message}</p></div>
      <div class="reward-items"><span>${icon("coins")}<b>+${fmt(reward.gold+reward.banked)}</b><small>Gold</small></span>${summary}</div>
      ${items}
      <button class="primary-button" id="claim-done">Done ${icon("check")}</button>
    </div>`,
    "chest",
    false,
    returnTarget,
  );
  bindChestStacks(reward.stacks);
  void playChestOpening(reward.type, $<HTMLImageElement>(".reward-chest"), reduceArenaMotion);
  $("#claim-done").onclick = closeModal;
}

// While the stadium covers the field, defer rebuilding it until it is revealed.
let lobbyBattleKey = "";
function refreshLobbyBattle(force = false) {
  const battlefield = arenaAt(profile.trophies).number;
  const collectorSkin = profile.inventory?.equipped?.skin ? true : undefined;
  const towerTroop = profile.towerTroop ?? "princess";
  const opponentTower = profile.inventory?.opponentTower ?? "princess";
  const ranked = profile.useLevels && rankedSolo();
  const levels = ranked ? deckLevels(profile.deck, profile.inventory?.levels ?? {}) : undefined;
  const towerLevel = ranked ? towerUpgradeInfo(profile.inventory ?? emptyInventory(), towerTroop).level : undefined;
  const key = [battlefield, collectorSkin, towerTroop, opponentTower, towerLevel,
    ...profile.deck, ...profile.deck.map(id => levels?.[id])].join(",");
  if (!force && key === lobbyBattleKey) return;
  lobbyBattleKey = key;
  battle = new Battle({
    ai: false, seed: 1, battlefield, collectorSkin, deck: profile.deck,
    towerTroop, opponentTower, levels, towerLevel,
  });
  arena.setBattle(battle, "lobby");
  arena.requestFrame();
}
function lobby() {
  enterLobby(false);
}
function enterLobby(keepPeerConnection: boolean) {
  cancelReplaySeeks();
  deploymentFeedback.reset();
  practiceMatch = null;
  practiceRewind = null;
  practiceDeckChoice = null;
  practicePreviousDeck = undefined;
  practiceOpponentSearch = "";
  clearKeyboardAim(true);
  resetEnding();
  // A friend who connects while a replay plays is still waiting in the room.
  if (!keepPeerConnection && initialized && (multiplayer || (network.room && screen !== "replay")))
    network.leave();
  friendWaiting = false;
  multiplayer = false;
  networkBattleCode = "";
  networkReplay = undefined;
  replayTimeline = null;
  peerStatusEl.classList.add("hidden");
  $("#pause-button").setAttribute("aria-label", "Pause battle");
  screen = "lobby";
  setAttribute(arena.renderer.domElement, "tabindex", "-1");
  syncKeyboardArena();
  selected = -1;
  paused = false;
  speed = 1;
  audio.setRate(speed);
  $(".match-bottom .competitor div > span").textContent = "Browser kingdom";
  resultShown = false;
  replayData = null;
  replayRecord = null;
  resetReplayStudy();
  replayOwnerName = null;
  replayRecordedName = null;
  replayOpponentView = false;
  replayReturn = null;
  practiceSetupBack = null;
  accumulator = 0;
  audio.preloadEffects([]);
  audio.stopMusic();
  audio.stopEffects();
  announcements.reset();
  intro.skip();
  document.body.classList.remove("in-battle", "in-replay");
  arena.showPlacement(null, null);
  closeModal();
  refreshLobbyBattle(true);
  arenaPreview.setAttribute("aria-pressed", "false");
  $(".lobby-bottom").classList.remove("hidden");
  $("#lobby-footer").classList.remove("hidden");
  $("#battle-tray").classList.add("hidden");
  $(".replay-controls").classList.add("hidden");
  $("#replay-side").classList.add("hidden");
  document
    .querySelectorAll(".match-top,.match-bottom,.match-crowns")
    .forEach((e) => e.classList.add("hidden"));
  $("#lesson-target").hidden = true;
  $("#deploy-hint").classList.add("hidden");
  $(".mode-select").classList.remove("hidden");
  refreshProfile();
}
function startBattle(
  online = false,
  practice: PracticeOpponent | null = null,
  openingSeed?: number,
  lesson?: number,
) {
  if (!online && !graphicsAvailable) {
    toast("Wait for the arena graphics to recover before starting a battle.");
    return;
  }
  if (practice?.openingSeed !== undefined) openingSeed = practice.openingSeed;
  if (!online && !lesson && !aiThink) {
    openingSeed ??= Math.floor(Math.random() * 2147483646) + 1;
    modal(
      "Preparing opponent",
      '<p class="room-note" role="status">Loading solo play…</p><button class="secondary-button" id="cancel-ai">Cancel</button>',
      "ai",
    );
    $("#cancel-ai").onclick = closeModal;
    const revision = modalRevision;
    const current = () => modalKey === "ai" && modalRevision === revision;
    void ensureAI().then(
      () => {
        if (current()) startBattle(false, practice, openingSeed);
      },
      () => {
        if (!current()) return;
        modal(
          "Opponent unavailable",
          '<p class="room-note">Check your connection and try again. If this continues, reload the game. Your battle has not started.</p><button class="primary-button" id="retry-ai">Retry</button><button class="secondary-button" id="cancel-ai">Back to lobby</button>',
          "ai",
        );
        $("#retry-ai").onclick = () =>
          startBattle(false, practice, openingSeed);
        $("#cancel-ai").onclick = lobby;
      },
    );
    return;
  }
  cancelReplaySeeks();
  deploymentFeedback.reset();
  clearKeyboardAim(true);
  replayOwnerName = null;
  replayRecordedName = null;
  replayOpponentView = false;
  replayReturn = null;
  practiceSetupBack = null;
  const loadout = online ? network.loadout : null;
  battlePlayerName = online
    ? (loadout?.name ??
      network.room?.players.find((p) => p.team === network.team)?.name ??
      profile.name)
    : profile.name;
  $(".match-bottom .player-name").textContent = battlePlayerName;
  resetEnding();
  if (!online) network.leave();
  multiplayer = online;
  emotes.setRewards(profile.inventory?.claimed ?? []);
  networkReplay = undefined;
  replayTimeline = null;
  closeModal();
  if (!online && !practice && !lesson && mode !== "training" && exceedsChampionLimit(profile.deck)) {
    // Retain the chosen pace and opponent draw, and use ordinary practice
    // controls, tournament levels and reward handling.
    openingSeed ??= Math.floor(Math.random() * 2147483646) + 1;
    practice = { ...soloOpponent(openingSeed, mode, previousSoloOpponent(profile.history)), mode };
  }
  practiceMatch =
    !online && practice
      ? {
          ...practice,
          deck: [...practice.deck],
          playerDeck: [...(practice.playerDeck ?? profile.deck)],
          ...(practice.selection
            ? {
                selection: {
                  ...practice.selection,
                  ...(practice.selection.previousDeck
                    ? {
                        previousDeck: {
                          ...practice.selection.previousDeck,
                          deck: [...practice.selection.previousDeck.deck],
                        },
                      }
                    : {}),
                },
              }
            : {}),
        }
      : null;
  screen = "battle";
  setAttribute(arena.renderer.domElement, "tabindex", "0");
  paused = false;
  speed = practiceMatch ? practiceSpeed : 1;
  audio.setRate(speed);
  syncPracticeSpeedCaption();
  audio.stopEffects();
  announcements.reset();
  selected = -1;
  accumulator = 0;
  resultShown = false;
  replayData = null;
  eventCursor = 0;
  document.body.classList.add("in-battle");
  window.scrollTo(0, 0);
  document.body.classList.remove("in-replay");
  const seed = openingSeed ?? Math.floor(Math.random() * 2147483646) + 1;
  const opponent = online
    ? undefined
    : (practiceMatch ??
      soloOpponent(seed, mode, previousSoloOpponent(profile.history)));
  const selection = practiceMatch?.selection;
  const forms = practiceForms(selection?.playerChoice, selection?.previousDeck);
  const classicEvos = practiceMatch?.format === "classic" && practiceMatch.classicPool === "evolution"
    ? { evolution: classicEvolution(practiceMatch.playerDeck!), opponentEvolution: classicEvolution(practiceMatch.deck) }
    : undefined;
  battle = new Battle(lesson ? { ...lessonOptions(lesson, profile.inventory?.levels), showPayments: true } : {
    collectorSkin: !online && profile.inventory?.equipped?.skin === "1057" ? true : undefined,
    battlefield: online ? undefined : (practiceMatch?.mode ?? mode) === "training"
      ? 0 : arenaAt(profile.trophies).number,
    trackMastery: !online && !practiceMatch && mode!=="training",
    showPayments: true,
    levels: !online && !practiceMatch && mode !== "training" && profile.useLevels
      ? deckLevels(profile.deck,profile.inventory?.levels??{}) : undefined,
    hero: online || practiceMatch?.format || practiceMatch?.openingSeed !== undefined ? undefined : forms.hero,
    evolution: online || practiceMatch?.format || practiceMatch?.openingSeed !== undefined
      ? undefined : practiceMatch ? forms.evolution : soloEvolution(forms.evolution),
    opponentEvolution: practiceMatch?.recordedEvolution,
    ...classicEvos,
    opponentTower: online || practiceMatch?.format || practiceMatch?.openingSeed !== undefined ? undefined : profile.inventory?.opponentTower,
    towerLevel: !online && !practiceMatch && mode!=="training" && profile.useLevels
      ? towerUpgradeInfo(profile.inventory??emptyInventory(),profile.towerTroop??"princess").level : undefined,
    towerTroop: online || practiceMatch?.format || practiceMatch?.openingSeed !== undefined ? undefined : profile.towerTroop,
    deck: loadout?.deck ?? practiceMatch?.playerDeck ?? profile.deck,
    enemyDeck: opponent?.deck,
    mode: online ? (network.room?.mode ?? mode) : (practiceMatch?.mode ?? mode),
    pacing:
      !online && !practiceMatch && mode === "classic" ? "standard" : undefined,
    ai: !online,
    think: !online ? aiThink : undefined,
    seed,
  });
  refreshBattlefieldHeading();
  // Daily challenges have a fixed opening and track complete attempts.
  practiceRewind =
    practiceMatch && practiceMatch.openingSeed === undefined
      ? new PracticeRewind(battle)
      : null;
  if (!online) {
    arena.setBattle(battle);
    preloadBattleEffects();
  }
  opponentName = online
    ? (network.room?.players.find((p) => p.team !== network.team)?.name ??
      "Opponent")
    : lesson ? `Royal Trainer · ${lesson}/${lessons.length}` : opponent!.name;
  $(".competitor.enemy b").textContent = opponentName;
  $(".competitor.enemy div > span").textContent = online
    ? "Friendly battle"
    : lesson ? "Training Camp" : practiceMatch
      ? `${practiceMatch.style} · ${modeNames[practiceMatch.mode]} · Practice AI`
      : `${opponent!.style} · AI opponent`;
  $("#pause-button").setAttribute(
    "aria-label",
    online ? "Battle options" : "Pause battle",
  );
  peerStatusEl.classList.toggle("hidden", !online);
  $(".lobby-bottom").classList.add("hidden");
  $("#lobby-footer").classList.add("hidden");
  $("#battle-tray").classList.remove("hidden");
  resetDeploymentHints();
  document
    .querySelectorAll(".match-top,.match-bottom,.match-crowns")
    .forEach((e) => e.classList.remove("hidden"));
  $(".mode-select").classList.add("hidden");
  $("#deploy-hint").classList.remove("hidden");
  $(".replay-controls").classList.add("hidden");
  $("#replay-side").classList.add("hidden");
  refreshDeck();
  intro.start(battlePlayerName, battle.mode, opponentName);
  if (lesson === 1) intro.skip();
  elixir.reset(battle.time, battle.players.blue.elixir, battle.multiplier);
  nativeCards.reset(battle.time, battle.players.blue.hand);
  matchHud.reset(arena.effectTime, crownCounts());
  updateBattleUI(true);
  if (!profile.seenTutorial) {
    markTutorialSeen(profile);
    applyProfilePreferences();
    refreshProfile();
  }
  if (graphicsAvailable) audio.startMusic(battle.time);
}
const peerStatusEl = $("#connection-status");
const arenaTitleEl = $(".arena-heading > div");
const matchTopEl = $(".match-top");
const matchClockEl = $("#match-clock");
const phaseLabelEl = $("#phase-label");
const matchTimerEl = $(".match-timer");
const blueCrownsEl = $("#blue-crowns");
const redCrownsEl = $("#red-crowns");
const opponentElixir = $("#opponent-elixir");
const opponentAmount = $("#opponent-elixir strong");
const handEl = $("#hand");
const dragCardEl = $("#drag-card");
const handCaptionEl = $("#hand-caption");
const replayClockEl = $("#replay-clock");
const replayFrameFeedbackEl = $("#replay-frame-feedback");
const nextCardPicture = $(".next-card-picture");
const nextCardImgEl = $("#next-card-img");
const nextCardCostEl = $("#next-card-cost");
const nextCardNativeEls = Array.from(
  document.querySelectorAll<HTMLElement>(".next-card [data-native-card]"),
);
let uiClockSec = -1;
let uiOvertime: boolean | null = null;
let uiUrgent: boolean | null = null;
let uiBlueCrowns = -1;
let uiRedCrowns = -1;
let nextDrawReady = Infinity;
let lastDrawTick = -1;
let uiNextId: CardId | null = null;
let uiNextCost: number | null | undefined = undefined;
let uiNextForm: CardForm = "";
let uiNextCycle = "";
let uiNextMirror: string | null = null;
let lastKeyboardArenaMode = -1;
interface HandSlotCache {
  badge: string;
  el: HTMLButtonElement;
  drawTicks?: number;
  drawDuration?: number;
  costEl: HTMLElement | null;
  id: CardId;
  cost: number | null;
  mirror: string;
  screen: string;
  disabled: boolean | null;
  unaffordable: boolean | null;
  selected: boolean | null;
}
const handSlotCache: HandSlotCache[] = [];
const handTemplate = document.createElement("template");

function createHandSlot(el: HTMLButtonElement, id: CardId): HandSlotCache {
  return {
    el,
    badge: el.dataset.cycle ?? "",
    costEl: el.querySelector<HTMLElement>(".cost"),
    id,
    cost: -999,
    mirror: "\0",
    screen: "",
    disabled: null,
    unaffordable: null,
    selected: null,
  };
}

function syncHandSlot(i: number, id: CardId, form: CardForm): HandSlotCache {
  const previous = handEl.children.item(i) as HTMLButtonElement | null;
  if (previous?.dataset.nativeCard === id &&
      previous.dataset.cardVersion === String(battle.rulesVersion)) {
    const cached = handSlotCache[i];
    return cached?.el === previous ? cached : createHandSlot(previous, id);
  }
  handTemplate.innerHTML = cardHTML(
    id, `data-slot="${i}" aria-keyshortcuts="${i + 1}"`,
    `hand-card ${selected === i ? "selected" : ""}`, battle.rulesVersion, form,
  );
  const e = handTemplate.content.firstElementChild as HTMLButtonElement;
  if (previous) previous.replaceWith(e);
  else handEl.append(e);
  e.addEventListener("click", (event) => {
    if (screen === "replay") {
      inspectReplayCard(Number(e.dataset.slot));
      return;
    }
    if (event.detail === 0 && screen === "battle" && !paused)
      selectCard(Number(e.dataset.slot), true);
  });
  e.addEventListener("pointerdown", (event) => {
    if (
      !graphicsAvailable ||
      screen !== "battle" ||
      paused ||
      intro.clock.blocking
    )
      return;
    if (e.disabled || !event.isPrimary || event.button !== 0 || pointerDown) return;
    clearKeyboardAim();
    // Touch retains rejected targets after pointerleave. A fresh hand press
    // starts a new aim, even if the previous card was never deployed.
    hover = null;
    activeSlot = Number(e.dataset.slot);
    pointerDown = true;
    activePointerId = event.pointerId;
    pointerStart = { x: event.clientX, y: event.clientY };
    selectCard(activeSlot);
    // Keep receiving the release even if a mouse leaves the game window.
    if (event.isTrusted) e.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  return createHandSlot(e, id);
}

function updateDrawClock(slot: HandSlotCache, index: number, ticks: number) {
  const duration = ticks ? battle.drawDurationTicks("blue", index) : 0;
  if (slot.drawTicks === ticks && slot.drawDuration === duration) return;
  if (ticks) {
    setAttribute(slot.el, "data-draw-seconds", String(Math.ceil(ticks * STEP)));
    slot.el.style.setProperty("--draw-sweep", `${(ticks * 360) / duration}deg`);
  } else if (slot.drawTicks) {
    slot.el.removeAttribute("data-draw-seconds");
    slot.el.style.removeProperty("--draw-sweep");
  }
  slot.drawTicks = ticks;
  slot.drawDuration = duration;
}

const abilityBar = $("#champion-abilities");
const abilityButtons = new Map<Hero | Champion, HTMLButtonElement>();
const visibleAbilities = new Set<string>();
const activeEffects = new Map<Hero | Champion, HTMLElement>();
const visibleEffects = new Set<Hero | Champion>();

function showAbilityStatus(id: Hero | Champion, status: AbilityStatus, button?: HTMLButtonElement) {
  let node: HTMLElement | undefined = button ?? activeEffects.get(id);
  if (!node) {
    node = document.createElement("div");
    node.dataset.activeAbility = id;
    node.setAttribute("role", "img");
    node.innerHTML = abilityIcon(id) + "<span></span><b></b>";
    activeEffects.set(id, node);
    abilityBar.append(node);
  }
  if (!button) visibleEffects.add(id);
  const name = CARD_MAP[id].name + " — " + (isHero(id) ? heroes[id] : abilities[id]).name;
  setAttribute(node, "data-phase", status.phase);
  setAttribute(node, "aria-label", name + ", " + status.label + " " + status.badge);
  setText(node.querySelector("span")!, status.label);
  setText(node.querySelector("b")!, status.badge);
  const fill = Math.round(status.fraction * 100) + "%";
  if (node.style.getPropertyValue("--ability-fill") !== fill)
    node.style.setProperty("--ability-fill", fill);
}

function abilityButton(id: Hero | Champion) {
  const existing = abilityButtons.get(id);
  if (existing) return existing;
  const definition = isHero(id) ? heroes[id] : abilities[id];
  const button = document.createElement("button");
  button.dataset.ability = id;
  const { name, cost } = definition;
  button.innerHTML = `${abilityIcon(id)}<span>${esc(name)}</span><b>${cost}</b>`;
  button.title = `${CARD_MAP[id].name} — ${name}, ${cost} elixir`;
  button.setAttribute("aria-label", button.title);
  button.onclick = () => {
    if (paused || intro.clock.blocking || screen !== "battle") return;
    if (multiplayer) network.play(id, 9, 16, true);
    else {
      const result = practiceRewind ? practiceRewind.activate(id) : battle.activateAbility("blue", id);
      if (!result.ok) toast(result.reason);
    }
  };
  abilityBar.insertBefore(button, abilityBar.querySelector("[data-active-ability]"));
  abilityButtons.set(id, button);
  return button;
}

function restoreAbilityButton(button: HTMLButtonElement, definition: { name: string; cost: number }) {
  if (!button.hasAttribute("data-phase")) return;
  button.removeAttribute("data-phase");
  button.style.removeProperty("--ability-fill");
  setText(button.querySelector("span")!, definition.name);
  setText(button.querySelector("b")!, String(definition.cost));
}

function updateAbilities() {
  const ready = visibleAbilities;
  ready.clear();
  visibleEffects.clear();
  const active = screen === "battle" && !battle.winner;
  let effect = active && battle.hero ? heroStatus(battle.hero, battle) : undefined;
  if (active && battle.precastBarrel("blue") && !battle.abilityActor("blue","barbarian-barrel")) {
    const id = "barbarian-barrel";
    const button = abilityButton(id);
    ready.add(id);
    setAttribute(button,"aria-label",button.title + ", queue before deployment");
    button.toggleAttribute("disabled", paused || !canAfford(battle.players.blue.elixir, heroes[id].cost));
  }
  if (active) for (const unit of battle.entities) {
    const id = unit.hero ?? unit.card;
    if (unit.team !== "blue" || unit.hp <= 0 || unit.clone || unit.queuedBarrel || ready.has(id) ||
        !(isChampion(id) || (unit.hero && isHero(id))) ||
        (isChampion(id) && !battle.ownsChampionAbility(unit))) continue;
    if (isChampion(id)) {
      const status = championStatus(id, unit, battle);
      if ((unit.abilityUses ?? 0) >= abilityCharges(id)) {
        if (status) showAbilityStatus(id, status);
        continue;
      }
      if (status) {
        const button = abilityButton(id);
        ready.add(id);
        button.toggleAttribute("disabled", true);
        button.removeAttribute("data-charges");
        showAbilityStatus(id, status, button);
        continue;
      }
    } else if (unit.whirlwindPaidAt === undefined && !unit.hurlPending && unit.cubeScanAt === undefined &&
        !(unit.hero === "electro-wizard" && battle.rulesVersion >= SURGE_RULES) &&
        (unit.abilityUses ?? 0) >= heroes[id].charges) continue;
    const definition = isHero(id) ? heroes[id] : abilities[id];
    ready.add(id);
    const button = abilityButton(id);
    const actor = battle.abilityActor("blue", id);
    const towerInRange = id === "bowler" && !!actor && battle.entities.some(t =>
      t.team !== "blue" && t.kind === "tower" && t.hp > 0 &&
      Math.hypot(t.x-actor.x,t.y-actor.y) <= heroStats.siegeAttack.CustomRange / 1000);
    button.classList.toggle("tower-in-range", towerInRange);
    const remaining = id === "boss-bandit" ? abilityCharges(id) - (actor?.abilityUses ?? unit.abilityUses ?? 0) : 0;
    const cooking = id === "mini-pekka" ? breakfastProgress(actor ?? unit) : undefined;
    const boost = cooking?.gain ?? 0;
    const surge = !actor && unit.normalInterval !== undefined;
    const seconds = surge ? Math.max(0, Math.ceil(unit.heroUntil! - battle.time))
      : actor?.banner ? Math.ceil(actor.bannerUntil! - battle.time) : 0;
    const pending = !actor && (unit.whirlwindPaidAt !== undefined || unit.hurlPending || unit.cubeScanAt !== undefined);
    if (id === "skeleton-king") setAttribute(button, "data-charges", String(unit.souls ?? 0));
    else if (pending) setAttribute(button, "data-charges", "…");
    else if (seconds) setAttribute(button, "data-charges", seconds + "s");
    else if (boost || remaining) setAttribute(button, "data-charges", boost ? "+" + boost : String(remaining));
    else button.removeAttribute("data-charges");
    const spent = !actor && unit.hero === "electro-wizard" && unit.abilityUses;
    if (spent && effect) {
      showAbilityStatus(id, effect, button);
      effect = undefined;
      button.toggleAttribute("disabled", true);
      continue;
    }
    restoreAbilityButton(button, definition);
    let cookingHint = "";
    if (cooking) {
      const seconds = Math.ceil(cooking.remaining / 1000);
      const label = seconds ? "+" + cooking.next + " in " + seconds + "s" : "Max boost";
      setAttribute(button, "data-cooking", String(cooking.gain));
      setAttribute(button.querySelector("span")!, "data-progress", label);
      const fill = Math.floor(cooking.fraction * 100) + "%";
      if (button.style.getPropertyValue("--cooked") !== fill)
        button.style.setProperty("--cooked", fill);
      cookingHint = seconds ? `, +${cooking.next} in ${seconds} ${seconds === 1 ? "second" : "seconds"} without hits` : ", maximum boost";
    }
    if (isHero(id)) {
      const label = pending ? (unit.cubeScanAt !== undefined ? "Needs slowed foe" : unit.hurlPending ? "Seeking troop" : "Seeking ground troop")
        : spent ? "Used" : id === "goblins" && !actor ? "Await banner" : definition.name;
      setText(button.querySelector("span")!, label);
    }
    const marked = id === "mega-minion" && unit.warpSearchAt !== undefined ? battle.warpMark(actor ?? unit) : undefined;
    const hint = id === "skeleton-king" ? ", " + soulHint(unit) :
      id === "goblins" && !actor ? ", waiting for the banner" :
      id === "mega-minion" && unit.warpSearchAt !== undefined ?
      (marked && marked.card !== "tower" ? ", target " + CARD_MAP[marked.card].name : ", no target") :
      spent && !seconds ? ", used" : pending ? (unit.cubeScanAt !== undefined ? ", waiting for a slowed enemy" : unit.hurlPending ? ", waiting for an enemy troop" : ", waiting for a ground target") : seconds ? `, ${seconds} seconds left` : boost ? `, +${boost} ${boost === 1 ? "level" : "levels"}` : towerInRange ? ", Crown Tower in range" :
      remaining ? `, ${remaining} ${remaining===1 ? "use" : "uses"} left` : "";
    setAttribute(button, "aria-label", button.title + hint + cookingHint);
    button.toggleAttribute("disabled", paused || !actor || !canAfford(battle.players.blue.elixir, definition.cost));
  }
  if (effect && battle.hero)
    showAbilityStatus(battle.hero, effect);
  for (const [id, node] of activeEffects) {
    if (visibleEffects.has(id)) continue;
    node.remove();
    activeEffects.delete(id);
  }
  for (const [id, button] of abilityButtons) {
    if (ready.has(id)) continue;
    button.remove();
    abilityButtons.delete(id);
  }
}

function updateBattleUI(force = false) {
  updateAbilities();
  refreshPlacement();
  syncKeyboardArena();
  const timer = battleClock(battle);
  const clockSec = Math.ceil(timer.remaining);
  if (force || clockSec !== uiClockSec) {
    uiClockSec = clockSec;
    setText(matchClockEl, clock(clockSec));
  }
  if (force || timer.overtime !== uiOvertime) {
    uiOvertime = timer.overtime;
    setText(phaseLabelEl, timer.overtime ? "SUDDEN DEATH" : "TIME LEFT");
  }
  const urgent = timer.remaining <= 30;
  if (force || urgent !== uiUrgent) {
    uiUrgent = urgent;
    matchTimerEl.classList.toggle("urgent", urgent);
  }
  const blueCrowns = battle.players.blue.crowns;
  if (force || blueCrowns !== uiBlueCrowns) {
    uiBlueCrowns = blueCrowns;
    setText(blueCrownsEl, String(blueCrowns));
  }
  const redCrowns = battle.players.red.crowns;
  if (force || redCrowns !== uiRedCrowns) {
    uiRedCrowns = redCrowns;
    setText(redCrownsEl, String(redCrowns));
  }
  const p = battle.players.blue;
  const cards = cardsForRules(battle.rulesVersion);
  const next = cards[p.queue[0]];
  const nextCost = battle.cardCost("blue", next.id);
  const nextForm = battleForm(next.id);
  const evolution = viewedEvolution();
  const charge = p.evolutionCharge ?? 0;
  const progress = !evolution ? "" : charge >= evo.cycles[evolution] ? "◆"
    : charge + "/" + evo.cycles[evolution];
  const nextCycle = next.id === evolution ? progress : "";
  const nextMirror = next.id === "mirror" ? (p.lastPlayed ?? "") : "";
  if (
    force ||
    next.id !== uiNextId ||
    nextCost !== uiNextCost ||
    nextForm !== uiNextForm ||
    nextCycle !== uiNextCycle ||
    nextMirror !== uiNextMirror
  ) {
    if (force || next.id !== uiNextId || nextForm !== uiNextForm) {
      if (nativeCards.hasPortrait(next.id)) nextCardImgEl.removeAttribute("src");
      else setAttribute(nextCardImgEl, "src", formArt(next.id, battle.rulesVersion, nextForm));
      setAttribute(nextCardImgEl, "alt", `Next card: ${next.name}`);
    }
    if (force || next.id !== uiNextId || nextCycle !== uiNextCycle || nextForm !== uiNextForm) {
      if (nextCycle) setAttribute(nextCardPicture, "data-cycle", nextCycle);
      else nextCardPicture.removeAttribute("data-cycle");
      setAttribute(nextCardPicture, "aria-label", `Next card: ${next.name}${nextCycle ? evolutionLabel(nextCycle) : nextForm === "hero" ? ", Hero" : ""}`);
      uiNextCycle = nextCycle;
    }
    const nextCostStr = String(nextCost ?? "?");
    if (force || nextCost !== uiNextCost) {
      setText(nextCardCostEl, nextCostStr);
    }
    uiNextForm = nextForm;
    uiNextId = next.id;
    uiNextCost = nextCost;
    uiNextMirror = nextMirror;
    for (let i = 0; i < nextCardNativeEls.length; i++) {
      const e = nextCardNativeEls[i];
      setAttribute(e, "data-native-card", next.id);
      setAttribute(e, "data-card-form", nextForm);
      setAttribute(e, "data-card-version", String(battle.rulesVersion));
      setAttribute(e, "data-card-cost", nextCostStr);
      setAttribute(e, "data-mirror-card", nextMirror);
      nativeCards.draw(e);
    }
  }
  lastDrawTick = battle.tick;
  nextDrawReady = Infinity;
  const baseDisabled =
    !graphicsAvailable ||
    (screen !== "replay" &&
      (intro.clock.blocking || (multiplayer && !network.canAim)));
  const coaching = screen === "battle" && !battle.winner && battle.instruction;
  const prompt = coaching ? battle.prompt : undefined;
  if (battle.lesson || force) {
    const marker = $("#lesson-target");
    marker.hidden = !prompt || intro.clock.blocking || paused;
    if (coaching && !prompt) {
      setText($("#deploy-hint"), coaching.until ? "Defeat the enemy troops" : "Watch the arena");
      setText(handCaptionEl, coaching.message || "Watch the arena");
    }
    if (prompt && !marker.hidden) {
      const point = arena.screen(prompt.x, prompt.y);
      marker.style.left = point.x + "px";
      marker.style.top = point.y + "px";
      const card = CARD_MAP[prompt.card];
      const hint = !canAfford(p.elixir, card.cost) ? `Wait for ${card.cost} elixir · ${card.name}` :
        selected < 0 ? `Select ${card.name} · ${card.cost} elixir` :
        keyboardAiming ? "Press Enter to deploy" : "Tap the marked tile";
      setText($("#deploy-hint"), hint);
      if (selected < 0) setText(handCaptionEl,hint);
    }
  }
  let changedArt = 0;
  for (let i = 0; i < p.hand.length; i++) {
    const id = p.hand[i];
    const form = battleForm(id);
    let slot = handSlotCache[i];
    if (force || slot?.id !== id) {
      slot = handSlotCache[i] = syncHandSlot(i, id, form);
      changedArt |= 1 << i;
    }
    const e = slot.el;
    const formChanged = e.dataset.cardForm !== form;
    if (formChanged) {
      updateFormPortrait(e, id, form, battle.rulesVersion);
      changedArt |= 1 << i;
    }
    const cycle = evolution === id ? progress : "";
    const badge = form === "hero" ? "★" : cycle || (battle.levels ? "Lv "+battle.battleLevel(screen === "replay" && replayData?.perspective === "red" ? "red" : "blue", id) : "");
    const badgeChanged = slot.badge !== badge;
    if (badgeChanged) {
      slot.badge = badge;
      if (badge) e.dataset.cycle = badge;
      else delete e.dataset.cycle;
    }
    const cost = battle.cardCost("blue", id);
    const mirror = id === "mirror" ? (p.lastPlayed ?? "") : "";
    const screenChanged = slot.screen !== screen;
    const drawTicks = battle.drawTicksLeft("blue", i);
    if (drawTicks) nextDrawReady = Math.min(nextDrawReady, battle.tick + drawTicks);
    const drawingChanged = !!drawTicks !== !!slot.drawTicks;
    updateDrawClock(slot, i, drawTicks);
    if (
      force ||
      formChanged ||
      badgeChanged ||
      drawingChanged ||
      slot.cost !== cost ||
      slot.mirror !== mirror ||
      screenChanged
    ) {
      if (slot.cost !== cost || slot.mirror !== mirror) changedArt |= 1 << i;
      const costStr = String(cost ?? "?");
      if (force || slot.cost !== cost) {
        setAttribute(e, "data-card-cost", costStr);
        if (slot.costEl) setText(slot.costEl, costStr);
      }
      if (force || slot.mirror !== mirror) {
        setAttribute(e, "data-mirror-card", mirror);
      }
      setAttribute(
        e,
        "aria-label",
        `${screen === "replay" ? "Inspect " : ""}${cards[id].name}${form==="hero"?", Hero":""}${cycle ? evolutionLabel(cycle) : ""}, ${cost ?? "unknown"} elixir${id === "mirror" && p.lastPlayed ? `, repeats ${cards[p.lastPlayed].name}` : ""}${drawTicks ? ", drawing" : ""}`,
      );
      slot.cost = cost;
      slot.mirror = mirror;
      slot.screen = screen;
    }
    if (battle.lesson || force) e.classList.toggle("lesson-card", prompt?.card === id);
    const disabled = baseDisabled || (!!coaching && prompt?.card !== id) || (multiplayer && network.pendingCard === id) ||
      (screen !== "replay" && (cost === null || drawTicks > 0));
    if (force || slot.disabled !== disabled) {
      slot.disabled = disabled;
      if (e.disabled !== disabled) e.disabled = disabled;
    }
    const unaffordable = cost === null || !canAfford(p.elixir, cost);
    if (force || slot.unaffordable !== unaffordable) {
      slot.unaffordable = unaffordable;
      e.classList.toggle("unaffordable", unaffordable);
    }
    const isSelected = selected === i;
    if (force || slot.selected !== isSelected || screenChanged) {
      changedArt |= 1 << i;
      slot.selected = isSelected;
      e.classList.toggle("selected", isSelected);
      if (screen === "replay") e.removeAttribute("aria-pressed");
      else setAttribute(e, "aria-pressed", String(isSelected));
    }
  }
  if (changedArt) nativeCards.updateHand(handEl, battle.time, changedArt);
  if (screen === "replay" && replayData) {
    // Replay projection always places the far player on red.
    const amount = displayElixir(battle.players.red.elixir);
    const value = String(Math.round(amount * 100) / 100);
    if (force || opponentElixir.getAttribute("aria-valuenow") !== value) {
      setAttribute(opponentElixir, "aria-valuenow", value);
      setText(opponentAmount, String(Math.floor(amount)));
      opponentElixir.style.setProperty("--fill", (amount * 10).toFixed(2) + "%");
    }
    if (!paused) setText(replayFrameFeedbackEl, "");
    setText(handCaptionEl, "Tap a hand card or press 1–4 to inspect");
    syncReplayProgress();
  }
  if (screen === "battle" && battle.winner && !resultShown) showResult();
  if (screen === "replay" && replayData && replayComplete(battle, replayData)) {
    paused = true;
    if (
      replayRecord &&
      completeRecordedReplay(
        replayTimeline?.source ?? battle,
        replayRecord.replay,
        replayRecord.winner,
      )
    ) {
      projectReplay();
      if (!force) {
        audio.stopEffects();
        announcements.cue("Gameend Horn");
      }
    }
  }
  if (screen === "replay") syncReplayControl();
}
function syncKeyboardArena() {
  const live = screen === "battle" && !battle.winner;
  const replay = screen === "replay";
  const mode = replay ? 3 : live ? 1 : screen === "battle" ? 2 : 0;
  if (mode === lastKeyboardArenaMode) return;
  lastKeyboardArenaMode = mode;
  const canvas = arena.renderer.domElement;
  setAttribute(canvas, "role", live || replay ? "application" : "img");
  setAttribute(
    canvas,
    "aria-label",
    replay
      ? "Battle replay arena."
      : live
        ? "Battle arena. Select a card to deploy."
        : screen === "battle"
          ? "Completed battle arena."
          : `${arenaAt(profile.trophies).name} arena preview.`,
  );
  if (live || replay) {
    setAttribute(
      canvas,
      "aria-describedby",
      replay ? "replay-keyboard-help" : "keyboard-deployment-instructions",
    );
    setAttribute(
      canvas,
      "aria-keyshortcuts",
      replay
        ? "1 2 3 4 ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight Home End [ ] , . - = Shift+= m Shift+/ Space"
        : "1 2 3 4 ArrowUp ArrowDown ArrowLeft ArrowRight Enter Escape m Shift+/ Space",
    );
  } else {
    for (const attribute of ["aria-describedby", "aria-keyshortcuts"])
      if (canvas.hasAttribute(attribute)) canvas.removeAttribute(attribute);
  }
}
function clearKeyboardAim(reset = false) {
  if (keyboardAiming) hover = null;
  keyboardAiming = false;
  if (reset) keyboardTarget = null;
  setText(keyboardDeployStatusEl, "");
}
function beginKeyboardAim() {
  keyboardAiming = true;
  keyboardTarget = { ...(battle.prompt ?? keyboardTarget ?? DEFAULT_KEYBOARD_TARGET) };
  hover = { ...keyboardTarget };
}
function placementHint(id: CardId) {
  if (isHomeSpell(id)) return "Deploy on your side";
  if (id === "miner" || id === "goblin-drill") return "Deploy on either half";
  return CARD_MAP[id].kind === "spell"
    ? "Target anywhere"
    : "Deploy on your side or opened territory";
}
function resetDeploymentHints() {
  setText(handCaptionEl, "Select a card, then tap your side of the arena");
  setText($("#deploy-hint"), "Select a card to deploy");
}
function cancelSelection() {
  const announce = keyboardAiming;
  cancelPointer();
  selected = -1;
  resetDeploymentHints();
  if (announce) keyboardDeployStatusEl.textContent = "Deployment cancelled.";
  updateBattleUI();
}
function selectCard(slot: number, keyboard = false) {
  if (
    !graphicsAvailable ||
    screen !== "battle" ||
    paused ||
    battle.winner ||
    intro.clock.blocking ||
    (multiplayer && (!network.canAim || network.pendingCard === battle.players.blue.hand[slot])) ||
    (battle.instruction && battle.prompt?.card !== battle.players.blue.hand[slot]) ||
    battle.drawTicksLeft("blue", slot) > 0
  )
    return;
  selected = selected === slot ? -1 : slot;
  clearKeyboardAim();
  if (keyboard && selected >= 0) {
    beginKeyboardAim();
    arena.renderer.domElement.focus({ preventScroll: true });
  }
  if (selected >= 0) audio.play(handSounds.select, 0.2);
  if (selected < 0) {
    resetDeploymentHints();
  } else {
    const id = battle.players.blue.hand[selected];
    const repeated = battle.cardForPlay("blue", id);
    const c = CARD_MAP[repeated ?? id];
    const cost = battle.cardCost("blue", id);
    $("#deploy-hint").textContent =
      cost === null
        ? "Play another card before Mirror"
        : `${c.name} · ${placementHint(c.id)}`;
  }
  // updateBattleUI refreshes the placement and caption once for this selection.
  updateBattleUI();
}
function refreshPlacement() {
  if (
    !graphicsAvailable ||
    screen !== "battle" ||
    paused ||
    selected < 0 ||
    battle.winner ||
    intro.clock.blocking
  ) {
    arena.showPlacement(null, null);
    return;
  }
  const id = battle.players.blue.hand[selected],
    cost = battle.cardCost("blue", id),
    repeated = battle.cardForPlay("blue", id);
  const place = hover
    ? battle.canPlace("blue", id, hover.x, hover.y)
    : repeated
      ? { ok: true, reason: "" }
      : { ok: false, reason: "Play another card before Mirror." };
  const affordable = cost !== null && canAfford(battle.players.blue.elixir, cost);
  const c = CARD_MAP[id];
  const playedCard = CARD_MAP[repeated ?? id];
  const name =
    id === "mirror" && repeated ? `Mirror → ${playedCard.name}` : c.name;
  const caption = `${name} · ${cost ?? "?"} elixir · ${keyboardAiming ? "Arrows aim · Shift moves farther · Enter deploys" : battle.prompt ? "Deploy on the marked tile" : placementHint(playedCard.id)}`;
  if (handCaptionEl.textContent !== caption)
    handCaptionEl.textContent = caption;
  if (keyboardAiming && hover) {
    const message = `${name}, ${cost ?? "unknown"} elixir. Target column ${Number(hover.x.toFixed(1))}, row ${Number(hover.y.toFixed(1))}. ${!place.ok ? place.reason : !affordable ? `You need ${cost} elixir.` : "Placement valid. Enter deploys."}`;
    if (keyboardDeployStatusEl.textContent !== message)
      keyboardDeployStatusEl.textContent = message;
  }
  arena.showPlacement(
    repeated ?? id,
    hover,
    place.ok && affordable,
    !place.ok ? place.reason : !affordable ? `You need ${cost} elixir` : "",
    mirrorBoost(id, battle.rulesVersion),
    cost,
    battleForm(id) === "evo" && isEvolution(repeated ?? id),
  );
}
function playDropError(unaffordable = false) {
  audio.play(unaffordable ? handSounds.unaffordable : handSounds.invalid, 0.2);
}
function deploy(point: Point, touch = false) {
  if (
    !graphicsAvailable ||
    selected < 0 ||
    screen !== "battle" ||
    paused ||
    battle.winner ||
    intro.clock.blocking
  )
    return;
  const id = battle.players.blue.hand[selected];
  const result = multiplayer
    ? {
        ok: network.play(id, point.x, point.y),
        unaffordable: false,
      }
    : practiceRewind
      ? practiceRewind.play(selected, point.x, point.y)
      : battle.play("blue", selected, point.x, point.y);
  if (result.ok) {
    if (touch && device.haptics) {
      try { navigator.vibrate?.(12); } catch { /* Device policy can block vibration. */ }
    }
    const fromKeyboard = keyboardAiming;
    clearKeyboardAim();
    hover = null;
    if (multiplayer || fromKeyboard)
      $("#keyboard-deployment-status").textContent = multiplayer
        ? deploymentFeedback.submit(network.playSequence, id)
        : `${CARD_MAP[id].name} deployed.`;
    selected = -1;
    arena.showPlacement(null, null);
    resetDeploymentHints();
    updateBattleUI();
  } else {
    hover = point;
    refreshPlacement();
    playDropError(result.unaffordable);
  }
}
function togglePause() {
  if (screen === "lobby" || battle.winner) return;
  if (multiplayer) {
    modal(
      "Battle continues",
      `<p class="room-note">Online battles keep running while this menu is open.</p><button class="primary-button" id="online-resume">Back to battle</button><button class="text-button" id="online-surrender">Surrender</button>`,
      "online-options",
    );
    $("#online-resume").onclick = closeModal;
    $("#online-surrender").onclick = () => {
      network.send({ type: "surrender" });
      closeModal();
    };
    return;
  }
  paused = !paused;
  if (paused) {
    cancelPointer();
    audio.stopEffects();
  }
  accumulator = 0;
  if (screen === "battle") {
    if (paused) {
      // The HUD is normally throttled. Flush the final draw sweep now so
      // a pending frame cannot advance a card after the pause dialog opens.
      updateBattleUI();
      audio.stopMusic();
      showBattlePause();
    } else closeModal();
  } else {
    if (!paused) setText(studyNotice, "");
    syncReplayControl();
    if (paused) audio.stopMusic();
    else if (graphicsAvailable && !battle.winner && replayTimeline?.pendingTick === undefined)
      audio.startMusic(battle.time);
    wakeFrame();
  }
}
function practiceSpeedHTML(compact = false) {
  const options = [
    [0.5, "0.5× · Slow motion"],
    [1, "1× · Normal speed"],
    [2, "2× · Fast practice"],
  ] as const;
  return `<label class="practice-choice" for="practice-speed">Practice speed<span><select id="practice-speed" aria-describedby="practice-speed-note">${options.map(([value, label]) => `<option value="${value}" ${practiceSpeed === value ? "selected" : ""}>${label}</option>`).join("")}</select>${icon("chevron-down")}</span></label><p class="room-note" id="practice-speed-note">${compact ? "Speed is kept for this session." : "Slow down to study placements or speed up a retry. Your choice stays selected for this session."}</p>`;
}
function bindPracticeSpeed() {
  const select = document.querySelector<HTMLSelectElement>("#practice-speed");
  if (!select) return;
  select.onchange = () => {
    const value = Number(select.value);
    if (![0.5, 1, 2].includes(value)) return;
    practiceSpeed = value;
    if (screen === "battle" && practiceMatch && !multiplayer) {
      speed = value;
      audio.setRate(speed);
      accumulator = 0;
      syncPracticeSpeedCaption();
    }
  };
}
function syncPracticeSpeedCaption() {
  $(".match-bottom .competitor div > span").textContent = practiceMatch
    ? `Practice · ${practiceSpeed}× speed`
    : "Browser kingdom";
}
/** Rebuild transient visuals and skip sounds from the restored past. */
function restoreBattlePresentation(arrivals?: ReturnType<ReplayTimeline["steps"]>) {
  arena.setBattle(battle, "match", arrivals);
  eventCursor = battle.events.at(-1)?.id ?? 0;
  combatAudio.skip(battle.audioEvents);
  elixir.reset(battle.time, battle.players.blue.elixir, battle.multiplier);
  nativeCards.reset(battle.time, battle.players.blue.hand);
  matchHud.reset(arena.effectTime, crownCounts());
  accumulator = 0;
}
function restorePracticePresentation() {
  cancelPointer();
  clearKeyboardAim(true);
  selected = -1;
  deploymentFeedback.reset();
  resetEnding();
  announcements.reset();
  audio.stopEffects();
  restoreBattlePresentation();
  setText(handCaptionEl, "Select a card, then tap your side of the arena");
  setText($("#deploy-hint"), "Select a card to deploy");
  updateBattleUI(true);
}
function newDealButton() {
  return `<button class="secondary-button" id="new-deal" aria-haspopup="dialog">${icon("shuffle")} New deal</button>`;
}

function bindNewDeal(practice: PracticeOpponent, backLabel: string) {
  const format = practice.format;
  if (!format) return;
  const opener = $("#new-deal");
  opener.onclick = () => showDraft(format, returnToModal(opener), backLabel, practice);
}

function showBattlePause() {
  const rewind = intro.clock.blocking ? null : practiceRewind;
  const fixedOpening = practiceMatch?.openingSeed !== undefined;
  // All pause subviews share the same resume behavior when closed.
  modalPausedBattle = true;
  modal(
    "Battle paused",
    `<div class="pause-actions">
      <button class="primary-button" id="resume-button">${icon("play")} Resume battle</button>
      <div class="pause-scroll">
        ${rewind ? rewindControls(icon) : ""}
        ${practiceMatch ? `
          <div class="pause-options">
            ${practiceSpeedHTML(true)}
            <label class="practice-choice" for="practice-opening">Opening shuffle
              <span><select id="practice-opening" ${fixedOpening ? "disabled" : ""} aria-describedby="practice-restart-note">
                <option value="repeat" ${fixedOpening || repeatPracticeOpening ? "selected" : ""}>Repeat opening shuffle</option>
                <option value="fresh" ${fixedOpening || repeatPracticeOpening ? "" : "selected"}>Fresh opening shuffle</option>
              </select>${icon("chevron-down")}</span>
            </label>
          </div>
          <div class="pause-pair">
            <button class="secondary-button" id="restart-practice" aria-describedby="practice-restart-note">${icon("rotate-ccw")} Restart practice</button>
            ${practiceMatch.format ? newDealButton() : ""}
            <button class="secondary-button" id="change-paused-practice" aria-describedby="practice-restart-note">${icon("target")} Change practice matchup</button>
          </div>
          <p class="room-note" id="practice-restart-note">${fixedOpening ? "Daily practice keeps the same opening shuffle. Restarting discards this attempt." : practiceMatch.format ? "Restart keeps these decks. Starting a new battle discards this attempt." : "Restart or change decks. This attempt won’t be saved."}</p>` : ""}
        <div class="pause-pair">
          <button class="secondary-button" id="pause-help">${icon("scroll-text")} How to play</button>
          <button class="secondary-button" id="inspect-battle-deck">${icon("layers-2")} Inspect battle deck</button>
        </div>
        <button class="text-button" id="surrender-button">Leave battle</button>
      </div>
    </div>`,
    "pause",
  );
  $(".modal-backdrop").classList.add("pause-cover");
  $("#resume-button").onclick = closeModal;
  $("#pause-help").onclick = () =>
    showHelp(returnToModal($("#pause-help")), "Back to pause menu");
  const inspectDeck = $("#inspect-battle-deck");
  inspectDeck.onclick = () => showBattleDeck(returnToModal(inspectDeck));
  if (practiceMatch) {
    const practice = practiceMatch;
    if (rewind)
      bindRewind(
        $<HTMLFieldSetElement>(".practice-rewind"),
        rewind,
        () => clock(battle.time),
        clock,
        restorePracticePresentation,
      );
    bindPracticeSpeed();
    bindNewDeal(practice, "Back to pause");
    $("#change-paused-practice").onclick = () =>
      changePracticeMatchup(practice);
    $("#practice-opening").onchange = () => {
      repeatPracticeOpening =
        $<HTMLSelectElement>("#practice-opening").value === "repeat";
    };
    $("#restart-practice").onclick = () =>
      startBattle(
        false,
        practice,
        repeatPracticeOpening ? battle.seed : undefined,
      );
  }
  $("#surrender-button").onclick = () => {
    battle.finish("red", "Surrender");
    closeModal();
    updateBattleUI();
  };
  $(graphicsAvailable ? "#resume-button" : "#surrender-button").focus();
}
function showBattleDeck(back: () => void) {
  if (screen !== "battle" || multiplayer || !paused || battle.winner) return;
  modal(
    "Your battle deck",
    `<div class="deck-inspection">
      <div class="battle-deck-scroll">
        ${practiceMatch ? `<label class="practice-choice" for="battle-inspect-side">Deck to inspect<span><select id="battle-inspect-side"><option value="yours">Your battle deck</option><option value="opponent">Opponent practice deck</option></select>${icon("chevron-down")}</span></label>` : ""}
        <div id="battle-deck-panel"></div>
      </div>
      <div class="match-details-actions">
        <button class="text-button" id="battle-deck-code">${icon("copy")} Share deck code</button>
        <button class="secondary-button" id="battle-deck-back">${icon("arrow-right")} Back to pause menu</button>
      </div>
    </div>`,
    "battle-deck",
  );
  bindDeckTowers($("#battle-deck-panel"), "Back to battle deck");
  $("#battle-deck-back").onclick = back;
  const share = $("#battle-deck-code");
  const panels = new Map<string, HTMLElement>();
  function inspect(side: "yours" | "opponent") {
    const opponent = side === "opponent";
    const deck = opponent ? battle.enemyDeck : battle.deck;
    const title = opponent ? "Opponent practice deck" : "Your battle deck";
    setText($("#modal-title"), title);
    share.onclick = () => showDeckCode(deck, title, returnToModal(share));
    let panel = panels.get(side);
    if (!panel) {
      const cards = deck.map(id => ({
        id,
        form: equippedForm(opponent ? {evolution: battle.opponentEvolution} : battle, id),
        level: battle.levels?.[id],
      }));
      panel = document.createElement("section");
      panel.className = "match-deck-panel";
      panel.dataset.side = side;
      panel.ariaLabel = opponent ? "Opponent starting practice deck" : "Your starting battle deck";
      panel.innerHTML = `<div class="match-deck-heading"><div><h3>${esc(opponent ? opponentName : battlePlayerName)}</h3>${classicTitle(practiceMatch?.format, deck)}</div><span><i class="tiny-drop"></i> ${deckAverageCostLabel(deck)} average</span></div>
        <div class="match-deck-grid">${cards.map(({ id, form, level }, index) =>
          cardHTML(id, `data-battle-card="${index}"`, "", CURRENT_RULES, form, level)).join("")}</div>
        <div>${deckTowerHTML(recordedTower(battle, side))}${deckCompositionHTML(deck)}</div>`;
      panel.querySelectorAll<HTMLButtonElement>("[data-battle-card]").forEach((button, index) => {
        const { id, form, level } = cards[index];
        button.onclick = () => showCard(id, returnToModal(button), "Back to battle deck", { form, level });
      });
      panels.set(side, panel);
    }
    $("#battle-deck-panel").replaceChildren(panel);
    nativeCards.hydrate(panel);
  }
  inspect("yours");
  const select = document.querySelector<HTMLSelectElement>("#battle-inspect-side");
  if (select) select.onchange = () => inspect(select.value === "opponent" ? "opponent" : "yours");
}

function shareFormatHTML(field: string, label: string) {
  return `<div class="deck-share-format">
    <label class="field-label" for="${field}">${label}</label>
    <select aria-label="Share format" id="deck-share-format">
      <option value="code">Deck code</option>
      <option value="arena">Browser Arena link</option>
      <option value="game">Clash Royale link</option>
    </select>
  </div>`;
}

function showDeckCode(
  deck: readonly CardId[],
  title: string,
  onBack: () => void,
  backLabel = "Back to deck inspection",
  opener?: HTMLElement,
) {
  modal(
    `${esc(title)} code`,
    `<div class="deck-codes deck-share">
      <p id="battle-code-note">Share eight cards in order. Levels and loadouts stay local.</p>
      <div class="deck-code-copy">
        ${shareFormatHTML("battle-deck-code-value", "Deck code")}
        <textarea class="name-input deck-code-text" id="battle-deck-code-value" readonly rows="4" spellcheck="false" aria-describedby="battle-code-note"></textarea>
        <p id="battle-code-status" role="status" aria-live="polite"></p>
      </div>
      <div class="deck-code-footer">
        <button class="secondary-button" id="copy-battle-deck-code">${icon("copy")} Copy deck code</button>
        <button class="text-button" id="battle-code-back">${esc(backLabel)}</button>
      </div>
    </div>`,
    "battle-deck-code",
    false,
    opener,
  );
  bindDeckCodeCopy(
    "#battle-deck-code-value",
    "#copy-battle-deck-code",
    "#battle-code-status",
    deck,
  );
  $("#battle-code-back").onclick = onBack;
}
function deckCompositionParts(deck: readonly CardId[]) {
  const counts = { troop: 0, spell: 0, building: 0 };
  for (const id of deck) counts[CARD_MAP[id].kind]++;
  return Object.entries(counts)
    .map(([kind, count]) => `${count} ${kind}${count === 1 ? "" : "s"}`);
}
function deckCompositionLabel(deck: readonly CardId[]) {
  return deckCompositionParts(deck).join(" · ");
}
function deckTowerHTML({id="princess", level=11, hpPercent=100}: {id?:TowerTroop, level?:number, hpPercent?:number} = {}) {
  return `<button class="deck-tower" data-deck-tower="${id}" data-level="${level}" data-hp-percent="${hpPercent}"
    aria-haspopup="dialog" aria-label="Inspect ${towers[id].name} · Level ${level}">
    <img width="26" height="31" alt="" src="${towerPortrait(id)}">${towers[id].name} · Lv. ${level}${icon("arrow-right")}</button>`;
}

// Practice redraws individual panels, so resolve both sides from the visible decks at tap time.
function bindDeckTowers(root: HTMLElement, backLabel: string) {
  root.addEventListener("click", event => {
    const opener = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("[data-deck-tower]") : null;
    if (!opener) return;
    const back = returnToModal(opener);
    const rows = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-deck-tower]"));
    const selected = rows.indexOf(opener);
    const sides = rows.map(row => {
      const id = row.dataset.deckTower as TowerTroop;
      const level = Number(row.dataset.level);
      const t = towers[id];
      const hp = Math.round(levelAmount("tower", level, t.hp) * Number(row.dataset.hpPercent) / 100);
      const damage = levelAmount("tower", level, t.damage);
      const label = row.closest(".match-deck-panel")!.querySelector("h3")!.textContent!;
      return {id, level, t, hp, damage, label};
    });
    modal("Tower troops", `<section class="deck-tower-detail">
      <div class="tower-matchup" aria-label="Starting tower stats">
        ${sides.map(({id, level, t, hp, damage, label}, i) => `
          <button data-tower-side="${i}" ${sides.length === 1 ? "disabled" : `aria-pressed="${i === selected}" aria-controls="tower-ability"`}>
            <small>${esc(label)}</small><img src="${towerPortrait(id)}" alt="">
            <strong>${t.name}</strong><small>Lv. ${level} · ${fmt(hp)} HP</small>
            <small>${fmt(damage)} damage</small>
          </button>`).join("")}
      </div>
      <div id="tower-ability" aria-live="polite"></div>
    </section>
    <div class="card-detail-footer"><button class="secondary-button" id="deck-tower-back" data-dismiss-back>${icon("arrow-left")} ${esc(backLabel)}</button></div>`, "deck-tower");
    $("#deck-tower-back").onclick = back;
    const tabs = document.querySelectorAll<HTMLButtonElement>("[data-tower-side]");
    function select(index: number) {
      const {id, t} = sides[index];
      if (tabs.length > 1) tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", String(i === index)));
      $("#tower-ability").innerHTML = `<strong>${t.name} · ${t.rarity}</strong>
        <small>${t.range} tiles · ${t.interval}s per hit</small>
        ${towerDetails(id).map(note => `<small>${esc(note)}</small>`).join("")}
        <p>${esc(t.description)}</p>`;
    }
    tabs.forEach((tab, i) => tab.onclick = () => select(i));
    select(selected);
  });
}
function deckCompositionHTML(deck: readonly CardId[]) {
  return `<p class="deck-composition">${deckCompositionLabel(deck)}</p>`;
}
function deckCodeButton(side: "yours" | "opponent") {
  return `<button class="text-button" data-share-deck-code="${side}" aria-label="Share ${side === "yours" ? "player" : "opponent"} deck code">${icon("copy")} Share deck code</button>`;
}
function bindDeckCodeButtons(
  decks: Record<"yours" | "opponent", readonly CardId[]>,
  backLabel: string,
) {
  document
    .querySelectorAll<HTMLButtonElement>("[data-share-deck-code]")
    .forEach((button) => {
      const side = button.dataset.shareDeckCode;
      if (side !== "yours" && side !== "opponent") return;
      button.onclick = () =>
        showDeckCode(
          decks[side],
          side === "yours" ? "Player deck" : "Opponent deck",
          returnToModal(button),
          backLabel,
        );
    });
}
function syncReplayControl() {
  const action =
    replayData && replayComplete(battle, replayData)
      ? "restart"
      : paused
        ? "play"
        : "pause";
  const button = $("#replay-play");
  if (button.dataset.action === action) return;
  button.dataset.action = action;
  button.innerHTML = icon(action === "restart" ? "rotate-ccw" : action);
  button.setAttribute(
    "aria-label",
    action === "restart"
      ? "Restart replay"
      : action === "play"
        ? "Resume replay"
        : "Pause replay",
  );
}
function showBattleMastery(report: ReturnType<typeof battleMastery>, back: () => void) {
  const { cards, gold } = report;
  modal("Card Mastery", `<div class="battle-mastery">
    <div class="battle-mastery-summary">
      <span>${cards.length} ${cards.length === 1 ? "card" : "cards"} progressed</span>
      ${gold ? `<strong>${lobbyIcon("gold")}+${fmt(gold)} banked</strong>` : ""}
    </div>
    ${cards.map(({id, level, progress, tasks}) => `<section data-mastery-card="${id}">
      <h3><img src="${cardArt(id)}" alt="">${esc(CARD_MAP[id].name)}<span>Lv. ${level}</span></h3>
      ${tasks.map(({kind, title, before, after, target, earned}) => `
        <div class="battle-task" data-earned="${kind}">
          <div><strong>${esc(title)}</strong><b>+${fmt(after - before)}</b></div>
          ${earned.map(tier => `<div class="battle-tier">
            <span>✓ ${tier.label}${kind === "WinMatches" ? " unlocked" : " · " + fmt(tier.goal)}</span>
            <small>+${fmt(tier.gold)} gold banked</small>
          </div>`).join("")}
          <div class="battle-meter" role="progressbar" aria-label="${esc(title)} · ${target.label}"
            aria-valuenow="${after}" aria-valuemin="0" aria-valuemax="${target.goal}">
            <span style="width:${100 * before / target.goal}%"></span><b style="width:${100 * (after - before) / target.goal}%"></b>
          </div>
          <div class="battle-target"><span>${fmt(after)} / ${fmt(target.goal)}</span>
            <span>${target.earned ? "Complete" : target.label + " · " + fmt(target.gold) + " gold"}</span>
          </div>
          ${target.earned ? "" : `<p>${esc(target.description)}</p>`}
        </div>`).join("")}
      <details class="mastery-list">
        <summary>All tasks <strong>${progress.earned} / ${progress.total} tiers</strong></summary>
        ${masteryTasks(progress)}
      </details>
    </section>`).join("")}
    ${gold ? "<p>Collect banked gold in Card upgrades.</p>" : ""}
    <button class="secondary-button" data-dismiss-back>${icon("arrow-left")} Back to result</button>
  </div>`, "battle-mastery");
  bindMastery($(".battle-mastery"));
  $(".battle-mastery [data-dismiss-back]").onclick = back;
}

function showResult() {
  practiceRewind = null;
  deathAudio.reset();
  combatAudio.skip(battle.audioEvents);
  const completedBattle = battle;
  const completedMatchId = networkBattleCode;
  const completedPractice = practiceMatch;
  resultShown = true;
  audio.stopMusic();
  audio.stopEffects();
  startEnding();
  if (graphicsAvailable) announcements.cue("Gameend Horn");
  const wasMultiplayer = multiplayer;
  const reward = saveBattleResult(
      profile,
      battle,
      wasMultiplayer
        ? {
            friendly: true,
            playerName: battlePlayerName,
            opponent: opponentName,
            opponentType: "friend",
            matchId: networkBattleCode,
            replay: networkReplay
              ? { ...networkReplay, perspective: network.team }
              : undefined,
          }
        : {
            practice: !!completedPractice,
            practiceFormat: completedPractice?.format,
            playerName: battlePlayerName,
            opponent: opponentName,
            opponentType: "ai",
          },
    ),
    win = battle.winner === "blue",
    draw = battle.winner === "draw";
  const masteryReport = reward.masteryChanges
    ? battleMastery(reward.masteryChanges, profile.inventory ?? emptyInventory())
    : undefined;
  const completedRecord = wasMultiplayer && completedMatchId
    ? profile.history.find((record) => record.matchId === completedMatchId)
    : profile.history[0];
  const practiceRecord = completedPractice ? completedRecord : undefined;
  applyProfilePreferences();
  refreshProfile();
  arena.showPlacement(null, null);
  $("#deploy-hint").classList.add("hidden");
  pendingResult = {
    battle: completedBattle,
    time: arena.effectTime + 1.4,
    show: () => {
      if (screen !== "battle" || battle !== completedBattle) return;
      ending.reset();
      if (graphicsAvailable)
        audio.play(win ? "win_tour_01" : "lose_tour_01", 0.45);
      modal(
        draw ? resultText.DRAW : win ? resultText.VICTORY : resultText.DEFEAT,
        `<div class="result-content ${draw ? "draw" : win ? "victory" : "defeat"}">
          <div class="result-summary">
            <div class="result-score" role="img" aria-label="${esc(battlePlayerName)} ${battle.players.blue.crowns} crowns, ${esc(opponentName)} ${battle.players.red.crowns} crowns">
              <span class="blue"><span>${esc(battlePlayerName)}</span>${battle.players.blue.crowns}</span>
              ${lobbyIcon("crown")}
              <span class="red">${battle.players.red.crowns}<span>${esc(opponentName)}</span></span>
            </div>
            <p class="result-reason">${esc(battle.reason)}</p>
            ${completedPractice ? "" : `<div class="result-rewards">
              <div>${lobbyIcon("trophy")}<b>${reward.trophies > 0 ? "+" : ""}${reward.trophies}</b><small>${resultText.TROPHIES}</small></div>
              <div>${lobbyIcon("gold")}<b>+${fmt(reward.gold + (reward.banked ?? 0))}</b><small>${reward.banked ? `${fmt(reward.banked)} TO BANK` : reward.gold ? "ROAD GOLD" : resultText.GOLD.toUpperCase()}</small></div>
              ${reward.chest ? `<div><img src="${import.meta.env.BASE_URL}assets/chests/${chestArt(reward.chest)}.png" alt="${chestTitle(reward.chest)}"/><b>+1</b><small>${chestTitle(reward.chest).toUpperCase()}</small></div>` : ""}
            </div>`}
            ${completedPractice ? `<p class="practice-result-note">${completedPractice.format ? formats[completedPractice.format] + " · " : ""}Practice AI · no trophies or rewards</p>` :
              !wasMultiplayer && battle.mode !== "training" && win && !reward.chest && profile.chests.length === CHEST_SLOTS
              ? '<p class="practice-result-note">Chest slots full. Open one before your next win.</p>' : ""}
          </div>
          <div class="result-actions">
            ${reward.masteryChanges
              ? `<button class="mastery-payout" aria-haspopup="dialog"><span>Card Mastery · ${reward.masteryGold ? "+" + fmt(reward.masteryGold) + " gold banked" : "View progress"}</span>${icon("arrow-right")}</button>` : ""}
            ${wasMultiplayer ? '<p id="rematch-status" role="status"></p>' : ""}
            <p id="result-graphics-note" role="status" hidden></p>
            <button class="primary-button" id="rematch">${icon("swords")} ${completedPractice?.format ? "Same decks" : completedPractice ? "Practice again" : resultText.BUTTON_PLAY_AGAIN}</button>
            ${completedPractice?.format ? newDealButton() : ""}
            ${completedPractice ? `<button class="secondary-button practice-change-matchup" id="change-practice-matchup">${icon("target")} Change practice matchup</button>` : ""}
            ${practiceRecord ? `<button class="secondary-button practice-change-matchup" id="practice-result-decks">${icon("layers-2")} View practice decks</button>` : ""}
            <div class="result-links">
              <button class="text-button" id="watch-replay">${icon("play")} Watch replay</button>
              <button class="text-button" id="return-home">Back to arena ${icon("arrow-right")}</button>
            </div>
          </div>
        </div>`,
        "result",
      );
      if (masteryReport) {
        const button = $(".mastery-payout");
        button.onclick = () => showBattleMastery(masteryReport, returnToModal(button));
      }
      if (completedBattle.lesson) {
        const name = lessons[completedBattle.lesson-1].reward.seconds === 1 ? "Wooden" : "Silver";
        $(".result-rewards").innerHTML = reward.lessonChest
          ? `<p>${name} chest earned · Open in Training Camp</p>`
          : "<p>Training Camp · No trophy change</p>";
        $("#rematch").textContent = win ? "Training Camp" : "Retry lesson";
      }
      if (wasMultiplayer)
        $(".result-rewards").innerHTML =
          "<p>Friendly battle · no trophies or rewards</p>";
      $("#rematch").onclick = () => {
        if (completedBattle.lesson) {
          if (win) { lobby(); showLessons(); }
          else startBattle(false, null, undefined, completedBattle.lesson);
          return;
        }
        if (wasMultiplayer) {
          const peer = network;
          if (
            peer?.connected &&
            peer.room?.phase === "finished" &&
            peer.room.players.every((p) => p.connected)
          ) {
            peer.send({
              type: "rematch",
              matchId: completedMatchId,
              ready: !peer.room.players.find((p) => p.team === peer.team)
                ?.rematch,
            });
          } else {
            lobby();
            showMultiplayer();
          }
        } else if (graphicsAvailable)
          startBattle(false, completedPractice, completedPractice?.openingSeed);
      };
      syncPeerRematch();
      if (completedPractice) {
        bindNewDeal(completedPractice, "Back to result");
        $("#change-practice-matchup").onclick = () =>
          changePracticeMatchup(completedPractice);
      }
      if (practiceRecord)
        $("#practice-result-decks").onclick = () => {
          const backToResult = returnToModal($("#practice-result-decks"));
          lobby();
          showMatchDetails(-1, { record: practiceRecord, backToResult });
        };
      $("#return-home").onclick = lobby;
      $("#watch-replay").onclick = () => {
        if (!completedRecord || !graphicsAvailable) return;
        if (wasMultiplayer) playReplay(completedRecord);
        else watchPreviewReplay(completedRecord, $("#watch-replay"), "Back to result");
      };
    },
  };
}
function syncPeerRematch() {
  const peer = network;
  if (!multiplayer || modalKey !== "result") return;
  const status = document.querySelector<HTMLElement>("#rematch-status");
  if (!status) return;
  const own = peer.room?.players.find((p) => p.team === peer.team);
  const friend = peer.room?.players.find((p) => p.team !== peer.team);
  const connected = peer.connected && friend?.connected !== false;
  const label = !connected
    ? "Create a new invite"
    : own?.rematch
      ? "Cancel rematch request"
      : "Play again with friend";
  const message = !connected
    ? "Your friend disconnected. Create a new invite to play again."
    : own?.rematch
      ? `Waiting for ${friend?.name ?? "your friend"} to play again.`
      : friend?.rematch
        ? `${friend.name} wants another battle.`
        : "Both players must agree. You can change decks before the next battle.";
  const button = $("#rematch");
  if (button.textContent !== label) button.textContent = label;
  if (status.textContent !== message) status.textContent = message;
}
function playReplay(
  record: RecordEntry,
  ownerName?: string,
  opponentView = false,
  playbackSpeed = 1,
  nextReturn?: { restore: () => void; label: string } | null,
) {
  if (!graphicsAvailable) {
    toast("Wait for the arena graphics to recover before watching a replay.");
    return;
  }
  const returnTo =
    nextReturn !== undefined
      ? nextReturn
      : screen === "replay" && replayRecord === record
        ? replayReturn
        : null;
  cancelReplaySeeks();
  deploymentFeedback.reset();
  clearKeyboardAim(true);
  const playerName = ownerName ?? record.playerName ?? profile.name;
  resetEnding();
  if (network.room && screen !== "replay") network.leave();
  multiplayer = false;
  peerStatusEl.classList.add("hidden");
  $(".competitor.enemy div > span").textContent = record.practice
    ? record.practiceFormat ? formats[record.practiceFormat] + " replay" : "Practice AI replay"
    : record.opponentType === "ai"
      ? "AI battle replay"
      : record.opponent
        ? "Friendly battle replay"
        : "Training guild";
  closeModal();
  if (screen !== "replay" || replayRecord !== record) resetReplayStudy();
  screen = "replay";
  setAttribute(arena.renderer.domElement, "tabindex", "0");
  replayRecord = record;
  replayReturn = returnTo;
  practiceRewind = null;
  const replay = setReplayView(record, playerName, opponentView);
  resultShown = true;
  paused = false;
  $(".match-bottom .competitor div > span").textContent = "Replay";
  setReplaySpeed(playbackSpeed);
  audio.stopEffects();
  announcements.reset();
  selected = -1;
  accumulator = 0;
  eventCursor = 0;
  document.body.classList.add("in-battle", "in-replay");
  window.scrollTo(0, 0);
  const timeline = (replayTimeline = new ReplayTimeline(
    record.replay,
    createReplayBattle,
  ));
  prepareReplay(timeline);
  battle = replayTimeline.display(replay.perspective);
  refreshBattlefieldHeading();
  arena.setBattle(battle);
  preloadBattleEffects();
  arena.showPlacement(null, null);
  $(".lobby-bottom").classList.add("hidden");
  $("#lobby-footer").classList.add("hidden");
  $("#battle-tray").classList.remove("hidden");
  document
    .querySelectorAll(".match-top,.match-bottom,.match-crowns")
    .forEach((e) => e.classList.remove("hidden"));
  $(".mode-select").classList.add("hidden");
  $("#deploy-hint").classList.add("hidden");
  $(".replay-controls").classList.remove("hidden");
  $("#replay-side").classList.remove("hidden");
  syncReplayExit();
  syncReplayControl();
  refreshDeck();
  intro.start(replayOwnerName ?? profile.name, battle.mode, opponentName);
  elixir.reset(battle.time, battle.players.blue.elixir, battle.multiplier);
  nativeCards.reset(battle.time, battle.players.blue.hand);
  matchHud.reset(arena.effectTime, crownCounts());
  updateBattleUI(true);
  audio.startMusic(battle.time);
}
function watchPreviewReplay(
  record: RecordEntry,
  opener: HTMLElement,
  label: string,
  ownerName?: string,
) {
  const restore =
    screen === "lobby" ||
    (screen === "battle" && modalKey === "result" && !multiplayer)
      ? returnToModal(opener)
      : null;
  playReplay(
    record,
    ownerName,
    false,
    1,
    restore ? { restore, label } : undefined,
  );
}
function setReplaySpeed(value: number) {
  speed = value;
  audio.setRate(speed);
  const button = $("#replay-speed");
  button.textContent = `${speed}×`;
  const label = `Playback speed: ${speed}×`;
  button.setAttribute("aria-label", label);
  button.setAttribute("aria-keyshortcuts", "- = Shift+=");
  button.title = `${label}. Minus: slower; Plus or Equals: faster.`;
}
function syncReplayExit() {
  const label = replayReturn?.label ?? "Exit";
  const button = $("#replay-exit");
  button.textContent = replayReturn ? "Back" : "Exit";
  button.setAttribute("aria-label", label);
  button.title = label;
}

function showReplayCard(
  id: CardId,
  back: () => void,
  backLabel: string,
  side: "viewed" | "opponent" = "viewed",
) {
  if (screen !== "replay" || !replayData) return;
  const plays = replayCardPlays(replayData, id, side);
  const previous = adjacentReplayPlay(plays, battle.tick, -1);
  const next = adjacentReplayPlay(plays, battle.tick, 1);
  const label = (play: ReplayPlay | undefined) =>
    play ? ` · ${clock(play.tick * STEP)}` : "";
  const jump = (play: ReplayPlay | undefined) => {
    if (!play || screen !== "replay" || !graphicsAvailable) return;
    // An explicit study jump ends the dialog flow and keeps playback paused.
    modalPausedBattle = false;
    closeModal();
    paused = true;
    audio.stopMusic();
    seekReplayPlay(play);
    arena.renderer.domElement.focus({ preventScroll: true });
  };
  showCard(id, back, backLabel, {
    ...recordedCard(replayData,side,id),
    afterRender: () => {
      const footer = document.querySelector<HTMLElement>(".card-detail-footer");
      if (!footer) throw new Error("Replay card details are missing their footer.");
      footer.insertAdjacentHTML(
        "beforebegin",
        `<section class="replay-card-plays" aria-label="Recorded card plays"><p id="replay-card-play-summary">${side === "viewed" ? "Viewed side" : "Opponent"} · ${plays.length ? `${plays.length} recorded ${plays.length === 1 ? "play" : "plays"}` : "Not played in this recording"}</p><small>Jumps pause at the selected play.</small>${plays.length > 1 ? `<label class="practice-choice" for="replay-card-play-picker">Jump to a recorded play<span><select id="replay-card-play-picker" aria-describedby="replay-card-play-summary"><option value="">Choose a play</option>${plays.map((play, index) => `<option value="${play.tick}">Play ${index + 1} · ${clock(play.tick * STEP)}</option>`).join("")}</select>${icon("chevron-down")}</span></label>` : ""}<div><button class="secondary-button" id="replay-card-previous" ${previous ? "" : "disabled"}>Previous play${label(previous)}</button><button class="secondary-button" id="replay-card-next" ${next ? "" : "disabled"}>Next play${label(next)}</button></div></section>`,
      );
      const picker = document.querySelector<HTMLSelectElement>(
        "#replay-card-play-picker",
      );
      if (picker) {
        picker.onchange = () => {
          if (picker.value === "") return;
          jump(plays.find((play) => play.tick === Number(picker.value)));
        };
        picker.onkeydown = (event) => {
          if (event.key !== "Tab") event.stopPropagation();
        };
      }
      $("#replay-card-previous").onclick = () => jump(previous);
      $("#replay-card-next").onclick = () => jump(next);
    },
  });
}
function inspectReplayCard(slot: number) {
  if (screen !== "replay" || !graphicsAvailable || modalKey) return;
  replaySeeks.flush();
  // Inspect the currently visible hand, even during a long jump.
  if (replayTimeline?.pendingTick !== undefined) cancelReplayJump();
  const id = battle.players.blue.hand[slot];
  if (!id) return;
  // A seek can replace this slot. Retain focus on its current button.
  ($("#hand").children.item(slot) as HTMLElement | null)?.focus({
    preventScroll: true,
  });
  showReplayCard(id, closeModal, "Back to replay");
}
function showReplayDecks(back: () => void) {
  if (screen !== "replay" || !replayRecord || !replayData) return;
  const source = replayData;
  const format = replayRecord.practiceFormat;
  const decks = {
    viewed: [...battle.deck],
    opponent: [...battle.enemyDeck],
  };
  const usage = replayDeckUsage(
    (replayTimeline?.source ?? battle).actions,
    replayData?.perspective,
  );
  const names = {
    viewed: replayOwnerName ?? "Recorded player",
    opponent: opponentName,
  };
  modal(
    "Replay starting decks",
    `<div class="deck-inspection">
      <div class="recording-scroll">
        <div class="match-decks">${(["viewed", "opponent"] as const).map((side) => `
          <section class="match-deck-panel" data-replay-deck-side="${side}" aria-label="${side === "viewed" ? "Viewed side starting deck" : "Opponent starting deck"}">
            <div class="match-deck-heading"><div><h3>${esc(names[side])}</h3><p>${side === "viewed" ? "Viewed side" : "Opponent"}</p>${classicTitle(format, decks[side])}</div><span><i class="tiny-drop"></i> ${deckAverageCostLabel(decks[side], battle.rulesVersion)} average</span></div>
            <div class="match-deck-grid">${decks[side].map((id, index) => recordedCardHTML(source, side, id, `data-replay-deck-card="${index}"`)).join("")}</div>
            <div>
              <p class="replay-deck-play-total">${usage[side].total} ${usage[side].total === 1 ? "card play" : "card plays"} so far</p>
              ${deckTowerHTML(recordedTower(source, side))}${deckCompositionHTML(decks[side])}
            </div>
            <button class="text-button match-deck-code" data-replay-deck-code="${side}">${icon("copy")} Share deck code</button>
          </section>`).join("")}</div>
        <p class="room-note">Badges show how many times each card has been played so far.</p>
      </div>
      <div class="match-details-actions"><button class="secondary-button" id="replay-decks-back">Back to settings</button></div>
    </div>`,
    "replay-decks",
    true,
  );
  bindDeckTowers($(".recording-scroll"), "Back to replay decks");
  $("#replay-decks-back").onclick = back;
  document
    .querySelectorAll<HTMLButtonElement>("[data-replay-deck-card]")
    .forEach((button) => {
      const side = button.closest<HTMLElement>("[data-replay-deck-side]")!
        .dataset.replayDeckSide as keyof typeof usage;
      const count =
        usage[side].byCard.get(button.dataset.nativeCard as CardId) ?? 0;
      button.dataset.replayPlays = String(count);
      button.setAttribute(
        "aria-label",
        `${button.getAttribute("aria-label")}, ${count === 0 ? "not played yet" : `played ${count} ${count === 1 ? "time" : "times"}`}`,
      );
      if (count > 0) {
        const badge = document.createElement("span");
        badge.className = "replay-card-play-count";
        badge.ariaHidden = "true";
        badge.title = `${count} ${count === 1 ? "play" : "plays"} so far`;
        badge.textContent = count > 99 ? "99+" : String(count);
        button.append(badge);
      }
      button.onclick = () =>
        showReplayCard(
          button.dataset.nativeCard as CardId,
          returnToModal(button),
          "Back to replay decks",
          side,
        );
    });
  document
    .querySelectorAll<HTMLButtonElement>("[data-replay-deck-code]")
    .forEach((button) => {
      button.onclick = () => {
        const side = button.dataset.replayDeckCode as keyof typeof decks;
        showDeckCode(
          decks[side],
          `${names[side]}'s replay deck`,
          returnToModal(button),
          "Back to replay decks",
        );
      };
    });
}
function setReplayView(
  record: RecordEntry,
  playerName: string,
  opponentView: boolean,
) {
  const view = replayView(record, playerName, opponentView);
  replayRecordedName = playerName;
  replayOpponentView = opponentView;
  replayOwnerName = view.playerName;
  opponentName = view.opponentName;
  replayData = view.replay;
  $(".match-bottom .player-name").textContent = view.playerName;
  $(".competitor.enemy b").textContent = view.opponentName;
  $("#replay-side").setAttribute("aria-pressed", String(opponentView));
  $("#replay-side").setAttribute(
    "title",
    opponentView ? "View recorded player side" : "View opponent side",
  );
  replayPlays = buildReplayPlays(view.replay);
  refreshReplayStudy(view.replay);
  const plays = $<HTMLSelectElement>("#replay-plays");
  plays.replaceChildren(
    new Option(replayPlays.length ? "Jump to a play" : "No recorded plays", ""),
    ...replayPlays.map((play) => new Option(play.label, String(play.tick))),
  );
  plays.disabled = replayPlays.length === 0;
  plays.parentElement!.toggleAttribute("data-empty", plays.disabled);
  return view.replay;
}
function createReplayBattle(options: ConstructorParameters<typeof Battle>[0]) {
  return new Battle({ ...options, showPayments: true });
}
function projectReplay() {
  if (replayTimeline && battle !== replayTimeline.source)
    replayTimeline.display("red");
}
function updateConnection() {
  connectionWarning.setActive(
    screen === "battle" && multiplayer && !network.connected && !battle.winner,
  );
  const opponent = network.room?.players.find((p) => p.team !== network.team);
  const warning = !network.connected
    ? "Reconnecting… battle paused"
    : opponent && !opponent.connected
      ? "Friend disconnected · battle paused"
      : network.room?.paused
        ? "Battle paused · return to both game tabs"
        : "";
  // Keep live latency outside the tower health bars. Only a stopped match
  // needs the prominent notice inside the arena.
  const parent = warning ? matchTopEl : arenaTitleEl;
  if (peerStatusEl.parentElement !== parent) parent.append(peerStatusEl);
  setAttribute(peerStatusEl, "aria-live", warning ? "polite" : "off");
  setText(peerStatusEl, warning ||
    `FRIENDLY · ${network.latency ? `${network.latency} ms` : "Connected"}`);
}
function showMultiplayer() {
  if (screen !== "lobby") return;
  showPeerMultiplayer();
}
const linkedInvite = () => new URLSearchParams(location.hash.slice(1)).get("battle") ?? "";
let peerDraft = linkedInvite();
let peerReply = "";
function setPeerFormError(field: HTMLTextAreaElement, message: string) {
  const feedback = $<HTMLElement>(`#${field.id}-error`);
  setText(feedback, message);
  if (message) {
    field.setAttribute("aria-describedby", feedback.id);
    const form = field.form;
    const panel = form?.closest(".modal");
    const target =
      form && panel && form.offsetHeight <= panel.clientHeight
        ? form
        : feedback;
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
  } else field.removeAttribute("aria-describedby");
}
async function peerAction(
  action: () => Promise<void>,
  field?: HTMLTextAreaElement,
) {
  roomError = "";
  setText($("#peer-room-error"), "");
  const submitted = field?.value;
  try {
    await action();
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Could not connect. Try a new invite.";
    if (screen === "lobby" && modalKey === "room") {
      const current = field
        ? document.querySelector<HTMLTextAreaElement>(`#${field.id}`)
        : null;
      if (current) {
        if (current.value !== submitted) return;
        if (current !== field)
          current.form
            ?.querySelector<HTMLButtonElement>('button[type="submit"]')
            ?.focus();
        setPeerFormError(current, message);
        return;
      }
      const notice = $("#peer-room-error");
      setText(notice, message);
      notice.scrollIntoView({ block: "nearest" });
    }
    roomError = message;
  }
}
function bindPeerForm(
  id: "peer-invite" | "peer-reply",
  remember: (draft: string) => void,
  submit: (draft: string) => Promise<void>,
) {
  const field = document.querySelector<HTMLTextAreaElement>(`#${id}`);
  if (!field?.form) return;
  field.oninput = () => {
    remember(field.value);
    setPeerFormError(field, "");
  };
  field.form.onsubmit = (event) => {
    event.preventDefault();
    const draft = field.value;
    remember(draft);
    void peerAction(() => submit(draft), field);
  };
}
function legacyCopyValue(value: string) {
  const field = document.createElement("textarea");
  field.value = value;
  field.setAttribute("aria-hidden", "true");
  field.style.cssText =
    "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;font-size:16px";
  document.body.append(field);
  field.focus({ preventScroll: true });
  field.select();
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    // The visible source field remains available for manual selection.
  }
  field.remove();
  return copied;
}
async function copyTextValue(
  field: HTMLTextAreaElement,
  trigger: HTMLButtonElement,
) {
  trigger.focus({ preventScroll: true });
  if (navigator.clipboard?.writeText)
    try {
      await navigator.clipboard.writeText(field.value);
      return true;
    } catch {
      // Some browsers expose the API but reject it on an HTTP LAN origin.
    }
  // Only a copy action that still owns focus can change the selection.
  if (!field.isConnected || document.activeElement !== trigger) return false;
  if (legacyCopyValue(field.value)) {
    trigger.focus({ preventScroll: true });
    return true;
  }
  field.focus();
  field.select();
  return false;
}
function bindDeckCodeCopy(
  fieldSelector: string,
  buttonSelector: string,
  statusSelector: string,
  deck: readonly CardId[],
  state: { format?: string } = {},
) {
  const field = $<HTMLTextAreaElement>(fieldSelector);
  const copy = $<HTMLButtonElement>(buttonSelector);
  const status = $(statusSelector);
  const format = $<HTMLSelectElement>("#deck-share-format");
  const linkProblem = gameLinkProblem(deck);
  format.value = state.format ?? "code";
  const render = () => {
    state.format = format.value;
    const incompatible = format.value === "game" && !!linkProblem;
    copy.disabled = incompatible;
    field.value = incompatible ? "" : format.value === "game" ? encodeGameDeckLink(deck)
      : format.value === "arena" ? encodeArenaDeckLink(deck, location.href)
      : encodeDeckCode(deck);
    if (field.id === "battle-deck-code-value")
      setText($("label[for=battle-deck-code-value]"), format.value === "code" ? "Deck code" : "Deck link");
    field.scrollTop = 0;
    field.setSelectionRange(0, 0);
    copy.innerHTML = icon("copy") + (format.value === "code" ? " Copy deck code" : " Copy deck link");
    setText(status, incompatible ? linkProblem : "");
  };
  format.onchange = render;
  render();
  copy.onclick = async () => {
    const value = field.value;
    const copied = await copyTextValue(field, copy);
    if (!status.isConnected || field.value !== value) return;
    const type = format.value === "code" ? "code" : "link";
    setText(status, copied ? `Deck ${type} copied.` : `Select and copy the ${type} above.`);
    if (document.activeElement === field || document.activeElement === copy)
      status.parentElement?.scrollIntoView({
        block: "nearest",
        inline: "nearest",
      });
  };
}
function showPeerMultiplayer() {
  const peer = network;
  const room = peer.room;
  const loadout = peer.loadout;
  const footnote =
    '<p class="modal-footnote">Keep both game tabs open. Battles pause when either player switches apps. Some remote networks block direct play; try the same Wi-Fi if connecting fails.</p>';
  let content = "";
  if (room) {
    content = `<div class="room-banner">${icon("swords")}<span>${modeNames[room.mode]} · Level 11</span></div><p class="room-note">Base cards and Tower Princess only. Solo Heroes and Evolutions stay off. Deck or name changes clear both Ready checks.</p><div class="room-players">${room.players.map((p) => `<div class="room-player ${p.team}">${icon("shield")}<div><b>${esc(p.name)}</b><span>${p.ready ? "Ready for battle" : "Preparing deck"}</span></div>${icon(p.ready ? "check" : "swords")}</div>`).join("")}</div>${loadout ? `<section class="room-deck" data-peer-deck="${loadout.deck.join(",")}" aria-label="Your confirmed battle deck"><h3>Your battle deck</h3><div class="match-deck-grid">${loadout.deck.map((id) => cardHTML(id, `data-peer-card="${id}"`)).join("")}</div></section>` : ""}<button id="room-ready" class="primary-button" ${!peer.connected ? "disabled" : ""}>${room.players.find((p) => p.team === peer.team)?.ready ? "Cancel ready" : "Ready for battle"}</button>`;
  } else if (peer.setup === "gathering" || peer.setup === "connecting") {
    content = `<div class="room-banner">${icon("users")}<span>${peer.setup === "gathering" ? "Preparing your connection…" : "Connecting to your friend…"}</span></div><p class="room-note" role="status">${peer.setup === "gathering" ? "This usually takes a few seconds." : "Keep this tab open on both devices."}</p>`;
  } else if (peer.setup === "offer" || peer.setup === "answer") {
    const hosting = peer.setup === "offer";
    const localHost = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(
      location.hostname,
    );
    const shareValue = hosting
      ? localHost
        ? peer.signal
        : signalLink(peer.signal)
      : peer.signal;
    content = `<div class="room-banner">${icon("users")}<span>${hosting ? "1. Send your invite" : "2. Send your reply"}</span></div><p class="room-note">${hosting ? (localHost ? "On the other phone, open this game at your computer's Wi-Fi address, then paste this invite code." : "Send this invite to your friend. They can open it or paste it into Play with a friend.") : "Send this reply back to the player who invited you. Keep this tab open while they paste it."}</p><div class="peer-sharing"><label class="field-label" for="peer-share">${hosting ? (localHost ? "INVITE CODE" : "INVITE LINK") : "CONNECTION REPLY"}</label><textarea id="peer-share" class="name-input peer-code" readonly rows="2" spellcheck="false">${esc(shareValue)}</textarea><div class="peer-share-actions"><button class="secondary-button" id="copy-peer">${hosting ? "Copy invite" : "Copy reply"}</button>${typeof navigator.share === "function" ? `<button class="secondary-button" id="share-peer">${hosting ? "Share invite" : "Share reply"}</button>` : ""}</div><p id="peer-share-status" role="status"></p></div>${hosting ? `<div class="room-divider">2. CONNECT YOUR FRIEND</div><form id="peer-accept-form"><label class="field-label" for="peer-reply">PASTE THEIR REPLY</label><textarea id="peer-reply" class="name-input peer-code" rows="2" placeholder="CR1.…" spellcheck="false" required>${esc(peerReply)}</textarea><button class="primary-button" type="submit">Connect friend</button><p class="peer-form-error" id="peer-reply-error" role="status"></p></form>` : '<p class="room-note" role="status">Waiting for your friend to connect…</p>'}`;
  } else {
    content = `<div class="room-banner">${icon("users")}<span>Two players. One crown.</span></div><p class="room-note">Play directly between browsers at level 11 with base cards and Tower Princess. Create an invite, then exchange one reply to connect.</p><button class="primary-button" id="create-peer">Create an invite</button><div class="room-divider">OR JOIN A FRIEND</div><form id="peer-join-form"><label class="field-label" for="peer-invite">PASTE THEIR INVITE</label><textarea id="peer-invite" class="name-input peer-code" rows="2" placeholder="Invite link or CR1.…" spellcheck="false" required>${esc(peerDraft)}</textarea><button class="secondary-button" type="submit">Join friend</button><p class="peer-form-error" id="peer-invite-error" role="status"></p></form>`;
  }
  modal(
    "Play with a friend",
    `<p class="room-error" id="peer-room-error" role="status">${esc(roomError)}</p>${content}${footnote}${peer.setup !== "idle" ? '<button id="cancel-peer" class="text-button">Leave connection</button>' : ""}`,
    "room",
    false,
    $("#friend-button"),
  );
  const player = () => ({ name: profile.name, deck: profile.deck });
  const deck = document.querySelector<HTMLElement>(".room-deck");
  if (deck) bindPeerRoomCards(deck);
  document
    .querySelector<HTMLButtonElement>("#create-peer")
    ?.addEventListener("click", () => {
      peerReply = "";
      void peerAction(() =>
        peer.offer(player(), mode === "training" ? "classic" : mode),
      );
    });
  bindPeerForm(
    "peer-invite",
    (draft) => (peerDraft = draft),
    async (draft) => {
      await peer.answer(draft, player());
      if (peer.setup !== "answer") return;
      // The invite has been used. A reload should return to the lobby.
      peerDraft = "";
      if (linkedInvite())
        history.replaceState(history.state, "", location.pathname + location.search);
    },
  );
  bindPeerForm(
    "peer-reply",
    (draft) => (peerReply = draft),
    (draft) => peer.accept(draft),
  );
  const sharing = document.querySelector<HTMLElement>(".peer-sharing");
  if (sharing) {
    const field = $<HTMLTextAreaElement>("#peer-share");
    const copy = $<HTMLButtonElement>("#copy-peer");
    const status = $("#peer-share-status");
    let shareAction = 0;
    const report = (action: number, trigger: HTMLElement, message: string) => {
      if (action !== shareAction || !sharing.isConnected) return;
      setText(status, message);
      if (document.activeElement === trigger || document.activeElement === field)
        sharing.scrollIntoView({ block: "nearest", inline: "nearest" });
    };
    copy.onclick = async () => {
      const action = ++shareAction;
      const copied = await copyTextValue(field, copy);
      report(
        action,
        copy,
        copied
          ? "Copied. Send it to your friend."
          : document.activeElement === field
            ? "Selected. Use your browser’s Copy action."
            : "Select and copy the text above.",
      );
    };
    const share = document.querySelector<HTMLButtonElement>("#share-peer");
    if (share)
      share.onclick = async () => {
        const action = ++shareAction;
        share.focus({ preventScroll: true });
        setText(status, "");
        const value = field.value;
        try {
          await navigator.share(
            value.startsWith("http")
              ? { title: "Clash Royale browser battle", url: value }
              : { title: "Clash Royale browser battle", text: value },
          );
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError")
            return;
          report(
            action,
            share,
            peer.setup === "offer"
              ? "Could not share. Copy the invite instead."
              : "Could not share. Copy the reply instead.",
          );
        }
      };
  }
  document
    .querySelector<HTMLButtonElement>("#cancel-peer")
    ?.addEventListener("click", () => {
      peer.leave();
      roomError = "";
      showPeerMultiplayer();
    });
  document
    .querySelector<HTMLButtonElement>("#room-ready")
    ?.addEventListener("click", () => {
      const ready = !peer.room?.players.find((p) => p.team === peer.team)
        ?.ready;
      if (ready && !graphicsAvailable) return;
      if (ready && !peer.updatePlayer(player())) {
        roomError =
          "Could not confirm your deck. Check your name and connection, then try Ready again.";
        showPeerMultiplayer();
        return;
      }
      roomError = "";
      peer.send({ type: "ready", ready });
    });
}
function bindPeerRoomCards(deck: HTMLElement) {
  deck.querySelectorAll<HTMLButtonElement>("[data-peer-card]").forEach((button) => {
    button.onclick = () => {
      const id = button.dataset.peerCard as CardId;
      const current = network.room;
      const restore = returnToModal(button);
      showCard(
        id,
        () => {
          const room = network.room;
          if (
            !room ||
            room.code !== current?.code ||
            room.matchId !== current.matchId ||
            room.phase !== "waiting"
          ) {
            showPeerMultiplayer();
            return;
          }
          restore();
          if (!refreshPeerRoom()) {
            showPeerMultiplayer();
            return;
          }
          if (!button.isConnected) {
            const replacement =
              deck.querySelector<HTMLElement>(`[data-peer-card="${id}"]`) ??
              $(".close-modal");
            replacement.focus();
          }
        },
        "Back to friend lobby",
      );
    };
  });
}
// Room packets can arrive while a friend presses Ready. Keep the button node
// and its click listener in place so a simultaneous status update cannot drop
// that press between pointer-down and click (notably across Chrome/WebKit).
function refreshPeerRoom() {
  const peer = network;
  const room = peer.room;
  const ready = document.querySelector<HTMLButtonElement>("#room-ready");
  const list = document.querySelector<HTMLElement>(".room-players");
  if (!room || !ready || !list) return false;
  setText($("#peer-room-error"), roomError || connectionStatus);
  const rows = room.players.map((player) => ({
    player,
    row: list.querySelector<HTMLElement>(`.room-player.${player.team}`),
  }));
  if (rows.some(({ row }) => !row)) return false;
  for (const { player, row } of rows) {
    const name = row!.querySelector<HTMLElement>("b");
    const status = row!.querySelector<HTMLElement>("div > span");
    const symbol = row!.lastElementChild;
    if (!name || !status || !symbol) return false;
    setText(name, player.name);
    setText(status, player.ready ? "Ready for battle" : "Preparing deck");
    const readyIcon = player.ready ? "check" : "swords";
    if (symbol.getAttribute("data-lucide") !== readyIcon)
      symbol.outerHTML = icon(readyIcon);
  }
  setText(
    ready,
    room.players.find((player) => player.team === peer.team)?.ready
      ? "Cancel ready"
      : "Ready for battle",
  );
  const disabled = !graphicsAvailable || !peer.connected;
  if (ready.disabled !== disabled) ready.disabled = disabled;
  const deck = document.querySelector<HTMLElement>(".room-deck");
  const loadout = peer.loadout;
  if (loadout && deck && deck.dataset.peerDeck !== loadout.deck.join(",")) {
    deck.dataset.peerDeck = loadout.deck.join(",");
    deck.querySelector<HTMLElement>(".match-deck-grid")!.innerHTML =
      loadout.deck.map((id) => cardHTML(id, `data-peer-card="${id}"`)).join("");
    bindPeerRoomCards(deck);
    nativeCards.hydrate(deck);
  }
  syncGraphicsStatus();
  return true;
}
network.onSetup = () => {
  if (screen === "lobby" && modalKey === "room") showPeerMultiplayer();
};
network.onConnection = (status) => {
  connectionStatus =
    status === "connecting"
      ? "Connecting…"
      : status === "reconnecting"
        ? "Reconnecting…"
        : "";
  if (multiplayer) {
    updateConnection();
    syncPeerRematch();
  } else if (modalKey === "room") {
    const err = document.querySelector<HTMLElement>(".room-error");
    if (err) err.textContent = connectionStatus;
  }
};
network.onMessage = (message) => {
  if (message.type === "room") {
    if (
      screen === "battle" &&
      battle.winner &&
      message.room.phase === "waiting" &&
      message.room.matchId !== networkBattleCode
    ) {
      enterLobby(true);
      showMultiplayer();
    }
    syncPeerRematch();
    if (screen === "replay" && message.room.phase === "waiting" && !friendWaiting) {
      friendWaiting = true;
      toast("Your friend connected. Leave the replay to get ready.");
    }
    if (screen === "lobby" && message.room.phase === "waiting")
      network.updatePlayer({ name: profile.name, deck: profile.deck });
    if (screen === "lobby" && modalKey === "room" && !refreshPeerRoom())
      showMultiplayer();
    if (multiplayer) updateConnection();
  }
  if (message.type === "state") {
    const matchId = message.matchId ?? network.room?.code;
    const joining = networkBattleCode !== matchId || !multiplayer;
    if (joining) {
      networkBattleCode = matchId!;
      startBattle(true);
    }
    if (message.replay) networkReplay = message.replay;
    applySnapshot(battle, message.state, network.team);
    if (message.countdownMs > 0)
      intro.clock.time = Math.max(
        0,
        INTRO_ACTION_TIME - message.countdownMs / 1000,
      );
    else if (intro.clock.blocking) intro.clock.time = INTRO_ACTION_TIME;
    if (joining) {
      arena.setBattle(battle, "peer");
      snapshotClock.reset();
      preloadBattleEffects();
      if (battle.tick > 0) {
        eventCursor = battle.events.at(-1)?.id ?? 0;
        combatAudio.skip(battle.audioEvents);
        intro.skip();
      }
      elixir.reset(battle.time, battle.players.blue.elixir, battle.multiplier);
      nativeCards.reset(battle.time, battle.players.blue.hand);
      matchHud.reset(arena.effectTime, crownCounts());
      updateBattleUI(true);
    } else if (document.hidden) {
      eventCursor = battle.events.at(-1)?.id ?? eventCursor;
      combatAudio.skip(battle.audioEvents);
    }
    if (graphicsAvailable && !document.hidden && !battle.winner) {
      // Consume before another state replaces this snapshot or a graphics frame
      // delays presentation. The independent audio cursor prevents duplicates.
      combatAudio.consume(battle.audioEvents, battle.seed, battle.time, battle.rulesVersion);
      updateCombatAudio();
    }
  }
  if (message.type === "ack") {
    const receipt = deploymentFeedback.acknowledge(message);
    const status = $("#keyboard-deployment-status");
    const ownsStatus =
      !!receipt &&
      multiplayer &&
      screen === "battle" &&
      !battle.winner &&
      status.textContent === receipt.submitted;
    if (ownsStatus) status.textContent = receipt!.announcement;
    if (!message.ok) {
      if (multiplayer && screen === "battle") {
        if (receipt && !battle.winner) playDropError(message.unaffordable);
        updateBattleUI();
      }
      toast(receipt?.announcement ?? message.reason, !ownsStatus);
    }
  }
  if (message.type === "error") {
    roomError = message.message;
    if (multiplayer) {
      if (message.fatal) {
        lobby();
        showMultiplayer();
      } else toast(message.message);
    } else if (modalKey === "room") showMultiplayer();
  }
  if (
    message.type === "reward-emote" &&
    isRewardEmote(message.name) &&
    graphicsAvailable &&
    screen === "battle" &&
    !battle.winner
  )
    emotes.show(message.team === network.team ? "blue" : "red", message.name);
  if (
    message.type === "emote" &&
    graphicsAvailable &&
    screen === "battle" &&
    !battle.winner
  )
    emotes.show(
      message.team === network.team ? "blue" : "red",
      message.kind ?? "laugh",
    );
  if (
    message.type === "quick-chat" &&
    graphicsAvailable &&
    screen === "battle" &&
    !battle.winner
  )
    emotes.show(message.team === network.team ? "blue" : "red", message.phrase);
};

function draftFormatsHTML() {
  return `<div class="draft-formats" role="group" aria-label="Draft practice">${(Object.keys(formats) as Format[]).map(id=>`<button class="secondary-button" data-format="${id}" aria-haspopup="dialog" aria-description="${esc(draftDescriptions[id])}">${modeIcon(draftIcons[id])}<span>${formats[id]}</span></button>`).join("")}</div>`;
}

function bindDraftFormats(fromModes: boolean) {
  for (const id of Object.keys(formats) as Format[]) {
    const button = $(`[data-format="${id}"]`);
    button.onclick = () => showDraft(
      id, returnToModal(button), fromModes ? "Back to modes" : "Back to practice",
      { mode: fromModes ? "classic" : practiceMode, classicPool: fromModes ? "friendly" : "all" },
    );
  }
}

function showModes() {
  if (screen !== "lobby") return;
  const choices = [
    { id: "classic", copy: "Win trophies and chests." },
    { id: "double", copy: "0 elixir · 2× refill" },
    { id: "triple", copy: "0 elixir · 3× refill" },
    { id: "seven", copy: "0 elixir · 7× refill" },
    { id: "ramp", copy: "1× to 5× over five minutes." },
    { id: "training", copy: "Relaxed AI. No trophy risk." },
  ] as const;
  const option = (
    id: string,
    title: string,
    copy: string,
    art: string,
    attributes: string,
    current = false,
  ) =>
    `<button id="${id}" class="mode-option" ${attributes} aria-describedby="${id}-copy"><span class="mode-icon" aria-hidden="true">${art}</span><strong id="${id}-title" class="mode-option-title">${title}</strong><span id="${id}-copy" class="mode-option-copy">${copy}</span><span class="mode-option-marker" aria-hidden="true">${icon(current ? "circle-check" : "chevron-right")}</span></button>`;
  modal(
    "Choose your battle",
    `<div class="mode-list">${choices
      .map(({ id, copy }) =>
        option(
          `mode-${id}`,
          `<span class="mode-title-full">${esc(modeTitles[id])}</span><span class="mode-title-short">${modeNames[id]}</span>`,
          copy,
          modeIcon(id),
          `data-mode="${id}" aria-labelledby="mode-${id}-title"${id === mode ? ' aria-current="true"' : ""}`,
          id === mode,
        ),
      )
      .join("")}${option(
      "choose-practice-opponent",
      "Practice a deck",
      "Pick both starting decks.",
      icon("layers-2"),
      'aria-label="Choose a practice opponent" aria-haspopup="dialog"',
    )}${option(
      "choose-daily-practice",
      "Daily practice",
      "Fixed decks. No rewards.",
      icon("calendar-days"),
      'aria-labelledby="choose-daily-practice-title" aria-haspopup="dialog"',
    )}</div><div class="mode-drafts"><h3>Draft practice</h3>${draftFormatsHTML()}</div>`,
    "modes",
    false,
    $(".mode-select"),
  );
  bindDraftFormats(true);
  const practice = $("#choose-practice-opponent");
  practice.onclick = () => {
    practiceSetupBack = {
      label: "Back to battle modes",
      restore: returnToModal(practice),
    };
    showPracticeOpponents();
  };
  const daily = $("#choose-daily-practice");
  daily.onclick = () => showDailyPractice(daily);
  for (const { id } of choices)
    $(`[data-mode="${id}"]`).onclick = () => {
      mode = id;
      refreshDeck();
      $("#mode-name").textContent = modeNames[mode];
      $(".mode-select .mode-art").outerHTML = modeIcon(id);
      closeModal();
      audio.play("button_click_02");
    };
}
function showDailyPractice(
  opener: HTMLElement,
  date = new Date(),
  backLabel = "Back to battle modes",
) {
  if (screen !== "lobby") return;
  const restore = returnToModal(opener);
  const back = () => {
    restore();
    const speed = document.querySelector<HTMLSelectElement>("#practice-speed");
    if (speed) speed.value = String(practiceSpeed);
  };
  let challenge = dailyPractice(date);
  const note = () =>
    `<time datetime="${challenge.day}">${challenge.day}</time> UTC · Fixed decks, Classic pace and starting shuffle for this date. Practice AI; no trophies or rewards.`;
  const panels = () => {
    const { practice, playerStyle, opponentStyle } = challenge;
    return (["yours", "opponent"] as const)
      .map((side) => {
        const deck = side === "yours" ? practice.playerDeck! : practice.deck;
        return `<section class="match-deck-panel" data-daily-side="${side}"><div class="match-deck-heading"><div><h3>${side === "yours" ? "Your daily deck" : "Opponent daily deck"}</h3><p>${esc(side === "yours" ? playerStyle : opponentStyle)}</p></div><span><i class="tiny-drop"></i> ${deckAverageCostLabel(deck)} average</span></div>${deckCompositionHTML(deck)}${deckTowerHTML()}<div class="match-deck-grid">${deck.map((id, index) => cardHTML(id, `data-daily-card="${side}-${index}"`)).join("")}</div></section>`;
      })
      .join("");
  };
  modal(
    "Daily practice",
    `<div class="daily-date-controls"><label class="field-label" for="daily-practice-day">UTC date</label><input class="name-input" type="date" id="daily-practice-day" value="${challenge.day}" min="0001-01-01" max="9999-12-31" required aria-describedby="daily-date-error daily-practice-note"/><button class="secondary-button" id="daily-today">Today</button></div><p id="daily-date-error" role="alert" hidden></p><p class="room-note" id="daily-practice-note">${note()}</p><div class="match-decks" id="daily-practice-decks" data-daily-day="${challenge.day}">${panels()}</div>${practiceSpeedHTML()}<div class="practice-record" id="daily-practice-record" role="status" aria-live="polite" aria-atomic="true"><p></p><small>From your current battle log.</small></div><button class="secondary-button practice-review" id="review-daily-practice" hidden>${icon("play")} Review latest attempt</button><div class="match-details-actions"><button class="text-button" id="daily-practice-back">${esc(backLabel)}</button><button class="primary-button" id="start-daily-practice" aria-describedby="daily-practice-note">${icon("target")} Start daily practice</button></div>`,
    "daily-practice",
    true,
  );
  bindPracticeSpeed();
  bindDeckTowers($("#daily-practice-decks"), "Back to daily practice");
  const dateField = $<HTMLInputElement>("#daily-practice-day");
  const start = $<HTMLButtonElement>("#start-daily-practice");
  const review = $<HTMLButtonElement>("#review-daily-practice");
  let latestRecord: RecordEntry | undefined;
  function updateRecord() {
    const result = dailyPracticeResults(profile.history, challenge.day);
    latestRecord = result.latest;
    review.hidden = !latestRecord;
    review.disabled = !dateField.validity.valid;
    $("#daily-practice-record p").textContent = latestRecord
      ? `Saved daily attempts: ${result.wins} ${result.wins === 1 ? "win" : "wins"} · ${result.losses} ${result.losses === 1 ? "loss" : "losses"} · ${result.draws} ${result.draws === 1 ? "draw" : "draws"}.`
      : "No saved attempts for this UTC date.";
  }
  review.onclick = () => {
    if (latestRecord)
      watchPreviewReplay(latestRecord, review, "Back to daily practice");
  };
  function bindCards() {
    document
      .querySelectorAll<HTMLButtonElement>("[data-daily-card]")
      .forEach((button) => {
        button.onclick = () =>
          showCard(
            button.dataset.nativeCard as CardId,
            returnToModal(button),
            "Back to daily practice",
          );
      });
  }
  function updateDaily(date: Date) {
    const next = dailyPractice(date);
    if (dateField.value !== next.day) dateField.value = next.day;
    const error = $("#daily-date-error");
    if (!error.hidden) {
      dateField.removeAttribute("aria-invalid");
      error.textContent = "";
      error.hidden = true;
      start.disabled = false;
      review.disabled = false;
    }
    if (next.day === challenge.day) return;
    challenge = next;
    $("#daily-practice-note").innerHTML = note();
    const decks = $("#daily-practice-decks");
    decks.dataset.dailyDay = challenge.day;
    decks.innerHTML = panels();
    nativeCards.hydrate(decks);
    bindCards();
    updateRecord();
  }
  dateField.onchange = () => {
    const selected = dateField.valueAsDate;
    if (!dateField.validity.valid || !selected) {
      dateField.setAttribute("aria-invalid", "true");
      $("#daily-date-error").textContent = "Choose a valid UTC date.";
      $("#daily-date-error").hidden = false;
      start.disabled = true;
      review.disabled = true;
      return;
    }
    updateDaily(selected);
  };
  $("#daily-today").onclick = () => updateDaily(new Date());
  $("#daily-practice-back").onclick = back;
  start.onclick = () => {
    practiceMode = "classic";
    startBattle(false, challenge.practice, challenge.practice.openingSeed);
  };
  bindCards();
  updateRecord();
}
function dailyRecordButtonHTML(day: string) {
  return `<div class="replay-export"><button class="secondary-button" id="open-recorded-daily">${icon("target")} Open daily practice</button><p>Revisit the fixed matchup and opening for <time datetime="${day}">${day}</time> UTC.</p></div>`;
}
function bindDailyRecordButton(day: string | undefined, backLabel: string) {
  if (!day) return;
  const button = $("#open-recorded-daily");
  button.onclick = () =>
    showDailyPractice(button, new Date(`${day}T00:00:00Z`), backLabel);
}
function practiceOptionsHTML() {
  return `<div class="practice-pace"><label class="practice-choice" for="practice-pace">Practice pace<span><select id="practice-pace" aria-describedby="practice-pace-help">${MODES.map((pace) => `<option value="${pace}" ${pace === practiceMode ? "selected" : ""}>${modeNames[pace]}</option>`).join("")}</select>${icon("chevron-down")}</span></label><p class="practice-pace-help" id="practice-pace-help">Training uses relaxed AI. Classic and Training start with 6 elixir. Ramp Up starts with 3 and speeds up each minute. Fixed 2×, 3× and 7× modes start empty.</p></div>${practiceSpeedHTML()}`;
}
function recordModeName(record: RecordEntry) {
  if (record.practiceFormat && record.mode === "classic")
    return formats[record.practiceFormat] + " · Practice";
  const format = record.practiceFormat ? formats[record.practiceFormat] + " · " : "";
  return `${format}${modeNames[record.mode]}${record.practice ? " · Practice" : ""}`;
}
function bindPracticeOptions(onChange?: () => void) {
  bindPracticeSpeed();
  const select = document.querySelector<HTMLSelectElement>("#practice-pace");
  if (!select) return;
  select.onchange = () => {
    const value = select.value;
    if (isMode(value)) {
      practiceMode = value;
      onChange?.();
    }
  };
}
function tryPracticeDeck(
  source: PracticeSourceDeck,
  opener: HTMLElement,
  backLabel: string,
) {
  if (screen !== "lobby") return;
  const restore = returnToModal(opener);
  practiceSetupBack = {
    label: backLabel,
    restore: () => {
      restore();
      const pace = document.querySelector<HTMLSelectElement>("#practice-pace");
      if (pace) pace.value = practiceMode;
      const rate = document.querySelector<HTMLSelectElement>("#practice-speed");
      if (rate) rate.value = String(practiceSpeed);
    },
  };
  practicePreviousDeck = { ...source, deck: [...source.deck] };
  practiceDeckChoice = "previous";
  practiceOpponentIndex = SOLO_OPPONENTS.length + profile.activeDeck;
  practiceOpponentSearch = "";
  showPracticeOpponents();
}
function changePracticeMatchup(practice: PracticeOpponent) {
  const selection = continuedPracticeChoices(
    practice,
    profile.decks,
    profile.activeDeck,
  );
  lobby();
  practiceDeckChoice = selection.playerChoice;
  practiceOpponentIndex = selection.opponentIndex;
  practicePreviousDeck = selection.previousDeck;
  practiceMode = practice.mode;
  showPracticeOpponents();
}
const draftIcons = { draft: "draft", picks: "picks", classic: "decks" } as const;
function classicTitle(format: Format | undefined, deck: readonly CardId[]) {
  const name = format === "classic" && classicDeckName(deck);
  return name ? `<strong class="classic-deck-name">${esc(name)}</strong>` : "";
}

function showDraft(
  format: Format,
  back: () => void,
  backLabel: string,
  {mode, playerDeck, classicPool}: Pick<PracticeOpponent, "mode" | "playerDeck" | "classicPool">,
) {
  const pair = format === "draft";
  const title = modeTitles[draftIcons[format]];
  let draft: Draft;
  modal(esc(title), `<section class="draft-panel">
    <div class="draft-status">
      <div id="draft-turn" role="status"></div>
      <button class="secondary-button" id="draft-review" aria-pressed="false">Decks</button>
    </div>
    <div class="draft-progress" hidden>
      <div role="group" aria-label="Your picks"></div><div role="group" aria-label="Opponent picks"></div>
    </div>
    <div class="draft-scroll">
      <div id="draft-pool">
        <p>${pair ? esc(draftDescriptions[format]) : "Pick one, then take turns picking two."}</p>
        <div class="draft-grid ${pair ? "draft-pair" : ""}"></div>
      </div>
      <div id="draft-decks" hidden></div>
    </div>
    <div class="draft-actions">
      <button class="secondary-button" id="draft-back" data-dismiss-back>${esc(backLabel)}</button>
      <button class="secondary-button" id="draft-again">New deal</button>
      <button class="secondary-button" id="draft-inspect" aria-controls="draft-pool" aria-pressed="false" hidden>Inspect</button>
      <button class="primary-button" id="start-draft" hidden>Battle</button>
    </div>
  </section>`, "draft", true);
  const scroll = $(".draft-scroll"), pool = $("#draft-pool"), grid = $(".draft-grid");
  const decks = $("#draft-decks"), review = $<HTMLButtonElement>("#draft-review");
  const start = $("#start-draft");
  const progress = $(".draft-progress");
  const sides = Array.from(progress.children);
  function updateProgress() {
    [draft.player, draft.rival].forEach((cards, side) => {
      const row = sides[side];
      if (!row.childElementCount) {
        row.innerHTML = `<strong>${side ? "Opponent" : "You"}</strong>${"<span></span>".repeat(8)}`;
      }
      cards.forEach((id, i) => {
        const slot = row.children[i+1];
        if (!slot.firstChild) slot.innerHTML = `<img src="${cardArt(id)}" alt="${esc(CARD_MAP[id].name)}">`;
      });
    });
  }
  const inspect = $("#draft-inspect");
  let inspecting = false;
  let poolScroll = 0;

  function inspectCard(button: HTMLButtonElement, id: CardId) {
    showCard(id, returnToModal(button, scroll), "Back to draft", {
      form: button.dataset.cardForm === "evo" ? "evo" : "",
      afterRender: () => $("#card-back").setAttribute("data-dismiss-back", ""),
    });
  }

  function setInspection(active: boolean) {
    // Invalidate any card detail still loading when the player resumes picking.
    modalRevision++;
    inspecting = active;
    inspect.setAttribute("aria-pressed", String(active));
    setText(inspect, active ? "Resume picks" : "Inspect");
    for (const button of grid.querySelectorAll<HTMLButtonElement>(".game-card")) {
      button.disabled = !active && !!button.dataset.pickedBy;
      if (active) button.setAttribute("aria-haspopup", "dialog");
      else button.removeAttribute("aria-haspopup");
    }
    showTurn();
  }
  inspect.onclick = () => setInspection(!inspecting);

  function deckHTML(side: string, cards: CardId[]) {
    const evolution = format === "classic" && classicPool === "evolution" ? classicEvolution(cards) : undefined;
    const average = cards.length ? `<span><i class="tiny-drop"></i> ${deckAverageCostLabel(cards)} avg</span>` : "";
    return `<section class="draft-side"><h3>${side} · ${cards.length}/8 ${average}</h3>
      ${classicTitle(format, cards)}
      <div>${cards.map(id => cardHTML(id, 'data-drafted="' + id + '" aria-haspopup="dialog"', "", CURRENT_RULES, id === evolution ? "evo" : "")).join("")}</div>
      ${cards.length ? deckCompositionHTML(cards) : "<p>No cards yet</p>"}</section>`;
  }
  function showDecks(open: boolean) {
    if (open && !pool.hidden) poolScroll = scroll.scrollTop;
    pool.hidden = open;
    progress.hidden = open;
    inspect.hidden = open;
    decks.hidden = !open;
    review.setAttribute("aria-pressed", String(open));
    setText(review, open ? "Picks" : "Decks");
    if (open && !decks.childElementCount) {
      decks.innerHTML = deckHTML("Your deck", draft.player) + deckHTML("Opponent", draft.rival);
      nativeCards.hydrate(decks);
      decks.querySelectorAll<HTMLButtonElement>("[data-drafted]").forEach(button => {
        button.onclick = () => inspectCard(button, button.dataset.drafted as CardId);
      });
    }
    scroll.scrollTop = open ? 0 : poolScroll;
  }
  let lastPicks = "";
  function showTurn() {
    const turn = pair ? draft.player.length / 2 + 1 : draft.player.length + 1;
    const action = inspecting ? "Inspect a card" : `Pick ${turn} of ${pair ? 4 : 8}`;
    const status = draft.complete ? "Decks ready · Practice only" :
      `${action}<small>You · ${draft.player.length}/8 &nbsp; Opponent · ${draft.rival.length}/8</small>`;
    $("#draft-turn").innerHTML = status + (lastPicks ? `<span class="sr-only">${esc(lastPicks)}</span>` : "");
  }
  function update(initial: boolean) {
    decks.replaceChildren();
    const done = draft.complete;
    start.hidden = !done;
    review.hidden = done;
    review.disabled = !draft.player.length;
    showTurn();
    if (done) {
      grid.replaceChildren();
      showDecks(true);
      if (!initial) start.focus({preventScroll:true});
      return;
    }
    updateProgress();
    if (initial || pair) {
      grid.innerHTML = draft.choices.map(id => cardHTML(id, `data-pick="${id}"`)).join("");
      nativeCards.hydrate(grid);
    } else {
      // Keep the shared pool in its original order as both sides claim cards.
      for (const button of grid.querySelectorAll<HTMLButtonElement>("[data-pick]")) {
        const id = button.dataset.pick as CardId;
        const owner = draft.player.includes(id) ? "You" : draft.rival.includes(id) ? "AI" : "";
        if (!owner) continue;
        delete button.dataset.pick;
        button.disabled = true;
        button.dataset.pickedBy = owner;
        button.setAttribute("aria-label", owner + " · " + CARD_MAP[id].name);
      }
    }
  }
  function deal() {
    if (inspecting) setInspection(false);
    const seed = Math.floor(Math.random() * 2147483646) + 1;
    const lastDeck = draft?.player ?? playerDeck;
    draft = new Draft(format, seed, classicPool);
    // Adjacent Classic seeds choose different player decks, even at wraparound.
    if (format === "classic" && lastDeck && draft.player.every((id, i) => id === lastDeck[i]))
      draft = new Draft(format, seed + 1, classicPool);
    poolScroll = 0;
    lastPicks = "";
    for (const row of sides) row.replaceChildren();
    showDecks(false);
    update(true);
  }
  grid.onclick = event => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>(".game-card") : null;
    if (!button || pool.hidden || !grid.isConnected) return;
    if (inspecting) return inspectCard(button, button.dataset.nativeCard as CardId);
    const previous = draft.rival.length;
    if (!button.dataset.pick || !draft.pick(button.dataset.pick as CardId)) return;
    const taken = draft.rival.slice(previous).map(id => CARD_MAP[id].name);
    lastPicks = `Picked ${CARD_MAP[button.dataset.pick as CardId].name}.`;
    if (pair) lastPicks += ` Received ${CARD_MAP[draft.player[draft.player.length - 1]].name}.`;
    if (taken.length) lastPicks += ` Opponent received ${taken.join(" and ")}.`;
    const nextSlot = button.nextElementSibling;
    update(false);
    if (!draft.complete && !event.detail) {
      let next = pair ? null : nextSlot;
      while (next && !next.hasAttribute("data-pick")) next = next.nextElementSibling;
      (next as HTMLElement | null ?? grid.querySelector<HTMLElement>("[data-pick]"))?.focus();
    }
  };
  review.onclick = () => {
    // A deferred card detail belongs only to the deck that opened it.
    modalRevision++;
    showDecks(!pool.hidden);
  };
  start.onclick = () => {
    if (draft.complete) startBattle(false, {
      name: formats[format] + " AI", style: formats[format], mode,
      deck: draft.rival, playerDeck: draft.player, format, classicPool,
    });
  };
  if (format === "classic") {
    const heading = $(".modal-heading > div");
    heading.classList.add("classic-heading");
    heading.insertAdjacentHTML("beforeend", `<label class="practice-choice"><span>
      <select id="classic-rotation" aria-label="Classic deck rotation">${(Object.keys(classicLabels) as ClassicPool[]).map(key =>
        `<option value="${key}">${esc(classicLabels[key])} · ${classicRotation(key).length}</option>`).join("")}</select>
      ${icon("chevron-down")}</span></label>`);
    const select = $<HTMLSelectElement>("#classic-rotation");
    select.value = classicPool ?? "all";
    select.onchange = () => {
      modalRevision++;
      classicPool = select.value as ClassicPool;
      deal();
    };
  }
  $("#draft-back").onclick = back;
  $("#draft-again").onclick = () => {
    modalRevision++;
    deal();
  };
  deal();
}

function showPracticeOpponents() {
  if (screen !== "lobby") return;
  const savedDecks = profile.decks.map((deck, index) =>
    index === profile.activeDeck ? profile.deck : deck,
  );
  const roster = practiceRoster(savedDecks, practicePreviousDeck);
  const choices = practiceDeckChoices(savedDecks, practicePreviousDeck);
  let playerChoice =
    choices.find(
      (choice) =>
        choice.value === (practiceDeckChoice ?? String(profile.activeDeck)),
    ) ?? choices[profile.activeDeck];
  let opponent = roster[practiceOpponentIndex] ?? roster[0];
  let matchingOpponents: ReturnType<typeof practiceOpponents> = [];
  const groupFor = (choice: {
    savedSlot?: number;
    previous?: true;
    category?: string;
  }) =>
    choice.previous
      ? (choice.category ?? "Previous practice")
      : choice.savedSlot !== undefined
        ? "Your saved decks"
        : "Curated decks";
  const playerOptions = [
    "Your saved decks",
    "Curated decks",
    practicePreviousDeck?.category ?? "Previous practice",
  ]
    .map((group) => {
      const entries = choices.filter((choice) => groupFor(choice) === group);
      return entries.length
        ? `<optgroup label="${group}">${entries.map((choice) => `<option value="${choice.value}" ${choice.value === playerChoice.value ? "selected" : ""}>${esc(choice.name)}${choice.savedSlot === profile.activeDeck ? " (active)" : ""}</option>`).join("")}</optgroup>`
        : "";
    })
    .join("");
  const playerForms = () => practiceForms(playerChoice.value, practicePreviousDeck);
  const cardStrip = (side: "yours" | "opponent", deck: readonly CardId[]) =>
    deck
      .map((id, index) => cardHTML(id, `data-practice-card="${side}-${index}"`, "", CURRENT_RULES,
        side === "yours" ? equippedForm(playerForms(), id) : opponent.recordedEvolution === id ? "evo" : ""))
      .join("");
  const average = (deck: readonly CardId[]) =>
    `${deckAverageCostLabel(deck)} average`;
  const deckPanel = (side: "yours" | "opponent", deck: readonly CardId[]) =>
    `<section class="match-deck-panel" data-practice-side="${side}" aria-label="${side === "yours" ? "Your practice deck" : "Practice opponent deck"}"><div class="match-deck-heading"><div><h3>${side === "yours" ? "Your practice deck" : "Opponent deck"}</h3><p>${esc(side === "yours" ? playerChoice.name : opponent.name)}</p></div><span><i class="tiny-drop"></i> <span class="practice-deck-average">${average(deck)}</span></span></div>${side === "yours" ? `<label class="practice-choice" for="practice-deck">Your practice deck<span><select id="practice-deck" aria-describedby="practice-deck-note">${playerOptions}</select>${icon("chevron-down")}</span></label>` : `<div class="opponent-style">Play style<strong>${esc(opponent.style)}</strong></div>`}${deckCompositionHTML(deck)}${deckTowerHTML({id:side === "yours" ? profile.towerTroop : profile.inventory?.opponentTower})}<div class="match-deck-grid">${cardStrip(side, deck)}</div>${deckCodeButton(side)}</section>`;
  modal(
    "Choose a practice opponent",
    `<p class="practice-intro" id="practice-opponent-note">Practice only. No rewards.</p>
    <div class="practice-matchup">
      <div class="practice-search">
        <div class="practice-search-heading"><label class="field-label" for="practice-search">Find a matchup</label><p id="practice-search-count" role="status" aria-live="polite" aria-atomic="true"></p></div>
        <div class="practice-search-controls"><input type="search" class="name-input" id="practice-search" placeholder="Opponent, style or card" maxlength="100" autocomplete="off" aria-describedby="practice-search-help" value="${esc(practiceOpponentSearch)}"/><button class="text-button" id="clear-practice-search">Clear search</button></div>
      </div>
      <label class="practice-choice">Practice opponent<span><select id="practice-opponent" aria-describedby="practice-opponent-note practice-search-count"></select>${icon("chevron-down")}</span></label>
    </div>
    <div class="practice-setup-options">${practiceOptionsHTML()}</div>
    <div class="practice-jumps">
      <button id="jump-player-deck" aria-controls="practice-deck"><small>Your deck ${icon("chevron-down")}</small><strong>${esc(playerChoice.name)}</strong></button>
      <button id="jump-opponent-deck" aria-controls="practice-opponent-preview"><small>Opponent ${icon("chevron-down")}</small><strong></strong></button>
    </div>
    <button class="secondary-button" id="practice-lessons">Guided Training Camp</button>
    ${draftFormatsHTML()}
    <p id="practice-search-help">Search names, play styles or cards. Multiple words narrow the decks.</p>
    <div class="practice-record" id="practice-record" role="status" aria-live="polite" aria-atomic="true"><p></p><small>From your current battle log.</small></div>
    <button class="secondary-button practice-review" id="review-practice" aria-describedby="practice-record" hidden>${icon("play")} Review latest practice</button>
    <div class="practice-swap"><div class="practice-swap-actions"><button class="secondary-button" id="random-practice-matchup" aria-describedby="practice-swap-help">${icon("swords")} Random matchup</button><button class="secondary-button" id="swap-practice-decks" aria-describedby="practice-swap-help">${icon("arrow-left-right")} Swap decks</button></div><p id="practice-swap-help">Random matchup chooses two different curated decks. Swap tries the matchup from the other side. Both clear the opponent search.</p></div>
    <div class="match-decks" id="practice-decks">${deckPanel("yours", playerChoice.deck)}<div id="practice-opponent-preview"></div></div>
    <p class="practice-deck-note" id="practice-deck-note">Tap a card to inspect it. Your choice applies to this practice and rematches. Your active battle deck stays the same.</p>
    <button class="secondary-button" id="jump-practice-setup">${icon("chevron-down")} Matchup settings</button>
    <div class="match-details-actions practice-footer"><button class="text-button" id="practice-back">${esc(practiceSetupBack?.label ?? "Back to battle modes")}</button><button class="primary-button" id="start-practice" aria-describedby="practice-opponent-note practice-search-count">${icon("target")} Start practice</button></div>`,
    "practice-opponents",
    true,
  );
  bindDraftFormats(false);
  const lessonsButton = $("#practice-lessons");
  lessonsButton.onclick = () => showLessons("", returnToModal(lessonsButton));
  const recordSummary = $("#practice-record");
  const review = $<HTMLButtonElement>("#review-practice");
  const playerSelect = $<HTMLSelectElement>("#practice-deck");
  const opponentSelect = $<HTMLSelectElement>("#practice-opponent");
  const search = $<HTMLInputElement>("#practice-search");
  const playerPreview = $('[data-practice-side="yours"]');
  const opponentPreview = $("#practice-opponent-preview");
  const opponentJump = $<HTMLButtonElement>("#jump-opponent-deck");
  function jumpTo(target: HTMLElement, section: Element) {
    target.focus({preventScroll:true});
    section.scrollIntoView({block:"start"});
    target.scrollIntoView({block:"nearest"});
  }
  $("#jump-player-deck").onclick = () => jumpTo(playerSelect, playerPreview);
  opponentJump.onclick = () => {
    const card = opponentPreview.querySelector<HTMLElement>("[data-practice-card]");
    if (!card) return;
    const available = $(".modal").clientHeight - $(".modal-heading").offsetHeight - $(".practice-footer").offsetHeight;
    const grid = card.closest(".match-deck-grid")!;
    const tower = opponentPreview.querySelector(".deck-tower")!;
    const fitsTower = grid.getBoundingClientRect().bottom - tower.getBoundingClientRect().top <= available - 16;
    jumpTo(card, opponentPreview.clientHeight <= available ? opponentPreview : fitsTower ? tower : grid);
  };
  $("#jump-practice-setup").onclick = () => jumpTo(opponentSelect.disabled ? search : opponentSelect, $(".practice-matchup"));
  let latestRecord: RecordEntry | undefined;
  bindPracticeOptions(updatePracticeRecord);
  playerSelect.onchange = () => {
    updatePlayer(playerSelect.value);
    updatePracticeRecord();
  };
  opponentSelect.onchange = () => {
    const index = Number(opponentSelect.value);
    if (!matchingOpponents.some((entry) => entry.index === index)) return;
    practiceOpponentIndex = index;
    updateOpponent(false);
  };
  search.oninput = () => {
    practiceOpponentSearch = search.value;
    updateOpponent();
  };
  $("#clear-practice-search").onclick = () => clearPracticeSearch(search);
  const randomButton = $("#random-practice-matchup");
  randomButton.onclick = () => {
    const count = SOLO_OPPONENTS.length;
    const player = Math.floor(Math.random() * count);
    updatePlayer(`curated:${player}`);
    practiceOpponentIndex =
      (player + 1 + Math.floor(Math.random() * (count - 1))) % count;
    clearPracticeSearch(randomButton);
  };
  const swapButton = $<HTMLButtonElement>("#swap-practice-decks");
  swapButton.onclick = () => {
    if (matchingOpponents.length === 0) return;
    const swapped = swapPracticeDecks(
      choices,
      playerChoice.value,
      practiceOpponentIndex,
    );
    if (!swapped) return;
    updatePlayer(swapped.playerChoice);
    practiceOpponentIndex = swapped.opponentIndex;
    clearPracticeSearch(swapButton);
  };
  $("#practice-back").onclick = () => {
    if (practiceSetupBack) {
      const back = practiceSetupBack;
      practiceSetupBack = null;
      back.restore();
      return;
    }
    showModes();
    $("#choose-practice-opponent").focus();
  };
  review.onclick = () => {
    if (screen !== "lobby" || !latestRecord) return;
    const record = latestRecord;
    const restore = returnToModal(review);
    const selection = {
      playerChoice: playerChoice.value,
      opponentIndex: practiceOpponentIndex,
      mode: practiceMode,
      search: practiceOpponentSearch,
      previousDeck: practicePreviousDeck,
      setupBack: practiceSetupBack,
    };
    playReplay(record, undefined, false, 1, {
      label: "Back to practice",
      restore: () => {
        practiceDeckChoice = selection.playerChoice;
        practiceOpponentIndex = selection.opponentIndex;
        practiceMode = selection.mode;
        practiceOpponentSearch = selection.search;
        practicePreviousDeck = selection.previousDeck;
        practiceSetupBack = selection.setupBack;
        restore();
      },
    });
  };
  $("#start-practice").onclick = () => {
    if (screen !== "lobby" || matchingOpponents.length === 0) return;
    startBattle(false, {
      ...opponent,
      mode: practiceMode,
      deck: [...opponent.deck],
      playerDeck: [...playerChoice.deck],
      selection: {
        playerChoice: playerChoice.value,
        opponentIndex: practiceOpponentIndex,
        ...(practicePreviousDeck ? { previousDeck: practicePreviousDeck } : {}),
      },
    });
  };
  bindDeckTowers($("#practice-decks"), "Back to practice decks");
  $("#practice-decks").onclick = ({ target }) => {
    if (!(target instanceof Element)) return;
    const card = target.closest<HTMLButtonElement>("[data-practice-card]");
    if (card) {
      showCard(
        card.dataset.nativeCard as CardId,
        returnToModal(card),
        "Back to practice decks",
        { form: card.dataset.cardForm as CardForm },
      );
      return;
    }
    const share = target.closest<HTMLButtonElement>("[data-share-deck-code]");
    const side = share?.dataset.shareDeckCode;
    if (!share || (side !== "yours" && side !== "opponent")) return;
    showDeckCode(
      side === "yours" ? playerChoice.deck : opponent.deck,
      side === "yours" ? "Player deck" : "Opponent deck",
      returnToModal(share),
      "Back to practice setup",
    );
  };
  function clearPracticeSearch(target: HTMLElement) {
    const wasFiltered = !!practiceOpponentSearch;
    practiceOpponentSearch = search.value = "";
    updateOpponent(wasFiltered);
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  function updatePlayer(value: string) {
    const choice = choices.find((entry) => entry.value === value);
    if (!choice || choice === playerChoice) return;
    const previousDeck = playerChoice.deck;
    const previousForms = playerForms();
    playerChoice = choice;
    practiceDeckChoice = value;
    if (playerSelect.value !== value) playerSelect.value = value;
    setText($("#jump-player-deck strong"), choice.name);
    setText(playerPreview.querySelector(".match-deck-heading p")!, choice.name);
    if (
      previousForms.hero === playerForms().hero && previousForms.evolution === playerForms().evolution &&
      choice.deck.length === previousDeck.length &&
      choice.deck.every((id, index) => id === previousDeck[index])
    )
      return;
    setText(
      playerPreview.querySelector(".practice-deck-average")!,
      average(choice.deck),
    );
    setText(
      playerPreview.querySelector(".deck-composition")!,
      deckCompositionLabel(choice.deck),
    );
    const grid = playerPreview.querySelector(".match-deck-grid")!;
    grid.innerHTML = cardStrip("yours", choice.deck);
    nativeCards.hydrate(grid);
  }
  function updateOpponent(refreshChoices = true) {
    if (refreshChoices)
      matchingOpponents = practiceOpponents(practiceOpponentSearch, roster);
    const match =
      matchingOpponents.find(
        (entry) => entry.index === practiceOpponentIndex,
      ) ?? matchingOpponents[0];
    if (match) {
      practiceOpponentIndex = match.index;
      opponent = match.opponent;
    }
    if (refreshChoices) {
      opponentSelect.innerHTML = matchingOpponents.length
        ? [
            "Curated decks",
            "Your saved decks",
            practicePreviousDeck?.category ?? "Previous practice",
          ]
            .map((group) => {
              const entries = matchingOpponents.filter(
                ({ opponent }) => groupFor(opponent) === group,
              );
              return entries.length
                ? `<optgroup label="${group === "Curated decks" ? "AI opponents" : group}">${entries.map(({ opponent: entry, index }) => `<option value="${index}" ${index === practiceOpponentIndex ? "selected" : ""}>${esc(entry.name)} · ${esc(entry.style)}</option>`).join("")}</optgroup>`
                : "";
            })
            .join("")
        : '<option value="">No matching opponents</option>';
      opponentSelect.disabled = !match;
      $<HTMLButtonElement>("#start-practice").disabled = !match;
      swapButton.disabled = !match;
      $("#clear-practice-search").hidden = !practiceOpponentSearch;
      setText(
        $("#practice-search-count"),
        match
          ? `${matchingOpponents.length} of ${roster.length} opponents`
          : "No opponents match",
      );
    } else if (match && opponentSelect.value !== String(match.index)) {
      opponentSelect.value = String(match.index);
    }
    // Preserve the existing cards when a search still selects the same opponent.
    if (opponentPreview.dataset.opponent !== String(match?.index)) {
      opponentJump.disabled = !match;
      setText(opponentJump.querySelector("strong")!, match ? opponent.name : "No match");
      opponentPreview.dataset.opponent = String(match?.index);
      opponentPreview.innerHTML = match
        ? deckPanel("opponent", opponent.deck)
        : "";
      nativeCards.hydrate(opponentPreview);
    }
    updatePracticeRecord();
  }
  function updatePracticeRecord() {
    if (!recordSummary.isConnected) return;
    recordSummary.hidden = matchingOpponents.length === 0;
    if (recordSummary.hidden) {
      latestRecord = undefined;
      review.hidden = true;
      return;
    }
    latestRecord = latestPracticeRecord(
      profile.history,
      playerChoice.deck,
      opponent.deck,
      practiceMode,
    );
    review.hidden = !latestRecord;
    const result = practiceResults(
      profile.history,
      playerChoice.deck,
      opponent.deck,
      practiceMode,
    );
    const total = result.wins + result.losses + result.draws;
    setText(
      recordSummary.querySelector<HTMLElement>("p")!,
      total
        ? `Saved ${modeNames[practiceMode]} practice: ${result.wins} ${result.wins === 1 ? "win" : "wins"} · ${result.losses} ${result.losses === 1 ? "loss" : "losses"} · ${result.draws} ${result.draws === 1 ? "draw" : "draws"}.`
        : "No saved practice for these decks at this pace.",
    );
  }
  updateOpponent();
}
function recordedCardHTML(replay: Replay, side: "yours" | "viewed" | "opponent", id: CardId, attrs: string) {
  const { version, form, level } = recordedCard(replay,side,id);
  return cardHTML(id, `${attrs} data-recorded-side="${side}"`, "", version, form, level);
}

function formName(form: CardForm) {
  return form === "hero" ? "Hero" : form === "evo" ? "Evolution" : "Base";
}
function formPreview(id: CardId, preview: CardForm, notice: string) {
  const equipped = equippedForm(profile, id);
  const options: CardForm[] = [""];
  if (isHero(id)) options.push("hero");
  if (isEvolution(id)) options.push("evo");
  if (options.length === 1) return "";
  const changes = preview !== equipped;
  const replaces = preview === "hero" ? profile.hero : preview === "evo" ? profile.evolution : undefined;
  const notes: string[] = [];
  if (changes && replaces && replaces !== id)
    notes.push(`Replaces ${CARD_MAP[replaces].name} as your ${formName(preview)}.`);
  if (changes && equipped && preview) notes.push(`Removes this card’s ${formName(equipped)}.`);
  if (preview === "evo") {
    const shards = profile.inventory?.shards[id] ?? 0;
    notes.push(shards >= 6 ? "Ranked unlocked." : `${shards}/6 shards · Training and open practice only.`);
  }
  if (preview && !profile.deck.includes(id)) notes.push("Outside your active deck.");
  const label = preview ? "Equip " + formName(preview) : "Remove " + formName(equipped);
  return `<section class="form-preview">
    <div role="group" aria-label="Preview card form">${options.map(option => {
      const title = formName(option);
      const src = formArt(id, CURRENT_RULES, option);
      return `<button id="preview-${option || "base"}" data-preview-form="${option}" aria-pressed="${preview === option}" aria-label="${title}${equipped === option ? ", equipped" : ""}">
        <img src="${src}" alt="">${title}${equipped === option ? icon("check") : ""}</button>`;
    }).join("")}</div>
    ${notes.length ? `<small id="form-notes">${esc(notes.join(" "))}</small>` : ""}
    <div class="form-actions">
      <button class="secondary-button" id="try-card-practice" aria-label="Try ${esc(CARD_MAP[id].name)} in practice">Try in practice</button>
      ${changes ? `<button class="primary-button" id="equip-preview"${notes.length ? ' aria-describedby="form-notes"' : ""}>${label}</button>` : ""}
    </div>
    ${notice ? `<small role="status">${esc(notice)}</small>` : ""}
  </section>`;
}

function showCard(
  id: CardId,
  back?: () => void,
  backLabel = "Back to battle details",
  {
    version = CURRENT_RULES,
    form = "",
    level,
    allowPracticeTrial = false,
    compareForms = false,
    allowUpgrade = false,
    collectionLevel = false,
    opener,
    afterRender,
  }: {
    version?: number;
    form?: CardForm;
    level?: number;
    allowPracticeTrial?: boolean;
    compareForms?: boolean;
    allowUpgrade?: boolean;
    collectionLevel?: boolean;
    opener?: HTMLElement;
    afterRender?: () => void;
  } = {},
) {
  let notice = "";
  let upgradeReceipt = "";
  const renderCardModal = (
    resolveDetails: typeof import("./ui/card-details").cardDetails,
  ) => {
    const c = cardsForRules(version)[id];
    const details = resolveDetails(id, version, form === "evo");
    if (collectionLevel) level = upgradeInfo(profile.inventory ?? emptyInventory(), id).level;
    const ranked = level && version === CURRENT_RULES ? collectionStats(id, level, form) : [];
    const previewing = screen === "lobby" && (allowPracticeTrial || compareForms) && (form !== equippedForm(profile, id) ||
      (form === "evo" && (profile.inventory?.shards[id] ?? 0) < 6));
    const levelStats = level ? `<section class="ranked-stats"><strong>${collectionLevel ? "Collection" : version !== CURRENT_RULES ? "Recorded" : previewing ? "Preview" : "Ranked"} · Level ${level}</strong><dl>${ranked.map(([label, value]) =>
      `<div><dt>${esc(label)}</dt><dd>${fmt(value)}</dd></div>`).join("")}</dl></section>` : "";
    const abilityInfo = form === "hero" && isHero(id)
      ? `<div class="ability-info"><strong>${abilityIcon(id)}${esc(heroes[id].name)}</strong><span>Hero · ${heroes[id].cost} elixir${level && version === CURRENT_RULES ? " · Lv. " + level : ""}</span><p>${esc(heroes[id].description)}</p>${version >= HERO_COMBAT_RULES ? heroDetails(id, version, level, { boostTable: true }).map(row => `<span class="hero-detail">${esc(row)}</span>`).join("") : ""}</div>`
      : form === "evo" && isEvolution(id)
      ? `<div class="ability-info"><strong>Evolution</strong><span>${evo.cycles[id]} cycle${evo.cycles[id] === 1 ? "" : "s"}</span><p>${esc(evo.descriptions[id])}</p></div>`
      : isChampion(id)
      ? `<div class="ability-info"><strong>${abilityIcon(id)}${esc(abilities[id].name)}</strong><span>${abilities[id].cost} elixir · ${abilityCharges(id) === 1 ? "1 use" : "2 uses"} per deployment</span><p>${esc(abilities[id].description)}</p></div>`
      : "";
    const picker = (allowPracticeTrial || compareForms) && screen === "lobby" ? formPreview(id, form, notice) : "";
    const canUse = allowPracticeTrial && screen === "lobby" && !profile.deck.includes(id);
    const action = back
      ? `<button class="secondary-button" id="card-back">${icon("arrow-left")} ${esc(backLabel)}</button>`
      : screen === "lobby"
        ? `<button class="secondary-button" id="card-edit-deck">${icon("layers-2")} Open deck builder</button>`
        : "";
    const trialHTML = allowPracticeTrial && !picker && screen === "lobby" ? `<div class="card-trial-action"><button class="primary-button" id="try-card-practice" aria-label="Try ${esc(c.name)} in practice">${icon("target")} Try card in practice</button><p>Build a temporary practice deck. Your saved decks stay the same.</p></div>` : "";
    const progress = allowUpgrade && screen === "lobby" ? cardUpgradeHTML(id, upgradeReceipt) : "";
    const overview = `<div class="card-overview">
      <div class="card-detail"><div class="detail-art ${c.rarity.toLowerCase()}" data-card-level="${level ?? 11}" data-native-card="${id}" data-card-form="${form}" data-card-version="${version}" data-card-variant="deck">${cardPicture(id, version, c.name, form)}<span class="cost">${c.cost}</span></div><div><span class="rarity-label ${c.rarity.toLowerCase()}">${c.rarity} · ${c.kind}</span><p>${esc(c.description)}</p>${level ? "" : `<span class="level-pill">${version < CURRENT_RULES ? "ARCHIVED" : "CURRENT"} ARENA STATS · LEVEL 11</span>`}</div></div>
      ${picker}${abilityInfo}${abilityPreview(id, form, version, level ?? 11)}${beamPreview(id, form, version, level ?? 11)}${windPreview(id, form, version, level ?? 11)}${productionPreview(id, form, version)}${trialHTML}
    </div>`;
    const numbers = `<div class="card-numbers">
      ${levelStats}
      ${level ? `<div class="level-pill">${version === CURRENT_RULES ? "TOURNAMENT" : "ARCHIVED ARENA"} STATS · LEVEL 11</div>` : ""}
      <div class="stat-grid">${details.stats.map((row) => `<div data-card-stat="${esc(row.label)}">${icon(row.icon)}<small>${esc(row.label)}</small><b>${esc(row.value)}</b></div>`).join("")}</div>${details.note ? `<p class="card-rule-note">${esc(details.note)}</p>` : ""}
    </div>`;
    const upgrades = progress ? `<div class="card-progress">${progress}</div>` : "";
    modal(
      c.name,
      `<div class="card-sheet">${overview}${allowPracticeTrial || collectionLevel ? upgrades + numbers : numbers + upgrades}</div>
      ${action ? `<div class="card-detail-footer">${action}${canUse ? '<button class="primary-button" id="use-card">Use card</button>' : ""}</div>` : ""}`,
      "card",
      true,
      opener,
    );
    const production = document.querySelector<HTMLElement>(".card-sheet .production-preview");
    if (production) bindProductionPreview(production, id);
    const mastery = document.querySelector(".card-mastery");
    if (mastery) bindMastery(mastery);
    const showReceipt = (message: string) => {
      if (back && allowPracticeTrial && !deckEdits.matches(profile)) {
        editSlot = -1;
        renderDeckBuilder();
        toast(message);
        return;
      }
      upgradeReceipt = message;
      level = rankedLevel(id);
      renderCardModal(resolveDetails);
      const receipt = $('.card-upgrade [role="status"]');
      receipt.focus({preventScroll:true});
      receipt.scrollIntoView({block:"nearest"});
    };
    const bank = document.getElementById("mastery-bank");
    if (bank) bank.onclick = () => showReceipt(spend({type:"bank"}));
    const compare = document.getElementById("compare-levels");
    if (compare) compare.onclick = () => compareLevels(compare, { card: id }, form);
    const upgrade = document.getElementById("preview-upgrade") ?? document.getElementById("card-upgrade");
    if (upgrade) upgrade.onclick = () => {
      if (!upgrade.isConnected || screen !== "lobby") return;
      const restore = returnToModal(upgrade);
      confirmCardUpgrade(id, message => message ? showReceipt(message) : restore(), form);
    };
    if (picker) {
      const redraw = (selected: CardForm, message = "") => {
        form = selected;
        notice = message;
        upgradeReceipt = "";
        level = rankedLevel(id);
        const previousScroll = $(".modal").scrollTop;
        const openMastery = document.querySelector(".card-mastery[open]");
        renderCardModal(resolveDetails);
        // Comparing portraits leaves the open mastery tier and scroll position intact.
        if (openMastery && !message) $(".card-mastery").replaceWith(openMastery);
        $(".modal").scrollTop = previousScroll;
        const button = $("#preview-" + (form || "base"));
        button.focus({ preventScroll: true });
        const preview = $(".form-preview");
        const available = $(".card-detail-footer").getBoundingClientRect().top -
          $(".modal-heading").getBoundingClientRect().bottom;
        preview.scrollIntoView({ block: preview.offsetHeight + 16 > available ? "start" : "nearest" });
      };
      for (const button of document.querySelectorAll<HTMLButtonElement>("[data-preview-form]")) {
        const value = button.dataset.previewForm as CardForm;
        if (value !== form) button.onclick = () => redraw(value);
      }
      const apply = document.getElementById("equip-preview");
      if (apply) apply.onclick = () => {
        if (screen !== "lobby" || !apply.isConnected) return;
        const before = [profile.hero, profile.evolution];
        if (compareForms) {
          if (!prepareDeckChange(() => redraw(form, "Deck changed in another tab. Review your selection."))) return;
        } else if (!prepareDeckEdit()) return;
        if (before[0] !== profile.hero || before[1] !== profile.evolution) {
          redraw(form, "Forms changed in another tab. Review your selection.");
          return;
        }
        const action: InventoryAction = form === "hero" && isHero(id)
          ? { type: "hero", id }
          : form === "evo" && isEvolution(id)
            ? { type: "evolution", id }
            : { type: profile.hero === id ? "hero" : "evolution" };
        redraw(form, spend(action));
      };
    }
    const trial = document.querySelector<HTMLElement>("#try-card-practice");
    if (trial) trial.onclick = () => showCardTrial(id, trial, form);
    const use = document.getElementById("use-card");
    if (use) use.onclick = () => chooseReplacement(id, use);
    if (back) $("#card-back").onclick = back;
    else if (screen === "lobby")
      $("#card-edit-deck").onclick = () => showDeckBuilder();
    afterRender?.();
  };
  if (cardDetails) renderCardModal(cardDetails);
  else loadForView(import("./ui/card-details"), "card details", (module) => {
    cardDetails = module.cardDetails;
    renderCardModal(cardDetails);
  });
}
function replacementSlots(deck: CardId[], incoming: CardId, trial?: ReturnType<typeof trialForms>) {
  return deck.map((current, slot) => {
    const next = [...deck];
    next[slot] = incoming;
    const average = deckAverageCostLabel(next);
    const costId = (trial ? "trial-cost-" : "swap-") + slot;
    const attrs = `data-${trial ? "trial" : "replace"}-slot="${slot}" aria-describedby="${trial ? "card-trial-note " : ""}${costId}"`;
    return `<label>${cardHTML(current, attrs, "", CURRENT_RULES, equippedForm(trial ?? profile, current), trial ? undefined : rankedLevel(current))}
      <span id="${costId}" class="replacement-cost${average.includes("–") ? " range" : ""}"><span class="sr-only">New average elixir cost </span><i class="tiny-drop"></i> ${average}</span></label>`;
  }).join("");
}

function compareButton(deck: CardId[], trial = false) {
  const avg = deckAverageCostLabel(deck);
  return `<button class="compare-open" id="compare-${trial ? "trial" : "swap"}" aria-haspopup="dialog">
    Compare${trial ? "" : " · Deck&nbsp;" + (profile.activeDeck + 1)}
    <span class="replacement-average">${avg.includes("–") ? "" : '<i class="tiny-drop"></i> '}${avg} avg</span>
  </button>`;
}

function compareReplacement(
  opener: HTMLElement, deck: CardId[], incoming: CardId,
  apply: (slot: number, button: HTMLButtonElement) => void,
  trial?: ReturnType<typeof trialForms>,
) {
  const back = returnToModal(opener);
  const mode = trial ? "Practice only" : "Battle deck " + (profile.activeDeck + 1);
  const form = (id: CardId) => equippedForm(trial ?? profile, id);
  modal("Compare cards", `<section class="swap-compare">
    <div class="compare-picker">
      <button aria-label="Previous slot" class="icon-button" id="previous-slot">${icon("arrow-left")}</button>
      <div class="match-deck-choice"><select class="name-input" aria-label="Card to replace" id="compare-slot">
        ${deck.map((id,i) => `<option value="${i}">${i + 1} · ${esc(CARD_MAP[id].name)}</option>`).join("")}
      </select>${icon("chevron-down")}</div>
      <button aria-label="Next slot" class="icon-button" id="next-slot">${icon("arrow-right")}</button>
    </div>
    <div id="compare-pair"></div>
    <div id="compare-impact" role="status"></div>
    <div id="compare-stats"></div>
  </section>
  <div class="card-detail-footer compare-footer">
    <button id="compare-back" class="secondary-button" data-dismiss-back>Back</button>
    <button id="compare-apply" class="primary-button" aria-describedby="compare-impact">${trial ? "Try in practice" : "Replace card"}</button>
  </div>`, "compare-swap");
  setText($(".modal-heading .eyebrow"), mode);
  const select = $<HTMLSelectElement>("#compare-slot");
  const pair = $("#compare-pair");
  const confirm = $<HTMLButtonElement>("#compare-apply");
  const average = deckAverageCostLabel(deck);
  const levels = !trial && profile.useLevels ? deckLevels([...deck, incoming], profile.inventory?.levels ?? {}) : {};
  function preview(id: CardId, label: string) {
    const c = CARD_MAP[id], variant = form(id), lv = levels[id] ?? 11;
    const panel = document.createElement("div");
    panel.innerHTML = `<small>${label}</small>
      ${cardHTML(id, 'aria-haspopup="dialog"', "", CURRENT_RULES, variant, lv)}
      <strong>${esc(c.name)}</strong>
      <small>${variant ? formName(variant) + " · " : ""}${c.kind} · Lv. ${lv}</small>`;
    const button = panel.querySelector("button")!;
    button.onclick = () => showCard(id, returnToModal(button), "Back to comparison", {
      form: variant, level: levels[id],
      afterRender: () => $("#card-back").setAttribute("data-dismiss-back", ""),
    });
    return { panel, stats: new Map(collectionStats(id, lv, variant)) };
  }
  const added = preview(incoming, "Incoming");
  pair.append(added.panel);
  nativeCards.hydrate(added.panel);
  function render() {
    const slot = select.selectedIndex;
    const current = deck[slot];
    const next = [...deck];
    next[slot] = incoming;
    const removed = preview(current, "Replacing");
    if (pair.firstChild === added.panel) pair.prepend(removed.panel);
    else pair.firstChild!.replaceWith(removed.panel);
    nativeCards.hydrate(removed.panel);
    $("#compare-impact").innerHTML = `<strong>${mode} · ${average} → ${deckAverageCostLabel(next)} avg</strong>
      ${deckCompositionHTML(next)}`;
    const stats = [removed.stats, added.stats];
    const keys = new Set(stats.flatMap(values => [...values.keys()]));
    const cost = (id: CardId) => id === "mirror" ? "Variable" : String(CARD_MAP[id].cost);
    const row = (label: string, left: string, right: string) =>
      `<div><b>${left}</b><span>${esc(label)}</span><b>${right}</b></div>`;
    $("#compare-stats").innerHTML = row("Elixir", cost(current), cost(incoming)) +
      [...keys].map(key => {
        const value = (i: number) => stats[i].has(key) ? fmt(stats[i].get(key)!) : "—";
        return row(key, value(0), value(1));
      }).join("");
    confirm.setAttribute("aria-label", `${trial ? "Try in practice" : "Replace card"} · ${CARD_MAP[current].name} with ${CARD_MAP[incoming].name}`);
  }
  select.onchange = render;
  function step(delta: number) {
    select.selectedIndex = (select.selectedIndex + delta + deck.length) % deck.length;
    render();
  }
  $("#previous-slot").onclick = () => step(-1);
  $("#next-slot").onclick = () => step(1);
  $("#compare-back").onclick = back;
  confirm.onclick = () => apply(select.selectedIndex, confirm);
  render();
}

function showCardTrial(id: CardId, opener: HTMLElement, form: CardForm, backLabel = "Back to card details") {
  if (screen !== "lobby") return;
  const card = CARD_MAP[id];
  const deck = [...profile.deck];
  const forms = trialForms(id, form);
  const source = (cards: CardId[]): PracticeSourceDeck => ({
    name: `${card.name} trial${form === "hero" ? " · Hero" : form === "evo" ? " · Evolution" : ""}`,
    trialForms: forms,
    style: "Card trial",
    category: "Card trial",
    deck: cards,
  });
  if (deck.includes(id)) {
    tryPracticeDeck(source(deck), opener, backLabel);
    return;
  }
  const back = returnToModal(opener);
  modal(
    `Try ${esc(card.name)}`,
    `<div class="card-trial">
      <p class="room-note" id="card-trial-note">${form ? formName(form) + " trial · Pick a card to replace." : "Pick a card to replace for practice only."}</p>
      <div class="trial-slots replacement-grid" role="group" aria-label="Cards you can replace">${replacementSlots(deck, id, forms)}</div>
      <div class="card-trial-footer">
        <div>${compareButton(deck, true)}${deckCompositionHTML(deck)}</div>
        <button class="secondary-button" id="card-trial-back" data-dismiss-back>${esc(backLabel)}</button>
      </div>
    </div>`,
    "card-trial",
  );
  $("#card-trial-back").onclick = back;
  const trySlot = (slot: number, button: HTMLButtonElement, label: string) => {
    const trialDeck = [...deck];
    trialDeck[slot] = id;
    tryPracticeDeck(source(trialDeck), button, label);
  };
  const compare = $("#compare-trial");
  compare.onclick = () => compareReplacement(compare, deck, id, (slot, button) => trySlot(slot, button, "Back to comparison"), forms);
  document.querySelectorAll<HTMLButtonElement>("[data-trial-slot]").forEach((button, slot) => {
    button.onclick = () => trySlot(slot, button, "Back to card trial");
  });
}

function showDeckBuilder(opener?: HTMLElement) {
  if (screen !== "lobby") {
    toast("Finish your battle to edit your deck.");
    return;
  }
  editSlot = -1;
  filter = "all";
  search = "";
  collectionFilters = emptyFilters();
  collectionCost = "all";
  collectionOrder = "collection";
  deckCurveOpen = false;
  deckEdits.reset(profile);
  deckEditNotice = "";
  renderDeckBuilder(opener);
}
function prepareDeckChange(onConflict: () => void) {
  const change = refreshProfileForDeckEdit(profile);
  if (change === "none") return true;
  applyProfilePreferences();
  refreshProfile();
  if (change !== "decks") return true;
  onConflict();
  return false;
}
function prepareDeckEdit() {
  return prepareDeckChange(() => {
    deckEdits.reset(profile);
    editSlot = -1;
    deckEditNotice =
      "Saved decks changed in another tab. Review your deck before editing.";
    renderDeckBuilder();
    $('[data-edit-slot="0"]').focus();
  });
}
function moveDeckCard(step: number, focusCard = false, source = editSlot) {
  const destination = source + step;
  if (
    screen !== "lobby" ||
    source < 0 ||
    source >= profile.deck.length ||
    !step ||
    destination < 0 ||
    destination >= profile.deck.length
  )
    return;
  if (!prepareDeckEdit()) return;
  const id = profile.deck[source];
  const before = copyDeckSelection(profile);
  profile.deck.splice(source, 1);
  profile.deck.splice(destination, 0, id);
  profile.decks[profile.activeDeck] = [...profile.deck];
  deckEditNotice = `Moved ${CARD_MAP[id].name} to slot ${destination + 1}.`;
  deckEdits.record(before, profile, {
    label: deckEditNotice,
    beforeFocus: source,
    afterFocus: destination,
  });
  editSlot = destination;
  saveProfile(profile);
  refreshDeck();
  renderDeckBuilder();
  const button = $<HTMLButtonElement>(
    step < 0 ? "#deck-move-earlier" : "#deck-move-later",
  );
  const focus =
    focusCard || button.disabled ? $(`[data-edit-slot="${editSlot}"]`) : button;
  focus.focus();
  audio.play("button_click_02");
}
function restoreDeckEdit(direction: "undo" | "redo", keyboard = false) {
  if (screen !== "lobby" || modalKey !== "deck") return;
  if (!prepareDeckEdit()) return;
  const edit = deckEdits[direction](profile);
  if (!edit) {
    renderDeckBuilder();
    return;
  }
  restoreDeckSelection(profile, edit.selection);
  editSlot = -1;
  deckEditNotice = `${direction === "undo" ? "Undid" : "Redid"}: ${edit.label}`;
  saveProfile(profile);
  refreshDeck();
  renderDeckBuilder();
  const button = $<HTMLButtonElement>(`#deck-${direction}`);
  const opposite = $<HTMLButtonElement>(
    `#deck-${direction === "undo" ? "redo" : "undo"}`,
  );
  (keyboard
    ? $(`[data-edit-slot="${edit.focusSlot}"]`)
    : !button.disabled
      ? button
      : !opposite.disabled
        ? opposite
        : $(`[data-edit-slot="${edit.focusSlot}"]`)
  ).focus();
  audio.play("button_click_02");
}
function deckElixirCurveHTML(deck: readonly CardId[]) {
  const columns = Array.from({ length: 9 }, (_, index) => {
    const cost = index + 1;
    return {
      key: String(cost),
      label: String(cost),
      name: `${cost} elixir`,
      count: deck.filter((id) => id !== "mirror" && CARD_MAP[id].cost === cost)
        .length,
    };
  });
  const mirror = deck.includes("mirror");
  if (mirror)
    columns.push({
      key: "variable",
      label: "?",
      name: "Mirror, variable elixir cost",
      count: 1,
    });
  const peak = Math.max(1, ...columns.map((column) => column.count));
  return `<details class="deck-elixir-curve" id="deck-elixir-curve" ${deckCurveOpen ? "open" : ""}><summary tabindex="0">Elixir curve</summary><dl class="deck-elixir-bars" aria-label="Deck cards by elixir cost" style="--curve-columns:${columns.length}">${columns.map((column) => `<div class="deck-elixir-column ${column.count ? "" : "empty"}" data-deck-cost="${column.key}" data-card-count="${column.count}"><dt><span aria-hidden="true">${column.label}</span><span class="sr-only">${column.name}</span></dt><dd><span>${column.count}<span class="sr-only"> ${column.count === 1 ? "card" : "cards"}</span></span><i aria-hidden="true" style="height:${Math.max(2, Math.round((column.count / peak) * 36))}px"></i></dd></div>`).join("")}</dl>${mirror ? "<p>Mirror costs one more than the last card played; its possible costs set the average range.</p>" : ""}</details>`;
}
function deckBuilderSelection() {
  const card = editSlot < 0 ? null : CARD_MAP[profile.deck[editSlot]];
  return {
    position: card
      ? `${card.name} · Slot ${editSlot + 1} of 8`
      : "Arrange your deck",
    help: card
      ? "Choose a replacement below or tap again to cancel."
      : "Hold and drag to reorder. Select a card to move or replace.",
    hint: card
      ? `Replace ${card.name}`
      : "Find a card",
    mode: card ? "replace" : "inspect",
    disableEarlier: editSlot <= 0,
    disableLater: !card || editSlot >= profile.deck.length - 1,
  };
}
function builderFormHTML(kind: "hero" | "evolution") {
  const id = profile[kind];
  const label = kind === "hero" ? "Hero" : "Evolution";
  if (!id) return `${icon(kind === "hero" ? "crown" : "layers-2")}<span><strong>${label}</strong><small>Choose</small></span>`;
  const shards = profile.inventory?.shards[id] ?? 0;
  const status = !profile.deck.includes(id) ? "Outside deck"
    : kind === "hero" ? "In deck"
    : shards < 6 ? `${shards}/6 · Practice` : "Ranked";
  return `<img width="31" height="38" alt="" src="${import.meta.env.BASE_URL}assets/ui/cards/portrait-${kind === "hero" ? "hero" : "evo"}-${id}.webp">
    <span><small>${label}</small><strong>${esc(CARD_MAP[id].name)}</strong><small>${status}</small></span>`;
}
function builderTowerHTML() {
  const id = profile.towerTroop ?? "princess";
  const level = profile.useLevels ? towerUpgradeInfo(profile.inventory ?? emptyInventory(),id).level : 11;
  return `<img width="31" height="38" alt="" src="${import.meta.env.BASE_URL}assets/ui/cards/portrait-tower-${id}.webp">
    <span><strong>${towers[id].name}</strong><small>Lv. ${level} · Change</small></span>`;
}
function collectionMatches(filters: CardFilters, order: CollectionOrder = collectionOrder) {
  return collectionCards({
    kind: filter, search, cost: collectionCost, order, filters,
    inventory: profile.inventory, gold: profile.gold,
  });
}

function showCollectionFilter(opener: HTMLElement, grid: HTMLElement) {
  const back = returnToModal(opener, grid);
  const draft: CardFilters = {
    traits: new Set(collectionFilters.traits),
    rarities: new Set(collectionFilters.rarities),
  };
  const choice = (value: string, label: string, checked: boolean) =>
    `<button type="button" class="filter-choice" data-choice="${value}" aria-pressed="${checked}">${icon("check")}${esc(label)}</button>`;
  modal("Filter", `<div class="card-filter-options">
    <fieldset><legend>Rarity · match any</legend>
      <div>${cardRarities.map(r => choice(r, r, draft.rarities.has(r))).join("")}</div>
    </fieldset>
    <fieldset><legend>Card traits · match all</legend>
      <div>${(Object.keys(cardTraits) as CardTrait[]).map(t => choice(t, cardTraits[t], draft.traits.has(t))).join("")}</div>
    </fieldset>
    <p>Upgrade Available includes Wild Cards and requires enough gold. No gems needed.</p>
    </div>
    <div class="card-filter-actions">
      <button class="secondary-button" data-dismiss-back id="filter-cancel">Cancel</button>
      <button class="text-button" id="filter-reset">Reset</button>
      <button class="primary-button" id="filter-apply"><span role="status"></span></button>
    </div>`, "card-filter");
  const count = () => {
    const n = collectionMatches(draft, "collection").length;
    setText($("#filter-apply span"), `Show ${n} ${n === 1 ? "card" : "cards"}`);
  };
  const buttons = document.querySelectorAll<HTMLButtonElement>(".filter-choice");
  const bind = <T extends string>(button: HTMLButtonElement, values: Set<T>, value: T) => {
    button.onclick = () => {
      if (!values.delete(value)) values.add(value);
      button.setAttribute("aria-pressed", String(values.has(value)));
      count();
    };
  };
  for (const button of buttons) {
    const value = button.dataset.choice!;
    if (Object.hasOwn(cardTraits, value)) bind(button, draft.traits, value as CardTrait);
    else bind(button, draft.rarities, value as typeof cardRarities[number]);
  }
  $("#filter-reset").onclick = () => {
    draft.traits.clear();
    draft.rarities.clear();
    for (const button of buttons) button.setAttribute("aria-pressed", "false");
    count();
  };
  $("#filter-cancel").onclick = back;
  $("#filter-apply").onclick = () => {
    collectionFilters = draft;
    back();
    renderCollection();
    $(".collection-results-row").scrollIntoView({ block: "start" });
    const target = grid.querySelector<HTMLElement>("[data-collection]") ?? $("#clear-collection-filters");
    target.focus({ preventScroll: true });
  };
  count();
}

function renderDeckBuilder(opener?: HTMLElement) {
  if (deckEdits.sync(profile))
    deckEditNotice =
      "Deck updated. Earlier edits are no longer available to undo.";
  const orderDescription = `deck-order-position deck-order-help${storageAvailable ? "" : " deck-order-save"}`;
  const slotDescriptions = profile.deck.map((_, index) =>
    `<span id="deck-slot-${index}" hidden>Deck slot ${index + 1} of 8. Activate to select or cancel replacement. Alt + Left / Right moves this card.</span>`,
  ).join("");
  const selection = deckBuilderSelection();
  const deckCards = profile.deck
    .map((id, i) =>
      cardHTML(
        id,
        `data-edit-slot="${i}" aria-pressed="${editSlot === i}" aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight" aria-describedby="deck-slot-${i}${storageAvailable ? "" : " deck-order-save"}"`,
        editSlot === i ? "selected" : "",
        CURRENT_RULES, equippedForm(profile,id), rankedLevel(id),
      ),
    )
    .join("");
  const editor = `<div class="builder-deck">${deckCards}</div>${slotDescriptions}
    <div class="builder-order${editSlot >= 0 ? " has-selection" : ""}" role="group" aria-label="Deck order"><div><b id="deck-order-position">${esc(selection.position)}</b><p id="deck-order-help">${selection.help}</p>${storageAvailable ? "" : '<p id="deck-order-save" role="status">Changes are available for this session. Browser storage is unavailable.</p>'}</div><div class="builder-order-actions"><button class="secondary-button" id="deck-card-info" aria-haspopup="dialog" aria-describedby="deck-order-position">Info</button><button class="secondary-button" id="deck-move-earlier" aria-describedby="${orderDescription}" ${selection.disableEarlier ? "disabled" : ""}>Earlier</button><button class="secondary-button" id="deck-move-later" aria-describedby="${orderDescription}" ${selection.disableLater ? "disabled" : ""}>Later</button></div></div>
    <div class="builder-top"><p class="deck-composition">${deckCompositionParts(profile.deck).map(part => `<span>${part}</span>`).join('<i> · </i>')}</p><span><i class="tiny-drop"></i> ${deckAverageCostLabel(profile.deck)} average</span>
      <button id="builder-tower" aria-haspopup="dialog" aria-description="Change the Tower Troop for all solo decks">${builderTowerHTML()}</button>
      <button id="builder-hero" aria-haspopup="dialog">${builderFormHTML("hero")}</button>
      <button id="builder-evolution" aria-haspopup="dialog">${builderFormHTML("evolution")}</button></div>
    <div class="builder-switch">
      <div class="saved-decks" role="group" aria-label="Saved battle decks">
        ${profile.decks.map((_, i) => `<button data-builder-deck="${i}" aria-label="Battle deck ${i + 1}" aria-pressed="${i === profile.activeDeck}">${i + 1}</button>`).join("")}
      </div>
      ${deckElixirCurveHTML(profile.deck)}
    </div>
    <div class="builder-tools"><div class="builder-notice">${exceedsChampionLimit(profile.deck) ? `<p class="deck-practice-note">${practiceDeckNote}</p>` : ""}<p class="${deckEditNotice ? "" : "sr-only"}" id="deck-edit-status" role="status" aria-live="polite">${esc(deckEditNotice || "Undo and redo deck edits made during this visit.")}</p><small class="sr-only">Undo: Ctrl/Cmd + Z · Redo: Ctrl/Cmd + Shift + Z</small></div>
    <div class="builder-history" role="group" aria-label="Deck edit history"><div class="builder-history-actions"><button class="secondary-button" id="deck-undo" aria-describedby="deck-edit-status" aria-keyshortcuts="Control+z Meta+z" title="${esc(deckEdits.undoLabel ? `Undo: ${deckEdits.undoLabel}` : "No deck edit to undo")}" ${deckEdits.undoLabel ? "" : "disabled"}>Undo</button><button class="secondary-button" id="deck-redo" aria-describedby="deck-edit-status" aria-keyshortcuts="Control+Shift+z Meta+Shift+z Control+y" title="${esc(deckEdits.redoLabel ? `Redo: ${deckEdits.redoLabel}` : "No deck edit to redo")}" ${deckEdits.redoLabel ? "" : "disabled"}>Redo</button></div></div>
    <div class="builder-sharing"><button class="secondary-button" id="copy-saved-deck" aria-haspopup="dialog">Copy deck</button><button class="secondary-button" id="deck-codes" aria-describedby="sharing-help">Deck codes</button><p id="sharing-help" class="sr-only">Copy your deck or preview a shared code.</p></div>
    </div>`;
  const retained = modalKey === "deck" && document.getElementById("builder-editor");
  if (retained) {
    // Only the eight slots and deck-specific actions change on an edit.
    // Leave the full collection, its native artwork and search input mounted.
    modalRevision++;
    retained.innerHTML = editor;
    nativeCards.hydrate(retained);
    setText($("#builder-hint"), selection.hint);
    setAttribute($("#collection-grid"), "data-collection-mode", selection.mode);
  } else modal(
    "Build your winning eight",
    `<div id="builder-editor">${editor}</div>
    <div class="builder-controls"><div class="collection-label"><div><h3>Card collection</h3><span>${CARDS.length} / ${CARDS.length} unlocked</span></div></div><label class="search-input">${icon("search")}<input id="card-search" placeholder="Find a card…" value="${esc(search)}" aria-label="Search cards"/></label><div class="filter-row" role="group" aria-label="Card type">${["all", "troop", "spell", "building"].map((f) => `<button class="${filter === f ? "active" : ""}" data-filter="${f}" aria-pressed="${filter === f}">${f === "all" ? "All cards" : f === "troop" ? "Troops" : f === "spell" ? "Spells" : "Buildings"}</button>`).join("")}</div><div class="collection-options"><div><label for="collection-cost">Elixir cost</label><div class="match-deck-choice"><select id="collection-cost"><option value="all" ${collectionCost === "all" ? "selected" : ""}>Any elixir</option>${[
      ...new Set(CARDS.map((c) => c.cost)),
    ]
      .sort((a, b) => a - b)
      .map(
        (cost) =>
          `<option value="${cost}" ${collectionCost === cost ? "selected" : ""}>${cost} elixir</option>`,
      )
      .join(
        "",
      )}</select>${icon("chevron-down")}</div></div><div><label for="collection-order">Sort cards</label><div class="match-deck-choice"><select id="collection-order">${(
      [
        ["collection", "Collection order"],
        ["cost-asc", "Elixir: low to high"],
        ["cost-desc", "Elixir: high to low"],
        ["rarity", "Rarity: Common first"],
        ["rarity-desc", "Rarity: Champion first"],
        ["name", "Name: A to Z"],
        ["arena", "By Arena"],
        ["level", "By Level"],
        ["evolution", "By Evolution"],
        ["hero", "By Hero"],
      ] as const
    )
      .map(
        ([value, label]) =>
          `<option value="${value}" ${collectionOrder === value ? "selected" : ""}>${label}</option>`,
      )
      .join(
        "",
      )}</select>${icon("chevron-down")}</div></div></div></div><div class="collection-results-row"><button class="secondary-button" id="card-filter" aria-haspopup="dialog">Filter</button><p id="collection-results" role="status" aria-live="polite"></p><button class="text-button" id="clear-collection-filters" aria-controls="collection-grid" aria-describedby="collection-results">Clear filters</button></div><p id="active-card-filters" hidden></p><div class="collection-grid" id="collection-grid" data-collection-mode="${selection.mode}"></div><div class="builder-footer"><button id="find-card" type="button" aria-controls="card-search" aria-label="Jump to card search">${icon("search")}<span id="builder-hint">${esc(selection.hint)}</span></button><button class="primary-button" id="deck-done">${icon("check")} Done</button></div>`,
    "deck",
    true,
    opener,
  );
  setText($(".modal-heading .eyebrow"), `BATTLE DECK ${profile.activeDeck + 1}`);
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-builder-deck]")) {
    button.onclick = () => {
      const index = Number(button.dataset.builderDeck);
      if (!prepareDeckEdit() || index === profile.activeDeck) return;
      const before = copyDeckSelection(profile);
      if (!selectSavedDeck(profile, index)) return;
      network.updatePlayer({ name: profile.name, deck: profile.deck });
      deckEditNotice = `Switched to battle deck ${index + 1}.`;
      deckEdits.record(before, profile, {
        label: deckEditNotice, beforeFocus: Math.max(0, editSlot), afterFocus: 0,
      });
      editSlot = -1;
      applyProfilePreferences();
      refreshProfile();
      renderDeckBuilder();
      const active = $(`[data-builder-deck="${index}"]`);
      active.focus({ preventScroll: true });
      active.scrollIntoView({ block: "nearest" });
      audio.play("button_click_02");
    };
  }
  const curve = $<HTMLDetailsElement>("#deck-elixir-curve");
  curve.ontoggle = () => {
    if (curve.isConnected) deckCurveOpen = curve.open;
  };
  const slotButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>("[data-edit-slot]"),
  );
  const earlier = $<HTMLButtonElement>("#deck-move-earlier");
  const later = $<HTMLButtonElement>("#deck-move-later");
  const grid = $("#collection-grid");
  bindDeckDrag(slotButtons, (from, to) => moveDeckCard(to - from, true, from));
  slotButtons.forEach((e, slot) => {
    e.onclick = () => {
      const previous = editSlot;
      editSlot = previous === slot ? -1 : slot;
      if (!deckEdits.matches(profile)) {
        renderDeckBuilder();
        return;
      }
      const current = deckBuilderSelection();
      for (const index of [previous, editSlot]) {
        if (index < 0) continue;
        const button = slotButtons[index];
        const active = index === editSlot;
        button.classList.toggle("selected", active);
        setAttribute(button, "aria-pressed", String(active));
        nativeCards.draw(button);
      }
      setAttribute(grid, "data-collection-mode", current.mode);
      $(".builder-order").classList.toggle("has-selection", editSlot >= 0);
      setText($("#deck-order-position"), current.position);
      setText($("#deck-order-help"), current.help);
      setText($("#builder-hint"), current.hint);
      if (earlier.disabled !== current.disableEarlier)
        earlier.disabled = current.disableEarlier;
      if (later.disabled !== current.disableLater)
        later.disabled = current.disableLater;
      e.focus({ preventScroll: true });
    };
    e.onkeydown = (event) => {
      if (
        event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        (event.key === "ArrowLeft" || event.key === "ArrowRight")
      ) {
        event.preventDefault();
        moveDeckCard(event.key === "ArrowLeft" ? -1 : 1, true, slot);
      }
    };
  });
  $("#deck-undo").onclick = () => restoreDeckEdit("undo");
  $("#deck-redo").onclick = () => restoreDeckEdit("redo");
  const info = $("#deck-card-info");
  info.onclick = () => {
    if (editSlot >= 0) inspectBuilderCard(profile.deck[editSlot], info, grid, true);
  };
  earlier.onclick = () => moveDeckCard(-1);
  later.onclick = () => moveDeckCard(1);
  const filterButtons = document.querySelectorAll<HTMLButtonElement>("[data-filter]");
  filterButtons.forEach(
    (e) =>
      (e.onclick = () => {
        filter = e.dataset.filter as CollectionKind;
        for (const button of filterButtons) {
          const active = button.dataset.filter === filter;
          if (button.classList.contains("active") !== active)
            button.classList.toggle("active", active);
          setAttribute(button, "aria-pressed", String(active));
        }
        renderCollection();
      }),
  );
  const filterOpener = $("#card-filter");
  filterOpener.onclick = () => showCollectionFilter(filterOpener, grid);
  const cardSearch = $<HTMLInputElement>("#card-search");
  $("#find-card").onclick = () => {
    cardSearch.focus({ preventScroll: true });
    cardSearch.select();
    cardSearch.closest("label")!.scrollIntoView({ block: "start" });
  };
  cardSearch.oninput = () => {
    search = cardSearch.value;
    renderCollection();
  };
  cardSearch.onfocus = () => {
    // WebKit's native text-field reveal can ignore the sticky footer.
    requestAnimationFrame(() => {
      if (document.activeElement !== cardSearch) return;
      const field = cardSearch.closest("label")!;
      const footer = $("#deck-done").parentElement!;
      if (
        getComputedStyle(footer).position === "sticky" &&
        field.getBoundingClientRect().bottom + 4 >
          footer.getBoundingClientRect().top
      )
        field.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  };
  $("#collection-cost").onchange = () => {
    const value = $<HTMLSelectElement>("#collection-cost").value;
    collectionCost = value === "all" ? "all" : Number(value);
    renderCollection();
  };
  $("#clear-collection-filters").onclick = () => {
    search = "";
    filter = "all";
    collectionCost = "all";
    collectionFilters = emptyFilters();
    cardSearch.value = "";
    $<HTMLSelectElement>("#collection-cost").value = "all";
    for (const button of filterButtons) {
      const active = button.dataset.filter === "all";
      button.classList.toggle("active", active);
      setAttribute(button, "aria-pressed", String(active));
    }
    renderCollection();
    cardSearch.focus();
  };
  $("#collection-order").onchange = () => {
    collectionOrder = $<HTMLSelectElement>("#collection-order")
      .value as CollectionOrder;
    renderCollection();
  };
  const tower = $("#builder-tower");
  for (const kind of ["tower", "hero", "evolution"] as const) {
    const button = $("#builder-" + kind);
    button.onclick = () => {
      const restore = returnToModal(button, grid);
      const cardState = () => JSON.stringify([storageAvailable, profile.useLevels, profile.inventory?.levels ?? {}]);
      const original = cardState();
      const { hero, evolution, inventory, gold } = profile;
      if (!prepareDeckEdit()) return;
      const back = () => {
        if (refreshProfileForDeckEdit(profile) !== "none") {
          applyProfilePreferences();
          refreshProfile();
        }
        if (deckEdits.matches(profile) && cardState() === original) {
          const changed = inventory !== profile.inventory || gold !== profile.gold;
          if (changed || hero !== profile.hero || evolution !== profile.evolution) syncBuilderCards(grid);
          else tower.innerHTML = builderTowerHTML();
          restore();
          if (changed && collectionFilters.traits.has("upgrade")) renderCollection();
          // Long names can add a line even without a viewport change.
          if (kind !== "tower") button.scrollIntoView({ block: "nearest" });
        } else {
          if (!deckEdits.matches(profile)) editSlot = -1;
          renderDeckBuilder();
          $("#builder-" + kind).focus();
        }
      };
      if (kind === "tower") showTowers("", undefined, back);
      else showForms(kind, back);
    };
  }
  const copy = $("#copy-saved-deck");
  copy.onclick = () => {
    if (prepareDeckEdit()) showDeckCopy(returnToModal(copy, grid));
  };
  const codes = $("#deck-codes");
  codes.onclick = () => {
    const restore = returnToModal(codes, grid);
    const hadStorage = storageAvailable;
    showDeckCodes(() => {
      if (hadStorage === storageAvailable && deckEdits.matches(profile)) {
        restore();
        return;
      }
      renderDeckBuilder();
      const opener = $("#deck-codes");
      opener.focus({ preventScroll: true });
      opener.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  };
  $("#deck-done").onclick = () => {
    if (!storageAvailable) saveProfile(profile);
    refreshDeck();
    closeModal();
  };
  if (retained) {
    for (const [id, row] of collectionRows.get(grid) ?? []) {
      const card = row.firstElementChild!;
      const inDeck = profile.deck.includes(id);
      if (inDeck === card.classList.contains("in-deck")) continue;
      card.classList.toggle("in-deck", inDeck);
      const label = row.querySelector(".collection-card-label")!;
      if (inDeck) {
        const badge = document.createElement("b");
        badge.textContent = "IN DECK";
        label.append(badge);
      } else label.querySelector("b")?.remove();
    }
    const previous = collectionProgress.get(grid);
    if (!previous || previous.inventory !== profile.inventory || previous.gold !== profile.gold ||
        previous.hero !== profile.hero || previous.evolution !== profile.evolution || previous.useLevels !== profile.useLevels) {
      syncBuilderCards(grid);
      renderCollection();
    }
  } else renderCollection();
}
function showDeckCopy(back: () => void) {
  const source = profile.activeDeck;
  const slots = profile.decks.map((_, i) => i).filter(i => i !== source);
  const matches = (slot: number) => profile.decks[slot].every((id, i) => profile.deck[i] === id);
  let target = slots.find(i => !matches(i)) ?? slots[0];
  const cards = (deck: CardId[]) => deck.map(id => cardHTML(id, "data-copy-card", "",
    CURRENT_RULES, equippedForm(profile, id), rankedLevel(id))).join("");
  modal(`Copy Deck ${source + 1}`, `<div class="deck-copy">
    <section class="copy-source">
      <h3>Deck ${source + 1} <span><i class="tiny-drop"></i> ${deckAverageCostLabel(profile.deck)} avg</span></h3>
      <div class="copy-cards">${cards(profile.deck)}</div>
    </section>
    <div class="copy-target">
      <div class="saved-decks" role="group" aria-label="Choose Deck Slot">
        ${slots.map(i => `<button data-copy-slot="${i}" aria-pressed="${i === target}">Deck ${i+1}</button>`).join("")}
      </div>
      <p id="copy-difference" role="status"></p>
    </div>
    <div class="copy-cards" id="copy-existing" role="group"></div>
    <div class="copy-summary"><p id="copy-warning"></p><span id="copy-leaving"></span></div>
    <div class="copy-actions">
      <button class="secondary-button" id="copy-cancel" data-dismiss-back>Cancel</button>
      <button class="primary-button" id="copy-confirm" aria-describedby="copy-warning copy-leaving"></button>
    </div>
  </div>`, "deck-copy");
  const existing = $("#copy-existing");
  const confirm = $<HTMLButtonElement>("#copy-confirm");
  const choices = document.querySelectorAll<HTMLButtonElement>("[data-copy-slot]");
  const preview = (slot: number) => {
    target = slot;
    const deck = profile.decks[slot];
    const identical = matches(slot);
    const removed = deck.filter(id => !profile.deck.includes(id));
    for (const button of choices)
      setAttribute(button, "aria-pressed", String(Number(button.dataset.copySlot) === slot));
    existing.setAttribute("aria-label", `Current cards in Deck ${slot + 1}`);
    existing.innerHTML = cards(deck);
    nativeCards.hydrate(existing);
    for (const button of existing.querySelectorAll<HTMLElement>("[data-copy-card]")) {
      if (removed.includes(button.dataset.nativeCard as CardId)) {
        button.classList.add("copy-removed");
        button.setAttribute("aria-description", "Leaves this deck");
      }
    }
    setText($("#copy-difference"), identical ? "Already identical" : !removed.length ? "Order changes" :
      `${deckAverageCostLabel(deck)} → ${deckAverageCostLabel(profile.deck)} avg`);
    setText($("#copy-warning"), identical ? "No changes to make." :
      `Replace & select Deck ${slot + 1}?`);
    setText($("#copy-leaving"), removed.length ? `${removed.length} marked ${removed.length === 1 ? "card leaves" : "cards leave"} this deck.` : "");
    setText(confirm, `Copy to Deck ${slot + 1}`);
    confirm.disabled = identical;
  };
  for (const button of choices) button.onclick = () => {
    const slot = Number(button.dataset.copySlot);
    if (slot !== target) preview(slot);
  };
  preview(target);
  $(".deck-copy").onclick = event => {
    const button = event.target instanceof Element && event.target.closest<HTMLElement>("[data-copy-card]");
    if (!button) return;
    const id = button.dataset.nativeCard as CardId;
    showCard(id, returnToModal(button), "Back to deck copy", {
      form: equippedForm(profile, id), level: rankedLevel(id),
      afterRender: () => $("#card-back").setAttribute("data-dismiss-back", ""),
    });
  };
  $("#copy-cancel").onclick = back;
  confirm.onclick = () => {
    if (!confirm.isConnected || confirm.disabled || !prepareDeckEdit()) return;
    const before = useDeck(profile, profile.deck, target);
    deckEditNotice = `Copied Deck ${source + 1} to Deck ${target + 1}.`;
    deckEdits.record(before, profile, {
      label: deckEditNotice, beforeFocus: Math.max(0, editSlot), afterFocus: 0,
    });
    editSlot = -1;
    saveProfile(profile);
    refreshDeck();
    back();
    renderDeckBuilder();
    $("#deck-undo").focus({ preventScroll: true });
    $("#deck-undo").scrollIntoView({ block: "nearest" });
    audio.play("button_click_02");
  };
}

interface DeckCodeView {
  format?: string;
  code: string;
  slot: number;
  preview?: CardId[];
  undo?: DeckSelection;
  notice?: string;
}
function revealDeckPreview() {
  $("#shared-deck-preview [data-code-card]").focus({ preventScroll: true });
  $("#shared-deck-preview").scrollIntoView({ block: "start", inline: "nearest" });
}
/** An invite can arrive in a tab that already runs the game. */
function openInviteLink() {
  const invite = linkedInvite();
  if (!invite) return;
  peerDraft = invite;
  if (screen === "lobby" && (!modalKey || (modalKey === "room" && network.setup === "idle" && !network.room)))
    showPeerMultiplayer();
  else if (modalKey !== "room")
    toast("Invite saved. Open Friendly battle in the lobby to join.");
}
function openDeckLink() {
  if (screen !== "lobby" || modalKey || !location.hash.startsWith("#deck=")) return;
  let preview: CardId[];
  try {
    preview = decodeDeckCode(location.origin + location.pathname + location.hash, location.href);
  } catch {
    toast("Couldn’t open this deck link. Check that it contains eight different supported cards.");
    return;
  }
  // Consume the invitation once so a reload after adoption returns to the lobby.
  history.replaceState(history.state, "", location.pathname + location.search);
  showDeckCodes(() => showDeckBuilder(lobbyEditDeckButton), { code: encodeDeckCode(preview), preview });
  revealDeckPreview();
}

function showDeckCodes(back: () => void, state: Partial<DeckCodeView> = {}) {
  if (screen !== "lobby") return;
  const view: DeckCodeView = { code: "", slot: profile.activeDeck, ...state };
  const prepareChange = () =>
    prepareDeckChange(() => {
      showDeckCodes(back, {
        ...view,
        undo: undefined,
        notice: deckPreviewConflictNotice,
      });
      (
        document.querySelector<HTMLElement>("#code-deck-slot") ??
        $("#shared-deck-code")
      ).focus();
    });
  const notice = view.notice ? `<div class="deck-code-notice" role="status"><span>${esc(view.notice)}</span>${view.undo ? '<button class="text-button" id="undo-code-deck">Undo deck change</button>' : ""}</div>` : "";
  modal(
    "Deck codes",
    `<div class="deck-codes">
      <section class="deck-code-copy">${shareFormatHTML("current-deck-code", "YOUR CURRENT DECK")}
      <textarea class="name-input deck-code-text" id="current-deck-code" readonly rows="3" spellcheck="false"></textarea>
      <button class="secondary-button" id="copy-deck-code">Copy deck code</button><p id="deck-code-copy-status" role="status" aria-live="polite"></p></section>
      <form id="deck-code-form"><div><label class="field-label" for="shared-deck-code">PASTE A SHARED DECK CODE</label><p class="deck-link-hint">Browser Arena and Clash Royale links work here. Only the eight cards and their order are imported.</p></div>
      <textarea class="name-input deck-code-text" id="shared-deck-code" rows="3" maxlength="${MAX_DECK_CODE_BYTES}" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="Paste a deck code or link">${esc(view.code)}</textarea>
      <button class="secondary-button" type="submit">Preview deck</button><p id="deck-code-error" class="deck-code-error" role="alert" hidden></p></form>
      ${view.preview ? `<section id="shared-deck-preview" class="match-deck-panel"><div class="match-deck-heading"><h3>Shared deck</h3><span><i class="tiny-drop"></i> ${deckAverageCostLabel(view.preview)} average</span></div>${deckCompositionHTML(view.preview)}
      ${exceedsChampionLimit(view.preview) ? `<p class="deck-practice-note">${practiceDeckNote}</p>` : ""}
      <div class="match-deck-grid">${view.preview.map((id) => cardHTML(id, `data-code-card="${id}"`)).join("")}</div>
      <div class="deck-adoption"><div class="match-copy-target"><label for="code-deck-slot">Destination battle deck</label><div class="match-deck-choice"><select id="code-deck-slot" aria-describedby="code-deck-note">${profile.decks.map((_, slot) => `<option value="${slot}" ${slot === view.slot ? "selected" : ""}>Battle deck ${slot + 1}${slot === profile.activeDeck ? " (active)" : ""}</option>`).join("")}</select>${icon("chevron-down")}</div><p id="code-deck-note">Replaces battle deck ${view.slot + 1} and selects it.</p></div>
      <button class="primary-button" id="use-code-deck">Use this deck</button></div>
      ${notice}
      <div class="code-practice">${practiceOptionsHTML()}
      <button class="secondary-button" id="practice-code-deck" aria-describedby="practice-code-note">${icon("target")} Practice against this deck</button><p id="practice-code-note">AI uses these shared cards against your active battle deck. No trophies or rewards.</p>
      <button class="secondary-button" id="try-code-deck" aria-describedby="try-code-note">${icon("swords")} Try this deck in practice</button><p id="try-code-note">Choose a matchup with these shared cards as your deck. Your saved slots stay the same.</p></div></section>` : notice}
      <div class="deck-code-footer">
      <button class="text-button" id="deck-code-back">Back to deck builder</button></div></div>`,
    "deck-codes",
    true,
  );
  bindDeckCodeCopy(
    "#current-deck-code",
    "#copy-deck-code",
    "#deck-code-copy-status",
    profile.deck,
    view,
  );
  const input = $<HTMLTextAreaElement>("#shared-deck-code");
  input.oninput = () => {
    view.code = input.value;
    view.preview = undefined;
    const error = $("#deck-code-error");
    if (!error.hidden) {
      input.removeAttribute("aria-invalid");
      input.removeAttribute("aria-describedby");
      error.hidden = true;
    }
    const old = document.querySelector<HTMLElement>("#shared-deck-preview");
    if (old) {
      const receipt = old.querySelector(".deck-code-notice");
      if (receipt) old.after(receipt);
      old.hidden = true;
    }
  };
  $("#deck-code-form").onsubmit = (event) => {
    event.preventDefault();
    view.code = input.value;
    try {
      view.preview = decodeDeckCode(view.code, location.href);
    } catch (cause) {
      const error = $("#deck-code-error");
      error.textContent =
        cause instanceof Error
          ? cause.message
          : "Couldn’t read this deck code.";
      error.hidden = false;
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", error.id);
      error.scrollIntoView({ block: "nearest", inline: "nearest" });
      return;
    }
    showDeckCodes(back, view);
    revealDeckPreview();
  };
  $("#deck-code-back").onclick = back;
  if (view.preview) {
    bindPracticeOptions();
    $("#try-code-deck").onclick = () => {
      if (!view.preview) return;
      tryPracticeDeck(
        {
          name: "Shared deck",
          style: "Deck code",
          deck: view.preview,
          category: "Shared deck",
        },
        $("#try-code-deck"),
        "Back to shared deck",
      );
    };
    $("#practice-code-deck").onclick = () => {
      if (screen !== "lobby" || !view.preview) return;
      startBattle(false, {
        name: "Shared deck",
        style: "Deck code",
        mode: practiceMode,
        deck: [...view.preview],
      });
    };
    $("#code-deck-slot").onchange = () => {
      view.slot = Number($<HTMLSelectElement>("#code-deck-slot").value);
      $("#code-deck-note").textContent =
        `Replaces battle deck ${view.slot + 1} and selects it.`;
    };
    $("#use-code-deck").onclick = () => {
      if (screen !== "lobby" || !view.preview) return;
      if (!prepareChange()) return;
      const undo =
        view.undo && isActiveDeck(profile, view.preview, view.slot)
          ? view.undo
          : useDeck(profile, view.preview, view.slot);
      saveProfile(profile);
      refreshDeck();
      showDeckCodes(back, {
        ...view,
        undo,
        notice: storageAvailable
          ? `Battle deck ${view.slot + 1} selected and saved.`
          : `Battle deck ${view.slot + 1} selected for this session. Browser storage is unavailable.`,
      });
      $("#undo-code-deck").focus();
    };
    document
      .querySelectorAll<HTMLButtonElement>("[data-code-card]")
      .forEach(
        (button) =>
          (button.onclick = () =>
            showCard(
              button.dataset.codeCard as CardId,
              returnToModal(button),
              "Back to deck codes",
              { afterRender: () => $("#card-back").setAttribute("data-dismiss-back", "") },
            )),
      );
  }
  if (view.undo) {
    $("#undo-code-deck").onclick = () => {
      if (screen !== "lobby" || !view.undo) return;
      if (!prepareChange()) return;
      restoreDeckSelection(profile, view.undo);
      saveProfile(profile);
      refreshDeck();
      showDeckCodes(back, {
        ...view,
        undo: undefined,
        notice: storageAvailable
          ? "Previous decks restored."
          : "Previous decks restored for this session. Browser storage is unavailable.",
      });
      const receipt = $(".deck-code-notice");
      receipt.tabIndex = -1;
      receipt.focus({preventScroll:true});
      receipt.scrollIntoView({block:"nearest"});
    };
  }
}
function updateCopyProgress(row: HTMLElement, bag: Inventory, id: CardId) {
  const bar = row.querySelector<HTMLElement>(".copy-progress")!;
  const u = upgradeInfo(bag, id);
  const ready = upgradeReady(u);
  const count = Math.min(u.owned, u.required);
  const status = !u.required ? "Max level" : !ready ? "" : u.wild
    ? "Upgrade ready with " + fmt(u.wild) + (u.wild === 1 ? " Wild Card" : " Wild Cards")
    : "Upgrade ready";
  const description = u.required
    ? fmt(u.owned) + " of " + fmt(u.required) + " copies" + (status ? " · " + status : "")
    : status;
  setAttribute(bar, "title", description);
  setAttribute(bar, "aria-label", description);
  setAttribute(bar, "data-ready", String(ready));
  const fill = u.required ? Math.round(100 * count / u.required) : 100;
  bar.style.setProperty("--copies", fill + "%");
  const ratio = u.owned + "/" + u.required;
  const label = !u.required ? "Max" : ratio.length <= 7 ? ratio : Math.floor(100 * count / u.required) + "%";
  setText(bar, (ready ? "↑ " : "") + label);
}

// The detached builder keeps filtered-out rows too. Update only changed portraits.
function syncBuilderCards(grid: HTMLElement) {
  rememberCollectionProgress(grid);
  const update = (card: HTMLElement) => {
    const id = card.dataset.nativeCard as CardId;
    const form = equippedForm(profile, id);
    const level = rankedLevel(id);
    const printed = String(level ?? 11);
    const label = cardLabel(id, CURRENT_RULES, form, level);
    if (card.dataset.cardForm === form && card.dataset.cardLevel === printed &&
        card.getAttribute("aria-label") === label) return;
    if (card.dataset.cardForm !== form) updateFormPortrait(card, id, form, CURRENT_RULES);
    card.dataset.cardLevel = printed;
    const fallback = card.querySelector(".card-level");
    if (fallback) fallback.textContent = "Level " + printed;
    card.setAttribute("aria-label", label);
    nativeCards.draw(card);
  };
  const bag = profile.inventory ?? emptyInventory();
  for (const row of collectionRows.get(grid)?.values() ?? []) {
    const card = row.firstElementChild as HTMLElement;
    update(card);
    updateCopyProgress(row, bag, card.dataset.nativeCard as CardId);
  }
  const panel = grid.closest(".modal");
  const tower = panel?.querySelector("#builder-tower");
  if (tower) tower.innerHTML = builderTowerHTML();
  panel?.querySelectorAll<HTMLElement>("[data-edit-slot]").forEach(update);
  for (const kind of ["hero", "evolution"] as const) {
    const button = panel?.querySelector("#builder-" + kind);
    if (button) button.innerHTML = builderFormHTML(kind);
  }
}

function chooseReplacement(id: CardId, opener: HTMLElement) {
  const back = returnToModal(opener);
  const card = CARD_MAP[id];
  modal("Use " + esc(card.name), `<section class="swap-card">
    <div class="swap-preview">${cardHTML(id, 'disabled', "", CURRENT_RULES, equippedForm(profile,id), rankedLevel(id))}
      <div>${compareButton(profile.deck)}
      <p>Pick a card to replace. Costs show the new average.</p></div></div>
    <div class="swap-slots replacement-grid" role="group" aria-label="Choose a card to replace">${replacementSlots(profile.deck, id)}</div>
    <button class="secondary-button" id="cancel-swap" data-dismiss-back>Cancel</button>
  </section>`, "swap-card");
  $("#cancel-swap").onclick = back;
  const compare = $("#compare-swap");
  compare.onclick = () => compareReplacement(compare, profile.deck, id, slot => replaceDeckCard(id, slot));
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-replace-slot]"))
    button.onclick = () => replaceDeckCard(id, Number(button.dataset.replaceSlot));
}

function replaceDeckCard(id: CardId, slot: number, keyboardCard?: HTMLElement) {
  if (!prepareDeckEdit()) return;
  if (profile.deck.includes(id)) {
    toast("That card is already in your deck.");
    return;
  }
  const before = copyDeckSelection(profile);
  const previous = profile.deck[slot];
  profile.deck[slot] = id;
  profile.decks[profile.activeDeck] = [...profile.deck];
  deckEditNotice = `Replaced ${CARD_MAP[previous].name} with ${CARD_MAP[id].name} in slot ${slot + 1}.`;
  deckEdits.record(before, profile, {
    label: deckEditNotice,
    beforeFocus: slot,
    afterFocus: slot,
  });
  saveProfile(profile);
  refreshDeck();
  audio.play("button_click_02");
  editSlot = -1;
  renderDeckBuilder();
  if (keyboardCard?.isConnected) {
    keyboardCard.focus({ preventScroll: true });
    keyboardCard.scrollIntoView({ block: "nearest" });
  } else $(`[data-edit-slot="${slot}"]`).focus();
}

function inspectBuilderCard(
  id: CardId,
  opener: HTMLElement,
  grid: HTMLElement,
  fromSlot = false,
) {
  const restore = returnToModal(opener, grid);
  const { hero, evolution, useLevels, inventory, gold } = profile;
  showCard(id, () => {
    const changed = inventory !== profile.inventory || gold !== profile.gold;
    if (hero !== profile.hero || evolution !== profile.evolution ||
        useLevels !== profile.useLevels || changed) syncBuilderCards(grid);
    restore();
    if (changed && (collectionOrder === "level" || collectionFilters.traits.has("upgrade"))) {
      renderCollection();
      const target = opener.isConnected ? opener
        : grid.querySelector<HTMLElement>("[data-collection]") ?? $("#clear-collection-filters");
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "nearest" });
    }
  }, fromSlot ? "Back to deck" : "Back to collection", {
    allowPracticeTrial: true,
    allowUpgrade: true,
    level: rankedLevel(id),
    form: equippedForm(profile, id),
    afterRender: fromSlot
      ? () => $("#card-back").setAttribute("data-dismiss-back", "")
      : undefined,
  });
}

function renderCollection() {
  $<HTMLButtonElement>("#clear-collection-filters").disabled =
    !search && filter === "all" && collectionCost === "all" &&
    !collectionFilters.traits.size && !collectionFilters.rarities.size;
  const active = [...collectionFilters.rarities, ...Array.from(collectionFilters.traits, t => cardTraits[t])];
  const filterButton = $("#card-filter");
  setText(filterButton, active.length ? "Filter · " + active.length : "Filter");
  filterButton.classList.toggle("active", !!active.length);
  const summary = $("#active-card-filters");
  summary.hidden = !active.length;
  setText(summary, active.join(" · "));
  setAttribute(filterButton, "aria-describedby", "active-card-filters");
  const grid = $("#collection-grid");
  // Each new filter or sort starts at the first result. Inspection restores
  // the original grid separately, including its scroll position.
  grid.scrollTop = 0;
  let rows = collectionRows.get(grid);
  if (!rows) {
    collectionRows.set(grid, (rows = new Map()));
    rememberCollectionProgress(grid);
    grid.onclick = ({ target, detail }) => {
      if (!(target instanceof Element)) return;
      const e = target.closest<HTMLButtonElement>("[data-collection]");
      if (!e || !grid.contains(e)) return;
      const id = e.dataset.collection as CardId;
      if (editSlot < 0) {
        inspectBuilderCard(id, e, grid);
        return;
      }
      replaceDeckCard(id, editSlot, detail === 0 ? e : undefined);
    };
  }
  const matches = collectionMatches(collectionFilters);
  setText($("#collection-results"), `Showing ${matches.length} of ${CARDS.length} cards.`);
  const bag = profile.inventory ?? emptyInventory();
  const showSortLabel = ["arena", "level", "evolution", "hero"].includes(collectionOrder);
  const children = matches.map((c) => {
    let row = rows.get(c.id);
    if (!row) {
      row = document.createElement("div");
      row.innerHTML =
        cardHTML(
          c.id,
          `data-collection="${c.id}" aria-describedby="builder-hint copies-${c.id}"`,
          profile.deck.includes(c.id) ? "in-deck" : "",
          CURRENT_RULES, equippedForm(profile,c.id), rankedLevel(c.id),
        ) +
        `<span id="copies-${c.id}" class="copy-progress" role="img"></span>
        <span class="collection-card-label">${c.name}${profile.deck.includes(c.id) ? " <b>IN DECK</b>" : ""}</span>`;
      updateCopyProgress(row, bag, c.id);
      rows.set(c.id, row);
    }
    if (!showSortLabel && !row.hasAttribute("data-sort-label")) return row;
    const detail = collectionOrder === "arena" ? "Arena " + collectionArena(c)
      : collectionOrder === "level" ? "Owned Lv. " + upgradeInfo(bag, c.id).level
      : collectionOrder === "evolution" && isEvolution(c.id) ? "Evolution"
      : collectionOrder === "hero" && isHero(c.id) ? "Hero"
      : collectionOrder === "hero" && isChampion(c.id) ? "Champion" : "";
    if (detail || row.hasAttribute("data-sort-label")) {
      let label = row.querySelector<HTMLElement>(".sort-label");
      if (detail) {
        if (!label) {
          label = document.createElement("span");
          label.className = "sort-label";
          row.append(label);
          row.setAttribute("data-sort-label", "");
        }
        setText(label, detail);
      } else {
        label?.remove();
        row.removeAttribute("data-sort-label");
      }
    }
    return row;
  });
  if (children.length) {
    if (!grid.firstChild) grid.append(...children);
    else {
      // Keep matching rows attached while narrowing a search. Each row owns
      // a full SVG with local clip paths, expensive to detach and reinstall.
      const wanted = new Set<Element>(children);
      let cursor = grid.firstElementChild;
      while (cursor) {
        const next = cursor.nextElementSibling;
        if (!wanted.has(cursor)) cursor.remove();
        cursor = next;
      }
      cursor = grid.firstElementChild;
      for (const row of children) {
        if (row === cursor) cursor = cursor.nextElementSibling;
        else grid.insertBefore(row, cursor);
      }
    }
    if (nativeCards.loaded > 0) {
      for (let i = 0; i < children.length; i++) {
        const card = children[i].firstElementChild as HTMLElement | null;
        if (card && !card.classList.contains("native-card-ready"))
          nativeCards.draw(card);
      }
    }
  } else if (!grid.querySelector(".empty-state")) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No cards match these filters.";
    grid.replaceChildren(empty);
  }
}
function rememberHistoryPosition(focus: string) {
  if (modalKey !== "history") return;
  historyReturn = {
    records: [...profile.history],
    panel: $(".modal").scrollTop,
    list: $(".history-list").scrollTop,
    focus,
    viewport: modalViewport(),
  };
}
function sameRecording(a: RecordEntry, b: RecordEntry) {
  // A deck edit or a replay normally retains the same record objects.
  // Only reloaded saves with matching metadata need a full comparison.
  return a === b || (a.id === b.id && a.date === b.date && JSON.stringify(a) === JSON.stringify(b));
}

function historyDecks(record: RecordEntry, index: number) {
  const decks = recordedDecks(record);
  const names = cardsForRules(record.replay.version);
  function strip(side: "yours" | "opponent", label: string) {
    const portraits = decks[side].map(id => {
      const { version, form } = recordedCard(record.replay, side, id);
      const title = (form ? formName(form) + " " : "") + names[id].name;
      return `<img loading="lazy" decoding="async" src="${formArt(id,version,form)}" alt="${esc(title)}" data-portrait="${id}">`;
    });
    return `<span data-history-side="${side}"><span class="sr-only">${label}</span>${portraits.join("")}</span>`;
  }
  return `<button class="history-decks" data-compare="${index}" aria-label="Compare decks against ${esc(record.opponent ?? "Royal Trainer")}" aria-haspopup="dialog">
    ${strip("yours", "You")}${strip("opponent", "Rival")}
  </button>`;
}

function historyRow(r: RecordEntry, i: number) {
  const row = document.createElement("div");
  row.className = "history-entry";
  row.dataset.historyIndex = String(i);
  const rival = esc(r.opponent ?? "Royal Trainer");
  const result = r.winner === "blue" ? "Victory" : r.winner === "draw" ? "Draw" : "Defeat";
  row.innerHTML = `<div class="history-info">
      <b>${result} <small>vs ${rival}</small></b>
      <span class="history-record-meta"><span>${recordModeName(r)}</span>
        <span><time datetime="${esc(r.date)}">${new Date(r.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</time> · <span class="history-duration">${clock(r.replay.duration * STEP)} played</span></span>
      </span>
    </div>
    <strong aria-label="Your crowns ${r.crowns[0]}, opponent crowns ${r.crowns[1]}">${r.crowns[0]} – ${r.crowns[1]}</strong>
    ${historyDecks(r, i)}
    <div class="history-actions">
      <button class="secondary-button" data-match-details="${i}" aria-label="View battle details against ${rival}" aria-haspopup="dialog">Details</button>
      ${screen === "lobby" ? `<button class="secondary-button" data-practice-record="${i}" aria-label="Practice against ${rival}" aria-haspopup="dialog">Practice</button>` : ""}
      <button class="secondary-button" data-replay="${i}" aria-label="Replay battle against ${rival}">${resultText.REPLAY}</button>
    </div>`;
  const practice = row.querySelector<HTMLButtonElement>("[data-practice-record]");
  if (practice) practice.onclick = () => {
    const opponent = recordedPractice(r);
    const restore = returnToModal(practice, $(".history-list"));
    const choice = practiceDeckChoice, previous = practicePreviousDeck;
    const index = practiceOpponentIndex, search = practiceOpponentSearch;
    practiceSetupBack = { label: "Back to battle log", restore: () => {
      practiceDeckChoice = choice;
      practicePreviousDeck = previous;
      practiceOpponentIndex = index;
      practiceOpponentSearch = search;
      restore();
    } };
    practicePreviousDeck = { name: opponent.name, deck: opponent.deck, style: opponent.style,
      recordedEvolution: opponent.recordedEvolution, category: "Recorded deck" };
    practiceDeckChoice = String(profile.activeDeck);
    practiceOpponentIndex = SOLO_OPPONENTS.length + profile.decks.length;
    practiceOpponentSearch = "";
    showPracticeOpponents();
    $("#practice-back").setAttribute("data-dismiss-back", "");
  };
  row.querySelector<HTMLButtonElement>("[data-replay]")!.onclick = () => {
    rememberHistoryPosition(`[data-replay="${i}"]`);
    playReplay(r);
  };
  for (const attr of ["data-match-details", "data-compare"]) {
    const button = row.querySelector<HTMLButtonElement>(`[${attr}]`)!;
    button.onclick = () => {
      rememberHistoryPosition(`[${attr}="${i}"]`);
      const restore = returnToModal(button, $(".history-list"));
      const balance = profile.gold, saved = storageAvailable;
      showMatchDetails(i, { backToLog: () => {
        // Reuse the filtered rows and decoded portraits on a read-only visit.
        // A profile refresh replaces record objects and may reorder the log.
        const records = historyReturn?.records;
        if (balance !== profile.gold || saved !== storageAvailable ||
            records?.length !== profile.history.length || records.some((r, j) => r !== profile.history[j])) {
          showHistory();
          return;
        }
        historyReturn = null;
        restore();
      } });
    };
  }
  return row;
}

function historyRenderer() {
  const list = $(".history-list");
  const count = $("#history-count");
  const clear = $<HTMLButtonElement>("#clear-history-filters");
  const rows: HTMLElement[] = [];
  const index = new Map<RecordEntry, string>();
  const empty = document.createElement("div");
  empty.className = "history-no-results";
  empty.innerHTML = "<h3>No battles match these filters.</h3><p>Try another opponent or card, or clear the filters.</p>";
  return () => {
    const matches = historyMatches(profile.history, historyQuery, index);
    const applied = [historyQuery.result, historyQuery.mode, historyQuery.type].filter(value => value !== "all").length;
    setText($("#history-toggle"), applied ? "Filters · " + applied : "Filters");
    clear.disabled = !historyQuery.search && !applied;
    const visible = matches.length
      ? matches.map(({ record, index: i }) => rows[i] ??= historyRow(record, i))
      : [empty];
    list.scrollTop = 0;
    if (list.childElementCount === visible.length && visible.every((node, i) => list.children[i] === node))
      return;
    count.textContent =
      `Showing ${matches.length} of ${profile.history.length} saved ${profile.history.length === 1 ? "battle" : "battles"}.`;
    list.replaceChildren(...visible);
  };
}
function historyCapacityHTML() {
  const reason = !storageAvailable ? "Storage unavailable. Export a backup in Settings." :
    profile.gold < HISTORY_UPGRADE_COST ? `Need ${fmt(HISTORY_UPGRADE_COST - profile.gold)} more gold.` : "";
  return `<section id="history-capacity" tabindex="-1">
    <p>Your latest ${historyCapacity(profile)} battles are kept locally, with playable replays.</p>
    ${screen === "lobby" && !profile.expandedHistory ? `<button class="secondary-button" id="expand-history" aria-haspopup="dialog"
      ${reason ? 'disabled aria-describedby="history-limit"' : 'data-payment="gold"'}>Keep 30 battles · ${fmt(HISTORY_UPGRADE_COST)} gold</button>
      ${reason ? `<small id="history-limit">${reason}</small>` : ""}` : ""}
  </section>`;
}

function confirmHistoryUpgrade(opener: HTMLButtonElement) {
  const gold = profile.gold;
  const restore = returnToModal(opener, $(".history-list"));
  rememberHistoryPosition("#history-capacity");
  modal("Expand battle log?", `<section class="history-quote">
    <p>Keep the latest 30 battles on this device instead of 10. Older battles already removed won’t return.</p>
    <div id="history-balance">${lobbyIcon("gold")} ${fmt(gold)} → ${fmt(gold - HISTORY_UPGRADE_COST)} gold</div>
    <div class="road-actions">
      <button class="primary-button" id="confirm-history" data-payment="gold" aria-describedby="history-balance">Spend ${fmt(HISTORY_UPGRADE_COST)} gold</button>
      <button class="secondary-button" id="cancel-history" data-dismiss-back>Cancel</button>
    </div>
  </section>`, "history-quote");
  $("#cancel-history").onclick = () => {
    historyReturn = null;
    restore();
  };
  $("#confirm-history").onclick = () => {
    const purchased = expandHistory(profile, gold);
    refreshProfile();
    showHistory();
    const panel = $("#history-capacity");
    const notice = document.createElement("p");
    notice.setAttribute("role", "status");
    notice.textContent = purchased ? `Battle log expanded · ${fmt(profile.gold)} gold left` :
      !storageAvailable ? "Could not save. No gold spent." :
      profile.expandedHistory ? "Already expanded. No extra gold spent." :
      `Balance changed to ${fmt(profile.gold)} gold. No gold spent.`;
    panel.prepend(notice);
    panel.focus({preventScroll:true});
    panel.scrollIntoView({block:"nearest"});
  };
}

function showHistory() {
  const modeOptions = Object.entries(modeNames)
    .map(([value, label]) => `<option value="${value}">${label}</option>`)
    .join("");
  const filters = profile.history.length
    ? `<div class="history-filters">
        <input type="search" id="history-search" aria-label="Search battles" placeholder="Find a battle" maxlength="100" autocomplete="off" aria-describedby="history-search-help" value="${esc(historyQuery.search)}"/>
        <button id="history-toggle" class="secondary-button" aria-controls="history-options" aria-expanded="${historyFiltersOpen}">Filters</button>
        <div id="history-options" ${historyFiltersOpen ? "" : "hidden"}>
          <label>Result<span class="history-select"><select id="history-result"><option value="all">All results</option><option value="blue">Victory</option><option value="red">Defeat</option><option value="draw">Draw</option></select>${icon("chevron-down")}</span></label>
          <label>Mode<span class="history-select"><select id="history-mode"><option value="all">All modes</option>${modeOptions}</select>${icon("chevron-down")}</span></label>
          <label>Battle type<span class="history-select"><select id="history-type"><option value="all">All battles</option><option value="practice">Practice</option><option value="ai">AI battles</option><option value="friend">Friends</option></select>${icon("chevron-down")}</span></label>
          <p class="history-search-help" id="history-search-help">Search players, cards, draft formats and Classic deck names.</p>
        </div>
      </div>
      <div class="history-filter-status">
        <p id="history-count" role="status" aria-live="polite" aria-atomic="true"></p>
        <button class="text-button" id="clear-history-filters">Clear filters</button>
      </div>`
    : "";
  modal(
    resultText.BATTLE_LOG,
    `<div class="history-browser">
       <div class="history-tools">
         <div class="history-summary"><div>${icon("swords")}<b>${profile.battles}</b><span>BATTLES</span></div><div>${lobbyIcon("trophy")}<b>${profile.wins}</b><span>VICTORIES</span></div><div>${lobbyIcon("crown")}<b>${profile.crowns}</b><span>CROWNS</span></div></div>
         ${filters}
       </div>
       <div class="history-list">${profile.history.length ? "" : `<div class="empty-history">${icon("swords")}<h3>${resultText.BATTLE_LOG_EMPTY_TITLE}</h3><p>Play a battle to see your results and replays here.</p><button class="primary-button" id="history-battle">Let's battle ${icon("arrow-right")}</button></div>`}</div>
     </div>
     ${screen === "lobby" ? `<div class="replay-file-toolbar"><button class="secondary-button" id="open-replay-file">${icon("upload")} Open replay file</button><input id="replay-file" type="file" accept=".json,application/json" aria-label="Choose replay file" hidden/><p>Open or drop one replay file to watch it. Your progress stays the same.</p><p class="replay-file-error" role="alert" hidden></p></div>` : ""}
     ${historyCapacityHTML()}`,
    "history",
    true,
  );
  const upgrade = document.querySelector<HTMLButtonElement>("#expand-history");
  if (upgrade) upgrade.onclick = () => confirmHistoryUpgrade(upgrade);
  if (profile.history.length) {
    const toggle = $("#history-toggle");
    const options = $("#history-options");
    toggle.onclick = () => {
      historyFiltersOpen = !historyFiltersOpen;
      options.hidden = !historyFiltersOpen;
      toggle.setAttribute("aria-expanded", String(historyFiltersOpen));
    };
    const renderHistoryMatches = historyRenderer();
    const search = $<HTMLInputElement>("#history-search");
    const result = $<HTMLSelectElement>("#history-result");
    const mode = $<HTMLSelectElement>("#history-mode");
    const type = $<HTMLSelectElement>("#history-type");
    result.value = historyQuery.result;
    mode.value = historyQuery.mode;
    type.value = historyQuery.type;
    search.oninput = () => {
      historyQuery.search = search.value;
      renderHistoryMatches();
    };
    result.onchange = () => {
      historyQuery.result = result.value as HistoryQuery["result"];
      renderHistoryMatches();
    };
    mode.onchange = () => {
      historyQuery.mode = mode.value as HistoryQuery["mode"];
      renderHistoryMatches();
    };
    type.onchange = () => {
      historyQuery.type = type.value as HistoryQuery["type"];
      renderHistoryMatches();
    };
    $("#clear-history-filters").onclick = () => {
      historyQuery.search = search.value = "";
      historyQuery.result = result.value = "all";
      historyQuery.mode = mode.value = "all";
      historyQuery.type = type.value = "all";
      renderHistoryMatches();
      search.focus();
    };
    renderHistoryMatches();
  }
  bindReplayFileInput();
  if (document.querySelector("#history-battle"))
    $("#history-battle").onclick = () => closeModal();
  if (historyReturn) {
    const { records } = historyReturn;
    const unchanged = records.length === profile.history.length &&
      records.every((record, i) => sameRecording(record, profile.history[i]));
    let focus = historyReturn.focus;
    const row = /^\[(data-match-details|data-compare|data-replay)="(\d+)"\]$/.exec(focus);
    if (!unchanged && row) {
      // Legacy IDs can repeat. Match the captured recording, never just its ID.
      const original = records[Number(row[2])];
      const index = original ? profile.history.findIndex(record => sameRecording(record, original)) : -1;
      focus = index < 0 ? "#history-search" : `[${row[1]}="${index}"]`;
    }
    const target =
      document.querySelector<HTMLElement>(focus) ??
      document.querySelector<HTMLElement>("#history-search") ??
      document.querySelector<HTMLElement>("#open-replay-file") ??
      document.querySelector<HTMLElement>(".close-modal");
    target?.focus({ preventScroll: unchanged });
    if (unchanged) {
      $(".modal").scrollTop = historyReturn.panel;
      $(".history-list").scrollTop = historyReturn.list;
      if (historyReturn.viewport !== modalViewport())
        target?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }
  historyReturn = null;
}
function downloadJson(text: string, filename: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function bindReplayFileInput() {
  const input = document.querySelector<HTMLInputElement>("#replay-file");
  const button = document.querySelector<HTMLButtonElement>("#open-replay-file");
  if (!input || !button) return;
  const toolbar = button.closest<HTMLElement>(".replay-file-toolbar")!;
  const error = toolbar.querySelector<HTMLElement>(".replay-file-error")!;
  const showError = (message: string) => {
    error.textContent = message;
    error.hidden = false;
  };
  button.onclick = () => {
    input.value = "";
    input.click();
  };
  const previewFile = async (file: File) => {
    if (screen !== "lobby" || button.disabled) return;
    error.hidden = true;
    button.disabled = true;
    toolbar.setAttribute("aria-busy", "true");
    try {
      if (file.size > MAX_REPLAY_BYTES)
        throw new Error("Choose a replay file smaller than 512 KB.");
      const shared = await readSharedReplay(
        await file.text(),
        () => document.querySelector("#replay-file") === input,
      );
      if (
        !shared ||
        screen !== "lobby" ||
        document.querySelector("#replay-file") !== input
      )
        return;
      rememberHistoryPosition("#open-replay-file");
      showSharedReplay(shared);
    } catch (cause) {
      if (document.querySelector("#replay-file") !== input) return;
      showError(
        cause instanceof Error
          ? cause.message
          : "Couldn’t read this replay. Try another file.",
      );
    } finally {
      button.disabled = false;
      toolbar.removeAttribute("aria-busy");
    }
  };
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) void previewFile(file);
  };
  toolbar.ondragover = (event) => {
    if (!event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = button.disabled ? "none" : "copy";
    toolbar.classList.toggle("is-dragging", !button.disabled);
  };
  toolbar.ondragleave = (event) => {
    if (
      event.relatedTarget instanceof Node &&
      toolbar.contains(event.relatedTarget)
    )
      return;
    toolbar.classList.remove("is-dragging");
  };
  toolbar.ondrop = (event) => {
    if (!event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    toolbar.classList.remove("is-dragging");
    if (button.disabled || screen !== "lobby") return;
    if (event.dataTransfer.files.length !== 1) {
      showError("Drop one replay file at a time.");
      return;
    }
    void previewFile(event.dataTransfer.files[0]);
  };
}

type RecordingSide = "yours" | "opponent";
type RecordingSource = "match" | "shared";

function recordingDecksHTML(record: RecordEntry, decks: ReturnType<typeof recordedDecks>, source: RecordingSource, playerName: string) {
  const section = (side: RecordingSide) => {
    const name = side === "yours" ? playerName : record.opponent ?? "Royal Trainer";
    const title = side === "opponent" ? "Opponent deck" : source === "match" ? "Your deck" : "Player deck";
    const cards = decks[side].map(id =>
      recordedCardHTML(record.replay, side, id, `data-${source}-card="${id}"`)).join("");
    return `<section class="match-deck-panel" data-${source}-side="${side}" aria-label="${side === "opponent" ? "Opponent recorded deck" : source === "match" ? "Your recorded deck" : "Recorded player deck"}">
      <div class="match-deck-heading">
        <div><h3>${title}</h3><p>${esc(name)}</p>${classicTitle(record.practiceFormat, decks[side])}</div>
        <span><i class="tiny-drop"></i> ${deckAverageCostLabel(decks[side], record.replay.version)} average</span>
      </div>
      <div class="match-deck-grid">${cards}</div>
      ${deckTowerHTML(recordedTower(record.replay, side))}
      ${deckCompositionHTML(decks[side])}
    </section>`;
  };
  return `<div class="match-decks">${section("yours")}${section("opponent")}</div>`;
}

function recordingActionsHTML(source: RecordingSource, editable: boolean, slot: number) {
  const controls = (side: RecordingSide) => {
    const player = side === "yours";
    const title = player ? (source === "match" ? "Your deck" : "Player deck") : "Opponent deck";
    const label = source === "match"
      ? (player ? "your recorded deck" : "opponent deck")
      : (player ? "recorded player deck" : "recorded opponent deck");
    return `<section class="recording-controls">
      <h3>${title}</h3>
      ${editable ? `<button class="secondary-button" data-use-${source}-deck="${side}" aria-describedby="${source}-copy-note">${icon("layers-2")} Use ${label}</button>
        <button class="secondary-button" data-try-${source}-deck="${side}" aria-describedby="${source}-try-note">${icon("swords")} Try ${label}</button>` : ""}
      ${deckCodeButton(side)}
    </section>`;
  };
  return `${editable ? `<div class="match-copy-target">
    <label for="${source}-deck-slot">Destination battle deck</label>
    <div class="match-deck-choice">
      <select id="${source}-deck-slot" aria-describedby="${source}-copy-note">
        ${profile.decks.map((_, i) => `<option value="${i}" ${i === slot ? "selected" : ""}>Battle deck ${i+1}${profile.activeDeck === i ? " (active)" : ""}</option>`).join("")}
      </select>${icon("chevron-down")}
    </div>
    <p id="${source}-copy-note">Replaces battle deck ${slot+1} and selects it.</p>
  </div>
  <div id="${source}-deck-status" class="match-deck-status" role="status" hidden></div>` : ""}
  <div class="recording-tools">${controls("yours")}${controls("opponent")}</div>
  ${editable ? `<p class="match-practice-note" id="${source}-try-note">Try either deck in practice without changing your saved slots.</p>` : ""}`;
}

function bindRecordingActions(source: RecordingSource, decks: ReturnType<typeof recordedDecks>) {
  const destination = $<HTMLSelectElement>(`#${source}-deck-slot`);
  const note = $(`#${source}-copy-note`);
  const status = $(`#${source}-deck-status`);
  let undo: DeckSelection | undefined;

  function report(message: string) {
    for (const option of destination.options) {
      setText(option, `Battle deck ${option.index + 1}${option.index === profile.activeDeck ? " (active)" : ""}`);
    }
    status.hidden = false;
    status.innerHTML = `<span id="${source}-deck-notice">${esc(message)}</span>${undo
      ? `<button class="text-button" id="undo-${source}-deck" aria-describedby="${source}-deck-notice">Undo deck change</button>` : ""}`;
    const button = status.querySelector("button");
    if (button) button.onclick = restore;
    const focus = button ?? destination;
    focus.focus({ preventScroll: true });
    status.scrollIntoView({ block: "nearest" });
    focus.scrollIntoView({ block: "nearest" });
  }

  function prepare() {
    return screen === "lobby" && destination.isConnected && prepareDeckChange(() => {
      undo = undefined;
      report(deckPreviewConflictNotice);
    });
  }

  function restore() {
    if (!undo || !prepare()) return;
    restoreDeckSelection(profile, undo);
    undo = undefined;
    saveProfile(profile);
    refreshDeck();
    report(storageAvailable
      ? "Previous decks restored."
      : "Previous decks restored for this session. Browser storage is unavailable.");
  }

  destination.onchange = () => {
    setText(note, `Replaces battle deck ${destination.selectedIndex + 1} and selects it.`);
  };
  for (const side of ["yours", "opponent"] as const) {
    $(`[data-use-${source}-deck="${side}"]`).onclick = () => {
      const slot = destination.selectedIndex;
      if (!prepare() || !profile.decks[slot]) return;
      if (!undo || !isActiveDeck(profile, decks[side], slot)) {
        undo = useDeck(profile, decks[side], slot);
      }
      saveProfile(profile);
      refreshDeck();
      report(storageAvailable
        ? `Battle deck ${slot + 1} selected and saved.`
        : `Battle deck ${slot + 1} selected for this session. Browser storage is unavailable.`);
    };
  }
}

function showSharedReplay(shared: SharedReplay) {
  if (screen !== "lobby") return;
  const { record, playerName } = shared,
    decks = recordedDecks(record);
  const dailyDay = recordedDailyDate(record);
  modal(
    "Shared replay",
    `<div class="shared-replay"><div class="recording-scroll"><p class="shared-replay-names"><strong>${esc(playerName)}</strong><span>vs</span><strong>${esc(record.opponent ?? "Royal Trainer")}</strong></p><p class="shared-replay-meta">${esc(recordModeName(record))} · ${clock(record.replay.duration * STEP)} played<br>${esc(new Date(record.date).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }))}</p><p class="shared-replay-result">Recorded result: ${record.winner === "blue" ? "Victory" : record.winner === "red" ? "Defeat" : "Draw"} · ${record.crowns[0]} – ${record.crowns[1]}</p>
      ${recordingDecksHTML(record, decks, "shared", playerName)}
      ${recordingActionsHTML("shared", true, profile.activeDeck)}
      <section class="shared-replay-practice" aria-label="Practice a recorded deck"><label class="practice-choice" for="practice-shared-side">Practice opponent deck<span><select id="practice-shared-side" aria-describedby="practice-shared-note"><option value="opponent">Recorded opponent · ${esc(record.opponent ?? "Royal Trainer")}</option><option value="yours">Recorded player · ${esc(playerName)}</option></select>${icon("chevron-down")}</span></label>${practiceOptionsHTML()}<button class="secondary-button" id="practice-shared-replay" aria-describedby="practice-shared-note">${icon("target")} Practice against this deck</button><p class="match-practice-note" id="practice-shared-note">AI uses the selected recorded deck against your active battle deck. No trophies or rewards.</p></section>${dailyDay ? dailyRecordButtonHTML(dailyDay) : ""}<p class="modal-footnote">Watching this file does not add battles, rewards or decks to your progress.</p></div><div class="match-details-actions"><button class="text-button" id="shared-replay-back">Back to battle log</button><button class="primary-button" id="watch-shared-replay">${icon("play")} Watch shared replay</button></div></div>`,
    "shared-replay",
    true,
  );
  if (shared.ending === "interrupted")
    $(".shared-replay-result").insertAdjacentHTML(
      "afterend",
      '<p class="shared-replay-meta">The recording ends early. The winner comes from the file.</p>',
    );
  bindDailyRecordButton(dailyDay, "Back to shared replay");
  bindDeckTowers($(".recording-scroll"), "Back to shared replay");
  bindDeckCodeButtons(decks, "Back to shared replay");
  $("#shared-replay-back").onclick = showHistory;
  bindRecordingActions("shared", decks);
  document
    .querySelectorAll<HTMLButtonElement>("[data-try-shared-deck]")
    .forEach((button) => {
      button.onclick = () => {
        const side = button.dataset.trySharedDeck as "yours" | "opponent";
        tryPracticeDeck(
          {
            name:
              side === "yours"
                ? playerName
                : (record.opponent ?? "Royal Trainer"),
            style: "Shared replay",
            deck: decks[side],
            recordedEvolution: recordedEvolution(record.replay, side),
            category: "Shared replay",
          },
          button,
          "Back to shared replay",
        );
      };
    });
  bindPracticeOptions();
  $("#practice-shared-replay").onclick = () => {
    if (screen !== "lobby") return;
    const side = $<HTMLSelectElement>("#practice-shared-side").value === "yours" ? "yours" : "opponent";
    const practice = recordedPractice(record, practiceMode, side);
    if (side === "yours") practice.name = playerName;
    startBattle(false, practice);
  };
  $("#watch-shared-replay").onclick = () => {
    if (screen === "lobby")
      watchPreviewReplay(
        record,
        $("#watch-shared-replay"),
        "Back to shared replay",
        playerName,
      );
  };
  document
    .querySelectorAll<HTMLButtonElement>("[data-shared-card]")
    .forEach((button) => {
      button.onclick = () =>
        showCard(
          button.dataset.sharedCard as CardId,
          returnToModal(button),
          "Back to shared replay",
          recordedCard(record.replay,button.dataset.recordedSide === "opponent" ? "opponent" : "yours",button.dataset.sharedCard as CardId),
        );
    });
}
interface LocalMatchDeckView {
  record?: RecordEntry;
  backToResult?: () => void;
  backToLog?: () => void;
}
function showMatchDetails(index: number, view: LocalMatchDeckView = {}) {
  const record = view.record ?? profile.history[index];
  if (!record) return;
  const decks = recordedDecks(record);
  const editable = screen === "lobby";
  const dailyDay = editable ? recordedDailyDate(record) : undefined;
  const backToResultButton = view.backToResult
    ? '<button class="text-button" id="match-result-back">Back to result</button>'
    : "";
  const actions =
    `<div class="match-details-actions">${backToResultButton}<button class="text-button" id="match-log">Back to battle log</button><button class="primary-button" id="match-replay">${icon("play")} Watch this replay</button></div>`;
  modal(
    "Battle details",
    `<div class="match-details"><div class="recording-scroll"><div class="match-result ${record.winner === "blue" ? "win" : record.winner === "red" ? "loss" : "draw"}"><div><strong>${record.winner === "blue" ? "Victory" : record.winner === "red" ? "Defeat" : "Draw"}</strong><span>vs ${esc(record.opponent ?? "Royal Trainer")}</span></div><b aria-label="Your crowns ${record.crowns[0]}, opponent crowns ${record.crowns[1]}">${record.crowns[0]} ${lobbyIcon("crown")} ${record.crowns[1]}</b></div><p class="match-metadata">${recordModeName(record)} · ${clock(record.replay.duration * STEP)} played<br>${esc(new Date(record.date).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }))}</p>
      ${recordingDecksHTML(record, decks, "match", record.playerName ?? "Your starting eight")}
      ${recordingActionsHTML("match", editable, profile.activeDeck)}
      ${editable ? `<section class="recording-practice">
        ${practiceOptionsHTML()}
        <button class="secondary-button" id="practice-recorded-deck" aria-describedby="practice-recorded-note">${icon("target")} Practice against this deck</button>
        <p class="match-practice-note" id="practice-recorded-note">AI uses the recorded opponent deck against your active deck. No trophies or rewards.</p>
      </section>` : ""}
      ${dailyDay ? dailyRecordButtonHTML(dailyDay) : ""}<div class="replay-export"><button class="secondary-button" id="export-replay-file">${icon("hard-drive-download")} Export replay</button><p>Save this recording to watch in another browser.</p><p class="replay-file-error" role="alert" hidden></p></div></div>${actions}</div>`,
    "match-details",
    true,
  );
  bindDailyRecordButton(dailyDay, "Back to battle details");
  bindDeckTowers($(".recording-scroll"), "Back to battle details");
  bindDeckCodeButtons(decks, "Back to battle details");
  if (view.backToResult) $("#match-result-back").onclick = view.backToResult;
  $("#match-log").onclick = view.backToLog ?? showHistory;
  $("#match-replay").onclick = () =>
    watchPreviewReplay(record, $("#match-replay"), "Back to battle details");
  $("#export-replay-file").onclick = () => {
    const error = $(".replay-file-error");
    error.hidden = true;
    try {
      const text = exportReplayFile(record, profile.name);
      downloadJson(
        text,
        replayFileName(record),
      );
    } catch (cause) {
      error.textContent =
        cause instanceof Error ? cause.message : "Couldn’t export this replay.";
      error.hidden = false;
    }
  };
  document
    .querySelectorAll<HTMLButtonElement>("[data-match-card]")
    .forEach((button) => {
      button.onclick = () =>
        showCard(button.dataset.matchCard as CardId, returnToModal(button), undefined,
          recordedCard(record.replay,button.dataset.recordedSide === "opponent" ? "opponent" : "yours",button.dataset.matchCard as CardId));
    });
  if (!editable) return;
  document
    .querySelectorAll<HTMLButtonElement>("[data-try-match-deck]")
    .forEach((button) => {
      button.onclick = () => {
        const side = button.dataset.tryMatchDeck as "yours" | "opponent";
        tryPracticeDeck(
          {
            name:
              side === "yours"
                ? (record.playerName ?? profile.name)
                : (record.opponent ?? "Royal Trainer"),
            style: "Recorded deck",
            deck: decks[side],
            recordedEvolution: recordedEvolution(record.replay, side),
            category: "Recorded deck",
          },
          button,
          "Back to battle details",
        );
      };
    });
  bindPracticeOptions();
  $("#practice-recorded-deck").onclick = () => {
    if (screen === "lobby")
      startBattle(false, recordedPractice(record, practiceMode));
  };
  bindRecordingActions("match", decks);
}
function showRewardChances(back: () => void) {
  const current = arenaAt(profile.trophies).number;
  const cursor = profile.chestCursor ?? (profile.rankedWins ?? profile.wins) % cycleLength;
  modal(
    "Reward Drop Chances",
    `<div class="reward-guide">
      <label class="practice-choice" for="reward-arena">Victory chests
        <span><select id="reward-arena">${arenas.map(a =>
          `<option value="${a.number}" ${a.number === current ? "selected" : ""}>Arena ${a.number} · ${esc(a.name)}</option>`).join("")}
        </select>${icon("chevron-down")}</span>
      </label>
      <div class="reward-scroll" tabindex="0" role="region" aria-label="Victory chest rewards">
        <p>Ranked wins follow a fixed cycle of ${cycleLength} chests. ${profile.chests.length === CHEST_SLOTS
          ? "Your slots are full. Open a chest to advance on your next win."
          : "The cycle pauses when all slots are full."}</p>
        <div id="reward-list"></div>
      </div>
      <button class="secondary-button" id="reward-back" data-dismiss-back>Back to settings</button>
    </div>`,
    "reward-chances",
  );
  const select = $<HTMLSelectElement>("#reward-arena");
  const range = (low: number, high: number) => low === high ? low : `${low}–${high}`;
  const render = () => {
    const arena = Number(select.value);
    const rows = victoryCycle(arena, cursor);
    const chances = towerChances(arena);
    const rates = victoryCardInfo("wooden", arena)?.rates;
    $("#reward-list").innerHTML = `<div class="reward-cycle">${rows.map(({name, gold, seconds, count, distance}) =>
      `<section data-reward-chest="${name}">
        <img src="${import.meta.env.BASE_URL}assets/chests/${chestArt(name)}.png" alt="">
        <div>
          <h3>${chestTitle(name)}</h3>
          <p>${range(...gold)} gold${name === "tower" ? "" : " · " + victoryCardInfo(name, arena)!.count + " cards"} · ${seconds ? seconds / 3600 + "h" : "Instant"}</p>
          <p>${count} per cycle · ${distance ? "Chest #" + (distance + 1) : "<strong>Next chest</strong>"}</p>
        </div>
      </section>`).join("")}</div>
      <h3>Tower Troop Chest</h3>
      <p>One troop per chest. The arena where you earn it determines the chances and number of cards.</p>
      ${chances.map(({id, min, max, percent}) =>
        `<button class="reward-tower" aria-haspopup="dialog" data-reward-tower="${id}">
          <img src="${import.meta.env.BASE_URL}assets/ui/cards/portrait-tower-${id}.webp" alt="">
          <span>${towers[id].name}<small>${range(min, max)} ${max === 1 ? "card" : "cards"}</small></span>
          <strong>${Number(percent.toFixed(2))}%</strong>${icon("arrow-right")}
        </button>`).join("")}
      <h3>Wild Cards</h3>
      <p>${rates ? `Wooden and Silver Chests can replace each stack with Wild Cards of the same rarity. Chances per eligible stack are ${Object.entries(rates).filter(([,rate]) => rate > 0).map(([rarity,rate]) => rarity + " " + rate / 100 + "%").join(", ")}.` : "Victory chests in this arena do not roll Wild Cards."}</p>
      <p>Max-level card copies convert to Crystals.</p>`;
    const scroll = $(".reward-scroll");
    scroll.scrollTop = 0;
    for (const row of scroll.querySelectorAll<HTMLButtonElement>("[data-reward-tower]")) {
      const id = row.dataset.rewardTower as TowerTroop;
      row.onclick = () => {
        const chance = chances.find(t => t.id === id)!;
        const odds = `<div class="received-balance"><strong>Arena ${arena} · ${Number(chance.percent.toFixed(2))}%</strong>
          <span>${range(chance.min, chance.max)} ${chance.max === 1 ? "card" : "cards"}</span></div>`;
        showRewardDetail(towers[id].name, towerPortrait(id), odds + towerRewardStats(id),
          returnToModal(row, scroll), "Back to chances");
      };
    }
  };
  select.onchange = render;
  $("#reward-back").onclick = back;
  render();
}

const audioChannels = ["sound", "music"] as const;
type MixerLevels = Record<typeof audioChannels[number], number>;

function showAudioSettings(
  levels: MixerLevels,
  remembered: MixerLevels,
  apply: (levels: MixerLevels, remembered: MixerLevels) => void,
  back: () => void,
) {
  modal(
    "Audio Settings",
    `<div class="volume-settings">
      <div class="volume-channels">
        ${audioChannels.map(channel => `
          <div class="volume-channel">
            <div>
              <label for="${channel}-volume">${icon(channel === "sound" ? "volume-2" : "music-2")}${channel === "sound" ? "SFX" : "Music"} Volume</label>
              <output for="${channel}-volume" aria-hidden="true"></output>
              <span class="switch">
                <input type="checkbox" id="${channel}-enabled" aria-label="${channel === "sound" ? "Sound effects" : "Battle music"}"/>
                <span aria-hidden="true"></span>
              </span>
            </div>
            <input type="range" id="${channel}-volume" min="0" max="100" step="1" value="${levels[channel]}"/>
          </div>`).join("")}
      </div>
      <p>Tap Done, then Save settings.</p>
    </div>
    <div class="settings-actions">
      <button id="volume-cancel" class="secondary-button" data-dismiss-back>Cancel</button>
      <button id="volume-done" class="primary-button">Done ${icon("check")}</button>
    </div>`,
    "audio-settings",
  );
  for (const channel of audioChannels) {
    const slider = $<HTMLInputElement>(`#${channel}-volume`);
    const enabled = $<HTMLInputElement>(`#${channel}-enabled`);
    const output = $(`output[for="${slider.id}"]`);
    const update = () => {
      const value = levels[channel] = slider.valueAsNumber;
      enabled.checked = value > 0;
      const text = value ? value + "%" : "Off";
      slider.style.setProperty("--volume", value + "%");
      slider.setAttribute("aria-valuetext", text);
      setText(output, value + "%");
    };
    enabled.onchange = () => {
      slider.valueAsNumber = enabled.checked ? remembered[channel] : 0;
      update();
    };
    slider.oninput = update;
    // Commit at the end of a drag so intermediate ticks near zero do not
    // overwrite the previous volume when the player slides all the way off.
    slider.onchange = () => {
      if (slider.valueAsNumber) remembered[channel] = slider.valueAsNumber;
    };
    update();
  }
  $("#volume-cancel").onclick = back;
  $("#volume-done").onclick = () => {
    apply(levels, remembered);
    back();
  };
}

interface DeviceSettings {
  highFrameRate: boolean;
  haptics: boolean;
}

function showMoreSettings(settings: DeviceSettings, apply: (value: DeviceSettings) => void, back: () => void) {
  const canVibrate = typeof navigator.vibrate === "function";
  modal(
    "More Settings",
    `<div class="device-settings">
      <label class="setting-row">
        <span><span><b>High Frame Rate</b><small id="fps-note">Target 60 FPS instead of 30 in battle. Higher rates can use more battery.</small></span></span>
        <span class="switch"><input id="high-frame-rate" type="checkbox" aria-label="High Frame Rate" aria-describedby="fps-note" ${settings.highFrameRate ? "checked" : ""}/><span></span></span>
      </label>
      <label class="setting-row">
        <span><span><b>Haptic Feedback</b><small id="haptics-note">${canVibrate ? "Vibrate briefly when you play a card by touch." : "This feature is not supported on your device."}</small></span></span>
        <span class="switch"><input id="haptic-feedback" type="checkbox" aria-label="Haptic Feedback" aria-describedby="haptics-note" ${canVibrate && settings.haptics ? "checked" : ""} ${canVibrate ? "" : "disabled"}/><span></span></span>
      </label>
      <p>Choose Save settings to apply changes on this device.</p>
    </div>
    <div class="settings-actions">
      <button id="device-cancel" class="secondary-button" data-dismiss-back>Cancel</button>
      <button id="device-done" class="primary-button">Done ${icon("check")}</button>
    </div>`,
    "more-settings",
  );
  $("#device-cancel").onclick = back;
  $("#device-done").onclick = () => {
    apply({
      highFrameRate: $<HTMLInputElement>("#high-frame-rate").checked,
      haptics: canVibrate ? $<HTMLInputElement>("#haptic-feedback").checked : settings.haptics,
    });
    back();
  };
}

function showSettings(opener: HTMLElement) {
  let deviceDraft = device;
  const recordedReplay = screen === "replay" ? replayRecord : null;
  const recordedName = replayRecordedName ?? profile.name;
  const original = {
    name: profile.name,
    sound: profile.sound,
    music: profile.music,
    soundVolume: profile.soundVolume ?? 100,
    musicVolume: profile.musicVolume ?? 100,
  };
  const volumes = { sound: original.soundVolume, music: original.musicVolume };
  const backups =
    screen === "lobby"
      ? `<button id="settings-rewards" class="secondary-button">View Reward Drop Chances</button><section class="progress-backup" aria-labelledby="backup-heading"><h3 id="backup-heading">Your progress, to go</h3><p>Save your decks, rewards and battle log to a file, or restore a backup from another browser.</p><div class="backup-actions"><button type="button" class="secondary-button" id="export-progress">${icon("hard-drive-download")} Export progress</button><button type="button" class="secondary-button" id="import-progress">Restore backup ${icon("rotate-ccw")}</button></div><input type="file" id="progress-file" accept=".json,application/json" aria-label="Choose progress backup" hidden/><p class="backup-error" role="alert" hidden></p></section>`
      : "";
  const saveNote = storageAvailable
    ? "Progress saves automatically on this browser."
    : screen === "lobby"
      ? "Browser storage is unavailable. Export a backup below to keep your progress."
      : "Browser storage is unavailable. Progress lasts for this session.";
  const audioSetting = (id: "sound" | "music", name: string, label: string, note: string) =>
    `<label class="setting-row audio-setting">
      <span>${icon(id === "sound" ? "volume-2" : "music-2")}<span><b>${label} <span id="${id}-level"></span></b><small id="${id}-setting-note">${note}</small></span></span>
      <span class="switch">
        <input type="checkbox" aria-describedby="${id}-setting-note" id="${id}-setting" aria-label="${name}" ${profile[id] ? "checked" : ""}/>
        <span aria-hidden="true"></span>
      </span>
    </label>`;
  modal(
    "Settings",
    `<form id="settings-form">
      <label class="field-label" for="player-name">PLAYER NAME</label>
      <input class="name-input" id="player-name" maxlength="18" value="${esc(profile.name)}" required/>
      <div class="settings-audio">
        ${audioSetting("sound", "Sound effects", "SFX", "Sound effects")}
        ${audioSetting("music", "Battle music", "Music", "Battle soundtrack")}
      </div>
      <div class="settings-actions">
        <button type="button" class="secondary-button" id="open-audio-settings" aria-haspopup="dialog">Audio Settings</button>
        <button type="button" class="secondary-button" id="open-more-settings" aria-haspopup="dialog">More Settings</button>
      </div>
      <div class="fullscreen-setting">
        <div class="setting-row"><div>${icon("maximize")}<span><b>Fullscreen</b><small>Use the whole screen</small></span></div>
          <button type="button" class="icon-button" id="fullscreen" aria-label="Toggle fullscreen" aria-describedby="fullscreen-error">${icon("expand")}</button>
        </div>
        <p id="fullscreen-error" role="status"></p>
      </div>
      <div class="save-note">${icon(storageAvailable ? "shield-check" : "hard-drive-download")}<span>${saveNote}</span></div>
    </form>
    <div class="settings-footer"><button type="submit" form="settings-form" class="primary-button">Save settings ${icon("check")}</button></div>`,
    "settings",
    false,
    opener,
  );
  const display = displayPreferences();
  if (screen === "lobby") {
    $("#settings-form .save-note").insertAdjacentHTML(
      "beforebegin",
      `
      <details class="display-settings"><summary>Graphics · applies on reload</summary>
        <label class="setting-row"><span><span><b>Smooth edges</b><small id="smooth-edges-note">Turn off to reduce graphics work</small></span></span><span class="switch"><input type="checkbox" aria-describedby="smooth-edges-note" id="smooth-edges" aria-label="Smooth edges" ${display.smooth ? "checked" : ""}/><span></span></span></label>
        <label class="setting-row"><span><span><b>Preload all battle art</b><small id="preload-art-note">Uses more data and memory</small></span></span><span class="switch"><input type="checkbox" aria-describedby="preload-art-note" id="preload-art" aria-label="Preload all battle art" ${display.all ? "checked" : ""}/><span></span></span></label>
      </details>`,
    );
  }
  $("#settings-form").insertAdjacentHTML(
    "afterend",
    `<button class="secondary-button" id="settings-help">${icon("scroll-text")} How to play</button>${screen === "replay" ? `<button class="secondary-button" id="settings-replay-decks">${icon("layers-2")} Inspect replay decks</button><div class="replay-export"><button class="secondary-button" id="settings-export-replay">${icon("hard-drive-download")} Export replay</button><p>Save this recording to watch in another browser.</p><p id="settings-export-replay-error" class="replay-file-error" role="alert" hidden></p></div>${replayFrameControlsHTML()}` : ""}${backups}`,
  );
  if (screen === "lobby")
    offlineUpdates.mountDownload($("#settings-form"));
  const returnToSettings = (opener: HTMLElement) => {
    const restore = returnToModal(opener);
    return () => {
      restore();
      syncFullscreenControl();
    };
  };
  const more = $("#open-more-settings");
  more.onclick = () => showMoreSettings(deviceDraft, draft => { deviceDraft = draft; }, returnToSettings(more));
  const mixer = $("#open-audio-settings");
  const checks = {
    sound: $<HTMLInputElement>("#sound-setting"),
    music: $<HTMLInputElement>("#music-setting"),
  };
  const levelLabels = { sound: $("#sound-level"), music: $("#music-level") };
  const syncAudioLabels = () => {
    for (const channel of audioChannels)
      setText(levelLabels[channel], checks[channel].checked ? volumes[channel] + "%" : "");
  };
  checks.sound.onchange = checks.music.onchange = syncAudioLabels;
  syncAudioLabels();
  mixer.onclick = () => showAudioSettings({
    sound: checks.sound.checked ? volumes.sound : 0,
    music: checks.music.checked ? volumes.music : 0,
  }, { ...volumes }, (levels, remembered) => {
    for (const channel of audioChannels) {
      checks[channel].checked = levels[channel] > 0;
      volumes[channel] = remembered[channel];
    }
    syncAudioLabels();
  }, returnToSettings(mixer));
  $("#settings-help").onclick = () =>
    showHelp(returnToSettings($("#settings-help")));
  const replayDecks = document.querySelector<HTMLElement>("#settings-replay-decks");
  if (replayDecks)
    replayDecks.onclick = () => showReplayDecks(returnToSettings(replayDecks));
  if (recordedReplay) {
    $("#settings-export-replay").onclick = () => {
      const error = $("#settings-export-replay-error");
      error.textContent = "";
      error.hidden = true;
      try {
        downloadJson(
          exportReplayFile(recordedReplay, recordedName),
          replayFileName(recordedReplay),
        );
      } catch (cause) {
        error.textContent = cause instanceof Error ? cause.message : "Couldn’t export this replay.";
        error.hidden = false;
      }
    };
  }
  if (screen === "replay") {
    $("#replay-frame-previous").onclick = () => stepReplayFrame(-1);
    $("#replay-frame-next").onclick = () => stepReplayFrame(1);
  }
  if (backups) {
    const rewards = $("#settings-rewards");
    rewards.onclick = () => showRewardChances(returnToSettings(rewards));
    const error = $(".backup-error");
    $("#export-progress").onclick = () => {
      error.hidden = true;
      try {
        downloadJson(
          exportProgress(profile),
          exportFileName("progress", new Date(), profile.name),
        );
      } catch (cause) {
        error.textContent = cause instanceof Error ? cause.message : "Couldn’t export this backup.";
        error.hidden = false;
      }
    };
    const input = $<HTMLInputElement>("#progress-file");
    const restore = $<HTMLButtonElement>("#import-progress");
    restore.onclick = () => {
      input.value = "";
      input.click();
    };
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      error.hidden = true;
      restore.disabled = true;
      try {
        if (file.size > MAX_BACKUP_BYTES)
          throw new Error("Choose a progress backup smaller than 2 MB.");
        const imported = importProgress(await file.text());
        if (document.querySelector("#progress-file") !== input) return;
        input.value = "";
        showProgressRestore(imported, returnToSettings(restore));
      } catch (cause) {
        if (document.querySelector("#progress-file") !== input) return;
        error.textContent =
          cause instanceof Error
            ? cause.message
            : "Couldn’t read this backup. Try another file.";
        error.hidden = false;
      } finally {
        restore.disabled = false;
      }
    };
  }
  $("#settings-form").onsubmit = (e) => {
    e.preventDefault();
    if (screen === "lobby") {
      const all = $<HTMLInputElement>("#preload-art").checked;
      const smooth = $<HTMLInputElement>("#smooth-edges").checked;
      try {
        if (display.all !== all)
          localStorage.setItem(artworkKey, all ? "all" : "stream");
        if (display.smooth !== smooth)
          localStorage.setItem(edgesKey, smooth ? "on" : "off");
      } catch {
        toast(
          "Browser storage is unavailable. Graphics settings could not be saved.",
        );
        return;
      }
    }
    let deviceSaved = true;
    if (deviceDraft.highFrameRate !== device.highFrameRate || deviceDraft.haptics !== device.haptics) {
      try {
        localStorage.setItem(deviceKey, JSON.stringify(deviceDraft));
      } catch {
        deviceSaved = false;
      }
      if (deviceDraft.highFrameRate !== device.highFrameRate) {
        arena.setHighFrameRate(deviceDraft.highFrameRate);
        fpsFrames = 0;
        lastFpsTime = performance.now();
      }
      device = deviceDraft;
    }
    applySettingsDraft(
      profile,
      original,
      {
        name: $<HTMLInputElement>("#player-name").value,
        sound: checks.sound.checked,
        music: checks.music.checked,
        soundVolume: volumes.sound,
        musicVolume: volumes.music,
      },
      readProfileUpdate(profile),
    );
    const soundWasEnabled = audio.enabled;
    applyProfilePreferences();
    audio.unlock();
    if (!soundWasEnabled && screen !== "lobby") preloadBattleEffects();
    if (
      graphicsAvailable &&
      screen !== "lobby" &&
      !paused &&
      !battle.winner &&
      replayTimeline?.pendingTick === undefined
    )
      audio.startMusic(battle.time);
    if (!profile.music) audio.stopMusic();
    saveProfile(profile);
    refreshProfile();
    closeModal();
    toast(
      !storageAvailable
        ? "Settings applied for this session. Browser storage is unavailable."
        : deviceSaved ? "Settings saved." : "Device preferences apply for this session only.",
    );
  };
  const fullscreen = $<HTMLButtonElement>("#fullscreen");
  const fullscreenError = $("#fullscreen-error");
  fullscreen.onclick = async () => {
    if (fullscreenPending) return;
    fullscreen.focus({ preventScroll: true });
    setText(fullscreenError, "");
    fullscreenPending = true;
    syncFullscreenControl();
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setText(fullscreenError, "Fullscreen is unavailable in this browser.");
    } finally {
      fullscreenPending = false;
      syncFullscreenControl();
      if (fullscreen.isConnected && document.activeElement === document.body)
        fullscreen.focus({ preventScroll: true });
      if (fullscreenError.textContent && document.activeElement === fullscreen)
        fullscreenError.parentElement?.scrollIntoView({
          block: "nearest",
          inline: "nearest",
        });
    }
  };
  syncFullscreenControl();
}
function syncFullscreenControl() {
  const button = document.querySelector<HTMLButtonElement>("#fullscreen");
  if (!button) return;
  const active = !!document.fullscreenElement;
  setAttribute(button, "aria-pressed", String(active));
  setAttribute(button, "aria-busy", String(fullscreenPending));
  setAttribute(button, "title", active ? "Exit fullscreen" : "Enter fullscreen");
  button.disabled = fullscreenPending;
}
document.addEventListener("fullscreenchange", syncFullscreenControl);
function showProgressRestore(imported: Profile, back: () => void) {
  modal(
    "Restore your kingdom?",
    `<div class="restore-progress"><p>This replaces the progress saved in this browser.</p><h3>${esc(imported.name)}</h3><dl><div><dt>Trophies</dt><dd>${fmt(imported.trophies)}</dd></div><div><dt>Gold</dt><dd>${fmt(imported.gold)}</dd></div><div><dt>Saved replays</dt><dd>${imported.history.length}</dd></div></dl><button class="primary-button" id="confirm-restore">Restore progress ${icon("check")}</button><button class="text-button" id="cancel-restore">Keep current progress</button></div>`,
    "restore-progress",
  );
  $("#cancel-restore").onclick = back;
  $("#confirm-restore").onclick = () => {
    network.leave();
    Object.assign(profile, imported);
    applyProfilePreferences();
    audio.stopMusic();
    saveProfile(profile);
    closeModal();
    lobby();
    toast(
      storageAvailable
        ? "Progress restored."
        : "Progress restored for this session. Browser storage is unavailable.",
    );
  };
}
function toggleSoundEffects() {
  saveSoundPreference(profile, !profile.sound);
  applyProfilePreferences();
  audio.unlock();
  if (screen !== "lobby") preloadBattleEffects();
  refreshProfile();
  audio.play("button_click_02");
}
function refreshSound() {
  document.querySelectorAll<HTMLElement>(".sound-toggle,#battle-sound-button").forEach((button) => {
    const label = profile.sound ? "Mute sound effects" : "Enable sound effects";
    const name = profile.sound ? "volume-2" : "volume-x";
    if (button.firstElementChild?.getAttribute("data-lucide") !== name)
      button.innerHTML = icon(name);
    setAttribute(button, "aria-label", label);
    setAttribute(button, "title", `${label} (M)`);
  });
}

function showHelp(
  back?: () => void,
  backLabel = "Back to settings",
  opener?: HTMLElement,
) {
  const replay = screen === "replay";
  const steps = replay
    ? `<div class="help-steps"><div><b>1</b><span><h3>Find the moment.</h3><p>Drag the timeline or use the ten-second skip buttons. Open Plays to jump to a recorded card play. Seeking keeps your speed and paused state.</p></span></div><div><b>2</b><span><h3>See either side.</h3><p>Use View opponent side beside Battle settings to switch the arena, hand, elixir and names. The bar under the far player’s name shows their elixir. View recorded player side switches back.</p></span></div><div><b>3</b><span><h3>Read the hand.</h3><p>Tap a hand card or press 1–4 to inspect its level-11 stats. Reading a card pauses playback. Back to replay restores the previous playback state, speed and viewing side.</p></span></div><div><b>4</b><span><h3>Study the timing.</h3><p>Use the speed and pause controls to review a push. Restart replay begins again with the chosen speed and viewing side.</p></span></div></div>`
    : `<div class="help-steps"><div><b>1</b><span><h3>Pick your eight.</h3><p>Your deck has eight unique cards. You start with four cards. Mirror and Elixir Collector always start in the queue. Play a card to draw the next one.</p></span></div><div><b>2</b><span><h3>Make your move.</h3><p>Tap a card, then a valid position, or drag it into the arena. Deploy troops on your half. Most spells can target either side. Miner can tunnel across the river, and The Log starts on your side. Taking a Princess Tower opens that lane for deployment.</p></span></div><div><b>3</b><span><h3>Protect your kingdom.</h3><p>Troops fight automatically. Use tanks to soak up damage, ranged support to back them up, and spells to clear swarms. After deploying a Champion, tap the portrait beside the battle controls to spend elixir on its ability.</p></span></div><div><b>4</b><span><h3>Take the crown.</h3><p>Destroy more towers in three minutes. A tie adds two minutes of sudden death. If crowns are still tied, the side with the weakest surviving tower loses. Equal health means a draw. Destroying the King Tower wins instantly.</p></span></div></div>`;
  const shortcuts = replay
    ? `<div class="keyboard-help"><span><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><kbd>4</kbd> Inspect hand card</span><span><kbd>←</kbd><kbd>→</kbd> Skip ten seconds</span><span><kbd>Shift</kbd><kbd>←</kbd><kbd>→</kbd> Skip one second</span><span><kbd>Home</kbd><kbd>End</kbd> Start / end</span><span><kbd>[</kbd><kbd>]</kbd> Previous / next play</span><span><kbd>,</kbd><kbd>.</kbd> Previous / next frame · pauses</span><span><kbd>−</kbd><kbd>+</kbd> Slower / faster</span><span><kbd>M</kbd> Sound effects</span><span><kbd>?</kbd> Controls</span><span><kbd>Space</kbd> Pause / resume / restart</span><span><kbd>Esc</kbd> Close dialog / pause</span></div>`
    : `<div class="keyboard-help"><span><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><kbd>4</kbd> Select card</span><span><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> Aim · Shift for larger steps</span><span><kbd>Enter</kbd> Deploy</span><span><kbd>Esc</kbd> Cancel / pause</span><span><kbd>M</kbd> Sound effects</span><span><kbd>?</kbd> Controls</span><span><kbd>Space</kbd> Pause</span></div>`;
  modal(
    replay ? "Replay controls" : "Your first crown starts here.",
    `${steps}${shortcuts}${replay ? '<p class="room-note">Focus the arena to use these shortcuts. On the timeline, arrow keys step one frame without changing playback state.</p>' : ""}<button class="primary-button" id="help-done">${back ? `${esc(backLabel)} ${icon("arrow-right")}` : `Ready for the arena ${icon("swords")}`}</button>`,
    "help",
    false,
    opener,
  );
  $("#help-done").onclick = back ?? closeModal;
}

const livingActorIds = new Set<number>();
function preloadBattleEffects() {
  if (!audio.enabled || frameSuspended || document.hidden) return;
  const mode = screen === "replay" ? "replay" : multiplayer ? "peer" : "match";
  audio.preloadEffects(matchAudioFiles(battle, mode));
}
function updateCombatAudio() {
  if (!combatAudio.hasPending) return;
  const entities = battle.entities;
  livingActorIds.clear();
  for (let i = 0; i < entities.length; i++) {
    const entity = entities[i];
    if (entity.hp > 0) livingActorIds.add(entity.id);
  }
  combatAudio.update(
    battle.time,
    !graphicsAvailable || paused || (multiplayer && !!network.room?.paused),
    livingActorIds,
  );
}
function processEvents() {
  if (!graphicsAvailable) {
    eventCursor = battle.events.at(-1)?.id ?? eventCursor;
    combatAudio.skip(battle.audioEvents);
    deathAudio.reset();
    return;
  }
  combatAudio.consume(battle.audioEvents, battle.seed, battle.time, battle.rulesVersion);
  const events = battle.events;
  const len = events.length;
  if (len === 0 || events[len - 1].id <= eventCursor) return;
  let start = len - 1;
  while (start > 0 && events[start - 1].id > eventCursor) start--;
  let crown = 0;
  for (let i = start; i < len; i++) {
    const ev = events[i];
    eventCursor = ev.id;
    deathAudio.queue(ev, battle.seed, battle.time, battle.nativeTowerLayout, battle.rulesVersion);
    if (ev.team === "blue" && ev.elixirCost !== undefined)
      elixir.spend(ev.elixirCost, ev.time, battle.players.blue.elixir);
    // Coalesced peer updates can contain several tower deaths. The ending
    // plays its own cue when the newly earned crowns appear on the board.
    if (ev.type === "crown" && !battle.winner && battle.time - ev.time <= 0.5)
      crown = Math.max(crown, battle.players[ev.team].crowns);
    if (ev.type === "finish") {
      deathAudio.reset();
      combatAudio.skip(battle.audioEvents);
    }
    if (ev.type === "finish" && screen === "replay") {
      audio.stopEffects();
      announcements.cue("Gameend Horn");
    }
  }
  if (crown) playCrown(crown);
}

try {
  arena = new Arena($("#arena-canvas"), {
    stream: !startupDisplay.all,
    antialias: startupDisplay.smooth,
  });
  arena.setHighFrameRate(device.highFrameRate);
  arena.onFrameRequested = wakeFrame;
  arena.crownTarget = (team) => {
    const target =
      matchHud.target(team) ?? $(`#${team}-crowns`).getBoundingClientRect();
    if (!target.width) return null;
    const host = arena.host.getBoundingClientRect();
    return {
      x: target.left + target.width / 2 - host.left,
      y: target.top + target.height / 2 - host.top,
    };
  };
  arena.onContextLost = () => {
    graphicsAvailable = false;
    if (screen === "replay") cancelReplaySeeks();
    network.setGameplayAvailable(false);
    cancelPointer();
    selected = -1;
    resetDeploymentHints();
    accumulator = 0;
    audio.stopMusic();
    audio.stopEffects();
    emotes.suspend();
    if (!multiplayer && screen !== "lobby" && !paused) togglePause();
    syncGraphicsStatus();
    updateBattleUI(true);
    wakeFrame();
  };
  arena.onContextRestored = () => {
    graphicsAvailable = true;
    accumulator = 0;
    syncGraphicsStatus();
    if (modalKey === "room") showMultiplayer();
    updateBattleUI(true);
    if (!document.hidden && screen === "battle" && !paused && !battle.winner)
      audio.startMusic(battle.time);
    toast("Arena graphics restored.");
    // Do not turn time spent rebuilding graphics into catch-up simulation.
    frameTime = performance.now();
    lastRenderTime = lastFpsTime = frameTime;
    renderPacer.reset(frameTime);
    fpsFrames = 0;
    network.setGameplayAvailable(true);
  };
  arena.onCharge = (burst) => {
    if (
      !graphicsAvailable ||
      screen === "lobby" ||
      paused ||
      (multiplayer && network.room?.paused) ||
      battle.winner
    )
      return;
    combatAudio.queueCharge(
      burst.seed,
      burst.team,
      battle.time - burst.age,
      burst.age,
      burst.effect === "charge:dark-prince"
        ? "dark-prince"
        : burst.effect === "charge:battle-ram"
          ? "battle-ram"
          : "prince",
    );
    // A slow render may advance match time before the next frame. Flush the
    // newly observed cue with its visible charge animation now.
    updateCombatAudio();
  };
} catch (error) {
  $("#app").innerHTML =
    `<div id="startup" class="webgl-error" role="alert">${icon("monitor-x")}<h2>We need a little graphics power.</h2><p>Enable hardware acceleration or open this game in a browser with WebGL support.</p><button type="button">Try again</button></div>`;
  const retry = $("#startup button");
  retry.onclick = () => location.reload();
  retry.focus();
  throw error;
}
arena.renderer.domElement.addEventListener("blur", () => {
  clearKeyboardAim();
  refreshPlacement();
});
arena.host.addEventListener("pointermove", (e) => {
  // The document listener projects drag coordinates, including over the arena.
  if (!e.isPrimary || pointerDown || emotes.pickerOpen || selected < 0 ||
      screen !== "battle" || paused || battle.winner || !graphicsAvailable) return;
  if (keyboardAiming) clearKeyboardAim();
  hover = arena.point(e.clientX, e.clientY);
  refreshPlacement();
});
arena.host.addEventListener("pointerleave", (event) => {
  // Touch leaves after every tap; retain a rejected placement and its reason.
  if (event.pointerType === "touch" && selected >= 0) return;
  if (!dragging && !keyboardAiming) {
    hover = null;
    refreshPlacement();
  }
});
arena.host.addEventListener("pointerdown", (e) => {
  if (!e.isPrimary || e.button !== 0) return;
  // The document handler dismisses the picker after this event bubbles.
  // Its dismissal tap must never also spend the selected card.
  if (screen !== "battle" || selected < 0 || paused || pointerDown || emotes.pickerOpen) return;
  clearKeyboardAim();
  const p = arena.point(e.clientX, e.clientY);
  if (p) deploy(p, e.pointerType === "touch");
});
function dragTarget(e: PointerEvent) {
  const point = arena.point(e.clientX, e.clientY, true);
  return point && point.x >= 0 && point.x <= 18 && point.y >= 0 && point.y <= 32 ? point : null;
}
document.addEventListener("pointermove", (e) => {
  if (!pointerDown || e.pointerId !== activePointerId) return;
  if (
    !dragging &&
    Math.hypot(e.clientX - pointerStart.x, e.clientY - pointerStart.y) > 8
  ) {
    dragging = true;
    if (selected !== activeSlot) selectCard(activeSlot);
    const slot = handSlotCache[activeSlot];
    if (!slot || slot.id !== battle.players.blue.hand[activeSlot]) return cancelPointer();
    const version = String(battle.rulesVersion);
    const form = battleForm(slot.id);
    if (dragCardEl.dataset.nativeCard !== slot.id || dragCardEl.dataset.cardVersion !== version ||
        dragCardEl.dataset.cardForm !== form) {
      dragCardEl.innerHTML = cardPicture(slot.id, battle.rulesVersion, "", form);
      dragCardEl.dataset.cardForm = form;
      dragCardEl.dataset.nativeCard = slot.id;
      dragCardEl.dataset.cardVersion = version;
      dragCardEl.dataset.cardVariant = "hand";
      dragCardEl.classList.remove("native-card-ready");
    }
    // Mirror can repeat a different card without changing its own ID.
    setAttribute(dragCardEl, "data-card-cost", String(slot.cost ?? "?"));
    setAttribute(dragCardEl, "data-mirror-card", slot.mirror);
    nativeCards.draw(dragCardEl);
  }
  if (!dragging) return;
  const point = dragTarget(e);
  dragCardEl.classList.toggle("hidden", !!point);
  if (!point) {
    dragCardEl.style.transform =
      `translate(clamp(42px,${e.clientX}px,100vw - 42px),clamp(47px,${e.clientY - 45}px,100dvh - 140px - env(safe-area-inset-bottom, 0px))) translate(-50%,-50%)`;
    // Clear the board preview once when returning to the hand. Further
    // movement over the tray only moves the floating card.
    if (!hover) return;
  }
  hover = point;
  refreshPlacement();
});
document.addEventListener("pointerup", (e) => {
  if (!pointerDown || e.pointerId !== activePointerId) return;
  const wasDragging = dragging;
  pointerDown = false;
  activePointerId = null;
  dragging = false;
  dragCardEl.classList.add("hidden");
  if (wasDragging) {
    const point = dragTarget(e);
    if (point && selected === activeSlot) deploy(point, e.pointerType === "touch");
    else cancelSelection();
  }
});
function cancelPointer() {
  clearKeyboardAim();
  pointerDown = false;
  activePointerId = null;
  dragging = false;
  hover = null;
  dragCardEl.classList.add("hidden");
  arena.showPlacement(null, null);
}
document.addEventListener("pointercancel", (e) => {
  if (e.pointerId === activePointerId) cancelPointer();
});
window.addEventListener("blur", cancelPointer);
$("#battle-button").onclick = () => startBattle();
$("#friend-button").onclick = () => showMultiplayer();
$(".mode-select").onclick = showModes;
const lobbyEditDeckButton = $("#edit-deck");
lobbyEditDeckButton.onclick = () => showDeckBuilder(lobbyEditDeckButton);
const lobbyShareDeckButton = $<HTMLButtonElement>("#share-deck");
lobbyShareDeckButton.onclick = () => {
  if (screen !== "lobby") return;
  showDeckCode(
    [...profile.deck],
    `Battle deck ${profile.activeDeck + 1}`,
    closeModal,
    "Back to arena",
    lobbyShareDeckButton,
  );
};
const helpButton = $("#how-to-play");
helpButton.onclick = () => showHelp(undefined, undefined, helpButton);
document
  .querySelectorAll<HTMLButtonElement>("#arena-settings, [data-settings]")
  .forEach((button) => (button.onclick = () => showSettings(button)));
$(".brand").onclick = (e) => {
  e.preventDefault();
  if (screen === "replay" && battle.winner) leaveReplay(null);
  else if (screen === "lobby" || battle.winner) lobby();
  else toast("Finish or leave your battle to return home.");
};
document.querySelectorAll<HTMLButtonElement>("[data-nav]").forEach(
  (e) =>
    (e.onclick = () => {
      const nav = e.dataset.nav;
      if (screen === "lobby" && nav === "shop") showShop(e);
      if (screen === "lobby" && nav === "upgrades") showInventory("", "", e);
      if (nav === "cards") showDeckBuilder(e);
      if (nav === "history") {
        if (screen === "battle" && !battle.winner) {
          toast("Finish your battle to view replays.");
          return;
        }
        showHistory();
      }
      if (nav === "battle") {
        if (screen === "lobby") {
          closeModal();
          window.scrollTo(0, 0);
        } else if (screen === "replay") leaveReplay(null);
      }
    }),
);
$(".sound-toggle").onclick = toggleSoundEffects;
$("#battle-sound-button").onclick = toggleSoundEffects;
$("#pause-button").onclick = togglePause;
function resetReplayStudy() {
  studyMode = "off";
  studyFrames = null;
  setText(studyNotice, "");
  $("#study-markers").replaceChildren();
}
function refreshReplayStudy(replay: Replay) {
  studyFrames = studyStops(replay, studyMode);
  const choice = studyChoices.find((choice) => choice.id === studyMode)!;
  setText(studyNotice, "");
  setText($("#study-label"), choice.short);
  studyButton.toggleAttribute("data-enabled", !!studyFrames);
  studyButton.title = "Replay study · " + choice.label;
  studyButton.disabled = !replay.actions.some(
    (action) => action.tick + 1 < replay.duration,
  );
  $("#study-markers").innerHTML = studyMarkers(studyFrames, replay.duration);
}
studyButton.onclick = () => {
  if (screen !== "replay" || !replayData) return;
  finishReplayScrub();
  modal(
    "Replay study",
    studyDialog(studyMode),
    "replay-study",
    false,
    studyButton,
  );
  for (const choice of studyChoices) {
    const button = $<HTMLButtonElement>(`[data-study="${choice.id}"]`);
    button.onclick = () => {
      if (!replayData) return;
      studyMode = choice.id;
      refreshReplayStudy(replayData);
      closeModal();
    };
    if (choice.id === studyMode) button.focus();
  }
};
$("#replay-play").onclick = () => {
  if (replayData && replayComplete(battle, replayData) && replayRecord)
    playReplay(
      replayRecord,
      replayRecordedName ?? undefined,
      replayOpponentView,
      speed,
    );
  else togglePause();
};
$("#replay-side").onclick = () => {
  if (screen !== "replay" || !replayRecord || !graphicsAvailable) return;
  const tick = replayTarget();
  const replay = setReplayView(
    replayRecord,
    replayRecordedName ?? profile.name,
    !replayOpponentView,
  );
  if (replayTimeline && tick !== battle.tick) {
    battle = replayTimeline.display(replay.perspective);
    restoreBattlePresentation();
    updateBattleUI(true);
  }
  seekReplay(tick);
};
$("#replay-speed").onclick = () => {
  const next =
    speed === 1
      ? 2
      : speed === 2
        ? 4
        : speed === 4
          ? 0.5
          : speed === 0.5
            ? 0.25
            : 1;
  setReplaySpeed(next);
};
function leaveReplay(returnTo: typeof replayReturn) {
  lobby();
  if (network.room) {
    network.updatePlayer({ name: profile.name, deck: profile.deck });
    showMultiplayer();
  } else returnTo?.restore();
}
$("#replay-exit").onclick = () => leaveReplay(replayReturn);
function replayFrameControlsHTML() {
  const duration = replayData?.duration ?? 0;
  const frame = Math.max(
    0,
    Math.min(duration, Math.floor(replayTarget())),
  );
  return `<section class="replay-frames" aria-labelledby="replay-frame-heading"><h3 id="replay-frame-heading">Frame by frame</h3><p id="replay-frame-note">Frame ${frame} of ${duration}. Each step moves 1/30 second and pauses playback.</p><div><button class="secondary-button" id="replay-frame-previous" aria-describedby="replay-frame-note" ${frame <= 0 || !graphicsAvailable ? "disabled" : ""}>Previous frame</button><button class="secondary-button" id="replay-frame-next" aria-describedby="replay-frame-note" ${frame >= duration || battle.winner || !graphicsAvailable ? "disabled" : ""}>Next frame</button></div></section>`;
}
function stepReplayFrame(direction: -1 | 1) {
  if (screen !== "replay" || !replayData || !graphicsAvailable) return;
  const target = replayTarget() + direction;
  modalPausedBattle = false;
  closeModal();
  paused = true;
  audio.stopMusic();
  seekReplay(target, true);
  arena.renderer.domElement.focus({ preventScroll: true });
}
function seekReplayPlay(play: ReplayPlay) {
  seekReplay(play.targetTick);
  ($("#replay-plays") as HTMLSelectElement).value = String(play.tick);
}
$("#replay-plays").addEventListener("change", () => {
  if (screen !== "replay") return;
  const value = ($("#replay-plays") as HTMLSelectElement).value;
  if (value === "") return;
  const play = replayPlays.find((play) => play.tick === Number(value));
  if (play) seekReplayPlay(play);
});
// Reopening permits selecting the same play again after playback moves on.
for (const type of ["pointerdown", "focus"])
  $("#replay-plays").addEventListener(type, () => {
    ($("#replay-plays") as HTMLSelectElement).value = "";
  });
// Keep playback shortcuts out of the native picker and make arrow selection
// consistent where the browser's native select popup is not scriptable.
$("#replay-plays").addEventListener("keydown", (event) => {
  event.stopPropagation();
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  const picker = event.currentTarget as HTMLSelectElement;
  const next = Math.max(
    0,
    Math.min(
      picker.options.length - 1,
      picker.selectedIndex + (event.key === "ArrowDown" ? 1 : -1),
    ),
  );
  if (next === picker.selectedIndex) return;
  event.preventDefault();
  picker.selectedIndex = next;
  picker.dispatchEvent(new Event("change", { bubbles: true }));
});
function prepareReplay(timeline: ReplayTimeline) {
  timeline.prepare(() => replayTimeline === timeline && !document.hidden);
}
function replayTarget() {
  return replaySeeks.target ?? replayTimeline?.pendingTick ?? battle.tick;
}
function syncReplayProgress() {
  if (!replayData) return;
  const target = replayTarget();
  const elapsed = clock(target * STEP);
  const duration = clock(replayData.duration * STEP);
  const complete = target === battle.tick && replayComplete(battle, replayData);
  setText(replayClockEl, `${elapsed} / ${duration}`);
  setAttribute(
    replaySeek,
    "aria-valuetext",
    `${elapsed} of ${duration}${complete ? ", replay complete" : ""}`,
  );
  const progress = complete ? 1 : target / Math.max(1, replayData.duration);
  const percent = progress * 100;
  if (replaySeek.valueAsNumber !== percent) replaySeek.valueAsNumber = percent;
  if (paintedReplayProgress !== progress) {
    paintedReplayProgress = progress;
    replayTimelineEl.style.setProperty("--replay-progress", String(progress));
  }
}
function showReplayJump(target?: number) {
  if (target === undefined) {
    if (cancelSeekButton.hidden) return;
    if (document.activeElement === cancelSeekButton)
      replaySeek.focus({ preventScroll: true });
    cancelSeekButton.hidden = true;
    frameTime = performance.now();
    replaySeek.removeAttribute("aria-busy");
    return;
  }
  setText($("#seek-status"), "Seeking " + clock(target * STEP));
  cancelSeekButton.hidden = false;
  setAttribute(replaySeek, "aria-busy", "true");
  syncReplayProgress();
}
function seekReplay(targetTick: number, announceFrame = false) {
  if (screen !== "replay" || !replayData || !replayTimeline) return;
  const timeline = replayTimeline;
  setText(replayFrameFeedbackEl, "");
  replaySeeks.cancel();
  audio.stopEffects();
  timeline.requestSeek(targetTick, () => {
    if (timeline !== replayTimeline || !replayData) return;
    showReplayJump();
    setText(studyNotice, "");
    resetEnding();
    announcements.reset();
    intro.skip();
    battle = timeline.display(replayData.perspective);
    restoreBattlePresentation(timeline.steps(replayData.perspective));
    updateBattleUI(true);
    if (announceFrame && paused)
      setText(
        replayFrameFeedbackEl,
        `Paused at frame ${battle.tick} of ${replayData.duration}.`,
      );
    if (graphicsAvailable && !paused && !battle.winner)
      audio.startMusic(battle.time);
    if (battle.winner) startEnding(true);
    prepareReplay(timeline);
  });
  if (timeline.pendingTick !== undefined) {
    audio.stopMusic();
    showReplayJump(timeline.pendingTick);
  }
}
function cancelReplaySeeks() {
  replayScrubPointer = null;
  replaySeeks.cancel();
  replayTimeline?.cancelSeek();
  showReplayJump();
}
function cancelReplayJump() {
  cancelReplaySeeks();
  syncReplayProgress();
  if (replayTimeline) prepareReplay(replayTimeline);
  if (graphicsAvailable && !paused && !battle.winner)
    audio.startMusic(battle.time);
  wakeFrame();
}
cancelSeekButton.onclick = cancelReplayJump;
function finishReplayScrub() {
  replayScrubPointer = null;
  replaySeeks.flush();
}
$("#replay-back").onclick = () =>
  seekReplay(replayTarget() - 10 / STEP);
$("#replay-forward").onclick = () =>
  seekReplay(replayTarget() + 10 / STEP);
replaySeek.addEventListener("pointerdown", (event) => {
  if (screen === "replay") replayScrubPointer = event.pointerId;
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
  window.addEventListener(type, (event) => {
    if ((event as PointerEvent).pointerId === replayScrubPointer)
      finishReplayScrub();
  });
replaySeek.addEventListener("change", () => replaySeeks.flush());
replaySeek.addEventListener("keydown", (event) => {
  if (
    screen !== "replay" ||
    !replayData?.duration ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey
  )
    return;
  const direction =
    event.key === "ArrowRight" || event.key === "ArrowUp"
      ? 1
      : event.key === "ArrowLeft" || event.key === "ArrowDown"
        ? -1
        : 0;
  if (!direction) return;
  // Use whole simulation ticks for fine movement instead of range percentages.
  event.preventDefault();
  const current = Math.floor(replayTarget());
  if (
    direction > 0 &&
    current === battle.tick &&
    replayComplete(battle, replayData)
  ) return;
  const target = Math.max(
    0,
    Math.min(replayData.duration, current + direction),
  );
  if (target === current) return;
  seekReplay(target, true);
});
replaySeek.addEventListener("input", () => {
  if (screen !== "replay" || !replayData) return;
  const target = replaySliderTick(replaySeek.valueAsNumber, replayData.duration);
  if (replayScrubPointer !== null) {
    replayTimeline?.cancelSeek();
    replaySeeks.request(target);
  } else seekReplay(target);
});
const aboutButton = $("#about-button");
aboutButton.onclick = () =>
  modal(
    "Made for the love of the game.",
    `<div class="about-content"><span class="about-crown">${icon("crown")}</span><p>An independent browser fan project. Built with TypeScript and Three.js, with local saves and a deterministic battle simulation.</p><p>This project is not affiliated with, endorsed, sponsored, or specifically approved by Supercell. Clash Royale artwork, audio, and trademarks belong to Supercell.</p><p>Card art, renders, and audio sourced from</p><a href="https://github.com/RoyaleAPI/cr-api-assets" target="_blank" rel="noreferrer">RoyaleAPI's asset collection</a><p>Original troop and building animations, projectile effects and scenery are reconstructed from archived game assets. Surrounding 3D geometry, particles and fallback models were created for this project.</p><small>${CARDS.length} curated cards · Classic rules · Level 11 standard · AI battles<br>Not a live balance replica. Direct browser-to-browser friendly battles over Wi-Fi or compatible remote networks. No official game account connection.</small></div>`,
    "about",
    false,
    aboutButton,
  );
document.addEventListener("keydown", (e) => {
  // Escape, Tab and Enter belong to the input method while it composes a word.
  // Safari reports only the key code for the press that ends a composition.
  if (e.isComposing || e.keyCode === 229) return;
  if (
    !e.defaultPrevented &&
    !e.altKey &&
    (e.ctrlKey || e.metaKey) &&
    modalKey === "deck" &&
    screen === "lobby" &&
    !(e.target as HTMLElement).closest(
      "input,textarea,select,[contenteditable]:not([contenteditable=false])",
    ) &&
    (e.key.toLowerCase() === "z" ||
      (e.ctrlKey && !e.metaKey && e.key.toLowerCase() === "y"))
  ) {
    e.preventDefault();
    if (!e.repeat)
      restoreDeckEdit(
        e.shiftKey || e.key.toLowerCase() === "y" ? "redo" : "undo",
        true,
      );
    return;
  }
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  // Holding Escape must not cancel a card or close a dialog and then pause.
  if (e.key === "Escape" && e.repeat) {
    e.preventDefault();
    return;
  }
  if (pointerDown) {
    if (e.key === "Escape") {
      e.preventDefault();
      cancelSelection();
    }
    return;
  }
  if (e.key === "Escape" && modalKey) {
    e.preventDefault();
    dismissModal();
    return;
  }
  if (e.key === "Escape" && !cancelSeekButton.hidden) {
    e.preventDefault();
    cancelReplayJump();
    return;
  }
  if (!modalKey && (e.target as HTMLElement).matches("input,textarea,select"))
    return;
  if (e.key === "Escape") {
    if (modalKey) {
      closeModal();
      return;
    }
    if (selected >= 0) {
      e.preventDefault();
      cancelSelection();
      return;
    }
    togglePause();
  }
  if (modalKey) {
    if (
      modalKey === "pause" &&
      e.code === "Space" &&
      (e.repeat ||
        !(e.target as HTMLElement).closest(
          "button,a[href],input,textarea,select",
        ))
    ) {
      e.preventDefault();
      if (!e.repeat) closeModal();
      return;
    }
    if (e.key === "Tab") {
      const focusables = Array.from(
        document.querySelectorAll<HTMLElement>(
          ".modal button:not(:disabled),.modal input:not(:disabled),.modal select:not(:disabled),.modal textarea:not(:disabled),.modal a[href],.modal summary,.modal [tabindex='0']:not(:disabled)",
        ),
      ).filter(
        (element) =>
          element.tabIndex >= 0 && displayed(element),
      );
      const current = focusables.indexOf(document.activeElement as HTMLElement);
      const next =
        current < 0
          ? e.shiftKey
            ? focusables.length - 1
            : 0
          : (current + (e.shiftKey ? -1 : 1) + focusables.length) %
            focusables.length;
      focusables[next]?.focus();
      e.preventDefault();
    }
    return;
  }
  if (
    e.key.toLowerCase() === "m" &&
    ((e.target as HTMLElement).closest(".sound-toggle,#battle-sound-button") ||
      !(e.target as HTMLElement).closest(
        "button,a[href],input,textarea,select,[contenteditable]:not([contenteditable=false])",
      ))
  ) {
    e.preventDefault();
    if (!e.repeat) toggleSoundEffects();
    return;
  }
  if (
    e.key === "?" &&
    !(e.target as HTMLElement).closest(
      "input,textarea,select,[contenteditable]:not([contenteditable=false])",
    )
  ) {
    e.preventDefault();
    if (!e.repeat)
      showHelp(
        closeModal,
        screen === "replay" ? "Back to replay" : screen === "battle" ? "Back to battle" : "Back to arena",
      );
    return;
  }
  if (
    screen === "replay" &&
    ["-", "=", "+"].includes(e.key) &&
    ((e.target as HTMLElement).closest("#replay-speed") ||
      !(e.target as HTMLElement).closest(
        "button,a[href],input,textarea,select,[contenteditable]:not([contenteditable=false])",
      ))
  ) {
    e.preventDefault();
    if (!e.repeat) {
      const rates = [0.25, 0.5, 1, 2, 4];
      const index = rates.indexOf(speed) + (e.key === "-" ? -1 : 1);
      setReplaySpeed(rates[Math.max(0, Math.min(rates.length - 1, index))]);
    }
    return;
  }
  if (
    screen === "replay" &&
    replayData &&
    !(e.target as HTMLElement).closest(
      "button,a[href],input,textarea,select,[contenteditable]:not([contenteditable=false])",
    ) &&
    ["ArrowLeft", "ArrowRight", "Home", "End", "[", "]", ",", "."].includes(e.key)
  ) {
    e.preventDefault();
    if (e.key === "," || e.key === ".") {
      if (!e.repeat) stepReplayFrame(e.key === "," ? -1 : 1);
      return;
    }
    if (e.key === "[" || e.key === "]") {
      const play =
        !e.repeat &&
        adjacentReplayPlay(
          replayPlays,
          replayTarget(),
          e.key === "[" ? -1 : 1,
        );
      if (play) seekReplayPlay(play);
      return;
    }
    if (!e.repeat)
      seekReplay(
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? replayData.duration
            : (replayTarget()) +
              ((e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 1 : 10)) / STEP,
      );
    return;
  }
  // French keyboards type symbols on the unshifted number row.
  const digit = /^[1-4]$/.test(e.key) ? e.key
    : e.shiftKey ? undefined : /^Digit([1-4])$/.exec(e.code)?.[1];
  if (digit) {
    if (!e.repeat) {
      const slot = Number(digit) - 1;
      if (screen === "replay") inspectReplayCard(slot);
      else selectCard(slot, true);
    }
    e.preventDefault();
  }
  if (
    screen === "battle" &&
    selected >= 0 &&
    !paused &&
    !battle.winner &&
    !intro.clock.blocking &&
    document.activeElement === arena.renderer.domElement
  ) {
    const moved = moveKeyboardTarget(
      keyboardAiming
        ? keyboardTarget!
        : (hover ?? keyboardTarget ?? DEFAULT_KEYBOARD_TARGET),
      e.key,
      e.shiftKey,
    );
    if (moved) {
      e.preventDefault();
      keyboardTarget = moved;
      beginKeyboardAim();
      refreshPlacement();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (!e.repeat) {
        if (!keyboardAiming)
          keyboardTarget = {
            ...(hover ?? keyboardTarget ?? DEFAULT_KEYBOARD_TARGET),
          };
        beginKeyboardAim();
        deploy(keyboardTarget!);
      }
      return;
    }
  }
  if (e.code === "Space" && screen !== "lobby") {
    // Keep native keyboard behavior for focused buttons and links.
    if ((e.target as HTMLElement).closest("button,a[href],[role=button]"))
      return;
    e.preventDefault();
    if (!e.repeat) {
      if (screen === "replay") $("#replay-play").click();
      else togglePause();
    }
  }
});
function suspendFrameLoop() {
  setArtworkPaused(true);
  frameSuspended = true;
  audio.preloadEffects([]);
  replayScrubPointer = null;
  if (screen === "replay") {
    cancelReplaySeeks();
    syncReplayProgress();
  }
  deathAudio.reset();
  combatAudio.skip(battle.audioEvents);
  connectionWarning.suspend();
  cancelPointer();
  emotes.suspend();
  if (!multiplayer && screen !== "lobby" && !paused && !battle.winner)
    togglePause();
  audio.stopMusic();
  audio.stopEffects();
  if (frameHandle !== undefined) cancelAnimationFrame(frameHandle);
  frameHandle = undefined;
  frameAsleep = true;
  accumulator = 0;
}
function resumeFrameLoop() {
  syncIdleProfile();
  if (document.hidden) return;
  setArtworkPaused(false);
  const resumeAudio = frameSuspended && screen !== "lobby" && !battle.winner;
  frameSuspended = false;
  if (resumeAudio) preloadBattleEffects();
  if (replayTimeline) prepareReplay(replayTimeline);
  arena.requestFrame();
}
function wakeFrame() {
  if (!battle || frameSuspended || document.hidden || frameHandle !== undefined)
    return;
  if (frameAsleep) {
    // Time spent with no scheduled frame must not advance retained effects.
    frameTime = lastRenderTime = lastFpsTime = performance.now();
    renderPacer.reset(frameTime);
    fpsFrames = 0;
    lastUi = -Infinity;
    frameAsleep = false;
  }
  frameHandle = requestAnimationFrame(frame);
}
const reduceArenaMotion = matchMedia("(prefers-reduced-motion: reduce)");
reduceArenaMotion.addEventListener("change", wakeFrame);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) suspendFrameLoop();
  else resumeFrameLoop();
});
window.addEventListener("pagehide", suspendFrameLoop);
window.addEventListener("pageshow", resumeFrameLoop);
window.addEventListener("storage", (event) => {
  if (event.key === PROFILE_STORAGE_KEY) syncIdleProfile();
});

lobby();
initialized = true;
if (peerDraft) showPeerMultiplayer();
else openDeckLink();
window.addEventListener("hashchange", () => {
  openInviteLink();
  openDeckLink();
});
if (!storageAvailable)
  toast("Browser storage is unavailable. Progress lasts for this session.");
let uiSyncBattle: Battle | null = null;
let uiSyncTick = -1;
let uiSyncScreen = "";
let uiSyncPaused: boolean | null = null;
let uiSyncSelected = -2;
function frame(now: number) {
  frameHandle = undefined;
  if (document.hidden) return;
  // A detached seek publishes a single frame. Keep the last complete image
  // while it runs, including when new textures request a redundant repaint.
  if (graphicsAvailable && replayTimeline?.pendingTick !== undefined) {
    frameAsleep = true;
    return;
  }
  const elapsed = Math.max(0, (now - frameTime) / 1000);
  const delta = Math.min(0.5, elapsed);
  frameTime = now;
  const policy = framePolicy({
    screen,
    graphics: graphicsAvailable,
    paused,
    multiplayer,
    finished: !!battle.winner,
    seeking: replaySeeks.target !== undefined,
    staticEnding:
      endingBattle === battle && (ending.clock.finished || ending.clock.hold),
    modal: modalKey,
    resultShown: resultShown && !pendingResult,
    reducedMotion: reduceArenaMotion.matches,
  });
  if (policy.advance) {
    const wasOpening = intro.clock.blocking;
    const advance = intro.clock.advance(
      multiplayer && network.room?.paused ? 0 : Math.min(5, elapsed) * speed,
    );
    if (!multiplayer) {
      const budget = simulationBudget(accumulator, advance);
      accumulator = budget.pending;
      discardedSimulationSeconds +=
        budget.discarded + Math.max(0, elapsed - 5) * speed;
    }
    if (wasOpening && !intro.clock.blocking) {
      announcements.cue("match start");
      updateBattleUI(true);
    }
    let ticks = 0;
    let studyPlay: string | undefined;
    while (!multiplayer && accumulator >= STEP && ticks < MAX_TICKS_PER_FRAME) {
      if (
        replayTimeline &&
        replayData &&
        replayComplete(replayTimeline.source, replayData)
      )
        break;
      if (replayTimeline) {
        replayTimeline.step();
        studyPlay = studyFrames?.get(replayTimeline.source.tick);
      } else battle.step();
      accumulator -= STEP;
      ticks++;
      // Stop inside the fixed-step loop, even if a 4× frame spans several plays.
      if (studyPlay) break;
    }
    if (ticks > 0) projectReplay();
    if (!multiplayer) processEvents();
    if (studyPlay && !battle.winner) {
      intro.skip();
      togglePause();
      updateBattleUI(true);
      setText(studyNotice, studyPlay);
    }
  }
  if (multiplayer) processEvents();
  const presentationPaused =
    !graphicsAvailable || paused || (multiplayer && !!network.room?.paused);
  audio.syncMusic(
    battle.time,
    screen !== "lobby" &&
      !presentationPaused &&
      !battle.winner &&
      (!multiplayer || network.connected),
  );
  if (presentationPaused && !soundPaused) audio.stopEffects();
  soundPaused = presentationPaused;
  if (screen !== "lobby" && !battle.winner) {
    updateCombatAudio();
    deathAudio.update(battle.time, presentationPaused);
  }
  const idle = presentationPaused || !!battle.winner;
  const frozen = policy.frozen;
  // Keep the still stadium tile idle between invalidations. The live preview
  // and matches continue to animate, and opening either wakes the renderer.
  const stillLobby =
    screen === "lobby" && arenaPreview.getAttribute("aria-pressed") !== "true";
  arena.setStill(stillLobby);
  // Draw moving bodies where they are now instead of at their latest tick. A
  // pause holds the same lead, and a seek clears the accumulator.
  const lead = screen === "lobby" || battle.winner
    ? 0
    : multiplayer
      ? snapshotClock.lead(battle.tick, presentationPaused || intro.clock.blocking ? 0 : elapsed)
      : Math.min(accumulator, STEP);
  const frozenChanged =
    !renderedFrozen ||
    arena.repaintNeeded ||
    renderedBattle !== battle ||
    renderedTick !== battle.tick;
  if (presentationPaused) {
    // Paused frames draw at a lower rate and say nothing about this device.
    fpsFrames = 0;
    lastFpsTime = now;
    arena.adaptResolution(0, false);
  }
  if (frozen && !frozenChanged) {
    lastRenderTime = lastFpsTime = now;
    renderPacer.reset(now);
  } else if (
    frozen ||
    renderPacer.ready(
      now,
      screen === "lobby" ? 15 : idle ? 30 : arena.targetFps,
    )
  ) {
    const renderElapsed = Math.max(0, (now - lastRenderTime) / 1000);
    const renderDelta = Math.min(renderElapsed, 0.1);
    lastRenderTime = now;
    if (screen !== "lobby") animationTime = battle.time;
    else if (!frozen) animationTime = now / 1000;
    arena.render(
      frozen
        ? 0
        : screen === "lobby" || battle.winner
          ? renderDelta
          : presentationPaused
            ? 0
            : renderDelta * speed,
      animationTime,
      frozen
        ? 0
        : screen === "lobby" || battle.winner
          ? renderElapsed
          : presentationPaused
            ? 0
            : renderElapsed * speed,
      lead,
    );
    renderedBattle = battle;
    renderedTick = battle.tick;
    renderedFrozen = frozen;
    frameCount++;
    fpsFrames++;
    if (now - lastFpsTime >= 1000) {
      fps = Math.round((fpsFrames * 1000) / (now - lastFpsTime));
      arena.adaptResolution(
        fps,
        screen !== "lobby" &&
          !presentationPaused &&
          !battle.winner &&
          !intro.clock.blocking,
      );
      fpsFrames = 0;
      lastFpsTime = now;
    }
  }
  // A 7× draw lasts just two ticks, less than the ordinary HUD refresh interval.
  const handDue = screen !== "lobby" &&
    (battle.tick >= nextDrawReady || uiNextId !== battle.players.blue.queue[0]);
  if (now - lastUi > 90 || handDue) {
    syncGraphicsStatus();
    if (
      screen !== "lobby" &&
      (!frozen ||
        uiSyncBattle !== battle ||
        uiSyncTick !== battle.tick ||
        uiSyncScreen !== screen ||
        uiSyncPaused !== paused ||
        uiSyncSelected !== selected)
    ) {
      updateBattleUI();
      uiSyncBattle = battle;
      uiSyncTick = battle.tick;
      uiSyncScreen = screen;
      uiSyncPaused = paused;
      uiSyncSelected = selected;
    }
    if (multiplayer) updateConnection();
    lastUi = now;
  } else if (screen !== "lobby" && nextDrawReady < Infinity && lastDrawTick !== battle.tick) {
    // Advance only active rings between HUD refreshes.
    lastDrawTick = battle.tick;
    for (let i = 0; i < handSlotCache.length; i++) {
      const slot = handSlotCache[i];
      if (slot?.drawTicks) updateDrawClock(slot, i, battle.drawTicksLeft("blue", i));
    }
  }
  announcements.update(battle, screen !== "lobby");
  intro.update(screen !== "lobby" && !battle.winner);
  if (screen !== "lobby") {
    nativeCards.animateHand(handEl, battle.time);
    // Crown feedback and its flights share one continuous clock through victory.
    // Switching from match time here would reset the final award after a seek.
    matchHud.update(battle, crownCounts(), arena.effectTime);
  }
  if (screen !== "lobby")
    elixir.update(
      battle.time,
      battle.players.blue.elixir,
      battle.multiplier,
      selected >= 0
        ? battle.cardCost("blue", battle.players.blue.hand[selected])
        : null,
    );
  if (screen === "replay" && battle.winner) startEnding();
  ending.update(
    Math.max(0, arena.effectTime - endingFrameTime),
    !!pendingResult && arena.effectTime >= pendingResult.time,
  );
  endingFrameTime = arena.effectTime;
  connectionWarning.update(now / 1000);
  offlineUpdates.update();
  emotes.update(
    presentationPaused ? 0 : delta,
    screen === "battle" &&
      !presentationPaused &&
      !battle.winner &&
      !intro.clock.blocking &&
      (!multiplayer || network.connected),
  );
  if (pendingResult) {
    if (pendingResult.battle !== battle || screen !== "battle")
      pendingResult = null;
    else if (
      !graphicsAvailable ||
      (arena.effectTime >= pendingResult.time && ending.clock.finished)
    ) {
      const show = pendingResult.show;
      pendingResult = null;
      show();
    }
  }
  if (frozen) {
    fpsFrames = fps = 0;
    arena.adaptResolution(0, false);
  }
  if (
    (!frozen && !stillLobby) ||
    multiplayer ||
    (graphicsAvailable && arena.repaintNeeded)
  )
    wakeFrame();
  else frameAsleep = frameHandle === undefined;
}
resumeFrameLoop();
// A read-only diagnostics surface for browser checks and performance inspection.
Object.defineProperty(window, "__arena", {
  value: {
    get renderedFrames() {
      return frameCount;
    },
    get time() {
      return battle.time;
    },
    get state() {
      return {
        screen,
        paused,
        speed,
        graphicsAvailable,
        selected,
        time: battle.time,
        seed: battle.seed,
        rulesVersion: battle.rulesVersion,
        rulesFamily: battle.rulesFamily,
        pacing: battle.pacing,
        winner: battle.winner,
        reason: battle.reason,
        loadedEmotes: emotes.loaded,
        music: audio.musicState,
        emotes: emotes.state,
        elixir: battle.players.blue.elixir,
        hand: [...battle.players.blue.hand],
        opponentName,
        enemyDeck: multiplayer ? undefined : [...battle.enemyDeck],
        lastPlayed: battle.players.blue.lastPlayed ?? null,
        handCosts: battle.players.blue.hand.map((id) =>
          battle.cardCost("blue", id),
        ),
        troops: battle.entities.filter((e) => e.kind === "troop").length,
        actions: multiplayer
          ? network.actionCount
          : (replayTimeline?.source.actions.length ?? battle.actions.length),
        multiplayer: multiplayer
          ? {
              team: network.team,
              code: network.room?.code,
              matchId: network.room?.matchId,
              connected: network.connected,
              phase: network.room?.phase,
              latency: network.latency,
              transport: network.transport,
            }
          : null,
        units: battle.entities.map((e) => ({
          id: e.id,
          team: e.team,
          x: e.x,
          y: e.y,
          hp: e.hp,
          card: e.card,
        })),
        fps,
        renderedFrames: frameCount,
        atlasBytes: arena.atlasBytes,
        pendingSimulationSeconds: accumulator,
        discardedSimulationSeconds,
        lastPlayAckMs: network.lastPlayAckMs,
        renderPending: arena.needsFrame,
        matchArt: arena.matchArt,
        animationTime,
        frameLoopRunning: frameHandle !== undefined,
        drawCalls: arena.renderer.info.render.calls,
        renderPixelRatio: arena.renderer.getPixelRatio(),
        renderTargetFps: arena.targetFps,
        loadedEffects: arena.loadedEffects,
        effectWarmups: arena.effectWarmupCount,
        projectileArtwork: arena.projectileState,
        infernoBeams: arena.infernoBeamState,
        minerTrails: arena.minerTrailState,
        loadedAnnouncements: announcements.loaded,
        loadedIntros: intro.loaded,
        loadedElixir: elixir.loaded,
        loadedCards: nativeCards.loaded,
        loadedHealth: arena.loadedHealth,
        loadedHud: matchHud.loaded,
        loadedConnectionWarnings: connectionWarning.loaded,
        connectionWarning: connectionWarning.state,
        loadedEndings: ending.loaded,
        ending: ending.state,
        hud: matchHud.state,
        health: arena.healthState,
        intro: intro.state,
        announcement: announcements.state,
        loadedBuildings: arena.loadedBuildings,
        collectorTowers: arena.collectorTowers,
        destruction: arena.destructionState,
        chargeFilter: arena.chargeFilterState,
        deployFilter: arena.deployFilterState,
        coldFilter: arena.coldFilterState,
        coldStructures: arena.coldStructureState,
        vineWraps: arena.vineWrapState,
        extraSpellAreas: arena.extraSpellState,
        snowstormAreas: arena.snowstormAreaState,
        freezeAreas: arena.freezeAreaState,
        rageAreas: arena.rageAreaState,
        rageFilter: arena.rageFilterState,
        rageStructures: arena.rageStructureState,
        poisonAreas: arena.poisonAreaState,
        healAreas: battle.areas.filter((area) => area.card === "heal"),
        poisonFilter: arena.poisonFilterState,

        tornadoAreas: arena.tornadoAreaState,
        graveyardAreas: arena.graveyardAreaState,
        cloneAreas: arena.cloneAreaState,
        cloneFilter: arena.cloneFilterState,
        graveyardBirths: battle.events.filter(
          (event) => event.effect === "graveyard-appear",
        ).length,
        lightningAreas: battle.areas
          .filter((area) => area.card === "lightning")
          .map((area) => ({
            team: area.team,
            x: area.x,
            y: area.y,
            remaining: area.remaining,
            struck: area.struck?.length ?? 0,
          })),
        lightningHits: battle.events.filter(
          (event) => event.type === "hit" && event.card === "lightning",
        ).length,

        poisonStructures: arena.poisonStructureState,
        shake: arena.shakeState,
        placement: arena.placementState,
        loadedAnimations: arena.loadedAnimations,
        spriteGeometry: arena.spriteGeometryCache,
        nativeTowerOccupants: arena.nativeTowerOccupants,
        nativeTowerPrincesses: arena.nativeTowerPrincesses,
        nativePrincessTowers: arena.nativePrincessTowers,
        nativeBombTowerBombers: arena.nativeBombTowerBombers,
        crownFlights: arena.crownState,
      };
    },
    project: (x: number, y: number) => {
      const p = arena.screen(x, y),
        r = arena.host.getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    },
    pick: (x: number, y: number) => arena.point(x, y),
  },
  writable: false,
});

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  const install = () => {
    // First installation is opt-in. An existing release still checks for updates.
    try {
      if (navigator.serviceWorker.controller) void offlineUpdates.register();
    } catch {
      /* Browser privacy settings can disable offline storage. */
    }
  };
  if (document.readyState === "complete") install();
  else window.addEventListener("load", install, { once: true });
}
