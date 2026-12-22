import { LinearFilter, SRGBColorSpace, Texture, TextureLoader, type WebGLRenderer } from "three";
import { sheetPath } from "./phone-sheets";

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
  // The canvas inherits the row order of its source and outlives an upload.
  if (typeof ImageBitmap !== "undefined" && texture.image instanceof ImageBitmap) {
    encoded.delete(texture);
    texture.image.close();
  }
  texture.image = canvas;
  texture.needsUpdate = true;
  return texture;
}

export function prepareAtlas(texture: Texture, limit: number) {
  limitTexture(texture, limit);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  // Upload now instead of on the frame that first shows the unit. Waiting would
  // also hold the decoded pixels of every card that has not been played.
  if (encoded.has(texture)) upload?.(texture);
  return texture;
}

// Images decode while uploading, on the main thread. A bitmap decodes on a
// worker thread, but its orientation and alpha are fixed at creation. Browsers
// have shipped bugs in both options, so test an actual upload before using it.
const BITMAP_OPTIONS: ImageBitmapOptions = {
  imageOrientation: "flipY",
  premultiplyAlpha: "none",
  // Three disables conversion for sRGB images as well.
  colorSpaceConversion: "none",
};
// One pixel wide: translucent (200, 100, 50, 128) above opaque blue.
const PROBE =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAACCAYAAACZgbYnAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVQI12M4kWLUwMDA8P8/ABGNA917KrVeAAAAAElFTkSuQmCC";
let bitmapUploads: Promise<boolean> | undefined;
let upload: ((texture: Texture) => void) | undefined;
// Phones decode two sheets at a time. More would delay the sounds that load
// alongside them. Desktops have the cores to decode every sheet on arrival.
const PHONE_DECODES = 2;
let decodes: AssetQueue<object> | undefined;

async function probeBitmaps(gl: WebGLRenderingContext | WebGL2RenderingContext) {
  const png = Uint8Array.from(atob(PROBE), (char) => char.charCodeAt(0));
  const bitmap = await createImageBitmap(
    new Blob([png], { type: "image/png" }),
    BITMAP_OPTIONS,
  );
  const texture = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  const boundTexture = gl.getParameter(gl.TEXTURE_BINDING_2D);
  const boundFramebuffer = gl.getParameter(gl.FRAMEBUFFER_BINDING);
  const pixels = new Uint8Array(8);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.readPixels(0, 0, 1, 2, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  gl.bindFramebuffer(gl.FRAMEBUFFER, boundFramebuffer);
  gl.bindTexture(gl.TEXTURE_2D, boundTexture);
  gl.deleteFramebuffer(framebuffer);
  gl.deleteTexture(texture);
  bitmap.close();
  return [0, 0, 255, 255, 200, 100, 50, 128].every(
    (value, i) => Math.abs(value - pixels[i]) <= 2,
  );
}

/** Check once per page. Image elements remain the fallback on any mismatch. */
export function enableBitmaps(
  renderer: Pick<WebGLRenderer, "getContext" | "initTexture">,
  phone: boolean,
) {
  if (typeof createImageBitmap !== "function") return;
  // A hidden page starts no downloads, but the sheets it already has can finish.
  decodes = phone ? new AssetQueue(PHONE_DECODES, false) : undefined;
  upload = (texture) => renderer.initTexture(texture);
  bitmapUploads ??= probeBitmaps(renderer.getContext()).catch(() => false);
}

// After an upload only the encoded file stays in memory. The decoded pixels
// return if the graphics context is lost and the texture needs to be rebuilt.
const encoded = new Map<Texture, Blob>();

function releaseBitmap(texture: Texture) {
  const image = texture.image as ImageBitmap;
  if (!(image instanceof ImageBitmap)) return;
  const { width, height } = image;
  texture.image = { width, height, complete: false };
  image.close();
}

async function decodeSheet(blob: Blob) {
  if (!decodes) return createImageBitmap(blob, BITMAP_OPTIONS);
  let bitmap!: ImageBitmap;
  // Each caller owns its bitmap, so overlapping restores must not share a job.
  await decodes.request({}, async () => {
    bitmap = await createImageBitmap(blob, BITMAP_OPTIONS);
  });
  return bitmap;
}

export async function loadTexture(url: string): Promise<Texture> {
  if (!(await bitmapUploads)) return new TextureLoader().loadAsync(url);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Missing artwork ${url} (${response.status})`);
  const blob = await response.blob();
  const texture = new Texture(await decodeSheet(blob));
  texture.flipY = false;
  texture.needsUpdate = true;
  encoded.set(texture, blob);
  texture.onUpdate = () => releaseBitmap(texture);
  texture.addEventListener("dispose", () => {
    encoded.delete(texture);
    releaseBitmap(texture);
  });
  return texture;
}

/** Decode released sheets again before drawing with a restored context. */
export async function restoreTextures() {
  await Promise.all(
    [...encoded].map(async ([texture, blob]) => {
      if (texture.image instanceof ImageBitmap) return;
      try {
        const bitmap = await decodeSheet(blob);
        // Another loss or a deck change can overlap the decode.
        if (!encoded.has(texture) || texture.image instanceof ImageBitmap)
          return bitmap.close();
        texture.image = bitmap;
        texture.needsUpdate = true;
        // Release each decoded sheet before the next one. A phone that lost its
        // context to memory pressure could lose it again holding all of them.
        upload?.(texture);
      } catch (error) {
        console.warn("Could not restore artwork", error);
      }
    }),
  );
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
  private readonly requests = new Map<string, Promise<Texture>>();
  readonly textures = new Set<Texture>();
  private disposed = false;

  constructor(private readonly folder: string, private readonly limit: number) {}

  load(file: string) {
    const pending = this.requests.get(file);
    if (pending) return pending;
    const task = this.loadAtlas(`${import.meta.env.BASE_URL}assets/${sheetPath(`${this.folder}/${file}`)}`)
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
    return loadTexture(url);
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

  constructor(private readonly limit: number, private readonly pauses = true) {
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
          while (this.pauses && paused) await paused;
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
