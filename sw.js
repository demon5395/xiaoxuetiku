/* Service Worker pre-caching core app shell & caching versioned static assets + JSON banks. */
"use strict";

const APP_CACHE = "primary-quiz-app-0ac6bb7da5-f28c0ad30177";
const PRECACHE_SHELL = ["./", "./index.html", "./manifest.webmanifest", "./assets/mascot-idle.png", "./styles/main.css?v=0ac6bb7da5", "./js/api.js?v=0ac6bb7da5", "./js/app.js?v=0ac6bb7da5", "./js/arithmetic_drill_js.js?v=0ac6bb7da5", "./js/chicken_rabbit_engine.js?v=0ac6bb7da5", "./js/chicken_rabbit_view.js?v=0ac6bb7da5", "./js/clock_lab_engine.js?v=0ac6bb7da5", "./js/clock_lab_view.js?v=0ac6bb7da5", "./js/daily_checkin.js?v=0ac6bb7da5", "./js/feedback.js?v=0ac6bb7da5", "./js/geometry_puzzle_engine.js?v=0ac6bb7da5", "./js/geometry_puzzle_view.js?v=0ac6bb7da5", "./js/grader_js.js?v=0ac6bb7da5", "./js/hanzi_cards_engine.js?v=0ac6bb7da5", "./js/hanzi_cards_view.js?v=0ac6bb7da5", "./js/mascot.js?v=0ac6bb7da5", "./js/pages_ui.js?v=0ac6bb7da5", "./js/paper_js.js?v=0ac6bb7da5", "./js/paper_view.js?v=0ac6bb7da5", "./js/pet_shop_engine.js?v=0ac6bb7da5", "./js/pet_shop_view.js?v=0ac6bb7da5", "./js/pinyin_js.js?v=0ac6bb7da5", "./js/pk_battle_engine.js?v=0ac6bb7da5", "./js/pk_battle_view.js?v=0ac6bb7da5", "./js/playground_shared.js?v=0ac6bb7da5", "./js/quiz_engine_js.js?v=0ac6bb7da5", "./js/quiz_view.js?v=0ac6bb7da5", "./js/repo_js.js?v=0ac6bb7da5", "./js/stats_view.js?v=0ac6bb7da5", "./js/tree_line_engine.js?v=0ac6bb7da5", "./js/tree_line_view.js?v=0ac6bb7da5", "./js/tts_helper.js?v=0ac6bb7da5", "./js/twenty_four_engine.js?v=0ac6bb7da5", "./js/twenty_four_view.js?v=0ac6bb7da5", "./js/utils.js?v=0ac6bb7da5", "./js/word_relay_engine.js?v=0ac6bb7da5", "./js/word_relay_view.js?v=0ac6bb7da5", "./js/wrong_book_view.js?v=0ac6bb7da5"];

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
