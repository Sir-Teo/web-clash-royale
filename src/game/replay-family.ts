/** Cards understood by the historical local rules family (frozen local main 3a488e0). */
export const LOCAL_REPLAY_CARDS: ReadonlySet<string> = new Set([
  "knight",
  "archers",
  "giant",
  "musketeer",
  "three-musketeers",
  "mini-pekka",
  "fireball",
  "arrows",
  "goblins",
  "spear-goblins",
  "skeletons",
  "skeleton-army",
  "bomber",
  "valkyrie",
  "hog-rider",
  "baby-dragon",
  "minions",
  "minion-horde",
  "witch",
  "wizard",
  "prince",
  "pekka",
  "balloon",
  "cannon",
  "tesla",
  "zap",
  "freeze",
  "poison",
  "rage",
  "rocket",
]);

/** Only the local branch wrote these portable wrappers or record metadata.
 * Bare engine recordings have no reliable provenance and keep the origin default.
 */
export function migrateLocalRecord(value: unknown, portable = false): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const record = value as Record<string, unknown>;
  const replay = record.replay;
  if (!replay || typeof replay !== "object" || Array.isArray(replay))
    return value;
  const r = replay as Record<string, unknown>;
  if (
    r.rulesFamily !== undefined ||
    !Number.isInteger(r.version) ||
    (r.version as number) < 1 ||
    (r.version as number) > 5 ||
    (!portable &&
      record.playerName === undefined &&
      record.opponentType === undefined)
  )
    return value;
  return { ...record, replay: { ...r, rulesFamily: "local" } };
}
