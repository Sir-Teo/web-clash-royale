// Run from the repo root. No saves, network calls or generated game assets.
import { build } from "esbuild";

const { outputFiles } = await build({
  stdin: {
    contents: `export {Battle} from "./src/game/engine";
    export {CARDS} from "./src/game/cards";
    export {isChampion} from "./src/game/champions";`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
});
const { Battle, CARDS, isChampion } = await import(
  `data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString("base64")}`
);

function setup(battle, team, id) {
  // Isolate play and effect resolution from hand order, affordability and AI.
  const p = battle.players[team];
  p.hand[0] = id;
  p.elixir = 10;
  if (id === "mirror") p.lastPlayed = "knight";
}
function deploy(battle, team, card) {
  setup(battle, team, card.id);
  for (const y of [
    card.kind === "spell" ? 13.5 : 18.5,
    19.5,
    21.5,
    12.5,
    24.5,
  ]) {
    if (battle.play(team, 0, 3.5, team === "blue" ? y : 32 - y).ok) return;
  }
  throw new Error("No legal placement in sampled positions for " + card.id);
}

const errors = [];
for (const blue of CARDS)
  for (const red of CARDS) {
    try {
      const battle = new Battle({ seed: 42, ai: false });
      deploy(battle, "blue", blue);
      deploy(battle, "red", red);
      for (let tick = 1; tick <= 240; tick++) {
        battle.step();
        if (tick === 60)
          for (const [team, card] of [
            ["blue", blue],
            ["red", red],
          ]) {
            if (isChampion(card.id)) {
              battle.players[team].elixir = 10;
              battle.activateAbility(team, card.id);
            }
          }
        if (tick % 15 === 0)
          for (const entity of battle.entities)
            if (!Number.isFinite(entity.x + entity.y + entity.hp))
              throw new Error(
                "Non-finite position or HP for " + entity.card + " at " + tick,
              );
      }
    } catch (error) {
      errors.push({ blue: blue.id, red: red.id, error: error.message });
    }
  }

function probe(id, spell) {
  const battle = new Battle({ seed: 42, ai: false });
  setup(battle, "blue", id);
  if (!battle.play("blue", 0, 3.5, 21.5).ok)
    throw new Error("Could not deploy " + id);
  for (let i = 0; i < 60; i++) battle.step();
  const unit = battle.entities.find((e) => e.card === id);
  if (spell) {
    setup(battle, "red", spell);
    if (!battle.play("red", 0, unit.x, unit.y).ok)
      throw new Error("Could not cast " + spell);
  }
  battle.step();
  battle.players.blue.elixir = 10;
  if (isChampion(id)) return battle.activateAbility("blue", id).ok;
  const y = unit.y;
  for (let i = 0; i < 15; i++) battle.step();
  return y - unit.y;
}
const champions = CARDS.filter((card) => isChampion(card.id)).map(({ id }) => ({
  id,
  control: probe(id),
  frozen: probe(id, "freeze"),
}));
const knightForwardTravel = {
  control: probe("knight"),
  earthquake: probe("knight", "earthquake"),
};
console.log(
  JSON.stringify(
    { pairs: CARDS.length ** 2, errors, champions, knightForwardTravel },
    null,
    2,
  ),
);
if (errors.length) process.exitCode = 1;
