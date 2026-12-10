// Ignore only one-level antialiasing noise at rendered edges.
export function visuallySamePixels(before: Buffer, after: Buffer) {
  if (before.length !== after.length) return false;
  let changedChannels = 0;
  for (let i = 0; i < before.length; i++) {
    const difference = Math.abs(before[i] - after[i]);
    if (difference > 1 || (difference && ++changedChannels > 16)) return false;
  }
  return true;
}
