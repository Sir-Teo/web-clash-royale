import { build } from "esbuild";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { relative } from "node:path";
import { fileURLToPath } from "node:url";

const collisionsOnly = process.argv.includes("--collisions");
const fullMatches = process.argv.includes("--matches");
if (collisionsOnly && fullMatches)
  throw new Error("Choose either --collisions or --matches");
const reference = process.argv
  .find((arg) => arg.startsWith("--reference="))
  ?.slice(12);
if (reference && !/^[a-f0-9]{7,40}$/.test(reference))
  throw new Error("Reference must be a Git commit hash");
const root = fileURLToPath(new URL("../", import.meta.url));
const digest = (battle) =>
  createHash("sha256").update(JSON.stringify(battle.entities)).digest("hex");

const output = await build({
  stdin: {
    contents: `
      export { Battle } from "./src/game/engine";
      export { CARD_MAP } from "./src/game/cards";
      export { SOLO_OPPONENTS } from "./src/game/opponents";
    `,
    resolveDir: root,
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
  ...(reference
    ? {
        plugins: [
          {
            name: "reference-engine",
            setup(builder) {
              builder.onLoad(
                { filter: /\/src\/.*\.(?:ts|json)$/ },
                ({ path }) => ({
                  contents: execFileSync(
                    "git",
                    ["show", `${reference}:${relative(root, path)}`],
                    { cwd: root, encoding: "utf8" },
                  ),
                  loader: path.endsWith(".json") ? "json" : "ts",
                }),
              );
            },
          },
        ],
      }
    : {}),
});
const source = Buffer.from(output.outputFiles[0].contents).toString("base64");
const { Battle, CARD_MAP, SOLO_OPPONENTS } = await import(
  `data:text/javascript;base64,${source}`
);

function makeBattle() {
  const battle = new Battle({ seed: 12, ai: false });
  for (const tower of battle.entities) tower.active = false;
  for (let i = 0; i < 8; i++) {
    const team = i % 2 ? "red" : "blue";
    battle.players[team].elixir = 10;
    battle.players[team].hand[0] = "skeleton-army";
    battle.play(team, 0, 2 + (i % 4) * 4, team === "red" ? 10 : 22);
  }
  for (const entity of battle.entities) {
    if (entity.kind !== "troop") continue;
    entity.y = entity.team === "red" ? 14.5 : 17.5;
    entity.deploy = 0;
    entity.age = 3;
    entity.damage = 0;
    entity.speed = 0;
    entity.hp = entity.maxHp = 100000;
  }
  return battle;
}

function measure(steps) {
  const battle = makeBattle();
  const start = performance.now();
  for (let i = 0; i < steps; i++) {
    if (collisionsOnly) {
      battle.separate();
      continue;
    }
    // Exercise the expensive retarget path that dense troop deaths trigger.
    for (const entity of battle.entities) entity.target = null;
    battle.step();
  }
  const elapsed = performance.now() - start;
  return {
    ms: Number(elapsed.toFixed(3)),
    entities: battle.entities.length,
    checksum: battle.entities.reduce(
      (sum, entity) => sum + (entity.target ?? 0),
      0,
    ),
    entitiesSha256: digest(battle),
  };
}

function countDistances(steps) {
  const battle = makeBattle(),
    original = Math.hypot;
  let calls = 0;
  try {
    Math.hypot = (...values) => {
      calls++;
      return original(...values);
    };
    for (let i = 0; i < steps; i++) battle.separate();
  } finally {
    Math.hypot = original;
  }
  return { steps, calls, entitiesSha256: digest(battle) };
}

function measureMatches() {
  const battles = SOLO_OPPONENTS.map(
    ({ deck }, index) =>
      new Battle({
        seed: index + 12,
        deck: [...SOLO_OPPONENTS[(index + 7) % SOLO_OPPONENTS.length].deck],
        enemyDeck: [...deck],
      }),
  );
  const start = performance.now();
  for (const battle of battles) {
    while (!battle.winner && battle.tick < 9_000) {
      if (battle.tick % 42 === 0) {
        const x = battle.tick % 84 === 0 ? 4 : 14;
        const hand = battle.players.blue.hand;
        for (let slot = 0; slot < hand.length; slot++) {
          const card = hand[slot];
          const offensiveSpell =
            CARD_MAP[card].kind === "spell" &&
            card !== "heal" &&
            card !== "rage" &&
            card !== "clone" &&
            card !== "log";
          if (battle.play("blue", slot, x, offensiveSpell ? 10 : 22).ok) break;
        }
      }
      battle.step();
    }
    if (!battle.winner) throw new Error("Benchmark match did not finish");
  }
  const elapsed = performance.now() - start;
  const state = battles.map((b) => ({
    tick: b.tick,
    winner: b.winner,
    reason: b.reason,
    entities: b.entities,
    players: b.players,
    actions: b.actions,
    events: b.events,
    audioEvents: b.audioEvents,
    projectiles: b.projectiles,
    areas: b.areas,
  }));
  return {
    ms: Number(elapsed.toFixed(3)),
    ticks: battles.reduce((sum, b) => sum + b.tick, 0),
    matches: battles.length,
    stateSha256: createHash("sha256")
      .update(JSON.stringify(state))
      .digest("hex"),
  };
}

const run = fullMatches ? measureMatches : () => measure(300);
for (let i = 0; i < 3; i++) run();
const samples = Array.from({ length: 9 }, run);
console.log(
  JSON.stringify(
    {
      mode: fullMatches ? "matches" : collisionsOnly ? "collisions" : "battle",
      source: reference ?? "worktree",
      ...(fullMatches ? {} : { steps: 300 }),
      samples,
      medianMs: samples.map((s) => s.ms).sort((a, b) => a - b)[
        samples.length >> 1
      ],
      // Instrument separately so wrapper overhead is excluded from timing samples.
      ...(collisionsOnly ? { distances: countDistances(300) } : {}),
    },
    null,
    2,
  ),
);
