import type { InstancedBufferAttribute, Matrix4 } from "three";

/** Match the GPU's Float32 values, not the source matrix's doubles. */
export function writeInstanceMatrix(
  attribute: InstancedBufferAttribute,
  index: number,
  matrix: Matrix4,
): boolean {
  const o = index * 16;
  const a = attribute.array as Float32Array;
  const v = matrix.elements;
  // Check translation first (moving actors almost always differ there), then 3x3,
  // then bottom row, avoiding loop/modulo and Matrix4.toArray call overhead.
  if (
    a[o + 12] === Math.fround(v[12]) &&
    a[o + 13] === Math.fround(v[13]) &&
    a[o + 14] === Math.fround(v[14]) &&
    a[o + 0] === Math.fround(v[0]) &&
    a[o + 1] === Math.fround(v[1]) &&
    a[o + 2] === Math.fround(v[2]) &&
    a[o + 4] === Math.fround(v[4]) &&
    a[o + 5] === Math.fround(v[5]) &&
    a[o + 6] === Math.fround(v[6]) &&
    a[o + 8] === Math.fround(v[8]) &&
    a[o + 9] === Math.fround(v[9]) &&
    a[o + 10] === Math.fround(v[10]) &&
    a[o + 15] === Math.fround(v[15]) &&
    a[o + 3] === Math.fround(v[3]) &&
    a[o + 7] === Math.fround(v[7]) &&
    a[o + 11] === Math.fround(v[11])
  )
    return false;
  a[o] = v[0];
  a[o + 1] = v[1];
  a[o + 2] = v[2];
  a[o + 3] = v[3];
  a[o + 4] = v[4];
  a[o + 5] = v[5];
  a[o + 6] = v[6];
  a[o + 7] = v[7];
  a[o + 8] = v[8];
  a[o + 9] = v[9];
  a[o + 10] = v[10];
  a[o + 11] = v[11];
  a[o + 12] = v[12];
  a[o + 13] = v[13];
  a[o + 14] = v[14];
  a[o + 15] = v[15];
  return true;
}

export function uploadInstanceMatrices(
  attribute: InstancedBufferAttribute,
  first: number,
  last: number,
) {
  if (last < first) return;
  const start = first * 16;
  const end = (last + 1) * 16;
  const pending = attribute.updateRanges[0];
  if (pending) {
    const earliest = Math.min(start, pending.start);
    pending.count = Math.max(end, pending.start + pending.count) - earliest;
    pending.start = earliest;
  } else attribute.addUpdateRange(start, end - start);
  attribute.needsUpdate = true;
}
