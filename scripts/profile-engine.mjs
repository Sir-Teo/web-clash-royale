import { build } from "esbuild";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { relative } from "node:path";
import { fileURLToPath } from "node:url";

const modes = ["collisions", "matches", "projectiles", "deployment"];
const selected = modes.filter(mode => process.argv.includes("--" + mode));
if (selected.length > 1)
  throw new Error("Choose just one of " + modes.map(mode => "--" + mode).join(", "));
const mode = selected[0] ?? "battle";
const collisionsOnly = mode === "collisions";
const fullMatches = mode === "matches";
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
    contents: mode === "projectiles"
      ? 'export { projectileDamagePackets } from "./src/game/projectile-impacts";'
      : mode === "deployment"
        ? 'export { deploymentPositions } from "./src/game/deployment"; export { CARDS } from "./src/game/cards";'
        : `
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
const { Battle, CARD_MAP, SOLO_OPPONENTS, projectileDamagePackets, CARDS, deploymentPositions } =
  await import(`data:text/javascript;base64,${source}`);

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

// Fixed inputs keep geometry comparable across changes to card balance.
function projectileProfile() {
  const scenarios = [];
  let state = 23239;
  const rand = () =>
    (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 4096; i++) {
    const x = 3 + rand() * 12,
      y = 10 + rand() * 12;
    const dx = rand() * 2 - 1,
      dy = Math.sqrt(1 - dx * dx) * (i % 2 ? 1 : -1);
    const axe = !!(i & 2),
      returning = axe && !!(i & 4),
      r = axe ? 1 : 1.8;
    const dist = rand() * 7;
    // Every ninth target lies on the tangent before floating-point rounding.
    const side = i % 9 === 0 ? r + 0.5 : rand() * 8 - 4;
    const target = {
      id: 5,
      x: x + dx * dist - dy * side,
      y: y + dy * dist + dx * side,
      team: "red",
      kind: "troop",
      radius: 0.5,
      hp: 500,
      air: i % 8 === 0,
    };
    const path =
      i % 5
        ? undefined
        : Array.from({ length: 100 }, (_, k) => ({
            x: target.x + k * 0.025,
            y: target.y - k * 0.018,
          }));
    const shot = {
      id: 1,
      team: "blue",
      style: axe ? "executioner" : "bowler",
      speed: axe ? 550 / 60 : 170 / 60,
      x,
      y,
      tx: returning ? x : x + 7 * dx,
      ty: returning ? y : y + 7 * dy,
      flight: {
        x: x + dx * (returning ? 6 : 1),
        y: y + dy * (returning ? 6 : 1),
      },
      air: axe,
      remaining: 2,
      damage: axe ? 179 : 289,
      rollHits: i % 7 ? [] : [5],
      returning,
    };
    scenarios.push([target, [shot], undefined, path]);
  }

  const hash = createHash("sha256");
  let packets = 0;
  for (const scenario of scenarios) {
    const result = projectileDamagePackets(...scenario);
    hash.update(JSON.stringify(result));
    packets += result.length;
  }
  const passes = 3;
  return {
    info: {
      scenarios: scenarios.length,
      packets,
      passes,
      packetsSha256: hash.digest("hex"),
    },
    run() {
      let total = 0;
      const start = performance.now();
      for (let pass = 0; pass < passes; pass++)
        for (const scenario of scenarios)
          total += projectileDamagePackets(...scenario).length;
      const elapsed = performance.now() - start;
      if (total !== packets * passes)
        throw new Error("Projectile packet count changed during benchmark");
      return { ms: Number(elapsed.toFixed(3)) };
    },
  };
}
function deploymentProfile() {
  const ids = CARDS.map(card => card.id);
  const layouts = 30000;
  function sweep(hash) {
    let total = 0;
    for (let i = 0; i < layouts; i++) {
      const pass = Math.floor(i / ids.length);
      const points = deploymentPositions(
        ids[i % ids.length],
        { x: (i % 89) / 5, y: (i % 113) / 4 },
        pass & 1 ? "red" : "blue",
        undefined, undefined,
        pass & 2 ? true : undefined,
        pass & 4 ? [16.2, 31.4] : undefined,
      );
      if (hash) hash.update(JSON.stringify(points));
      for (const point of points) total += point.x * point.y;
    }
    return total;
  }
  const hash = createHash("sha256");
  const expected = sweep(hash);
  return {
    info: { cards: ids.length, layouts, positionsSha256: hash.digest("hex") },
    run() {
      const start = performance.now();
      const total = sweep();
      const elapsed = performance.now() - start;
      if (total !== expected) throw new Error("Deployment positions changed during benchmark");
      return { ms: Number(elapsed.toFixed(3)) };
    },
  };
}
const profile = mode === "deployment" ? deploymentProfile()
  : mode === "projectiles" ? projectileProfile() : null;
const run = profile?.run ?? (fullMatches ? measureMatches : () => measure(300));
const warmups = profile ? 6 : 3;
for (let i = 0; i < warmups; i++) run();
const samples = Array.from({ length: profile ? 27 : 9 }, run);
console.log(
  JSON.stringify(
    {
      mode,
      source: reference ?? "worktree",
      ...(profile?.info ?? (fullMatches ? {} : { steps: 300 })),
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
