// Vite prepends the build's public asset list. Only serve cached shell files.
// Authentication redirects, API responses and personal records stay outside it.
const cacheName = 'lumora-shell-' + self.buildId;
const assets = new Set(self.shell.map((path) => new URL(path, self.location.origin).href));
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll([...assets])));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith('lumora-shell-') && key !== cacheName) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !assets.has(request.url)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      if (request.mode === 'navigate') {
        try {
          return await fetch(request);
        } catch {
          /* Use the matching cached shell offline. */
        }
      }
      return (await cache.match(request, { ignoreVary: true })) || fetch(request);
    })(),
  );
});
