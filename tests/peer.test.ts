import { sendPeerCommand as send } from "./helpers/peer-command";
import { describe, expect, it } from "vitest";
import { PeerMatch } from "../src/network/peer-match";
import { STARTER_DECK } from "../src/game/cards";
import { Battle, STEP } from "../src/game/engine";
import type { Team } from "../src/game/engine";
import type { ServerMessage } from "../src/network/protocol";
import { applySnapshot, perspective, snapshot } from "../src/network/perspective";
import {
  battleEventCursor,
  workerEventCursor,
  packPeerState,
  unpackPeerState,
} from "../src/network/peer-event-window";
import {
  decodeSignal,
  encodeSignal,
  PeerAssembler,
  peerChunks,
} from "../src/network/peer-signaling";
const player = { name: "King", deck: STARTER_DECK };
function match(mode: Battle["mode"] = "classic") {
  const events: { team: Team; message: ServerMessage }[] = [];
  const game = new PeerMatch(
    "1234567890abcdef12345678",
    mode,
    player,
    42,
    (team, message) => events.push({ team, message: structuredClone(message) }),
  );
  const start = () => {
    expect(game.join({ ...player, name: "Queen" })).toBe(true);
    send(game, "blue", { type: "ready", ready: true });
    send(game, "red", { type: "ready", ready: true });
    for (let i = 0; i < 120; i++) game.advance(STEP);
  };
  return { game, events, start };
}
describe("browser-owned friendly match", () => {
  it("requires two valid players and both ready checks before starting", () => {
    const { game } = match();
    expect(game.join({ ...player, deck: Array(8).fill("knight") })).toBe(false);
    send(game, "blue", { type: "ready", ready: true });
    expect(game.battle).toBeUndefined();
    expect(game.join(player)).toBe(true);
    expect(game.join(player)).toBe(false);
    send(game, "red", { type: "ready", ready: true });
    expect(game.room.phase).toBe("countdown");
    expect(game.battle?.tick).toBe(0);
    game.advance(0.5);
    expect(game.battle?.tick).toBe(0);
  });
  it("validates both players' deployments and rejects duplicate spending", () => {
    const { game, events, start } = match();
    start();
    const b = game.battle!;
    const card = b.players.red.hand.find(
      (c) =>
        c === "knight" ||
        c === "archers" ||
        c === "minions" ||
        c === "fireball",
    )!;
    send(game, "red", { type: "play", seq: 1, card, x: 4, y: 8 });
    expect(b.actions.length).toBe(1);
    send(game, "red", { type: "play", seq: 1, card, x: 4, y: 8 });
    expect(b.actions.length).toBe(1);
    send(game, "blue", {
      type: "play",
      seq: 2,
      card: "knight",
      x: NaN,
      y: 22,
    });
    expect(b.actions.length).toBe(1);
    expect(
      events.filter((e) => e.message.type === "ack").at(-1)?.message,
    ).toMatchObject({ ok: false });
    const blueState = events
      .filter((e) => e.team === "blue" && e.message.type === "state")
      .at(-1)!.message as Extract<ServerMessage, { type: "state" }>;
    expect(blueState.state.players.red.elixir).toBe(0);
    expect(blueState.state.players.blue.elixir).toBeGreaterThan(0);
  });
  it("enforces draw time on the host and only sends the draw to its owner", () => {
    const { game, events, start } = match();
    start();
    const battle = game.battle!;
    const player = battle.players.red;
    player.elixir = 10;
    const slot = 1;
    const play = (seq: number) => send(game, "red", {
      type: "play", seq, card: player.hand[slot], x: 4, y: 8,
    });
    play(1);
    const stateFor = (team: Team) => {
      const message = events.filter((e) => e.team === team && e.message.type === "state").at(-1)!.message;
      if (message.type !== "state") throw new Error("Missing state");
      return message.state.players.red;
    };
    expect(stateFor("blue").draws).toBeUndefined();
    expect(stateFor("red").draws?.[slot]).toEqual({
      card: player.hand[slot], readyAt: battle.tick + 30,
    });
    play(2);
    expect(events.at(-1)?.message).toMatchObject({ type: "ack", seq: 2, ok: false, reason: expect.stringContaining("drawn") });
    expect(battle.actions).toHaveLength(1);
    for (let i = 0; i < 30; i++) game.advance(STEP);
    play(3);
    expect(battle.actions).toHaveLength(2);
  });
  it("does not send elixir corrections for the hidden player on either connection", () => {
    const { game, start, events } = match();
    start();
    for (let i = 0; i < 6; i++) game.advance(STEP);
    for (const team of ["blue", "red"] as const) {
      const states = events.filter(e => e.team === team)
        .map(e => e.message).filter(m => m.type === "state");
      const first = states.at(-3)!;
      const last = states.at(-1)!;
      const hidden = team === "blue" ? "red" : "blue";
      expect(first.state.players[hidden]).toMatchObject({ masked: true, elixir: 0 });
      const packed = packPeerState(last, battleEventCursor(first, true), true);
      expect(packed.delta).toBeDefined();
      expect(packed.delta?.pl).toBeUndefined();
      const rebuilt = unpackPeerState(packed.message, packed.eventWindow, {
        matchId: first.matchId, events: first.state.events, state: first.state,
      }, packed);
      expect(rebuilt.state.players).toEqual(last.state.players);
    }
  });
  it("freezes combat and countdown when either browser is unavailable", () => {
    const { game, start } = match();
    start();
    const tick = game.battle!.tick;
    game.availability("red", false);
    for (let i = 0; i < 300; i++) game.advance(STEP);
    expect(game.battle!.tick).toBe(tick);
    game.availability("blue", false);
    game.availability("red", true);
    game.advance(STEP);
    expect(game.battle!.tick).toBe(tick);
    game.availability("blue", true);
    game.advance(STEP);
    expect(game.battle!.tick).toBe(tick + 1);
  });
  it("limits Trophy Road reactions to known clips and shares the chat cooldown per player", () => {
    const { game, events, start } = match();
    start();
    for (const name of ["constructor", "__proto__", "unknown"])
      send(game, "blue", { type: "reward-emote", name: name as "Clap" });
    send(game, "blue", { type: "reward-emote", name: "Clap" });
    send(game, "blue", { type: "quick-chat", phrase: "wow" });
    send(game, "red", { type: "emote", kind: "cry" });
    send(game, "red", { type: "reward-emote", name: "Happy Knight" });
    const rewards = () => events.filter(e => e.message.type === "reward-emote");
    expect(rewards()).toHaveLength(2);
    for (const {message} of rewards())
      expect(message).toEqual({type:"reward-emote", name:"Clap", team:"blue", matchId:game.room.matchId});
    expect(events.some(e => e.message.type === "quick-chat")).toBe(false);
    for (let i=0; i<60; i++) game.advance(STEP);
    send(game, "red", { type: "reward-emote", name: "Firecracker Kisses" });
    expect(rewards()).toHaveLength(4);
    expect(rewards().at(-1)?.message).toMatchObject({team:"red", name:"Firecracker Kisses"});
  });
  it("shares one reaction cooldown and produces the same final replay for both perspectives", () => {
    const { game, events, start } = match();
    start();
    send(game, "blue", { type: "emote", kind: "thumbs" });
    send(game, "blue", { type: "quick-chat", phrase: "good-luck" });
    expect(events.filter((e) => e.message.type === "emote")).toHaveLength(2);
    expect(events.filter((e) => e.message.type === "quick-chat")).toHaveLength(
      0,
    );
    for (let i = 0; i < 59; i++) game.advance(STEP);
    send(game, "blue", { type: "quick-chat", phrase: "good-luck" });
    expect(events.filter((e) => e.message.type === "quick-chat")).toHaveLength(0);
    game.advance(STEP);
    send(game, "blue", { type: "quick-chat", phrase: "good-luck" });
    expect(events.filter((e) => e.message.type === "quick-chat")).toHaveLength(
      2,
    );
    send(game, "red", { type: "surrender" });
    const endings = events.filter(
      (e) => e.message.type === "state" && e.message.replay,
    );
    expect(endings).toHaveLength(2);
    const a = endings[0].message as Extract<ServerMessage, { type: "state" }>;
    const z = endings[1].message as Extract<ServerMessage, { type: "state" }>;
    expect(a.replay).toEqual(z.replay);
    const replay = new Battle({ replay: a.replay! });
    while (replay.tick < a.replay!.duration) replay.step();
    expect(replay.entities).toEqual(game.battle!.entities);
    expect(replay.players).toEqual(game.battle!.players);
    // Surrender is retained by the match record, outside replay commands.
    expect(a.state.winner).toBe("blue");
    expect(game.room.phase).toBe("finished");
  });
});
describe("manual peer signaling and bounded data packets", () => {
  it("reconstructs the exact rolling event window after a dropped snapshot", () => {
    const battle = new Battle({ seed: 42, ai: false });
    const message = (first: number, last: number, matchId = "room:1") => ({
      type: "state" as const,
      matchId,
      countdownMs: 0,
      state: {
        ...snapshot(battle),
        events: Array.from({ length: last - first + 1 }, (_, index) => ({
          id: first + index,
          time: (first + index) / 30,
          type: "hit" as const,
          team: "red" as const,
          x: 10,
          y: 12,
        })),
      },
    });
    const first = message(1, 160);
    const cursor = battleEventCursor(first);
    const dropped = packPeerState(message(2, 161), cursor);
    expect(dropped.eventWindow).toEqual({ first: 2, through: 160 });
    const latest = {
      ...message(4, 163),
      replay: battle.exportReplay(),
    };
    const packet = packPeerState(latest, cursor);
    expect(packet.message.state.events.map(({ id }) => id)).toEqual([161, 162, 163]);
    const baseline = (s: Extract<ServerMessage, { type: "state" }>) => ({
      matchId: s.matchId,
      events: s.state.events,
    });
    expect(unpackPeerState(packet.message, packet.eventWindow!, baseline(first)))
      .toEqual(latest);
    expect(() =>
      unpackPeerState(packet.message, packet.eventWindow!, baseline(dropped.message)),
    ).toThrow("no matching baseline");
    for (const full of [message(161, 320), message(1, 2, "room:2")])
      expect(packPeerState(full, cursor)).toEqual({ kind: "event", message: full });
  });
  it.each(["classic", "double", "triple", "ramp", "seven"] as const)("predicts %s elixir across the final rate change", (mode) => {
    const b = new Battle({ mode, seed: 42, ai: false });
    b.tick = 7199;
    const read = () => ({
      type: "state" as const, matchId: mode, countdownMs: 0,
      state: structuredClone(snapshot(b)),
    });
    const previous = read();
    b.step();
    b.step();
    const next = read();
    const packet = packPeerState(next, battleEventCursor(previous, true), true);
    expect(packet.delta).toBeDefined();
    expect(packet.delta?.pl).toBeUndefined();
    const restored = unpackPeerState(packet.message, packet.eventWindow, {
      matchId: mode, events: previous.state.events, state: previous.state,
    }, packet);
    expect(restored.state.players).toEqual(next.state.players);
  });
  it("includes ability state and its removal in wire deltas", () => {
    const b = new Battle({ ai: false, seed: 42 });
    const actor = b["spawn"]("archer-queen", "red", 4, 10, false, 0);
    const read = () => ({
      type: "state" as const, matchId: "abilities", countdownMs: 0,
      state: structuredClone(snapshot(b)),
    });
    let previous = read();
    expect(b.activateAbility("red", "archer-queen").ok).toBe(true);
    for (const active of [true, false]) {
      if (active) {
        actor.invisibleUntil = 4;
        actor.invincibleUntil = 2;
      } else {
        delete actor.invisibleUntil;
        delete actor.invincibleUntil;
        delete actor.abilityUses;
        delete actor.abilityReady;
      }
      b.tick += 2;
      const next = read();
      const packet = JSON.parse(JSON.stringify(packPeerState(next, battleEventCursor(previous, true), true)));
      expect(packet.delta).toBeDefined();
      const restored = unpackPeerState(packet.message, packet.eventWindow, {
        matchId: next.matchId, events: previous.state.events, state: previous.state,
      }, packet);
      expect(restored.state.entities).toEqual(next.state.entities);
      previous = next;
    }
  });
  it("rotates Void targets and agrees on the center lane after a tower falls", () => {
    const b = new Battle({ ai: false });
    const guest = new Battle({ ai: false });
    b.entities.find(e => e.kind === "tower" && e.team === "blue" && e.lane === "right")!.hp = 0;
    const state = snapshot(b);
    state.events = [{ id: 1, team: "red", x: 3.5, y: 6.5, type: "hit", time: 0,
      voidPulse: { targets: [{ x: 4, y: 7 }], last: false, exitDelay: 0 } }];
    expect(perspective(state, "red").events[0]).toMatchObject({
      x: 14.5, y: 25.5, voidPulse: { targets: [{ x: 14, y: 25 }] },
    });
    applySnapshot(guest, state, "red");
    for (const x of [8.5, 9, 9.5]) {
      const allowed = b.canPlace("red", "knight", x, 19).ok;
      expect(allowed).toBe(x >= 9);
      expect(guest.canPlace("blue", "knight", 18 - x, 13).ok).toBe(allowed);
    }
  });
  it("round-trips the Barrel Goblin attack profile through changes and removal", () => {
    const b = new Battle({ seed: 7, ai: false });
    b.players.blue.hand[0] = "goblins";
    b.play("blue", 0, 4, 22);
    const goblin = b.entities.find(e => e.card === "goblins")!;
    const read = () => ({
      type: "state" as const, matchId: "barrel", countdownMs: 0,
      state: structuredClone(snapshot(b)),
    });
    let previous = read();
    for (const flag of [true, true, undefined] as const) {
      if (flag) goblin.barrelGoblin = flag;
      else delete goblin.barrelGoblin;
      b.step();
      const next = read();
      const packet = packPeerState(next, battleEventCursor(previous, true), true);
      expect(packet.delta).toBeDefined();
      const restored = unpackPeerState(packet.message, packet.eventWindow, {
        matchId: "barrel", events: previous.state.events, state: previous.state,
      }, packet);
      expect(restored.state.entities).toEqual(next.state.entities);
      previous = next;
    }
  });
  it.each(["classic", "double", "triple", "ramp", "seven"] as const)(
    "reconstructs exact %s entities, projectiles, players and audio windows with stateDeltas",
    (mode) => {
      const battle = new Battle({ seed: 7251, ai: true, mode });
      let cursor: ReturnType<typeof battleEventCursor>;
      let baseline:
        | {
            matchId?: string;
            events: ReturnType<typeof snapshot>["events"];
            state?: ReturnType<typeof snapshot>;
          }
        | undefined;
      const assembler = new PeerAssembler();
      let fullBytes = 0,
        deltaBytes = 0,
        packetId = 0;
      while (!battle.winner && battle.tick < 1200) {
        battle.step();
        if (battle.tick % 2 !== 0) continue;
        const expected = {
          type: "state" as const,
          matchId: `room:${mode}`,
          countdownMs: 0,
          state: structuredClone(perspective(snapshot(battle), "red")),
        };
        const packed = packPeerState(expected, cursor, true);
        cursor = workerEventCursor(expected, true);
        expect(cursor?.state).toBe(expected.state);
        // Simulate real JSON wire transport through peerChunks + PeerAssembler.
        const fullChunks = peerChunks(
          { kind: "event", message: expected },
          packetId,
        );
        const deltaChunks = peerChunks(packed, packetId++);
        for (const ch of fullChunks) fullBytes += ch.length;
        for (const ch of deltaChunks) deltaBytes += ch.length;
        let wire: any;
        for (const ch of deltaChunks) wire = assembler.receive(ch);
        const reconstructed =
          wire.eventWindow !== undefined || wire.delta !== undefined
            ? unpackPeerState(wire.message, wire.eventWindow, baseline, wire)
            : wire.message;
        expect(reconstructed).toEqual(JSON.parse(JSON.stringify(expected)));
        baseline = {
          matchId: reconstructed.matchId,
          events: reconstructed.state.events,
          state: reconstructed.state,
        };
      }
      expect(deltaBytes).toBeLessThan(fullBytes * 0.05);
    },
  );
  const offer = {
    version: 1,
    type: "offer",
    id: "1234567890abcdef12345678",
    mode: "classic",
    sdp: "v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n",
  } as const;
  it.each(["triple", "ramp", "seven"] as const)("starts a %s invite with the advertised rules", (mode) => {
    const decoded = decodeSignal(encodeSignal({ ...offer, mode }));
    const { game, start } = match(decoded.mode);
    start();
    expect(game.battle?.mode).toBe(mode);
    expect(game.battle?.multiplier).toBe({ triple: 3, ramp: 1, seven: 7 }[mode]);
  });
  it("accepts an invite link or token and rejects truncated or incompatible signals", () => {
    expect(() => decodeSignal(encodeSignal({ ...offer, mode: "training" }))).toThrow();
    expect(() => match("training")).toThrow();
    const token = encodeSignal(offer);
    expect(decodeSignal(token)).toEqual(offer);
    expect(decodeSignal(`https://example.test/#battle=${token}`)).toEqual(
      offer,
    );
    expect(() => decodeSignal(token.slice(0, -10))).toThrow();
    expect(() =>
      decodeSignal(encodeSignal({ ...offer, version: 2 } as any)),
    ).toThrow();
    expect(() => decodeSignal("CR1." + "a".repeat(24000))).toThrow();
  });
  it("reassembles large Unicode snapshots without exceeding channel limits", () => {
    const value = { text: "👑".repeat(90000), tick: 120 };
    const assembler = new PeerAssembler();
    const parts = peerChunks(value, 1);
    expect(parts.length).toBeGreaterThan(10);
    for (const part of parts.slice(0, -1))
      expect(assembler.receive(part)).toBeUndefined();
    expect(assembler.receive(parts.at(-1))).toEqual(value);
    expect(
      Math.max(...parts.map((p) => new TextEncoder().encode(p).length)),
    ).toBeLessThanOrEqual(16384);
  });
  it("bounds escaped snapshots by transmitted bytes and keeps surrogate pairs intact", () => {
    const value = {
      events: Array.from({ length: 3000 }, (_, id) => ({
        id,
        name: '👑"\\',
      })),
    };
    const parts = peerChunks(value, 12);
    const assembler = new PeerAssembler();
    expect(parts.length).toBeGreaterThan(1);
    for (const part of parts) {
      expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(16384);
      const { text } = JSON.parse(part);
      expect(text).not.toMatch(/[\uD800-\uDBFF]$/);
      expect(text).not.toMatch(/^[\uDC00-\uDFFF]/);
    }
    let result: unknown;
    for (const part of parts) result = assembler.receive(part);
    expect(result).toEqual(value);
  });
  it("rejects byte-heavy updates that cannot fit the legacy chunk count", () => {
    expect(() => peerChunks({ text: "界".repeat(500000) }, 1))
      .toThrow("Battle update is too large");
  });
  it("rejects out-of-order and oversized updates", () => {
    const parts = peerChunks({ text: "a".repeat(30000) }, 1);
    const assembler = new PeerAssembler();
    assembler.receive(parts[0]);
    expect(() => assembler.receive(parts[2])).toThrow();
    expect(() => peerChunks("a".repeat(1000000), 2)).toThrow();
    expect(() =>
      assembler.receive('{"id":1,"index":0,"total":999999,"text":"x"}'),
    ).toThrow();
  });
});
