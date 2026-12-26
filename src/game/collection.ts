import { lessons, validLesson } from "./training";
import cosmetics from "./apk-cosmetics.json" with { type: "json" };
import { isTowerTroop, towers, type TowerTroop } from "./tower-troops";
import { limits, objectives, type MasteryTally } from "./mastery";
import roadArt from "./apk-road-art.json" with { type: "json" };
import data from "./apk-collection.json" with { type: "json" };
import { STARTER_DECK, CARDS, CARD_MAP, type CardId } from "./cards";
import { isPlayableCard } from "./playable-cards";
import {
  arenas,
  arenaAt,
  chestName,
  creditGold,
  type Chest,
} from "./progression";
import type { Profile } from "./profile";

export const milestones = data.rewards;
export type Milestone = (typeof milestones)[number];
type Counts = Record<string, number>;
type Rarity = keyof typeof data.upgrades;
type BaseId = keyof typeof data.unlock;
const rarities = Object.keys(data.upgrades);
export interface Inventory {
  gems: number;
  prestige: number;
  crystals?: number;
  bank: number;
  copies: Counts;
  levels: Counts;
  wild: Counts;
  shards: Counts;
  wins: Counts;
  mastery?: Counts;
  tower: Counts;
  towerLevels?: Counts;
  opponentTower?: TowerTroop;
  claimed: number[];
  // Older saves record the threshold but not which card the player chose.
  roadChoices?: Record<number, string>;
  collectionClaimed?: number;
  // Ordered by lesson. A zero marks an opened chest, otherwise store the unlock time.
  lessonChests?: number[];
  lessonNameConfirmed?: boolean;
  equipped?: Partial<Record<CosmeticSlot, string>>;
  shop?: { day: number; slots: number[] };
}
export function emptyInventory(): Inventory {
  return {
    gems: data.gems,
    prestige: 0,
    bank: 0,
    copies: {},
    levels: {},
    wild: {},
    shards: {},
    wins: {},
    tower: {},
    claimed: [],
  };
}
const amount = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const shopSlot = (n: unknown): n is number => amount(n) && n <= 6;
function counts(value: unknown, valid: (key: string, n: number) => boolean) {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.entries(value).every(([id, n]) => amount(n) && valid(id, n))
  );
}
export type CosmeticSlot = "foreground" | "background" | "skin";
export function cosmetic(id: string) {
  return Object.hasOwn(cosmetics, id) ? cosmetics[id as keyof typeof cosmetics] : undefined;
}
function ownedCosmetic(bag: Inventory, slot: string, id: string) {
  return typeof id === "string" && cosmetic(id)?.slot === slot &&
    data.track.slice(0, bag.collectionClaimed ?? 0).some(
      r => r.key === id && (r.kind === "banner" || r.kind === "skin"),
    );
}
export function equipCosmetic(bag: Inventory, id: string, enabled: boolean) {
  const item = cosmetic(id);
  if (!item || !ownedCosmetic(bag, item.slot, id)) return null;
  const slot = item.slot as CosmeticSlot;
  const equipped = bag.equipped ??= {};
  if ((equipped[slot] === id) === enabled) return null;
  if (enabled) equipped[slot] = id;
  else delete equipped[slot];
  return item.title + (enabled ? " equipped" : " removed");
}
export function validInventory(value: unknown): value is Inventory {
  if (!value || typeof value !== "object") return false;
  const bag = value as Inventory;
  return (
    (bag.lessonNameConfirmed === undefined || typeof bag.lessonNameConfirmed === "boolean") &&
    (bag.lessonChests === undefined ||
      (Array.isArray(bag.lessonChests) && bag.lessonChests.length <= lessons.length &&
        bag.lessonChests.every(n => Number.isSafeInteger(n) && n >= 0))) &&
    (bag.shop === undefined ||
      (!!bag.shop &&
        amount(bag.shop.day) &&
        Array.isArray(bag.shop.slots) &&
        bag.shop.slots.every(shopSlot) &&
        new Set(bag.shop.slots).size === bag.shop.slots.length)) &&
    (bag.collectionClaimed === undefined ||
      (amount(bag.collectionClaimed) &&
        bag.collectionClaimed <= data.track.length)) &&
    (bag.equipped === undefined ||
      (!!bag.equipped && typeof bag.equipped === "object" && !Array.isArray(bag.equipped) &&
        Object.entries(bag.equipped).every(([slot,id]) => ownedCosmetic(bag,slot,id)))) &&
    (bag.crystals === undefined || amount(bag.crystals)) &&
    amount(bag.gems) &&
    amount(bag.prestige) &&
    amount(bag.bank) &&
    counts(bag.copies, isPlayableCard) &&
    counts(bag.shards, isPlayableCard) &&
    counts(
      bag.levels,
      (id, n) =>
        isPlayableCard(id) &&
        n <= data.upgrades[CARD_MAP[id].rarity].steps.length,
    ) &&
    counts(
      bag.wins,
      (id, n) => isPlayableCard(id) && n <= data.tasks[id as BaseId][0],
    ) &&
    (bag.mastery === undefined ||
      counts(bag.mastery, (key, n) => n <= (limits.get(key) ?? -1))) &&
    counts(bag.wild, (id) => rarities.includes(id)) &&
    counts(
      bag.tower,
      (id) => id === "Princess" || (id !== "princess" && isTowerTroop(id)),
    ) &&
    (bag.opponentTower === undefined || isTowerTroop(bag.opponentTower)) &&
    (bag.towerLevels === undefined ||
      counts(
        bag.towerLevels,
        (id, n) => isTowerTroop(id) && n <= towerTable(id).steps.length,
      )) &&
    Array.isArray(bag.claimed) &&
    new Set(bag.claimed).size === bag.claimed.length &&
    bag.claimed.every((t) => milestones.some((m) => m.at === t)) &&
    (bag.roadChoices === undefined ||
      (!!bag.roadChoices && typeof bag.roadChoices === "object" && !Array.isArray(bag.roadChoices) &&
        Object.entries(bag.roadChoices).every(([at, choice]) => {
          const reward = milestones.find(r => String(r.at) === at);
          return !!reward?.alt && bag.claimed.includes(reward.at) &&
            (choice === reward.key || choice === reward.alt);
        })))
  );
}

/** Keep everything this build understands. One unknown card or a lowered limit
 * must not cost a player the rest of the collection on the next save. */
export function recoverInventory(value: unknown): Inventory | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const saved = value as Record<string, unknown>;
  const bag = emptyInventory();
  const set = (field: string, next: unknown) => {
    const trial = { ...bag, [field]: next };
    if (!validInventory(trial)) return false;
    Object.assign(bag, trial);
    return true;
  };
  // Keep as much of a count as the limit allows. Dropping it would let its
  // rewards be earned again.
  const keep = (n: unknown, fits: (n: number) => boolean) => {
    if (!amount(n) || fits(n) || !fits(0)) return;
    let low = 0, high = n;
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      if (fits(middle)) low = middle;
      else high = middle;
    }
    fits(low);
  };
  for (const field of [
    "gems", "prestige", "crystals", "bank", "copies", "levels", "wild", "shards",
    "wins", "mastery", "tower", "towerLevels", "opponentTower", "lessonChests",
    "lessonNameConfirmed", "shop",
    // The last field of each pair depends on the first.
    "claimed", "roadChoices", "collectionClaimed", "equipped",
  ] satisfies (keyof Inventory)[]) {
    const item = saved[field];
    if (item === undefined || set(field, item)) continue;
    if (field === "shop") {
      // A new or repeated slot must not put today's purchases back on sale.
      const shop = item as Inventory["shop"];
      if (shop && amount(shop.day) && Array.isArray(shop.slots))
        set(field, { day: shop.day, slots: [...new Set(shop.slots.filter(shopSlot))] });
      continue;
    }
    if (field === "lessonChests" && Array.isArray(item)) {
      // The index identifies the lesson. Never shift a reward across a bad entry.
      const chests: number[] = [];
      for (const at of item) {
        if (!amount(at) || chests.length === lessons.length) break;
        chests.push(at);
      }
      if (chests.length) set(field, chests);
      continue;
    }
    if (Array.isArray(item)) {
      if (field === "claimed") for (const at of item) set(field, [...bag.claimed, at]);
    } else if (item && typeof item === "object") {
      for (const [key, entry] of Object.entries(item)) {
        const fits = (next: unknown) => set(field, { ...(bag[field] as object | undefined), [key]: next });
        if (!fits(entry)) keep(entry, fits);
      }
    } else keep(item, n => set(field, n));
  }
  return bag;
}

export function inventory(p: Profile) {
  return (p.inventory ??= emptyInventory());
}
export function rewardGold(p: Profile, n: number) {
  const added = creditGold(p, n);
  if (n > added) inventory(p).bank += n - added;
  return added;
}
export function takeBank(p: Profile) {
  const bag = inventory(p);
  const paid = creditGold(p, bag.bank);
  bag.bank -= paid;
  return paid;
}
export interface MasteryChange {
  id: CardId;
  kind: string;
  before: number;
  after: number;
  goal: number;
  gold: number;
}

export function masteryWins(p: Profile, played: readonly CardId[]): MasteryChange[] {
  const changes: MasteryChange[] = [];
  const bag = inventory(p);
  for (const id of new Set(played)) {
    if (!isPlayableCard(id)) continue;
    const [goal, gold] = data.tasks[id as BaseId];
    const next = (bag.wins[id] ?? 0) + 1;
    if (next > goal) continue;
    bag.wins[id] = next;
    const paid = next === goal ? gold : 0;
    bag.bank += paid;
    changes.push({ id, kind: "WinMatches", before: next - 1, after: next, goal, gold: paid });
  }
  return changes;
}
function upgradeMaterials(required: number, owned: number, availableWild: number, gemRate: number) {
  const wild = Math.min(availableWild, Math.max(0, required - owned));
  const missing = Math.max(0, required - owned - wild);
  return { wild, missing, gems: Math.ceil((missing * gemRate) / 100000) };
}

export function upgradeInfo(bag: Inventory, id: CardId) {
  const rarity = CARD_MAP[id].rarity;
  const steps = data.upgrades[rarity],
    index = bag.levels[id] ?? 0;
  const [required = 0, cost = 0, prestige = 0, gemRate = 0] =
    steps.steps[index] ?? [];
  // The first chest supplies one Knight. Count the starter toward this
  // tutorial upgrade only, without adding a tradable copy to the inventory.
  const starter = id === "knight" && lessonRequirement(bag) === "FuseSpell" ? 1 : 0;
  const owned = (bag.copies[id] ?? 0) + starter;
  return {
    rarity,
    level: steps.first + index,
    finalUpgrade: index + 1 === steps.steps.length,
    crystals: required ? conversion(rarity,index+1,Math.max(0,owned-required)) : 0,
    required,
    cost,
    prestige,
    owned,
    ...upgradeMaterials(required, owned, bag.wild[rarity] ?? 0, gemRate),
  };
}
export function upgradeAvailable(u: ReturnType<typeof upgradeInfo>, gold: number) {
  return u.required > 0 && !u.gems && gold >= u.cost;
}
// Capture the exact balances shown in the confirmation. A second tab can change
// the split between copies and Wild Cards without changing the gem cost.
export function upgradeQuote(p: Profile, order:
  {type:"upgrade";id:CardId} | {type:"towerUpgrade";id:TowerTroop}) {
  const bag = p.inventory ?? emptyInventory();
  const wallet = [p.gold, bag.prestige, bag.crystals ?? 0];
  if (order.type === "towerUpgrade") {
    const u = towerUpgradeInfo(bag,order.id);
    return JSON.stringify([order.type,order.id,...wallet,u.level,u.owned]);
  }
  const u = upgradeInfo(bag,order.id);
  return JSON.stringify([order.type,order.id,...wallet,u.level,u.owned,bag.gems,bag.wild[u.rarity] ?? 0]);
}

export function upgrade(p: Profile, id: CardId, level: number, gems: number) {
  if (!isPlayableCard(id)) return false;
  const bag = inventory(p),
    u = upgradeInfo(bag, id);
  if (
    !u.required ||
    level !== u.level ||
    u.gems !== gems ||
    bag.gems < gems ||
    p.gold < u.cost
  )
    return false;
  p.gold -= u.cost;
  bag.gems -= gems;
  bag.copies[id] = Math.max(0, u.owned - u.required);
  if (u.wild) bag.wild[u.rarity] -= u.wild;
  bag.levels[id] = (bag.levels[id] ?? 0) + 1;
  if (u.crystals) {
    bag.copies[id] = 0;
    grantCrystals(bag,u.crystals);
  }
  bag.prestige += u.prestige;
  return true;
}

// Local drops use independent streams. Reopening a slot or switching tabs cannot reroll it.
function roller(seed: number) {
  let n = seed >>> 0;
  return (limit: number) => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return Math.floor((n / 4294967296) * limit);
  };
}
function increment(counts: Counts, id: string, n: number) {
  counts[id] = (counts[id] ?? 0) + n;
}
export function lessonRequirement(bag?: Inventory) {
  const chests = bag?.lessonChests;
  if (!bag || !chests?.length) return;
  for (const step of lessons[chests.length - 1].after) {
    if (step === "ClaimChest" && chests[chests.length - 1]) return step;
    if (step === "FuseSpell" && !Object.values(bag.levels).some(n => n > 0)) return step;
    if (step === "EnterName" && !bag.lessonNameConfirmed) return step;
  }
}

export function finishLesson(p: Profile, id: number) {
  if (lessonRequirement(p.inventory)) return;
  if (!validLesson(id) || id !== (p.inventory?.lessonChests?.length ?? 0) + 1) return;
  const chests = inventory(p).lessonChests ??= [];
  chests.push(Date.now() + lessons[id - 1].reward.seconds * 1000);
  return id;
}

export function openLessonChest(p: Profile, id: number, capture?: CaptureChest) {
  const chests = p.inventory?.lessonChests;
  if (!validLesson(id) || !chests) return null;
  if (id === chests.length && lessonRequirement(p.inventory) === "EnterName") return null;
  const at = chests[id-1];
  if (!at || at > Date.now()) return null;
  const reward = lessons[id-1].reward;
  const roll = roller(at);
  const gold = reward.min * reward.count + roll((reward.max-reward.min)*reward.count+1);
  const cards = reward.cards.slice() as CardId[];
  // Training Camp has no epic or higher drops. Fill the random silver
  // chest with distinct stacks from the starter pool before assigning extras.
  if (!cards.length) {
    const rare = reward.rare && roll(reward.rare) < reward.count;
    while (cards.length < reward.stacks) {
      const rarity = rare && !cards.length ? "Rare" : "Common";
      const pool = STARTER_DECK.filter(id => CARD_MAP[id].rarity === rarity && !cards.includes(id));
      cards.push(pool[roll(pool.length)]);
    }
    while (cards.length < reward.count) cards.push(cards.at(-1)!);
  }
  chests[id-1] = 0;
  rewardGold(p, gold);
  const stacks: ChestStack[] = [];
  for (const id of new Set(cards)) {
    const count = cards.filter(card => card === id).length;
    appendReward(stacks, grantCard(inventory(p), id, count));
  }
  capture?.({ key: reward.seconds === 1 ? "wooden" : "silver", stacks });
  return [gold + " gold", ...stacks.map(stackLabel)].join(" · ");
}

function randomCard(
  arena: number,
  rarity: string,
  roll: ReturnType<typeof roller>,
) {
  const same = CARDS.filter((c) => c.rarity === rarity);
  const unlocked = same.filter((c) => data.unlock[c.id as BaseId] <= arena);
  const pool = unlocked.length ? unlocked : same;
  return pool[roll(pool.length)];
}
type CrystalSource = { copies: number; crystals: number } & (
  { kind: "card"; id: CardId } | { kind: "tower"; id: TowerTroop }
);
export type ChestStack = { count: number; name: string } & (
  { kind: "crystals"; id: "crystals"; sources: CrystalSource[] } | { kind: "card"; id: CardId } | { kind: "wild"; id: Rarity } | { kind: "tower"; id: TowerTroop }
);
export type RewardStack = ChestStack | { kind: "shards"; id: CardId; count: number; name: string };
// A transient record of the actual draws. Only the inventory changes are saved.
export interface ChestLoot {
  key: string;
  stacks: RewardStack[];
  tiers?: string[];
}
type CaptureChest = (loot: ChestLoot) => void;

function appendReward(stacks: ChestStack[], stack: ChestStack) {
  if (stack.kind === "crystals") {
    const currency = stacks.find(s => s.kind === "crystals");
    if (currency) {
      currency.count += stack.count;
      currency.sources.push(...stack.sources);
      return;
    }
  }
  stacks.push(stack);
}

function conversion(rarity: Rarity, upgrades: number, copies: number) {
  return upgrades >= data.upgrades[rarity].steps.length ? data.crystals[rarity] * copies : 0;
}

function grantCrystals(bag: Inventory, count: number) {
  bag.crystals = (bag.crystals ?? 0) + count;
}

// Keep the conversion breakdown on the receipt only. The save stores the total.
function convertStack(bag: Inventory, source: CrystalSource): ChestStack {
  grantCrystals(bag, source.crystals);
  return {kind:"crystals",id:"crystals",name:"Crystals",count:source.crystals,sources:[source]};
}

export function cardCrystals(bag: Inventory | undefined, id: CardId, count: number) {
  return conversion(CARD_MAP[id].rarity, bag?.levels[id] ?? 0, count);
}

function grantCard(bag: Inventory, id: CardId, count: number): ChestStack {
  const card = CARD_MAP[id];
  const crystals = cardCrystals(bag, id, count);
  if (crystals) return convertStack(bag, {kind:"card", id, copies:count, crystals});
  increment(bag.copies,id,count);
  return {kind:"card",id,name:card.name,count};
}

const stackLabel = (s:ChestStack) => s.count + " × " + s.name;
type Drop = keyof typeof data.drops;
function chestCardCount(key: Drop, arena: number): number {
  const drop = data.drops[key];
  if (key === "ChampionChest") return 1;
  return Math.floor(drop.count * (drop.fixed ? 1 : arenas[arena - 1].multiplier / 100));
}

const victoryDrops = { wooden: "FreeNoUnlock", silver: "SilverNoUnlock", star: "Star" } as const;

export function victoryCardInfo(name: ReturnType<typeof chestName>, arena: number) {
  if (name !== "wooden" && name !== "silver" && name !== "star") return;
  const key = victoryDrops[name];
  const rates = data.drops[key].arenaWild && data.wildRates[String(arena) as keyof typeof data.wildRates];
  return { count: chestCardCount(key, arena), rates };
}

function chestContents(
  p: Profile,
  key: Drop,
  arena: number,
  seed: number,
  includeGold: boolean,
  stacksOut?: ChestStack[],
) {
  const bag = inventory(p),
    drop = data.drops[key],
    roll = roller(seed);
  const count = chestCardCount(key, arena);
  const items: Counts = {};
  if (includeGold && drop.gold) {
    const gold = count * drop.gold + roll(count * (drop.high - drop.gold) + 1);
    rewardGold(p, gold);
    items.gold = gold;
  }
  const rewards: ChestStack[] = [];
  const wild = (rarity: Rarity, copies: number) => {
    increment(bag.wild, rarity, copies);
    const existing = rewards.find(s=>s.kind==="wild" && s.id===rarity);
    if (existing) existing.count += copies;
    else rewards.push({kind:"wild",id:rarity,name:rarity+" Wild Card",count:copies});
  };
  // Reserve guaranteed Wild Cards before rolling the remaining copies.
  let randomCount = count;
  for (const [rarity, copies] of Object.entries<number>(drop.fixedWild)) {
    wild(rarity as Rarity, copies);
    randomCount -= copies;
  }
  const stacks = Math.min(randomCount, Math.max(1, drop.stacks));
  const pools = new Map<Rarity, typeof CARDS[number][]>();
  for (const card of CARDS) {
    if (data.unlock[card.id as BaseId] > arena) continue;
    const pool = pools.get(card.rarity);
    if (pool) pool.push(card);
    else pools.set(card.rarity,[card]);
  }
  const tiers = ["Champion","Legendary","Epic","Rare","Common"] as const;
  const groups: { rarity: Rarity; copies: number }[] = [];
  let left = randomCount;
  for (const [j, chance] of drop.chances.entries()) {
    const rarity = tiers[j];
    if (!chance || !left || !pools.has(rarity)) continue;
    const copies = Math.min(left, Math.floor((randomCount + roll(chance)) / chance));
    // Leave a slot for the remaining copies when the rarity rolls fill the chest.
    if (!copies || (groups.length + 1 === stacks && copies < left)) continue;
    groups.push({rarity, copies});
    left -= copies;
  }
  if (left) groups.push({
    rarity: key === "ChampionChest" ? tiers.find(r=>pools.has(r))! : "Common",
    copies:left,
  });
  // DifferentSpells counts distinct cards. Only split groups that can
  // supply another unlocked card, then draw without replacement.
  while (groups.length < stacks) {
    let largest: typeof groups[number] | undefined;
    for (const group of groups) {
      if (group.copies <= (largest?.copies ?? 1)) continue;
      if (groups.filter(g=>g.rarity === group.rarity).length < pools.get(group.rarity)!.length)
        largest = group;
    }
    if (!largest) break;
    const copies = Math.floor(largest.copies / 2);
    largest.copies -= copies;
    groups.push({ rarity: largest.rarity, copies });
  }
  const rates = drop.arenaWild && data.wildRates[String(arena) as keyof typeof data.wildRates];
  for (const { rarity, copies } of groups) {
    if (rates && rates[rarity] && roll(10000) < rates[rarity]) {
      wild(rarity, copies);
      continue;
    }
    const pool = pools.get(rarity)!;
    const [card] = pool.splice(roll(pool.length),1);
    appendReward(rewards, grantCard(bag, card.id, copies));
  }
  stacksOut?.push(...rewards);
  return [...Object.entries(items).map(([name, n]) => n + " × " + name), ...rewards.map(stackLabel)];
}
function towerPool(arena: number, rarity: string) {
  return towerIds.filter(id => towers[id].rarity === rarity && data.towerArena[id] <= arena);
}

export function towerChances(arena: number) {
  const weights = data.towerDrops[String(arena) as keyof typeof data.towerDrops];
  const entries = Object.entries<number[]>(weights);
  const total = entries.reduce((sum, [, [weight]]) => sum + weight, 0);
  return entries.flatMap(([rarity, [weight, min, max]]) => {
    const pool = towerPool(arena, rarity);
    return pool.map(id => ({
      id, min, max, percent: 100 * weight / total / pool.length,
    }));
  });
}

export function victoryCards(p: Profile, chest: Chest, stacksOut?: ChestStack[]) {
  if (typeof chest === "string") return [];
  const { arena, index, roll } = chest,
    name = chestName(chest);
  if (name === "tower") {
    const options: Record<string, number[]> =
      data.towerDrops[String(arena) as keyof typeof data.towerDrops];
    const random = roller(roll ^ Math.imul(index + 1, 2654435761));
    let ticket = random(
      Object.values(options).reduce((sum, [weight]) => sum + weight, 0),
    );
    const [rarity, [, min, max]] = Object.entries(options).find(
      ([, [weight]]) => (ticket -= weight) < 0,
    )!;
    const pool = towerPool(arena, rarity);
    const id = pool[random(pool.length)];
    const n = min + random(max - min + 1);
    const bag = inventory(p);
    const crystals = conversion(towers[id].rarity as Rarity,bag.towerLevels?.[id] ?? 0,n);
    if (!crystals) increment(bag.tower, towerKey(id), n);
    const stack: ChestStack = crystals ? convertStack(bag, {kind:"tower", id, copies:n, crystals}) : {kind:"tower",id,count:n,name:towers[id].name};
    stacksOut?.push(stack);
    return [stackLabel(stack)];
  }
  return chestContents(
    p,
    name === "wooden" || name === "silver" ? victoryDrops[name] : victoryDrops.star,
    arena,
    roll ^ Math.imul(index + 1, 2654435761),
    false, stacksOut,
  );
}

function lucky(p: Profile, r: Pick<Milestone, "key" | "at">, arena: number, capture?: CaptureChest) {
  const bag = inventory(p),
    box = data.rolls[r.key as keyof typeof data.rolls],
    roll = roller(Math.imul(r.at, 2654435761));
  let i = 0;
  const tiers = [box.tiers[i]];
  for (let spin = 0; spin < box.spins; spin++) {
    if (roll(100) < box.chances[i]) i++;
    tiers.push(box.tiers[i]);
  }
  const record = (stacks: RewardStack[]) => capture?.({ key: r.key, stacks, tiers });
  const tier = box.tiers[i];
  if (tier === "EVO_Shard_5Star") {
    const id = data.shardPool[roll(data.shardPool.length)] as CardId;
    increment(bag.shards, id, 6);
    const name = CARD_MAP[id].name + " shards";
    record([{ kind: "shards", id, name, count: 6 }]);
    return "6 × " + name;
  }
  const choices: Record<string, Counts> = data.amounts[tier as Rarity];
  while (!choices[arena] && arena > 0) arena--;
  const options = Object.entries(choices[arena]).filter(
    ([id]) =>
      id === "Gold" || rarities.includes(id.replace(/^(Card|Wildcard)/, "")),
  );
  const [kind, n] = options[roll(options.length)];
  if (kind === "Gold") {
    rewardGold(p, n);
    record([]);
    return n + " gold";
  }
  if (kind.startsWith("Wildcard")) {
    const rarity = kind.slice(8) as Rarity;
    increment(bag.wild, rarity, n);
    record([{ kind: "wild", id: rarity, name: rarity + " Wild Card", count: n }]);
    return n + " × " + rarity + " Wild Card";
  }
  const card = randomCard(arena, kind.slice(4), roll);
  const stack = grantCard(bag, card.id, n);
  record([stack]);
  return stackLabel(stack);
}

export function roadChest(key: string) {
  return Object.hasOwn(roadArt, key) ? roadArt[key as keyof typeof roadArt] : undefined;
}

export function milestoneLabel(r: Omit<Milestone, "alt">, key = r.key) {
  const chest = roadChest(key);
  if (chest && (r.kind === "box" || r.kind === "chest")) return chest.title;
  switch (r.kind) {
    case "card":
      return r.amount + " × " + CARD_MAP[key as CardId].name;
    case "shards":
      return r.amount + " × " + CARD_MAP[key as CardId].name + " shards";
    case "wild":
      return r.amount + " × " + key + " Wild Card";
    case "banner":
    case "skin":
      return cosmetic(key)?.title ?? key;
    case "emote":
      return key + " emote";
    case "gems":
      return r.amount + " gems";
    case "box":
      return key === "EVO_Shard_5Star"
        ? "Evolution shard chest"
        : "Lucky chest";
    default:
      return (
        key
          .split("_")[0]
          .replace(/([a-z])([A-Z])/g, "$1 $2")
          .replace(/ Chest$/, "") + " chest"
      );
  }
}
export function claimMilestone(p: Profile, at: number, choice: string, capture?: CaptureChest) {
  const r = milestones.find((m) => m.at === at);
  if (
    !r ||
    at > Math.max(p.best, p.trophies) ||
    p.inventory?.claimed.includes(at) ||
    (choice !== r.key && (!r.alt || choice !== r.alt))
  )
    return null;
  const bag = inventory(p),
    arena = arenaAt(at).number;
  let receipt = milestoneLabel(r, choice);
  switch (r.kind) {
    case "card":
      receipt = stackLabel(grantCard(bag,choice as CardId,r.amount));
      break;
    case "shards":
      increment(bag.shards, choice, r.amount);
      break;
    case "wild":
      increment(bag.wild, choice, r.amount);
      break;
    case "gems":
      bag.gems += r.amount;
      break;
    case "chest": {
      const stacks: ChestStack[] = [];
      receipt = chestContents(
        p,
        choice as Drop,
        arena,
        Math.imul(at, 2654435761),
        true, stacks,
      ).join(", ");
      capture?.({ key: choice, stacks });
      break;
    }
    case "box":
      receipt = lucky(p, r, arena, capture);
      break;
    case "emote":
      break; // The milestone ID is the permanent entitlement.
    default:
      return null;
  }
  if (r.alt) (bag.roadChoices ??= {})[at] = choice;
  bag.claimed.push(at);
  return receipt;
}

// Free access to the practice roster doesn't confer collection ownership.
export const collectionTrack = data.track;
// Local completion bonus. Derive it on read so existing upgrades count once,
// including saves created before the full reward track was reachable.
export const maxLevelBonus = 4;
function levelPoints(table: (typeof data.upgrades)[Rarity], upgrades = 0) {
  return table.first + upgrades + (upgrades === table.steps.length ? maxLevelBonus : 0);
}
export function collectionScore(bag: Inventory) {
  let score = 0;
  for (const { id, rarity } of CARDS) {
    if (STARTER_DECK.includes(id) || bag.copies[id] || bag.levels[id])
      score += levelPoints(data.upgrades[rarity], bag.levels[id]);
    if ((bag.shards[id] ?? 0) >= 6) score += data.evoPoints;
  }
  for (const id of towerIds) {
    if (id === "princess" || bag.tower[towerKey(id)] || bag.towerLevels?.[id])
      score += levelPoints(towerTable(id), bag.towerLevels?.[id]);
  }
  return score;
}

export function claimCollection(p: Profile, at: number, capture?: CaptureChest) {
  const bag = inventory(p);
  const index = bag.collectionClaimed ?? 0;
  const reward = collectionTrack[index];
  if (!reward || reward.at !== at || collectionScore(bag) < at) return null;
  let receipt = milestoneLabel(reward);
  if (reward.kind === "gems") bag.gems += reward.amount;
  if (reward.kind === "wild") increment(bag.wild, reward.key, reward.amount);
  if (reward.kind === "box")
    receipt = lucky(p, { ...reward, at: -at }, reward.arena, capture);
  // Banners and skins are owned by virtue of the saved cursor.
  bag.collectionClaimed = index + 1;
  return receipt;
}

type Offer = {
  slot: number;
  kind: "gold" | "gems" | "card" | "chest";
  card?: CardId;
  count: number;
  gold: number;
  gems: number;
};
export const shopDay = () => Math.floor(Date.now() / 86400000);
const rotation = Object.entries(data.shop.free).flatMap(([key, n]) =>
  Array<string>(n).fill(key),
);

// The package supplies frequencies and prices. Use a stable UTC schedule locally.
// Multiplication by seven permutes all 30 days without grouping identical gifts.
export function shopOffers(p: Profile, day = shopDay()) {
  const cycle = day % rotation.length,
    free = rotation[(cycle * 7) % rotation.length];
  const trophies = Math.max(p.best, p.trophies);
  const arena = arenaAt(trophies).number;
  const config = data.shop.arenas[arena];
  // Use the highest reached breakpoint once. Sunday gifts have a separate table.
  let epicOffset = 0;
  for (const [threshold, offset] of data.shop.epicOffsets) {
    if (trophies < threshold) break;
    epicOffset = offset;
  }
  const roll = roller(Math.imul(day + 1, 2654435761));
  const offers: Offer[] = [];
  const add = (
    slot: number,
    kind: Offer["kind"],
    count: number,
    card?: CardId,
    gold = 0,
    gems = 0,
  ) => {
    offers.push({ slot, kind, count, card, gold, gems });
  };
  const stack = (slot: number, rarity: Rarity, count: number) => {
    const pool = CARDS.filter(
      (c) =>
        c.rarity === rarity &&
        data.unlock[c.id as BaseId] <= arena &&
        !offers.some((o) => o.card === c.id),
    );
    if (!pool.length) return;
    add(
      slot,
      "card",
      count,
      pool[roll(pool.length)].id,
      slot === 0 || slot === 6
        ? 0
        : count * data.shop.prices[rarity as keyof typeof data.shop.prices],
    );
  };
  if (free === "Gold") add(0, "gold", config.Gold_Free[0]);
  else if (free === "Gems") add(0, "gems", config.Gem_Free[0]);
  else if (free === "Chest") add(0, "chest", 1);
  else if (free === "Common_Stacks")
    stack(0, "Common", config.Free_Common_Stack_Size[0]);
  else stack(0, "Rare", config.Free_Rare_Stack_Size[0]);
  if (day % 7 === 3) stack(6, "Epic", config.Epic_Sunday_Stack_Size[0]);
  for (const [index, rarity] of (
    ["Common", "Rare", "Epic"] as const
  ).entries()) {
    const sizes = config[`${rarity}_Stack_Size`];
    const count = sizes[roll(sizes.length)] + (rarity === "Epic" ? epicOffset : 0);
    stack(index + 1, rarity, count);
  }
  if (cycle % (rotation.length / data.shop.legendary) === 0)
    stack(4, "Legendary", 1);
  const [gold, gems] = config.Gold_Purchase;
  add(5, "gold", gold, undefined, 0, gems);
  const saved = p.inventory?.shop;
  return offers.map((o) => {
    const crystals = o.card
      ? cardCrystals(p.inventory, o.card, o.count)
      : 0;
    const banked = o.kind === "gold" ? o.count - creditGold({ gold: p.gold }, o.count) : 0;
    const label = o.card
      ? o.count + " × " + CARD_MAP[o.card].name
      : o.kind === "chest" ? "Free chest" : o.count + " " + o.kind;
    return {
      ...o,
      arena,
      day,
      label: crystals ? label + " → " + crystals + " Crystals" : label,
      banked,
      crystals,
      // The purchase preview also quotes the destination level and copy balance.
      token: [day, arena, o.slot, o.kind, o.card, o.count, o.gold, o.gems, crystals, banked,
        ...(o.card && o.gold ? [p.inventory?.levels[o.card] ?? 0, p.inventory?.copies[o.card] ?? 0] : []),
      ].join("-"),
      sold: !!saved &&
        (saved.day > day || (saved.day === day && saved.slots.includes(o.slot))),
    };
  });
}

export function buyOffer(p: Profile, token: string, quotedBalance?: number, capture?: CaptureChest) {
  const o = shopOffers(p).find((x) => x.token === token);
  if (
    !o ||
    o.sold ||
    // A second tab may have changed the displayed balance since confirmation opened.
    (quotedBalance !== undefined && quotedBalance !== (o.gold ? p.gold : p.inventory?.gems ?? data.gems)) ||
    p.gold < o.gold ||
    (p.inventory?.gems ?? data.gems) < o.gems
  )
    return null;
  const bag = inventory(p);
  if (bag.shop?.day !== o.day) bag.shop = { day: o.day, slots: [] };
  bag.shop.slots.push(o.slot);
  p.gold -= o.gold;
  bag.gems -= o.gems;
  if (o.kind === "card") grantCard(bag,o.card!,o.count);
  else if (o.kind === "gold") rewardGold(p, o.count);
  else if (o.kind === "gems") bag.gems += o.count;
  else {
    const stacks: ChestStack[] = [];
    const items = chestContents(p, "FreeNoUnlock", o.arena, Math.imul(o.day, 2654435761), true, stacks);
    capture?.({ key: "wooden", stacks });
    return items.join(" · ");
  }
  return o.banked ? `${o.label} · ${o.banked} banked` : o.label;
}

const towerIds = Object.keys(towers) as TowerTroop[];
const towerKey = (id: TowerTroop) => (id === "princess" ? "Princess" : id);
const towerTable = (id: TowerTroop) =>
  data.upgrades[towers[id].rarity as Rarity];
export function towerUpgradeInfo(bag: Inventory, id: TowerTroop) {
  const table = towerTable(id),
    index = bag.towerLevels?.[id] ?? 0;
  const [required = 0, cost = 0, prestige = 0] = table.steps[index] ?? [];
  return {
    level: table.first + index,
    finalUpgrade: index + 1 === table.steps.length,
    crystals: required ? conversion(towers[id].rarity as Rarity,index+1,
      Math.max(0,(bag.tower[towerKey(id)] ?? 0)-required)) : 0,
    required,
    cost,
    prestige,
    owned: bag.tower[towerKey(id)] ?? 0,
  };
}
// A troop card and a tower troop may share an ID (Princess). Keep their
// copy balances separate and never apply wild cards or gems to a tower.
export type UpgradeTarget = { card: CardId } | { tower: TowerTroop };

export function upgradePath(bag: Inventory, target: UpgradeTarget, gold: number) {
  const rarity = "card" in target ? CARD_MAP[target.card].rarity : towers[target.tower].rarity as Rarity;
  const { first, steps } = data.upgrades[rarity];
  const { level, owned } = "card" in target ? upgradeInfo(bag, target.card) : towerUpgradeInfo(bag, target.tower);
  const total = { cost: 0, required: 0, copies: 0, wild: 0, missing: 0, gems: 0, prestige: 0, crystals: 0 };
  const path = [];
  let reachable = level;
  // Each purchase spends actual copies first. Round the gem price at each
  // step, since the rate can change even within one rarity.
  for (let i = level - first; i < steps.length; i++) {
    const [required, cost, prestige, gemRate] = steps[i];
    const copies = Math.min(owned - total.copies, required);
    const { wild, missing, gems } = "card" in target
      ? upgradeMaterials(required, copies, (bag.wild[rarity] ?? 0) - total.wild, gemRate)
      : { wild: 0, missing: required - copies, gems: 0 };
    total.cost += cost;
    total.required += required;
    total.copies += copies;
    total.wild += wild;
    total.missing += missing;
    total.gems += gems;
    total.prestige += prestige;
    total.crystals = conversion(rarity, i + 1, owned - total.copies);
    const next = first + i + 1;
    if (total.cost <= gold && total.gems <= bag.gems && ("card" in target || !total.missing))
      reachable = next;
    path.push({ level: next, required, cost, wild, gems, total: { ...total } });
  }
  return { first, level, max: first + steps.length, reachable, path, rarity };
}

export function upgradeTower(p: Profile, id: TowerTroop, level: number) {
  if (!isTowerTroop(id)) return null;
  const bag = inventory(p),
    u = towerUpgradeInfo(bag, id);
  if (
    u.level !== level ||
    !u.required ||
    u.owned < u.required ||
    p.gold < u.cost
  )
    return null;
  p.gold -= u.cost;
  bag.tower[towerKey(id)] -= u.required;
  bag.prestige += u.prestige;
  const levels = (bag.towerLevels ??= {});
  levels[id] = (levels[id] ?? 0) + 1;
  if (u.crystals) {
    bag.tower[towerKey(id)] = 0;
    grantCrystals(bag,u.crystals);
  }
  return towers[id].name + " upgraded to level " + (level + 1);
}

// Only a completed ranked battle advances banked mastery. Match levels never
// bypass collection requirements, including in level-11 tournament play.
export function settleMastery(
  p: Profile,
  deck: readonly CardId[],
  tally: MasteryTally,
): MasteryChange[] {
  const changes: MasteryChange[] = [];
  const bag = inventory(p);
  for (const id of new Set(deck)) {
    if ((bag.wins[id] ?? 0) < 3) continue;
    const level = upgradeInfo(bag, id).level;
    for (const task of objectives(id)) {
      if (level < task.level) continue;
      const key = id + "/" + task.kind;
      const delta = Math.floor(tally.counts.get(key) ?? 0);
      if (!Number.isSafeInteger(delta) || delta <= 0) continue;
      const scores = (bag.mastery ??= {});
      const current = scores[key] ?? 0;
      const next = Math.min(limits.get(key)!, current + delta);
      if (next === current) continue;
      let paid = 0;
      for (const [goal, gold] of task.tiers)
        if (current < goal && goal <= next) paid += gold;
      bag.bank += paid;
      scores[key] = next;
      const goal = task.tiers.find(([target]) => target >= next)![0];
      changes.push({ id, kind: task.kind, before: current, after: next, goal, gold: paid });
    }
  }
  return changes;
}
