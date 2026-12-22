/**
 * Pure-JS A4 paper document builder, validator, clock SVG renderer, and HTML renderer.
 * Direct parity port of backend/paper.py.
 */

import { isPinyinExemptQuestion } from "./pinyin_js.js?v=cf07de11a5";
import {
  SUBJECTS,
  copyQuestion,
  validateQuestion,
} from "./quiz_engine_js.js?v=cf07de11a5";
import {
  VALID_PRESENTATIONS,
  generateArithmeticDrills,
  getGradeArithmeticPreset,
} from "./arithmetic_drill_js.js?v=cf07de11a5";

export const VALID_PAPER_MODES = ["subject", "textbook", "arithmetic", "wrong_book"];
export const VALID_SECTION_LAYOUTS = ["standard", "arithmetic_grid"];
export const MAX_WRONG_BOOK_EXPORT = 100;

export const SUBJECT_LABELS = {
  all: "全科综合",
  chinese: "语文",
  math: "数学",
  english: "英语",
  science: "科学",
  morality: "道德与法治",
};

export const DIFFICULTY_LABELS = {
  basic: "基础巩固",
  advanced: "能力提升",
  mixed: "混合挑战",
  olympiad: "奥数思维",
  retry: "错题重练",
};

export const QUESTION_TYPE_LABELS = {
  single_choice: "选择题",
  true_false: "判断题",
  fill_blank: "填空题",
};

export const GRADE_LABELS = {
  1: "一年级",
  2: "二年级",
  3: "三年级",
  4: "四年级",
  5: "五年级",
  6: "六年级",
};

export const TERM_LABELS = {
  0: "",
  1: "上",
  2: "下",
};

export function formatGradeLabel(grade, term = 0) {
  const base = GRADE_LABELS[grade] || `${grade}年级`;
  const suffix = TERM_LABELS[term] || "";
  return `${base}${suffix}`;
}

function resolveTerm(rawVal) {
  if (rawVal === undefined || rawVal === null) return 0;
  if (!isStrictInt(rawVal) || (rawVal !== 0 && rawVal !== 1 && rawVal !== 2)) {
    throw new Error(`学期 term 必须是 0、1 或 2，收到：${rawVal}`);
  }
  return rawVal;
}

const CN_SECTION_NUMS = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
const BLANK_PLACEHOLDER_RE = /(?:（\s*）|\(\s*\)|_{3,})/;
const TRAILING_ARITH_BLANK_RE = /\s*=\s*(?:（\s*）|\(\s*\))(?:\s*……\s*(?:（\s*）|\(\s*\)))?\s*$/;

function isStrictInt(value) {
  return typeof value === "number" && Number.isInteger(value) && Number.isFinite(value);
}

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
}

function cnSectionPrefix(index) {
  return index >= 0 && index < CN_SECTION_NUMS.length ? CN_SECTION_NUMS[index] : String(index + 1);
}

export function renderClockSvg(hour, minute, size = 128) {
  if (!isStrictInt(hour) || hour < 1 || hour > 12) {
    throw new Error("时钟小时必须是 1 到 12 的整数");
  }
  if (!isStrictInt(minute) || minute < 0 || minute > 59) {
    throw new Error("时钟分钟必须是 0 到 59 的整数");
  }
  if (!isStrictInt(size) || size <= 0) {
    throw new Error("时钟尺寸必须是正整数");
  }

  const normHour = ((hour % 12) + 12) % 12;
  const normMin = ((minute % 60) + 60) % 60;
  const hourDeg = (normHour * 30 + normMin * 0.5) % 360;
  const minuteDeg = (normMin * 6) % 360;

  const cx = 64.0;
  const cy = 64.0;

  const ticks = [];
  for (let n = 0; n < 12; n += 1) {
    const rad = ((n * 30 - 90) * Math.PI) / 180;
    const isMajor = n % 3 === 0;
    const rInner = isMajor ? 46.5 : 49.5;
    const rOuter = 53.5;
    const x1 = (cx + Math.cos(rad) * rInner).toFixed(2);
    const y1 = (cy + Math.sin(rad) * rInner).toFixed(2);
    const x2 = (cx + Math.cos(rad) * rOuter).toFixed(2);
    const y2 = (cy + Math.sin(rad) * rOuter).toFixed(2);
    const strokeW = isMajor ? "2.2" : "1.2";
    const strokeCol = isMajor ? "#334155" : "#94A3B8";
    ticks.push(
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${strokeCol}" stroke-width="${strokeW}" stroke-linecap="round"/>`
    );
  }

  const labels = [];
  for (const [numeral, deg] of [
    [12, 0],
    [3, 90],
    [6, 180],
    [9, 270],
  ]) {
    const rad = ((deg - 90) * Math.PI) / 180;
    const tx = (cx + Math.cos(rad) * 37.0).toFixed(2);
    const ty = (cy + Math.sin(rad) * 37.0).toFixed(2);
    labels.push(
      `<text x="${tx}" y="${ty}" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="700" fill="#1E293B">${numeral}</text>`
    );
  }

  const minRad = ((minuteDeg - 90) * Math.PI) / 180;
  const minX1 = (cx - Math.cos(minRad) * 6.5).toFixed(2);
  const minY1 = (cy - Math.sin(minRad) * 6.5).toFixed(2);
  const minX2 = (cx + Math.cos(minRad) * 37.0).toFixed(2);
  const minY2 = (cy + Math.sin(minRad) * 37.0).toFixed(2);

  const hrRad = ((hourDeg - 90) * Math.PI) / 180;
  const hrX1 = (cx - Math.cos(hrRad) * 5.0).toFixed(2);
  const hrY1 = (cy - Math.sin(hrRad) * 5.0).toFixed(2);
  const hrX2 = (cx + Math.cos(hrRad) * 25.0).toFixed(2);
  const hrY2 = (cy + Math.sin(hrRad) * 25.0).toFixed(2);

  const aria = escapeHtml(`钟表 ${hour}时${String(minute).padStart(2, "0")}分`);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" ` +
    `viewBox="0 0 128 128" class="clock-svg" role="img" aria-label="${aria}">` +
    '<circle cx="64" cy="64" r="57" fill="#FFFDF7" stroke="#334155" stroke-width="2.6"/>' +
    '<circle cx="64" cy="64" r="53.5" fill="none" stroke="#E2E8F0" stroke-width="0.8"/>' +
    ticks.join("") +
    labels.join("") +
    `<line data-hand="minute" x1="${minX1}" y1="${minY1}" x2="${minX2}" y2="${minY2}" stroke="#2E86DE" stroke-width="3.2" stroke-linecap="round"/>` +
    `<line data-hand="hour" x1="${hrX1}" y1="${hrY1}" x2="${hrX2}" y2="${hrY2}" stroke="#FF6B57" stroke-width="4.8" stroke-linecap="round"/>` +
    '<circle cx="64" cy="64" r="4.2" fill="#FFD166" stroke="#2F3E5C" stroke-width="1.6"/>' +
    "</svg>"
  );
}

function groupStandardSections(questions, { columns, presentation }) {
  const buckets = { single_choice: [], true_false: [], fill_blank: [] };
  for (const q of questions) {
    buckets[q.question_type].push(q);
  }
  const sections = [];
  let secIdx = 0;
  for (const qtype of ["single_choice", "true_false", "fill_blank"]) {
    const items = buckets[qtype];
    if (items.length === 0) continue;
    sections.push({
      title: `${cnSectionPrefix(secIdx)}、${QUESTION_TYPE_LABELS[qtype]}`,
      layout: "standard",
      columns,
      presentation,
      questions: items,
    });
    secIdx += 1;
  }
  return sections;
}

function resolveBoolOption(config, key, fallback) {
  if (!(key in config) || config[key] === null || config[key] === undefined) return fallback;
  if (typeof config[key] !== "boolean") {
    throw new Error(`字段 ${key} 必须是布尔值`);
  }
  return config[key];
}

function resolveColumns(rawCols, fallback) {
  if (rawCols === null || rawCols === undefined) return fallback;
  if (!isStrictInt(rawCols) || rawCols < 1 || rawCols > 4) {
    throw new Error(`分栏数 columns 必须是 1 到 4 的整数，收到：${rawCols}`);
  }
  return rawCols;
}

function resolvePresentation(rawPres, fallback) {
  if (rawPres === null || rawPres === undefined) return fallback;
  if (typeof rawPres !== "string" || !VALID_PRESENTATIONS.includes(rawPres)) {
    throw new Error(`排版方式 presentation 无效：${rawPres}`);
  }
  return rawPres;
}

function resolveOptionalText(config, key, fallback) {
  if (!(key in config) || config[key] === null || config[key] === undefined) return fallback;
  if (typeof config[key] !== "string") {
    throw new Error(`字段 ${key} 必须是字符串`);
  }
  const stripped = config[key].trim();
  return stripped || fallback;
}

export function validatePaperDocument(paper) {
  if (!paper || typeof paper !== "object" || Array.isArray(paper)) {
    throw new Error("试卷文档必须是字典对象");
  }
  if (typeof paper.title !== "string" || paper.title.trim() === "") {
    throw new Error("试卷标题 title 必须是非空字符串");
  }
  let subtitle = "";
  if (paper.subtitle !== undefined && paper.subtitle !== null) {
    if (typeof paper.subtitle !== "string") {
      throw new Error("试卷副标题 subtitle 必须是字符串");
    }
    subtitle = paper.subtitle.trim();
  }
  const rawMode = paper.mode ?? "subject";
  if (typeof rawMode !== "string" || !VALID_PAPER_MODES.includes(rawMode)) {
    throw new Error(`试卷模式 mode 无效：${rawMode}`);
  }
  let grade = null;
  if (paper.grade !== null && paper.grade !== undefined) {
    if (!isStrictInt(paper.grade) || paper.grade < 0 || paper.grade > 6) {
      throw new Error(`年级 grade 无效：${paper.grade}`);
    }
    grade = paper.grade;
  }
  const term = resolveTerm(paper.term);
  const rawSubject = paper.subject ?? "all";
  if (typeof rawSubject !== "string" || (rawSubject !== "all" && !SUBJECTS.includes(rawSubject))) {
    throw new Error(`学科 subject 无效：${rawSubject}`);
  }
  const docColumns = resolveColumns(paper.columns, 1);
  const docPresentation = resolvePresentation(paper.presentation, "horizontal");
  const includeAnswers = resolveBoolOption(paper, "include_answers", true);
  const includeExplanations = resolveBoolOption(paper, "include_explanations", true);
  const showStudentHeader = resolveBoolOption(paper, "show_student_header", true);
  const showPinyin = resolveBoolOption(paper, "show_pinyin", false);
  const rawWarnings = paper.warnings ?? [];
  if (!Array.isArray(rawWarnings) || !rawWarnings.every((w) => typeof w === "string")) {
    throw new Error("字段 warnings 必须是字符串列表");
  }
  if (!Array.isArray(paper.sections) || paper.sections.length === 0) {
    throw new Error("试卷 sections 必须是非空列表");
  }

  const normalizedSections = paper.sections.map((rawSec, i) => {
    const idx = i + 1;
    if (!rawSec || typeof rawSec !== "object" || Array.isArray(rawSec)) {
      throw new Error(`第 ${idx} 个分区必须是字典对象`);
    }
    if (typeof rawSec.title !== "string" || rawSec.title.trim() === "") {
      throw new Error(`第 ${idx} 个分区标题不能为空`);
    }
    const layout = rawSec.layout ?? "standard";
    if (typeof layout !== "string" || !VALID_SECTION_LAYOUTS.includes(layout)) {
      throw new Error(`第 ${idx} 个分区的 layout 无效：${layout}`);
    }
    const secColumns = resolveColumns(rawSec.columns, docColumns);
    const secPresentation = resolvePresentation(rawSec.presentation, docPresentation);
    if (!Array.isArray(rawSec.questions) || rawSec.questions.length === 0) {
      throw new Error(`第 ${idx} 个分区的题目列表不能为空`);
    }
    return {
      title: rawSec.title.trim(),
      layout,
      columns: secColumns,
      presentation: secPresentation,
      questions: rawSec.questions.map((q) => validateQuestion(copyQuestion(q))),
    };
  });

  return {
    title: paper.title.trim(),
    subtitle,
    mode: rawMode,
    grade,
    term,
    subject: rawSubject,
    columns: docColumns,
    presentation: docPresentation,
    include_answers: includeAnswers,
    include_explanations: includeExplanations,
    show_student_header: showStudentHeader,
    show_pinyin: showPinyin,
    warnings: rawWarnings.slice(),
    sections: normalizedSections,
  };
}

export async function buildPaperDocument(config, { engine = null, repo = null, rng = Math.random } = {}) {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    throw new Error("组卷配置 config 必须是字典对象");
  }
  const mode = config.mode ?? "subject";
  if (typeof mode !== "string" || !VALID_PAPER_MODES.includes(mode)) {
    throw new Error(`组卷模式 mode 必须是 ${VALID_PAPER_MODES.join("/")} 之一`);
  }

  const includeAnswers = resolveBoolOption(config, "include_answers", true);
  const includeExplanations = resolveBoolOption(config, "include_explanations", true);
  const showStudentHeader = resolveBoolOption(config, "show_student_header", true);
  const showPinyin = resolveBoolOption(config, "show_pinyin", false);

  if (mode === "subject" || mode === "textbook") {
    if (!engine) throw new Error("组卷需要提供题库引擎");
    const grade = config.grade ?? 3;
    const term = resolveTerm(config.term);
    const subject = config.subject ?? "all";
    const defaultDiff = mode === "textbook" ? "basic" : "mixed";
    const difficulty = config.difficulty ?? defaultDiff;
    const olympiadRatio = config.olympiad_ratio ?? 0.0;
    const count = config.count ?? 20;

    const questions = await engine.generatePaperQuestions({
      grade,
      term,
      subject,
      difficulty,
      count,
      olympiad_ratio: olympiadRatio,
    });
    const columns = resolveColumns(config.columns, 1);
    const presentation = resolvePresentation(config.presentation, "horizontal");
    const sections = groupStandardSections(questions, { columns, presentation });

    const gradeLabel = formatGradeLabel(grade, term);
    const subjLabel = SUBJECT_LABELS[subject] || subject;
    const diffLabel = DIFFICULTY_LABELS[difficulty] || difficulty;
    let defaultTitle;
    let defaultSubtitle;
    if (mode === "textbook") {
      defaultTitle = `${gradeLabel}${subjLabel}人教版课本巩固练习卷`;
      defaultSubtitle = `人教版同步核心知识巩固 · ${diffLabel} · 共 ${questions.length} 题`;
    } else {
      defaultTitle =
        subject === "all" ? `${gradeLabel}全科综合练习卷` : `${gradeLabel}${subjLabel}综合练习卷`;
      defaultSubtitle = `难度：${diffLabel} · 共 ${questions.length} 题`;
    }

    return validatePaperDocument({
      title: resolveOptionalText(config, "title", defaultTitle),
      subtitle: resolveOptionalText(config, "subtitle", defaultSubtitle),
      mode,
      grade,
      term,
      subject,
      columns,
      presentation,
      include_answers: includeAnswers,
      include_explanations: includeExplanations,
      show_student_header: showStudentHeader,
      show_pinyin: showPinyin,
      warnings: [],
      sections,
    });
  }

  if (mode === "arithmetic") {
    const grade = config.grade ?? 3;
    if (!isStrictInt(grade) || grade < 1 || grade > 6) {
      throw new Error(`年级 grade 必须是 1 到 6 的整数，收到：${grade}`);
    }
    const term = resolveTerm(config.term);
    const preset = getGradeArithmeticPreset(grade, term);
    const count = config.count ?? 30;
    const operations = config.operations ?? preset.operations;
    const numberRange = config.number_range ?? preset.number_range;
    const carryBorrowMode = config.carry_borrow_mode ?? "any";
    const presentation = resolvePresentation(config.presentation, preset.presentation);
    const withRemainder = config.with_remainder ?? preset.with_remainder;

    const drillRes = generateArithmeticDrills({
      grade,
      term,
      count,
      operations,
      number_range: numberRange,
      carry_borrow_mode: carryBorrowMode,
      presentation,
      with_remainder: withRemainder,
      rng,
    });
    const questions = drillRes.questions;
    const defaultCols = presentation === "horizontal" ? 3 : 2;
    const columns = resolveColumns(config.columns, defaultCols);

    const secTitleMap = {
      horizontal: "一、口算与计算专练",
      vertical: "一、竖式计算专练",
      step_by_step: "一、脱式计算专练",
    };
    const presLabelMap = {
      horizontal: "横式口算",
      vertical: "竖式计算",
      step_by_step: "脱式分步",
    };
    const gradeLabel = formatGradeLabel(grade, term);
    const defaultTitle = `${gradeLabel}数学口算与计算专练卷`;
    const defaultSubtitle = `${numberRange} 以内 · ${presLabelMap[presentation]} · 共 ${questions.length} 题`;

    return validatePaperDocument({
      title: resolveOptionalText(config, "title", defaultTitle),
      subtitle: resolveOptionalText(config, "subtitle", defaultSubtitle),
      mode: "arithmetic",
      grade,
      term,
      subject: "math",
      columns,
      presentation,
      include_answers: includeAnswers,
      include_explanations: includeExplanations,
      show_student_header: showStudentHeader,
      show_pinyin: showPinyin,
      warnings: drillRes.warnings.slice(),
      sections: [
        {
          title: secTitleMap[presentation],
          layout: "arithmetic_grid",
          columns,
          presentation,
          questions,
        },
      ],
    });
  }

  // mode === "wrong_book"
  if (!repo) {
    throw new Error("错题本组卷需要提供数据仓库实例");
  }
  const rawGrade = config.grade;
  let wbGrade = null;
  if (rawGrade !== null && rawGrade !== undefined && rawGrade !== "all" && rawGrade !== 0) {
    if (!isStrictInt(rawGrade) || rawGrade < 1 || rawGrade > 6) {
      throw new Error(`年级 grade 必须是 1 到 6 的整数，收到：${rawGrade}`);
    }
    wbGrade = rawGrade;
  }
  const rawSubject = config.subject;
  let wbSubject = null;
  if (rawSubject !== null && rawSubject !== undefined && rawSubject !== "all" && rawSubject !== "") {
    if (typeof rawSubject !== "string" || !SUBJECTS.includes(rawSubject)) {
      throw new Error(`学科 subject 无效：${rawSubject}`);
    }
    wbSubject = rawSubject;
  }

  let targetIds = null;
  if (config.wrong_ids !== undefined && config.wrong_ids !== null) {
    if (!Array.isArray(config.wrong_ids)) throw new Error("wrong_ids 必须是错题 ID 列表");
    if (config.wrong_ids.length > MAX_WRONG_BOOK_EXPORT) {
      throw new Error(`单次最多导出 ${MAX_WRONG_BOOK_EXPORT} 道错题`);
    }
    if (config.wrong_ids.length === 0) throw new Error("暂无可导出的未掌握错题");
    targetIds = new Set();
    for (const wid of config.wrong_ids) {
      if (!isStrictInt(wid) || wid <= 0) throw new Error(`无效的错题 ID：${wid}`);
      targetIds.add(wid);
    }
  }

  const rawLimit = config.count !== undefined ? config.count : config.limit;
  let limit = MAX_WRONG_BOOK_EXPORT;
  if (rawLimit !== null && rawLimit !== undefined) {
    if (!isStrictInt(rawLimit) || rawLimit < 1 || rawLimit > MAX_WRONG_BOOK_EXPORT) {
      throw new Error(`错题导出数量必须是 1 到 ${MAX_WRONG_BOOK_EXPORT} 的整数`);
    }
    limit = rawLimit;
  }

  let entries = repo.getWrongBook({ grade: wbGrade, subject: wbSubject, mastered: 0 });
  if (targetIds !== null) {
    entries = entries.filter((entry) => targetIds.has(entry.id));
  }
  entries = entries.slice(0, limit);
  if (entries.length === 0) {
    throw new Error("暂无可导出的未掌握错题");
  }

  const questions = [];
  const seenQids = new Set();
  for (const entry of entries) {
    const q = validateQuestion(copyQuestion(entry.question));
    let qid = q.id;
    if (seenQids.has(qid)) {
      qid = `${qid}-wb-${entry.id}`;
      while (seenQids.has(qid)) qid = `${qid}-x`;
      q.id = qid;
    }
    seenQids.add(qid);
    questions.push(q);
  }

  const columns = resolveColumns(config.columns, 1);
  const presentation = resolvePresentation(config.presentation, "horizontal");
  const sections = groupStandardSections(questions, { columns, presentation });
  const gradeText = wbGrade !== null ? GRADE_LABELS[wbGrade] : "全部年级";
  const subjText = wbSubject !== null ? SUBJECT_LABELS[wbSubject] : "全部学科";

  return validatePaperDocument({
    title: resolveOptionalText(config, "title", `错题本专项重练卷（${gradeText} · ${subjText}）`),
    subtitle: resolveOptionalText(config, "subtitle", `未掌握错题精选 · 共 ${questions.length} 题`),
    mode: "wrong_book",
    grade: wbGrade !== null ? wbGrade : 0,
    subject: wbSubject !== null ? wbSubject : "all",
    columns,
    presentation,
    include_answers: includeAnswers,
    include_explanations: includeExplanations,
    show_student_header: showStudentHeader,
    show_pinyin: showPinyin,
    warnings: [],
    sections,
  });
}

function renderRubyHtml(text, { showPinyin, exempt, annotator }) {
  if (!showPinyin || exempt || !text || !annotator) {
    return escapeHtml(text);
  }
  const segs = annotator.annotateTextSegments(text);
  return segs
    .map(([segText, py]) => {
      const escSeg = escapeHtml(segText);
      return py !== null ? `<ruby><rb>${escSeg}</rb><rt>${escapeHtml(py)}</rt></ruby>` : escSeg;
    })
    .join("");
}

function splitBlankParts(prompt) {
  const regex = new RegExp(BLANK_PLACEHOLDER_RE.source, "g");
  return String(prompt).split(regex);
}

function renderFillPromptHtml(prompt, opts) {
  const parts = splitBlankParts(prompt);
  if (parts.length === 1) {
    return `${renderRubyHtml(prompt, opts)} <span class="fill-blank-line"></span>`;
  }
  return parts
    .map((part, idx) =>
      idx < parts.length - 1
        ? `${renderRubyHtml(part, opts)}<span class="fill-blank-line"></span>`
        : renderRubyHtml(part, opts)
    )
    .join("");
}

function renderArithPromptHtml(prompt, presentation, opts) {
  if (presentation === "horizontal") {
    const parts = splitBlankParts(prompt);
    if (parts.length === 1) return renderRubyHtml(prompt, opts);
    return parts
      .map((part, idx) =>
        idx < parts.length - 1
          ? `${renderRubyHtml(part, opts)}<span class="arith-blank">（　　）</span>`
          : renderRubyHtml(part, opts)
      )
      .join("");
  }
  const cleaned = String(prompt).replace(TRAILING_ARITH_BLANK_RE, " =");
  return renderRubyHtml(cleaned, opts);
}

function formatAnswerKeyEntry(q, opts) {
  const ans = q.answer;
  const ansHtml = renderRubyHtml(ans, opts);
  if (q.question_type === "single_choice") {
    const idx = q.options.indexOf(ans);
    if (idx < 0) return ansHtml;
    const letter = String.fromCharCode(65 + idx);
    return ans.length <= 14 ? `${letter}（${ansHtml}）` : letter;
  }
  return ansHtml;
}

function formatFullAnswer(q, opts) {
  const ans = q.answer;
  const ansHtml = renderRubyHtml(ans, opts);
  if (q.question_type === "single_choice") {
    const idx = q.options.indexOf(ans);
    if (idx >= 0) {
      const letter = String.fromCharCode(65 + idx);
      return `${letter}. ${ansHtml}`;
    }
  }
  return ansHtml;
}

function renderStandardQuestion(num, q, { showPinyin, annotator }) {
  const exempt = isPinyinExemptQuestion(q.category, q.prompt);
  const opts = { showPinyin, exempt, annotator };
  let visualHtml = "";
  if (q.visual && q.visual.type === "clock") {
    visualHtml = `<div class="question-visual">${renderClockSvg(q.visual.hour, q.visual.minute, 112)}</div>`;
  }
  const diffTag = q.difficulty === "olympiad" ? '<span class="q-badge-olympiad">奥数</span>' : "";

  let promptHtml;
  let bodyHtml = "";
  if (q.question_type === "fill_blank") {
    promptHtml = renderFillPromptHtml(q.prompt, opts);
  } else if (q.question_type === "true_false") {
    promptHtml = `<span class="tf-box">（　　）</span>${renderRubyHtml(q.prompt, opts)}`;
  } else {
    promptHtml = renderRubyHtml(q.prompt, opts);
    const maxLen = q.options.reduce((m, o) => Math.max(m, o.length), 0);
    const optCls = maxLen <= 18 ? "options-grid cols-2" : "options-grid cols-1";
    const optItems = q.options
      .map((opt, idx) => {
        const key = String.fromCharCode(65 + idx);
        return `<div class="option-item"><span class="option-key">${key}.</span> <span class="option-text">${renderRubyHtml(opt, opts)}</span></div>`;
      })
      .join("");
    bodyHtml = `<div class="${optCls}">${optItems}</div>`;
  }

  return (
    '<article class="question-item">' +
    `<div class="question-prompt"><span class="q-num">${num}.</span> ${diffTag}${promptHtml}</div>` +
    visualHtml +
    bodyHtml +
    "</article>"
  );
}

function renderArithmeticQuestion(num, q, presentation, { showPinyin, annotator }) {
  const exempt = isPinyinExemptQuestion(q.category, q.prompt);
  const exprHtml = renderArithPromptHtml(q.prompt, presentation, { showPinyin, exempt, annotator });
  if (presentation === "vertical") {
    return (
      '<article class="arith-cell arith-cell-vertical">' +
      `<div class="arith-expr"><span class="q-num">${num}.</span> ${exprHtml}</div>` +
      '<div class="vertical-calc-box" aria-hidden="true"></div>' +
      "</article>"
    );
  }
  if (presentation === "step_by_step") {
    return (
      '<article class="arith-cell arith-cell-step">' +
      `<div class="arith-expr"><span class="q-num">${num}.</span> ${exprHtml}</div>` +
      '<div class="step-guide-wrap" aria-hidden="true">' +
      '<div class="step-guide-line"></div><div class="step-guide-line"></div><div class="step-guide-line"></div>' +
      "</div></article>"
    );
  }
  return (
    '<article class="arith-cell arith-cell-horizontal">' +
    `<div class="arith-expr"><span class="q-num">${num}.</span> ${exprHtml}</div>` +
    "</article>"
  );
}

function renderAnswerSection(doc, numberedQuestions, annotator) {
  const showPinyin = doc.show_pinyin;
  const heading = doc.include_explanations ? "参考答案与解析" : "参考答案";
  const keyItems = numberedQuestions
    .map(([num, q]) => {
      const exempt = isPinyinExemptQuestion(q.category, q.prompt);
      const val = formatAnswerKeyEntry(q, { showPinyin, exempt, annotator });
      return `<div class="answer-key-item"><span class="ans-num">${num}.</span> <span class="ans-val">${val}</span></div>`;
    })
    .join("");
  const keyGrid = `<div class="answer-key-grid">${keyItems}</div>`;

  let explHtml = "";
  if (doc.include_explanations) {
    const explItems = numberedQuestions
      .map(([num, q]) => {
        const exempt = isPinyinExemptQuestion(q.category, q.prompt);
        const opts = { showPinyin, exempt, annotator };
        const fullAns = formatFullAnswer(q, opts);
        const explBody = renderRubyHtml(q.explanation, opts);
        return (
          '<div class="explanation-item">' +
          `<div class="expl-head"><span class="ans-num">${num}.</span> <span class="expl-ans">答案：${fullAns}</span></div>` +
          `<div class="expl-body">${explBody}</div>` +
          "</div>"
        );
      })
      .join("");
    explHtml = `<h3 class="answer-subhead">逐题解析</h3><div class="explanation-list">${explItems}</div>`;
  }

  return (
    '<section class="answer-section">' +
    `<header class="answer-header"><h2 class="answer-title">${escapeHtml(doc.title)} · ${heading}</h2></header>` +
    keyGrid +
    explHtml +
    "</section>"
  );
}

const PAPER_CSS = `@page {
  size: A4 portrait;
  margin: 13mm 14mm 15mm 14mm;
  @bottom-center {
    content: "第 " counter(page) " 页 / 共 " counter(pages) " 页";
    font-size: 9pt;
    color: #64748b;
  }
}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  color: #1e293b;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "SimSun", sans-serif;
  font-size: 10.5pt;
  line-height: 1.55;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
@media screen {
  body { background: #eef2f7; padding: 18px 12px; }
  .paper-sheet {
    width: 210mm;
    min-height: 297mm;
    margin: 0 auto;
    padding: 13mm 14mm 15mm 14mm;
    background: #ffffff;
    box-shadow: 0 8px 28px rgba(15, 23, 42, 0.12);
    border-radius: 4px;
  }
}
@media print {
  body { background: #ffffff; }
  .paper-sheet { width: auto; margin: 0; padding: 0; box-shadow: none; }
}
.paper-header { text-align: center; margin-bottom: 10px; }
.paper-title { margin: 0 0 4px 0; font-size: 17pt; font-weight: 700; letter-spacing: 0.5px; color: #0f172a; }
.paper-subtitle { margin: 0; font-size: 9.5pt; color: #475569; }
.student-bar {
  display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 14px;
  padding: 7px 10px; margin: 10px 0 14px 0;
  border-top: 1.5px solid #334155; border-bottom: 1.5px solid #334155;
  font-size: 9.5pt; color: #1e293b;
}
.student-field { display: inline-flex; align-items: baseline; gap: 4px; }
.student-blank { display: inline-block; width: 22mm; border-bottom: 1px solid #475569; }
.student-blank.is-short { width: 14mm; }
.paper-section { margin-bottom: 14px; }
.section-title {
  margin: 0 0 8px 0; padding-bottom: 3px; border-bottom: 1px solid #cbd5e1;
  font-size: 11.5pt; font-weight: 700; color: #0f172a;
  break-after: avoid; page-break-after: avoid;
}
.section-grid { display: grid; gap: 8px 14px; }
.section-grid.cols-1 { grid-template-columns: minmax(0, 1fr); }
.section-grid.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.section-grid.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.section-grid.cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.question-item, .arith-cell, .explanation-item { break-inside: avoid; page-break-inside: avoid; }
.question-item { padding: 4px 2px; }
.question-prompt { word-break: break-word; }
.q-num { font-weight: 700; color: #0f172a; font-variant-numeric: tabular-nums; }
.q-badge-olympiad {
  display: inline-block; margin-right: 5px; padding: 0 4px;
  border: 1px solid #d97706; border-radius: 3px; font-size: 8pt; line-height: 1.35;
  color: #b45309; background: #fffbeb; vertical-align: baseline;
}
.question-visual { margin: 6px 0 4px 18px; }
.clock-svg { display: inline-block; vertical-align: middle; }
.options-grid { display: grid; gap: 4px 12px; margin: 5px 0 0 18px; }
.options-grid.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.options-grid.cols-1 { grid-template-columns: minmax(0, 1fr); }
.option-item { display: flex; align-items: baseline; gap: 4px; word-break: break-word; }
.option-key { font-weight: 600; flex-shrink: 0; }
.tf-box { font-weight: 600; letter-spacing: 1px; }
.fill-blank-line {
  display: inline-block; min-width: 24mm; border-bottom: 1px solid #334155;
  vertical-align: baseline; margin: 0 3px; height: 1.05em;
}
.arith-cell { padding: 4px 6px; font-variant-numeric: tabular-nums; }
.arith-cell-horizontal { padding: 5px 4px; }
.arith-expr { font-size: 10.5pt; word-break: break-word; }
.arith-blank { display: inline-block; min-width: 14mm; }
.arith-cell-vertical { border: 1px solid #e2e8f0; border-radius: 4px; padding: 6px 8px; }
.vertical-calc-box {
  margin-top: 5px; min-height: 32mm; border: 1px dashed #94a3b8;
  border-radius: 4px; background: #ffffff;
}
.arith-cell-step { padding: 5px 6px; }
.step-guide-wrap { margin-top: 3px; padding-left: 16px; }
.step-guide-line { height: 8mm; border-bottom: 1px solid #cbd5e1; }
.answer-section { page-break-before: always; break-before: page; padding-top: 2mm; }
.answer-header {
  text-align: center; padding-bottom: 6px; margin-bottom: 10px;
  border-bottom: 1.5px solid #334155;
}
.answer-title { margin: 0; font-size: 14pt; font-weight: 700; color: #0f172a; }
.answer-key-grid {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 5px 10px; padding: 8px 10px; background: #f8fafc;
  border: 1px solid #cbd5e1; border-radius: 4px; margin-bottom: 12px;
  font-size: 9.5pt; font-variant-numeric: tabular-nums;
}
.answer-key-item { word-break: break-word; }
.ans-num { font-weight: 700; color: #0f172a; }
.answer-subhead {
  margin: 8px 0 6px 0; font-size: 11pt; font-weight: 700; color: #0f172a;
  break-after: avoid; page-break-after: avoid;
}
.explanation-list { display: flex; flex-direction: column; gap: 6px; }
.explanation-item {
  padding: 5px 8px; border-left: 2.5px solid #64748b;
  background: #f8fafc; font-size: 9.5pt;
}
.expl-head { font-weight: 600; margin-bottom: 2px; }
.expl-body { color: #334155; word-break: break-word; }
ruby { ruby-position: over; ruby-align: center; }
rt {
  font-size: 0.54em; line-height: 1.1; padding: 0 0.08em;
  color: #475569; font-weight: 500; user-select: none;
}
.paper-sheet.has-pinyin .section-grid { gap: 12px 14px; }
.paper-sheet.has-pinyin .question-item { padding: 7px 2px; }
.paper-sheet.has-pinyin .question-prompt,
.paper-sheet.has-pinyin .option-text,
.paper-sheet.has-pinyin .expl-head,
.paper-sheet.has-pinyin .expl-body,
.paper-sheet.has-pinyin .answer-key-item,
.paper-sheet.has-pinyin .arith-expr { line-height: 2.3; }`;

export function renderPaperHtml(paper, { annotator = null } = {}) {
  const doc = validatePaperDocument(paper);
  const showPinyin = doc.show_pinyin;
  const subtitleHtml = doc.subtitle
    ? `<p class="paper-subtitle">${escapeHtml(doc.subtitle)}</p>`
    : "";
  const studentBarHtml = doc.show_student_header
    ? '<div class="student-bar">' +
      '<span class="student-field">姓名：<span class="student-blank"></span></span>' +
      '<span class="student-field">班级：<span class="student-blank"></span></span>' +
      '<span class="student-field">日期：<span class="student-blank"></span></span>' +
      '<span class="student-field">用时：<span class="student-blank is-short"></span></span>' +
      '<span class="student-field">得分：<span class="student-blank is-short"></span></span>' +
      "</div>"
    : "";

  const numberedQuestions = [];
  let qCounter = 1;
  const sectionsHtml = doc.sections
    .map((sec) => {
      const colsCls = `cols-${sec.columns}`;
      const itemsHtml = sec.questions
        .map((q) => {
          numberedQuestions.push([qCounter, q]);
          const rendered =
            sec.layout === "arithmetic_grid"
              ? renderArithmeticQuestion(qCounter, q, sec.presentation, { showPinyin, annotator })
              : renderStandardQuestion(qCounter, q, { showPinyin, annotator });
          qCounter += 1;
          return rendered;
        })
        .join("");
      return (
        '<section class="paper-section">' +
        `<h2 class="section-title">${escapeHtml(sec.title)}</h2>` +
        `<div class="section-grid ${colsCls}">${itemsHtml}</div>` +
        "</section>"
      );
    })
    .join("");

  const answerHtml = doc.include_answers
    ? renderAnswerSection(doc, numberedQuestions, annotator)
    : "";
  const sheetCls = showPinyin ? "paper-sheet has-pinyin" : "paper-sheet";

  return (
    "<!DOCTYPE html>\n" +
    '<html lang="zh-CN">\n' +
    "<head>\n" +
    '<meta charset="utf-8">\n' +
    `<title>${escapeHtml(doc.title)}</title>\n` +
    `<style>\n${PAPER_CSS}\n</style>\n` +
    "</head>\n" +
    "<body>\n" +
    `<main class="${sheetCls}">\n` +
    '<header class="paper-header">\n' +
    `<h1 class="paper-title">${escapeHtml(doc.title)}</h1>\n` +
    `${subtitleHtml}\n` +
    "</header>\n" +
    `${studentBarHtml}\n` +
    `${sectionsHtml}\n` +
    `${answerHtml}\n` +
    "</main>\n" +
    "</body>\n" +
    "</html>\n"
  );
}
