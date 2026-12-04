export function serviceWorkerSource({ base, version, files }) {
  const prefix = `browser-royale-${base}-`;
  return `const CACHE = ${JSON.stringify(prefix + version)};
const PREFIX = ${JSON.stringify(prefix)};
const FILES = ${JSON.stringify(files)};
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
      if (saved) {
        await cache.put(key, saved);
      } else {
        const response = await fetch(key);
        if (!response.ok) throw new Error('Offline asset ' + path + ': ' + response.status);
        await cache.put(key, response);
      }
    }
  }
  const results = await Promise.allSettled(Array.from({length: 24}, async () => {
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
