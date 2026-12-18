import { LinearFilter, SRGBColorSpace, TextureLoader, type Texture } from "three";

/** Keep normalized atlas UVs while bounding decoded and GPU texture memory. */
export function textureSize(width: number, height: number, limit: number) {
  const scale = Math.min(1, limit / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function limitTexture(texture: Texture, limit: number) {
  const image = texture.image as HTMLImageElement;
  if (!image || !Number.isFinite(limit)) return texture;
  const size = textureSize(image.width, image.height, limit);
  if (size.width === image.width && size.height === image.height)
    return texture;
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) return texture;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, size.width, size.height);
  texture.userData.sourceBytes = image.width * image.height * 4;
  texture.image = canvas;
  texture.needsUpdate = true;
  return texture;
}

export function prepareAtlas(texture: Texture, limit: number) {
  limitTexture(texture, limit);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

// Navigation may cancel in-flight jobs before destroying the document. Keep
// their successors queued until a visible page can actually request the files.
let paused: Promise<void> | undefined;
let resume: (() => void) | undefined;

export function setArtworkPaused(value: boolean) {
  if (value) {
    paused ??= new Promise<void>(resolve => { resume = resolve; });
  } else {
    resume?.();
    resume = undefined;
    paused = undefined;
  }
}

/** Coalesce fetches and decodes, including requests from another library.
 * The owning library releases each texture once, even after partial failure. */
export class AtlasLoader {
  private readonly loader = new TextureLoader();
  private readonly requests = new Map<string, Promise<Texture>>();
  readonly textures = new Set<Texture>();
  private disposed = false;

  constructor(private readonly folder: string, private readonly limit: number) {}

  load(file: string) {
    const pending = this.requests.get(file);
    if (pending) return pending;
    const task = this.loadAtlas(`${import.meta.env.BASE_URL}assets/${this.folder}/${file}`)
      .then(texture => {
        if (this.disposed) {
          texture.dispose();
          throw new Error("Atlas loader disposed");
        }
        this.textures.add(texture);
        return prepareAtlas(texture, this.limit);
      });
    this.requests.set(file, task);
    task.catch(() => this.requests.delete(file));
    return task;
  }

  private async loadAtlas(url: string) {
    while (paused) await paused;
    if (this.disposed) throw new Error("Atlas loader disposed");
    return this.loader.loadAsync(url);
  }

  forget(file: string, texture: Texture) {
    this.requests.delete(file);
    this.textures.delete(texture);
  }

  destroy() {
    this.disposed = true;
    this.clear();
  }

  clear() {
    for (const texture of this.textures) texture.dispose();
    this.requests.clear();
    this.textures.clear();
  }
}

/** Bound simultaneous image decodes; callers retain their original atlas indexes. */
export async function loadLimited<T>(
  items: readonly T[],
  limit: number,
  visit: (item: T, index: number) => Promise<void>,
) {
  if (!(limit >= 1)) throw new RangeError("Invalid asset loading limit");
  let next = 0;
  await Promise.all(
    Array.from(
      { length: Math.min(items.length, Math.floor(limit)) },
      async () => {
        while (next < items.length) {
          const index = next++;
          while (paused) await paused;
          await visit(items[index], index);
        }
      },
    ),
  );
}

/** Share a decode limit across overlapping hands, seeks and deck changes.
 * Reserve a key when queued so repeated requests wait for the same job. */
export class AssetQueue<K> {
  private readonly jobs = new Map<K, Promise<void>>();
  private readonly waiting: Array<() => void> = [];
  private running = 0;

  constructor(private readonly limit: number) {
    if (!Number.isInteger(limit) || limit < 1) throw new RangeError("Invalid asset loading limit");
  }

  request(key: K, load: () => Promise<void>): Promise<void> {
    const existing = this.jobs.get(key);
    if (existing) return existing;
    let start!: () => void;
    const job = new Promise<void>((resolve, reject) => {
      start = async () => {
        this.running++;
        try {
          while (paused) await paused;
          await load();
          resolve();
        } catch (error) {
          reject(error);
        } finally {
          this.jobs.delete(key);
          this.running--;
          this.waiting.shift()?.();
        }
      };
    });
    this.jobs.set(key, job);
    if (this.running < this.limit) start();
    else this.waiting.push(start);
    return job;
  }
}
