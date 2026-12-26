import { HostEventCursor } from "../src/network/peer-host-history";
import { afterEach, expect, it, vi } from "vitest";
import { PeerRoomClient } from "../src/network/peer-client";
import { decodeSignal, encodeSignal, PeerAssembler, peerChunks } from "../src/network/peer-signaling";
import { PEER_PROTOCOL } from "../src/network/protocol";
import { STARTER_DECK } from "../src/game/cards";
import { Battle } from "../src/game/engine";
import { snapshot } from "../src/network/perspective";
import * as peerWindows from "../src/network/peer-event-window";

const sdp = "v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n";
const player = { name: "King", deck: [...STARTER_DECK] };
const invite = encodeSignal({
  version: 1,
  type: "offer",
  id: "1".repeat(24),
  mode: "classic",
  sdp,
});
const deferred = <T>() => {
  let resolve!: (value: T) => void, reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function fixture() {
  vi.useFakeTimers();
  const document = { hidden: false, addEventListener: vi.fn() };
  vi.stubGlobal("document", document);
  const peers: any[] = [],
    workers: any[] = [];
  class Channel {
    readyState = "connecting";
    bufferedAmount = 0;
    onopen?: () => void;
    onclose?: () => void;
    send = vi.fn();
    close = vi.fn(() => {
      this.readyState = "closed";
      this.onclose?.();
    });
  }
  class Peer {
    iceGatheringState = "complete";
    connectionState = "new";
    localDescription: any;
    onconnectionstatechange?: () => void;
    ondatachannel?: (event: any) => void;
    channel = new Channel();
    createOffer = vi.fn(async () => ({ type: "offer", sdp }));
    createAnswer = vi.fn(async () => ({ type: "answer", sdp }));
    setLocalDescription = vi.fn(async (value) => {
      this.localDescription = value;
    });
    setRemoteDescription = vi.fn(async () => {});
    createDataChannel = () => this.channel;
    close = vi.fn(() => {
      this.connectionState = "closed";
      this.onconnectionstatechange?.();
    });
    constructor() {
      peers.push(this);
    }
  }
  class Worker {
    postMessage = vi.fn();
    terminate = vi.fn();
    constructor() {
      workers.push(this);
    }
  }
  vi.stubGlobal("RTCPeerConnection", Peer);
  vi.stubGlobal("Worker", Worker);
  const c = new PeerRoomClient();
  const messages = vi.fn();
  c.onMessage = messages;
  const errors = () =>
    messages.mock.calls.map(([m]) => m).filter((m) => m.type === "error");
  const offer = () => c.offer(player, "classic");
  const answer = () => c.answer(invite, player);
  const reply = () =>
    encodeSignal({ ...decodeSignal(c.signal), type: "answer" });
  const open = () => {
    const pc = peers.at(-1),
      channel = pc.channel;
    if (c.team === "red") pc.ondatachannel({ channel });
    channel.readyState = "open";
    channel.onopen();
    return channel;
  };
  const welcome = () =>
    (c as any).receive({
      type: "welcome",
      code: "1".repeat(24),
      team: c.team,
      mode: "classic",
      ...player,
      peerVersion: PEER_PROTOCOL,
    });
  return {
    c,
    document,
    peers,
    workers,
    errors,
    offer,
    answer,
    reply,
    open,
    welcome,
  };
}

it.each([false, true])(
  "only sends event deltas to an opted-in guest (%s)",
  async (eventWindows) => {
    const s = fixture();
    await s.offer();
    const channel = s.open();
    const id = decodeSignal(s.c.signal).id;
    for (const data of peerChunks({
      kind: "hello",
      version: PEER_PROTOCOL,
      player,
      id,
      ...(eventWindows ? { eventWindows } : {}),
    }, 1))
      channel.onmessage({ data });
    const assembler = new PeerAssembler();
    const base = snapshot(new Battle({ ai: false, seed: 1 }));
    const send = (end: number) => {
      channel.send.mockClear();
      s.workers[0].onmessage({
        data: {
          team: "red",
          message: {
            type: "state",
            matchId: `${id}:1`,
            countdownMs: 0,
            state: {
              ...base,
              events: Array.from({ length: end }, (_, index) => ({
                id: index + 1,
                type: "hit",
                time: index,
                team: "red",
                x: 4,
                y: 12,
              })),
            },
          },
        },
      });
      return channel.send.mock.calls.map(([part]: [string]) => assembler.receive(part)).at(-1);
    };
    expect(send(1)).not.toHaveProperty("eventWindow");
    channel.bufferedAmount = 128001;
    expect(send(2)).toBeUndefined();
    channel.bufferedAmount = 0;
    const next = send(3);
    if (eventWindows) {
      expect(next).toMatchObject({
        eventWindow: { first: 1, through: 1 },
        message: { state: { events: [{ id: 2 }, { id: 3 }] } },
      });
    } else {
      expect(next).not.toHaveProperty("eventWindow");
      expect(next).toMatchObject({
        message: { state: { events: [{ id: 1 }, { id: 2 }, { id: 3 }] } },
      });
    }
  },
);

it("reports an update that cannot be sent instead of silently losing it", async () => {
  const s = fixture();
  await s.offer();
  const channel = s.open();
  s.workers[0].onmessage({
    data: {
      team: "red",
      message: { type: "state", state: { text: "界".repeat(500000) } },
    },
  });
  expect(s.errors()).toEqual([
    expect.objectContaining({
      fatal: true,
      message: expect.stringContaining("too large"),
    }),
  ]);
  expect(s.c.setup).toBe("idle");
  expect(channel.close).toHaveBeenCalledOnce();
});

it("does not encode discarded snapshots while the channel is backpressured", async () => {
  const s = fixture();
  await s.offer();
  const channel = s.open();
  const id = decodeSignal(s.c.signal).id;
  for (const data of peerChunks({
    kind: "hello",
    version: PEER_PROTOCOL,
    player,
    id,
    stateDeltas: true,
  }, 1))
    channel.onmessage({ data });
  const pack = vi.spyOn(peerWindows, "packPeerState");
  const battle = new Battle({ ai: false, seed: 1 });
  const cursor = new HostEventCursor();
  const send = (final = false) => {
    const packet = cursor.pack("red", {
      type: "state",
      matchId: `${id}:1`,
      countdownMs: 0,
      state: snapshot(battle),
      ...(final ? { replay: battle.exportReplay() } : {}),
    });
    s.workers[0].onmessage({ data: structuredClone(packet) });
  };
  const hit = (id: number) => battle.events.push({
    id, type: "hit", team: "red", x: 9, y: 20, time: battle.time,
  });
  hit(1);
  send();
  expect(pack).toHaveBeenCalledTimes(1);
  const assembler = new PeerAssembler();
  const first = channel.send.mock.calls.map(([part]: [string]) =>
    assembler.receive(part),
  ).at(-1) as peerWindows.PeerStatePacket;
  channel.send.mockClear();
  channel.bufferedAmount = 128001;
  for (let i = 0; i < 10; i++) {
    battle.step();
    hit(i + 2);
    send();
  }
  expect(pack).toHaveBeenCalledTimes(1);
  expect(channel.send).not.toHaveBeenCalled();
  channel.bufferedAmount = 0;
  send();
  expect(pack).toHaveBeenCalledTimes(2);
  expect(pack.mock.calls[1][1]?.state).toBe(pack.mock.calls[0][0].state);
  const next = channel.send.mock.calls.map(([part]: [string]) =>
    assembler.receive(part),
  ).at(-1) as peerWindows.PeerStatePacket;
  const received = peerWindows.unpackPeerState(
    next.message,
    next.eventWindow,
    {
      matchId: first.message.matchId,
      events: first.message.state.events,
      state: first.message.state,
    },
    next,
  );
  expect(received.state).toEqual(JSON.parse(JSON.stringify(snapshot(battle))));
  channel.send.mockClear();
  channel.bufferedAmount = 128001;
  send(true);
  expect(pack).toHaveBeenCalledTimes(3);
  const final = channel.send.mock.calls.map(([part]: [string]) =>
    assembler.receive(part),
  ).at(-1) as peerWindows.PeerStatePacket;
  expect(final.message.replay).toBeDefined();
});

it.each(["offer", "answer"] as const)(
  "releases a stalled browser %s preparation after 25 seconds",
  async (kind) => {
    const s = fixture(),
      pending = deferred<void>();
    // Hold the common first local-description step without relying on ICE state.
    const work = kind === "offer" ? s.offer() : s.answer();
    s.peers[0].setLocalDescription.mockImplementation(() => pending.promise);
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(24999);
    expect(s.c.setup).toBe("gathering");
    expect(s.errors()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(s.c.setup).toBe("idle");
    expect(s.peers[0].close).toHaveBeenCalledOnce();
    expect(s.errors()).toEqual([
      expect.objectContaining({
        fatal: true,
        message: expect.stringContaining(
          "Preparing the connection took too long",
        ),
      }),
    ]);
    if (kind === "offer") expect(s.workers[0].terminate).toHaveBeenCalledOnce();
    pending.resolve();
    await work;
    expect(s.c.signal).toBe("");
    expect(s.errors()).toHaveLength(1);
  },
);

it.each(["offer", "answer"] as const)(
  "does not time out the manual %s exchange",
  async (kind) => {
    const s = fixture();
    await (kind === "offer" ? s.offer() : s.answer());
    const signal = s.c.signal;
    await vi.advanceTimersByTimeAsync(120000);
    expect(s.c.setup).toBe(kind);
    expect(s.c.signal).toBe(signal);
    expect(s.errors()).toEqual([]);
  },
);

const emptyIce = sdp + "a=ice-ufrag:example\r\na=ice-options:trickle\r\n";
const localIce = emptyIce +
  "a=candidate:1 1 udp 2113937151 example.local 5000 typ host\r\n";

it("rejects an unroutable exchange before the guest shares a useless reply", async () => {
  const s = fixture();
  const code = encodeSignal({ ...decodeSignal(invite), sdp: emptyIce });
  const work = s.c.answer(code, player);
  s.peers[0].createAnswer.mockResolvedValue({ type: "answer", sdp: emptyIce });
  await work;
  expect(s.c.setup).toBe("idle");
  expect(s.c.signal).toBe("");
  expect(s.errors()).toEqual([
    expect.objectContaining({ message: expect.stringContaining("network address") }),
  ]);
  expect(s.peers[0].close).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);

  const retry = s.c.answer(code, player);
  s.peers[1].createAnswer.mockResolvedValue({ type: "answer", sdp: localIce });
  await retry;
  expect(s.c.setup).toBe("answer");
  expect(decodeSignal(s.c.signal).sdp).toBe(localIce);
});

it("lets the host retry a reply with a route after an older guest sent none", async () => {
  const s = fixture();
  const work = s.offer();
  s.peers[0].setLocalDescription.mockImplementation(async () => {
    s.peers[0].localDescription = { type: "offer", sdp: emptyIce };
  });
  await work;
  const reply = decodeSignal(s.reply());
  // A candidate arriving after the invite is unavailable to the guest.
  s.peers[0].localDescription.sdp = localIce;
  await expect(s.c.accept(encodeSignal(reply))).rejects.toThrow("network address");
  expect(s.c.setup).toBe("offer");
  expect(s.peers[0].setRemoteDescription).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
  await s.c.accept(encodeSignal({ ...reply, sdp: localIce }));
  expect(s.c.setup).toBe("connecting");
});

it("accepts an invite with a route even if the guest could not gather one", async () => {
  const s = fixture();
  const code = encodeSignal({ ...decodeSignal(invite), sdp: localIce });
  const work = s.c.answer(code, player);
  s.peers[0].createAnswer.mockResolvedValue({ type: "answer", sdp: emptyIce });
  await work;
  expect(s.c.setup).toBe("answer");
  expect(decodeSignal(s.c.signal).sdp).toBe(emptyIce);
});

it("ends a guest's wait when ICE fails without a connection state event", async () => {
  const s = fixture();
  await s.answer();
  const pc = s.peers[0];
  pc.iceConnectionState = "disconnected";
  pc.oniceconnectionstatechange?.();
  expect(s.c.setup).toBe("answer");
  pc.iceConnectionState = "failed";
  pc.oniceconnectionstatechange?.();
  expect(s.c.setup).toBe("idle");
  expect(s.errors()).toHaveLength(1);
  expect(pc.close).toHaveBeenCalledOnce();
  await s.offer();
  pc.oniceconnectionstatechange?.();
  expect(s.c.setup).toBe("offer");
  expect(s.errors()).toHaveLength(1);
});

it("bounds a guest's wait for a data channel once the browser connects", async () => {
  const s = fixture();
  await s.answer();
  const pc = s.peers[0];
  pc.connectionState = "connected";
  pc.onconnectionstatechange();
  await vi.advanceTimersByTimeAsync(24999);
  expect(s.errors()).toEqual([]);
  pc.onconnectionstatechange();
  await vi.advanceTimersByTimeAsync(1);
  expect(s.c.setup).toBe("idle");
  expect(s.errors()[0].message).toContain("channel");
  expect(pc.close).toHaveBeenCalledOnce();
});

it("starts a fresh handshake deadline when a late guest channel opens", async () => {
  const s = fixture();
  const work = s.answer();
  const pc = s.peers[0];
  pc.connectionState = "connected";
  pc.onconnectionstatechange();
  await work;
  await vi.advanceTimersByTimeAsync(24000);
  s.open();
  await vi.advanceTimersByTimeAsync(2000);
  expect(s.c.setup).toBe("connecting");
  s.welcome();
  s.document.hidden = true;
  await vi.advanceTimersByTimeAsync(30000);
  expect(s.errors()).toEqual([]);
  expect(s.c.connected).toBe(true);
});

it("bounds a host's pending remote-description call and ignores its late success", async () => {
  const s = fixture();
  await s.offer();
  const pending = deferred<void>();
  s.peers[0].setRemoteDescription.mockImplementation(() => pending.promise);
  const work = s.c.accept(s.reply());
  expect(s.c.setup).toBe("connecting");
  await vi.advanceTimersByTimeAsync(25000);
  expect(s.c.setup).toBe("idle");
  expect(s.errors()[0].message).toContain("could not connect");
  pending.resolve();
  await work;
  expect(s.c.setup).toBe("idle");
});

it("deduplicates an in-flight accepted reply without extending its deadline", async () => {
  const s = fixture();
  await s.offer();
  const reply = s.reply(),
    pending = deferred<void>();
  s.peers[0].setRemoteDescription.mockImplementation(() => pending.promise);
  const first = s.c.accept(reply);
  await vi.advanceTimersByTimeAsync(24000);
  await s.c.accept(reply);
  expect(s.peers[0].setRemoteDescription).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1000);
  expect(s.errors()).toHaveLength(1);
  pending.resolve();
  await first;
});

it("returns a malformed browser reply to the same invite and permits retry", async () => {
  const s = fixture();
  await s.offer();
  const signal = s.c.signal,
    reply = s.reply();
  s.peers[0].setRemoteDescription.mockRejectedValueOnce(new Error("Bad SDP"));
  await expect(s.c.accept(reply)).rejects.toThrow("Bad SDP");
  expect(s.c.setup).toBe("offer");
  expect(s.c.signal).toBe(signal);
  await vi.advanceTimersByTimeAsync(30000);
  expect(s.errors()).toEqual([]);
  await s.c.accept(reply);
  expect(s.c.setup).toBe("connecting");
});

it("times out a silent open guest channel and closes its heartbeat", async () => {
  const s = fixture();
  await s.answer();
  const channel = s.open();
  expect(s.c.setup).toBe("connecting");
  await vi.advanceTimersByTimeAsync(25000);
  expect(s.errors()[0].message).toContain("game did not respond");
  expect(s.c.setup).toBe("idle");
  expect(channel.close).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

it.each(["blue", "red"] as const)(
  "clears the %s handshake deadline after welcome",
  async (team) => {
    const s = fixture();
    await (team === "blue" ? s.offer() : s.answer());
    s.open();
    s.welcome();
    s.document.hidden = true;
    await vi.advanceTimersByTimeAsync(60000);
    expect(s.c.setup).toBe("connected");
    expect(s.c.connected).toBe(true);
    expect(s.errors()).toEqual([]);
  },
);

it("keeps an early welcome connected when accepting the reply resolves later", async () => {
  const s = fixture();
  await s.offer();
  const pending = deferred<void>();
  s.peers[0].setRemoteDescription.mockImplementation(() => pending.promise);
  const work = s.c.accept(s.reply());
  s.welcome();
  pending.resolve();
  await work;
  await vi.advanceTimersByTimeAsync(30000);
  expect(s.c.setup).toBe("connected");
  expect(s.c.connected).toBe(true);
  expect(s.errors()).toEqual([]);
});

it.each([false, true])(
  "keeps a channel's handshake state when SDP finishes later (welcome: %s)",
  async (welcomed) => {
    const s = fixture(),
      pending = deferred<void>();
    const work = s.answer();
    s.peers[0].setLocalDescription.mockImplementation(() => pending.promise);
    await vi.advanceTimersByTimeAsync(0);
    s.open();
    if (welcomed) s.welcome();
    pending.resolve();
    await work;
    expect(s.c.signal).toBe("");
    expect(s.c.setup).toBe(welcomed ? "connected" : "connecting");
    s.document.hidden = true;
    await vi.advanceTimersByTimeAsync(30000);
    if (welcomed) {
      expect(s.c.setup).toBe("connected");
      expect(s.errors()).toEqual([]);
    } else {
      expect(s.c.setup).toBe("idle");
      expect(s.errors()[0].message).toContain("game did not respond");
    }
  },
);

it("clears session state immediately and drains only the previous channel on leave", async () => {
  const s = fixture();
  await s.offer();
  const channel = s.open();
  s.c.latency = 170;
  s.c.actionCount = 4;
  s.c.leave();
  expect(s.c.latency).toBe(0);
  expect(s.c.actionCount).toBe(0);
  expect(s.c.setup).toBe("idle");
  expect(channel.close).not.toHaveBeenCalled();
  await s.offer();
  await vi.advanceTimersByTimeAsync(150);
  expect(channel.close).toHaveBeenCalledOnce();
  expect(s.peers[0].close).toHaveBeenCalledOnce();
  expect(s.workers[0].terminate).toHaveBeenCalledOnce();
  expect(s.peers[1].close).not.toHaveBeenCalled();
  expect(s.workers[1].terminate).not.toHaveBeenCalled();
  expect(s.c.setup).toBe("offer");
});

it.each(["resolve", "reject"] as const)(
  "ignores an old reply's late %s after cancel and a fresh invite",
  async (finish) => {
    const s = fixture();
    await s.offer();
    const pending = deferred<void>();
    s.peers[0].setRemoteDescription.mockImplementation(() => pending.promise);
    const work = s.c.accept(s.reply());
    s.c.leave();
    await s.offer();
    const signal = s.c.signal;
    if (finish === "resolve") pending.resolve();
    else pending.reject(new Error("Old reply"));
    await work;
    await vi.advanceTimersByTimeAsync(30000);
    expect(s.c.setup).toBe("offer");
    expect(s.c.signal).toBe(signal);
    expect(s.peers[1].close).not.toHaveBeenCalled();
    expect(s.workers[1].terminate).not.toHaveBeenCalled();
    expect(s.errors()).toEqual([]);
  },
);

it("reads an invite from a link and explains a broken one", () => {
  const signal = {
    version: 1 as const, type: "offer" as const, id: "ab".repeat(12), mode: "classic" as const,
    sdp: "v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n",
  };
  const code = encodeSignal(signal);
  expect(decodeSignal(`https://arena.test/game/#battle=${code}`)).toEqual(signal);
  for (const broken of ["http://", "https://[", "https://arena.test/", "https://arena.test/#battle="])
    expect(() => decodeSignal(broken)).toThrow("Paste the complete battle invite or reply.");
});
