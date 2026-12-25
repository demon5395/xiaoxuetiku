/* Service Worker pre-caching core app shell & caching versioned static assets + JSON banks. */
"use strict";

const APP_CACHE = "primary-quiz-app-4ebe904f70-918c99822dc7";
const PRECACHE_SHELL = ["./", "./index.html", "./manifest.webmanifest", "./assets/mascot-idle.webp", "./assets/hero-banner.webp", "./styles/main.css?v=4ebe904f70", "./js/api.js?v=4ebe904f70", "./js/app.js?v=4ebe904f70", "./js/arithmetic_drill_js.js?v=4ebe904f70", "./js/daily_checkin.js?v=4ebe904f70", "./js/feedback.js?v=4ebe904f70", "./js/grader_js.js?v=4ebe904f70", "./js/mascot.js?v=4ebe904f70", "./js/pages_ui.js?v=4ebe904f70", "./js/paper_js.js?v=4ebe904f70", "./js/paper_view.js?v=4ebe904f70", "./js/pet_shop_engine.js?v=4ebe904f70", "./js/pinyin_js.js?v=4ebe904f70", "./js/playground_shared.js?v=4ebe904f70", "./js/quiz_engine_js.js?v=4ebe904f70", "./js/quiz_view.js?v=4ebe904f70", "./js/repo_js.js?v=4ebe904f70", "./js/stats_view.js?v=4ebe904f70", "./js/tts_helper.js?v=4ebe904f70", "./js/utils.js?v=4ebe904f70", "./js/wrong_book_view.js?v=4ebe904f70"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((cache) => {
        if (Array.isArray(PRECACHE_SHELL) && PRECACHE_SHELL.length > 0) {
          return cache.addAll(PRECACHE_SHELL).catch(() => {});
        }
        return Promise.resolve();
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== APP_CACHE) {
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
  if (url.origin !== self.location.origin) return;

  // Versioned JS/CSS (?v=...), icons, and chunked JSON banks -> cache-first
  if (
    url.searchParams.has("v") ||
    url.pathname.includes("/assets/") ||
    url.pathname.includes("/data/")
  ) {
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

  // HTML / navigation -> network-first with 2.5s fast cache fallback on flaky mobile links
  if (req.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith(".html")) {
    event.respondWith(
      caches.open(APP_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        const netPromise = fetch(req).then((resp) => {
          if (resp && resp.status === 200) {
            cache.put(req, resp.clone()).catch(() => {});
          }
          return resp;
        });
        if (!hit) {
          return netPromise;
        }
        try {
          return await Promise.race([
            netPromise,
            new Promise((resolve) => setTimeout(() => resolve(hit), 2500)),
          ]);
        } catch {
          return hit;
        }
      }),
    );
  }
});
