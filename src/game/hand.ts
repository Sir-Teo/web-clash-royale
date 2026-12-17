import type { PlayerState } from "./battle-core";
import { HAND_SIZE, type CardId } from "./playable-cards";
import apk from "./apk-battle-settings.json" with { type: "json" };

const excluded: ReadonlySet<string> = new Set(apk.omitFromStartingHand);

export function deal(
  deck: readonly CardId[],
  random: () => number,
  elixir: number,
  legacy: boolean,
): PlayerState {
  const cards = deck.slice();
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  if (!legacy) {
    for (let i = 0; i < HAND_SIZE; i++) {
      if (!excluded.has(cards[i])) continue;
      const eligible = [];
      for (let j = HAND_SIZE; j < cards.length; j++)
        if (!excluded.has(cards[j])) eligible.push(j);
      const j = eligible[Math.floor(random() * eligible.length)];
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
  }
  return {
    elixir,
    hand: cards.slice(0, HAND_SIZE),
    queue: cards.slice(HAND_SIZE),
    crowns: 0,
  };
}

export function cycle(
  player: PlayerState,
  slot: number,
  tick: number,
  { drawTicks, until }: { drawTicks: number; until: number },
) {
  const played = player.hand[slot];
  player.hand[slot] = player.queue.shift()!;
  player.queue.push(played);
  if (!drawTicks) return;
  const draws = (player.draws ??= Array(HAND_SIZE).fill(null));
  const card = player.hand[slot];
  const readyAt = tick + drawTicks;
  // Only a draw spanning a phase boundary needs its original scale on the wire.
  draws[slot] = readyAt > until
    ? { card, readyAt, durationTicks: drawTicks }
    : { card, readyAt };
}
