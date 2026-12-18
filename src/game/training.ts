import stages from "./apk-training.json" with { type: "json" };
import { STARTER_DECK, type CardId } from "./cards";
import { deckLevels } from "./battle-levels";

export const lessons = stages.map((stage) => ({
  ...stage,
  prompts: stage.prompts.map((p) => ({ ...p, card: p.card as CardId })),
  spawns: stage.spawns.map((p) => ({ ...p, card: p.card as CardId })),
}));
export function validLesson(id: number) {
  return Number.isInteger(id) && id >= 1 && id <= lessons.length;
}
export function lessonOptions(id: number, upgrades: Record<string, number> = {}) {
  if (!validLesson(id)) throw new Error("Invalid Training Camp lesson.");
  const stage = lessons[id - 1];
  // The NPC's short deck is only used for artwork and replay inspection.
  // Keep all wave bodies available without changing the eight-card file format.
  const enemyDeck = [
    ...new Set([
      ...stage.deck,
      ...stage.spawns.map((p) => p.card),
      ...STARTER_DECK,
    ]),
  ].slice(0, 8) as CardId[];
  return {
    lesson: id,
    seed: stage.seed,
    battlefield: 0,
    mode: "training" as const,
    deck: STARTER_DECK.slice(),
    levels: deckLevels(STARTER_DECK, upgrades),
    enemyDeck,
    ai: false,
  };
}

// Compare integer times across each tick boundary. Rounding each delay
// independently would drift when repeating the 50 ms Goblins interval.
export function waveAt(tick: number, lesson: number) {
  const wave = lessons[lesson - 1];
  const now = (tick * 1000) % (wave.period * 30);
  return wave.spawns.filter((p) => now >= p.ms * 30 && now - 1000 < p.ms * 30);
}
