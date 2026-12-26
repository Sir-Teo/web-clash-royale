import { lessons, validLesson } from "./training";
import { validBattlefield } from "./battle-core";
import {validTowerLevel,validLevels} from "./battle-levels";
import { isHero, type Hero } from "./heroes";
import { firstForms, isEvolution, type Evolution } from "./evolutions";
import { isTowerTroop, type TowerTroop } from "./tower-troops";
import { OPPONENT_EVOLUTION_RULES, TOWER_LEVEL_RULES, LEVEL_RULES, FORM_RULES, HERO_RULES, EVOLUTION_RULES, SUPPORT_RULES } from "./match-pacing";
import {
  type Inventory, type MasteryChange,
  validInventory,
  masteryWins, settleMastery,
  rewardGold,
  victoryCards, type ChestStack, type ChestLoot,
  takeBank,
  inventory,
  upgradeTower, upgradeQuote,
  buyOffer,
  claimCollection,
  finishLesson,
  lessonRequirement,
  openLessonChest,
  equipCosmetic,
  claimMilestone,
  upgrade,
  recoverInventory,
} from "./collection";
import {
  arenaAt,
  chestGold,
  chestName,
  chestSpeedUp, type ChestQuote,
  unlockRemaining,
  unlockSeconds,
  cycleLength,
  ladderResult,
  startingGold,
  validChest,
  type Chest,
  type ChestName,
} from "./progression";
import { exceedsChampionLimit, isChampion } from "./champions";
import { EXTRA_CARDS } from "./extra-card-ids";
import { ROSTER_RULES } from "./match-pacing";
import settings from "./apk-battle-settings.json" with { type: "json" };
import { exceedsUtf8Bytes } from "./utf8-size";
import { isPlayableCard, validDeck } from "./playable-cards";
import { STARTER_DECK } from "./cards";
import {
  matchTimeline,
  CURRENT_RULES,
  isMode,
  validMatchPacing,
} from "./match-pacing";
import type { CardId } from "./cards";
import type { Battle, Mode, Replay } from "./engine";
export interface RecordEntry {
  playerName?: string;
  opponent?: string;
  opponentType?: "ai" | "friend";
  practice?: true;
  practiceFormat?: import("./draft").Format;
  matchId?: string;
  id: number;
  winner: "blue" | "red" | "draw";
  crowns: [number, number];
  mode: Mode;
  replay: Replay;
  date: string;
}
export interface Profile {
  inventory?: Inventory;
  useLevels?: boolean;
  hero?: Hero;
  evolution?: Evolution;
  towerTroop?: TowerTroop;
  version: 1;
  name: string;
  trophies: number;
  best: number;
  gold: number;
  wins: number;
  rankedWins?: number;
  expandedHistory?: boolean;
  battles: number;
  crowns: number;
  deck: CardId[];
  decks: CardId[][];
  activeDeck: number;
  chests: Chest[];
  chestCursor?: number;
  history: RecordEntry[];
  // Retain newer recordings through local recovery without offering playback.
  deferredHistory?: RecordEntry[];
  sound: boolean;
  music: boolean;
  // Last nonzero percentages. Omitted values use the original full mix.
  soundVolume?: number;
  musicVolume?: number;
  emotesMuted: boolean;
  seenTutorial: boolean;
}
export const PROFILE_STORAGE_KEY = "browser-royale.profile.v1";
export const CHEST_SLOTS = settings.maxChestCount;
const base = (): Profile => ({
  version: 1,
  inventory: undefined,
  useLevels: undefined,
  hero: undefined,
  evolution: undefined,
  towerTroop: undefined,
  name: "Sir Teo",
  trophies: 0,
  best: 0,
  gold: startingGold,
  wins: 0,
  rankedWins: undefined,
  expandedHistory: undefined,
  battles: 0,
  crowns: 0,
  deck: [...STARTER_DECK],
  decks: [
    [...STARTER_DECK],
    [
      "hog-rider",
      "musketeer",
      "cannon",
      "skeletons",
      "goblins",
      "fireball",
      "zap",
      "valkyrie",
    ],
    [
      "balloon",
      "baby-dragon",
      "minions",
      "knight",
      "archers",
      "arrows",
      "fireball",
      "skeletons",
    ],
  ],
  activeDeck: 0,
  chests: [],
  chestCursor: undefined,
  history: [],
  deferredHistory: undefined,
  sound: true,
  music: false,
  soundVolume: undefined,
  musicVolume: undefined,
  emotesMuted: false,
  seenTutorial: false,
});
export { validDeck };
export function normalizePlayerName(value: string) {
  const name = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  // Keep the existing code-unit limit without cutting a surrogate pair.
  const limit = (name.codePointAt(17) ?? 0) > 0xffff ? 17 : 18;
  return name.slice(0, limit).trimEnd() || "Sir Teo";
}
type ProfileSettings = Readonly<Pick<Profile, "name" | "sound" | "music" | "soundVolume" | "musicVolume">>;

/** Apply edited fields to current saved progress without discarding session-only state. */
export function applySettingsDraft(
  profile: Profile,
  original: ProfileSettings,
  draft: ProfileSettings,
  latest: Readonly<Profile> | null = null,
) {
  const name = normalizePlayerName(draft.name);
  const nameChanged = name !== normalizePlayerName(original.name);
  const soundChanged = draft.sound !== original.sound;
  const musicChanged = draft.music !== original.music;
  const soundVolumeChanged = draft.soundVolume !== undefined && draft.soundVolume !== (original.soundVolume ?? 100);
  const musicVolumeChanged = draft.musicVolume !== undefined && draft.musicVolume !== (original.musicVolume ?? 100);
  if (latest) Object.assign(profile, latest);
  if (soundVolumeChanged) profile.soundVolume = draft.soundVolume;
  if (musicVolumeChanged) profile.musicVolume = draft.musicVolume;
  if (!latest || nameChanged) profile.name = name;
  if (!latest || soundChanged) profile.sound = draft.sound;
  if (!latest || musicChanged) profile.music = draft.music;
}
export const HISTORY_UPGRADE_COST = 500;
export const historyCapacity = (p: Profile) => (p.expandedHistory ? 30 : 10);

export function expandHistory(p: Profile, quotedGold = p.gold) {
  const saved = storageAvailable ? readSavedProfile() : null;
  if (saved) Object.assign(p, saved);
  if (!storageAvailable || p.expandedHistory || p.gold !== quotedGold || p.gold < HISTORY_UPGRADE_COST)
    return false;
  const next = {
    ...p,
    expandedHistory: true,
    gold: p.gold - HISTORY_UPGRADE_COST,
  };
  saveProfile(next);
  if (!storageAvailable) return false;
  Object.assign(p, next);
  return true;
}

export function validRecordEntry(value: unknown): value is RecordEntry {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const r = value as RecordEntry;
  return (
    r &&
    Number.isFinite(r.id) &&
    typeof r.date === "string" &&
    Number.isFinite(Date.parse(r.date)) &&
    (r.playerName === undefined ||
      (typeof r.playerName === "string" &&
        r.playerName.length > 0 &&
        r.playerName.length <= 18 &&
        r.playerName === r.playerName.trim() &&
        !/[\u0000-\u001f\u007f]/.test(r.playerName))) &&
    (r.opponent === undefined || typeof r.opponent === "string") &&
    (r.opponentType === undefined ||
      ["ai", "friend"].includes(r.opponentType)) &&
    (r.matchId === undefined || typeof r.matchId === "string") &&
    (r.practice === undefined || r.practice === true) &&
    (r.practiceFormat === undefined ||
      (r.practice === true && r.opponentType !== "friend" &&
        ["draft", "picks", "classic"].includes(r.practiceFormat))) &&
    (r.replay?.perspective === undefined ||
      ["blue", "red"].includes(r.replay.perspective)) &&
    ["blue", "red", "draw"].includes(r.winner) &&
    Array.isArray(r.crowns) &&
    r.crowns.length === 2 &&
    r.crowns.every((n) => Number.isInteger(n) && n >= 0 && n <= 3) &&
    (r.replay?.rulesFamily === undefined ||
      r.replay.rulesFamily === "origin") &&
    Number.isInteger(r.replay?.version) &&
    r.replay.version >= 1 &&
    r.replay.version <= CURRENT_RULES &&
    (r.replay.lesson === undefined || (validLesson(r.replay.lesson) &&
      r.mode === "training" && !!r.replay.levels && Array.isArray(r.replay.deck) &&
      lessons[r.replay.lesson-1].prompts.every(p => r.replay.deck.includes(p.card)))) &&
    (r.replay.collectorSkin === undefined || r.replay.collectorSkin === true) &&
    (r.replay.battlefield === undefined || validBattlefield(r.replay.battlefield)) &&
    (r.replay.towerLevel===undefined || (r.replay.version>=TOWER_LEVEL_RULES && !!r.replay.levels && validTowerLevel(r.replay.towerTroop,r.replay.towerLevel))) &&
    (r.replay.opponentTower===undefined || (r.replay.version>=TOWER_LEVEL_RULES && isTowerTroop(r.replay.opponentTower))) &&
    (r.replay.levels === undefined || (r.replay.version>=LEVEL_RULES && validLevels(r.replay.levels,r.replay.deck))) &&
    (r.replay.hero === undefined || (r.replay.version >= HERO_RULES && isHero(r.replay.hero) && r.replay.hero !== r.replay.evolution)) &&
    (r.replay.evolution === undefined ||
      (r.replay.version >= EVOLUTION_RULES && isEvolution(r.replay.evolution) && (r.replay.version>=FORM_RULES || firstForms.includes(r.replay.evolution)))) &&
    (r.replay.towerTroop === undefined ||
      (r.replay.version >= SUPPORT_RULES &&
        isTowerTroop(r.replay.towerTroop))) &&
    Number.isSafeInteger(r.replay.seed) &&
    isMode(r.mode, r.replay.version) &&
    r.replay.mode === r.mode &&
    validMatchPacing(r.replay.pacing, r.replay.mode, r.replay.version) &&
    Number.isInteger(r.replay.duration) &&
    r.replay.duration >= 0 &&
    r.replay.duration <=
      matchTimeline(r.replay.mode, r.replay.pacing, r.replay.version).endTick &&
    validDeck(r.replay.deck) &&
    validDeck(r.replay.enemyDeck) &&
    (r.replay.opponentEvolution === undefined ||
      (r.replay.version >= OPPONENT_EVOLUTION_RULES && isEvolution(r.replay.opponentEvolution) &&
        r.replay.enemyDeck.includes(r.replay.opponentEvolution))) &&
    (r.replay.version >= ROSTER_RULES ||
      ![...r.replay.deck, ...r.replay.enemyDeck].some((id) =>
        EXTRA_CARDS.some((c) => c === id),
      )) &&
    Array.isArray(r.replay.actions) &&
    r.replay.actions.length <= 2000 &&
    r.replay.actions.every(
      (a, index, actions) =>
        a &&
        Number.isInteger(a.tick) &&
        a.tick >= 0 &&
        a.tick <= r.replay.duration &&
        (index === 0 || a.tick >= actions[index - 1].tick) &&
        ["blue", "red"].includes(a.team) &&
        isPlayableCard(a.card) &&
        (r.replay.version >= ROSTER_RULES ||
          !EXTRA_CARDS.some((c) => c === a.card)) &&
        (a.ability === undefined ||
          (a.ability === true && (isChampion(a.card) || (a.team === "blue" && r.replay.hero === a.card)))) &&
        Number.isFinite(a.x) &&
        Number.isFinite(a.y),
    )
  );
}

export function loadProfile(): Profile {
  return readProfile(true) ?? base();
}

/** Timers store the moment they end. After a fast device clock is corrected,
 * that moment can be years away, so restart the wait from now. */
export function repairTimers(p: Profile, now = Date.now()) {
  let changed = false;
  for (const slot of p.chests) {
    if (typeof slot === "string" || !slot.readyAt) continue;
    const latest = now + unlockSeconds(slot) * 1000;
    if (slot.readyAt <= latest) continue;
    slot.readyAt = latest;
    changed = true;
  }
  const { lessonChests, shop } = p.inventory ?? {};
  lessonChests?.forEach((at, i) => {
    const latest = now + lessons[i].reward.seconds * 1000;
    if (at <= latest) return;
    lessonChests[i] = latest;
    changed = true;
  });
  // Offers already taken stay sold for today.
  const day = Math.floor(now / 86400000);
  if (shop && shop.day > day) {
    shop.day = day;
    changed = true;
  }
  if (changed) saveProfile(p);
  return changed;
}

/** Passive updates and backups require a complete, unrepaired snapshot. */
export function readSavedProfile(): Profile | null {
  return readProfile(false);
}

/** Check for external changes without replacing unsaved progress after a failed write. */
export function readProfileUpdate(current: Profile): Profile | null {
  return storageAvailable ? readProfile(false, current) : null;
}

function readProfile(recover: boolean, current?: Profile): Profile | null {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return null;
    // Compare the live state, since edits may have mutated nested arrays in place.
    const local = current && JSON.stringify(current);
    if (raw === local) return null;
    const saved = decodeProfile(JSON.parse(raw), recover);
    // Older or reformatted saves can be equivalent after decoding.
    if (saved && local && JSON.stringify(saved) === local) return null;
    return saved;
  } catch {
    return null;
  }
}

function savedList<T>(
  input: unknown,
  limit: number,
  valid: (value: unknown) => value is T,
  recover: boolean,
): T[] | null {
  if (!Array.isArray(input)) return recover ? [] : null;
  if (!recover)
    return input.length <= limit && input.every(valid) ? input : null;
  const result: T[] = [];
  for (const item of input) {
    if (valid(item)) result.push(item);
    if (result.length === limit) break;
  }
  return result;
}

function decodeProfile(value: unknown, recover = false): Profile | null {
  if (!value || typeof value !== "object") return null;
  const saved = value as Record<keyof Profile, unknown>;
  if (saved.version !== 1) return null;
  const p = base();
  for (const key of [
    "trophies",
    "best",
    "gold",
    "wins",
    "battles",
    "crowns",
  ] as const) {
    const n = saved[key];
    if (typeof n === "number" && Number.isFinite(n) && n >= 0)
      p[key] = Math.floor(n);
    if (!recover && p[key] !== n) return null;
  }
  for (const key of ["soundVolume", "musicVolume"] as const) {
    const n = saved[key];
    if (n === undefined) continue;
    if (typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 100)
      p[key] = n;
    else if (!recover) return null;
  }
  if (typeof saved.name === "string") p.name = normalizePlayerName(saved.name);
  if (!recover && p.name !== saved.name) return null;
  for (const key of [
    "sound",
    "music",
    "emotesMuted",
    "seenTutorial",
  ] as const) {
    if (typeof saved[key] === "boolean") p[key] = saved[key];
    else if (!recover) return null;
  }
  if (
    Array.isArray(saved.decks) &&
    saved.decks.length === 3 &&
    (recover || saved.decks.every(validDeck))
  )
    p.decks = p.decks.map((deck, i) => {
      const own = (saved.decks as unknown[])[i];
      return validDeck(own) ? own : deck;
    });
  else if (!recover) return null;
  const active = saved.activeDeck;
  if (
    typeof active === "number" &&
    Number.isInteger(active) &&
    active >= 0 &&
    active < 3
  )
    p.activeDeck = active;
  else if (!recover) return null;
  if (validDeck(saved.deck)) p.deck = saved.deck;
  else if (recover) p.deck = [...p.decks[p.activeDeck]];
  else return null;
  if (typeof saved.expandedHistory === "boolean") p.expandedHistory = saved.expandedHistory;
  else if (saved.expandedHistory !== undefined && !recover) return null;
  if (
    typeof saved.rankedWins === "number" &&
    Number.isSafeInteger(saved.rankedWins) &&
    saved.rankedWins >= 0 &&
    saved.rankedWins <= p.wins
  )
    p.rankedWins = saved.rankedWins;
  else if (saved.rankedWins !== undefined && !recover) return null;
  if (saved.chestCursor !== undefined) {
    if (
      typeof saved.chestCursor === "number" &&
      Number.isInteger(saved.chestCursor) &&
      saved.chestCursor >= 0 &&
      saved.chestCursor < cycleLength
    )
      p.chestCursor = saved.chestCursor;
    else if (!recover) return null;
  }
  if (typeof saved.useLevels === "boolean") p.useLevels = saved.useLevels;
  else if (saved.useLevels !== undefined && !recover) return null;
  if (saved.hero !== undefined) {
    if (isHero(saved.hero) && saved.hero !== saved.evolution) p.hero = saved.hero;
    else if (!recover) return null;
  }
  if (saved.evolution !== undefined) {
    if (isEvolution(saved.evolution)) p.evolution = saved.evolution;
    else if (!recover) return null;
  }
  if (saved.towerTroop !== undefined) {
    if (isTowerTroop(saved.towerTroop)) p.towerTroop = saved.towerTroop;
    else if (!recover) return null;
  }
  if (saved.inventory !== undefined) {
    if (validInventory(saved.inventory)) p.inventory = saved.inventory;
    else if (recover) p.inventory = recoverInventory(saved.inventory);
    else return null;
  }
  const chests = savedList(saved.chests, CHEST_SLOTS, validChest, recover);
  if (!chests) return null;
  const history = savedList(
    saved.history,
    historyCapacity(p),
    validRecordEntry,
    recover,
  );
  if (!history) return null;
  p.chests = chests;
  p.history = history;
  const capacity = historyCapacity(p);
  const deferred = savedList(saved.deferredHistory === undefined ? [] : saved.deferredHistory, capacity, (item): item is RecordEntry =>
    validRecordEntry(item) || futureRecording(item), recover);
  if (!deferred) return null;
  if (recover && Array.isArray(saved.history)) {
    for (const item of saved.history) {
      if (deferred.length === capacity) break;
      if (futureRecording(item)) deferred.push(item);
    }
  }
  for (const item of deferred) {
    if (validRecordEntry(item) && history.length < capacity) history.push(item);
    else (p.deferredHistory ??= []).push(item);
  }
  return p;
}

function futureRecording(value: unknown): value is RecordEntry {
  const record = value as RecordEntry | null;
  const version = record?.replay?.version ?? 0;
  // Only quarantine a structurally valid record whose rules are too new.
  return !!record && Number.isSafeInteger(version) && version > CURRENT_RULES &&
    validRecordEntry({ ...record, replay: { ...record.replay, version: CURRENT_RULES } });
}

export const MAX_BACKUP_BYTES = 2_000_000;
export function exportProgress(profile: Profile): string {
  const text = JSON.stringify({
    format: "browser-royale-progress",
    version: 1,
    profile: {
      ...profile,
      history: profile.history.map((record) => ({
        ...record,
        replay: {
          ...record.replay,
          rulesFamily: record.replay.rulesFamily ?? "origin",
        },
      })),
    },
  });
  if (exceedsUtf8Bytes(text, MAX_BACKUP_BYTES))
    throw new Error(
      "This backup exceeds 2 MB. You can still export individual replays from the battle log.",
    );
  return text;
}

/** Backups must restore completely; local storage recovery may discard broken fields. */
export function importProgress(text: string): Profile {
  if (exceedsUtf8Bytes(text, MAX_BACKUP_BYTES))
    throw new Error("Choose a progress backup smaller than 2 MB.");
  let saved;
  try {
    saved = JSON.parse(text);
  } catch {
    throw new Error("This file is not a Browser Arena progress backup.");
  }
  if (
    saved?.format !== "browser-royale-progress" ||
    saved.version !== 1 ||
    !saved.profile
  )
    throw new Error(
      "Choose a Browser Arena progress backup exported by this game.",
    );
  const profile = decodeProfile(saved.profile);
  if (!profile)
    throw new Error(
      "This backup contains incomplete or invalid progress. Your current progress is unchanged.",
    );
  return profile;
}
export let storageAvailable = true;
export function saveProfile(p: Profile) {
  const previous = storageAvailable;
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(p));
    storageAvailable = true;
  } catch {
    storageAvailable = false;
  }
  if (previous !== storageAvailable && typeof window !== "undefined")
    window.dispatchEvent(new Event("arena-storage-change"));
}
export function recordBattle(
  p: Profile,
  b: Battle,
  options?: {
    friendly?: boolean;
    practice?: boolean;
    practiceFormat?: RecordEntry["practiceFormat"];
    playerName?: string;
    opponent?: string;
    opponentType?: "ai" | "friend";
    matchId?: string;
    replay?: Replay;
  },
): { trophies: number; gold: number; banked?: number; chest: ChestName | null; lessonChest?: number; masteryGold?: number; masteryChanges?: MasteryChange[] } {
  if (
    !b.winner ||
    (options?.matchId && p.history.some((r) => r.matchId === options.matchId))
  )
    return { trophies: 0, gold: 0, chest: null };
  // Check the deck that played, even if another tab selected a new deck meanwhile.
  const solo = !options?.friendly && b.mode !== "training";
  const practice = options?.practice || (solo && exceedsChampionLimit(b.deck));
  const win = b.winner === "blue", ranked = solo && !practice;
  const result = ranked
    ? ladderResult(p.trophies, p.best, b.winner)
    : { trophies: 0, gold: 0 };
  const trophies = result.trophies;
  const earnedArena = arenaAt(p.trophies);
  const gold = rewardGold(p, result.gold);
  // A full wallet sends the rest of a milestone to the bank.
  const banked = result.gold - gold;
  const masteryChanges = ranked && b.mastery ? settleMastery(p, b.deck, b.mastery) : [];
  if (win && ranked) {
    const played = b.actions.filter(a => a.team === "blue" && !a.ability).map(a => a.card);
    masteryChanges.push(...masteryWins(p, played));
  }
  const masteryGold = masteryChanges.reduce((sum, change) => sum + change.gold, 0);
  const lessonChest = win && b.lesson && !options?.friendly && !options?.practice
    ? finishLesson(p, b.lesson) : undefined;
  p.trophies += trophies;
  p.best = Math.max(p.best, p.trophies, p.trophies - trophies);
  p.battles++;
  // Legacy profiles counted every win. Preserve their existing reward position
  // once, before counting any new practice, training or friendly victories.
  const rankedWins = (p.rankedWins ?? p.wins) + (win && ranked ? 1 : 0);
  if (win) {
    p.wins++;
    p.rankedWins = rankedWins;
  }
  p.crowns += b.players.blue.crowns;
  let chest: ChestName | null = null;
  if (win && ranked && p.chests.length < CHEST_SLOTS) {
    const index = p.chestCursor ?? (rankedWins - 1) % cycleLength;
    const slot = { index, arena: earnedArena.number, roll: b.seed >>> 0 };
    chest = chestName(slot);
    p.chests.push(slot);
    p.chestCursor = (index + 1) % cycleLength;
  } else if (win && ranked && p.chestCursor === undefined) {
    p.chestCursor = (rankedWins - 1) % cycleLength;
  }
  p.history.unshift({
    playerName: normalizePlayerName(options?.playerName ?? p.name),
    id: Date.now(),
    winner: b.winner,
    crowns: [b.players.blue.crowns, b.players.red.crowns],
    mode: b.mode,
    replay: options?.replay ?? b.exportReplay(),
    opponent: options?.opponent,
    opponentType: options?.opponentType,
    ...(practice ? { practice: true as const } : {}),
    ...(options?.practice && options.practiceFormat ? { practiceFormat: options.practiceFormat } : {}),
    matchId: options?.matchId,
    date: new Date().toISOString(),
  });
  if (p.history.length > historyCapacity(p))
    p.history.length = historyCapacity(p);
  saveProfile(p);
  return { trophies, gold, ...(banked && { banked }), chest, ...(lessonChest && { lessonChest }), ...(masteryGold && { masteryGold }), ...(masteryChanges.length && { masteryChanges }) };
}
function refreshProgress(p: Profile) {
  const saved = readProfileUpdate(p);
  if (saved) Object.assign(p, saved);
}

function sameItems(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((item, i) => item === b[i]);
}

/** Apply a finished result to trusted saved progress while retaining failed session writes. */
export function saveBattleResult(
  p: Profile,
  b: Battle,
  options?: Parameters<typeof recordBattle>[2],
): ReturnType<typeof recordBattle> {
  if (!b.winner) return { trophies: 0, gold: 0, chest: null };
  const playerName = options?.playerName ?? p.name;
  refreshProgress(p);
  return recordBattle(p, b, { ...options, playerName });
}
/** Save the requested preference on trusted progress, retaining failed session changes. */
export function saveEmotePreference(p: Profile, muted: boolean) {
  refreshProgress(p);
  p.emotesMuted = muted;
  saveProfile(p);
}
export function saveSoundPreference(p: Profile, sound: boolean) {
  refreshProgress(p);
  p.sound = sound;
  saveProfile(p);
}
export function selectSavedDeck(p: Profile, index: number) {
  if (!Number.isInteger(index) || index < 0 || index >= p.decks.length)
    return false;
  refreshProgress(p);
  p.decks[p.activeDeck] = [...p.deck];
  p.activeDeck = index;
  p.deck = [...p.decks[index]];
  saveProfile(p);
  return true;
}
/** A stale chest slot must refresh before its current occupant can be claimed. */
export function claimSavedChest(p: Profile, index: number, quote?: ChestQuote) {
  const saved = readProfileUpdate(p);
  if (saved) {
    const changed = JSON.stringify(saved.chests) !== JSON.stringify(p.chests);
    Object.assign(p, saved);
    if (changed) return { status: "changed" as const, reward: null };
  }
  const slot = p.chests[index];
  if (quote) {
    const current = slot && chestSpeedUp(slot);
    if (!current || current.token !== quote.token || !Number.isSafeInteger(quote.gems) ||
        current.gems > quote.gems || !Number.isInteger(index) || index < 0)
      return { status: "changed" as const, reward: null };
    // Refresh the wallet at confirmation and commit rewards and payment in
    // the same save. A lower price or a completed timer benefits the player.
    const next = { ...p, chests: [...p.chests], inventory: structuredClone(p.inventory) };
    const bag = inventory(next);
    if (bag.gems < current.gems ||
        (current.gems > 0 && quote.quotedBalance !== undefined && bag.gems !== quote.quotedBalance))
      return { status: "funds" as const, reward: null };
    bag.gems -= current.gems;
    const reward = grantChest(next, index);
    if (!storageAvailable) return { status: "unsaved" as const, reward: null };
    Object.assign(p, next);
    return { status: "opened" as const, reward };
  }
  if (slot && typeof slot !== "string" && unlockRemaining(slot)) {
    if (slot.readyAt) return { status: "waiting" as const, reward: null };
    if (p.chests.some(c => typeof c !== "string" && c.readyAt && unlockRemaining(c)))
      return { status: "busy" as const, reward: null };
    slot.readyAt = Date.now() + unlockRemaining(slot) * 1000;
    saveProfile(p);
    return { status: "started" as const, reward: null };
  }
  const reward = openChest(p, index);
  return {
    status: reward ? ("opened" as const) : ("missing" as const),
    reward,
  };
}
/** Mark a first battle against current progress instead of replacing it with an older profile. */
export function markTutorialSeen(p: Profile) {
  refreshProgress(p);
  if (p.seenTutorial) return;
  p.seenTutorial = true;
  saveProfile(p);
}
/** Refresh an open editor before changing cards; reading never persists a snapshot. */
export function refreshProfileForDeckEdit(
  p: Profile,
): "none" | "progress" | "decks" {
  const saved = readProfileUpdate(p);
  if (!saved) return "none";
  const decksChanged =
    saved.activeDeck !== p.activeDeck ||
    !sameItems(saved.deck, p.deck) ||
    saved.decks.length !== p.decks.length ||
    !saved.decks.every((deck, i) => sameItems(deck, p.decks[i]));
  Object.assign(p, saved);
  return decksChanged ? "decks" : "progress";
}
export function openChest(p: Profile, index: number) {
  if (!Number.isInteger(index) || index < 0) return null;
  const slot = p.chests[index];
  if (!slot || unlockRemaining(slot)) return null;
  return grantChest(p, index);
}
function grantChest(p: Profile, index: number) {
  const slot = p.chests[index];
  const type = chestName(slot);
  const amount = chestGold(slot);
  const gold = rewardGold(p, amount);
  const stacks: ChestStack[] = [];
  const cards = victoryCards(p, slot, stacks);
  p.chests.splice(index, 1);
  saveProfile(p);
  return { type, gold, banked:amount-gold, stacks, ...(cards.length ? { cards } : {}) };
}

export type InventoryAction =
  | {type:"levels"; enabled:boolean}
  | { type: "hero"; id?: Hero }
  | { type: "evolution"; id?: Evolution }
  | { type: "tower"; id: TowerTroop }
  | { type: "claim"; at: number; choice: string }
  | {type:"towerUpgrade"; id:TowerTroop; level:number; quote?:string}
  | {type:"opponentTower";id:TowerTroop}
  | {type:"shop"; token:string; quotedBalance?:number}
  | { type: "cosmetic"; id: string; enabled: boolean }
  | { type: "lessonName"; name: string; previous: string }
  | { type: "lessonChest"; id: number }
  | { type: "collection"; at: number }
  | { type: "bank" }
  | { type: "upgrade"; id: CardId; level: number; gems: number; quote?: string };

export type ChestReceipt = ChestLoot & { gold: number; banked: number };
export function updateInventory(p: Profile, action: InventoryAction) {
  return settleInventory(p, action)?.message ?? null;
}

/** Capture the payout from the same transaction as the save, never a second roll. */
export function settleInventory(p: Profile, action: InventoryAction): { message: string; chest?: ChestReceipt } | null {
  refreshProgress(p);
  let loot: ChestLoot | undefined;
  function capture(value: ChestLoot) { loot = value; }
  const next = {
    ...p,
    inventory: p.inventory ? structuredClone(p.inventory) : undefined,
  };
  if ((action.type === "upgrade" || action.type === "towerUpgrade") &&
      action.quote !== undefined && action.quote !== upgradeQuote(next,action)) return null;
  let receipt: string | null = null;
  if(action.type==="levels") {
    next.useLevels=action.enabled;
    receipt=action.enabled?"Collection levels enabled":"Tournament levels enabled";
  } else if (action.type === "hero") {
    if (action.id !== undefined && !isHero(action.id)) return null;
    next.hero = action.id;
    if (next.evolution === action.id) next.evolution = undefined;
    receipt = action.id ? "Hero equipped" : "Hero removed";
  } else if (action.type === "evolution") {
    if (next.hero === action.id) next.hero = undefined;
    if (action.id !== undefined && !isEvolution(action.id)) return null;
    next.evolution = action.id;
    receipt = action.id ? "Evolution selected" : "Evolution removed";
  } else if (action.type === "tower") {
    if (!isTowerTroop(action.id)) return null;
    next.towerTroop = action.id;
    receipt = "Tower troop equipped";
  } else if (action.type === "towerUpgrade") {
    receipt=upgradeTower(next,action.id,action.level);
  } else if (action.type === "opponentTower") {
    if(!isTowerTroop(action.id))return null;
    inventory(next).opponentTower=action.id;
    receipt="Opponent tower equipped";
  } else if (action.type === "shop") {
    receipt = buyOffer(next, action.token, action.quotedBalance, capture);
  } else if (action.type === "cosmetic") {
    receipt = equipCosmetic(inventory(next), action.id, action.enabled);
  } else if (action.type === "lessonName") {
    if (lessonRequirement(next.inventory) !== "EnterName" ||
        next.name !== action.previous || !action.name.replace(/[\u0000-\u001f\u007f]/g, "").trim()) return null;
    next.name = normalizePlayerName(action.name);
    inventory(next).lessonNameConfirmed = true;
    receipt = "Welcome, " + next.name + "!";
  } else if (action.type === "lessonChest") {
    receipt = openLessonChest(next, action.id, capture);
  } else if (action.type === "collection") {
    receipt = claimCollection(next, action.at, capture);
  } else if (action.type === "bank") {
    const gold = takeBank(next);
    if (gold) receipt = gold.toLocaleString("en-US") + " gold collected";
  } else if (action.type === "claim")
    receipt = claimMilestone(next, action.at, action.choice, capture);
  else if (upgrade(next, action.id, action.level, action.gems))
    receipt = "Upgraded to level " + (action.level + 1);
  if (!receipt) return null;
  if (action.type === "towerUpgrade" || action.type === "upgrade") {
    const crystals = (next.inventory?.crystals ?? 0) - (p.inventory?.crystals ?? 0);
    if (crystals > 0) receipt += " · +" + crystals + " Crystals";
  }
  saveProfile(next);
  if (!storageAvailable) return null;
  const chest = loot && {
    ...loot,
    gold: next.gold - p.gold,
    banked: (next.inventory?.bank ?? 0) - (p.inventory?.bank ?? 0),
  };
  Object.assign(p, next);
  return { message: receipt, ...(chest && { chest }) };
}
