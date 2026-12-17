// Deterministic volume comparison in Node. JSON sizes approximate object
// volume. Wire sizes count one remote direction before transport overhead.
import { strictEqual } from "node:assert";
import { build } from "esbuild";
const result = await build({
  stdin: {
    contents: `
 export {CARD_MAP} from "./src/game/cards";
 export {SOLO_OPPONENTS} from "./src/game/opponents";
 export {WorkerEventWindow} from "./src/network/worker-events";
 export {PeerMatch} from "./src/network/peer-match";
 export {packPeerState,battleEventCursor} from "./src/network/peer-event-window";
 export {peerChunks} from "./src/network/peer-signaling";
`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const {
  CARD_MAP,
  SOLO_OPPONENTS,
  WorkerEventWindow,
  PeerMatch,
  packPeerState,
  battleEventCursor,
  peerChunks,
} = await import(
  "data:text/javascript;base64," +
    Buffer.from(result.outputFiles[0].contents).toString("base64")
);
const send = { blue: new WorkerEventWindow(), red: new WorkerEventWindow() };
const receive = { blue: new WorkerEventWindow(), red: new WorkerEventWindow() };
let workerBytes = 0;
let cursor,
  cloneBytes = 0,
  wireBytes = 0,
  messages = 0,
  wireLens = [],
  clones = [],
  pkts = 0,
  eventsBytes = 0,
  cloneMs = 0,
  wireMs = 0;
const stats = (l) => {
  l.sort((a, b) => a - b);
  return [
    l.length,
    l[Math.floor(l.length * 0.5)],
    l[Math.floor(l.length * 0.95)],
    l.at(-1),
  ];
};
const player = (i) => ({ name: "Player", deck: [...SOLO_OPPONENTS[i].deck] });
const p = new PeerMatch("sample", "classic", player(7), 1, (team, m) => {
  if (m.type !== "state") return;
  messages++;
  const j = JSON.stringify(m);
  cloneBytes += Buffer.byteLength(j);
  clones.push(j.length);
  eventsBytes += JSON.stringify(m.state.events).length;
  let t = performance.now();
  const packet = send[team].encode(team, m);
  const data = receive[team].decode(structuredClone(packet));
  cloneMs += performance.now() - t;
  workerBytes += Buffer.byteLength(JSON.stringify(packet));
  strictEqual(JSON.stringify(data), j);
  if (team === "red") {
    t = performance.now();
    let chunks = peerChunks(packPeerState(data, cursor, true), messages);
    cursor = battleEventCursor(data, true);
    wireMs += performance.now() - t;
    let len = chunks.reduce((n, s) => n + Buffer.byteLength(s), 0);
    wireBytes += len;
    wireLens.push(len);
    pkts += chunks.length;
  }
});
p.join(player(0));
const matchId = p.room.matchId;
for (const team of ["blue", "red"])
  p.receive(team, { type: "ready", ready: true, matchId });
let seq = 0;
while (p.room.phase !== "finished") {
  p.advance(1 / 30);
  if (p.room.phase !== "playing") continue;
  const b = p.battle;
  for (const team of ["blue", "red"]) {
    const blue = team === "blue";
    if (b.tick % 42 !== (blue ? 0 : 21)) continue;
    let x = Math.floor(b.tick / 42) % 2 ? 14 : 4;
    for (let card of b.players[team].hand) {
      let y =
        CARD_MAP[card].kind === "spell"
          ? 8
          : CARD_MAP[card].kind === "building"
            ? 24
            : 22;
      let n = b.actions.length;
      p.receive(team, {
        type: "play",
        seq: ++seq,
        card,
        x: blue ? x : 18 - x,
        y: blue ? y : 32 - y,
        matchId,
      });
      if (b.actions.length > n) break;
    }
  }
}
let replay = p.battle.exportReplay();
console.log({
  matchId,
  ticks: replay.duration,
  actions: replay.actions.length,
  messages,
  cloneBytes,
  workerBytes,
  eventsBytes,
  wireBytes,
  cloneMs,
  wireMs,
  clones: stats(clones),
  wire: stats(wireLens),
  pkts,
});
