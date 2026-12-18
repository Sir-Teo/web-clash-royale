import tables from "./apk-progression.json" with { type: "json" };

export const { startingGold, goldCap, trophyCap, arenas, road } = tables;
export const cycleLength = tables.cycle.length;
const labels = {
  FreeNoUnlock: "wooden",
  SilverNoUnlock: "silver",
  Star: "star",
  TowerTroopCycleChest: "tower",
} as const;

type LegacyChest = "silver" | "gold" | "magical";
// Capture the arena and roll at award time. Opening later or reloading can't reroll a slot.
export type Chest =
  | LegacyChest
  | { index: number; arena: number; roll: number; readyAt?: number };
export function validChest(value: unknown): value is Chest {
  if (typeof value === "string")
    return ["silver", "gold", "magical"].includes(value);
  if (!value || typeof value !== "object") return false;
  const { index, arena, roll, readyAt } = value as Exclude<Chest, string>;
  return (
    Number.isInteger(index) &&
    index >= 0 &&
    index < cycleLength &&
    Number.isInteger(arena) &&
    arena >= 1 &&
    arena <= arenas.length &&
    Number.isInteger(roll) &&
    roll >= 0 &&
    roll <= 0xffffffff &&
    (readyAt === undefined ||
      (Number.isSafeInteger(readyAt) &&
        readyAt > 0 &&
        readyAt <= 8640000000000000 &&
        tables.chests[source(index)].seconds > 0))
  );
}

export function arenaAt(trophies: number) {
  return arenas.find((a) => trophies < a.upper) ?? arenas[arenas.length - 1];
}

// Equal-rated local opponents use the original browser game's 30-trophy stake.
// Interpolate the package's loss breakpoints and respect the current arena gate.
export function ladderResult(
  current: number,
  best: number,
  winner: "blue" | "red" | "draw",
) {
  const arena = arenaAt(current);
  const share = Math.min(
    1,
    (current - arena.floor) / (arena.upper - arena.floor),
  );
  const loss = Math.round(
    (30 * (arena.loss + share * (arena.upperLoss - arena.loss))) / 100,
  );
  const trophies =
    winner === "blue"
      ? Math.max(0, Math.min(30, trophyCap - current))
      : winner === "red"
        ? -Math.min(loss, current - arena.demotion) || 0
        : 0;
  const milestones = road.filter(
    (r) =>
      r.trophies > Math.max(best, current) && r.trophies <= current + trophies,
  );
  return {
    trophies,
    gold: milestones.reduce(
      (total, r) => total + r.gold,
      winner === "blue" ? arena.gold : 0,
    ),
  };
}

export function creditGold(wallet: { gold: number }, amount: number) {
  const paid = Math.max(0, Math.min(amount, goldCap - wallet.gold));
  wallet.gold += paid;
  return paid;
}

const source = (index: number) => tables.cycle[index] as keyof typeof labels;
export function unlockSeconds(slot: Chest) {
  return typeof slot === "string"
    ? 0
    : tables.chests[source(slot.index)].seconds;
}
export function unlockRemaining(slot: Chest, now = Date.now()) {
  if (typeof slot === "string" || !slot.readyAt) return unlockSeconds(slot);
  return Math.max(0, Math.ceil((slot.readyAt - now) / 1000));
}
export function nextChestPriceChange(seconds: number) {
  const rate = tables.chestGemsPerHour;
  return Math.floor((Math.ceil(seconds * rate / 3600) - 1) * 3600 / rate);
}
export function chestSpeedUp(slot: Chest, now = Date.now()) {
  if (typeof slot === "string" || !slot.readyAt) return;
  const seconds = unlockRemaining(slot, now);
  return {
    token: [slot.index, slot.arena, slot.roll, slot.readyAt].join("/"),
    seconds,
    gems: Math.ceil(seconds * tables.chestGemsPerHour / 3600),
  };
}
export type ChestQuote = NonNullable<ReturnType<typeof chestSpeedUp>> & { quotedBalance?: number };
export const chestName = (chest: Chest) =>
  typeof chest === "string" ? chest : labels[source(chest.index)];
export type ChestName = ReturnType<typeof chestName>;
export function chestTitle(name: ChestName) {
  if (name === "gold" || name === "magical")
    return name === "gold" ? "Gold Chest" : "Magical Chest";
  const source = (Object.keys(labels) as (keyof typeof labels)[]).find(
    (k) => labels[k] === name,
  )!;
  return tables.chests[source].title;
}
export const chestArt = (name: ChestName) =>
  name === "magical" || name === "gold" ? name : "cycle-" + name;

export function chestGold(slot: Chest) {
  // Preserve the amount promised by saves created before the package migration.
  if (typeof slot === "string")
    return { silver: 150, gold: 350, magical: 750 }[slot];
  const [minimum, maximum] = chestGoldRange(slot);
  return minimum + (slot.roll % (maximum - minimum + 1));
}

export function chestGoldRange(slot: Exclude<Chest, string>) {
  const arena = arenas[slot.arena - 1];
  const reward = tables.chests[source(slot.index)];
  // Tower chest gold is a single roll over the arena's support range.
  if (reward.fixed) return [arena.supportMin, arena.supportMax] as const;
  const count = Math.floor((reward.cards * arena.multiplier) / 100);
  return [count * reward.low, count * reward.high] as const;
}

// The cycle advances only when a ranked victory actually awards a chest.
export function victoryCycle(arena: number, cursor: number) {
  const types = new Map<ReturnType<typeof chestName>, { index: number; count: number; distance: number }>();
  for (let distance = 0; distance < cycleLength; distance++) {
    const index = (cursor + distance) % cycleLength;
    const name = chestName({ arena, index, roll: 0 });
    const known = types.get(name);
    if (known) known.count++;
    else types.set(name, { index, count: 1, distance });
  }
  return Array.from(types, ([name, { index, count, distance }]) => {
    const slot = { arena, index, roll: 0 };
    return {
      name, count, distance,
      gold: chestGoldRange(slot),
      seconds: unlockSeconds(slot),
    };
  });
}
