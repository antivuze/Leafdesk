const cacheName = "leafdesk-0.3.1";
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
  e.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.addAll(assets))
      .then(() => self.skipWaiting()),
  ),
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
  const url = new URL(e.request.url);
  url.search = "";
  url.hash = "";
  if (
    e.request.method !== "GET" ||
    !assets.some(
      (path) => new URL(path, self.registration.scope).href === url.href,
    )
  )
    return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      const cached = await cache.match(url.href);
      if (cached && e.request.mode !== "navigate") return cached;
      try {
        const response = await fetch(e.request);
        if (!response.ok && cached) return cached;
        if (
          response.ok &&
          !response.redirected &&
          !new URL(e.request.url).search
        )
          await cache.put(url.href, response.clone()).catch(() => {});
        return response;
      } catch (error) {
        if (cached) return cached;
        throw error;
      }
    })(),
  );
});
