import { exceedsUtf8Bytes } from "./utf8-size";
import { Battle } from "./battle-core";
import { exportFileName } from "./export-name";
import type { Action, Replay } from "./engine";
import { validRecordEntry, type RecordEntry } from "./profile";

export const MAX_REPLAY_BYTES = 512_000;
export interface SharedReplay {
  playerName: string;
  record: RecordEntry;
  ending?: "natural" | "interrupted";
}
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const keys = (value: Record<string, unknown>, allowed: string[]) =>
  Object.keys(value).every((key) => allowed.includes(key));
const name = (value: unknown, max: number) =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= max &&
  value.trim() === value &&
  !/[\u0000-\u001f\u007f]/.test(value);
const invalid = () =>
  new Error(
    "This replay is incomplete or invalid. Choose another replay file.",
  );

function checkReplaySize(text: string) {
  if (exceedsUtf8Bytes(text, MAX_REPLAY_BYTES))
    throw new Error("Choose a replay file smaller than 512 KB.");
}

export function importReplayFile(text: string): SharedReplay {
  checkReplaySize(text);
  let saved: unknown;
  try {
    saved = JSON.parse(text);
  } catch {
    throw new Error("This file is not a Browser Arena replay.");
  }
  return validateReplayFile(saved);
}

const actionKeys = ["tick", "team", "card", "x", "y", "ability"];

function validateReplayFile(saved: unknown): SharedReplay {
  if (
    !object(saved) ||
    saved.format !== "browser-royale-replay" ||
    saved.version !== 1
  )
    throw new Error(
      "Choose a Browser Arena replay file. Progress backups use Restore backup in settings.",
    );
  if (
    !keys(saved, ["format", "version", "playerName", "match"]) ||
    !name(saved.playerName, 18) ||
    !object(saved.match)
  )
    throw invalid();
  const match = saved.match;
  if (
    !keys(match, [
      "date",
      "mode",
      "winner",
      "crowns",
      "opponent",
      "opponentType",
      "practice",
      "practiceFormat",
      "replay",
    ]) ||
    typeof match.date !== "string" ||
    match.date.length > 40 ||
    (match.opponent !== undefined && !name(match.opponent, 64)) ||
    !object(match.replay)
  )
    throw invalid();
  const replay = match.replay;
  if (
    !keys(replay, [
      "version",
      "rulesFamily",
      "seed",
      "mode",
      "pacing",
      "deck",
      "enemyDeck",
      "levels",
      "hero",
      "evolution",
      "opponentEvolution",
      "towerTroop",
      "lesson",
      "battlefield",
      "collectorSkin",
      "towerLevel",
      "opponentTower",
      "actions",
      "duration",
      "perspective",
    ])
  )
    throw invalid();
  const record = {
    ...match,
    playerName: saved.playerName,
    id: Date.parse(match.date),
  } as RecordEntry;
  if (
    !validRecordEntry(record) ||
    !record.replay.actions.every(
      (action) =>
        object(action) &&
        keys(action, actionKeys) &&
        record.replay[action.team === "blue" ? "deck" : "enemyDeck"].includes(
          action.card,
        ) &&
        action.x >= 0.5 &&
        action.x <= 17.5 &&
        action.y >= 0.7 &&
        action.y <= 31.3,
    )
  )
    throw invalid();
  return { playerName: saved.playerName as string, record };
}

/** Keep downloaded recordings recognizable and safe to name on common filesystems. */
export function replayFileName(record: Pick<RecordEntry, "date" | "opponent">) {
  return exportFileName(
    "replay",
    new Date(record.date),
    record.opponent ?? "Royal Trainer",
  );
}

/** Whitelist one recording; never include progress, reward totals or room IDs. */
export function exportReplayFile(
  record: RecordEntry,
  playerName: string,
): string {
  const r = record.replay;
  const replay: Replay = {
    version: r.version,
    rulesFamily: r.rulesFamily ?? "origin",
    seed: r.seed,
    mode: r.mode,
    ...(r.pacing !== undefined ? { pacing: r.pacing } : {}),
    deck: [...r.deck],
    enemyDeck: [...r.enemyDeck],
    ...(r.levels?{levels:{...r.levels}}:{}),
    ...(r.hero?{hero:r.hero}:{}),
    ...(r.evolution?{evolution:r.evolution}:{}),
    ...(r.opponentEvolution ? { opponentEvolution: r.opponentEvolution } : {}),
    ...(r.collectorSkin && { collectorSkin: true as const }),
    ...(r.lesson && { lesson:r.lesson }),
    ...(r.battlefield !== undefined && { battlefield: r.battlefield }),
    ...(r.towerLevel!==undefined?{towerLevel:r.towerLevel}:{}),
    ...(r.opponentTower?{opponentTower:r.opponentTower}:{}),
    ...(r.towerTroop?{towerTroop:r.towerTroop}:{}),
    actions: Array.from(r.actions, ({ tick, team, card, x, y, ability }) => ({
      ...(ability && { ability }),
      tick,
      team,
      card,
      x,
      y,
    })),
    duration: r.duration,
    ...(r.perspective ? { perspective: r.perspective } : {}),
  };
  const match = {
    date: record.date,
    mode: record.mode,
    winner: record.winner,
    crowns: [...record.crowns],
    ...(record.opponent !== undefined ? { opponent: record.opponent } : {}),
    ...(record.opponentType !== undefined
      ? { opponentType: record.opponentType }
      : {}),
    ...(record.practice === true ? { practice: true } : {}),
    ...(record.practiceFormat ? { practiceFormat: record.practiceFormat } : {}),
    replay,
  };
  const file = {
    format: "browser-royale-replay",
    version: 1,
    playerName: record.playerName ?? playerName,
    match,
  };
  validateReplayFile(file);
  const output = JSON.stringify(file);
  checkReplaySize(output);
  return output;
}

function samePlay(actual: Action, recorded: Action) {
  // Ability origins come from simulated movement, so allow tiny differences
  // between browsers. Deployment coordinates are direct player input.
  const tolerance = actual.ability ? 1e-6 : 0;
  return (
    actual.tick === recorded.tick &&
    actual.team === recorded.team &&
    actual.card === recorded.card &&
    actual.ability === recorded.ability &&
    Math.abs(actual.x - recorded.x) <= tolerance &&
    Math.abs(actual.y - recorded.y) <= tolerance
  );
}

/** Validate shared files independently of the recoverable local history format.
 * Interrupted games can have a declared winner without a natural ending. */
export async function verifyReplay(
  record: RecordEntry,
  current: () => boolean = () => true,
) {
  const { replay } = record;
  const battle = new Battle({ replay });
  let start = performance.now();
  while (!battle.winner && battle.tick < replay.duration) {
    battle.step();
    if (battle.tick % 30 === 0 && performance.now() - start >= 4) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      if (!current()) return;
      start = performance.now();
    }
  }
  if (battle.tick !== replay.duration)
    throw new Error("The replay duration extends past the end of the battle.");
  const own = replay.perspective ?? "blue";
  const opponent = own === "blue" ? "red" : "blue";
  const winner =
    battle.winner === "draw" ? "draw" : battle.winner === own ? "blue" : "red";
  if (
    battle.actions.length !== replay.actions.length ||
    battle.actions.some((play, i) => !samePlay(play, replay.actions[i])) ||
    battle.players[own].crowns !== record.crowns[0] ||
    battle.players[opponent].crowns !== record.crowns[1] ||
    (battle.winner && winner !== record.winner)
  )
    throw new Error(
      "This replay contains invalid plays or a score that disagrees with the battle.",
    );
  return battle.winner ? ("natural" as const) : ("interrupted" as const);
}

export async function readSharedReplay(text: string, current?: () => boolean) {
  const shared = importReplayFile(text);
  shared.ending = await verifyReplay(shared.record, current);
  if (!shared.ending) return;
  return shared;
}
