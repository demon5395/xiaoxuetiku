/**
 * Pure-JS static API adapter using on-demand chunked JSON banks and synchronous
 * localStorage persistence.
 */

import { createPinyinAnnotator } from "./pinyin_js.js?v=4ebe904f70";
import { createStaticRepository, SUBJECTS } from "./repo_js.js?v=4ebe904f70";
import { createQuizEngine } from "./quiz_engine_js.js?v=4ebe904f70";
import {
  buildPaperDocument,
  renderPaperHtml,
  validatePaperDocument,
} from "./paper_js.js?v=4ebe904f70";

const BUILD_DATA_VERSION = "918c99822dc7";
const MAX_PINYIN_ITEMS = 100;

function resolveVersionQuery(explicitVersion) {
  const v =
    explicitVersion !== undefined
      ? explicitVersion
      : BUILD_DATA_VERSION.startsWith("__")
        ? ""
        : BUILD_DATA_VERSION;
  return v ? `?v=${encodeURIComponent(v)}` : "";
}

function sanitizeQuestionForClient(q) {
  return {
    id: q.id,
    grade: q.grade,
    subject: q.subject,
    category: q.category,
    difficulty: q.difficulty,
    question_type: q.question_type,
    prompt: q.prompt,
    options: Array.isArray(q.options) ? q.options.slice() : [],
    stars_reward: q.stars_reward,
    visual: q.visual && typeof q.visual === "object" ? { ...q.visual } : q.visual ?? null,
  };
}

function validateStrictInt(val, label, min, max) {
  if (typeof val !== "number" || !Number.isInteger(val) || val < min || val > max) {
    throw new Error(`${label}必须是 ${min} 到 ${max} 的整数`);
  }
  return val;
}

function translateError(err) {
  const msg = String(err?.message || err || "请求处理失败");
  if (msg.includes("Session not found")) return new Error("练习会话不存在");
  if (msg.includes("has type ")) return new Error("练习会话类型不匹配");
  if (msg.includes("not found in session")) return new Error("当前会话中不存在该题目");
  if (msg.includes("already answered in session")) return new Error("该题目已经作答，不能重复提交");
  if (msg.includes("No unmastered wrong questions")) return new Error("暂无可重练的未掌握错题");
  return err instanceof Error ? err : new Error(msg);
}

function resolveBrowserStorage() {
  try {
    if (typeof globalThis !== "undefined" && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Fallback handled cleanly by createStaticRepository memory storage
  }
  return null;
}

export function createStaticApiClient({
  fetchFn = typeof fetch === "function" ? fetch.bind(globalThis) : null,
  storage = undefined,
  dataVersion = undefined,
  nowFn = () => new Date(),
} = {}) {
  const resolvedStorage = storage === undefined ? resolveBrowserStorage() : storage;
  const repo = createStaticRepository({ storage: resolvedStorage, nowFn });
  const versionQs = resolveVersionQuery(dataVersion);

  const bankCache = new Map();
  const bankInFlight = new Map();
  let pinyinAnnotator = null;
  let pinyinInFlight = null;
  const statusListeners = new Set();

  async function fetchOnceWithTimeout(url, timeoutMs) {
    if (typeof fetchFn !== "function") {
      throw new Error("当前运行环境不支持 fetch 请求");
    }
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller
      ? setTimeout(() => {
          controller.abort();
        }, timeoutMs)
      : null;
    try {
      const resp = await fetchFn(url, controller ? { signal: controller.signal } : undefined);
      if (!resp || !resp.ok) {
        const code = resp?.status ?? "NETWORK";
        const err = new Error(`加载题库数据失败（${code}），请检查网络后重试`);
        err.status = code;
        throw err;
      }
      return await resp.json();
    } catch (err) {
      if (err?.name === "AbortError") {
        throw new Error("加载题库超时，请检查网络后重试");
      }
      throw err;
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }

  async function fetchJsonResource(url, { timeoutMs = 8000, retries = 1 } = {}) {
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        return await fetchOnceWithTimeout(url, timeoutMs);
      } catch (err) {
        lastErr = err;
        const status = err?.status;
        if (typeof status === "number" && status >= 400 && status < 500) {
          throw err;
        }
      }
    }
    throw lastErr;
  }

  function loadCachedBank(key, url) {
    if (bankCache.has(key)) {
      return Promise.resolve(bankCache.get(key));
    }
    if (bankInFlight.has(key)) {
      return bankInFlight.get(key);
    }
    const promise = fetchJsonResource(url)
      .then((data) => {
        bankCache.set(key, data);
        bankInFlight.delete(key);
        return data;
      })
      .catch((err) => {
        bankInFlight.delete(key);
        throw err;
      });
    bankInFlight.set(key, promise);
    return promise;
  }

  function loadSubjectBank(subject, grade) {
    if (!SUBJECTS.includes(subject)) {
      return Promise.reject(new Error(`不支持的学科参数：${subject}`));
    }
    return loadCachedBank(
      `${subject}_g${grade}`,
      `./data/bank_${subject}_g${grade}.json${versionQs}`,
    );
  }

  function loadOlympiadBank(grade) {
    return loadCachedBank(
      `olympiad_g${grade}`,
      `./data/bank_olympiad_g${grade}.json${versionQs}`,
    );
  }

  async function ensurePinyinAnnotator() {
    if (pinyinAnnotator) return pinyinAnnotator;
    if (pinyinInFlight) return pinyinInFlight;
    pinyinInFlight = fetchJsonResource(`./data/pinyin_dict.json${versionQs}`)
      .then((dictData) => {
        pinyinAnnotator = createPinyinAnnotator(dictData);
        pinyinInFlight = null;
        return pinyinAnnotator;
      })
      .catch((err) => {
        pinyinInFlight = null;
        throw err;
      });
    return pinyinInFlight;
  }

  const engine = createQuizEngine({
    loadBank: loadSubjectBank,
    loadOlympiadBank,
  });

  function getEngineStatus() {
    return {
      stage: "ready",
      progress: 1,
      message: "",
      storageWarning: repo.hasStorageWarning(),
    };
  }

  function subscribeEngineStatus(listener) {
    if (typeof listener !== "function") return () => {};
    statusListeners.add(listener);
    listener(getEngineStatus());
    return () => {
      statusListeners.delete(listener);
    };
  }

  async function retryEngineLoad() {
    const status = getEngineStatus();
    for (const listener of statusListeners) {
      listener(status);
    }
    return status;
  }

  async function prefetchQuizResources({
    grade,
    subject = "all",
    olympiad_ratio = 0.2,
    includePinyin = false,
  } = {}) {
    const g = Number(grade);
    if (!Number.isInteger(g) || g < 1 || g > 6) return;
    const tasks = [];
    const targets = subject === "all" ? SUBJECTS : SUBJECTS.includes(subject) ? [subject] : [];
    for (const subj of targets) {
      tasks.push(loadSubjectBank(subj, g));
    }
    if ((subject === "math" || subject === "all") && Number(olympiad_ratio) > 0) {
      tasks.push(loadOlympiadBank(g));
    }
    if (includePinyin) {
      tasks.push(ensurePinyinAnnotator());
    }
    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }
  }

  async function fetchMeta() {
    return repo.getMeta();
  }

  async function generateQuiz({ grade, term = 0, subject, difficulty, count, olympiad_ratio } = {}) {
    try {
      const questions = await engine.generateQuiz({
        grade,
        term,
        subject,
        difficulty,
        count,
        olympiad_ratio,
      });
      if (!questions || questions.length === 0) {
        throw new Error("未能生成可用题目，请调整条件后重试");
      }
      const session = repo.createSession({
        grade,
        subject,
        difficulty,
        olympiad_ratio,
        questions,
        session_type: "normal",
      });
      return {
        session_id: session.session_id,
        questions: questions.map(sanitizeQuestionForClient),
      };
    } catch (err) {
      throw translateError(err);
    }
  }

  async function submitQuizAnswer({ session_id, question_id, user_answer } = {}) {
    try {
      if (typeof session_id !== "string" || !session_id.trim()) {
        throw new Error("字段 session_id 必须是非空字符串");
      }
      if (typeof question_id !== "string" || !question_id.trim()) {
        throw new Error("字段 question_id 必须是非空字符串");
      }
      if (typeof user_answer !== "string") {
        throw new Error("字段 user_answer 必须是字符串");
      }
      return repo.recordQuizAnswer(session_id, question_id, user_answer);
    } catch (err) {
      throw translateError(err);
    }
  }

  async function finishQuizSession(session_id) {
    try {
      if (typeof session_id !== "string" || !session_id.trim()) {
        throw new Error("字段 session_id 必须是非空字符串");
      }
      return repo.finishSession(session_id);
    } catch (err) {
      throw translateError(err);
    }
  }

  async function fetchWrongBook(filters = {}) {
    try {
      const grade =
        filters.grade !== undefined && filters.grade !== null && filters.grade !== "" && filters.grade !== "all"
          ? validateStrictInt(Number(filters.grade), "年级参数", 1, 6)
          : null;
      const subject =
        filters.subject && filters.subject !== "all" ? String(filters.subject) : null;
      if (subject && !SUBJECTS.includes(subject)) {
        throw new Error("不支持的学科参数");
      }
      let mastered = null;
      if (filters.mastered !== undefined && filters.mastered !== null && filters.mastered !== "" && filters.mastered !== "all") {
        const m = Number(filters.mastered);
        if (m !== 0 && m !== 1) throw new Error("查询参数 mastered 只能是 0 或 1");
        mastered = m;
      }
      return { items: repo.getWrongBook({ grade, subject, mastered }) };
    } catch (err) {
      throw translateError(err);
    }
  }

  async function createRetrySession({ wrong_ids, grade, subject, limit = 10 } = {}) {
    try {
      const cleanIds =
        Array.isArray(wrong_ids) && wrong_ids.length > 0
          ? wrong_ids.map((id) => Number(id))
          : null;
      const cleanGrade =
        grade !== undefined && grade !== null && grade !== "" && grade !== "all"
          ? validateStrictInt(Number(grade), "年级参数", 1, 6)
          : null;
      const cleanSubject = subject && subject !== "all" ? String(subject) : null;
      const result = repo.createRetrySession({
        wrong_ids: cleanIds,
        grade: cleanGrade,
        subject: cleanSubject,
        limit: Number(limit),
      });
      return {
        session_id: result.session_id,
        session_type: result.session_type,
        questions: result.questions.map(sanitizeQuestionForClient),
      };
    } catch (err) {
      throw translateError(err);
    }
  }

  async function submitRetryAnswer({ session_id, question_id, user_answer } = {}) {
    try {
      if (typeof session_id !== "string" || !session_id.trim()) {
        throw new Error("字段 session_id 必须是非空字符串");
      }
      if (typeof question_id !== "string" || !question_id.trim()) {
        throw new Error("字段 question_id 必须是非空字符串");
      }
      if (typeof user_answer !== "string") {
        throw new Error("字段 user_answer 必须是字符串");
      }
      return repo.recordRetryAnswer(session_id, question_id, user_answer);
    } catch (err) {
      throw translateError(err);
    }
  }

  async function deleteWrongQuestion(wrong_id) {
    try {
      const id = Number(wrong_id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new Error("wrong_id 参数必须是正整数");
      }
      return { deleted: repo.deleteWrongQuestion(id) };
    } catch (err) {
      throw translateError(err);
    }
  }

  async function fetchStats() {
    return repo.getStats();
  }

  async function generatePaper(payload = {}) {
    try {
      let paper;
      if (payload && typeof payload === "object" && "paper" in payload) {
        paper = validatePaperDocument(payload.paper);
      } else {
        paper = await buildPaperDocument(payload, { engine, repo });
      }
      const annotator = paper.show_pinyin ? await ensurePinyinAnnotator() : null;
      const preview_html = renderPaperHtml(paper, { annotator });
      const question_count = paper.sections.reduce(
        (sum, sec) => sum + sec.questions.length,
        0,
      );
      return {
        paper,
        preview_html,
        pdf_available: false,
        question_count,
      };
    } catch (err) {
      throw translateError(err);
    }
  }

  async function annotatePinyinItems(items) {
    try {
      if (!Array.isArray(items) || items.length === 0) {
        throw new Error("字段 items 必须是非空列表");
      }
      if (items.length > MAX_PINYIN_ITEMS) {
        throw new Error(`单次注音请求最多包含 ${MAX_PINYIN_ITEMS} 道题目`);
      }
      const annotator = await ensurePinyinAnnotator();
      const results = items.map((item) => annotator.annotateQuestion(item));
      return { results };
    } catch (err) {
      throw translateError(err);
    }
  }

  async function downloadPaperPdf() {
    const err = new Error(
      "纯静态网页版无本地无头浏览器服务，已为您打开浏览器打印窗口（可选择「另存为 PDF」保存）。",
    );
    err.code = "PDF_BROWSER_UNAVAILABLE";
    throw err;
  }

  async function exportBackupData() {
    return repo.exportBackupJson();
  }

  async function importBackupData(rawJson) {
    if (typeof rawJson !== "string" || !rawJson.trim()) {
      throw new Error("备份文件内容为空");
    }
    const ok = repo.importBackupJson(rawJson);
    const status = getEngineStatus();
    for (const listener of statusListeners) {
      listener(status);
    }
    return { restored: ok };
  }

  return {
    fetchMeta,
    generateQuiz,
    submitQuizAnswer,
    finishQuizSession,
    fetchWrongBook,
    createRetrySession,
    submitRetryAnswer,
    deleteWrongQuestion,
    fetchStats,
    generatePaper,
    annotatePinyinItems,
    downloadPaperPdf,
    exportBackupData,
    importBackupData,
    subscribeEngineStatus,
    getEngineStatus,
    retryEngineLoad,
    prefetchQuizResources,
  };
}

let defaultClient = null;
function getDefaultClient() {
  if (!defaultClient) {
    defaultClient = createStaticApiClient();
  }
  return defaultClient;
}

export function fetchMeta() {
  return getDefaultClient().fetchMeta();
}
export function generateQuiz(params) {
  return getDefaultClient().generateQuiz(params);
}
export function submitQuizAnswer(params) {
  return getDefaultClient().submitQuizAnswer(params);
}
export function finishQuizSession(session_id) {
  return getDefaultClient().finishQuizSession(session_id);
}
export function fetchWrongBook(filters) {
  return getDefaultClient().fetchWrongBook(filters);
}
export function createRetrySession(params) {
  return getDefaultClient().createRetrySession(params);
}
export function submitRetryAnswer(params) {
  return getDefaultClient().submitRetryAnswer(params);
}
export function deleteWrongQuestion(wrong_id) {
  return getDefaultClient().deleteWrongQuestion(wrong_id);
}
export function fetchStats() {
  return getDefaultClient().fetchStats();
}
export function generatePaper(payload) {
  return getDefaultClient().generatePaper(payload);
}
export function annotatePinyinItems(items) {
  return getDefaultClient().annotatePinyinItems(items);
}
export function downloadPaperPdf() {
  return getDefaultClient().downloadPaperPdf();
}
export function exportBackupData() {
  return getDefaultClient().exportBackupData();
}
export function importBackupData(rawJson) {
  return getDefaultClient().importBackupData(rawJson);
}
export function subscribeEngineStatus(listener) {
  return getDefaultClient().subscribeEngineStatus(listener);
}
export function getEngineStatus() {
  return getDefaultClient().getEngineStatus();
}
export function retryEngineLoad() {
  return getDefaultClient().retryEngineLoad();
}
export function prefetchQuizResources(params) {
  return getDefaultClient().prefetchQuizResources(params);
}
