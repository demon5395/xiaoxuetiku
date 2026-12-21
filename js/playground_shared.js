import { annotatePinyinItems } from "./api.js?v=a140f47257";
import { playToggleSound } from "./feedback.js?v=a140f47257";
import {
  clearChildren,
  el,
  isPinyinEnabled,
  renderRubyContent,
  setPinyinEnabled,
  subscribePinyinChange,
} from "./utils.js?v=a140f47257";

const PLAYGROUND_STORAGE_KEY = "primary_quiz_playground_stats_v1";

function safeStorage() {
  try {
    if (typeof globalThis !== "undefined" && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore sandboxed storage access errors.
  }
  return null;
}

export function loadPlaygroundStats() {
  const defaults = {
    twentyFourWins: 0,
    twentyFourStreak: 0,
    chickenRabbitWins: 0,
    chickenRabbitStreak: 0,
  };
  const storage = safeStorage();
  if (!storage) return defaults;
  try {
    const raw = storage.getItem(PLAYGROUND_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      twentyFourWins: Number(parsed?.twentyFourWins || 0),
      twentyFourStreak: Number(parsed?.twentyFourStreak || 0),
      chickenRabbitWins: Number(parsed?.chickenRabbitWins || 0),
      chickenRabbitStreak: Number(parsed?.chickenRabbitStreak || 0),
    };
  } catch {
    return defaults;
  }
}

export function recordPlaygroundWin(gameKey) {
  const stats = loadPlaygroundStats();
  if (gameKey === "24") {
    stats.twentyFourWins += 1;
    stats.twentyFourStreak += 1;
  } else if (gameKey === "chicken-rabbit") {
    stats.chickenRabbitWins += 1;
    stats.chickenRabbitStreak += 1;
  }
  const storage = safeStorage();
  if (storage) {
    try {
      storage.setItem(PLAYGROUND_STORAGE_KEY, JSON.stringify(stats));
    } catch {
      // Ignore quota errors.
    }
  }
  return stats;
}

export function createRubyBinder(rootNode) {
  const cache = new Map();
  const entries = new Map();
  let reqToken = 0;

  function applyEntry(node, text) {
    if (!node) return;
    if (!isPinyinEnabled()) {
      renderRubyContent(node, null, text);
      return;
    }
    const segs = cache.get(text) || null;
    renderRubyContent(node, segs, text);
  }

  async function syncAll() {
    for (const [node, text] of entries.entries()) {
      if (!node.isConnected) {
        entries.delete(node);
        continue;
      }
      applyEntry(node, text);
    }
    if (!isPinyinEnabled()) return;

    const missingTexts = [];
    for (const [node, text] of entries.entries()) {
      if (text && !cache.has(text) && !missingTexts.includes(text)) {
        missingTexts.push(text);
      }
    }
    if (missingTexts.length === 0) return;

    const token = ++reqToken;
    try {
      const payload = missingTexts.slice(0, 80).map((prompt) => ({
        prompt,
        category: "趣味数学",
        options: [],
      }));
      const res = await annotatePinyinItems(payload);
      if (rootNode && !rootNode.isConnected) return;
      if (token !== reqToken) return;
      const results = Array.isArray(res?.results) ? res.results : [];
      results.forEach((item, idx) => {
        const src = payload[idx]?.prompt;
        if (src && Array.isArray(item?.prompt_segments)) {
          cache.set(src, item.prompt_segments);
        }
      });
      for (const [node, text] of entries.entries()) {
        if (node.isConnected) applyEntry(node, text);
      }
    } catch {
      // Graceful fallback to plain text when offline/unavailable.
    }
  }

  let scheduledMicrotask = false;
  function scheduleSync() {
    if (scheduledMicrotask) return;
    scheduledMicrotask = true;
    queueMicrotask(() => {
      scheduledMicrotask = false;
      syncAll();
    });
  }

  const unsub = subscribePinyinChange(() => {
    syncAll();
  });

  return {
    bind(node, text) {
      const safeText = String(text ?? "");
      entries.set(node, safeText);
      applyEntry(node, safeText);
      if (isPinyinEnabled() && safeText && !cache.has(safeText)) {
        scheduleSync();
      }
      return node;
    },
    destroy() {
      unsub();
      entries.clear();
    },
  };
}

export function buildPlaygroundHeader({ title, winsBadgeText, onBackHome }) {
  const winsBadge = el("span", { className: "pill pill-star", text: winsBadgeText });
  const pinyinBtn = el("button", {
    type: "button",
    className: "btn btn-mute btn-pinyin quiz-pinyin-btn",
    onclick: () => {
      const next = setPinyinEnabled(!isPinyinEnabled());
      updatePinyinBtn();
      playToggleSound(next);
    },
  });

  function updatePinyinBtn() {
    const on = isPinyinEnabled();
    pinyinBtn.textContent = on ? "📖 注音开" : "📖 注音关";
    pinyinBtn.setAttribute("aria-pressed", on ? "true" : "false");
    pinyinBtn.classList.toggle("is-active", on);
  }
  updatePinyinBtn();

  const unsub = subscribePinyinChange(updatePinyinBtn);

  const header = el("div", { className: "card quiz-topbar playground-topbar" }, [
    el("button", {
      type: "button",
      className: "btn btn-ghost btn-sm quiz-back-btn",
      text: "← 返回首页",
      onclick: () => onBackHome?.(),
    }),
    el("div", { className: "playground-header-center" }, [
      el("h2", { className: "playground-header-title", text: title }),
      winsBadge,
    ]),
    pinyinBtn,
  ]);

  return {
    header,
    setWinsText(text) {
      clearChildren(winsBadge);
      winsBadge.textContent = text;
    },
    destroy() {
      unsub();
    },
  };
}
