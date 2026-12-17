// Battle and audio events are append-only. Older records expire from the front.
export type CompactWindow<T> = [number, number] | [number, number, T[]];

export function findById<T extends { id: number }>(items: readonly T[], id: number) {
  let low = 0;
  let high = items.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (items[middle].id < id) low = middle + 1;
    else high = middle;
  }
  return items[low]?.id === id ? low : -1;
}

export function compactTail<T extends { id: number }>(
  next: readonly T[] | undefined,
  through: number | undefined,
): CompactWindow<T> | undefined {
  if (!next?.length || through === undefined) return;
  const end = next.length - 1;
  if (next[end].id === through) return [next[0].id, through];
  if (next[0].id > through) return;
  const overlap = findById(next, through);
  if (overlap >= 0) return [next[0].id, through, next.slice(overlap + 1)];
}

export function unpackCompactWindow<T extends { id: number }>(
  window: CompactWindow<T>,
  history: readonly T[] | undefined,
  label: string,
): T[] {
  if (!Array.isArray(window) || window.length < 2 || !history)
    throw new Error(`Battle ${label} window has no matching baseline`);
  const [firstId, throughId, tail] = window;
  if (history.at(-1)?.id !== throughId)
    throw new Error(`Battle ${label} window has no matching baseline`);
  const first = history[0]?.id === firstId ? 0 : findById(history, firstId);
  if (first < 0 || (tail !== undefined && !Array.isArray(tail)))
    throw new Error(`Invalid battle ${label} window`);
  if (!tail?.length) return history.slice(first);
  return first ? history.slice(first).concat(tail) : history.concat(tail);
}
