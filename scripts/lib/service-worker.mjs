export function serviceWorkerSource({ base, version, files, aliases = {} }) {
  const prefix = `browser-royale-${base}-`;
  return `const CACHE = ${JSON.stringify(prefix + version)};
const PREFIX = ${JSON.stringify(prefix)};
const FILES = ${JSON.stringify(files)};
// Deduplication runs once during the build, not on every worker restart.
const ALIASES = ${JSON.stringify(aliases)};
const keyFor = (path, hash) => hash ? path + '?v=' + hash : path;
const group = (path, hash) => hash + ':' + path.slice(path.lastIndexOf('.'));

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
      else if (!url.search) {
        // A legacy cache may contain only an alias or an outdated canonical file.
        const path = ALIASES[url.pathname] ?? url.pathname;
        if (!legacy.has(path)) legacy.set(path, []);
        legacy.get(path).push(request);
      }
    }
    return { versioned, legacy };
  }));
  const paths = Object.keys(FILES);
  let cursor = 0;
  let failed = false;
  async function fill() {
    while (!failed && cursor < paths.length) {
      const path = paths[cursor++];
      const hash = FILES[path];
      const key = keyFor(path, hash);
      const id = older.length && hash ? group(path, hash) : null;
      let saved;
      // Unhashed callers must fetch fresh bytes; path equality cannot prove content.
      for (let i = 0; hash && i < older.length; i++) {
        const previous = older[i];
        const index = indexes[i];
        const sameContent = index.versioned.get(id);
        if (sameContent) saved = await previous.match(sameContent);
        if (saved) break;
        for (const previousRequest of index.legacy.get(path) ?? []) {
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
  const requested = event.request.mode === 'navigate' ? ${JSON.stringify(base + "index.html")} : url.pathname;
  const path = ALIASES[requested] ?? requested;
  const hash = FILES[path];
  if (hash === undefined) return;
  const key = keyFor(path, hash);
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
