import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GameAudio, battleMusicCue } from "../src/game/audio";
const instances: FakeAudio[] = [];
class FakeAudio {
  volume = 1;
  playbackRate = 1;
  loop = false;
  paused = true;
  currentTime = 0;
  listeners = new Map<string, () => void>();
  play = vi.fn(() => {
    this.paused = false;
    return Promise.resolve();
  });
  pause = vi.fn(() => { this.paused = true; });
  constructor(public src = "") {
    instances.push(this);
  }
  addEventListener(name: string, listener: () => void) {
    this.listeners.set(name, listener);
  }
}
const sources: FakeSource[] = [];
class FakeGain {
  gain = { value: 1 };
  connect() {}
  disconnect() {}
}
class FakeSource {
  playbackRate = { value: 1 };
  buffer: AudioBuffer | null = null;
  onended: (() => void) | null = null;
  gain?: FakeGain;
  start = vi.fn();
  stop = vi.fn();
  connect(gain: FakeGain) {
    this.gain = gain;
    return gain;
  }
  disconnect() {}
}
class FakeAudioContext {
  state: AudioContextState = "running";
  destination = {};
  decodeAudioData = vi.fn(async () => ({ length: 50, numberOfChannels: 1 }));
  createGain() {
    return new FakeGain();
  }
  createBuffer(numberOfChannels: number, length: number, sampleRate: number) {
    return { numberOfChannels, length, sampleRate };
  }
  createBufferSource() {
    const source = new FakeSource();
    sources.push(source);
    return source;
  }
}
const fetchSound = vi.fn(async () => new Response(new Uint8Array([0])));
beforeEach(() => {
  instances.length = 0;
  sources.length = 0;
  fetchSound.mockReset();
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.stubGlobal("fetch", fetchSound);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
describe("battle cue audio", () => {
  it("uses the archived battle, final-minute, final-30, and sudden-death tracks", () => {
    expect(battleMusicCue(0)).toEqual({ file: "battle", offset: 0 });
    expect(battleMusicCue(119).file).toBe("battle");
    expect(battleMusicCue(120)).toEqual({ file: "battle-last-minute", offset: 0 });
    expect(battleMusicCue(149).file).toBe("battle-last-minute");
    expect(battleMusicCue(150)).toEqual({ file: "battle-final-30", offset: 0 });
    expect(battleMusicCue(179).file).toBe("battle-final-30");
    expect(battleMusicCue(180)).toEqual({ file: "battle-sudden-death", offset: 0 });
    expect(battleMusicCue(230)).toEqual({ file: "battle-sudden-death", offset: 2 });
  });
  it("switches music with match time and resumes the correct phase after pause or seek", () => {
    const audio = new GameAudio();
    audio.musicEnabled = true;
    audio.startMusic(8);
    const main = instances.at(-1)!;
    expect(main.src).toContain("assets/audio/battle.ogg");
    expect(main.currentTime).toBe(8);
    expect(main.loop).toBe(true);
    audio.syncMusic(125, true);
    const minute = instances.at(-1)!;
    expect(main.pause).toHaveBeenCalledOnce();
    expect(minute.src).toContain("assets/audio/battle-last-minute.ogg");
    expect(minute.currentTime).toBe(5);
    audio.syncMusic(153, true);
    const final = instances.at(-1)!;
    expect(final.src).toContain("assets/audio/battle-final-30.ogg");
    expect(final.currentTime).toBe(3);
    audio.syncMusic(200, true);
    const sudden = instances.at(-1)!;
    expect(sudden.src).toContain("assets/audio/battle-sudden-death.ogg");
    expect(sudden.currentTime).toBe(20);
    audio.setRate(2);
    expect(sudden.playbackRate).toBe(2);
    audio.syncMusic(202, false);
    expect(sudden.paused).toBe(true);
    audio.startMusic(203);
    expect(instances.at(-1)).toBe(sudden);
    expect(sudden.currentTime).toBe(23);
    expect(sudden.paused).toBe(false);
    audio.setEnabled(false);
    expect(sudden.paused).toBe(false);
    audio.stopMusic();
    expect(sudden.paused).toBe(true);
  });
  it("keeps selected battle music on when sound effects are disabled", () => {
    const audio = new GameAudio();
    audio.setEnabled(false);
    audio.musicEnabled = true;
    audio.startMusic(125);
    const track = instances.at(-1)!;
    expect(track.src).toContain("battle-last-minute.ogg");
    expect(track.paused).toBe(false);
    audio.play("fireball_hit_01");
    expect(instances).toHaveLength(1);
    audio.syncMusic(160, true);
    expect(instances.at(-1)!.src).toContain("battle-final-30.ogg");
  });
  it("can stop an emote voice without silencing an active combat cue", async () => {
    const audio = new GameAudio();
    audio.unlock();
    audio.play("fireball_hit_01");
    await vi.waitFor(() => expect(sources).toHaveLength(1));
    const combat = sources[0];
    const stop = audio.play("king_laughter_01");
    await vi.waitFor(() => expect(sources).toHaveLength(2));
    const voice = sources[1];
    stop!();
    expect(voice.stop).toHaveBeenCalledOnce();
    expect(combat.stop).not.toHaveBeenCalled();
    audio.stopEffects();
    expect(combat.stop).toHaveBeenCalledOnce();
    expect(voice.stop).toHaveBeenCalledOnce();
  });
  it("follows replay speed and stops all active effects on pause or mute", async () => {
    const audio = new GameAudio();
    audio.unlock();
    audio.play("10_cd_02", 0.3);
    await vi.waitFor(() => expect(sources).toHaveLength(1));
    const ten = sources[0];
    expect(ten.gain?.gain.value).toBe(0.3);
    audio.setRate(4);
    expect(ten.playbackRate.value).toBe(4);
    audio.play("9_cd_02");
    await vi.waitFor(() => expect(sources).toHaveLength(2));
    const nine = sources[1];
    expect(nine.playbackRate.value).toBe(4);
    audio.stopEffects();
    expect(ten.stop).toHaveBeenCalledOnce();
    expect(nine.stop).toHaveBeenCalledOnce();
    audio.play("extratime_jingle_02");
    await vi.waitFor(() => expect(sources).toHaveLength(3));
    const overtime = sources[2];
    audio.setEnabled(false);
    expect(overtime.stop).toHaveBeenCalledOnce();
    audio.play("8_cd_02");
    expect(fetchSound).toHaveBeenCalledTimes(3);
  });
  it("releases ended sounds instead of retaining them for later stops", async () => {
    const audio = new GameAudio();
    audio.unlock();
    audio.play("1_cd_02");
    await vi.waitFor(() => expect(sources).toHaveLength(1));
    const one = sources[0];
    one.onended!();
    audio.stopEffects();
    expect(one.stop).not.toHaveBeenCalled();
  });
  it("shares a pending effect decode and never starts a cue canceled before it resolves", async () => {
    const audio = new GameAudio();
    audio.unlock();
    const stop = audio.play("strike", 0.4, { group: "strike", pitch: 0.9 })!;
    audio.play("strike", 0.5, { group: "strike" });
    stop();
    await vi.waitFor(() => expect(sources).toHaveLength(1));
    expect(sources[0].gain?.gain.value).toBe(0.5);
    expect(sources[0].playbackRate.value).toBe(1);
    audio.play("strike", 0.6, { group: "strike" });
    expect(sources).toHaveLength(2);
    expect(fetchSound).toHaveBeenCalledOnce();
    expect(instances).toEqual([]);
  });
  it("plays the un-decodable silent placeholder without creating a media element", () => {
    const audio = new GameAudio();
    audio.unlock();
    audio.play("dummy_01");
    expect(sources[0].buffer).toMatchObject({
      numberOfChannels: 1,
      length: 46,
      sampleRate: 44100,
    });
    expect(sources[0].start).toHaveBeenCalledOnce();
    expect(fetchSound).not.toHaveBeenCalled();
    expect(instances).toEqual([]);
  });
  it.each([new TypeError("Disconnected"), new DOMException("Leaving", "AbortError")])(
    "stops speculative requests on %s and can warm a later match",
    async (error) => {
      const audio = new GameAudio();
      audio.unlock();
      fetchSound.mockRejectedValue(error);
      audio.preloadEffects(["a", "b", "c", "d", "e", "f"]);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(fetchSound).toHaveBeenCalledTimes(3);

      fetchSound.mockReset();
      audio.preloadEffects(["a"]);
      audio.play("a");
      await vi.waitFor(() => expect(sources).toHaveLength(1));
      expect(fetchSound).toHaveBeenCalledOnce();
    },
  );
  it("shares queued downloads with playback and cancels unstarted preload work", async () => {
    const respond: (() => void)[] = [];
    fetchSound.mockImplementation(() =>
      new Promise<Response>((resolve) => {
        respond.push(() => resolve(new Response(new Uint8Array([0]))));
      }),
    );
    const audio = new GameAudio();
    audio.unlock();
    audio.preloadEffects(["click", "drop", "deploy", "unused"]);
    expect(respond).toHaveLength(3);
    audio.play("drop");
    expect(respond).toHaveLength(3);
    audio.preloadEffects([]);
    for (const finish of respond) finish();
    await vi.waitFor(() => expect(sources).toHaveLength(1));
    expect(fetchSound).toHaveBeenCalledTimes(3);
  });
  it("bounds speculative decodes, including cache hits, and serves omitted effects on demand", async () => {
    vi.stubGlobal("AudioContext", class extends FakeAudioContext {
      override decodeAudioData = vi.fn(async () => ({ length: 524288, numberOfChannels: 2 }));
    });
    const audio = new GameAudio();
    audio.unlock();
    const opening = ["one", "two", "three", "four"];
    const plan = ["dummy_01", "one", ...opening, "five", "six", "seven", "eight"];
    audio.preloadEffects(plan);
    await new Promise(resolve => setTimeout(resolve, 0));
    // Four 4 MiB clips fit. Two other requests may already be in flight.
    const requests = fetchSound.mock.calls.length;
    expect(requests).toBeGreaterThanOrEqual(4);
    expect(requests).toBeLessThanOrEqual(6);
    audio.preloadEffects(plan);
    for (const file of opening) audio.play(file);
    expect(sources).toHaveLength(4);
    expect(fetchSound).toHaveBeenCalledTimes(requests);
    audio.play("eight");
    await vi.waitFor(() => expect(sources).toHaveLength(5));
    expect(fetchSound).toHaveBeenCalledTimes(requests + 1);
  });
  it("remembers the cutoff across resumes and reconsiders a deferred sound in a new hand", async () => {
    vi.stubGlobal("AudioContext", class extends FakeAudioContext {
      override decodeAudioData = vi.fn(async () => ({ length: 1_250_000, numberOfChannels: 1 }));
    });
    const audio = new GameAudio();
    audio.unlock();
    const plan = ["one", "two", "three", "four", "five", "six", "seven"];
    audio.preloadEffects(plan);
    await new Promise(resolve => setTimeout(resolve, 0));
    const requests = fetchSound.mock.calls.length;
    audio.preloadEffects(plan);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(fetchSound).toHaveBeenCalledTimes(requests);
    audio.preloadEffects(["four"]);
    await new Promise(resolve => setTimeout(resolve, 0));
    audio.play("four");
    expect(sources).toHaveLength(1);
    expect(fetchSound).toHaveBeenCalledTimes(requests + 1);
  });
  it("keeps the replacement warmup running when all three previous downloads fail", async () => {
    const cancel: (() => void)[] = [];
    fetchSound.mockImplementation(() => new Promise((_, reject) =>
      cancel.push(() => reject(new TypeError("Canceled"))),
    ));
    const audio = new GameAudio();
    audio.unlock();
    audio.preloadEffects(["a", "b", "c", "d"]);
    expect(cancel).toHaveLength(3);
    fetchSound.mockReset();
    audio.preloadEffects(["new"]);
    cancel.forEach(reject => reject());
    await new Promise(resolve => setTimeout(resolve, 0));
    audio.play("new");
    expect(sources).toHaveLength(1);
    expect(fetchSound).toHaveBeenCalledOnce();
  });
  it("discards late speculative results when sound is muted", async () => {
    const audio = new GameAudio();
    audio.unlock();
    audio.preloadEffects(["late"]);
    audio.setEnabled(false);
    await new Promise(resolve => setTimeout(resolve, 0));
    audio.setEnabled(true);
    audio.play("late");
    expect(fetchSound).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => expect(sources).toHaveLength(1));
  });
  it("limits native sound groups and applies their pitch multiplier at replay speed", async () => {
    const audio = new GameAudio();
    audio.unlock();
    const options = { group: "generic death", maximum: 3, pitch: 0.97 };
    for (let i = 0; i < 60; i++) audio.play("npc_die_04", 0.14, options);
    await vi.waitFor(() => expect(sources).toHaveLength(3));
    expect(sources.every((s) => s.playbackRate.value === 0.97)).toBe(true);
    audio.setRate(4);
    expect(sources.every((s) => s.playbackRate.value === 3.88)).toBe(true);
    sources[0].onended!();
    audio.play("npc_die_04", 0.14, options);
    expect(sources).toHaveLength(4);
    expect(sources[3].playbackRate.value).toBe(3.88);
    audio.stopEffects();
    expect(sources.slice(1).every((s) => s.stop.mock.calls.length === 1)).toBe(true);
    audio.play("npc_die_04", 0.14, options);
    expect(sources).toHaveLength(5);
  });
  it("uses source groups independently when they share a file", async () => {
    const audio = new GameAudio();
    audio.unlock();
    audio.play("npc_die_02", 0.01, { group: "bat", maximum: 1 });
    audio.play("npc_die_02", 0.01, { group: "skeleton", maximum: 1 });
    audio.play("npc_die_02", 0.01, { group: "bat", maximum: 1 });
    await vi.waitFor(() => expect(sources).toHaveLength(2));
  });
  it("drops cues from a blocked unlock instead of playing them on a later gesture", async () => {
    vi.useFakeTimers();
    const context = new class extends FakeAudioContext {
      override state: AudioContextState = "suspended";
      resume = vi.fn()
        .mockImplementationOnce(() => new Promise<void>(() => {}))
        .mockImplementationOnce(async () => { this.state = "running"; });
    }();
    vi.stubGlobal("AudioContext", class { constructor() { return context; } });
    const audio = new GameAudio();
    audio.unlock();
    audio.unlock();
    expect(context.resume).toHaveBeenCalledOnce();
    audio.play("missed-strike", 0.45, { group: "strike", maximum: 1 });
    await vi.advanceTimersByTimeAsync(600);
    audio.play("while-locked");
    expect(fetchSound).not.toHaveBeenCalled();
    expect(sources).toHaveLength(0);
    audio.unlock();
    audio.play("current-strike", 0.45, { group: "strike", maximum: 1 });
    await vi.advanceTimersByTimeAsync(0);
    expect(context.resume).toHaveBeenCalledTimes(2);
    expect(sources).toHaveLength(1);
    expect(sources[0].start).toHaveBeenCalledOnce();
    expect(fetchSound).toHaveBeenCalledExactlyOnceWith("/assets/audio/current-strike.ogg");
  });
  it("evicts the least recently used decoded effect when the buffer budget is exceeded", async () => {
    vi.stubGlobal("AudioContext", class extends FakeAudioContext {
      override decodeAudioData = vi.fn(async () => ({ length: 1_250_000, numberOfChannels: 1 }));
    });
    const audio = new GameAudio();
    audio.unlock();
    const play = async (file: string, count: number) => {
      audio.play(file, 0.45, { group: file });
      await vi.waitFor(() => expect(sources).toHaveLength(count));
      audio.stopEffects();
    };
    await play("first", 1);
    await play("second", 2);
    await play("third", 3);
    await play("first", 4);
    await play("fourth", 5);
    await play("first", 6);
    expect(fetchSound).toHaveBeenCalledTimes(4);
    await play("second", 7);
    expect(fetchSound).toHaveBeenLastCalledWith("/assets/audio/second.ogg");
    expect(fetchSound).toHaveBeenCalledTimes(5);
  });
});

it("scales active and new effects independently of streamed music across phases", () => {
  const audio = new GameAudio();
  audio.unlock();
  audio.musicEnabled = true;
  audio.setVolumes(25, 50);
  audio.startMusic(1);
  audio.play("dummy_01", 0.4, { group: "a" });
  expect(sources[0].gain!.gain.value).toBeCloseTo(0.1);
  expect(instances[0].volume).toBeCloseTo(0.06);
  audio.setVolumes(80, 25);
  expect(sources[0].gain!.gain.value).toBeCloseTo(0.32);
  expect(instances[0].volume).toBeCloseTo(0.03);
  audio.syncMusic(122, true);
  expect(instances[1].volume).toBeCloseTo(0.03);
  audio.setEnabled(false);
  audio.setEnabled(true);
  audio.play("dummy_01", 0.5, { group: "b" });
  expect(sources[1].gain!.gain.value).toBeCloseTo(0.4);
});
