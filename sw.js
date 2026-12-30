const cacheName = "leafdesk-0.3.0";
const assets = [
  "./",
  "./index.html",
  "./Leafdesk.html",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./app.webmanifest",
];
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(assets))),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("leafdesk-") && key !== cacheName)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  if (
    e.request.method !== "GET" ||
    !assets.some(
      (path) => new URL(path, self.registration.scope).href === e.request.url,
    )
  )
    return;
  e.respondWith(
    caches
      .open(cacheName)
      .then(
        async (cache) => (await cache.match(e.request)) || fetch(e.request),
      ),
  );
});
