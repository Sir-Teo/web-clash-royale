export interface SoundOptions {
  pitch?: number;
  group?: string;
  maximum?: number;
}

interface EffectVoice {
  options: SoundOptions;
  source?: AudioBufferSourceNode;
  gain?: GainNode;
  level: number;
  stop: () => void;
}

const EFFECT_BUFFER_BUDGET = 16 * 1024 * 1024;
const EFFECT_RESUME_TIMEOUT_MS = 500;
const bufferBytes = (buffer: AudioBuffer) =>
  buffer.length * buffer.numberOfChannels * Float32Array.BYTES_PER_ELEMENT;

export function battleMusicCue(time: number) {
  const elapsed = Math.max(0, time);
  if (elapsed < 120)
    return { file: "battle", offset: elapsed };
  if (elapsed < 150)
    return { file: "battle-last-minute", offset: (elapsed - 120) % 29.996621 };
  if (elapsed < 180)
    return { file: "battle-final-30", offset: (elapsed - 150) % 20 };
  return { file: "battle-sudden-death", offset: (elapsed - 180) % 48 };
}

export class GameAudio {
  enabled = true;
  musicEnabled = false;
  private music: HTMLAudioElement | null = null;
  private musicFile = "";
  private musicOffset = 0;
  private musicStarting: HTMLAudioElement | null = null;
  private lastMusicAttempt = -Infinity;
  private context?: AudioContext | null;
  private resuming?: Promise<boolean>;
  private buffers = new Map<string, AudioBuffer>();
  private loads = new Map<string, Promise<AudioBuffer>>();
  private silence?: AudioBuffer;
  private warmQueue?: { files: Iterator<string, undefined>; remaining: number };
  // Keep only the byte counts of clips that missed the warmup cutoff.
  // A resume with the same hand can then stop before decoding them again.
  private deferredSizes = new Map<string, number>();
  private warming = 0;
  private decodedBytes = 0;
  private last = new Map<string, number>();
  private active = new Set<EffectVoice>();
  private rate = 1;
  private effectScale = 1;
  private musicScale = 1;

  setVolumes(sound = 100, music = 100) {
    const effects = sound / 100;
    if (this.effectScale !== effects) {
      this.effectScale = effects;
      for (const voice of this.active)
        if (voice.gain) voice.gain.gain.value = voice.level * effects;
    }
    this.musicScale = music / 100;
    if (this.music) this.music.volume = 0.12 * this.musicScale;
  }

  get musicState() {
    return {
      file: this.musicFile || null,
      position: this.music?.currentTime ?? 0,
      paused: this.music?.paused ?? true,
      rate: this.music?.playbackRate ?? this.rate,
      volume: this.music?.volume ?? 0.12 * this.musicScale,
    };
  }
  unlock() {
    if (!this.enabled || this.context === null || this.resuming) return;
    let context: AudioContext;
    try {
      context = this.context ??= new AudioContext();
    } catch (error) {
      this.context = null;
      console.warn("Cannot initialize arena sound effects", error);
      return;
    }
    if (context.state === "running") return;
    // Autoplay can leave resume() pending. Don't hold effects until a later gesture.
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), EFFECT_RESUME_TIMEOUT_MS);
    });
    this.resuming = Promise.race([context.resume().then(() => true), timeout])
      .catch((error) => {
        console.warn("Cannot resume arena sound effects", error);
        return false;
      })
      .finally(() => {
        clearTimeout(timer);
        this.resuming = undefined;
      });
  }
  private loadEffect(context: AudioContext, name: string, preload = false) {
    let pending = this.loads.get(name);
    if (!pending) {
      const url = `${import.meta.env.BASE_URL}assets/audio/${name}.ogg`;
      // Let the three small in-flight clips finish across navigation. WebKit
      // reports interrupted fetches as access errors before pagehide fires.
      pending = (preload ? fetch(url, { keepalive: true }) : fetch(url))
        .then((response) => {
          if (!response.ok)
            throw new Error(`Sound effect ${name}: HTTP ${response.status}`);
          return response.arrayBuffer();
        })
        .then((bytes) => context.decodeAudioData(bytes))
        .finally(() => this.loads.delete(name));
      this.loads.set(name, pending);
    }
    return pending;
  }
  private remember(name: string, buffer: AudioBuffer) {
    if (!this.buffers.delete(name)) {
      const size = bufferBytes(buffer);
      if (size > EFFECT_BUFFER_BUDGET) return;
      for (const [key, old] of this.buffers) {
        if (this.decodedBytes + size <= EFFECT_BUFFER_BUDGET) break;
        this.buffers.delete(key);
        this.decodedBytes -= bufferBytes(old);
      }
      this.decodedBytes += size;
    }
    this.deferredSizes.delete(name);
    this.buffers.set(name, buffer);
  }
  preloadEffects(files: Iterable<string>) {
    const context = this.context;
    if (!this.enabled || !context) return;
    const unique = new Set(files);
    unique.delete("dummy_01");
    this.warmQueue = unique.size
      ? { files: unique.values(), remaining: EFFECT_BUFFER_BUDGET }
      : undefined;
    for (let i = this.warming; i < Math.min(3, unique.size); i++)
      void this.warmEffects(context);
  }
  private async warmEffects(context: AudioContext) {
    this.warming++;
    try {
      while (this.warmQueue && this.warmQueue.remaining > 0) {
        const queue = this.warmQueue;
        const name = queue.files.next().value;
        if (name === undefined) break;
        if ((this.deferredSizes.get(name) ?? 0) > queue.remaining) {
          queue.remaining = 0;
          break;
        }
        try {
          const buffer = this.buffers.get(name) ?? await this.loadEffect(context, name, true);
          if (queue !== this.warmQueue) continue;
          // Count hits too. A repeated warmup must not evict the opening hand
          // by spending another full cache on lower-priority effects.
          const size = bufferBytes(buffer);
          queue.remaining -= size;
          if (queue.remaining >= 0) this.remember(name, buffer);
          else this.deferredSizes.set(name, size);
        } catch (error) {
          if (queue !== this.warmQueue) continue;
          // Fetches can fail before pagehide runs. Stop speculative work
          // when the network disconnects or a navigation cancels a request.
          if (
            error instanceof TypeError ||
            (error instanceof DOMException && error.name === "AbortError")
          ) break;
          console.warn(`Cannot preload sound effect ${name}`, error);
        }
      }
    } finally {
      if (--this.warming === 0) this.warmQueue = undefined;
    }
  }
  play(name: string, volume = 0.45, options: SoundOptions = {}) {
    const context = this.context;
    if (!this.enabled || !context) return;
    const resuming = context.state === "running" ? undefined : this.resuming;
    if (context.state !== "running" && !resuming) return;
    if (options.group) {
      if (options.maximum) {
        let voices = 0;
        for (const voice of this.active.values()) {
          if (voice.options.group === options.group && ++voices >= options.maximum)
            return;
        }
      }
    } else {
      const now = performance.now();
      if (now - (this.last.get(name) ?? -1000) < 80) return;
      this.last.set(name, now);
    }
    // Short effects should not enter WebKit's media-session/Now Playing scan.
    // Music still uses a streaming media element for phase changes and seeking.
    const release = () => {
      if (!this.active.delete(voice)) return;
      if (voice.source) {
        voice.source.onended = null;
        voice.source.disconnect();
      }
      voice.gain?.disconnect();
    };
    const stop = () => {
      if (!this.active.has(voice)) return;
      voice.source?.stop();
      release();
    };
    const voice: EffectVoice = { options, stop, level: Math.max(0, Math.min(1, volume)) };
    const failed = (error: unknown) => {
      release();
      console.warn(`Cannot play sound effect ${name}`, error);
    };
    const start = (buffer: AudioBuffer) => {
      if (!this.active.has(voice)) return;
      if (context.state !== "running") {
        release();
        return;
      }
      try {
        const source = voice.source = context.createBufferSource();
        const gain = voice.gain = context.createGain();
        gain.gain.value = voice.level * this.effectScale;
        source.buffer = buffer;
        source.playbackRate.value = this.rate * (options.pitch ?? 1);
        source.connect(gain).connect(context.destination);
        source.onended = release;
        source.start();
      } catch (error) {
        failed(error);
      }
    };
    this.active.add(voice);
    const loadAndStart = () => {
      if (name === "dummy_01") {
        // The 46-sample placeholder yields no PCM in browser Vorbis decoders.
        try {
          start(this.silence ??= context.createBuffer(1, 46, 44100));
        } catch (error) {
          failed(error);
        }
        return;
      }
      const cached = this.buffers.get(name);
      if (cached) {
        this.remember(name, cached);
        start(cached);
      } else void this.loadEffect(context, name).then((buffer) => {
        if (!this.active.has(voice)) return;
        this.remember(name, buffer);
        start(buffer);
      }, failed);
    };
    if (resuming) {
      void resuming.then((ok) => {
        if (!this.active.has(voice)) return;
        if (ok) loadAndStart();
        else release();
      });
    } else loadAndStart();
    return stop;
  }
  startMusic(time = 0) {
    this.lastMusicAttempt = -Infinity;
    this.syncMusic(time, true, true);
  }
  syncMusic(time: number, active: boolean, seek = false) {
    if (!active || !this.musicEnabled) {
      this.stopMusic();
      return;
    }
    const cue = battleMusicCue(time);
    this.musicOffset = cue.offset;
    if (!this.music || this.musicFile !== cue.file) {
      this.music?.pause();
      const track = new Audio(`${import.meta.env.BASE_URL}assets/audio/${cue.file}.ogg`);
      track.loop = true;
      track.volume = 0.12 * this.musicScale;
      track.playbackRate = this.rate;
      track.addEventListener("loadedmetadata", () => {
        if (this.music === track) this.seekMusic(track);
      }, { once: true });
      this.music = track;
      this.musicFile = cue.file;
      this.lastMusicAttempt = -Infinity;
      seek = true;
    }
    if (seek) this.seekMusic(this.music);
    if (this.music.paused && this.musicStarting !== this.music &&
        performance.now() - this.lastMusicAttempt > 500) {
      this.lastMusicAttempt = performance.now();
      const track = this.music;
      this.musicStarting = track;
      void track.play().catch(() => {}).finally(() => {
        if (this.musicStarting === track) this.musicStarting = null;
      });
    }
  }
  private seekMusic(track: HTMLAudioElement) {
    try { track.currentTime = this.musicOffset; } catch { /* Wait for metadata. */ }
  }
  stopMusic() {
    if (this.music && !this.music.paused) this.music.pause();
    this.musicStarting = null;
  }
  stopEffects() {
    for (const voice of this.active.values()) voice.stop();
  }
  setRate(rate: number) {
    this.rate = Math.max(0.25, Math.min(4, rate));
    if (this.music) this.music.playbackRate = this.rate;
    for (const { source, options } of this.active)
      if (source) source.playbackRate.value = this.rate * (options.pitch ?? 1);
  }
  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) {
      this.warmQueue = undefined;
      this.stopEffects();
    }
  }
}
