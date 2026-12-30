import { computeCheckinStreak } from "./pet_shop_engine.js?v=135ac3ee6a";
import { annotatePinyinItems } from "./api.js?v=135ac3ee6a";
import { playToggleSound } from "./feedback.js?v=135ac3ee6a";
import {
  clearChildren,
  el,
  isPinyinEnabled,
  renderRubyContent,
  setPinyinEnabled,
  subscribePinyinChange,
} from "./utils.js?v=135ac3ee6a";

const PLAYGROUND_STORAGE_KEY = "primary_quiz_playground_stats_v1";
export const QUIZ_CONFIG_STORAGE_KEY = "primary_quiz_last_config_v1";
export const DEFAULT_QUIZ_CONFIG = {
  grade: 3,
  term: 1,
  subject: "all",
  difficulty: "mixed",
  olympiad_ratio: 0.2,
  count: 10,
};

const VALID_QUIZ_SUBJECTS = new Set(["all", "chinese", "math", "english", "science", "morality"]);
const VALID_QUIZ_DIFFICULTIES = new Set(["basic", "advanced", "mixed"]);
const VALID_OLYMPIAD_RATIOS = [0, 0.2, 0.5, 1];
const VALID_QUIZ_COUNTS = new Set([5, 10, 15, 20]);

export function sanitizeQuizConfig(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_QUIZ_CONFIG };
  }
  const gradeNum = Number(raw.grade);
  const grade = Number.isInteger(gradeNum) && gradeNum >= 1 && gradeNum <= 6 ? gradeNum : DEFAULT_QUIZ_CONFIG.grade;
  const termNum = Number(raw.term);
  const term = termNum === 1 || termNum === 2 ? termNum : DEFAULT_QUIZ_CONFIG.term;
  const subject = VALID_QUIZ_SUBJECTS.has(raw.subject) ? raw.subject : DEFAULT_QUIZ_CONFIG.subject;
  const difficulty = VALID_QUIZ_DIFFICULTIES.has(raw.difficulty) ? raw.difficulty : DEFAULT_QUIZ_CONFIG.difficulty;
  const ratioNum = Number(raw.olympiad_ratio);
  const matchedRatio = VALID_OLYMPIAD_RATIOS.find((r) => Math.abs(r - ratioNum) < 1e-6);
  const olympiad_ratio = matchedRatio !== undefined ? matchedRatio : DEFAULT_QUIZ_CONFIG.olympiad_ratio;
  const countNum = Number(raw.count);
  const count = VALID_QUIZ_COUNTS.has(countNum) ? countNum : DEFAULT_QUIZ_CONFIG.count;
  return { grade, term, subject, difficulty, olympiad_ratio, count };
}

export function loadSavedQuizConfig(storage = safeStorage()) {
  if (!storage) return { ...DEFAULT_QUIZ_CONFIG };
  try {
    const raw = storage.getItem(QUIZ_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_QUIZ_CONFIG };
    return sanitizeQuizConfig(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_QUIZ_CONFIG };
  }
}

export function saveQuizConfig(config, storage = safeStorage()) {
  const clean = sanitizeQuizConfig(config);
  if (storage) {
    try {
      storage.setItem(QUIZ_CONFIG_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // Ignore quota or sandboxed storage errors.
    }
  }
  return clean;
}

export function computeWeaknessHotspots(wrongItems, limit = 3) {
  if (!Array.isArray(wrongItems) || wrongItems.length === 0) return [];
  const groups = new Map();
  for (const item of wrongItems) {
    if (!item || Number(item.mastered || 0) !== 0) continue;
    const idNum = Number(item.id);
    if (!Number.isInteger(idNum) || idNum <= 0) continue;
    const q = item.question && typeof item.question === "object" ? item.question : {};
    const subject = String(q.subject || "math");
    const category = String(q.category || "综合练习").trim() || "综合练习";
    const key = `${subject}::${category}`;
    if (!groups.has(key)) {
      groups.set(key, {
        subject,
        category,
        count: 0,
        totalWrongs: 0,
        _items: [],
      });
    }
    const g = groups.get(key);
    const wrongs = Math.max(1, Number(item.wrong_count || 1));
    g.count += 1;
    g.totalWrongs += wrongs;
    g._items.push({ id: idNum, wrongs });
  }

  return Array.from(groups.values())
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      if (b.totalWrongs !== a.totalWrongs) return b.totalWrongs - a.totalWrongs;
      return a.category.localeCompare(b.category, "zh-CN");
    })
    .slice(0, Math.max(1, Number(limit) || 3))
    .map((g) => ({
      subject: g.subject,
      category: g.category,
      count: g.count,
      totalWrongs: g.totalWrongs,
      wrongIds: g._items
        .slice()
        .sort((a, b) => b.wrongs - a.wrongs || a.id - b.id)
        .map((x) => x.id),
    }));
}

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
    bonusStars: 0,
    twentyFourWins: 0,
    twentyFourStreak: 0,
    chickenRabbitWins: 0,
    chickenRabbitStreak: 0,
    clockWins: 0,
    treeWins: 0,
    geoWins: 0,
    relayWins: 0,
    pkMatches: 0,
    mulDivWins: 0,
    wordProblemWins: 0,
    mathEscapeRuns: 0,
    mathEscapeBest: 0,
    petShop: {
      spentStars: 0,
      unlockedItems: [],
      equipped: { hat: null, acc: null },
      affection: 0,
    },
    checkinDates: [],
    reviewWords: [],
  };
  const storage = safeStorage();
  if (!storage) return defaults;
  try {
    const raw = storage.getItem(PLAYGROUND_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      bonusStars: Number(parsed?.bonusStars || 0),
      twentyFourWins: Number(parsed?.twentyFourWins || 0),
      twentyFourStreak: Number(parsed?.twentyFourStreak || 0),
      chickenRabbitWins: Number(parsed?.chickenRabbitWins || 0),
      chickenRabbitStreak: Number(parsed?.chickenRabbitStreak || 0),
      clockWins: Number(parsed?.clockWins || 0),
      treeWins: Number(parsed?.treeWins || 0),
      geoWins: Number(parsed?.geoWins || 0),
      relayWins: Number(parsed?.relayWins || 0),
      pkMatches: Number(parsed?.pkMatches || 0),
      mulDivWins: Number(parsed?.mulDivWins || 0),
      wordProblemWins: Number(parsed?.wordProblemWins || 0),
      mathEscapeRuns: Number(parsed?.mathEscapeRuns || 0),
      mathEscapeBest: Number(parsed?.mathEscapeBest || 0),
      petShop: {
        spentStars: Number(parsed?.petShop?.spentStars || 0),
        unlockedItems: Array.isArray(parsed?.petShop?.unlockedItems) ? parsed.petShop.unlockedItems : [],
        equipped: {
          hat: parsed?.petShop?.equipped?.hat || null,
          acc: parsed?.petShop?.equipped?.acc || null,
        },
        affection: Number(parsed?.petShop?.affection || 0),
      },
      checkinDates: Array.isArray(parsed?.checkinDates) ? parsed.checkinDates : [],
      reviewWords: Array.isArray(parsed?.reviewWords) ? parsed.reviewWords : [],
    };
  } catch {
    return defaults;
  }
}

function savePlaygroundStats(stats) {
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

export function getLocalDateKey(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function recordDailyCheckin(dateKey = getLocalDateKey()) {
  const stats = loadPlaygroundStats();
  if (!stats.checkinDates.includes(dateKey)) {
    stats.checkinDates.push(dateKey);
    stats.checkinDates.sort();
    if (stats.checkinDates.length > 90) {
      stats.checkinDates = stats.checkinDates.slice(-90);
    }
    savePlaygroundStats(stats);
  }
  return stats;
}

export function updatePetShopState(nextShopState) {
  const stats = loadPlaygroundStats();
  stats.petShop = {
    spentStars: Number(nextShopState?.spentStars || 0),
    unlockedItems: Array.isArray(nextShopState?.unlockedItems) ? nextShopState.unlockedItems.slice() : [],
    equipped: {
      hat: nextShopState?.equipped?.hat || null,
      acc: nextShopState?.equipped?.acc || null,
    },
    affection: Number(nextShopState?.affection || 0),
  };
  return savePlaygroundStats(stats);
}

export function exportPlaygroundBackupState() {
  return loadPlaygroundStats();
}

export function restorePlaygroundBackupState(rawPg) {
  if (!rawPg || typeof rawPg !== "object" || Array.isArray(rawPg)) return false;
  const current = loadPlaygroundStats();
  const merged = {
    ...current,
    bonusStars: Math.max(0, Number(rawPg.bonusStars ?? current.bonusStars ?? 0)),
    twentyFourWins: Math.max(0, Number(rawPg.twentyFourWins ?? current.twentyFourWins ?? 0)),
    twentyFourStreak: Math.max(0, Number(rawPg.twentyFourStreak ?? current.twentyFourStreak ?? 0)),
    chickenRabbitWins: Math.max(0, Number(rawPg.chickenRabbitWins ?? current.chickenRabbitWins ?? 0)),
    chickenRabbitStreak: Math.max(0, Number(rawPg.chickenRabbitStreak ?? current.chickenRabbitStreak ?? 0)),
    clockWins: Math.max(0, Number(rawPg.clockWins ?? current.clockWins ?? 0)),
    treeWins: Math.max(0, Number(rawPg.treeWins ?? current.treeWins ?? 0)),
    geoWins: Math.max(0, Number(rawPg.geoWins ?? current.geoWins ?? 0)),
    relayWins: Math.max(0, Number(rawPg.relayWins ?? current.relayWins ?? 0)),
    pkMatches: Math.max(0, Number(rawPg.pkMatches ?? current.pkMatches ?? 0)),
    mulDivWins: Math.max(0, Number(rawPg.mulDivWins ?? current.mulDivWins ?? 0)),
    wordProblemWins: Math.max(0, Number(rawPg.wordProblemWins ?? current.wordProblemWins ?? 0)),
    mathEscapeRuns: Math.max(0, Number(rawPg.mathEscapeRuns ?? current.mathEscapeRuns ?? 0)),
    mathEscapeBest: Math.max(0, Number(rawPg.mathEscapeBest ?? current.mathEscapeBest ?? 0)),
    petShop: {
      spentStars: Math.max(0, Number(rawPg.petShop?.spentStars ?? current.petShop.spentStars ?? 0)),
      unlockedItems: Array.isArray(rawPg.petShop?.unlockedItems)
        ? rawPg.petShop.unlockedItems.slice()
        : current.petShop.unlockedItems,
      equipped: {
        hat: rawPg.petShop?.equipped?.hat || null,
        acc: rawPg.petShop?.equipped?.acc || null,
      },
      affection: Math.max(0, Number(rawPg.petShop?.affection ?? current.petShop.affection ?? 0)),
    },
    checkinDates: Array.isArray(rawPg.checkinDates)
      ? Array.from(new Set(rawPg.checkinDates.map(String))).sort().slice(-90)
      : current.checkinDates,
    reviewWords: Array.isArray(rawPg.reviewWords)
      ? Array.from(new Set(rawPg.reviewWords.map(String))).slice(0, 120)
      : current.reviewWords,
  };
  savePlaygroundStats(merged);
  return true;
}

export function toggleReviewWord(word) {
  const clean = String(word || "").trim();
  if (!clean) return loadPlaygroundStats();
  const stats = loadPlaygroundStats();
  const set = new Set(stats.reviewWords || []);
  if (set.has(clean)) set.delete(clean);
  else set.add(clean);
  stats.reviewWords = Array.from(set).slice(0, 120);
  return savePlaygroundStats(stats);
}

export function computePlaygroundMedals(pgStats = loadPlaygroundStats(), todayKey = getLocalDateKey()) {
  const streak = computeCheckinStreak(pgStats.checkinDates || [], todayKey);
  const totalWins =
    Number(pgStats.twentyFourWins || 0) +
    Number(pgStats.chickenRabbitWins || 0) +
    Number(pgStats.clockWins || 0) +
    Number(pgStats.treeWins || 0) +
    Number(pgStats.geoWins || 0) +
    Number(pgStats.relayWins || 0) +
    Number(pgStats.pkMatches || 0) +
    Number(pgStats.mulDivWins || 0) +
    Number(pgStats.wordProblemWins || 0) +
    Number(pgStats.mathEscapeRuns || 0);
  return [
    {
      key: "pg_24_master",
      icon: "🃏",
      name: "24点小神算",
      desc: "在「算24点」累计通关 3 局",
      unlocked: Number(pgStats.twentyFourWins || 0) >= 3,
    },
    {
      key: "pg_cr_detective",
      icon: "🐔",
      name: "鸡兔大侦探",
      desc: "在「鸡兔同笼」累计破案 3 起",
      unlocked: Number(pgStats.chickenRabbitWins || 0) >= 3,
    },
    {
      key: "pg_mul_div_star",
      icon: "✖️",
      name: "口诀小达人",
      desc: "在「乘除法小课堂」累计过关 3 题",
      unlocked: Number(pgStats.mulDivWins || 0) >= 3,
    },
    {
      key: "pg_wp_master",
      icon: "🎪",
      name: "母题小博士",
      desc: "在「十大母题」累计答对 3 题",
      unlocked: Number(pgStats.wordProblemWins || 0) >= 3,
    },
    {
      key: "pg_checkin_3",
      icon: "🔥",
      name: "连签小达人",
      desc: "连续完成 3 天每日 5 题打卡",
      unlocked: streak >= 3,
    },
    {
      key: "pg_all_star",
      icon: "🌟",
      name: "游乐全能星",
      desc: "趣味游乐场累计完成 8 次挑战",
      unlocked: totalWins >= 8,
    },
  ];
}

export function recordPlaygroundWin(gameKey) {
  const stats = loadPlaygroundStats();
  stats.bonusStars = Number(stats.bonusStars || 0) + 1;
  if (gameKey === "24") {
    stats.twentyFourWins += 1;
    stats.twentyFourStreak += 1;
  } else if (gameKey === "chicken-rabbit") {
    stats.chickenRabbitWins += 1;
    stats.chickenRabbitStreak += 1;
  } else if (gameKey === "clock") {
    stats.clockWins += 1;
  } else if (gameKey === "tree") {
    stats.treeWins += 1;
  } else if (gameKey === "geo") {
    stats.geoWins += 1;
  } else if (gameKey === "relay") {
    stats.relayWins += 1;
  } else if (gameKey === "pk") {
    stats.pkMatches += 1;
  } else if (gameKey === "mul-div") {
    stats.mulDivWins += 1;
  } else if (gameKey === "word-problems") {
    stats.wordProblemWins += 1;
  }
  return savePlaygroundStats(stats);
}

export function recordMathEscapeResult({ victory = false, score = 0, distance = 0 } = {}) {
  const safeScore = Math.max(0, Math.round(Number(score) || 0));
  const safeDist = Math.max(0, Math.round(Number(distance) || 0));
  const earnedStars = victory
    ? Math.min(10, 4 + Math.floor(safeScore / 700))
    : safeDist >= 300
      ? 2
      : 1;
  const stats = loadPlaygroundStats();
  stats.bonusStars = Number(stats.bonusStars || 0) + earnedStars;
  stats.mathEscapeRuns = Number(stats.mathEscapeRuns || 0) + 1;
  if (safeScore > Number(stats.mathEscapeBest || 0)) {
    stats.mathEscapeBest = safeScore;
  }
  savePlaygroundStats(stats);
  return { stats, earnedStars };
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
