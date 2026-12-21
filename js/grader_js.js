/* Pure-JS tolerant answer grading engine mirroring backend/grader.py. */

const UNIT_SUFFIXES = [
  "平方厘米",
  "立方厘米",
  "平方分米",
  "立方分米",
  "平方米",
  "立方米",
  "厘米",
  "分米",
  "毫米",
  "千米",
  "千克",
  "小时",
  "分钟",
  "cm",
  "dm",
  "mm",
  "km",
  "kg",
  "米",
  "克",
  "吨",
  "秒",
  "元",
  "角",
  "分",
  "个",
  "只",
  "条",
  "天",
  "m",
  "g",
].sort((a, b) => b.length - a.length);

const CANONICAL_UNITS = Object.freeze({
  千米: "km",
  km: "km",
  米: "m",
  m: "m",
  分米: "dm",
  dm: "dm",
  厘米: "cm",
  cm: "cm",
  毫米: "mm",
  mm: "mm",
  平方米: "m2",
  平方分米: "dm2",
  平方厘米: "cm2",
  立方米: "m3",
  立方分米: "dm3",
  立方厘米: "cm3",
  吨: "t",
  千克: "kg",
  kg: "kg",
  克: "g",
  g: "g",
  天: "day",
  小时: "hour",
  分钟: "min",
  秒: "sec",
  元: "yuan",
  角: "jiao",
  个: "个",
  只: "只",
  条: "条",
});

const NON_MEASURE_UNITS = new Set(["个", "只", "条", "天"]);
const MEASURE_UNIT_SUFFIXES = UNIT_SUFFIXES.filter((u) => !NON_MEASURE_UNITS.has(u));

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const UNIT_PATTERN = UNIT_SUFFIXES.map(escapeRegex).join("|");
const MEASURE_UNIT_PATTERN = MEASURE_UNIT_SUFFIXES.map(escapeRegex).join("|");
const BLANK_UNIT_RE = new RegExp(`(?:[（(]\\s*[)）]|_+)\\s*(${UNIT_PATTERN})(?![a-z]|之)`, "g");
const FALLBACK_UNIT_RE = new RegExp(
  `(?:(?:多少|换算成|化成)\\s*(${UNIT_PATTERN})|几\\s*(${MEASURE_UNIT_PATTERN}))(?![a-z]|之)`,
  "g",
);
const CURRENCY_CONTEXT_RE = /人民币|硬币|\d+\s*[元角]|(?:多少|几|[（(]\s*[)）])\s*[元角]/;
const NUMBER_RE = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;
const FRACTION_RE = /^[+-]?\d+\/\d+$/;
const CJK_RE = /[\u4e00-\u9fff]/;

function toHalfwidth(text) {
  let out = "";
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code === 0x3000 || code === 0x00a0) {
      out += " ";
    } else if (code === 0x2212) {
      out += "-";
    } else if (code >= 0xff01 && code <= 0xff5e) {
      out += String.fromCharCode(code - 0xfee0);
    } else {
      out += text[i];
    }
  }
  return out;
}

function collapseHalfwidth(text) {
  return toHalfwidth(text).replace(/\s+/g, " ").trim();
}

export function normalizeText(text) {
  if (typeof text !== "string") return "";
  return collapseHalfwidth(text).toLowerCase();
}

function bigIntGcd(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

function reduceFraction(num, den) {
  if (den === 0n) return null;
  let n = num;
  let d = den;
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = bigIntGcd(n, d);
  return { n: n / g, d: d / g };
}

function parseNumeric(text) {
  if (typeof text !== "string") return null;
  const raw = text.trim();
  if (!raw || raw.length > 128) return null;
  const cleaned = raw.replace(/\s*\/\s*/g, "/");
  if (!cleaned || cleaned.length > 64) return null;

  if (NUMBER_RE.test(cleaned)) {
    const sign = cleaned.startsWith("-") ? -1n : 1n;
    const unsigned = cleaned.replace(/^[+-]/, "");
    const parts = unsigned.split(".");
    const intPart = parts[0] || "0";
    const fracPart = parts[1] || "";
    const digits = `${intPart}${fracPart}`;
    const den = 10n ** BigInt(fracPart.length);
    return reduceFraction(sign * BigInt(digits), den);
  }

  if (FRACTION_RE.test(cleaned)) {
    const [numStr, denStr] = cleaned.split("/");
    const den = BigInt(denStr);
    if (den === 0n) return null;
    return reduceFraction(BigInt(numStr), den);
  }

  return null;
}

function fractionsEqual(a, b) {
  return Boolean(a && b && a.n === b.n && a.d === b.d);
}

function parseNumericWithOptionalUnit(text) {
  const direct = parseNumeric(text);
  if (direct) return { value: direct, unit: null };

  for (const unit of UNIT_SUFFIXES) {
    if (text.endsWith(unit)) {
      const prefix = text.slice(0, text.length - unit.length).trim();
      const parsed = parseNumeric(prefix);
      if (parsed) return { value: parsed, unit };
      return null;
    }
  }
  return null;
}

function extractExpectedUnit(normPrompt) {
  BLANK_UNIT_RE.lastIndex = 0;
  let match;
  let lastBlank = null;
  while ((match = BLANK_UNIT_RE.exec(normPrompt)) !== null) {
    lastBlank = match[1];
  }
  if (lastBlank) return lastBlank;

  FALLBACK_UNIT_RE.lastIndex = 0;
  let lastFallback = null;
  while ((match = FALLBACK_UNIT_RE.exec(normPrompt)) !== null) {
    lastFallback = match[1] || match[2] || null;
  }
  return lastFallback;
}

function unitsCompatible(expectedUnit, userUnit, allowMinuteAlias = true) {
  if (!expectedUnit || !userUnit) return true;
  if (
    allowMinuteAlias &&
    ((expectedUnit === "分钟" && userUnit === "分") || (expectedUnit === "分" && userUnit === "分钟"))
  ) {
    return true;
  }
  return (CANONICAL_UNITS[expectedUnit] || expectedUnit) === (CANONICAL_UNITS[userUnit] || userUnit);
}

function gradeSingleChoice(question, userAnswer, answer) {
  const stripped = collapseHalfwidth(userAnswer);
  if (!stripped) return false;
  const options = question.options;
  if (!Array.isArray(options) || !options.every((opt) => typeof opt === "string")) {
    return false;
  }

  const normAnswer = collapseHalfwidth(answer);
  if (stripped === normAnswer) return true;

  const hasSingleLetterOpt = options.some((opt) => {
    const s = collapseHalfwidth(opt);
    return s.length === 1 && /^[A-Za-z]$/.test(s);
  });
  const upper = stripped.toUpperCase();
  if (!hasSingleLetterOpt && ["A", "B", "C", "D"].includes(upper)) {
    const idx = upper.charCodeAt(0) - 65;
    if (idx >= 0 && idx < options.length) {
      return collapseHalfwidth(options[idx]) === normAnswer;
    }
  }
  return false;
}

function gradeFillBlank(question, userAnswer, answer) {
  const normUser = normalizeText(userAnswer);
  if (!normUser) return false;

  const rawAcceptable = question.acceptable_answers;
  if (
    rawAcceptable !== undefined &&
    rawAcceptable !== null &&
    (!Array.isArray(rawAcceptable) || !rawAcceptable.every((x) => typeof x === "string"))
  ) {
    return false;
  }

  const targets = [answer, ...(Array.isArray(rawAcceptable) ? rawAcceptable : [])];
  const prompt = typeof question.prompt === "string" ? normalizeText(question.prompt) : "";
  const expectedUnit = prompt ? extractExpectedUnit(prompt) : null;
  const allowMinuteAlias = !CURRENCY_CONTEXT_RE.test(prompt);

  for (const rawTarget of targets) {
    const normTarget = normalizeText(rawTarget);
    if (!normTarget) continue;

    if (normUser === normTarget) return true;
    if (CJK_RE.test(normTarget) && normUser.replace(/ /g, "") === normTarget.replace(/ /g, "")) {
      return true;
    }

    const targetNum = parseNumeric(normTarget);
    if (targetNum) {
      const parsedUser = parseNumericWithOptionalUnit(normUser);
      if (
        parsedUser &&
        fractionsEqual(parsedUser.value, targetNum) &&
        unitsCompatible(expectedUnit, parsedUser.unit, allowMinuteAlias)
      ) {
        return true;
      }
    }
  }
  return false;
}

export function gradeAnswer(question, userAnswer) {
  if (!question || typeof question !== "object") return false;
  if (typeof userAnswer !== "string" || userAnswer.trim() === "") return false;
  const qtype = question.question_type;
  const answer = question.answer;
  if (typeof answer !== "string" || answer.trim() === "") return false;

  if (qtype === "single_choice") {
    return gradeSingleChoice(question, userAnswer, answer);
  }
  if (qtype === "true_false") {
    return normalizeText(userAnswer) === normalizeText(answer);
  }
  if (qtype === "fill_blank") {
    return gradeFillBlank(question, userAnswer, answer);
  }
  return false;
}
