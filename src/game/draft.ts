import data from "./apk-drafts.json" with { type: "json" };
import { CARD_MAP, type CardId } from "./cards";
import type { Evolution } from "./evolutions";
import { validDeck } from "./playable-cards";

export type Format = "draft" | "picks" | "classic";
export const formats = {
  draft: "Draft",
  picks: "Mega Draft",
  classic: "Classic decks",
};
export const draftDescriptions = data.descriptions;
export const classicDecks = Object.values(data.classic) as CardId[][];

export type ClassicPool = "all" | keyof typeof data.rotations;
export const classicLabels: Record<ClassicPool, string> = {
  all: "Classic mix",
  friendly: "Friendly",
  second: "Friendly II",
  champions: "Champions",
  helsinki: "Helsinki 2016",
  kings: "King’s Cup 1",
  evolution: "Evolution",
};

const presets: Record<string, CardId[]> = { ...data.classic, ...data.events } as Record<string, CardId[]>;
const titles: Record<string, string> = { ...data.classicNames, ...data.eventNames };
const classicNames = new Map(
  Object.entries(presets).map(([key, deck]) => [deck.join(","), titles[key]]),
);
const classicForms = new Map(
  Object.entries(data.evolutions).map(([key, card]) => [presets[key].join(","), card as Evolution]),
);

export function classicEvolution(deck: readonly CardId[]) {
  return classicForms.get(deck.join(","));
}

const rotations = new Map<ClassicPool, CardId[][]>([["all", classicDecks]]);
for (const [key, ids] of Object.entries(data.rotations))
  rotations.set(key as ClassicPool, ids.map(id => presets[id]));

export function classicRotation(pool: ClassicPool) {
  return rotations.get(pool)!;
}

export function classicDeckName(deck: readonly CardId[]) {
  return classicNames.get(deck.join(","));
}

export function draftPool(format: "draft" | "picks", seed: number) {
  const random = (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  };
  function shuffle<T>(values: T[]) {
    const array = values.slice();
    for (let i = array.length - 1; i > 0; i--) {
      const j = random(i + 1);
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }
  const groups =
    format === "picks"
      ? Object.entries(data.quotas)
      : shuffle([...data.required, ...shuffle(data.optional).slice(0, 3)]).map(
          (key) => [key, 2] as const,
        );
  // Some choices belong to several categories. Reassign earlier slots if
  // necessary to fulfill every category without offering duplicate cards.
  const slots = groups.flatMap(([key, count]) =>
    Array.from({ length: count }, () =>
      shuffle(data.pools[key as keyof typeof data.pools] as CardId[]),
    ),
  );
  const assigned = new Map<CardId, number>();
  const pool: CardId[] = [];
  function fill(index: number, seen: Set<CardId>): boolean {
    for (const card of slots[index]) {
      if (seen.has(card)) continue;
      seen.add(card);
      const other = assigned.get(card);
      if (other !== undefined && !fill(other, seen)) continue;
      assigned.set(card, index);
      pool[index] = card;
      return true;
    }
    return false;
  }
  for (let i = 0; i < slots.length; i++)
    if (!fill(i, new Set())) throw Error("Insufficient draft cards");
  return format === "picks" ? shuffle(pool) : pool;
}

export class Draft {
  readonly player: CardId[] = [];
  readonly rival: CardId[] = [];
  readonly pool: CardId[];
  constructor(
    readonly format: Format,
    seed: number,
    classicPool: ClassicPool = "all",
  ) {
    this.pool = format === "classic" ? [] : draftPool(format, seed);
    if (format === "classic") {
      const decks = classicRotation(classicPool);
      const first = seed % decks.length;
      const second =
        (first +
          1 +
          (Math.floor(seed / decks.length) %
            (decks.length - 1))) %
        decks.length;
      this.player.push(...decks[first]);
      this.rival.push(...decks[second]);
    }
  }
  get complete() {
    return validDeck(this.player) && validDeck(this.rival);
  }
  get choices() {
    return this.complete
      ? []
      : this.format === "draft"
        ? this.pool.slice(0, 2)
        : this.pool.slice();
  }
  private bot(choices: CardId[]) {
    const score = (id: CardId) => {
      const c = CARD_MAP[id];
      const needSpell = !this.rival.some(
        (card) => CARD_MAP[card].kind === "spell",
      );
      const needAir = !this.rival.some((card) => CARD_MAP[card].hitsAir);
      return (
        Number(needSpell && c.kind === "spell") * 2 +
        Number(needAir && c.hitsAir) +
        Number(c.buildingsOnly) -
        Math.abs(c.cost - 3.5) / 3
      );
    };
    return choices.sort((a, b) => score(b) - score(a))[0];
  }
  pick(id: CardId) {
    if (!this.choices.includes(id)) return false;
    this.player.push(id);
    if (this.format === "draft") {
      const [a, b, c, d] = this.pool.splice(0, 4);
      this.rival.push(a === id ? b : a);
      const bot = this.bot([c, d]);
      this.rival.push(bot);
      this.player.push(bot === c ? d : c);
    } else {
      this.pool.splice(this.pool.indexOf(id), 1);
      const turns = this.player.length % 2 === 1 ? 2 : 0;
      for (let i = 0; i < turns; i++) {
        const card = this.bot(this.pool.slice());
        this.rival.push(card);
        this.pool.splice(this.pool.indexOf(card), 1);
      }
    }
    return true;
  }
}
