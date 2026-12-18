import { it, expect, vi, afterEach } from "vitest";
import { Battle } from "../src/game/engine";
import {
  expandHistory,
  loadProfile,
  recordBattle,
  exportProgress,
  importProgress,
  saveProfile,
} from "../src/game/profile";
import {
  exportReplayFile,
  readSharedReplay,
  verifyReplay,
} from "../src/game/replay-file";
import { ReplayTimeline } from "../src/replay-playback-core";
import { collectSprites, type SpriteId } from "../src/render/sprites";
import { WorkerEventWindow } from "../src/network/worker-events";
import { snapshot } from "../src/network/perspective";
import { PeerRoomClient } from "../src/network/peer-client";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
function profile() {
  let stored: string | null = null;
  vi.stubGlobal("localStorage", {
    getItem: () => stored,
    setItem: (_: string, s: string) => {
      stored = s;
    },
  });
  const p = loadProfile();
  saveProfile(p);
  return p;
}
it("keeps new practice, training and friendly victories out of ranked chest rotation", () => {
  const p = profile();
  const win = new Battle({ seed: 5 });
  win.finish("blue", "Surrender");
  const training = new Battle({ mode: "training" });
  training.finish("blue", "Surrender");
  recordBattle(p, training);
  recordBattle(p, win, { friendly: true });
  recordBattle(p, win, { practice: true });
  recordBattle(p, win, { practice: true });
  expect(recordBattle(p, win).chest).toBe("wooden");
  expect(loadProfile()).toMatchObject({ wins: 5, rankedWins: 1 });
  expect(recordBattle(p, win).chest).toBe("silver");
  expect(recordBattle(p, win).chest).toBe("wooden");
});
it("persists the log upgrade only once across tabs, saves and backups", () => {
  const p = profile();
  p.gold = 1000;
  saveProfile(p);
  const stale = loadProfile();
  expect(expandHistory(p)).toBe(true);
  expect(expandHistory(stale)).toBe(false);
  expect(loadProfile().gold).toBe(500);
  const b = new Battle({ seed: 7 });
  b.finish("blue", "Win");
  for (let i = 0; i < 33; i++) recordBattle(p, b, { practice: true });
  expect(importProgress(exportProgress(loadProfile())).history.length).toBe(30);
});
it("checks replay scores and legal actions while allowing interrupted matches", async () => {
  const p = profile();
  const b = new Battle({ seed: 1, ai: false });
  b.finish("blue", "Surrender");
  recordBattle(p, b);
  const r = p.history[0];
  await expect(verifyReplay(r)).resolves.toBe("interrupted");
  await expect(verifyReplay({ ...r, crowns: [3, 0] })).rejects.toThrow(/score/);
  const command = {
    tick: 0,
    team: "blue" as const,
    card: b.players.blue.hand[0],
    x: 4,
    y: 22,
  };
  await expect(
    verifyReplay({
      ...r,
      replay: { ...r.replay, actions: [command, command] },
    }),
  ).rejects.toThrow(/plays/);
});
it("builds future checkpoints without advancing the displayed replay", () => {
  vi.useFakeTimers();
  const b = new Battle({ seed: 11 });
  for (let i = 0; i < 1234; i++) b.step();
  const timeline = new ReplayTimeline(b.exportReplay(), (o) => new Battle(o));
  timeline.prepare(() => true);
  vi.runAllTimers();
  expect(timeline.source.tick).toBe(0);
  const step = vi.spyOn(timeline.source, "step");
  timeline.seek(1234);
  expect(step.mock.calls.length).toBeLessThan(60);
  expect(timeline.source.entities).toEqual(b.entities);
  expect(timeline.source.events).toEqual(b.events);
  expect(timeline.source.actions).toEqual(b.actions);
});
it("streams dependent characters and shield states once", () => {
  const sprites = new Set<SpriteId>();
  for (const card of [
      "graveyard",
      "tombstone",
      "goblin-gang",
      "goblin-barrel",
      "furnace",
      "bomb-tower",
      "guards",
      "golem",
    ] as const) collectSprites(sprites, card);
  expect(sprites).toEqual(
    new Set([
      "skeletons",
      "goblins",
      "spear-goblins",
      "furnace",
      "fire-spirits",
      "bomber",
      "guards",
      "guards-shield",
      "golem",
      "golemite",
    ]),
  );
});
it("transmits only new worker events and resets across rematches", () => {
  const sender = new WorkerEventWindow(),
    receiver = new WorkerEventWindow();
  const b = new Battle({ seed: 42 });
  for (let i = 0; i < 1000; i++) b.step();
  const send = (matchId: string) =>
    structuredClone(
      sender.encode("blue", {
        type: "state",
        state: snapshot(b),
        countdownMs: 0,
        matchId,
      }),
    );
  const initial = send("one");
  receiver.decode(initial);
  expect(b.events.length).toBeGreaterThan(0);
  const unchanged = send("one");
  expect(unchanged.message).toMatchObject({ state: { events: [] } });
  receiver.decode(unchanged);
  for (let i = 0; i < 100; i++) b.step();
  expect(receiver.decode(send("one"))).toMatchObject({
    state: { events: b.events },
  });
  expect(send("two").overlap).toBeUndefined();
});
it("retains a pending command through old acks and in-flight snapshots", () => {
  vi.stubGlobal("document", { addEventListener: vi.fn() });
  const c = new PeerRoomClient();
  c.connected = true;
  Object.assign(c, { joined: true });
  c.room = {
    matchId: "m",
    phase: "playing",
    code: "abc",
    mode: "classic",
    players: [],
  };
  vi.spyOn(c, "send").mockReturnValue(true);
  expect(c.play("knight", 4, 22)).toBe(true);
  const receive = (message: object) =>
    (c as any).receive({ matchId: "m", ...message });
  receive({ type: "state", state: snapshot(new Battle()) });
  receive({ type: "ack", seq: 0, ok: true });
  expect(c.canAim).toBe(true);
  expect(c.canPlay).toBe(false);
  expect(c.play("knight", 4, 22)).toBe(false);
  receive({ type: "ack", seq: 1, ok: true });
  expect(c.pending).toBe(true);
  receive({ type: "state", state: snapshot(new Battle()) });
  expect(c.pending).toBe(false);
});

it("does not charge for a log upgrade if the write fails", () => {
  const p = profile();
  p.gold = 1000;
  saveProfile(p);
  const before = p.gold;
  vi.spyOn(localStorage, "setItem").mockImplementation(() => {
    throw new Error("Quota exceeded");
  });
  expect(expandHistory(p)).toBe(false);
  expect(p.gold).toBe(before);
  expect(p.expandedHistory).toBeFalsy();
  vi.restoreAllMocks();
  saveProfile(p);
});

it("validates an entire shared game in either view and rejects a forged result", async () => {
  const p = profile();
  const b = new Battle({ seed: 198 });
  while (!b.winner && b.tick < 10000) b.step();
  expect(b.winner).toBeTruthy();
  recordBattle(p, b);
  const record = p.history[0];
  const text = exportReplayFile(record, "Guest");
  expect((await readSharedReplay(text))?.ending).toBe("natural");
  const shared = JSON.parse(text);
  shared.match.replay.perspective = "red";
  shared.match.crowns.reverse();
  const result = shared.match.winner;
  shared.match.winner =
    result === "draw" ? "draw" : result === "blue" ? "red" : "blue";
  expect((await readSharedReplay(JSON.stringify(shared)))?.ending).toBe(
    "natural",
  );
  shared.match.winner = shared.match.winner === "blue" ? "red" : "blue";
  await expect(readSharedReplay(JSON.stringify(shared))).rejects.toThrow(
    /disagrees/,
  );
});

it("rejects a stale battle log price even when the newer wallet could cover it", () => {
  const p = profile();
  p.gold = 1000;
  saveProfile(p);
  const pending = loadProfile();
  p.gold = 750;
  saveProfile(p);
  expect(expandHistory(pending, 1000)).toBe(false);
  expect(pending.gold).toBe(750);
  expect(loadProfile().gold).toBe(750);
  expect(loadProfile().expandedHistory).toBeFalsy();
});
