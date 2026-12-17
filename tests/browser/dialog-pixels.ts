import { expect } from "@playwright/test";

// Compositing a dialog twice may round antialiased edges one level apart.
// Compare decoded channels so a changed glyph, shifted border or missing
// portrait still fails even when it occupies little of the full screenshot.
export function expectDialogPixels(before: Buffer, after: Buffer, maxChanges: number) {
  expect(after.length).toBe(before.length);
  let changed = 0, largest = 0;
  for (let i = 0; i < after.length; i++) {
    if (after[i] === before[i]) continue;
    largest = Math.max(largest, Math.abs(after[i] - before[i]));
    changed++;
  }
  expect(largest).toBeLessThanOrEqual(1);
  expect(changed).toBeLessThanOrEqual(maxChanges);
}
