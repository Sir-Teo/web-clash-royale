import { expect } from "vitest";
import type { SpriteData } from "../src/render/sprites";

// Clips share frames, and frames share geometry. Check each reference, but
// validate each display list and polygon only once per file.
export function verifyAnimation(data: SpriteData, name: string) {
  expect(data.anchor.every(Number.isFinite), name).toBe(true);
  for (const sequence of Object.values(data.clips)) {
    expect(sequence.fps, name).toBeGreaterThanOrEqual(24);
    expect(sequence.frames.length, name).toBeGreaterThan(0);
    expect(
      sequence.frames.every((i) => data.frames[i]?.length),
      name,
    ).toBe(true);
  }
  for (const [i, frame] of data.frames.entries()) {
    const valid = frame.every(
      (part) =>
        data.shapes[part.shape]?.length &&
        part.matrix.every(Number.isFinite) &&
        part.color.every((value) => value >= 0 && value <= 255),
    );
    expect(valid, name + " frame " + i).toBe(true);
  }
  for (const polygons of Object.values(data.shapes)) {
    for (const polygon of polygons) {
      expect(data.textures[polygon.sheet], name).toBeDefined();
      expect(polygon.xy.length, name).toBe(polygon.uv.length);
      expect(polygon.xy.length, name).toBeGreaterThanOrEqual(3);
      expect(polygon.xy.flat().every(Number.isFinite), name).toBe(true);
      expect(
        polygon.uv.flat().every((v) => v >= 0 && v <= 1),
        name,
      ).toBe(true);
    }
  }
}
