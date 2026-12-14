import {
  callApi,
  exportBackupData,
  getEngineStatus,
  importBackupData,
  retryEngineLoad,
  subscribeEngineStatus,
} from "./pyodide_bridge.js?v=2051548fcb";

function buildWrongBookQueryString(filters = {}) {
  if (!filters || typeof filters !== "object") {
    return "";
  }
  const params = new URLSearchParams();
  for (const key of ["grade", "subject", "mastered"]) {
    const raw = filters[key];
    if (raw === undefined || raw === null) continue;
    const text = String(raw).trim();
    if (text === "" || text === "all") continue;
    params.set(key, text);
  }
  return params.toString();
}

export function fetchMeta() {
  return callApi("GET", "/api/meta");
}

export function generateQuiz({ grade, subject, difficulty, count, olympiad_ratio }) {
  return callApi("POST", "/api/quiz/generate", {
    grade,
    subject,
    difficulty,
    count,
    olympiad_ratio,
  });
}

export function submitQuizAnswer({ session_id, question_id, user_answer }) {
  return callApi("POST", "/api/quiz/answer", {
    session_id,
    question_id,
    user_answer,
  });
}

export function finishQuizSession(session_id) {
  return callApi("POST", "/api/quiz/finish", { session_id });
}

export function fetchWrongBook(filters = {}) {
  const queryStr = buildWrongBookQueryString(filters);
  return callApi("GET", "/api/wrong-book", null, queryStr);
}

export function createRetrySession({ wrong_ids, grade, subject, limit = 10 } = {}) {
  const payload = { limit };
  if (Array.isArray(wrong_ids) && wrong_ids.length > 0) {
    payload.wrong_ids = wrong_ids;
  }
  if (grade !== undefined && grade !== null && grade !== "" && grade !== "all") {
    payload.grade = Number(grade);
  }
  if (subject && subject !== "all") {
    payload.subject = subject;
  }
  return callApi("POST", "/api/wrong-book/retry", payload);
}

export function submitRetryAnswer({ session_id, question_id, user_answer }) {
  return callApi("POST", "/api/wrong-book/answer", {
    session_id,
    question_id,
    user_answer,
  });
}

export function deleteWrongQuestion(wrong_id) {
  return callApi("POST", "/api/wrong-book/delete", { wrong_id });
}

export function fetchStats() {
  return callApi("GET", "/api/stats");
}

export function generatePaper(payload) {
  return callApi("POST", "/api/paper/generate", payload);
}

export function annotatePinyinItems(items) {
  return callApi("POST", "/api/pinyin/annotate", { items });
}

export async function downloadPaperPdf() {
  const err = new Error(
    "纯静态网页版无本地无头浏览器服务，已为您打开浏览器打印窗口（可选择「另存为 PDF」保存）。",
  );
  err.code = "PDF_BROWSER_UNAVAILABLE";
  throw err;
}

export {
  exportBackupData,
  getEngineStatus,
  importBackupData,
  retryEngineLoad,
  subscribeEngineStatus,
};
