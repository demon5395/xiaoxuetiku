/* Pure-JS localStorage persistence repository compatible with schema_version=1. */

import { gradeAnswer } from "./grader_js.js?v=2faded3e36";

export const STATIC_STATE_STORAGE_KEY = "primary_quiz_static_state_v1";
export const SCHEMA_VERSION = 1;
const MAX_RECENT_SESSIONS = 50;
const MAX_ACTIVE_SESSIONS = 10;
const MAX_DAILY_BUCKETS = 30;

export const SUBJECTS = Object.freeze(["chinese", "math", "english", "science", "morality"]);

export const OLYMPIAD_TOPICS = Object.freeze({
  1: ["找规律填数", "排队问题", "移多补少"],
  2: ["图形等量代换", "倒推还原问题", "锯木头与敲钟间隔问题"],
  3: ["和差问题", "和倍与差倍问题", "植树问题", "周期余数问题", "买赠促销问题"],
  4: ["鸡兔同笼", "盈亏问题", "等差数列", "容斥原理", "沏茶与烙饼优化"],
  5: ["相遇与追及问题", "火车过桥与流水行船", "整除特征判断", "牛吃草基础问题", "爬坡与蜗牛爬井"],
  6: ["工程问题", "浓度与利润率问题", "抽屉原理", "比例行程综合"],
});

export const OLYMPIAD_TOPICS_BY_TERM = Object.freeze({
  "1-1": ["找规律填数", "排队问题"],
  "1-2": ["移多补少"],
  "2-1": ["图形等量代换", "锯木头与敲钟间隔问题"],
  "2-2": ["倒推还原问题"],
  "3-1": ["和差问题", "植树问题"],
  "3-2": ["和倍与差倍问题", "周期余数问题", "买赠促销问题"],
  "4-1": ["等差数列", "容斥原理", "沏茶与烙饼优化"],
  "4-2": ["鸡兔同笼", "盈亏问题"],
  "5-1": ["相遇与追及问题", "火车过桥与流水行船", "爬坡与蜗牛爬井"],
  "5-2": ["整除特征判断", "牛吃草基础问题"],
  "6-1": ["工程问题", "浓度与利润率问题"],
  "6-2": ["抽屉原理", "比例行程综合"],
});

export const BADGE_DEFINITIONS = Object.freeze([
  { badge_key: "first_step", name: "初出茅庐", description: "完成第 1 次常规刷题", icon: "🌱" },
  { badge_key: "star_10", name: "小试牛刀", description: "累计获得 10 颗星星", icon: "⭐" },
  { badge_key: "star_50", name: "摘星达人", description: "累计获得 50 颗星星", icon: "🌟" },
  { badge_key: "star_100", name: "百星荣耀", description: "累计获得 100 颗星星", icon: "👑" },
  { badge_key: "combo_5", name: "五连绝世", description: "单次常规练习连续答对 5 题", icon: "🔥" },
  { badge_key: "olympiad_hero", name: "奥数小英雄", description: "累计答对 5 道奥数题", icon: "🧠" },
  { badge_key: "all_rounder", name: "全科小能手", description: "五大学科均至少答对过 1 题", icon: "🌈" },
  { badge_key: "mistake_killer", name: "错题克星", description: "在错题本重练中消灭 3 道错题", icon: "🛡️" },
]);

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256Hex(str) {
  const bytes = new TextEncoder().encode(str);
  const bitLen = bytes.length * 8;
  const padLen = ((bytes.length + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(padLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(padLen - 4, bitLen >>> 0, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  return Array.from(h, (v) => v.toString(16).padStart(8, "0")).join("");
}

function stableVisualJson(visual) {
  if (!visual || typeof visual !== "object") return "null";
  const sorted = {};
  for (const key of Object.keys(visual).sort()) {
    sorted[key] = visual[key];
  }
  return JSON.stringify(sorted);
}

function computeQuestionHash(question) {
  const payload = [
    String(question.subject ?? ""),
    String(question.grade ?? ""),
    String(question.prompt ?? ""),
    stableVisualJson(question.visual),
  ].join("|");
  return sha256Hex(payload);
}

function cloneJson(val) {
  return JSON.parse(JSON.stringify(val));
}

function localDateKey(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toLocalIso(dt) {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}` +
    `T${pad(dt.getHours())}:${pad(dt.getMinutes())}:${pad(dt.getSeconds())}`
  );
}

function computeDurationSeconds(createdAt, finishedAt) {
  if (!createdAt || !finishedAt) return null;
  const startMs = Date.parse(createdAt);
  const endMs = Date.parse(finishedAt);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return null;
  return Math.max(0, Math.round((endMs - startMs) / 1000));
}

function emptyState() {
  const badges = {};
  for (const b of BADGE_DEFINITIONS) badges[b.badge_key] = null;
  const subjectStats = {};
  for (const s of SUBJECTS) subjectStats[s] = { total: 0, correct: 0 };
  return {
    schema_version: SCHEMA_VERSION,
    next_wrong_id: 1,
    wrong_questions: [],
    active_sessions: {},
    recent_sessions: [],
    badges,
    summary: {
      normal_total_stars: 0,
      retry_total_stars: 0,
      normal_finished_count: 0,
      max_streak_ever: 0,
      olympiad_correct_count: 0,
      subjects_correct: [],
      subject_stats: subjectStats,
      daily_normal: {},
    },
  };
}

function normalizeState(raw) {
  let parsed = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return emptyState();
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error("备份数据不是合法的 JSON 格式");
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("备份数据必须是 JSON 对象");
  }
  if (parsed.schema_version !== SCHEMA_VERSION) {
    throw new Error("不支持的备份版本或缺少 schema_version 字段");
  }
  if (!Array.isArray(parsed.wrong_questions)) throw new Error("备份数据缺少合法的 wrong_questions 列表");
  if (!Array.isArray(parsed.recent_sessions)) throw new Error("备份数据缺少合法的 recent_sessions 列表");
  if (!parsed.badges || typeof parsed.badges !== "object") throw new Error("备份数据缺少合法的 badges 对象");
  if (!parsed.summary || typeof parsed.summary !== "object") throw new Error("备份数据缺少合法的 summary 对象");
  const active = parsed.active_sessions ?? {};
  if (typeof active !== "object" || Array.isArray(active)) {
    throw new Error("备份数据中的 active_sessions 格式不合法");
  }

  const normalized = emptyState();
  normalized.next_wrong_id = Math.max(1, Number(parsed.next_wrong_id || 1) || 1);
  normalized.wrong_questions = cloneJson(parsed.wrong_questions);
  normalized.active_sessions = cloneJson(active);
  normalized.recent_sessions = cloneJson(parsed.recent_sessions).slice(0, MAX_RECENT_SESSIONS);

  for (const b of BADGE_DEFINITIONS) {
    const val = parsed.badges[b.badge_key];
    normalized.badges[b.badge_key] = typeof val === "string" && val ? val : null;
  }

  const srcSum = parsed.summary;
  const dstSum = normalized.summary;
  for (const k of [
    "normal_total_stars",
    "retry_total_stars",
    "normal_finished_count",
    "max_streak_ever",
    "olympiad_correct_count",
  ]) {
    dstSum[k] = Math.max(0, Number(srcSum[k] || 0) || 0);
  }
  if (Array.isArray(srcSum.subjects_correct)) {
    dstSum.subjects_correct = srcSum.subjects_correct.filter((s) => SUBJECTS.includes(s));
  }
  if (srcSum.subject_stats && typeof srcSum.subject_stats === "object") {
    for (const s of SUBJECTS) {
      const entry = srcSum.subject_stats[s];
      if (entry && typeof entry === "object") {
        dstSum.subject_stats[s] = {
          total: Math.max(0, Number(entry.total || 0) || 0),
          correct: Math.max(0, Number(entry.correct || 0) || 0),
        };
      }
    }
  }
  if (srcSum.daily_normal && typeof srcSum.daily_normal === "object") {
    for (const key of Object.keys(srcSum.daily_normal).sort().slice(-MAX_DAILY_BUCKETS)) {
      const counts = srcSum.daily_normal[key];
      if (Array.isArray(counts) && counts.length === 2) {
        dstSum.daily_normal[key] = [
          Math.max(0, Number(counts[0] || 0) || 0),
          Math.max(0, Number(counts[1] || 0) || 0),
        ];
      }
    }
  }
  return normalized;
}

function makeUuidHex() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 14)}`;
}

export function createStaticRepository({
  storage = typeof globalThis.localStorage !== "undefined" ? globalThis.localStorage : null,
  nowFn = () => new Date(),
} = {}) {
  let storageWarning = false;
  let state = emptyState();

  if (storage && typeof storage.getItem === "function") {
    try {
      const raw = storage.getItem(STATIC_STATE_STORAGE_KEY);
      if (typeof raw === "string" && raw.trim()) {
        state = normalizeState(raw);
      }
    } catch {
      storageWarning = true;
    }
  } else {
    storageWarning = true;
  }

  function save() {
    if (!storage || typeof storage.setItem !== "function") {
      storageWarning = true;
      return;
    }
    try {
      storage.setItem(STATIC_STATE_STORAGE_KEY, JSON.stringify(state));
    } catch {
      storageWarning = true;
    }
  }

  function getTotalStars() {
    return Number(state.summary.normal_total_stars || 0) + Number(state.summary.retry_total_stars || 0);
  }

  function checkAndUnlockBadges(nowStr) {
    const locked = new Set(
      Object.entries(state.badges)
        .filter(([, unlockedAt]) => !unlockedAt)
        .map(([k]) => k),
    );
    if (locked.size === 0) return [];

    const toUnlock = new Set();
    if (locked.has("first_step") && state.summary.normal_finished_count >= 1) {
      toUnlock.add("first_step");
    }
    const totalStars = getTotalStars();
    for (const [key, threshold] of [
      ["star_10", 10],
      ["star_50", 50],
      ["star_100", 100],
    ]) {
      if (locked.has(key) && totalStars >= threshold) toUnlock.add(key);
    }
    if (locked.has("combo_5") && state.summary.max_streak_ever >= 5) {
      toUnlock.add("combo_5");
    }
    if (locked.has("olympiad_hero") && state.summary.olympiad_correct_count >= 5) {
      toUnlock.add("olympiad_hero");
    }
    if (locked.has("all_rounder") && new Set(state.summary.subjects_correct).size >= SUBJECTS.length) {
      toUnlock.add("all_rounder");
    }
    if (locked.has("mistake_killer")) {
      const masteredCnt = state.wrong_questions.filter((w) => Number(w.mastered) === 1).length;
      if (masteredCnt >= 3) toUnlock.add("mistake_killer");
    }

    const newlyUnlocked = [];
    for (const badgeDef of BADGE_DEFINITIONS) {
      if (toUnlock.has(badgeDef.badge_key) && !state.badges[badgeDef.badge_key]) {
        state.badges[badgeDef.badge_key] = nowStr;
        newlyUnlocked.push({ ...badgeDef, unlocked_at: nowStr });
      }
    }
    return newlyUnlocked;
  }

  function upsertRecentSession(sessionObj) {
    const entry = {
      session_id: sessionObj.id,
      session_type: "normal",
      grade: Number(sessionObj.grade),
      subject: sessionObj.subject,
      difficulty: sessionObj.difficulty,
      olympiad_ratio: Number(sessionObj.olympiad_ratio),
      total_count: Number(sessionObj.total_count),
      answered_count: Number(sessionObj.answered_count),
      correct_count: Number(sessionObj.correct_count),
      stars_earned: Number(sessionObj.stars_earned),
      max_streak: Number(sessionObj.max_streak),
      created_at: sessionObj.created_at,
      finished_at: sessionObj.finished_at ?? null,
    };
    const idx = state.recent_sessions.findIndex((s) => s.session_id === entry.session_id);
    if (idx >= 0) {
      state.recent_sessions[idx] = entry;
      return;
    }
    state.recent_sessions.unshift(entry);
    if (state.recent_sessions.length > MAX_RECENT_SESSIONS) {
      state.recent_sessions.length = MAX_RECENT_SESSIONS;
    }
  }

  function pruneActiveSessions() {
    const keys = Object.keys(state.active_sessions);
    if (keys.length <= MAX_ACTIVE_SESSIONS) return;
    keys.sort((a, b) =>
      String(state.active_sessions[a]?.created_at || "").localeCompare(
        String(state.active_sessions[b]?.created_at || ""),
      ),
    );
    const excess = keys.length - MAX_ACTIVE_SESSIONS;
    for (let i = 0; i < excess; i += 1) {
      delete state.active_sessions[keys[i]];
    }
  }

  function pruneDailyBuckets() {
    const keys = Object.keys(state.summary.daily_normal).sort();
    if (keys.length <= MAX_DAILY_BUCKETS) return;
    for (const oldKey of keys.slice(0, keys.length - MAX_DAILY_BUCKETS)) {
      delete state.summary.daily_normal[oldKey];
    }
  }

  function upsertWrongQuestion(question, nowStr) {
    const qHash = computeQuestionHash(question);
    const existing = state.wrong_questions.find((w) => w.question_hash === qHash);
    if (existing) {
      existing.grade = Number(question.grade);
      existing.subject = String(question.subject);
      existing.category = String(question.category);
      existing.difficulty = String(question.difficulty);
      existing.question = cloneJson(question);
      existing.wrong_count = Number(existing.wrong_count || 0) + 1;
      existing.consecutive_correct = 0;
      existing.mastered = 0;
      existing.last_wrong_at = nowStr;
      return;
    }

    const wid = Number(state.next_wrong_id || 1);
    state.next_wrong_id = wid + 1;
    state.wrong_questions.push({
      id: wid,
      question_hash: qHash,
      grade: Number(question.grade),
      subject: String(question.subject),
      category: String(question.category),
      difficulty: String(question.difficulty),
      question: cloneJson(question),
      wrong_count: 1,
      consecutive_correct: 0,
      mastered: 0,
      last_wrong_at: nowStr,
    });
  }

  function loadPendingQuestion(sessionId, questionId, expectedType) {
    if (typeof sessionId !== "string" || sessionId.trim() === "") {
      throw new Error("字段 session_id 必须是非空字符串");
    }
    if (typeof questionId !== "string" || questionId.trim() === "") {
      throw new Error("字段 question_id 必须是非空字符串");
    }

    const sessionObj = state.active_sessions[sessionId];
    if (!sessionObj) {
      const finished = state.recent_sessions.find(
        (r) => r.session_id === sessionId && r.finished_at != null,
      );
      if (finished) throw new Error("会话已结束，不能继续作答");
      throw new Error("练习会话不存在");
    }
    if (sessionObj.session_type !== expectedType) {
      throw new Error("练习会话类型不匹配");
    }
    if (sessionObj.finished_at != null) {
      throw new Error("会话已结束，不能继续作答");
    }

    const q = (sessionObj.questions || []).find((item) => item.id === questionId);
    if (!q) {
      throw new Error("当前会话中不存在该题目");
    }
    if ((sessionObj.answered_qids || []).includes(questionId)) {
      throw new Error(`Question ${questionId} already answered in session ${sessionId}`);
    }
    return { sessionObj, question: q };
  }

  return {
    hasStorageWarning() {
      return storageWarning;
    },

    createSession({
      grade,
      subject,
      difficulty,
      olympiad_ratio = 0,
      questions,
      session_type = "normal",
    }) {
      if (!Array.isArray(questions) || questions.length === 0) {
        throw new Error("题目列表不能为空");
      }
      const sessionId = makeUuidHex();
      const nowStr = toLocalIso(nowFn());
      const sessionObj = {
        id: sessionId,
        session_type,
        grade: Number(grade),
        subject: String(subject),
        difficulty: String(difficulty),
        olympiad_ratio: Number(olympiad_ratio),
        total_count: questions.length,
        answered_count: 0,
        correct_count: 0,
        stars_earned: 0,
        streak: 0,
        max_streak: 0,
        created_at: nowStr,
        finished_at: null,
        questions: cloneJson(questions),
        answered_qids: [],
      };
      state.active_sessions[sessionId] = sessionObj;
      pruneActiveSessions();
      if (session_type === "normal") {
        upsertRecentSession(sessionObj);
      }
      save();
      return {
        session_id: sessionId,
        session_type,
        total_count: questions.length,
      };
    },

    recordQuizAnswer(sessionId, questionId, userAnswer) {
      if (typeof userAnswer !== "string") {
        throw new Error("字段 user_answer 必须是字符串");
      }
      const nowDt = nowFn();
      const nowStr = toLocalIso(nowDt);
      const { sessionObj, question } = loadPendingQuestion(sessionId, questionId, "normal");
      const isCorrect = gradeAnswer(question, userAnswer);

      let baseStars = 0;
      let bonusStars = 0;
      let starsEarned = 0;
      let newStreak = 0;

      if (isCorrect) {
        baseStars = question.difficulty === "olympiad" ? 2 : 1;
        newStreak = Number(sessionObj.streak || 0) + 1;
        bonusStars = newStreak % 3 === 0 ? 1 : 0;
        starsEarned = baseStars + bonusStars;
        sessionObj.correct_count += 1;
        sessionObj.stars_earned += starsEarned;
        sessionObj.max_streak = Math.max(Number(sessionObj.max_streak || 0), newStreak);
      } else {
        upsertWrongQuestion(question, nowStr);
      }

      sessionObj.streak = newStreak;
      sessionObj.answered_count += 1;
      sessionObj.answered_qids.push(questionId);

      const summary = state.summary;
      summary.normal_total_stars += starsEarned;
      summary.max_streak_ever = Math.max(summary.max_streak_ever, sessionObj.max_streak);

      const subj = String(question.subject);
      if (summary.subject_stats[subj]) {
        summary.subject_stats[subj].total += 1;
        if (isCorrect) summary.subject_stats[subj].correct += 1;
      }
      if (isCorrect && SUBJECTS.includes(subj) && !summary.subjects_correct.includes(subj)) {
        summary.subjects_correct.push(subj);
      }
      if (isCorrect && question.difficulty === "olympiad") {
        summary.olympiad_correct_count += 1;
      }

      const dayKey = localDateKey(nowDt);
      if (!summary.daily_normal[dayKey]) {
        summary.daily_normal[dayKey] = [0, 0];
      }
      summary.daily_normal[dayKey][0] += 1;
      if (isCorrect) summary.daily_normal[dayKey][1] += 1;

      pruneDailyBuckets();
      upsertRecentSession(sessionObj);
      const newBadges = checkAndUnlockBadges(nowStr);
      save();

      return {
        is_correct: isCorrect,
        correct_answer: question.answer,
        explanation: question.explanation,
        base_stars: baseStars,
        bonus_stars: bonusStars,
        stars_earned: starsEarned,
        streak: newStreak,
        new_badges: newBadges,
        total_stars: getTotalStars(),
      };
    },

    finishSession(sessionId) {
      if (typeof sessionId !== "string" || sessionId.trim() === "") {
        throw new Error("字段 session_id 必须是非空字符串");
      }
      let sessionObj = state.active_sessions[sessionId];
      if (!sessionObj) {
        const rec = state.recent_sessions.find((s) => s.session_id === sessionId);
        if (!rec) throw new Error("练习会话不存在");
        sessionObj = { id: rec.session_id, ...rec };
      }

      const nowStr = toLocalIso(nowFn());
      const alreadyFinished = sessionObj.finished_at != null;
      let newBadges = [];

      if (!alreadyFinished) {
        sessionObj.finished_at = nowStr;
        delete sessionObj.questions;
        delete sessionObj.answered_qids;
        if (sessionObj.session_type === "normal") {
          state.summary.normal_finished_count += 1;
          upsertRecentSession(sessionObj);
        }
        newBadges = checkAndUnlockBadges(nowStr);
      }

      if (sessionObj.session_type === "retry") {
        delete state.active_sessions[sessionId];
      }
      save();

      const answeredCount = Number(sessionObj.answered_count || 0);
      const correctCount = Number(sessionObj.correct_count || 0);
      const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 10000) / 10000 : 0;

      return {
        session_id: sessionId,
        session_type: sessionObj.session_type,
        total_count: Number(sessionObj.total_count),
        answered_count: answeredCount,
        correct_count: correctCount,
        accuracy,
        stars_earned: Number(sessionObj.stars_earned || 0),
        max_streak: Number(sessionObj.max_streak || 0),
        duration_seconds: computeDurationSeconds(sessionObj.created_at, sessionObj.finished_at),
        new_badges: newBadges,
        total_stars: getTotalStars(),
      };
    },

    getWrongBook({ grade = null, subject = null, mastered = null } = {}) {
      const items = [];
      for (const entry of state.wrong_questions) {
        if (grade !== null && Number(entry.grade) !== Number(grade)) continue;
        if (subject !== null && entry.subject !== subject) continue;
        if (mastered !== null && Number(entry.mastered) !== Number(mastered)) continue;
        items.push({
          id: Number(entry.id),
          grade: Number(entry.grade),
          subject: entry.subject,
          category: entry.category,
          difficulty: entry.difficulty,
          wrong_count: Number(entry.wrong_count),
          consecutive_correct: Number(entry.consecutive_correct),
          mastered: Number(entry.mastered),
          last_wrong_at: entry.last_wrong_at,
          question: cloneJson(entry.question),
        });
      }
      items.sort((a, b) => {
        if (a.mastered !== b.mastered) return a.mastered - b.mastered;
        if (a.last_wrong_at !== b.last_wrong_at) {
          return b.last_wrong_at.localeCompare(a.last_wrong_at);
        }
        return b.id - a.id;
      });
      return items;
    },

    createRetrySession({ wrong_ids = null, grade = null, subject = null, limit = 10 } = {}) {
      const allowedIds = Array.isArray(wrong_ids) && wrong_ids.length > 0 ? new Set(wrong_ids.map(Number)) : null;
      const candidates = state.wrong_questions
        .filter((entry) => {
          if (Number(entry.mastered) !== 0) return false;
          if (allowedIds && !allowedIds.has(Number(entry.id))) return false;
          if (grade !== null && Number(entry.grade) !== Number(grade)) return false;
          if (subject !== null && entry.subject !== subject) return false;
          return true;
        })
        .sort((a, b) => {
          if (a.last_wrong_at !== b.last_wrong_at) {
            return b.last_wrong_at.localeCompare(a.last_wrong_at);
          }
          return Number(b.id) - Number(a.id);
        })
        .slice(0, limit);

      if (candidates.length === 0) {
        throw new Error("暂无可重练的未掌握错题");
      }

      const questions = [];
      const seenQids = new Set();
      for (const entry of candidates) {
        const q = cloneJson(entry.question);
        delete q.wrong_id;
        let qid = String(q.id || `retry-${entry.id}`);
        while (seenQids.has(qid)) qid = `${qid}-r${entry.id}`;
        seenQids.add(qid);
        q.id = qid;
        questions.push(q);
      }

      const gradesInRows = new Set(candidates.map((r) => Number(r.grade)));
      const subjectsInRows = new Set(candidates.map((r) => String(r.subject)));
      const sessGrade = gradesInRows.size === 1 ? [...gradesInRows][0] : 0;
      const sessSubject = subjectsInRows.size === 1 ? [...subjectsInRows][0] : "all";

      const created = this.createSession({
        grade: sessGrade,
        subject: sessSubject,
        difficulty: "retry",
        olympiad_ratio: 0,
        questions,
        session_type: "retry",
      });
      return {
        session_id: created.session_id,
        session_type: "retry",
        questions,
      };
    },

    recordRetryAnswer(sessionId, questionId, userAnswer) {
      if (typeof userAnswer !== "string") {
        throw new Error("字段 user_answer 必须是字符串");
      }
      const nowStr = toLocalIso(nowFn());
      const { sessionObj, question } = loadPendingQuestion(sessionId, questionId, "retry");
      const isCorrect = gradeAnswer(question, userAnswer);
      const cleanQ = cloneJson(question);
      delete cleanQ.wrong_id;
      const qHash = computeQuestionHash(cleanQ);

      const matched = state.wrong_questions.find((w) => w.question_hash === qHash) || null;
      let starsEarned = 0;
      let mastered = false;

      if (isCorrect) {
        starsEarned = 1;
        mastered = true;
        if (matched) {
          matched.consecutive_correct = Number(matched.consecutive_correct || 0) + 1;
          matched.mastered = 1;
        }
        sessionObj.correct_count += 1;
        sessionObj.stars_earned += 1;
        state.summary.retry_total_stars += 1;
      } else if (matched) {
        matched.mastered = 0;
        matched.consecutive_correct = 0;
        matched.wrong_count = Number(matched.wrong_count || 0) + 1;
        matched.last_wrong_at = nowStr;
      } else {
        upsertWrongQuestion(cleanQ, nowStr);
      }

      sessionObj.answered_count += 1;
      sessionObj.answered_qids.push(questionId);
      const newBadges = checkAndUnlockBadges(nowStr);
      save();

      return {
        is_correct: isCorrect,
        correct_answer: question.answer,
        explanation: question.explanation,
        mastered,
        stars_earned: starsEarned,
        new_badges: newBadges,
        total_stars: getTotalStars(),
      };
    },

    deleteWrongQuestion(wrongId) {
      const idNum = Number(wrongId);
      if (!Number.isInteger(idNum) || idNum <= 0) {
        throw new Error("wrong_id 参数必须是正整数");
      }
      const idx = state.wrong_questions.findIndex((w) => Number(w.id) === idNum);
      if (idx < 0) return false;
      state.wrong_questions.splice(idx, 1);
      save();
      return true;
    },

    getMeta() {
      const todayKey = localDateKey(nowFn());
      const counts = state.summary.daily_normal[todayKey] || [0, 0];
      const unmastered = state.wrong_questions.filter((w) => Number(w.mastered) === 0).length;
      const topicsCopy = {};
      for (const [g, list] of Object.entries(OLYMPIAD_TOPICS)) {
        topicsCopy[g] = [...list];
      }
      const termTopicsCopy = {};
      for (const [k, list] of Object.entries(OLYMPIAD_TOPICS_BY_TERM)) {
        termTopicsCopy[k] = [...list];
      }
      return {
        grades: [1, 2, 3, 4, 5, 6],
        terms: [1, 2],
        subjects: [...SUBJECTS],
        olympiad_topics: topicsCopy,
        olympiad_topics_by_term: termTopicsCopy,
        total_stars: getTotalStars(),
        today_count: Number(counts[0] || 0),
        today_correct: Number(counts[1] || 0),
        unmastered_wrong_count: unmastered,
      };
    },

    getStats() {
      const subjectStats = {};
      let totalQuestions = 0;
      let totalCorrect = 0;
      for (const s of SUBJECTS) {
        const raw = state.summary.subject_stats[s] || { total: 0, correct: 0 };
        const tot = Number(raw.total || 0);
        const cor = Number(raw.correct || 0);
        totalQuestions += tot;
        totalCorrect += cor;
        subjectStats[s] = {
          total: tot,
          correct: cor,
          accuracy: tot > 0 ? Math.round((cor / tot) * 10000) / 10000 : 0,
        };
      }
      const accuracy = totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 10000) / 10000 : 0;
      const masteredCnt = state.wrong_questions.filter((w) => Number(w.mastered) === 1).length;
      const unmasteredCnt = state.wrong_questions.filter((w) => Number(w.mastered) === 0).length;

      const recentSessions = state.recent_sessions.slice(0, 10).map((s) => {
        const ansCnt = Number(s.answered_count || 0);
        const corCnt = Number(s.correct_count || 0);
        return {
          session_id: s.session_id,
          session_type: "normal",
          grade: Number(s.grade),
          subject: s.subject,
          difficulty: s.difficulty,
          olympiad_ratio: Number(s.olympiad_ratio || 0),
          total_count: Number(s.total_count),
          answered_count: ansCnt,
          correct_count: corCnt,
          accuracy: ansCnt > 0 ? Math.round((corCnt / ansCnt) * 10000) / 10000 : 0,
          stars_earned: Number(s.stars_earned || 0),
          max_streak: Number(s.max_streak || 0),
          duration_seconds: computeDurationSeconds(s.created_at, s.finished_at),
          created_at: s.created_at,
          finished_at: s.finished_at ?? null,
        };
      });

      const badges = BADGE_DEFINITIONS.map((b) => ({
        ...b,
        unlocked: Boolean(state.badges[b.badge_key]),
        unlocked_at: state.badges[b.badge_key] || null,
      }));

      return {
        total_questions: totalQuestions,
        total_correct: totalCorrect,
        accuracy,
        subject_stats: subjectStats,
        recent_sessions: recentSessions,
        total_stars: getTotalStars(),
        mastered_wrong_count: masteredCnt,
        unmastered_wrong_count: unmasteredCnt,
        badges,
      };
    },

    exportBackupJson() {
      return JSON.stringify(state, null, 2);
    },

    importBackupJson(rawJson) {
      if (typeof rawJson !== "string" || rawJson.trim() === "") {
        throw new Error("备份文件内容为空");
      }
      state = normalizeState(rawJson);
      save();
      return true;
    },
  };
}
