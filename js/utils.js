/**
 * Pure utility helpers, safe DOM builders, and shared clock canvas renderer.
 * Designed to be importable both in browser ES Modules and Node.js tests.
 */

export const SUBJECT_LABELS = Object.freeze({
  all: "全科综合大冒险",
  chinese: "语文",
  math: "数学",
  english: "英语",
  science: "科学",
  morality: "道德与法治",
});

export const SUBJECT_ICONS = Object.freeze({
  all: "🚀",
  chinese: "📖",
  math: "🔢",
  english: "🔤",
  science: "🔬",
  morality: "🌻",
});

export const DIFFICULTY_LABELS = Object.freeze({
  basic: "基础巩固",
  advanced: "能力提升",
  mixed: "混合挑战",
  olympiad: "奥数思维",
  retry: "错题重练",
});

export const QUESTION_TYPE_LABELS = Object.freeze({
  single_choice: "单选题",
  true_false: "判断题",
  fill_blank: "填空题",
});

export function getSubjectLabel(subject) {
  return SUBJECT_LABELS[subject] || String(subject || "未知学科");
}

export function getSubjectIcon(subject) {
  return SUBJECT_ICONS[subject] || "📘";
}

export function getDifficultyLabel(difficulty) {
  return DIFFICULTY_LABELS[difficulty] || String(difficulty || "常规");
}

export function getQuestionTypeLabel(qtype) {
  return QUESTION_TYPE_LABELS[qtype] || String(qtype || "题目");
}

/**
 * Compute clockwise clock-hand angles in degrees (0 deg = 12 o'clock).
 * @param {number} hour
 * @param {number} minute
 * @returns {{ hourDeg: number, minuteDeg: number }}
 */
export function calculateClockAngles(hour, minute) {
  const safeHour = Number.isFinite(Number(hour)) ? Number(hour) : 12;
  const safeMinute = Number.isFinite(Number(minute)) ? Number(minute) : 0;
  const normalizedHour = ((safeHour % 12) + 12) % 12;
  const normalizedMinute = ((safeMinute % 60) + 60) % 60;
  const hourDeg = (normalizedHour * 30 + normalizedMinute * 0.5) % 360;
  const minuteDeg = (normalizedMinute * 6) % 360;
  return { hourDeg, minuteDeg };
}

/**
 * Format accuracy as a rounded integer percentage string (e.g. "80%").
 * @param {number} correct
 * @param {number} total
 * @returns {string}
 */
export function formatAccuracy(correct, total) {
  const c = Number(correct);
  const t = Number(total);
  if (!Number.isFinite(c) || !Number.isFinite(t) || t <= 0) {
    return "0%";
  }
  const pct = Math.max(0, Math.min(100, Math.round((c / t) * 100)));
  return `${pct}%`;
}

/**
 * Build URL query string for /api/wrong-book while skipping empty / "all" filters.
 * @param {{ grade?: number|string|null, subject?: string|null, mastered?: string|number|null }} filters
 * @returns {string}
 */
export function buildWrongBookQuery(filters = {}) {
  if (!filters || typeof filters !== "object") {
    return "";
  }
  const params = new URLSearchParams();
  for (const key of ["grade", "subject", "mastered"]) {
    const raw = filters[key];
    if (raw === undefined || raw === null) {
      continue;
    }
    const text = String(raw).trim();
    if (text === "" || text === "all") {
      continue;
    }
    params.set(key, text);
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

const VALID_PAPER_MODES = new Set(["subject", "textbook", "arithmetic", "wrong_book"]);

/**
 * Normalize paper generation config into the exact payload accepted by POST /api/paper/generate.
 * @param {Record<string, any>} config
 * @returns {Record<string, any>}
 */
export function buildPaperPayload(config = {}) {
  const cfg = config && typeof config === "object" ? config : {};
  const mode = typeof cfg.mode === "string" && cfg.mode ? cfg.mode : "subject";
  if (!VALID_PAPER_MODES.has(mode)) {
    throw new Error(`不支持的组卷模式：${mode}`);
  }

  const includeAnswers = cfg.include_answers !== undefined ? Boolean(cfg.include_answers) : true;
  const includeExplanations =
    cfg.include_explanations !== undefined ? Boolean(cfg.include_explanations) : true;
  const showStudentHeader =
    cfg.show_student_header !== undefined ? Boolean(cfg.show_student_header) : true;
  const title = typeof cfg.title === "string" ? cfg.title.trim() : "";

  const common = {
    mode,
    include_answers: includeAnswers,
    include_explanations: includeExplanations,
    show_student_header: showStudentHeader,
    show_pinyin: Boolean(cfg.show_pinyin),
  };
  if (title) {
    common.title = title;
  }

  if (mode === "textbook" || mode === "subject") {
    const subject = typeof cfg.subject === "string" && cfg.subject ? cfg.subject : "all";
    const isTextbook = mode === "textbook";
    const allowOlympiad = !isTextbook && (subject === "math" || subject === "all");
    const res = {
      ...common,
      grade: Number(cfg.grade ?? 3),
      subject,
      difficulty: isTextbook ? "basic" : cfg.difficulty || "mixed",
      olympiad_ratio: allowOlympiad ? Number(cfg.olympiad_ratio ?? 0) : 0,
      count: Number(cfg.count ?? 20),
      columns: Number(cfg.columns ?? 1),
    };
    if (cfg.term !== undefined && cfg.term !== null && Number(cfg.term) !== 0) {
      res.term = Number(cfg.term);
    }
    return res;
  }

  if (mode === "arithmetic") {
    const presentation = cfg.presentation || "horizontal";
    const defaultCols = presentation === "horizontal" ? 3 : 2;
    const ops = Array.isArray(cfg.operations) && cfg.operations.length > 0
      ? [...cfg.operations]
      : ["add", "sub"];
    const res = {
      ...common,
      grade: Number(cfg.grade ?? 3),
      count: Number(cfg.count ?? 30),
      operations: ops,
      number_range: Number(cfg.number_range ?? 100),
      carry_borrow_mode: cfg.carry_borrow_mode || "any",
      presentation,
      with_remainder: Boolean(cfg.with_remainder),
      columns: Number(cfg.columns ?? defaultCols),
    };
    if (cfg.term !== undefined && cfg.term !== null && Number(cfg.term) !== 0) {
      res.term = Number(cfg.term);
    }
    return res;
  }

  // mode === "wrong_book"
  const rawGrade = cfg.grade;
  const grade =
    rawGrade === undefined || rawGrade === null || rawGrade === "" || rawGrade === "all" || Number(rawGrade) === 0
      ? null
      : Number(rawGrade);
  const rawSubject = cfg.subject;
  const subject =
    rawSubject === undefined || rawSubject === null || rawSubject === "" || rawSubject === "all"
      ? null
      : String(rawSubject);

  const payload = {
    ...common,
    grade,
    subject,
    count: Number(cfg.count ?? cfg.limit ?? 30),
    columns: Number(cfg.columns ?? 1),
  };
  if (Array.isArray(cfg.wrong_ids) && cfg.wrong_ids.length > 0) {
    payload.wrong_ids = cfg.wrong_ids.map((id) => Number(id));
  }
  return payload;
}

const PAPER_GRADE_LABELS = Object.freeze({
  1: "一年级",
  2: "二年级",
  3: "三年级",
  4: "四年级",
  5: "五年级",
  6: "六年级",
});

export const GRADE_TERM_OPTIONS = Object.freeze([
  { grade: 1, term: 1, key: "1-1", label: "一年级上" },
  { grade: 1, term: 2, key: "1-2", label: "一年级下" },
  { grade: 2, term: 1, key: "2-1", label: "二年级上" },
  { grade: 2, term: 2, key: "2-2", label: "二年级下" },
  { grade: 3, term: 1, key: "3-1", label: "三年级上" },
  { grade: 3, term: 2, key: "3-2", label: "三年级下" },
  { grade: 4, term: 1, key: "4-1", label: "四年级上" },
  { grade: 4, term: 2, key: "4-2", label: "四年级下" },
  { grade: 5, term: 1, key: "5-1", label: "五年级上" },
  { grade: 5, term: 2, key: "5-2", label: "五年级下" },
  { grade: 6, term: 1, key: "6-1", label: "六年级上" },
  { grade: 6, term: 2, key: "6-2", label: "六年级下" },
]);

export function formatGradeLabel(grade, term = 0) {
  const numericGrade = Number(grade);
  const base = PAPER_GRADE_LABELS[numericGrade] || `${grade}年级`;
  const termNum = Number(term || 0);
  if (termNum === 1) return `${base}上`;
  if (termNum === 2) return `${base}下`;
  return base;
}

const PAPER_SUBJECT_LABELS = Object.freeze({
  all: "全科综合",
  chinese: "语文",
  math: "数学",
  english: "英语",
  science: "科学",
  morality: "道德与法治",
});

export const ARITHMETIC_SECTION_TITLES = Object.freeze({
  horizontal: "一、口算与计算专练",
  vertical: "一、竖式计算专练",
  step_by_step: "一、脱式计算专练",
});

export const ARITHMETIC_PRESENTATION_LABELS = Object.freeze({
  horizontal: "横式口算",
  vertical: "竖式计算",
  step_by_step: "脱式分步",
});

const ARITHMETIC_TITLE_KINDS = Object.freeze({
  horizontal: "口算与计算",
  vertical: "竖式计算",
  step_by_step: "脱式计算",
});

/**
 * Compute responsive scale and wrapper dimensions for the A4 preview iframe.
 * @param {number} availableWidth
 * @param {number} [naturalWidth]
 * @param {number} [naturalHeight]
 * @returns {{ scale: number, width: number, height: number }}
 */
export function computeA4PreviewLayout(
  availableWidth,
  naturalWidth = 824,
  naturalHeight = 1160,
) {
  const safeNatW = Number.isFinite(Number(naturalWidth)) && Number(naturalWidth) > 0
    ? Number(naturalWidth)
    : 824;
  const safeNatH = Number.isFinite(Number(naturalHeight)) && Number(naturalHeight) > 0
    ? Number(naturalHeight)
    : 1160;
  const avail = Number(availableWidth);
  if (!Number.isFinite(avail) || avail <= 0) {
    return { scale: 1, width: Math.round(safeNatW), height: Math.round(safeNatH) };
  }
  const scale = Math.min(1, Math.max(0.25, avail / safeNatW));
  return {
    scale,
    width: Math.round(safeNatW * scale),
    height: Math.round(safeNatH * scale),
  };
}

/**
 * Build a clean default Chinese title matching backend/paper.py conventions.
 * @param {Record<string, any>} [config]
 * @returns {string}
 */
export function buildDefaultPaperTitle(config = {}) {
  const cfg = config && typeof config === "object" ? config : {};
  const mode = typeof cfg.mode === "string" && cfg.mode ? cfg.mode : "subject";
  const rawGrade = cfg.grade;
  const numericGrade = Number(rawGrade);
  const termNum = Number(cfg.term || 0);
  const baseGradeLabel = PAPER_GRADE_LABELS[numericGrade] || "三年级";
  const gradeLabel = termNum === 1 ? `${baseGradeLabel}上` : termNum === 2 ? `${baseGradeLabel}下` : baseGradeLabel;

  if (mode === "wrong_book") {
    const isAllGrade =
      rawGrade === undefined ||
      rawGrade === null ||
      rawGrade === "" ||
      rawGrade === "all" ||
      numericGrade === 0;
    const wbGradeLabel = isAllGrade ? "全部年级" : (PAPER_GRADE_LABELS[numericGrade] || "全部年级");
    const rawSubject = cfg.subject;
    const wbSubjLabel =
      !rawSubject || rawSubject === "all"
        ? "全部学科"
        : (PAPER_SUBJECT_LABELS[rawSubject] || String(rawSubject));
    return `错题本专项重练卷（${wbGradeLabel} · ${wbSubjLabel}）`;
  }

  if (mode === "arithmetic") {
    const pres = ARITHMETIC_TITLE_KINDS[cfg.presentation] ? cfg.presentation : "horizontal";
    return `${gradeLabel}数学${ARITHMETIC_TITLE_KINDS[pres]}专练卷`;
  }

  const subjKey = typeof cfg.subject === "string" && cfg.subject ? cfg.subject : "all";
  const subjLabel = PAPER_SUBJECT_LABELS[subjKey] || String(subjKey);
  if (mode === "textbook") {
    return `${gradeLabel}${subjLabel}人教版课本巩固练习卷`;
  }
  return subjKey === "all" ? `${gradeLabel}全科综合练习卷` : `${gradeLabel}${subjLabel}综合练习卷`;
}

/**
 * Sync arithmetic presentation labels into an existing PaperDocument in place.
 * @param {Record<string, any> | null | undefined} paper
 * @param {string} presentation
 * @param {string} [customTitle]
 * @returns {string} updated default title for arithmetic mode
 */
export function syncArithmeticPresentationPaper(paper, presentation, customTitle = "") {
  const pres = ARITHMETIC_PRESENTATION_LABELS[presentation] ? presentation : "horizontal";
  const defaultTitle = buildDefaultPaperTitle({
    mode: "arithmetic",
    grade: paper?.grade ?? 3,
    term: paper?.term ?? 0,
    subject: "math",
    presentation: pres,
  });
  if (!paper || typeof paper !== "object" || paper.mode !== "arithmetic") {
    return defaultTitle;
  }

  paper.presentation = pres;
  if (Array.isArray(paper.sections)) {
    for (const sec of paper.sections) {
      if (sec && sec.layout === "arithmetic_grid") {
        sec.presentation = pres;
        sec.title = ARITHMETIC_SECTION_TITLES[pres];
      }
    }
  }

  const nextLabel = ARITHMETIC_PRESENTATION_LABELS[pres];
  if (typeof paper.subtitle === "string" && paper.subtitle.trim()) {
    const labelPattern = /横式口算|竖式计算|脱式分步/;
    if (labelPattern.test(paper.subtitle)) {
      paper.subtitle = paper.subtitle.replace(labelPattern, nextLabel);
    } else {
      paper.subtitle = `${paper.subtitle.trim()} · ${nextLabel}`;
    }
  }

  if (!String(customTitle || "").trim()) {
    paper.title = defaultTitle;
  }
  return defaultTitle;
}

/**
 * Sanitize a paper title into a safe Windows/macOS/Linux PDF filename ending with ".pdf".
 * @param {string | null | undefined} title
 * @returns {string}
 */
export function sanitizePdfFilename(title) {
  if (typeof title !== "string") {
    return "primary-quiz-paper.pdf";
  }
  let cleaned = title.replace(/[\x00-\x1f\x7f\\/:*?"<>|]+/g, "").trim();
  cleaned = cleaned.replace(/\.pdf$/i, "").trim();
  cleaned = cleaned.replace(/^[.\s]+|[.\s]+$/g, "");
  if (!cleaned) {
    cleaned = "primary-quiz-paper";
  }
  return `${cleaned}.pdf`;
}

/**
 * Trigger a browser download for a Blob using a temporary Object URL and revoke it cleanly.
 * @param {Blob} blob
 * @param {string} filename
 */
export function triggerBrowserDownload(blob, filename) {
  if (!blob || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    throw new Error("当前环境不支持文件下载。");
  }
  const safeName = sanitizePdfFilename(filename);
  const objectUrl = URL.createObjectURL(blob);
  const link = el("a", {
    href: objectUrl,
    download: safeName,
    style: { display: "none" },
  });
  try {
    const parent = document.body || document.documentElement;
    if (parent && typeof parent.appendChild === "function") {
      parent.appendChild(link);
      link.click();
      if (typeof link.remove === "function") {
        link.remove();
      } else {
        parent.removeChild(link);
      }
    } else {
      link.click();
    }
  } finally {
    if (typeof URL.revokeObjectURL === "function") {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // Ignore revoke errors in constrained environments.
      }
    }
  }
}

/**
 * Pick an encouraging Chinese praise message based on current streak & olympiad flag.
 * @param {number} streak
 * @param {boolean} isOlympiad
 * @returns {string}
 */
export function pickPraiseMessage(streak = 1, isOlympiad = false) {
  const safeStreak = Number.isFinite(Number(streak)) ? Math.max(0, Math.floor(Number(streak))) : 1;

  if (safeStreak >= 5) {
    const pool = [
      `太厉害了！连对 ${safeStreak} 题，你是闪闪发光的小冠军！`,
      `哇塞！${safeStreak} 连对超神啦，小脑袋转得飞快！`,
      `连对 ${safeStreak} 题！小柴犬给你戴上金牌小皇冠！`,
    ];
    return pool[safeStreak % pool.length];
  }

  if (safeStreak >= 3) {
    const pool = [
      `太棒了！已经连对 ${safeStreak} 题，额外收获连对加星！`,
      `好厉害！${safeStreak} 连对达成，继续保持这股冲劲！`,
      `连对 ${safeStreak} 题啦！思路又快又稳，超级棒！`,
    ];
    return pool[safeStreak % pool.length];
  }

  if (isOlympiad) {
    const pool = [
      "奥数思维大挑战成功！你的思路太聪明啦！",
      "哇！奥数难题都被你攻克了，逻辑思维超棒！",
      "奥数小英雄就是你！动脑筋直接收获 2 颗星星！",
    ];
    return pool[safeStreak % pool.length];
  }

  if (safeStreak === 2) {
    return "再接再厉！已经连对 2 题啦，再对 1 题就有连对加星哦！";
  }

  const normalPool = [
    "答对啦！真棒，继续加油！",
    "好聪明！一下子就找到正确答案啦！",
    "完全正确！知识又稳稳装进小脑袋里啦！",
    "太赞了！认真读题的小朋友最厉害！",
  ];
  return normalPool[Math.floor(Math.random() * normalPool.length)];
}

/**
 * Format ISO timestamp into a clean human-friendly string.
 * @param {string | null | undefined} isoStr
 * @returns {string}
 */
export function formatDateTime(isoStr) {
  if (!isoStr || typeof isoStr !== "string") {
    return "暂无记录";
  }
  const match = isoStr.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  if (match) {
    return `${match[1]} ${match[2]}`;
  }
  return isoStr.slice(0, 16).replace("T", " ");
}

export const AUTO_ADVANCE_DELAY_MS = 650;

/**
 * Determine auto-advance delay after grading an answer.
 * Correct answers advance automatically after a short celebration;
 * wrong answers stay paused so the student can read the explanation.
 * @param {{ is_correct?: boolean } | null | undefined} res
 * @returns {number}
 */
export function getAutoAdvanceDelayMs(res) {
  return res && res.is_correct === true ? AUTO_ADVANCE_DELAY_MS : 0;
}

/**
 * Format elapsed seconds into a child-friendly Chinese duration string.
 * @param {number | null | undefined} seconds
 * @returns {string}
 */
export function formatDuration(seconds) {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) {
    return "--";
  }
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) {
    return `${total}秒`;
  }
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${hours}小时${String(mins).padStart(2, "0")}分${String(secs).padStart(2, "0")}秒`;
  }
  return `${mins}分${String(secs).padStart(2, "0")}秒`;
}

/**
 * Format elapsed seconds into a compact mm:ss (or hh:mm:ss) live timer.
 * @param {number | null | undefined} seconds
 * @returns {string}
 */
export function formatClockTimer(seconds) {
  const total =
    typeof seconds === "number" && Number.isFinite(seconds)
      ? Math.max(0, Math.floor(seconds))
      : 0;
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const UNSAFE_DOM_PROP_KEYS = new Set([
  "innerhtml",
  "outerhtml",
  "insertadjacenthtml",
  "srcdoc",
]);

/**
 * Validate whether a DOM property/attribute key is safe for el().
 * Blocks HTML-injection sinks and raw inline event handler keys.
 * @param {string} key
 * @returns {boolean}
 */
export function isSafeDomPropKey(key) {
  if (typeof key !== "string" || key.length === 0) {
    return false;
  }
  const lower = key.trim().toLowerCase();
  if (UNSAFE_DOM_PROP_KEYS.has(lower)) {
    return false;
  }
  if (lower.startsWith("on")) {
    return false;
  }
  return true;
}

/**
 * Safe DOM element helper. Always sets text via textContent to prevent XSS.
 */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  if (attrs && typeof attrs === "object") {
    for (const [key, val] of Object.entries(attrs)) {
      if (key.toLowerCase().startsWith("on")) {
        if (val === undefined || val === null || val === false) {
          continue;
        }
        if (typeof val === "function") {
          node.addEventListener(key.slice(2).toLowerCase(), val);
          continue;
        }
        throw new Error(`Unsafe inline event attribute is not allowed: ${key}`);
      }
      if (!isSafeDomPropKey(key)) {
        throw new Error(`Unsafe DOM property key is not allowed: ${key}`);
      }
      if (val === undefined || val === null || val === false) {
        continue;
      }
      if (key === "className") {
        node.className = String(val);
      } else if (key === "text") {
        node.textContent = String(val);
      } else if (key === "dataset" && typeof val === "object") {
        for (const [dKey, dVal] of Object.entries(val)) {
          if (dVal !== undefined && dVal !== null) {
            node.dataset[dKey] = String(dVal);
          }
        }
      } else if (key === "style" && typeof val === "object") {
        Object.assign(node.style, val);
      } else if (val === true) {
        node.setAttribute(key, "");
      } else if (key in node && key !== "list") {
        node[key] = val;
      } else {
        node.setAttribute(key, String(val));
      }
    }
  }

  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === undefined || child === null || child === false) {
      continue;
    }
    if (typeof child === "string" || typeof child === "number") {
      node.appendChild(document.createTextNode(String(child)));
    } else {
      node.appendChild(child);
    }
  }
  return node;
}

export function clearChildren(node) {
  if (!node) return;
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

/**
 * Detect WeChat (MicroMessenger) in-app WebView where window.print() is typically blocked.
 * @param {string} [ua]
 * @returns {boolean}
 */
export function isWeChatBrowser(ua = typeof navigator !== "undefined" ? navigator.userAgent : "") {
  return /MicroMessenger/i.test(String(ua || ""));
}

/**
 * Show or hide an inline feedback banner using safe textContent rendering.
 * @param {HTMLElement | null | undefined} banner
 * @param {string | null | undefined} message
 */
export function setBannerMessage(banner, message) {
  if (!banner) return;
  clearChildren(banner);
  if (!message) {
    banner.classList.add("is-hidden");
    return;
  }
  banner.appendChild(el("p", { text: String(message) }));
  banner.classList.remove("is-hidden");
}

/**
 * Build a clock visual figure with immediate fallback draw and lazy PNG dial upgrade.
 * @param {{ type?: string, hour?: number, minute?: number } | null | undefined} visual
 * @param {number} [sizePx]
 * @param {{ compact?: boolean, caption?: string }} [options]
 * @returns {HTMLElement | null}
 */
export function createClockFigure(
  visual,
  sizePx = 240,
  { compact = false, caption = "" } = {},
) {
  if (!visual || visual.type !== "clock") {
    return null;
  }
  const clockWrap = el("div", {
    className: compact ? "clock-visual-wrap clock-visual-sm" : "clock-visual-wrap",
  });
  const canvas = el("canvas", {
    className: "clock-canvas",
    width: sizePx,
    height: sizePx,
  });
  clockWrap.appendChild(canvas);
  if (caption) {
    clockWrap.appendChild(el("p", { className: "clock-caption", text: caption }));
  }

  renderClockCanvas(canvas, visual.hour, visual.minute, null);
  loadClockDialImage().then((dialImg) => {
    if (dialImg && canvas.isConnected) {
      renderClockCanvas(canvas, visual.hour, visual.minute, dialImg);
    }
  });
  return clockWrap;
}

/**
 * Trigger a one-shot CSS pop animation on an element, replaying cleanly on repeated calls.
 * @param {HTMLElement | null | undefined} node
 * @param {string} [className]
 */
export function triggerPopAnimation(node, className = "is-popping") {
  if (!node || !node.classList) return;
  node.classList.remove(className);
  // Force reflow so consecutive score increments replay keyframes immediately.
  void node.offsetWidth;
  node.classList.add(className);
}

let cachedDialPromise = null;
let cachedWebpSupport = null;

/**
 * 检测当前浏览器是否支持解码 WebP（结果会被缓存）。Node/无 DOM 环境返回 false。
 * @returns {boolean}
 */
export function supportsWebp() {
  if (cachedWebpSupport !== null) return cachedWebpSupport;
  try {
    if (typeof document === "undefined") {
      cachedWebpSupport = false;
      return cachedWebpSupport;
    }
    const canvas = document.createElement("canvas");
    if (!canvas || typeof canvas.toDataURL !== "function") {
      cachedWebpSupport = false;
      return cachedWebpSupport;
    }
    cachedWebpSupport = canvas.toDataURL("image/webp").indexOf("data:image/webp") === 0;
  } catch {
    cachedWebpSupport = false;
  }
  return cachedWebpSupport;
}

/**
 * 把 `/assets/xxx.png` 解析成实际可用的资源地址：支持 WebP 时走同名 `.webp`，否则保留 PNG 回退。
 * @param {string} pngPath
 * @returns {string}
 */
export function resolveAssetUrl(pngPath) {
  if (!supportsWebp() || typeof pngPath !== "string") return pngPath;
  return pngPath.replace(/\.png$/i, ".webp");
}


/**
 * Lazily load and cache /assets/clock-dial.png for canvas rendering.
 * @returns {Promise<HTMLImageElement | null>}
 */
export function loadClockDialImage() {
  if (typeof Image === "undefined") {
    return Promise.resolve(null);
  }
  if (!cachedDialPromise) {
    cachedDialPromise = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = resolveAssetUrl("./assets/clock-dial.png");
    });
  }
  return cachedDialPromise;
}

/**
 * Draw an analog clock dial and hour/minute hands onto a canvas.
 * Center is strictly (canvas.width / 2, canvas.height / 2) to align with clock-dial.png (512, 512).
 * @param {HTMLCanvasElement} canvas
 * @param {number} hour
 * @param {number} minute
 * @param {HTMLImageElement | null} [dialImg]
 */
export function renderClockCanvas(canvas, hour, minute, dialImg = null) {
  if (!canvas || typeof canvas.getContext !== "function") {
    return;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return;
  }

  const width = canvas.width || 240;
  const height = canvas.height || 240;
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) / 2;

  ctx.clearRect(0, 0, width, height);

  if (dialImg && dialImg.complete && dialImg.naturalWidth > 0) {
    ctx.drawImage(dialImg, 0, 0, width, height);
  } else {
    drawFallbackClockDial(ctx, cx, cy, radius);
  }

  const { hourDeg, minuteDeg } = calculateClockAngles(hour, minute);
  const hourRad = ((hourDeg - 90) * Math.PI) / 180;
  const minuteRad = ((minuteDeg - 90) * Math.PI) / 180;

  ctx.save();
  ctx.lineCap = "round";
  ctx.shadowColor = "rgba(47, 62, 92, 0.22)";
  ctx.shadowBlur = Math.max(2, radius * 0.03);
  ctx.shadowOffsetY = 2;

  // Minute hand: slender & longer sky-blue
  const minuteLen = radius * 0.56;
  const minuteTail = radius * 0.1;
  ctx.strokeStyle = "#2E86DE";
  ctx.lineWidth = Math.max(4, radius * 0.044);
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(minuteRad) * minuteTail, cy - Math.sin(minuteRad) * minuteTail);
  ctx.lineTo(cx + Math.cos(minuteRad) * minuteLen, cy + Math.sin(minuteRad) * minuteLen);
  ctx.stroke();

  // Hour hand: thick & shorter coral-orange
  const hourLen = radius * 0.38;
  const hourTail = radius * 0.08;
  ctx.strokeStyle = "#FF6B57";
  ctx.lineWidth = Math.max(6, radius * 0.072);
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(hourRad) * hourTail, cy - Math.sin(hourRad) * hourTail);
  ctx.lineTo(cx + Math.cos(hourRad) * hourLen, cy + Math.sin(hourRad) * hourLen);
  ctx.stroke();

  // Center decorative cap button
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#FFD166";
  ctx.strokeStyle = "#2F3E5C";
  ctx.lineWidth = Math.max(2.5, radius * 0.025);
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(6, radius * 0.068), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawFallbackClockDial(ctx, cx, cy, radius) {
  ctx.save();
  ctx.fillStyle = "#FFFDF7";
  ctx.strokeStyle = "#FFB563";
  ctx.lineWidth = Math.max(6, radius * 0.07);
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.88, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#2F3E5C";
  ctx.font = `700 ${Math.round(radius * 0.15)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let n = 1; n <= 12; n += 1) {
    const angle = ((n * 30 - 90) * Math.PI) / 180;
    const nr = radius * 0.7;
    ctx.fillText(String(n), cx + Math.cos(angle) * nr, cy + Math.sin(angle) * nr);
  }
  ctx.restore();
}

export const PINYIN_STORAGE_KEY = "primary_quiz_pinyin_enabled";

const pinyinSubscribers = new Set();
let memoryPinyinEnabled = false;

export function isPinyinEnabled() {
  try {
    const raw = globalThis.localStorage?.getItem?.(PINYIN_STORAGE_KEY);
    if (raw === "true") {
      memoryPinyinEnabled = true;
      return true;
    }
    if (raw === "false") {
      memoryPinyinEnabled = false;
      return false;
    }
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
  return memoryPinyinEnabled;
}

export function setPinyinEnabled(enabled) {
  const next = Boolean(enabled);
  memoryPinyinEnabled = next;
  try {
    globalThis.localStorage?.setItem?.(PINYIN_STORAGE_KEY, next ? "true" : "false");
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
  for (const listener of [...pinyinSubscribers]) {
    try {
      listener(next);
    } catch {
      // Keep notifying remaining listeners.
    }
  }
  return next;
}

export function subscribePinyinChange(listener) {
  if (typeof listener !== "function") {
    return () => {};
  }
  pinyinSubscribers.add(listener);
  return () => {
    pinyinSubscribers.delete(listener);
  };
}

export function renderRubyContent(container, segments, fallbackText = "") {
  if (!container) return;
  clearChildren(container);

  if (!Array.isArray(segments) || segments.length === 0) {
    container.classList?.remove?.("has-pinyin");
    container.textContent = fallbackText ?? "";
    return;
  }

  container.textContent = "";
  container.classList?.add?.("has-pinyin");
  for (const entry of segments) {
    if (!Array.isArray(entry) || entry.length === 0) continue;
    const text = entry[0] == null ? "" : String(entry[0]);
    const pinyin = entry[1] ? String(entry[1]) : "";
    if (!text) continue;
    if (pinyin) {
      container.appendChild(
        el("ruby", {}, [
          el("rb", { text }),
          el("rt", { text: pinyin }),
        ]),
      );
    } else {
      container.appendChild(el("span", { text }));
    }
  }
}
