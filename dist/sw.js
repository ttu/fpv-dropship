// scripts/version.mjs replaces 'dev' in the published file. Only the static game is cached. Never
// store responses to page navigations, account requests or login redirects.
const revision = 'dev';
const base = new URL('./', self.location.href);
const prefix = 'fpv-dropship:' + base.pathname + ':';
const cacheName = prefix + revision;
const pack = new URL('offline.json?v=' + revision, base).href;
const shell = new URL('index.html', base).href;
const icons = ['manifest.json', 'icon-192.png', 'icon-512.png'].map(
  (file) => new URL(file, base).href,
);

self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const response = await fetch(pack, { cache: 'no-store', redirect: 'error' });
      if (!response.ok) throw Error('Game download failed');
      const game = await response.json();
      if (game.revision !== revision || !game.html?.startsWith('<!DOCTYPE html>'))
        throw Error('Incomplete game update');
      const cache = await caches.open(cacheName);
      await cache.addAll(
        icons.map((url) => new Request(url, { cache: 'reload', redirect: 'error' })),
      );
      await cache.put(
        shell,
        new Response(game.html, {
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        }),
      );
      await self.skipWaiting();
    })(),
  ),
);

self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      for (const name of await caches.keys()) {
        if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
      }
    })(),
  ),
);

self.addEventListener('message', (event) => {
  if (event.data !== 'offline-status' || !event.ports[0]) return;
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.match(shell))
      .then((stored) => event.ports[0].postMessage(stored ? revision : null)),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== base.origin) return;
  if (icons.includes(url.href)) {
    event.respondWith(
      caches.open(cacheName).then(async (cache) => (await cache.match(req)) || fetch(req)),
    );
    return;
  }
  // Mission and difficulty live in the query. The original navigation URL
  // stays in the address bar when we serve the offline document.
  if (
    req.mode !== 'navigate' ||
    (url.pathname !== base.pathname && url.pathname !== new URL(shell).pathname)
  )
    return;
  event.respondWith(
    (async () => {
      try {
        return await fetch(req);
      } catch (error) {
        const cache = await caches.open(cacheName);
        const stored = await cache.match(shell);
        if (!stored) throw error;
        return stored;
      }
    })(),
  );
});
