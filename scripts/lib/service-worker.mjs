export function serviceWorkerSource({ base, version, files }) {
  const prefix = `browser-royale-${base}-`;
  return `const COMPACT = new URL(self.location.href).searchParams.has('compact');
const CACHE = ${JSON.stringify(prefix + version)} + (COMPACT ? '-compact' : '');
const PREFIX = ${JSON.stringify(prefix)};
const MANIFEST = ${JSON.stringify(files)};
const compactRoot = ${JSON.stringify(base + "assets/compact/")};
const pairs = new Map();
for (const item of MANIFEST) {
  if (!Array.isArray(item) || !item[0].startsWith(compactRoot)) continue;
  const relative = item[0].slice(compactRoot.length);
  const source = relative.startsWith('scenery/') ? relative.slice(0,-5) + '.png' : relative;
  pairs.set(${JSON.stringify(base + "assets/")} + source, item);
}
const FILES = MANIFEST
  .filter(item => !Array.isArray(item) || !item[0].startsWith(compactRoot))
  .map(item => COMPACT && Array.isArray(item) ? pairs.get(item[0]) ?? item : item);
// Identical art can be present under several source names. Keep every URL
// available offline while fetching and storing its bytes just once.
const group = (path, hash) => hash ? hash + ':' + path.slice(path.lastIndexOf('.')) : path;
const GROUPS = new Map();
const LOOKUP = new Map();
const UNIQUE = [];
for (const entry of FILES) {
  const [path, hash] = Array.isArray(entry) ? entry : [entry, null];
  const id = group(path, hash);
  let paths = GROUPS.get(id);
  if (!paths) {
    paths = [];
    GROUPS.set(id, paths);
    const key = path + (hash ? '?v=' + hash : '');
    LOOKUP.set(path, key);
    UNIQUE.push([path, hash]);
  } else {
    LOOKUP.set(path, LOOKUP.get(paths[0]));
  }
  paths.push(path);
}

// Devices can change pointer type. Either URL resolves to the installed variant.
for (const [original, [small]] of pairs) {
  const key = LOOKUP.get(COMPACT ? small : original);
  if (key) { LOOKUP.set(original, key); LOOKUP.set(small, key); }
}

async function matchesLegacy(response, hash) {
  const bytes = new Uint8Array(await crypto.subtle.digest(
    'SHA-256', await response.clone().arrayBuffer()));
  return Array.from(bytes.slice(0, 6), (byte) =>
    byte.toString(16).padStart(2, '0')).join('') === hash;
}

async function precache() {
  const cache = await caches.open(CACHE);
  const older = await Promise.all((await caches.keys())
    .filter((name) => name.startsWith(PREFIX) && name !== CACHE)
    .map((name) => caches.open(name)));
  const indexes = await Promise.all(older.map(async (previous) => {
    const versioned = new Map();
    const legacy = new Map();
    for (const request of await previous.keys()) {
      const url = new URL(request.url);
      const hash = url.searchParams.get('v');
      if (hash) versioned.set(group(url.pathname, hash), request);
      else if (!url.search) legacy.set(url.pathname, request);
    }
    return { versioned, legacy };
  }));
  let cursor = 0;
  let completed = 0;
  async function progress() {
    for (const client of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) {
      if (client.url.startsWith(self.registration.scope))
        client.postMessage({type: 'ARENA_INSTALL', completed, total: UNIQUE.length});
    }
  }
  let failed = false;
  async function fill() {
    while (!failed && cursor < UNIQUE.length) {
      const [path, hash] = UNIQUE[cursor++];
      const key = LOOKUP.get(path);
      const id = group(path, hash);
      let saved;
      // Unhashed callers must fetch fresh bytes; path equality cannot prove content.
      for (let i = 0; hash && i < older.length; i++) {
        const previous = older[i];
        const index = indexes[i];
        const sameContent = index.versioned.get(id);
        if (sameContent) saved = await previous.match(sameContent);
        if (saved) break;
        for (const alias of GROUPS.get(id)) {
          const previousRequest = index.legacy.get(alias);
          if (!previousRequest) continue;
          const candidate = await previous.match(previousRequest);
          if (candidate && await matchesLegacy(candidate, hash)) {
            saved = candidate;
            break;
          }
        }
        if (saved) break;
      }
      // The first install shares ordinary URLs with the lobby. force-cache
      // can reuse its response or the browser's in-flight request. Compare
      // the decoded bytes with this release before assigning a versioned key.
      if (!saved && hash && !older.length) {
        const local = await fetch(path, {cache:'force-cache'});
        if (local.ok && await matchesLegacy(local, hash)) saved = local;
      }
      if (!saved) {
        saved = await fetch(key);
        if (!saved.ok) throw new Error('Offline asset ' + path + ': ' + saved.status);
        if (hash && !(await matchesLegacy(saved, hash)))
          throw new Error('Release changed while installing ' + path);
      }
      await cache.put(key, saved);
      if (++completed % 32 === 0 || completed === UNIQUE.length)
        await progress().catch(() => {});
    }
  }
  const results = await Promise.allSettled(Array.from({length: 6}, async () => {
    try {
      await fill();
    } catch (error) {
      failed = true;
      throw error;
    }
  }));
  const failure = results.find((result) => result.status === 'rejected');
  if (failure) {
    await caches.delete(CACHE);
    throw failure.reason;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache());
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names
      .filter((name) => name.startsWith(PREFIX) && name !== CACHE)
      .map((name) => caches.delete(name))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', event => {
  if (event.data?.type !== 'ACTIVATE_UPDATE' || !event.source?.id) return;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
    const windows = clients.filter(client => client.url.startsWith(self.registration.scope));
    if (windows.length === 1 && windows[0].id === event.source.id) return self.skipWaiting();
    event.source.postMessage({ type: 'UPDATE_BLOCKED' });
  }));
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  // The cached shell belongs to this worker's release, including late workers
  // and public JSON. Keep it until the user deliberately activates an update.
  const path = event.request.mode === 'navigate' ? ${JSON.stringify(base + "index.html")} : url.pathname;
  const key = LOOKUP.get(path);
  if (!key) return;
  event.respondWith(caches.open(CACHE).then(async (cache) => {
    const saved = await cache.match(key, { ignoreVary: true });
    if (saved) return saved;
    const response = await fetch(event.request);
    if (response.ok) await cache.put(key, response.clone());
    return response;
  }));
});
`;
}
