// Hisabify service worker (#10). This is a TEMPLATE: the build (pwa/swPlugin.js)
// fills in VERSION and PRECACHE and writes the result to dist/sw.js. It is not
// part of the app bundle.
//
// What it does:
// - Pre-caches every file of the build (app shell, all JS/CSS chunks, icons),
//   so the app starts instantly and works offline.
// - Page loads get the cached index.html (app shell). A new version waits until
//   the user taps "Reload" in the update bar (message SKIP_WAITING), or until
//   every tab of the app is closed.
// - Google Fonts are cached so offline text keeps its font.
// - Everything else (the API on /api, old bare API paths, Cloudinary images,
//   other sites) is NOT handled: it goes to the network as if there were no
//   worker. The API is never cached: one user's money data must never be
//   served to the next user of the same phone, and balances must never be stale.

const VERSION = '__SW_VERSION__';
// [{ url, rev }]: rev is null for hashed /assets/* files (the name changes
// when the content changes), else a hash of the content.
const PRECACHE = /*__SW_PRECACHE__*/ [];

const PRECACHE_PREFIX = 'hisabify-precache-';
const PRECACHE_NAME = PRECACHE_PREFIX + VERSION;
const FONTS_CACHE = 'hisabify-fonts';
const FONTS_MAX_ENTRIES = 30;
// Caches of the hand-written worker used up to #9.
const LEGACY_CACHE = /^hisabify-v\d+$/;

// Cache key per URL. The revision is part of the key, so an identical key in
// an older precache means identical content (copied instead of downloaded).
const keyFor = ({ url, rev }) => (rev ? `${url}?__rev=${rev}` : url);
const KEYS = new Map(PRECACHE.map((entry) => [entry.url, keyFor(entry)]));
const SHELL_URL = '/index.html';

// A redirected response can't answer a page load: store a clean copy.
const cleanResponse = async (response) => {
  if (!response.redirected) return response;
  const body = await response.blob();
  return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
};

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      const cache = await caches.open(PRECACHE_NAME);
      const older = await Promise.all(
        names.filter((n) => n.startsWith(PRECACHE_PREFIX) && n !== PRECACHE_NAME).map((n) => caches.open(n)),
      );

      await Promise.all(
        PRECACHE.map(async (entry) => {
          const key = keyFor(entry);
          if (await cache.match(key)) return;
          for (const old of older) {
            const hit = await old.match(key);
            if (hit) {
              await cache.put(key, hit);
              return;
            }
          }
          // Hashed files never change, so the HTTP cache is fine for them; for the
          // rest, ask the server (the HTTP cache may hold an older copy).
          const response = await fetch(entry.url, { cache: entry.rev ? 'no-cache' : 'default' });
          if (!response.ok) throw new Error(`precache ${entry.url}: ${response.status}`);
          await cache.put(key, await cleanResponse(response));
        }),
      );

      // One-time switch from the old worker: old app code has no update bar to
      // ask with, and the old worker took over at once too. Later updates wait.
      if (names.some((n) => LEGACY_CACHE.test(n))) await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n !== PRECACHE_NAME && n !== FONTS_CACHE).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

const fromPrecache = async (url, request) => {
  const cache = await caches.open(PRECACHE_NAME);
  const hit = await cache.match(KEYS.get(url));
  return hit || fetch(request);
};

const trimFonts = async (cache) => {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - FONTS_MAX_ENTRIES)).map((k) => cache.delete(k)));
};

// The fonts stylesheet is loaded without CORS (<link rel="stylesheet">), so its
// response is opaque (status 0, ok false); it is cached anyway. Font files are
// CORS requests and must be ok.
const cacheFont = async (cache, request, response) => {
  if (response && (response.ok || response.type === 'opaque')) {
    await cache.put(request, response.clone());
    await trimFonts(cache);
  }
  return response;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return;

    if (request.mode === 'navigate') {
      // A page route: answer with the app shell. A file opened directly
      // (e.g. /sw.js) that isn't pre-cached goes to the network.
      if (/\.[a-z0-9]+$/i.test(url.pathname) && !KEYS.has(url.pathname)) return;
      event.respondWith(fromPrecache(SHELL_URL, request));
      return;
    }

    if (!url.search && KEYS.has(url.pathname)) {
      event.respondWith(fromPrecache(url.pathname, request));
    }
    return;
  }

  // Fonts CSS: cached copy at once, refreshed in the background.
  if (url.origin === 'https://fonts.googleapis.com') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(FONTS_CACHE);
        const cached = await cache.match(request);
        const network = fetch(request).then((r) => cacheFont(cache, request, r));
        if (cached) {
          event.waitUntil(network.catch(() => {}));
          return cached;
        }
        return network;
      })(),
    );
    return;
  }

  // Font files: their URLs are versioned, so cached copies never change.
  if (url.origin === 'https://fonts.gstatic.com') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(FONTS_CACHE);
        const cached = await cache.match(request);
        return cached || fetch(request).then((r) => cacheFont(cache, request, r));
      })(),
    );
  }
});
