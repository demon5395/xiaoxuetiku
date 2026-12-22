/**
 * Pure-JS unified quiz & paper question assembler over chunked JSON banks.
 * Mirrors backend/generator.py and backend/models.py in pure JS.
 */

export const SUBJECTS = ["chinese", "math", "english", "science", "morality"];
export const DIFFICULTIES = ["basic", "advanced", "olympiad"];
export const QUESTION_TYPES = ["single_choice", "true_false", "fill_blank"];

const VALID_QUIZ_DIFFICULTIES = new Set(["basic", "advanced", "mixed"]);
const MAX_QUIZ_COUNT = 30;
const MAX_PAPER_COUNT = 60;
const ID_PREFIXES = {
  chinese: "chi",
  math: "mth",
  english: "eng",
  science: "sci",
  morality: "mor",
};

function isStrictInt(value) {
  return typeof value === "number" && Number.isInteger(value) && Number.isFinite(value);
}

function isNonEmptyStr(value) {
  return typeof value === "string" && value.trim() !== "";
}

function normalizeOption(opt) {
  return opt.trim().replace(/\s+/g, " ");
}

function randomInt(rng, min, max) {
  const r = rng();
  return Math.floor(r * (max - min + 1)) + min;
}

function shuffleArray(arr, rng = Math.random) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function sampleDistinct(items, k, rng = Math.random) {
  const pool = shuffleArray(items, rng);
  return pool.slice(0, k);
}

function nextHex8(rng = Math.random) {
  const val = Math.floor(rng() * 0x100000000) >>> 0;
  return val.toString(16).padStart(8, "0");
}

export function copyQuestion(q) {
  if (!q || typeof q !== "object" || Array.isArray(q)) {
    throw new Error("题目数据必须是字典对象");
  }
  const copied = { ...q };
  if (Array.isArray(copied.options)) copied.options = copied.options.slice();
  if (Array.isArray(copied.acceptable_answers)) {
    copied.acceptable_answers = copied.acceptable_answers.slice();
  }
  if (copied.visual && typeof copied.visual === "object" && !Array.isArray(copied.visual)) {
    copied.visual = { ...copied.visual };
  }
  return copied;
}

export function validateQuestion(q) {
  if (!q || typeof q !== "object" || Array.isArray(q)) {
    throw new Error("Question must be a dict");
  }
  const required = [
    "id",
    "grade",
    "subject",
    "category",
    "difficulty",
    "question_type",
    "prompt",
    "options",
    "answer",
    "acceptable_answers",
    "explanation",
    "stars_reward",
    "visual",
  ];
  const missing = required.filter((k) => !(k in q));
  if (missing.length > 0) {
    throw new Error(`Question missing required fields: ${missing.join(", ")}`);
  }
  for (const field of ["id", "category", "prompt", "explanation"]) {
    if (!isNonEmptyStr(q[field])) {
      throw new Error(`Field '${field}' must be a non-empty string`);
    }
  }
  if (!isStrictInt(q.grade) || q.grade < 1 || q.grade > 6) {
    throw new Error("Field 'grade' must be an int between 1 and 6");
  }
  const qTerm = q.term ?? 0;
  if (!isStrictInt(qTerm) || (qTerm !== 0 && qTerm !== 1 && qTerm !== 2)) {
    throw new Error("Field 'term' must be 0, 1, or 2");
  }
  if (!SUBJECTS.includes(q.subject)) {
    throw new Error(`Invalid subject: ${JSON.stringify(q.subject)}`);
  }
  if (!DIFFICULTIES.includes(q.difficulty)) {
    throw new Error(`Invalid difficulty: ${JSON.stringify(q.difficulty)}`);
  }
  if (!QUESTION_TYPES.includes(q.question_type)) {
    throw new Error(`Invalid question_type: ${JSON.stringify(q.question_type)}`);
  }
  const expectedStars = q.difficulty === "olympiad" ? 2 : 1;
  if (!isStrictInt(q.stars_reward) || q.stars_reward !== expectedStars) {
    throw new Error(`Field 'stars_reward' must be ${expectedStars} for difficulty ${q.difficulty}`);
  }
  if (!Array.isArray(q.options)) {
    throw new Error("Field 'options' must be a list");
  }
  if (q.question_type === "single_choice") {
    if (q.options.length !== 4 || !q.options.every(isNonEmptyStr)) {
      throw new Error("single_choice must have exactly 4 non-empty string options");
    }
    const normSet = new Set(q.options.map(normalizeOption));
    if (normSet.size !== 4) {
      throw new Error("single_choice options must be distinct");
    }
    if (typeof q.answer !== "string" || !q.options.includes(q.answer)) {
      throw new Error("single_choice answer must be one of the options");
    }
  } else if (q.question_type === "true_false") {
    if (q.options.length !== 2 || q.options[0] !== "对" || q.options[1] !== "错") {
      throw new Error("true_false options must be ['对', '错']");
    }
    if (q.answer !== "对" && q.answer !== "错") {
      throw new Error("true_false answer must be '对' or '错'");
    }
  } else if (q.question_type === "fill_blank") {
    if (q.options.length !== 0) {
      throw new Error("fill_blank options must be []");
    }
    if (!isNonEmptyStr(q.answer)) {
      throw new Error("fill_blank answer must be a non-empty string");
    }
  }
  if (!Array.isArray(q.acceptable_answers) || !q.acceptable_answers.every(isNonEmptyStr)) {
    throw new Error("Field 'acceptable_answers' must be a list of non-empty strings");
  }
  if (q.visual !== null && q.visual !== undefined) {
    if (typeof q.visual !== "object" || Array.isArray(q.visual) || q.visual.type !== "clock") {
      throw new Error("Invalid visual object");
    }
    if (!isStrictInt(q.visual.hour) || q.visual.hour < 1 || q.visual.hour > 12) {
      throw new Error("Clock visual 'hour' must be an int between 1 and 12");
    }
    if (!isStrictInt(q.visual.minute) || (q.visual.minute !== 0 && q.visual.minute !== 30)) {
      throw new Error("Clock visual 'minute' must be 0 or 30");
    }
  }
  return q;
}

export function gradeFallbackOrder(grade) {
  const order = [grade];
  for (let offset = 1; offset < 6; offset += 1) {
    const low = grade - offset;
    const high = grade + offset;
    if (low >= 1 && low <= 6) order.push(low);
    if (high >= 1 && high <= 6) order.push(high);
  }
  return order;
}

function stableVisualKey(visual) {
  if (visual === null || visual === undefined) return "null";
  const keys = Object.keys(visual).sort();
  const ordered = {};
  for (const k of keys) ordered[k] = visual[k];
  return JSON.stringify(ordered);
}

function dedupKey(q) {
  return `${q.prompt}\u0000${stableVisualKey(q.visual)}`;
}

function deriveIdPrefix(q) {
  if (typeof q.id === "string" && q.id.includes("-g")) {
    return q.id.split("-g", 1)[0];
  }
  return ID_PREFIXES[String(q.subject || "")] || "q";
}

function prepareQuestion(rawQ, seenIds, rng) {
  const q = copyQuestion(rawQ);
  if (seenIds.has(q.id)) {
    const prefix = deriveIdPrefix(q);
    const grade = q.grade || 1;
    let newId = `${prefix}-g${grade}-${nextHex8(rng)}`;
    while (seenIds.has(newId)) {
      newId = `${prefix}-g${grade}-${nextHex8(rng)}`;
    }
    q.id = newId;
  }
  if (q.question_type === "single_choice") {
    q.options = shuffleArray(q.options, rng);
    if (!q.options.includes(q.answer)) {
      throw new Error(`single_choice answer ${q.answer} missing from options`);
    }
  }
  return validateQuestion(q);
}

function validateQuizArgs(grade, subject, difficulty, count, olympiadRatio, maxCount, term = 0) {
  if (!isStrictInt(grade) || grade < 1 || grade > 6) {
    throw new Error(`Invalid grade: ${grade}. Expected an int between 1 and 6.`);
  }
  if (!isStrictInt(term) || (term !== 0 && term !== 1 && term !== 2)) {
    throw new Error(`Invalid term: ${term}. Expected 0, 1, or 2.`);
  }
  if (typeof subject !== "string" || (subject !== "all" && !SUBJECTS.includes(subject))) {
    throw new Error(`Invalid subject: ${subject}.`);
  }
  if (typeof difficulty !== "string" || !VALID_QUIZ_DIFFICULTIES.has(difficulty)) {
    throw new Error(`Invalid difficulty: ${difficulty}.`);
  }
  if (!isStrictInt(count) || count < 1 || count > maxCount) {
    throw new Error(`Invalid count: ${count}. Expected an int between 1 and ${maxCount}.`);
  }
  if (typeof olympiadRatio !== "number" || !Number.isFinite(olympiadRatio) || olympiadRatio < 0 || olympiadRatio > 1) {
    throw new Error(`Invalid olympiad_ratio: ${olympiadRatio}. Expected a float between 0.0 and 1.0.`);
  }
  return olympiadRatio;
}

function computeSubjectQuotas(subject, count, rng) {
  if (subject !== "all") {
    return [[subject, count]];
  }
  const base = Math.floor(count / SUBJECTS.length);
  const rem = count % SUBJECTS.length;
  const extras = rem > 0 ? new Set(sampleDistinct(SUBJECTS, rem, rng)) : new Set();
  const out = [];
  for (const subj of SUBJECTS) {
    const part = base + (extras.has(subj) ? 1 : 0);
    if (part > 0) out.push([subj, part]);
  }
  return out;
}

function computeMathSplit(mathCount, ratio) {
  if (mathCount <= 0) return [0, 0];
  let olympiadCount = Math.round(mathCount * ratio);
  if (ratio > 0 && mathCount >= 2) {
    olympiadCount = Math.max(1, olympiadCount);
  }
  olympiadCount = Math.max(0, Math.min(mathCount, olympiadCount));
  return [mathCount - olympiadCount, olympiadCount];
}

function splitDifficultyQuota(difficulty, total, rng) {
  if (total <= 0) return [];
  if (difficulty === "basic" || difficulty === "advanced") {
    return [[difficulty, total]];
  }
  const half = Math.floor(total / 2);
  const rem = total % 2;
  let basicCount = half;
  let advCount = half;
  if (rem > 0) {
    if (randomInt(rng, 0, 1) === 0) basicCount += 1;
    else advCount += 1;
  }
  const out = [];
  if (basicCount > 0) out.push(["basic", basicCount]);
  if (advCount > 0) out.push(["advanced", advCount]);
  return out;
}

function candidateTargets(slot, grade, difficulty) {
  const grades = gradeFallbackOrder(grade);
  if (slot === "math_olympiad") {
    return grades.map((g) => [g, "olympiad"]);
  }
  const otherDiff = difficulty === "basic" ? "advanced" : "basic";
  const targets = [];
  for (const g of grades) {
    targets.push([g, difficulty]);
    targets.push([g, otherDiff]);
  }
  return targets;
}

export function createQuizEngine({ loadBank, loadOlympiadBank, rng = Math.random } = {}) {
  if (typeof loadBank !== "function" || typeof loadOlympiadBank !== "function") {
    throw new Error("createQuizEngine requires loadBank and loadOlympiadBank");
  }

  async function fetchSlotPool(slot, candGrade, candDiff, failedKeys) {
    const failKey = slot === "math_olympiad" ? `olympiad_${candGrade}` : `${slot}_${candGrade}`;
    if (failedKeys && failedKeys.has(failKey)) {
      throw failedKeys.get(failKey);
    }
    if (slot === "math_olympiad") {
      const bank = await loadOlympiadBank(candGrade);
      return Array.isArray(bank?.questions) ? bank.questions : [];
    }
    const subj = slot === "math_core" ? "math" : slot;
    const bank = await loadBank(subj, candGrade);
    return Array.isArray(bank?.[candDiff]) ? bank[candDiff] : [];
  }

  async function collectSlotQuestions(slot, grade, difficulty, needed, seenKeys, seenIds, failedKeys, term = 0) {
    if (needed <= 0) return [];
    const collected = [];
    const targets = candidateTargets(slot, grade, difficulty);

    for (const [candGrade, candDiff] of targets) {
      if (collected.length >= needed) break;
      const pool = await fetchSlotPool(slot, candGrade, candDiff, failedKeys);
      if (!pool || pool.length === 0) continue;

      const targetTerm = candGrade === grade ? term : 0;
      const filteredPool =
        targetTerm === 1 || targetTerm === 2
          ? pool.filter((q) => {
              const qt = Number(q?.term ?? 0);
              return qt === 0 || qt === targetTerm;
            })
          : pool;
      if (filteredPool.length === 0) continue;

      let ordered = shuffleArray(filteredPool, rng);
      if (targetTerm === 1 || targetTerm === 2) {
        const exact = ordered.filter((q) => Number(q?.term ?? 0) === targetTerm);
        const general = ordered.filter((q) => Number(q?.term ?? 0) !== targetTerm);
        ordered = [...exact, ...general];
      }
      for (const item of ordered) {
        const key = dedupKey(item);
        if (seenKeys.has(key)) continue;
        const prepared = prepareQuestion(item, seenIds, rng);
        seenKeys.add(key);
        seenIds.add(prepared.id);
        collected.push(prepared);
        if (collected.length >= needed) break;
      }
    }
    return collected;
  }

  async function generateQuestions(
    { grade, term = 0, subject = "all", difficulty = "mixed", count = 10, olympiad_ratio = 0.2 },
    maxCount
  ) {
    const normTerm = term === undefined || term === null ? 0 : term;
    const ratio = validateQuizArgs(grade, subject, difficulty, count, olympiad_ratio, maxCount, normTerm);
    const quotas = computeSubjectQuotas(subject, count, rng);

    // Pre-warm all needed primary-grade banks in parallel so multi-subject quizzes
    // complete in 1 network round-trip instead of sequential waterfalls.
    const warmupEntries = [];
    for (const [subj, subjCount] of quotas) {
      if (subjCount <= 0) continue;
      if (subj === "math") {
        const [coreCount, olympiadCount] = computeMathSplit(subjCount, ratio);
        if (coreCount > 0) warmupEntries.push(["math_core_" + grade, loadBank("math", grade)]);
        if (olympiadCount > 0) warmupEntries.push(["olympiad_" + grade, loadOlympiadBank(grade)]);
      } else {
        warmupEntries.push([`${subj}_${grade}`, loadBank(subj, grade)]);
      }
    }
    const failedKeys = new Map();
    if (warmupEntries.length > 0) {
      const settled = await Promise.allSettled(warmupEntries.map(([, p]) => p));
      settled.forEach((res, i) => {
        if (res.status === "rejected") {
          failedKeys.set(warmupEntries[i][0], res.reason);
        }
      });
    }

    const seenKeys = new Set();
    const seenIds = new Set();
    const questions = [];

    for (const [subj, subjCount] of quotas) {
      if (subj === "math") {
        const [coreCount, olympiadCount] = computeMathSplit(subjCount, ratio);
        for (const [diffName, part] of splitDifficultyQuota(difficulty, coreCount, rng)) {
          const picked = await collectSlotQuestions(
            "math_core",
            grade,
            diffName,
            part,
            seenKeys,
            seenIds,
            failedKeys,
            normTerm
          );
          questions.push(...picked);
        }
        if (olympiadCount > 0) {
          const pickedOly = await collectSlotQuestions(
            "math_olympiad",
            grade,
            "olympiad",
            olympiadCount,
            seenKeys,
            seenIds,
            failedKeys,
            normTerm
          );
          questions.push(...pickedOly);
        }
      } else {
        for (const [diffName, part] of splitDifficultyQuota(difficulty, subjCount, rng)) {
          const picked = await collectSlotQuestions(
            subj,
            grade,
            diffName,
            part,
            seenKeys,
            seenIds,
            failedKeys,
            normTerm
          );
          questions.push(...picked);
        }
      }
    }

    return shuffleArray(questions, rng);
  }

  return {
    generateQuiz(params) {
      return generateQuestions(
        {
          grade: params?.grade,
          term: params?.term ?? 0,
          subject: params?.subject ?? "all",
          difficulty: params?.difficulty ?? "mixed",
          count: params?.count ?? 10,
          olympiad_ratio: params?.olympiad_ratio ?? 0.2,
        },
        MAX_QUIZ_COUNT
      );
    },
    generatePaperQuestions(params) {
      return generateQuestions(
        {
          grade: params?.grade,
          term: params?.term ?? 0,
          subject: params?.subject ?? "all",
          difficulty: params?.difficulty ?? "mixed",
          count: params?.count ?? 20,
          olympiad_ratio: params?.olympiad_ratio ?? 0.0,
        },
        MAX_PAPER_COUNT
      );
    },
  };
}
