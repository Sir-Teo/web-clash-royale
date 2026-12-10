import assert from "node:assert/strict";
import { build } from "esbuild";

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { Battle, STEP } from "./src/game/engine";
      export { CARD_MAP } from "./src/game/cards";
      export { isPlayableCard } from "./src/game/playable-cards";
      export { SOLO_OPPONENTS } from "./src/game/opponents";
      export { battleEndTime } from "./src/game/match-pacing";
      export { rotatePoint } from "./src/network/perspective";
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const {
  Battle,
  STEP,
  CARD_MAP,
  isPlayableCard,
  SOLO_OPPONENTS,
  battleEndTime,
  rotatePoint,
} =
  await import(
    `data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString("base64")}`
  );

function deploy(battle, team, offset) {
  const x = (Math.floor(battle.tick / 42) + offset) % 2 ? 14 : 4;
  for (const [slot, card] of battle.players[team].hand.entries()) {
    const { kind } = CARD_MAP[card];
    const support = ["rage", "clone", "heal"].includes(card);
    const position = {
      x,
      y: kind === "spell" && !support ? 8 : kind === "building" ? 24 : 22,
    };
    const point = team === "blue" ? position : rotatePoint(position);
    if (battle.play(team, slot, point.x, point.y).ok) break;
  }
}

const scenarios = [
  { name: "ranked Classic", mode: "classic", pacing: "standard" },
  { name: "practice Classic", mode: "classic" },
  { name: "Double Elixir", mode: "double" },
  { name: "Training", mode: "training", opponents: [SOLO_OPPONENTS[0]] },
  { name: "friendly Classic", mode: "classic", pacing: "friendly", ai: false },
  { name: "friendly Double Elixir", mode: "double", ai: false },
];

let games = 0;
let ticks = 0;
let actions = 0;
const cards = new Set();
const endings = {};
for (const {
  name,
  mode,
  pacing,
  ai = true,
  opponents = SOLO_OPPONENTS,
} of scenarios) {
  const limit = Math.ceil(battleEndTime(pacing) / STEP);
  const reasons = {};
  endings[name] = reasons;
  for (const seed of [1, 11, 101, 303, 607, 907, 1009, 2027, 8191, 9973]) {
    for (const [index, opponent] of opponents.entries()) {
      const context = `${name}, seed ${seed}, vs ${opponent.name}`;
      const battle = new Battle({
        seed,
        mode,
        pacing,
        ai,
        deck: [...SOLO_OPPONENTS[(index + 7) % SOLO_OPPONENTS.length].deck],
        enemyDeck: [...opponent.deck],
      });
      while (!battle.winner && battle.tick < limit) {
        if (battle.tick % 42 === 0) deploy(battle, "blue", 0);
        if (!ai && battle.tick % 42 === 21) deploy(battle, "red", 1);
        battle.step();
        if (battle.tick % 30 === 0) {
          for (const { elixir } of Object.values(battle.players)) {
            assert.ok(elixir >= -1e-6 && elixir <= 10, `${context}: elixir`);
          }
          const ids = new Set(battle.entities.map(({ id }) => id));
          assert.equal(
            ids.size,
            battle.entities.length,
            `${context}: duplicate entities`,
          );
          for (const { x, y, hp, maxHp } of battle.entities) {
            assert.ok(
              [x, y, hp, maxHp].every(Number.isFinite),
              `${context}: invalid entity`,
            );
          }
          for (const { x, y, tx, ty } of battle.projectiles) {
            assert.ok(
              [x, y, tx, ty].every(Number.isFinite),
              `${context}: invalid projectile`,
            );
          }
        }
      }
      assert.ok(battle.winner, `${context}: match timed out`);
      reasons[battle.reason] = (reasons[battle.reason] ?? 0) + 1;
      const replay = new Battle({ replay: battle.exportReplay() });
      while (!replay.winner && replay.tick < battle.tick) replay.step();
      for (const field of [
        "tick",
        "winner",
        "reason",
        "entities",
        "players",
        "areas",
        "projectiles",
        "events",
        "audioEvents",
      ]) {
        assert.deepEqual(
          replay[field],
          battle[field],
          `${context}: replay ${field}`,
        );
      }
      games++;
      ticks += battle.tick;
      actions += battle.actions.length;
      for (const { card } of battle.actions) cards.add(card);
    }
  }
}
assert.equal(
  cards.size,
  Object.keys(CARD_MAP).filter(isPlayableCard).length,
  "all playable cards played",
);
console.log(
  JSON.stringify({ games, ticks, actions, cardsPlayed: cards.size, endings }),
);
