/**
 * Pure-JS customizable arithmetic drill generator.
 * Direct parity port of backend/subjects/arithmetic_drill.py.
 */

import { validateQuestion } from "./quiz_engine_js.js?v=0ac6bb7da5";

export const MAX_ARITHMETIC_COUNT = 100;

export const VALID_OPERATIONS = [
  "add",
  "sub",
  "mul",
  "div",
  "mixed",
  "compare",
  "missing_term",
  "decimal",
  "fraction",
  "unit_convert",
];

export const VALID_NUMBER_RANGES = [10, 20, 50, 100, 1000, 10000];
export const VALID_CARRY_MODES = ["any", "force", "none"];
export const VALID_PRESENTATIONS = ["horizontal", "vertical", "step_by_step"];

const GRADE_PRESETS = {
  1: {
    operations: ["add", "sub", "compare", "missing_term"],
    number_range: 20,
    presentation: "horizontal",
    with_remainder: false,
  },
  2: {
    operations: ["add", "sub", "mul", "div"],
    number_range: 100,
    presentation: "horizontal",
    with_remainder: false,
  },
  3: {
    operations: ["add", "sub", "mul", "div", "unit_convert"],
    number_range: 1000,
    presentation: "horizontal",
    with_remainder: false,
  },
  4: {
    operations: ["add", "sub", "mul", "div", "mixed", "decimal"],
    number_range: 1000,
    presentation: "step_by_step",
    with_remainder: false,
  },
  5: {
    operations: ["decimal", "mul", "div", "mixed", "fraction"],
    number_range: 1000,
    presentation: "step_by_step",
    with_remainder: false,
  },
  6: {
    operations: ["fraction", "decimal", "mixed", "compare", "unit_convert"],
    number_range: 1000,
    presentation: "horizontal",
    with_remainder: false,
  },
};

const COMPARE_ZH = {
  ">": "大于",
  "<": "小于",
  "=": "等于",
};

const UNIT_RULES = [
  [1, 10, "元", "角", "人民币换算"],
  [1, 10, "角", "分", "人民币换算"],
  [1, 10, "米", "分米", "长度换算"],
  [1, 10, "分米", "厘米", "长度换算"],
  [2, 100, "元", "分", "人民币换算"],
  [2, 10, "厘米", "毫米", "长度换算"],
  [2, 100, "米", "厘米", "长度换算"],
  [2, 1000, "千克", "克", "质量换算"],
  [3, 1000, "千米", "米", "长度换算"],
  [3, 1000, "吨", "千克", "质量换算"],
  [3, 60, "小时", "分钟", "时间换算"],
  [3, 60, "分钟", "秒", "时间换算"],
  [4, 100, "平方米", "平方分米", "面积换算"],
  [4, 100, "平方分米", "平方厘米", "面积换算"],
  [4, 100, "平方千米", "公顷", "面积换算"],
  [5, 1000, "立方米", "立方分米", "体积换算"],
  [5, 1000, "立方分米", "立方厘米", "体积换算"],
];

function isValidInt(value) {
  return typeof value === "number" && Number.isInteger(value) && Number.isFinite(value);
}

function randInt(rng, min, max) {
  if (max <= min) return min;
  return Math.floor(rng() * (max - min + 1)) + min;
}

function choice(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

function weightedChoice(rng, items, weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < items.length; i += 1) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

function shuffleInPlace(arr, rng) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function hasAdditionCarry(a, b) {
  let x = a;
  let y = b;
  while (x > 0 || y > 0) {
    if ((x % 10) + (y % 10) >= 10) return true;
    x = Math.floor(x / 10);
    y = Math.floor(y / 10);
  }
  return false;
}

function hasSubtractionBorrow(a, b) {
  let x = a;
  let y = b;
  while (x > 0 || y > 0) {
    if (x % 10 < y % 10) return true;
    x = Math.floor(x / 10);
    y = Math.floor(y / 10);
  }
  return false;
}

function matchesCarryMode(hasEvent, mode) {
  if (mode === "force") return hasEvent;
  if (mode === "none") return !hasEvent;
  return true;
}

function gcd(a, b) {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function makeFrac(num, den) {
  const g = gcd(num, den);
  const sign = den < 0 ? -1 : 1;
  return {
    n: (num / g) * sign,
    d: Math.abs(den / g),
  };
}

function fracStr(f) {
  return f.d === 1 ? String(f.n) : `${f.n}/${f.d}`;
}

function fracAdd(f1, f2) {
  return makeFrac(f1.n * f2.d + f2.n * f1.d, f1.d * f2.d);
}

function fracSub(f1, f2) {
  return makeFrac(f1.n * f2.d - f2.n * f1.d, f1.d * f2.d);
}

function fracMul(f1, f2) {
  return makeFrac(f1.n * f2.n, f1.d * f2.d);
}

function fracDiv(f1, f2) {
  return makeFrac(f1.n * f2.d, f1.d * f2.n);
}

function fracCmp(f1, f2) {
  return f1.n * f2.d - f2.n * f1.d;
}

/** Format an integer scaled by 10^scaleDigits cleanly without FP artifacts. */
function fmtScaledDec(intVal, scaleDigits) {
  if (scaleDigits === 0) return String(intVal);
  const sign = intVal < 0 ? "-" : "";
  const abs = Math.abs(intVal);
  const padded = String(abs).padStart(scaleDigits + 1, "0");
  const whole = padded.slice(0, padded.length - scaleDigits);
  const frac = padded.slice(padded.length - scaleDigits).replace(/0+$/, "");
  if (!frac) return `${sign}${whole}`;
  return `${sign}${whole}.${frac}`;
}

const TERM_PRESETS = {
  "1-1": { operations: ["add", "sub", "compare", "missing_term"], number_range: 20, presentation: "horizontal", with_remainder: false },
  "1-2": { operations: ["add", "sub", "compare", "missing_term", "unit_convert"], number_range: 100, presentation: "horizontal", with_remainder: false },
  "2-1": { operations: ["add", "sub", "mul"], number_range: 100, presentation: "horizontal", with_remainder: false },
  "2-2": { operations: ["add", "sub", "mul", "div"], number_range: 1000, presentation: "horizontal", with_remainder: true },
  "3-1": { operations: ["add", "sub", "mul", "unit_convert"], number_range: 1000, presentation: "horizontal", with_remainder: false },
  "3-2": { operations: ["add", "sub", "mul", "div", "decimal", "unit_convert"], number_range: 1000, presentation: "horizontal", with_remainder: false },
  "4-1": { operations: ["add", "sub", "mul", "div", "unit_convert"], number_range: 1000, presentation: "step_by_step", with_remainder: false },
  "4-2": { operations: ["add", "sub", "mul", "div", "mixed", "decimal"], number_range: 1000, presentation: "step_by_step", with_remainder: false },
  "5-1": { operations: ["decimal", "mul", "div", "mixed"], number_range: 1000, presentation: "step_by_step", with_remainder: false },
  "5-2": { operations: ["decimal", "mul", "div", "mixed", "fraction"], number_range: 1000, presentation: "step_by_step", with_remainder: false },
  "6-1": { operations: ["fraction", "decimal", "mixed", "compare"], number_range: 1000, presentation: "horizontal", with_remainder: false },
  "6-2": { operations: ["fraction", "decimal", "mixed", "compare", "unit_convert"], number_range: 1000, presentation: "horizontal", with_remainder: false },
};

export function getGradeArithmeticPreset(grade, term = 0) {
  if (!isValidInt(grade) || grade < 1 || grade > 6) {
    throw new Error(`Invalid grade: ${grade}. Expected an int between 1 and 6.`);
  }
  const normTerm = term === undefined || term === null ? 0 : term;
  if (!isValidInt(normTerm) || (normTerm !== 0 && normTerm !== 1 && normTerm !== 2)) {
    throw new Error(`Invalid term: ${term}. Expected 0, 1, or 2.`);
  }
  const preset = normTerm === 1 || normTerm === 2 ? TERM_PRESETS[`${grade}-${normTerm}`] : GRADE_PRESETS[grade];
  return {
    operations: preset.operations.slice(),
    number_range: preset.number_range,
    presentation: preset.presentation,
    with_remainder: preset.with_remainder,
  };
}

function validateInputs(grade, count, operations, numberRange, carryBorrowMode, presentation, withRemainder) {
  if (!isValidInt(grade) || grade < 1 || grade > 6) {
    throw new Error(`Invalid grade: ${grade}. Expected an int between 1 and 6.`);
  }
  if (!isValidInt(count) || count < 1 || count > MAX_ARITHMETIC_COUNT) {
    throw new Error(`Invalid count: ${count}. Expected an int between 1 and ${MAX_ARITHMETIC_COUNT}.`);
  }
  if (!isValidInt(numberRange) || !VALID_NUMBER_RANGES.includes(numberRange)) {
    throw new Error(`Invalid number_range: ${numberRange}.`);
  }
  if (typeof carryBorrowMode !== "string" || !VALID_CARRY_MODES.includes(carryBorrowMode)) {
    throw new Error(`Invalid carry_borrow_mode: ${carryBorrowMode}.`);
  }
  if (typeof presentation !== "string" || !VALID_PRESENTATIONS.includes(presentation)) {
    throw new Error(`Invalid presentation: ${presentation}.`);
  }
  if (typeof withRemainder !== "boolean") {
    throw new Error(`Invalid with_remainder: ${withRemainder}. Expected a bool.`);
  }
  if (operations === null || operations === undefined) {
    return GRADE_PRESETS[grade].operations.slice();
  }
  if (!Array.isArray(operations) || operations.length === 0) {
    throw new Error("operations must be a non-empty list of operation names.");
  }
  const deduped = [];
  const seen = new Set();
  for (const op of operations) {
    if (typeof op !== "string" || !VALID_OPERATIONS.includes(op)) {
      throw new Error(`Invalid operation: ${op}.`);
    }
    if (!seen.has(op)) {
      seen.add(op);
      deduped.push(op);
    }
  }
  return deduped;
}

function uniqueId(grade, rng, seenIds) {
  const mk = () => `ari-g${grade}-${(Math.floor(rng() * 0x100000000) >>> 0).toString(16).padStart(8, "0")}`;
  let qid = mk();
  while (seenIds.has(qid)) qid = mk();
  seenIds.add(qid);
  return qid;
}

function makeDrillQuestion(grade, category, prompt, answer, explanation, rng, seenIds, acceptableAnswers = [], term = 0) {
  const q = {
    id: uniqueId(grade, rng, seenIds),
    grade,
    subject: "math",
    category,
    difficulty: "basic",
    question_type: "fill_blank",
    prompt,
    options: [],
    answer,
    acceptable_answers: acceptableAnswers.slice(),
    explanation,
    stars_reward: 1,
    visual: null,
  };
  if (term === 1 || term === 2) q.term = term;
  return validateQuestion(q);
}

function formatAddItem(a, b) {
  const ans = a + b;
  const note = hasAdditionCarry(a, b) ? "（计算时注意满十向前一位进 1）" : "";
  return [`add:${a}+${b}`, "加法计算", `${a} + ${b} = （ ）`, String(ans), `${a} + ${b} = ${ans}${note}。`, []];
}

function formatSubItem(a, b) {
  const ans = a - b;
  const note = hasSubtractionBorrow(a, b) ? "（某一位不够减时，向高一位借 1 当 10 再减）" : "";
  return [`sub:${a}-${b}`, "减法计算", `${a} - ${b} = （ ）`, String(ans), `${a} - ${b} = ${ans}${note}。`, []];
}

function formatMulItem(a, b) {
  const ans = a * b;
  return [`mul:${a}*${b}`, "乘法计算", `${a} × ${b} = （ ）`, String(ans), `${a} × ${b} = ${ans}。`, []];
}

function formatDivItem(a, b, withRemainder) {
  const q = Math.floor(a / b);
  const r = a % b;
  if (withRemainder) {
    const ans = `${q}……${r}`;
    const alts = [
      `${q}……${r}`,
      `${q}...${r}`,
      `${q}余${r}`,
      `商${q}余${r}`,
      `${q} …… ${r}`,
      `${q} ... ${r}`,
    ];
    const expl = `因为 ${b} × ${q} = ${b * q}，${a} - ${b * q} = ${r}（余数 ${r} < ${b}），所以 ${a} ÷ ${b} = ${q}……${r}。`;
    return [`div:${a}/${b}:rem`, "带余除法", `${a} ÷ ${b} = （ ）……（ ）`, ans, expl, alts];
  }
  return [`div:${a}/${b}`, "除法计算", `${a} ÷ ${b} = （ ）`, String(q), `因为 ${b} × ${q} = ${a}，所以 ${a} ÷ ${b} = ${q}。`, []];
}

function formatMissingTermItem(form, a, b) {
  if (form === "() + b = c") {
    const c = a + b;
    return [`miss:?+${b}=${c}`, "求未知数", `（ ） + ${b} = ${c}`, String(a), `一个加数 = 和 - 另一个加数，${c} - ${b} = ${a}。`, []];
  }
  if (form === "a + () = c") {
    const c = a + b;
    return [`miss:${a}+?=${c}`, "求未知数", `${a} + （ ） = ${c}`, String(b), `一个加数 = 和 - 另一个加数，${c} - ${a} = ${b}。`, []];
  }
  if (form === "() - b = c") {
    const c = a - b;
    return [`miss:?-${b}=${c}`, "求未知数", `（ ） - ${b} = ${c}`, String(a), `被减数 = 减数 + 差，${b} + ${c} = ${a}。`, []];
  }
  if (form === "a - () = c") {
    const c = a - b;
    return [`miss:${a}-?=${c}`, "求未知数", `${a} - （ ） = ${c}`, String(b), `减数 = 被减数 - 差，${a} - ${c} = ${b}。`, []];
  }
  if (form === "() * b = c") {
    const c = a * b;
    return [`miss:?*${b}=${c}`, "求未知数", `（ ） × ${b} = ${c}`, String(a), `一个因数 = 积 ÷ 另一个因数，${c} ÷ ${b} = ${a}。`, []];
  }
  if (form === "a * () = c") {
    const c = a * b;
    return [`miss:${a}*?=${c}`, "求未知数", `${a} × （ ） = ${c}`, String(b), `一个因数 = 积 ÷ 另一个因数，${c} ÷ ${a} = ${b}。`, []];
  }
  const c = Math.floor(a / b);
  if (form === "() / b = c") {
    return [`miss:?/${b}=${c}`, "求未知数", `（ ） ÷ ${b} = ${c}`, String(a), `被除数 = 除数 × 商，${b} × ${c} = ${a}。`, []];
  }
  return [`miss:${a}/?=${c}`, "求未知数", `${a} ÷ （ ） = ${c}`, String(b), `除数 = 被除数 ÷ 商，${a} ÷ ${c} = ${b}。`, []];
}

function buildSmallDomainPool(op, grade, numberRange, carryBorrowMode, withRemainder) {
  const items = [];
  if (op === "add") {
    for (let a = 1; a < numberRange; a += 1) {
      for (let b = 1; b <= numberRange - a; b += 1) {
        if (matchesCarryMode(hasAdditionCarry(a, b), carryBorrowMode)) {
          items.push(formatAddItem(a, b));
        }
      }
    }
  } else if (op === "sub") {
    for (let a = 2; a <= numberRange; a += 1) {
      for (let b = 1; b < a; b += 1) {
        if (matchesCarryMode(hasSubtractionBorrow(a, b), carryBorrowMode)) {
          items.push(formatSubItem(a, b));
        }
      }
    }
  } else if (op === "mul") {
    const maxFactor = grade <= 2 && numberRange <= 50 ? 9 : Math.min(numberRange, 25);
    for (let a = 1; a <= maxFactor; a += 1) {
      for (let b = 1; b <= maxFactor; b += 1) {
        if (a * b <= numberRange) {
          if (numberRange > 10 && (a === 1 || b === 1)) continue;
          items.push(formatMulItem(a, b));
        }
      }
    }
    if (items.length === 0 || (numberRange === 20 && items.length < 40)) {
      const seenSig = new Set(items.map((it) => it[0]));
      for (let a = 1; a <= maxFactor; a += 1) {
        for (let b = 1; b <= maxFactor; b += 1) {
          if (a * b <= numberRange) {
            const it = formatMulItem(a, b);
            if (!seenSig.has(it[0])) {
              items.push(it);
              seenSig.add(it[0]);
            }
          }
        }
      }
    }
  } else if (op === "div") {
    for (let b = 2; b <= numberRange; b += 1) {
      const maxQ = Math.floor(numberRange / b);
      for (let q = 1; q <= maxQ; q += 1) {
        if (withRemainder) {
          for (let r = 1; r < b; r += 1) {
            const a = b * q + r;
            if (a <= numberRange) items.push(formatDivItem(a, b, true));
          }
        } else {
          items.push(formatDivItem(b * q, b, false));
        }
      }
    }
    if (!withRemainder && items.length < 25 && numberRange <= 20) {
      const seenSig = new Set(items.map((it) => it[0]));
      for (let q = 1; q <= numberRange; q += 1) {
        const it = formatDivItem(q, 1, false);
        if (!seenSig.has(it[0])) {
          items.push(it);
          seenSig.add(it[0]);
        }
      }
    }
  } else if (op === "missing_term") {
    for (let a = 1; a < numberRange; a += 1) {
      for (let b = 1; b <= numberRange - a; b += 1) {
        if (matchesCarryMode(hasAdditionCarry(a, b), carryBorrowMode)) {
          items.push(formatMissingTermItem("() + b = c", a, b));
          items.push(formatMissingTermItem("a + () = c", a, b));
        }
      }
    }
    for (let a = 2; a <= numberRange; a += 1) {
      for (let b = 1; b < a; b += 1) {
        if (matchesCarryMode(hasSubtractionBorrow(a, b), carryBorrowMode)) {
          items.push(formatMissingTermItem("() - b = c", a, b));
          items.push(formatMissingTermItem("a - () = c", a, b));
        }
      }
    }
    if (carryBorrowMode === "any" && grade >= 2) {
      const maxF = Math.min(numberRange <= 100 ? 9 : 25, Math.max(2, Math.floor(numberRange / 2)));
      for (let a = 2; a <= maxF; a += 1) {
        const maxB = Math.min(maxF, Math.floor(numberRange / a));
        for (let b = 1; b <= maxB; b += 1) {
          items.push(formatMissingTermItem("() * b = c", a, b));
          items.push(formatMissingTermItem("a * () = c", a, b));
        }
      }
      const maxDiv = Math.min(9, Math.max(2, Math.floor(numberRange / 2)));
      for (let b = 2; b <= maxDiv; b += 1) {
        const maxC = Math.min(20, Math.floor(numberRange / b));
        for (let c = 1; c <= maxC; c += 1) {
          items.push(formatMissingTermItem("() / b = c", b * c, b));
          items.push(formatMissingTermItem("a / () = c", b * c, b));
        }
      }
    }
  }
  return items;
}

function sampleAdd(numberRange, carryBorrowMode, rng) {
  const minOp = numberRange >= 100 ? 10 : 1;
  if (carryBorrowMode === "none" && numberRange >= 100) {
    const digits = String(numberRange - 1).length;
    for (let t = 0; t < 120; t += 1) {
      let aVal = 0;
      let bVal = 0;
      let place = 1;
      for (let d = 0; d < digits; d += 1) {
        const da = randInt(rng, 0, 9);
        const db = randInt(rng, 0, 9 - da);
        aVal += da * place;
        bVal += db * place;
        place *= 10;
      }
      if (aVal >= minOp && bVal >= minOp && aVal + bVal <= numberRange) {
        return formatAddItem(aVal, bVal);
      }
    }
  }
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const lo = attempt < 150 ? minOp : 1;
    const a = randInt(rng, lo, numberRange - lo);
    const b = randInt(rng, lo, numberRange - a);
    if (matchesCarryMode(hasAdditionCarry(a, b), carryBorrowMode)) {
      return formatAddItem(a, b);
    }
  }
  if (carryBorrowMode === "none") {
    let a = randInt(rng, 11, Math.max(12, Math.floor(numberRange / 2) - 1));
    let b = 1;
    while (hasAdditionCarry(a, b) || a + b > numberRange) {
      a = Math.floor(a / 10) * 10 + randInt(rng, 1, 5);
      b = randInt(rng, 1, 4);
    }
    return formatAddItem(a, b);
  }
  let a = randInt(rng, 10, numberRange - 10);
  const onesA = Math.max(1, a % 10);
  a = Math.floor(a / 10) * 10 + onesA;
  const onesB = randInt(rng, 10 - onesA, 9);
  const b = Math.max(1, Math.min(numberRange - a, onesB));
  return formatAddItem(a, b);
}

function sampleSub(numberRange, carryBorrowMode, rng) {
  const minOp = numberRange >= 100 ? 10 : 1;
  if (carryBorrowMode === "none" && numberRange >= 100) {
    const digits = String(numberRange - 1).length;
    for (let t = 0; t < 120; t += 1) {
      let aVal = 0;
      let bVal = 0;
      let place = 1;
      for (let d = 0; d < digits; d += 1) {
        const da = randInt(rng, 0, 9);
        const db = randInt(rng, 0, da);
        aVal += da * place;
        bVal += db * place;
        place *= 10;
      }
      if (aVal > bVal && bVal >= minOp && aVal <= numberRange) {
        return formatSubItem(aVal, bVal);
      }
    }
  }
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const lo = attempt < 150 ? minOp : 1;
    const a = randInt(rng, lo + 1, numberRange);
    const b = randInt(rng, lo, a - 1);
    if (matchesCarryMode(hasSubtractionBorrow(a, b), carryBorrowMode)) {
      return formatSubItem(a, b);
    }
  }
  if (carryBorrowMode === "none") {
    if (numberRange >= 100) {
      const digits = String(numberRange - 1).length;
      let aVal = 0;
      let bVal = 0;
      let place = 1;
      for (let idx = 0; idx < digits; idx += 1) {
        let da;
        let db;
        if (idx === 1) {
          da = randInt(rng, 2, 9);
          db = randInt(rng, 1, da - 1);
        } else {
          da = randInt(rng, 1, 9);
          db = randInt(rng, 0, da);
        }
        aVal += da * place;
        bVal += db * place;
        place *= 10;
      }
      return formatSubItem(aVal, bVal);
    }
    let a = randInt(rng, 2, numberRange);
    let b;
    if (a >= 10) {
      let ones = a % 10;
      if (ones === 0) {
        a -= 1;
        ones = a % 10;
      }
      b = a >= 10 ? randInt(rng, 1, ones) : randInt(rng, 1, a - 1);
    } else {
      b = randInt(rng, 1, a - 1);
    }
    return formatSubItem(a, b);
  }
  const tens = randInt(rng, 2, Math.floor(numberRange / 10) - 1);
  const a = tens * 10 + randInt(rng, 0, 8);
  const b = randInt(rng, 1, tens - 1) * 10 + randInt(rng, (a % 10) + 1, 9);
  return formatSubItem(a, b);
}

function sampleMul(grade, numberRange, rng) {
  let a;
  let b;
  if (numberRange === 100) {
    if (grade <= 2 && rng() < 0.7) {
      a = randInt(rng, 2, 9);
      b = randInt(rng, 2, 9);
    } else {
      a = randInt(rng, 2, 49);
      b = randInt(rng, 2, Math.min(9, Math.floor(numberRange / a)));
    }
  } else if (numberRange === 1000) {
    const maxB = grade <= 3 ? 9 : 45;
    a = randInt(rng, 10, 99);
    b = randInt(rng, 2, Math.min(maxB, Math.floor(numberRange / a)));
  } else {
    a = randInt(rng, 12, 499);
    b = randInt(rng, 2, Math.min(99, Math.floor(numberRange / a)));
  }
  if (rng() < 0.5) {
    [a, b] = [b, a];
  }
  return formatMulItem(a, b);
}

function sampleDiv(grade, numberRange, withRemainder, rng) {
  const maxDiv = grade <= 3 || numberRange <= 100 ? 9 : Math.min(45, Math.floor(numberRange / 4));
  for (let t = 0; t < 100; t += 1) {
    const b = randInt(rng, 2, Math.max(2, maxDiv));
    let maxQ = Math.max(1, Math.floor((numberRange - (withRemainder ? 1 : 0)) / b));
    if (grade <= 2 && numberRange === 100) {
      maxQ = Math.min(maxQ, 9);
    }
    const q = randInt(rng, 1, Math.max(1, maxQ));
    if (withRemainder) {
      const maxR = Math.min(b - 1, numberRange - b * q);
      if (maxR >= 1) {
        const r = randInt(rng, 1, maxR);
        return formatDivItem(b * q + r, b, true);
      }
    } else {
      return formatDivItem(b * q, b, false);
    }
  }
  const b = 2;
  const q = randInt(rng, 1, Math.max(1, Math.floor((numberRange - 1) / 2)));
  const a = withRemainder ? b * q + 1 : b * q;
  return formatDivItem(a, b, withRemainder);
}

function sampleMixed(grade, numberRange, rng) {
  if (grade === 1) {
    const mode = choice(rng, ["add_add", "add_sub", "sub_add", "sub_paren"]);
    for (let t = 0; t < 100; t += 1) {
      if (mode === "add_add") {
        const a = randInt(rng, 1, Math.max(1, numberRange - 2));
        const b = randInt(rng, 1, Math.max(1, numberRange - a - 1));
        const c = randInt(rng, 1, Math.max(1, numberRange - a - b));
        if (a + b + c <= numberRange) {
          const ans = a + b + c;
          return [
            `mix:${a}+${b}+${c}`,
            "连加混合运算",
            `${a} + ${b} + ${c} = （ ）`,
            String(ans),
            `从左到右计算：先算 ${a} + ${b} = ${a + b}，再算 ${a + b} + ${c} = ${ans}。`,
            [],
          ];
        }
      } else if (mode === "add_sub") {
        const a = randInt(rng, 1, Math.max(1, numberRange - 1));
        const b = randInt(rng, 1, Math.max(1, numberRange - a));
        if (a + b >= 2) {
          const c = randInt(rng, 1, a + b - 1);
          const ans = a + b - c;
          return [
            `mix:${a}+${b}-${c}`,
            "加减混合运算",
            `${a} + ${b} - ${c} = （ ）`,
            String(ans),
            `从左到右计算：先算 ${a} + ${b} = ${a + b}，再算 ${a + b} - ${c} = ${ans}。`,
            [],
          ];
        }
      } else if (mode === "sub_add") {
        const a = randInt(rng, 2, numberRange);
        const b = randInt(rng, 1, a - 1);
        const rem = a - b;
        const c = randInt(rng, 1, Math.max(1, numberRange - rem));
        if (rem + c <= numberRange) {
          const ans = rem + c;
          return [
            `mix:${a}-${b}+${c}`,
            "加减混合运算",
            `${a} - ${b} + ${c} = （ ）`,
            String(ans),
            `从左到右计算：先算 ${a} - ${b} = ${rem}，再算 ${rem} + ${c} = ${ans}。`,
            [],
          ];
        }
      } else {
        const b = randInt(rng, 1, Math.max(1, Math.floor(numberRange / 2)));
        const c = randInt(rng, 1, Math.max(1, numberRange - b - 1));
        if (b + c < numberRange) {
          const a = randInt(rng, b + c + 1, numberRange);
          const ans = a - (b + c);
          return [
            `mix:${a}-(${b}+${c})`,
            "带括号混合运算",
            `${a} - (${b} + ${c}) = （ ）`,
            String(ans),
            `先算括号内 ${b} + ${c} = ${b + c}，再算 ${a} - ${b + c} = ${ans}。`,
            [],
          ];
        }
      }
    }
  }

  const patterns = ["a+b*c", "a-b*c", "a+b/c", "a-b/c", "(a+b)*c", "(a-b)*c", "(a+b)/c", "(a-b)/c"];
  const maxFac = Math.min(numberRange <= 100 ? 9 : 25, Math.max(2, Math.floor(numberRange / 2)));
  for (let t = 0; t < 150; t += 1) {
    const pat = choice(rng, patterns);
    if (pat === "a+b*c") {
      const b = randInt(rng, 2, maxFac);
      const c = randInt(rng, 2, Math.max(2, Math.min(maxFac, Math.floor((numberRange - 1) / b))));
      const prod = b * c;
      if (prod < numberRange) {
        const a = randInt(rng, 1, numberRange - prod);
        const ans = a + prod;
        return [`mix:${a}+${b}*${c}`, "四则混合运算", `${a} + ${b} × ${c} = （ ）`, String(ans), `先算乘法 ${b} × ${c} = ${prod}，再算 ${a} + ${prod} = ${ans}。`, []];
      }
    } else if (pat === "a-b*c") {
      const b = randInt(rng, 2, maxFac);
      const c = randInt(rng, 2, Math.max(2, Math.min(maxFac, Math.floor((numberRange - 1) / b))));
      const prod = b * c;
      if (prod < numberRange) {
        const a = randInt(rng, prod + 1, numberRange);
        const ans = a - prod;
        return [`mix:${a}-${b}*${c}`, "四则混合运算", `${a} - ${b} × ${c} = （ ）`, String(ans), `先算乘法 ${b} × ${c} = ${prod}，再算 ${a} - ${prod} = ${ans}。`, []];
      }
    } else if (pat === "a+b/c") {
      const c = randInt(rng, 2, Math.min(9, Math.max(2, Math.floor(numberRange / 2))));
      const q = randInt(rng, 1, Math.max(1, Math.min(15, Math.floor(numberRange / c))));
      const b = c * q;
      if (b <= numberRange && q < numberRange) {
        const a = randInt(rng, 1, numberRange - q);
        const ans = a + q;
        return [`mix:${a}+${b}/${c}`, "四则混合运算", `${a} + ${b} ÷ ${c} = （ ）`, String(ans), `先算除法 ${b} ÷ ${c} = ${q}，再算 ${a} + ${q} = ${ans}。`, []];
      }
    } else if (pat === "a-b/c") {
      const c = randInt(rng, 2, Math.min(9, Math.max(2, Math.floor(numberRange / 2))));
      const q = randInt(rng, 1, Math.max(1, Math.min(15, Math.floor(numberRange / c))));
      const b = c * q;
      if (b <= numberRange && q < numberRange) {
        const a = randInt(rng, q + 1, numberRange);
        const ans = a - q;
        return [`mix:${a}-${b}/${c}`, "四则混合运算", `${a} - ${b} ÷ ${c} = （ ）`, String(ans), `先算除法 ${b} ÷ ${c} = ${q}，再算 ${a} - ${q} = ${ans}。`, []];
      }
    } else if (pat === "(a+b)*c") {
      const c = randInt(rng, 2, Math.min(9, Math.max(2, Math.floor(numberRange / 3))));
      const maxSum = Math.floor(numberRange / c);
      if (maxSum >= 2) {
        const a = randInt(rng, 1, maxSum - 1);
        const b = randInt(rng, 1, maxSum - a);
        const s = a + b;
        const ans = s * c;
        return [`mix:(${a}+${b})*${c}`, "带括号混合运算", `(${a} + ${b}) × ${c} = （ ）`, String(ans), `先算括号内 ${a} + ${b} = ${s}，再算 ${s} × ${c} = ${ans}。`, []];
      }
    } else if (pat === "(a-b)*c") {
      const c = randInt(rng, 2, Math.min(9, Math.max(2, Math.floor(numberRange / 2))));
      const maxDiff = Math.floor(numberRange / c);
      if (maxDiff >= 1) {
        const diff = randInt(rng, 1, maxDiff);
        const b = randInt(rng, 1, Math.max(1, numberRange - diff));
        const a = b + diff;
        if (a <= numberRange) {
          const ans = diff * c;
          return [`mix:(${a}-${b})*${c}`, "带括号混合运算", `(${a} - ${b}) × ${c} = （ ）`, String(ans), `先算括号内 ${a} - ${b} = ${diff}，再算 ${diff} × ${c} = ${ans}。`, []];
        }
      }
    } else if (pat === "(a+b)/c") {
      const c = randInt(rng, 2, Math.min(9, Math.max(2, Math.floor(numberRange / 2))));
      const q = randInt(rng, 1, Math.max(1, Math.min(15, Math.floor(numberRange / c))));
      const s = c * q;
      if (s >= 2 && s <= numberRange) {
        const a = randInt(rng, 1, s - 1);
        const b = s - a;
        return [`mix:(${a}+${b})/${c}`, "带括号混合运算", `(${a} + ${b}) ÷ ${c} = （ ）`, String(q), `先算括号内 ${a} + ${b} = ${s}，再算 ${s} ÷ ${c} = ${q}。`, []];
      }
    } else {
      const c = randInt(rng, 2, Math.min(9, Math.max(2, Math.floor(numberRange / 2))));
      const q = randInt(rng, 1, Math.max(1, Math.min(15, Math.floor((numberRange - 1) / c))));
      const diff = c * q;
      if (diff < numberRange) {
        const b = randInt(rng, 1, numberRange - diff);
        const a = b + diff;
        return [`mix:(${a}-${b})/${c}`, "带括号混合运算", `(${a} - ${b}) ÷ ${c} = （ ）`, String(q), `先算括号内 ${a} - ${b} = ${diff}，再算 ${diff} ÷ ${c} = ${q}。`, []];
      }
    }
  }

  const a = randInt(rng, 1, Math.max(1, numberRange - 2));
  const b = randInt(rng, 1, Math.max(1, numberRange - a - 1));
  const c = randInt(rng, 1, Math.max(1, numberRange - a - b));
  const ans = a + b + c;
  return [`mix:${a}+${b}+${c}`, "四则混合运算", `${a} + ${b} + ${c} = （ ）`, String(ans), `先算 ${a} + ${b} = ${a + b}，再算 ${a + b} + ${c} = ${ans}。`, []];
}

function makeExpr(grade, numberRange, rng) {
  const kinds = ["add", "sub"];
  if (grade >= 2 && numberRange >= 10) kinds.push("mul", "div");
  const kind = choice(rng, kinds);
  if (kind === "add") {
    const a = randInt(rng, 1, Math.max(1, numberRange - 1));
    const b = randInt(rng, 1, Math.max(1, numberRange - a));
    return [`${a} + ${b}`, a + b];
  }
  if (kind === "sub") {
    const a = randInt(rng, 2, numberRange);
    const b = randInt(rng, 1, a - 1);
    return [`${a} - ${b}`, a - b];
  }
  if (kind === "mul") {
    const maxF = numberRange <= 100 ? 9 : 25;
    const a = randInt(rng, 2, Math.min(maxF, Math.max(2, Math.floor(numberRange / 2))));
    const b = randInt(rng, 1, Math.max(1, Math.min(maxF, Math.floor(numberRange / a))));
    return [`${a} × ${b}`, a * b];
  }
  const b = randInt(rng, 2, Math.min(9, Math.max(2, Math.floor(numberRange / 2))));
  const q = randInt(rng, 1, Math.max(1, Math.min(20, Math.floor(numberRange / b))));
  const a = b * q;
  return [`${a} ÷ ${b}`, q];
}

function sampleCompare(grade, numberRange, rng) {
  const [lhsExpr, lhsVal] = makeExpr(grade, numberRange, rng);
  const targetRel = weightedChoice(rng, [">", "<", "="], [4, 4, 2]);
  let rhsExpr;
  let rhsVal;
  let rhsExpl;

  if (rng() < 0.5) {
    if (targetRel === "=") rhsVal = lhsVal;
    else if (targetRel === ">") {
      const delta = randInt(rng, 1, Math.max(1, Math.min(10, lhsVal)));
      rhsVal = Math.max(0, lhsVal - delta);
    } else {
      const delta = randInt(rng, 1, Math.max(1, Math.min(10, Math.max(1, numberRange - lhsVal))));
      rhsVal = lhsVal + delta;
    }
    rhsExpr = String(rhsVal);
    rhsExpl = `右边是 ${rhsVal}`;
  } else {
    [rhsExpr, rhsVal] = makeExpr(grade, numberRange, rng);
    if (targetRel === "=") {
      for (let t = 0; t < 15; t += 1) {
        const [ce, cv] = makeExpr(grade, numberRange, rng);
        if (ce !== lhsExpr && cv === lhsVal) {
          rhsExpr = ce;
          rhsVal = cv;
          break;
        }
      }
    }
    rhsExpl = `右边 ${rhsExpr} = ${rhsVal}`;
  }

  if (lhsExpr === rhsExpr) {
    rhsVal = lhsVal + 1;
    rhsExpr = String(rhsVal);
    rhsExpl = `右边是 ${rhsVal}`;
  }

  const sym = lhsVal > rhsVal ? ">" : (lhsVal < rhsVal ? "<" : "=");
  return [
    `cmp:${lhsExpr}?${rhsExpr}`,
    "算式比大小",
    `${lhsExpr} （ ） ${rhsExpr}`,
    sym,
    `左边 ${lhsExpr} = ${lhsVal}，${rhsExpl}，因为 ${lhsVal} ${sym} ${rhsVal}，所以填 ${sym}。`,
    [COMPARE_ZH[sym]],
  ];
}

function sampleMissingTerm(grade, numberRange, carryBorrowMode, rng) {
  const forms =
    carryBorrowMode !== "any" || grade === 1
      ? ["() + b = c", "a + () = c", "() - b = c", "a - () = c"]
      : [
          "() + b = c",
          "a + () = c",
          "() - b = c",
          "a - () = c",
          "() * b = c",
          "a * () = c",
          "() / b = c",
          "a / () = c",
        ];

  for (let t = 0; t < 150; t += 1) {
    const form = choice(rng, forms);
    if (form === "() + b = c" || form === "a + () = c") {
      const a = randInt(rng, 1, Math.max(1, numberRange - 1));
      const b = randInt(rng, 1, Math.max(1, numberRange - a));
      if (!matchesCarryMode(hasAdditionCarry(a, b), carryBorrowMode)) continue;
      return formatMissingTermItem(form, a, b);
    }
    if (form === "() - b = c" || form === "a - () = c") {
      const a = randInt(rng, 2, numberRange);
      const b = randInt(rng, 1, a - 1);
      if (!matchesCarryMode(hasSubtractionBorrow(a, b), carryBorrowMode)) continue;
      return formatMissingTermItem(form, a, b);
    }
    if (form === "() * b = c" || form === "a * () = c") {
      const maxF = numberRange <= 100 ? 9 : 25;
      const a = randInt(rng, 2, Math.min(maxF, Math.max(2, Math.floor(numberRange / 2))));
      const b = randInt(rng, 1, Math.max(1, Math.min(maxF, Math.floor(numberRange / a))));
      return formatMissingTermItem(form, a, b);
    }
    const b = randInt(rng, 2, Math.min(9, Math.max(2, Math.floor(numberRange / 2))));
    const c = randInt(rng, 1, Math.max(1, Math.min(20, Math.floor(numberRange / b))));
    return formatMissingTermItem(form, b * c, b);
  }

  if (carryBorrowMode === "any") {
    const a = randInt(rng, 1, Math.max(1, numberRange - 1));
    const b = randInt(rng, 1, Math.max(1, numberRange - a));
    return formatMissingTermItem(choice(rng, ["() + b = c", "a + () = c"]), a, b);
  }
  if (carryBorrowMode === "none") {
    if (numberRange >= 100) {
      const digits = String(numberRange - 1).length;
      let aVal = 0;
      let bVal = 0;
      let place = 1;
      for (let idx = 0; idx < digits; idx += 1) {
        const da = randInt(rng, 1, 8);
        const db = idx === 1 ? randInt(rng, 1, 9 - da) : randInt(rng, 0, 9 - da);
        aVal += da * place;
        bVal += db * place;
        place *= 10;
      }
      if (aVal + bVal <= numberRange && matchesCarryMode(hasAdditionCarry(aVal, bVal), "none")) {
        return formatMissingTermItem(choice(rng, ["() + b = c", "a + () = c"]), aVal, bVal);
      }
    }
    for (let a = 1; a < Math.min(numberRange, 51); a += 1) {
      for (let b = 1; b <= Math.min(numberRange - a, 50); b += 1) {
        if (matchesCarryMode(hasAdditionCarry(a, b), "none")) {
          return formatMissingTermItem("() + b = c", a, b);
        }
      }
    }
    return null;
  }

  if (numberRange >= 20) {
    const tens = randInt(rng, 0, Math.max(0, Math.floor((numberRange - 19) / 10)));
    const onesA = randInt(rng, 1, 9);
    const a = tens * 10 + onesA;
    const maxOnesB = Math.min(9, numberRange - a);
    const minOnesB = 10 - onesA;
    if (minOnesB <= maxOnesB) {
      const b = randInt(rng, minOnesB, maxOnesB);
      if (matchesCarryMode(hasAdditionCarry(a, b), "force")) {
        return formatMissingTermItem(choice(rng, ["() + b = c", "a + () = c"]), a, b);
      }
    }
  }
  for (let a = 1; a < Math.min(numberRange, 51); a += 1) {
    for (let b = 1; b <= Math.min(numberRange - a, 50); b += 1) {
      if (matchesCarryMode(hasAdditionCarry(a, b), "force")) {
        return formatMissingTermItem("() + b = c", a, b);
      }
    }
  }
  for (let a = 2; a <= Math.min(numberRange, 50); a += 1) {
    for (let b = 1; b < a; b += 1) {
      if (matchesCarryMode(hasSubtractionBorrow(a, b), "force")) {
        return formatMissingTermItem("() - b = c", a, b);
      }
    }
  }
  return null;
}

function sampleDecimal(grade, numberRange, rng) {
  const ops = grade <= 4 ? ["add", "sub"] : ["add", "sub", "mul", "div"];
  const op = choice(rng, ops);
  const scaleDigits = numberRange <= 20 || rng() < 0.65 ? 1 : 2;
  const scale = scaleDigits === 1 ? 10 : 100;
  const maxUnits = Math.min(numberRange * scale, 100000);

  if (op === "add") {
    let aU = randInt(rng, 1, Math.max(1, maxUnits - 2));
    let bU = randInt(rng, 1, Math.max(1, maxUnits - aU));
    for (let t = 0; t < 20; t += 1) {
      if (aU % scale !== 0 || bU % scale !== 0) break;
      aU = randInt(rng, 1, Math.max(1, maxUnits - 2));
      bU = randInt(rng, 1, Math.max(1, maxUnits - aU));
    }
    if (aU % scale === 0 && bU % scale === 0) {
      if (aU + bU < maxUnits) aU += 1;
      else if (aU > 1) aU -= 1;
      else if (bU > 1) bU -= 1;
    }
    const sa = fmtScaledDec(aU, scaleDigits);
    const sb = fmtScaledDec(bU, scaleDigits);
    const sans = fmtScaledDec(aU + bU, scaleDigits);
    return [`dec:${sa}+${sb}`, "小数计算", `${sa} + ${sb} = （ ）`, sans, `小数点对齐相加：${sa} + ${sb} = ${sans}。`, []];
  }

  if (op === "sub") {
    let aU = randInt(rng, 2, Math.max(2, maxUnits));
    let bU = randInt(rng, 1, aU - 1);
    for (let t = 0; t < 20; t += 1) {
      if (aU % scale !== 0 || bU % scale !== 0) break;
      aU = randInt(rng, 2, Math.max(2, maxUnits));
      bU = randInt(rng, 1, aU - 1);
    }
    if (aU % scale === 0 && bU % scale === 0) {
      if (bU > 1) bU -= 1;
      else if (aU < maxUnits) aU += 1;
    }
    const sa = fmtScaledDec(aU, scaleDigits);
    const sb = fmtScaledDec(bU, scaleDigits);
    const sans = fmtScaledDec(aU - bU, scaleDigits);
    return [`dec:${sa}-${sb}`, "小数计算", `${sa} - ${sb} = （ ）`, sans, `小数点对齐相减：${sa} - ${sb} = ${sans}。`, []];
  }

  if (op === "mul") {
    for (let t = 0; t < 50; t += 1) {
      let aTenth = randInt(rng, 2, Math.min(95, numberRange * 10 - 1));
      if (aTenth % 10 === 0) aTenth += 1;
      const bIsInt = rng() < 0.5;
      let bTenth = bIsInt ? randInt(rng, 2, 9) * 10 : randInt(rng, 2, 45);
      if (!bIsInt && bTenth % 10 === 0) bTenth += 2;
      const prodHund = aTenth * bTenth;
      if (prodHund <= numberRange * 100) {
        const sa = fmtScaledDec(aTenth, 1);
        const sb = fmtScaledDec(bTenth, 1);
        const sans = fmtScaledDec(prodHund, 2);
        return [`dec:${sa}*${sb}`, "小数计算", `${sa} × ${sb} = （ ）`, sans, `按整数乘法算出积后再点小数点：${sa} × ${sb} = ${sans}。`, []];
      }
    }
  }

  for (let t = 0; t < 50; t += 1) {
    const qTenth = randInt(rng, 2, Math.min(95, numberRange * 10 - 1));
    const bTenth = rng() < 0.6 ? randInt(rng, 2, 9) * 10 : randInt(rng, 2, 25);
    const aHund = qTenth * bTenth;
    if (aHund <= numberRange * 100) {
      const sa = fmtScaledDec(aHund, 2);
      const sb = fmtScaledDec(bTenth, 1);
      if (sa.includes(".") || sb.includes(".")) {
        const sans = fmtScaledDec(qTenth, 1);
        return [`dec:${sa}/${sb}`, "小数计算", `${sa} ÷ ${sb} = （ ）`, sans, `因为 ${sb} × ${sans} = ${sa}，所以 ${sa} ÷ ${sb} = ${sans}。`, []];
      }
    }
  }

  return ["dec:3.6+1.4", "小数计算", "3.6 + 1.4 = （ ）", "5", "小数点对齐相加：3.6 + 1.4 = 5。", []];
}

function sampleFraction(grade, numberRange, rng) {
  const maxDen = Math.min(12, Math.max(6, numberRange));
  let op;
  if (grade <= 4) op = choice(rng, ["same_add", "same_sub"]);
  else if (grade === 5) op = choice(rng, ["same_add", "same_sub", "diff_add", "diff_sub"]);
  else op = choice(rng, ["same_add", "same_sub", "diff_add", "diff_sub", "mul", "div"]);

  if (op === "same_add" || op === "same_sub") {
    const den = randInt(rng, 3, maxDen);
    if (op === "same_add") {
      const n1 = randInt(rng, 1, den - 1);
      const n2 = randInt(rng, 1, den - 1);
      const ans = fracStr(fracAdd(makeFrac(n1, den), makeFrac(n2, den)));
      return [`frac:${n1}/${den}+${n2}/${den}`, "分数计算", `${n1}/${den} + ${n2}/${den} = （ ）`, ans, `同分母分数相加，分母不变分子相加，约分后得 ${ans}。`, []];
    }
    const n1 = randInt(rng, 2, den - 1);
    const n2 = randInt(rng, 1, n1 - 1);
    const ans = fracStr(fracSub(makeFrac(n1, den), makeFrac(n2, den)));
    return [`frac:${n1}/${den}-${n2}/${den}`, "分数计算", `${n1}/${den} - ${n2}/${den} = （ ）`, ans, `同分母分数相减，分母不变分子相减，约分后得 ${ans}。`, []];
  }

  const d1 = randInt(rng, 2, maxDen);
  const d2 = randInt(rng, 2, maxDen);
  let f1 = makeFrac(randInt(rng, 1, d1 - 1), d1);
  let f2 = makeFrac(randInt(rng, 1, d2 - 1), d2);

  if (op === "diff_add") {
    const ans = fracStr(fracAdd(f1, f2));
    return [`frac:${fracStr(f1)}+${fracStr(f2)}`, "分数计算", `${fracStr(f1)} + ${fracStr(f2)} = （ ）`, ans, `先通分再相加，结果约分为最简分数 ${ans}。`, []];
  }
  if (op === "diff_sub") {
    if (fracCmp(f1, f2) < 0) [f1, f2] = [f2, f1];
    else if (fracCmp(f1, f2) === 0) {
      f1 = makeFrac(d1 - 1, d1);
      f2 = makeFrac(1, d2);
      if (fracCmp(f1, f2) < 0) [f1, f2] = [f2, f1];
    }
    const ans = fracStr(fracSub(f1, f2));
    return [`frac:${fracStr(f1)}-${fracStr(f2)}`, "分数计算", `${fracStr(f1)} - ${fracStr(f2)} = （ ）`, ans, `先通分再相减，结果约分为最简分数 ${ans}。`, []];
  }
  if (op === "mul") {
    const ans = fracStr(fracMul(f1, f2));
    return [`frac:${fracStr(f1)}*${fracStr(f2)}`, "分数计算", `${fracStr(f1)} × ${fracStr(f2)} = （ ）`, ans, `分子相乘作分子，分母相乘作分母，约分后得 ${ans}。`, []];
  }
  const ans = fracStr(fracDiv(f1, f2));
  return [`frac:${fracStr(f1)}/${fracStr(f2)}`, "分数计算", `${fracStr(f1)} ÷ ${fracStr(f2)} = （ ）`, ans, `除以一个分数等于乘它的倒数：${fracStr(f1)} × ${f2.d}/${f2.n} = ${ans}。`, []];
}

function sampleUnitConvert(grade, numberRange, rng) {
  let eligible = UNIT_RULES.filter(
    (rule) => rule[0] <= grade && (numberRange >= 100 || rule[1] <= 100)
  );
  if (eligible.length === 0) {
    eligible = UNIT_RULES.filter((rule) => rule[1] <= 100);
  }
  const [, factor, bigU, smallU, catLabel] = choice(rng, eligible);
  const maxN = Math.min(30, Math.max(5, numberRange >= 100 ? numberRange : Math.min(numberRange, 20)));
  const n = randInt(rng, 1, maxN);
  if (rng() < 0.6) {
    const ans = n * factor;
    return [
      `unit:${n}${bigU}->${smallU}`,
      catLabel,
      `${n} ${bigU} = （ ）${smallU}`,
      String(ans),
      `1 ${bigU} = ${factor} ${smallU}，所以 ${n} ${bigU} = ${n} × ${factor} = ${ans} ${smallU}。`,
      [`${ans}${smallU}`],
    ];
  }
  const smallVal = n * factor;
  return [
    `unit:${smallVal}${smallU}->${bigU}`,
    catLabel,
    `${smallVal} ${smallU} = （ ）${bigU}`,
    String(n),
    `${factor} ${smallU} = 1 ${bigU}，所以 ${smallVal} ${smallU} = ${smallVal} ÷ ${factor} = ${n} ${bigU}。`,
    [`${n}${bigU}`],
  ];
}

export function generateArithmeticDrills({
  grade = 3,
  count = 30,
  operations = null,
  number_range = 100,
  carry_borrow_mode = "any",
  presentation = "horizontal",
  with_remainder = false,
  term = 0,
  rng = Math.random,
} = {}) {
  const normTerm = term === undefined || term === null ? 0 : term;
  if (!isValidInt(normTerm) || (normTerm !== 0 && normTerm !== 1 && normTerm !== 2)) {
    throw new Error(`Invalid term: ${term}. Expected 0, 1, or 2.`);
  }
  const ops = validateInputs(
    grade,
    count,
    operations,
    number_range,
    carry_borrow_mode,
    presentation,
    with_remainder
  );

  const smallPools = new Map();
  if (number_range <= 50) {
    for (const op of ops) {
      if (["add", "sub", "mul", "div", "missing_term"].includes(op)) {
        const pool = buildSmallDomainPool(op, grade, number_range, carry_borrow_mode, with_remainder);
        shuffleInPlace(pool, rng);
        smallPools.set(op, pool);
      }
    }
  }

  const questions = [];
  const warnings = [];
  const seenSigs = new Set();
  const seenPrompts = new Set();
  const seenIds = new Set();
  const exhaustedOps = new Set();
  const consecutiveMisses = new Map(ops.map((op) => [op, 0]));

  let opIdx = 0;
  let attempts = 0;
  const maxGlobalAttempts = Math.max(count * 35, 600);

  while (questions.length < count && exhaustedOps.size < ops.length && attempts < maxGlobalAttempts) {
    const op = ops[opIdx % ops.length];
    opIdx += 1;
    if (exhaustedOps.has(op)) continue;

    attempts += 1;
    let item = null;
    if (smallPools.has(op)) {
      const pool = smallPools.get(op);
      while (pool.length > 0) {
        const cand = pool.pop();
        if (!seenSigs.has(cand[0]) && !seenPrompts.has(cand[2])) {
          item = cand;
          break;
        }
      }
      if (item === null) {
        exhaustedOps.add(op);
        continue;
      }
    } else if (op === "add") {
      item = sampleAdd(number_range, carry_borrow_mode, rng);
    } else if (op === "sub") {
      item = sampleSub(number_range, carry_borrow_mode, rng);
    } else if (op === "mul") {
      item = sampleMul(grade, number_range, rng);
    } else if (op === "div") {
      item = sampleDiv(grade, number_range, with_remainder, rng);
    } else if (op === "mixed") {
      item = sampleMixed(grade, number_range, rng);
    } else if (op === "compare") {
      item = sampleCompare(grade, number_range, rng);
    } else if (op === "missing_term") {
      item = sampleMissingTerm(grade, number_range, carry_borrow_mode, rng);
    } else if (op === "decimal") {
      item = sampleDecimal(grade, number_range, rng);
    } else if (op === "fraction") {
      item = sampleFraction(grade, number_range, rng);
    } else if (op === "unit_convert") {
      item = sampleUnitConvert(grade, number_range, rng);
    }

    if (item === null) {
      exhaustedOps.add(op);
      continue;
    }

    const [sig, category, prompt, answer, explanation, alts] = item;
    if (seenSigs.has(sig) || seenPrompts.has(prompt)) {
      const misses = (consecutiveMisses.get(op) || 0) + 1;
      consecutiveMisses.set(op, misses);
      if (misses >= 120) exhaustedOps.add(op);
      continue;
    }

    consecutiveMisses.set(op, 0);
    seenSigs.add(sig);
    seenPrompts.add(prompt);
    questions.push(makeDrillQuestion(grade, category, prompt, answer, explanation, rng, seenIds, alts, normTerm));
  }

  if (questions.length < count) {
    warnings.push(
      `当前筛选条件下的不重复算式唯一值域上限为 ${questions.length} 题（请求 ${count} 题），已返回全部可用题目。`
    );
  }
  if (ops.length > 1 && questions.length > 1) {
    shuffleInPlace(questions, rng);
  }

  return {
    questions,
    warnings,
    config: {
      grade,
      term: normTerm,
      count: questions.length,
      requested_count: count,
      operations: ops.slice(),
      number_range,
      carry_borrow_mode,
      presentation,
      with_remainder,
    },
  };
}
