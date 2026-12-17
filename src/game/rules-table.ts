import { CURRENT_RULES } from "./match-pacing";

/** Apply edits in release order. Retain only the keys and values replaced.
 * After setup, lookup returns a reader shared by live games and replays. */
export function rulesTable<K extends string, V>(initial: Record<K, V>) {
  type Table = Record<K, V>;
  const live = { ...initial };
  const keys: K[] = [], previous: V[] = [], versions: number[] = [];

  let last = 0;
  function set(version: number, key: K, value: V) {
    if (version < last) throw new Error("Out-of-order rules change");
    last = version;
    versions.push(version);
    keys.push(key);
    previous.push(live[key]);
    live[key] = value;
  }

  function lookup() {
    let cache: Table[] | undefined;
    return (version: number): Table => {
      if (version >= last) return live;
      if (!Number.isInteger(version) || version < 0) return live;
      if (version < versions[0]) return initial;
      const cached = cache?.[version];
      if (cached) return cached;
      // Undo newer edits in reverse, including repeated writes within a release.
      const result = { ...live };
      let i = versions.length - 1;
      for (; versions[i] > version; i--) {
        if (previous[i] === undefined) delete result[keys[i]];
        else result[keys[i]] = previous[i];
      }
      (cache ??= Array(CURRENT_RULES + 1)).fill(result, versions[i], versions[i + 1]);
      return result;
    };
  }
  return { live, set, lookup };
}
