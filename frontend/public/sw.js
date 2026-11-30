const CACHE = "sakhisarthi-shell-v5";
const APP_SHELL = ["/", "/manifest.webmanifest"];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // A cache warm-up failure must never prevent the new worker from installing.
    await cache.addAll(APP_SHELL).catch(() => undefined);
  })());
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith("sakhisarthi-shell-") && key !== CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  // Never cache API responses, especially member, earnings or settlement data.
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(CACHE);
          await cache.put("/", response.clone()).catch(() => undefined);
        }
        return response;
      } catch (error) {
        let cachedShell = null;
        try {
          cachedShell = await caches.match("/") || await caches.match("/index.html");
        } catch {
          // Storage may be unavailable in private browsing or under quota pressure.
        }
        if (cachedShell) return cachedShell;
        return new Response(
          "<!doctype html><html><head><meta name=viewport content='width=device-width,initial-scale=1'><title>SakhiSarthi unavailable</title></head><body style='font-family:Arial,sans-serif;padding:32px;color:#143e34'><h1>SakhiSarthi is temporarily unavailable</h1><p>Reconnect to the internet and reload this page.</p></body></html>",
          { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }
        );
      }
    })());
    return;
  }

  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/")) {
    event.respondWith((async () => {
      try {
        const cached = await caches.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(CACHE);
          await cache.put(request, response.clone()).catch(() => undefined);
        }
        return response;
      } catch {
        return new Response("Asset unavailable offline", { status: 504, statusText: "Gateway Timeout" });
      }
    })());
  }
});
