import type { Page } from "@playwright/test";

// Range inputs normalize trailing zeros; Playwright fill checks that exact value.
export const replaySeekValue = (percent: number) =>
  Number(percent.toFixed(2)).toString();

type EffectPlay = {
  path: string;
  rate: number;
  volume: number;
  time: number;
  outcome: AudioContextState | "playing";
  paused: boolean;
};
type AudioProbeWindow = Window & {
  __arena?: { time: number };
  __combatAudioLog?: EffectPlay[];
  __combatAudioReady?: Set<string>;
};

export async function observeCombatAudio(page: Page) {
  await page.addInitScript(() => {
    const responsePaths = new WeakMap<Response, string>();
    const bytesPaths = new WeakMap<ArrayBuffer, string>();
    const bufferPaths = new WeakMap<AudioBuffer, string>();
    const gains = new WeakMap<AudioBufferSourceNode, GainNode>();
    const log: EffectPlay[] = [];
    Object.defineProperty(window, "__combatAudioLog", { value: log });
    const ready = new Set<string>();
    Object.defineProperty(window, "__combatAudioReady", { value: ready });
    const fetchResponse = window.fetch.bind(window);
    window.fetch = async (...args) => {
      const input = args[0];
      const path = new URL(
        input instanceof Request ? input.url : input,
        location.href,
      ).pathname;
      const response = await fetchResponse(...args);
      // A deduplicated service-worker response can have another file's URL.
      if (path.includes("/assets/audio/")) responsePaths.set(response, path);
      return response;
    };
    const read = Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer = async function () {
      const data = await read.call(this);
      const path = responsePaths.get(this);
      if (path) bytesPaths.set(data, path);
      return data;
    };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = function (...args) {
      const path = bytesPaths.get(args[0]);
      const result = decode.apply(this, args);
      if (path)
        void result.then(
          (buffer) => {
            bufferPaths.set(buffer, path);
            ready.add(path);
          },
          () => {},
        );
      return result;
    };
    const createBuffer = BaseAudioContext.prototype.createBuffer;
    BaseAudioContext.prototype.createBuffer = function (...args) {
      const buffer = createBuffer.apply(this, args);
      if (buffer.length === 46 && buffer.sampleRate === 44100 && buffer.numberOfChannels === 1)
        bufferPaths.set(buffer, "/assets/audio/dummy_01.ogg");
      return buffer;
    };
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (
      this: AudioNode,
      ...args: unknown[]
    ) {
      if (this instanceof AudioBufferSourceNode && args[0] instanceof GainNode)
        gains.set(this, args[0]);
      return Reflect.apply(connect, this, args);
    };
    const entries = new WeakMap<AudioBufferSourceNode, EffectPlay>();
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args);
      const path = this.buffer && bufferPaths.get(this.buffer);
      if (!path) return;
      const entry: EffectPlay = {
        path,
        rate: this.playbackRate.value,
        volume: gains.get(this)?.gain.value ?? 1,
        time: (window as AudioProbeWindow).__arena?.time ?? 0,
        outcome:
          this.context.state === "running" ? "playing" : this.context.state,
        paused: false,
      };
      entries.set(this, entry);
      log.push(entry);
      this.addEventListener(
        "ended",
        () => {
          entry.paused = true;
        },
        { once: true },
      );
    };
    const stop = AudioBufferSourceNode.prototype.stop;
    AudioBufferSourceNode.prototype.stop = function (...args) {
      stop.apply(this, args);
      const entry = entries.get(this);
      if (entry) entry.paused = true;
    };
  });
}
export const playedCombatAudio = (page: Page, files?: string[]) =>
  page.evaluate(
    (paths) =>
      (window as AudioProbeWindow).__combatAudioLog!.filter(
        (entry) => !paths || paths.includes(entry.path),
      ),
    files,
  );

export const combatAudioReady = (page: Page, files: string[]) =>
  page.evaluate(
    (paths) =>
      paths.every((path) =>
        (window as AudioProbeWindow).__combatAudioReady!.has(path),
      ),
    files,
  );

export async function decodeAudioFiles(page: Page, files: string[]) {
  return page.evaluate(async (paths) => {
    const context = new AudioContext();
    const decoded: { path: string; duration: number }[] = [];
    try {
      for (let offset = 0; offset < paths.length; offset += 6) {
        decoded.push(
          ...(await Promise.all(
            paths.slice(offset, offset + 6).map(async (path) => {
              const response = await fetch(path);
              if (!response.ok)
                throw new Error(`${path}: HTTP ${response.status}`);
              try {
                const { duration } = await context.decodeAudioData(
                  await response.arrayBuffer(),
                );
                return { path, duration };
              } catch (error) {
                throw new Error(`${path}: Web Audio decode failed`, {
                  cause: error,
                });
              }
            }),
          )),
        );
      }
      return decoded;
    } finally {
      await context.close();
    }
  }, files);
}
