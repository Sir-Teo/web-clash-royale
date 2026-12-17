import { HostEventCursor, HostEventReader } from "../src/network/peer-host-history";
import { snapshot } from "../src/network/perspective";
import { afterEach, expect, it, vi } from "vitest";
import { Battle } from "../src/game/engine";
import { STARTER_DECK } from "../src/game/cards";
import type { PeerHostCommand } from "../src/network/peer-host-worker";
import type { ServerMessage } from "../src/network/protocol";

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

it("retains a coherent snapshot while the UI has not acknowledged the previous one", async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] });
  const scope = { onmessage: (_event: { data: PeerHostCommand }) => {} };
  const delivered: { team: string; message: ServerMessage }[] = [];
  vi.stubGlobal("self", scope);
  vi.stubGlobal("postMessage", (data: any) =>
    delivered.push(structuredClone(data)),
  );
  await import("../src/network/peer-host-worker");
  const send = (data: PeerHostCommand) => scope.onmessage({ data });
  const player = { name: "King", deck: STARTER_DECK };
  send({
    type: "init",
    id: "1234567890abcdef12345678",
    mode: "classic",
    player,
    seed: 42,
  });
  send({ type: "join", player });
  send({
    type: "command",
    team: "blue",
    message: {
      type: "ready",
      matchId: "1234567890abcdef12345678:1",
      ready: true,
    },
  });
  send({
    type: "command",
    team: "red",
    message: {
      type: "ready",
      matchId: "1234567890abcdef12345678:1",
      ready: true,
    },
  });
  vi.advanceTimersByTime(3950);
  // One snapshot in flight per team, despite over a hundred simulation updates.
  expect(delivered.filter((e) => e.message.type === "state")).toHaveLength(2);
  send({ type: "consumed", team: "blue" });
  const latest = delivered
    .filter((e) => e.team === "blue" && e.message.type === "state")
    .at(-1)!.message as Extract<ServerMessage, { type: "state" }>;
  expect(latest.state.tick).toBeGreaterThan(0);
  const expected = new Battle({
    ai: false,
    mode: "classic",
    seed: 42,
    deck: STARTER_DECK,
    enemyDeck: STARTER_DECK,
  });
  while (expected.tick < latest.state.tick) expected.step();
  expect(latest.state.entities).toEqual(expected.entities);
  expect(latest.state.players.blue).toEqual(expected.players.blue);
  send({
    type: "command",
    team: "red",
    message: { type: "surrender", matchId: "1234567890abcdef12345678:1" },
  });
  expect(delivered.some(({ message }) => message.type === "state" && message.replay))
    .toBe(false);
  for (const team of ["red", "blue"] as const) {
    send({ type: "consumed", team });
    expect(delivered.at(-1)).toMatchObject({
      team,
      message: { type: "state", state: { winner: "blue" }, replay: { seed: 42 } },
    });
  }
});

it("keeps worker history independent across coalesced sides, expired audio and rematches", () => {
  const battle = new Battle({ ai: false, seed: 42 });
  const writers = { blue: new HostEventCursor(), red: new HostEventCursor() };
  const readers = { blue: new HostEventReader(), red: new HostEventReader() };
  const send = (team: "blue" | "red", matchId = "a") => {
    const message = { type: "state" as const, countdownMs: 0, matchId, state: snapshot(battle) };
    const packet = structuredClone(writers[team].pack(team, message));
    const windows = packet.windows;
    expect(readers[team].read(packet)).toStrictEqual(message);
    return windows;
  };
  const add = (id: number) => {
    const hit = { id, time: battle.time, team: "red" as const };
    battle.events.push({ ...hit, type: "hit", x: 9, y: 12 });
    battle.audioEvents.push(
      { ...hit, id: 2 * id, phase: "attack", profile: "knight" },
      { ...hit, id: 2 * id + 1, phase: "death", profile: "knight" },
    );
  };
  add(1);
  expect(send("blue")).toBeUndefined();
  expect(send("red")).toBeUndefined();
  expect(send("blue")).toEqual({
    events: [1, 1], audioEvents: [2, 2], lifecycleAudioEvents: [3, 3],
  });
  add(2);
  expect(send("blue")?.events?.[2]?.map(e => e.id)).toEqual([2]);
  add(3);
  battle.events.shift();
  expect(send("blue")?.events?.[2]?.map(e => e.id)).toEqual([3]);
  // Red missed the whole overlapping span, so it gets all surviving events.
  const red = send("red");
  expect(red?.events).toBeUndefined();
  expect(red?.audioEvents?.[2]?.map(e => e.id)).toEqual([4, 6]);
  battle.tick = 31;
  expect(send("red")?.audioEvents).toBeUndefined();
  battle.tick = 121;
  expect(send("red")?.lifecycleAudioEvents).toBeUndefined();
  expect(send("red", "b")).toBeUndefined();
});
