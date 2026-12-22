/* Service Worker pre-caching core app shell & caching versioned static assets + JSON banks. */
"use strict";

const APP_CACHE = "primary-quiz-app-1e7defd88d-f779dbe0682d";
const PRECACHE_SHELL = ["./", "./index.html", "./manifest.webmanifest", "./assets/mascot-idle.png", "./styles/main.css?v=1e7defd88d", "./js/api.js?v=1e7defd88d", "./js/app.js?v=1e7defd88d", "./js/arithmetic_drill_js.js?v=1e7defd88d", "./js/chicken_rabbit_engine.js?v=1e7defd88d", "./js/chicken_rabbit_view.js?v=1e7defd88d", "./js/clock_lab_engine.js?v=1e7defd88d", "./js/clock_lab_view.js?v=1e7defd88d", "./js/daily_checkin.js?v=1e7defd88d", "./js/feedback.js?v=1e7defd88d", "./js/geometry_puzzle_engine.js?v=1e7defd88d", "./js/geometry_puzzle_view.js?v=1e7defd88d", "./js/grader_js.js?v=1e7defd88d", "./js/hanzi_cards_engine.js?v=1e7defd88d", "./js/hanzi_cards_view.js?v=1e7defd88d", "./js/mascot.js?v=1e7defd88d", "./js/pages_ui.js?v=1e7defd88d", "./js/paper_js.js?v=1e7defd88d", "./js/paper_view.js?v=1e7defd88d", "./js/pet_shop_engine.js?v=1e7defd88d", "./js/pet_shop_view.js?v=1e7defd88d", "./js/pinyin_js.js?v=1e7defd88d", "./js/pk_battle_engine.js?v=1e7defd88d", "./js/pk_battle_view.js?v=1e7defd88d", "./js/playground_shared.js?v=1e7defd88d", "./js/quiz_engine_js.js?v=1e7defd88d", "./js/quiz_view.js?v=1e7defd88d", "./js/repo_js.js?v=1e7defd88d", "./js/stats_view.js?v=1e7defd88d", "./js/tree_line_engine.js?v=1e7defd88d", "./js/tree_line_view.js?v=1e7defd88d", "./js/tts_helper.js?v=1e7defd88d", "./js/twenty_four_engine.js?v=1e7defd88d", "./js/twenty_four_view.js?v=1e7defd88d", "./js/utils.js?v=1e7defd88d", "./js/word_relay_engine.js?v=1e7defd88d", "./js/word_relay_view.js?v=1e7defd88d", "./js/wrong_book_view.js?v=1e7defd88d"];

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
