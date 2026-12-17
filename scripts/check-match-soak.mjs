import assert from "node:assert/strict";
import { closeSync, createReadStream, openSync, writeSync } from "node:fs";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { build } from "esbuild";
import { createHash } from "node:crypto";

const { values } = parseArgs({
  options: {
    digest: { type: "boolean" },
    record: { type: "string" },
    playback: { type: "string" },
  },
});
assert.ok(values.record === undefined || values.playback === undefined,
  "Choose either --record or --playback");

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { Battle } from "./src/game/engine";
      export { CARD_MAP } from "./src/game/cards";
      export { isPlayableCard } from "./src/game/playable-cards";
      export { SOLO_OPPONENTS } from "./src/game/opponents";
      export { matchTimeline } from "./src/game/match-pacing";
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
  CARD_MAP,
  isPlayableCard,
  SOLO_OPPONENTS,
  matchTimeline,
  rotatePoint,
} =
  await import(
    `data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString("base64")}`
  );

function deploy(battle, team, offset, saveForOpening) {
  const x = (Math.floor(battle.tick / 42) + offset) % 2 ? 14 : 4;
  const { hand, elixir } = battle.players[team];
  const opening = saveForOpening && !battle.actions.some(action => action.team === team);
  if (opening && elixir < 10) return;
  const slots = [...hand.entries()];
  if (opening) slots.sort((a, b) => CARD_MAP[b[1]].cost - CARD_MAP[a[1]].cost);
  for (const [slot, card] of slots) {
    const { kind } = CARD_MAP[card];
    const support = ["rage", "clone"].includes(card);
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
  ...["double", "triple", "ramp", "seven"].flatMap((mode) => [
    { name: mode, mode },
    { name: "friendly " + mode, mode, ai: false },
  ]),
  { name: "Training", mode: "training", opponents: [SOLO_OPPONENTS[0]] },
  { name: "friendly Classic", mode: "classic", pacing: "friendly", ai: false },
  // A constant stream of affordable plays can starve seven-to-nine cost
  // troops. Also play each pairing from a full bar with its heaviest opener.
  { name: "full-bar opening", mode: "double", ai: false, saveForOpening: true },
];

// Optional cross-build comparison in addition to per-match replay equality.
const stateFields = [
  "actions", "tick", "players", "entities", "projectiles", "areas",
  "winner", "reason", "events", "audioEvents",
];
const digest = values.digest || values.record !== undefined || values.playback !== undefined
  ? createHash("sha256") : undefined;

function playRecording(recording, context) {
  const { duration, mode, pacing, version } = recording;
  const limit = matchTimeline(mode, pacing, version).endTick;
  assert.ok(Number.isInteger(duration) && duration > 0 && duration <= limit,
    `${context}: invalid duration`);
  const replay = new Battle({ replay: recording });
  while (!replay.winner && replay.tick < duration) replay.step();
  assert.ok(replay.winner, `${context}: unfinished replay`);
  assert.equal(replay.tick, duration, `${context}: end tick`);
  return replay;
}

// Stream previously captured commands through the current engine. A change
// in live AI or deck selection must not alter a historical replay.
if (values.playback !== undefined) {
  const lines = createInterface({ input: createReadStream(values.playback), crlfDelay: Infinity });
  let games = 0;
  for await (const line of lines) {
    const replay = playRecording(JSON.parse(line), `${values.playback}:${++games}`);
    for (const field of stateFields) digest.update(JSON.stringify(replay[field]));
  }
  assert.ok(games > 0, "Empty replay corpus");
  console.log(JSON.stringify({ games, sha256: digest.digest("hex") }));
  process.exit(0);
}

const output = values.record === undefined ? undefined : openSync(values.record, "wx");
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
  saveForOpening = false,
  opponents = SOLO_OPPONENTS,
} of scenarios) {
  const limit = matchTimeline(mode, pacing).endTick;
  const reasons = {};
  endings[name] = reasons;
  for (const seed of saveForOpening ? [101] : [1, 11, 101, 303, 607, 907, 1009, 2027, 8191, 9973]) {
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
        if (battle.tick % 42 === 0) deploy(battle, "blue", 0, saveForOpening);
        if (!ai && battle.tick % 42 === 21) deploy(battle, "red", 1, saveForOpening);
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
      const recording = battle.exportReplay();
      const replay = playRecording(recording, context);
      for (const field of stateFields) {
        digest?.update(JSON.stringify(battle[field]));
        assert.deepEqual(
          replay[field],
          battle[field],
          `${context}: replay ${field}`,
        );
      }
      if (output !== undefined) writeSync(output, JSON.stringify(recording) + "\n");
      games++;
      ticks += battle.tick;
      actions += battle.actions.length;
      for (const { card } of battle.actions) cards.add(card);
    }
  }
}
if (output !== undefined) closeSync(output);
assert.deepEqual(
  Object.keys(CARD_MAP).filter(id => isPlayableCard(id) && !cards.has(id)),
  [],
  "missing playable cards",
);
console.log(
  JSON.stringify({ games, ticks, actions, cardsPlayed: cards.size, endings, sha256: digest?.digest("hex") }),
);
