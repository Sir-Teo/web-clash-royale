import { describe, expect, it, vi, afterEach } from "vitest";
import { Texture } from "three";
import { FramePacer, RenderQuality } from "../src/render/quality";
import { limitTexture, textureSize, loadLimited } from "../src/render/texture";

afterEach(() => vi.unstubAllGlobals());

describe("frame pacing", () => {
  it("maintains 60 fps across alternating early and late refresh callbacks", () => {
    const pacer = new FramePacer();
    const renders = Array.from({ length: 121 }, (_, i) =>
      pacer.ready(i * (1000 / 60) + (i % 2 ? -0.8 : 0), 60),
    );
    expect(renders.filter(Boolean).length).toBeGreaterThanOrEqual(119);
  });
  it("caps high-refresh displays and recovers after a long pause", () => {
    const pacer = new FramePacer();
    const renders = Array.from({ length: 241 }, (_, i) =>
      pacer.ready(i * (1000 / 120), 30),
    );
    expect(renders.filter(Boolean)).toHaveLength(61);
    expect(pacer.ready(10000, 30)).toBe(true);
    expect(pacer.ready(10001, 30)).toBe(false);
    pacer.reset(11000);
    expect(pacer.ready(11000, 60)).toBe(true);
  });
});

describe("phone rendering budgets", () => {
  it("bounds high-density phone rendering independently of desktop quality", () => {
    const phone = new RenderQuality(true, 3),
      desktop = new RenderQuality(false, 3);
    expect([
      phone.targetFps,
      phone.maximumRatio,
      phone.minimumRatio,
      phone.textureLimit,
    ]).toEqual([30, 2, 0.65, 1024]);
    expect([
      desktop.targetFps,
      desktop.maximumRatio,
      desktop.minimumRatio,
      desktop.textureLimit,
    ]).toEqual([60, 2, 0.625, Infinity]);
  });
  it.each([0, NaN, Infinity, -1])(
    "recovers invalid device density %s",
    (ratio) => {
      expect(new RenderQuality(true, ratio).maximumRatio).toBe(1);
    },
  );
  it("keeps the minimum within a low-density device's actual maximum", () => {
    const quality = new RenderQuality(true, 0.5);
    expect(quality.maximumRatio).toBe(0.5);
    expect(quality.minimumRatio).toBe(0.5);
    expect(quality.sample(10, true, 0.5)).toBe(0.5);
  });
  it("reacts to severe overload in the first active sample", () => {
    expect(new RenderQuality(true, 3).sample(10, true, 1)).toBe(0.65);
    const desktop = new RenderQuality(false, 2);
    expect(desktop.sample(20, true, 2)).toBe(1);
    expect(desktop.sample(20, true, 1)).toBe(0.625);
  });
  it("spends the touch pixel budget on phones before tablets", () => {
    const phone = new RenderQuality(true, 3), tablet = new RenderQuality(true, 2),
      desktop = new RenderQuality(false, 2);
    expect(phone.resize(390, 700, 2)).toBe(2);
    expect(phone.resize(844, 390, 2)).toBe(2);
    const ratio = tablet.resize(1024, 1366, 2);
    expect(ratio).toBeGreaterThan(1.2);
    expect(1024 * 1366 * ratio ** 2).toBeCloseTo(2_200_000);
    expect(tablet.resize(3000, 3000, ratio)).toBe(1);
    expect(desktop.resize(3000, 3000, 2)).toBe(2);
  });
  it("keeps a lowered ratio across a rotation and a full ratio at the new limit", () => {
    const tablet = new RenderQuality(true, 2);
    const wide = tablet.resize(1366, 1024, 2);
    expect(tablet.resize(600, 600, wide)).toBe(2);
    expect(tablet.resize(1366, 1024, 1.1)).toBe(1.1);
  });
  it("can lower a standard-density desktop below 0.75 under sustained load", () => {
    const quality = new RenderQuality(false, 1);
    let ratio = 1;
    for (let i = 0; i < 6; i++) ratio = quality.sample(36, true, ratio);
    expect(ratio).toBe(0.625);
  });
  it("reduces sustained moderate load in steps with a cooldown", () => {
    const quality = new RenderQuality(true, 3);
    let ratio = 1;
    const samples = Array.from(
      { length: 6 },
      () => (ratio = quality.sample(24, true, ratio)),
    );
    expect(samples).toEqual([1, 0.75, 0.75, 0.75, 0.75, 0.65]);
    ratio = 2;
    const dense = new RenderQuality(true, 3);
    expect(Array.from({ length: 6 }, () => (ratio = dense.sample(24, true, ratio))))
      .toEqual([2, 1.5, 1.5, 1.5, 1.5, 1]);
  });
  it("treats a stable 30 FPS phone as healthy", () => {
    const quality = new RenderQuality(true, 3);
    let ratio = 2;
    for (let i = 0; i < 60; i++) ratio = quality.sample(30, true, ratio);
    expect(ratio).toBe(2);
  });
  it("returns to a sharp image within a minute of a single hitch", () => {
    const quality = new RenderQuality(true, 3);
    let ratio = quality.sample(10, true, 2);
    expect(ratio).toBe(1);
    const seen = Array.from({ length: 30 }, () => (ratio = quality.sample(30, true, ratio)));
    expect([...new Set(seen)]).toEqual([1, 1.25, 1.5, 1.75, 2]);
    expect(quality.sample(30, true, 2)).toBe(2);
  });
  it("settles below a ratio the device cannot sustain", () => {
    const quality = new RenderQuality(true, 3);
    let ratio = 2, changes = 0, tooHigh = 0;
    // This device holds 30 FPS up to a ratio of 1.5.
    for (let i = 0; i < 600; i++) {
      const next = quality.sample(ratio > 1.5 ? 22 : 30, true, ratio);
      if (next !== ratio) changes++;
      ratio = next;
      if (i >= 300 && ratio > 1.5) tooHigh++;
    }
    expect(tooHigh).toBeLessThan(20);
    expect(changes).toBeLessThan(40);
  });
  it("tries full resolution again once a slow stretch has passed", () => {
    const quality = new RenderQuality(true, 3);
    let ratio = 2;
    for (let i = 0; i < 30; i++) ratio = quality.sample(15, true, ratio);
    expect(ratio).toBe(0.65);
    for (let i = 0; i < 90; i++) ratio = quality.sample(30, true, ratio);
    expect(ratio).toBe(2);
  });
  it("permits emergency reduction even while recovering in a cooldown", () => {
    const quality = new RenderQuality(true, 3);
    let ratio = 0.75;
    for (let i = 0; i < 3; i++) ratio = quality.sample(30, true, ratio);
    expect(ratio).toBe(1);
    expect(quality.sample(10, true, ratio)).toBe(0.65);
  });
  it("resets sample history while paused and ignores invalid FPS", () => {
    const quality = new RenderQuality(true, 3);
    expect(quality.sample(24, true, 1)).toBe(1);
    expect(quality.sample(0, false, 1)).toBe(1);
    expect(quality.sample(24, true, 1)).toBe(1);
    for (const fps of [0, -1, Infinity, NaN])
      expect(quality.sample(fps, true, 1)).toBe(1);
    expect(quality.sample(24, true, 1)).toBe(1);
  });
});

describe("bounded phone atlas storage", () => {
  it("bounds concurrent decodes while retaining every atlas index", async () => {
    let active = 0,
      peak = 0;
    const indexes: number[] = [];
    await loadLimited([5, 4, 3, 2, 1, 0], 2, async (item, index) => {
      active++;
      peak = Math.max(peak, active);
      await Promise.resolve();
      indexes[index] = item;
      active--;
    });
    expect(peak).toBe(2);
    expect(active).toBe(0);
    expect(indexes).toEqual([5, 4, 3, 2, 1, 0]);
  });
  it("supports empty and unrestricted loads and rejects invalid concurrency", async () => {
    const visit = vi.fn(async () => {});
    await loadLimited([], 4, visit);
    expect(visit).not.toHaveBeenCalled();
    await loadLimited([1, 2, 3], Infinity, visit);
    expect(visit).toHaveBeenCalledTimes(3);
    await expect(loadLimited([1], 0, visit)).rejects.toThrow("loading limit");
    await expect(loadLimited([1], 0.5, visit)).rejects.toThrow("loading limit");
    await expect(loadLimited([1], NaN, visit)).rejects.toThrow("loading limit");
  });
  it.each([
    [2048, 1024, 1024, 1024, 512],
    [1012, 4080, 1024, 254, 1024],
    [512, 192, 1024, 512, 192],
    [2048, 2044, Infinity, 2048, 2044],
    [1, 4096, 1024, 1, 1024],
  ])(
    "fits %sx%s into %s without changing its atlas proportions",
    (w, h, limit, width, height) => {
      expect(textureSize(w, h, limit)).toEqual({ width, height });
    },
  );
  it("releases the oversized source from the texture while retaining its sampling settings", () => {
    const original = { width: 2048, height: 1024 };
    const texture = new Texture(original as any);
    const context = {
      drawImage: vi.fn(),
      imageSmoothingEnabled: false,
      imageSmoothingQuality: "low",
    };
    const canvas = { width: 0, height: 0, getContext: () => context };
    vi.stubGlobal("document", { createElement: vi.fn(() => canvas) });
    const flip = texture.flipY,
      space = texture.colorSpace,
      version = texture.version;
    expect(limitTexture(texture, 1024)).toBe(texture);
    expect(texture.image).toBe(canvas);
    expect([canvas.width, canvas.height]).toEqual([1024, 512]);
    expect(context.drawImage).toHaveBeenCalledWith(original, 0, 0, 1024, 512);
    expect(context.imageSmoothingQuality).toBe("high");
    expect(texture.flipY).toBe(flip);
    expect(texture.colorSpace).toBe(space);
    expect(texture.version).toBeGreaterThan(version);
  });
  it("keeps small and desktop sources without allocating another image", () => {
    const createElement = vi.fn();
    vi.stubGlobal("document", { createElement });
    const texture = new Texture({ width: 512, height: 256 } as any),
      original = texture.image;
    limitTexture(texture, 1024);
    limitTexture(texture, Infinity);
    expect(texture.image).toBe(original);
    expect(createElement).not.toHaveBeenCalled();
  });
  it("retains the original texture if canvas storage is unavailable", () => {
    vi.stubGlobal("document", {
      createElement: () => ({ getContext: () => null }),
    });
    const texture = new Texture({ width: 2048, height: 2048 } as any),
      original = texture.image;
    limitTexture(texture, 1024);
    expect(texture.image).toBe(original);
  });
});

it("changes the battle target while keeping texture budgets and resetting old performance samples", () => {
  const q = new RenderQuality(true, 3);
  q.setHighFrameRate(true);
  expect(q.targetFps).toBe(60);
  expect(q.sample(42, true, 1)).toBe(1);
  q.setHighFrameRate(false);
  expect(q.targetFps).toBe(30);
  expect(q.sample(23, true, 1)).toBe(1);
  expect(q.sample(23, true, 1)).toBe(0.75);
  q.setHighFrameRate(true);
  expect(q.sample(24, true, 0.75)).toBe(0.65);
  expect(q.textureLimit).toBe(1024);
  expect(q.maximumRatio).toBe(2);
});

it("follows a page zoom or a move to another display", () => {
  const q = new RenderQuality(false, 1);
  expect(q.setDeviceRatio(2, 1)).toBe(2);
  expect(q.maximumRatio).toBe(2);
  // A ratio lowered for performance rises only when the frame rate allows it.
  expect(q.setDeviceRatio(1.5, 1)).toBe(1);
  expect(q.setDeviceRatio(1, 1)).toBe(1);
  expect(q.setDeviceRatio(0.5, 1)).toBe(0.5);
  expect(q.minimumRatio).toBe(0.5);
  expect(q.setDeviceRatio(3, 0.5)).toBe(2);
  expect(q.minimumRatio).toBe(0.625);
});
