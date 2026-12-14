/* Service Worker caching Pyodide WASM binaries and versioned static app assets. */
"use strict";

const APP_CACHE = "primary-quiz-app-6a2b3d2f30-eb6bcb722ad0";
const PYODIDE_CACHE = "pyodide-runtime-v0.27.4";

function isPyodideRuntimeRequest(url) {
  return (
    url.pathname.includes("/pyodide/") &&
    (url.hostname === "cdn.jsdelivr.net" ||
      url.hostname === "fastly.jsdelivr.net" ||
      url.hostname === "unpkg.com" ||
      url.origin === self.location.origin)
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== APP_CACHE && key !== PYODIDE_CACHE && key.startsWith("primary-quiz-app-")) {
            return caches.delete(key);
          }
          return Promise.resolve();
        }),
      ),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (isPyodideRuntimeRequest(url)) {
    event.respondWith(
      caches.open(PYODIDE_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const resp = await fetch(req);
        if (resp && resp.status === 200) {
          cache.put(req, resp.clone()).catch(() => {});
        }
        return resp;
      }),
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Versioned static resources (?v=...) are immutable -> cache-first
  if (url.searchParams.has("v") || url.pathname.includes("/assets/")) {
    event.respondWith(
      caches.open(APP_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const resp = await fetch(req);
        if (resp && resp.status === 200) {
          cache.put(req, resp.clone()).catch(() => {});
        }
        return resp;
      }),
    );
    return;
  }

  // HTML / navigation -> network-first so updates land immediately, fallback to cache
  if (req.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith(".html")) {
    event.respondWith(
      caches.open(APP_CACHE).then(async (cache) => {
        try {
          const resp = await fetch(req);
          if (resp && resp.status === 200) {
            cache.put(req, resp.clone()).catch(() => {});
          }
          return resp;
        } catch {
          const hit = await cache.match(req);
          if (hit) return hit;
          throw new Error("Offline and not cached");
        }
      }),
    );
  }
});
