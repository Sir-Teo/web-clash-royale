export function serviceWorkerSource({ base, version, files, aliases = {}, phoneOnly = [], fullOnly = [] }) {
  const prefix = `browser-royale-${base}-`;
  return `const PHONE = new URL(self.location.href).searchParams.has('phone');
const CACHE = ${JSON.stringify(prefix + version)} + (PHONE ? '-phone' : '');
const PREFIX = ${JSON.stringify(prefix)};
const FILES = ${JSON.stringify(files)};
// Phones install resized sheets in place of the originals.
for (const path of PHONE ? ${JSON.stringify(fullOnly)} : ${JSON.stringify(phoneOnly)}) delete FILES[path];
// Deduplication runs once during the build, not on every worker restart.
const ALIASES = ${JSON.stringify(aliases)};
const keyFor = (path, hash) => hash ? path + '?v=' + hash : path;
const group = (path, hash) => hash + ':' + path.slice(path.lastIndexOf('.'));

async function matchesRelease(response, hash) {
  const bytes = new Uint8Array(await crypto.subtle.digest(
    'SHA-256', await response.clone().arrayBuffer()));
  return Array.from(bytes.slice(0, 6), (byte) =>
    byte.toString(16).padStart(2, '0')).join('') === hash;
}

// Media elements seek by requesting part of a file. Safari will not play a
// response that ignores the range, and Chromium restarts the track.
async function ranged(request, response) {
  const range = /^bytes=(\\d*)-(\\d*)$/.exec(request.headers.get('range') ?? '');
  if (!range || !(range[1] || range[2]) || response.status !== 200) return response;
  const blob = await response.blob();
  const start = range[1] ? Number(range[1]) : Math.max(0, blob.size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]) + 1, blob.size) : blob.size;
  if (start >= end) return new Response(null,
    { status: 416, headers: { 'Content-Range': 'bytes */' + blob.size } });
  const headers = new Headers(response.headers);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Content-Range', 'bytes ' + start + '-' + (end - 1) + '/' + blob.size);
  headers.set('Content-Length', String(end - start));
  return new Response(blob.slice(start, end, blob.type), { status: 206, headers });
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
  // Verify the shell and UI manifest before filling the HTTP cache with
  // match-only sheets. Otherwise small phone caches evict the warm lobby.
  const priority = path => {
    if (path.endsWith('/ui/manifest.json') || path.endsWith('/index.html')) return 0;
    if (!path.includes('/assets/') || /[.](js|css|woff2?)$/.test(path)) return 1;
    if (!/\\/(animations|audio|buildings|effects|phone)\\//.test(path) ||
        path.includes('/buildings/king') || path.includes('/animations/princess') ||
        path.includes('/animations/tower-princess')) return 2;
    return 3;
  };
  const paths = Object.keys(FILES).sort((a, b) => priority(a) - priority(b));
  let cursor = 0;
  let completed = 0;
  async function progress() {
    for (const client of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) {
      if (client.url.startsWith(self.registration.scope))
        client.postMessage({type: 'ARENA_INSTALL', completed, total: paths.length});
    }
  }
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
        if (sameContent) {
          const candidate = await previous.match(sameContent);
          if (candidate && await matchesRelease(candidate, hash)) saved = candidate;
        }
        if (saved) break;
        for (const previousRequest of index.legacy.get(path) ?? []) {
          const candidate = await previous.match(previousRequest);
          if (candidate && await matchesRelease(candidate, hash)) {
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
        if (local.ok && await matchesRelease(local, hash)) saved = local;
      }
      if (!saved) {
        saved = await fetch(key);
        if (!saved.ok) throw new Error('Offline asset ' + path + ': ' + saved.status);
        if (hash && !(await matchesRelease(saved, hash)))
          throw new Error('Release changed while installing ' + path);
      }
      await cache.put(key, saved);
      if (++completed % 32 === 0 || completed === paths.length)
        await progress().catch(() => {});
    }
  }
  const results = await Promise.allSettled(Array.from({length: 8}, async () => {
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
    if (saved) return ranged(event.request, saved);
    // A partial eviction must never mix a new release into the active one.
    const response = await fetch(key, { cache: 'reload' });
    if (response.ok && hash && !(await matchesRelease(response, hash)))
      return new Response('Offline release unavailable', { status: 503 });
    if (response.ok) await cache.put(key, response.clone());
    return ranged(event.request, response);
  }));
});
`;
}
