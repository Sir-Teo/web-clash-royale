import type { InstancedBufferAttribute, Matrix4 } from "three";

/** Match the GPU's Float32 values, not the source matrix's doubles. */
export function writeInstanceMatrix(
  attribute: InstancedBufferAttribute,
  index: number,
  matrix: Matrix4,
): boolean {
  const offset = index * 16;
  const array = attribute.array;
  const values = matrix.elements;
  // Check translation first: moving actors usually differ there.
  for (let i = 0; i < 16; i++) {
    const component = (i + 12) & 15;
    if (!Object.is(array[offset + component], Math.fround(values[component]))) {
      matrix.toArray(array, offset);
      return true;
    }
  }
  return false;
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
