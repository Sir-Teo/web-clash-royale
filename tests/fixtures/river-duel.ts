import type { Battle as Engine } from "../../src/game/engine";

/** An ordinary deal with opposing charges that meet over the river. */
export function riverDuel(Battle: typeof Engine) {
  const game = new Battle({
    seed: 1, ai: false,
    deck: ["prince", "knight", "archers", "giant", "goblins", "musketeer", "arrows", "fireball"],
    enemyDeck: ["knight", "archers", "giant", "goblins", "musketeer", "arrows", "dark-prince", "fireball"],
  });
  if (!game.play("blue", 3, 7, 20.5).ok || !game.play("red", 0, 11, 11.5).ok)
    throw new Error("The opening deal no longer supports the river duel.");
  return game;
}
