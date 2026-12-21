/**
 * Pure-JS exact rational 24-point solver, card step-merger, and graded puzzle dealer.
 */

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

export function makeFrac(n, d = 1) {
  if (d === 0) throw new Error("Division by zero");
  const sign = d < 0 ? -1 : 1;
  const g = gcd(n, d);
  return { n: (n / g) * sign, d: Math.abs(d / g) };
}

export function addFrac(a, b) {
  return makeFrac(a.n * b.d + b.n * a.d, a.d * b.d);
}

export function subFrac(a, b) {
  return makeFrac(a.n * b.d - b.n * a.d, a.d * b.d);
}

export function mulFrac(a, b) {
  return makeFrac(a.n * b.n, a.d * b.d);
}

export function divFrac(a, b) {
  if (b.n === 0) return null;
  return makeFrac(a.n * b.d, a.d * b.n);
}

export function isTwentyFour(f) {
  return f && f.d === 1 && f.n === 24;
}

export function formatFrac(f) {
  if (!f) return "";
  return f.d === 1 ? String(f.n) : `${f.n}/${f.d}`;
}

export const OP_SYMBOLS = Object.freeze({
  "+": "+",
  "-": "-",
  "*": "×",
  "/": "÷",
});

export function applyOperationStep(cards, idxA, op, idxB) {
  if (!Array.isArray(cards) || idxA === idxB) {
    return { ok: false, error: "请选择两张不同的牌" };
  }
  const a = cards[idxA];
  const b = cards[idxB];
  if (!a || !b) {
    return { ok: false, error: "选择的卡牌无效" };
  }

  let res = null;
  if (op === "+") res = addFrac(a.value, b.value);
  else if (op === "-") res = subFrac(a.value, b.value);
  else if (op === "*") res = mulFrac(a.value, b.value);
  else if (op === "/") res = divFrac(a.value, b.value);
  else return { ok: false, error: "不支持的运算符号" };

  if (!res) {
    return { ok: false, error: "0 不能当除数哦，换一个算式试试吧！" };
  }

  const label = formatFrac(res);
  const wrapA = a.hasOp ? `(${a.expr})` : a.expr;
  const wrapB = b.hasOp ? `(${b.expr})` : b.expr;
  const sym = OP_SYMBOLS[op] || op;
  const expr = `${wrapA} ${sym} ${wrapB}`;

  const merged = {
    id: `m-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    value: res,
    label,
    expr,
    hasOp: true,
    stepText: `${a.label} ${sym} ${b.label} = ${label}`,
    isMerged: true,
  };

  const remaining = [];
  for (let i = 0; i < cards.length; i += 1) {
    if (i === idxA || i === idxB) continue;
    remaining.push(cards[i]);
  }
  const insertAt = Math.min(idxA, idxB);
  remaining.splice(insertAt, 0, merged);

  return { ok: true, cards: remaining, merged };
}

function searchSolution(nodes, integerOnly) {
  if (nodes.length === 1) {
    return isTwentyFour(nodes[0].value)
      ? { expression: nodes[0].expr, steps: nodes[0].steps, hasFractionStep: nodes[0].hasFrac }
      : null;
  }

  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = nodes[i];
      const b = nodes[j];
      const rest = nodes.filter((_, idx) => idx !== i && idx !== j);

      const candidates = [
        [addFrac(a.value, b.value), "+", a, b],
        [subFrac(a.value, b.value), "-", a, b],
        [subFrac(b.value, a.value), "-", b, a],
        [mulFrac(a.value, b.value), "*", a, b],
      ];
      const d1 = divFrac(a.value, b.value);
      if (d1) candidates.push([d1, "/", a, b]);
      const d2 = divFrac(b.value, a.value);
      if (d2) candidates.push([d2, "/", b, a]);

      for (const [val, op, left, right] of candidates) {
        if (integerOnly && (val.d !== 1 || val.n < 0)) continue;
        const sym = OP_SYMBOLS[op];
        const leftStr = left.hasOp ? `(${left.expr})` : left.expr;
        const rightStr = right.hasOp ? `(${right.expr})` : right.expr;
        const nextNode = {
          value: val,
          expr: `${leftStr} ${sym} ${rightStr}`,
          hasOp: true,
          hasFrac: left.hasFrac || right.hasFrac || val.d !== 1,
          steps: [
            ...left.steps,
            ...right.steps,
            `${formatFrac(left.value)} ${sym} ${formatFrac(right.value)} = ${formatFrac(val)}`,
          ],
        };
        const found = searchSolution([...rest, nextNode], integerOnly);
        if (found) return found;
      }
    }
  }
  return null;
}

export function solveTwentyFour(numbers) {
  if (!Array.isArray(numbers) || numbers.length !== 4) return null;
  const nodes = numbers.map((num) => ({
    value: makeFrac(Number(num), 1),
    expr: String(num),
    hasOp: false,
    hasFrac: false,
    steps: [],
  }));
  // Prefer non-negative integer intermediate steps first (much friendlier for kids).
  return searchSolution(nodes, true) || searchSolution(nodes, false);
}

const CURATED_PUZZLES = {
  easy: [
    [1, 2, 3, 4],
    [1, 3, 4, 6],
    [2, 3, 4, 6],
    [2, 4, 6, 8],
    [3, 4, 4, 6],
    [1, 1, 3, 8],
    [2, 2, 3, 8],
    [3, 5, 7, 1],
    [4, 5, 6, 9],
    [1, 2, 6, 6],
    [2, 2, 4, 6],
    [3, 3, 6, 6],
    [4, 6, 8, 8],
    [2, 5, 6, 8],
    [3, 6, 6, 8],
  ],
  medium: [
    [2, 5, 7, 9],
    [3, 4, 7, 8],
    [2, 7, 8, 9],
    [3, 6, 7, 9],
    [5, 6, 7, 8],
    [1, 6, 6, 8],
    [3, 5, 6, 9],
    [2, 3, 5, 9],
    [4, 7, 8, 9],
    [2, 6, 7, 9],
    [3, 5, 8, 9],
    [4, 5, 7, 8],
    [2, 4, 7, 9],
    [3, 7, 8, 9],
    [1, 7, 8, 9],
  ],
  hard: [
    [3, 3, 8, 8],
    [1, 5, 5, 5],
    [4, 4, 7, 7],
    [1, 4, 5, 6],
    [3, 3, 7, 7],
    [2, 7, 7, 10],
    [1, 3, 4, 6],
    [2, 2, 11, 11],
    [5, 5, 5, 9],
    [4, 4, 10, 10],
    [1, 6, 6, 8],
    [2, 3, 5, 12],
  ],
};

function shuffledCopy(arr, rng) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function dealTwentyFourPuzzle(difficulty = "easy", { excludeKey = "", rng = Math.random } = {}) {
  const pool = CURATED_PUZZLES[difficulty] || CURATED_PUZZLES.easy;
  const candidates = [];
  for (const nums of pool) {
    const sig = nums.slice().sort((a, b) => a - b).join(",");
    if (sig !== excludeKey) candidates.push(nums);
  }

  // Mix curated sets (75% chance) with fresh solvable random deals for variety.
  if (candidates.length > 0 && rng() < 0.75) {
    const picked = candidates[Math.floor(rng() * candidates.length)];
    const solution = solveTwentyFour(picked);
    const numbers = shuffledCopy(picked, rng);
    return {
      key: picked.slice().sort((a, b) => a - b).join(","),
      difficulty,
      numbers,
      solution,
    };
  }

  const maxCard = difficulty === "easy" ? 9 : difficulty === "medium" ? 10 : 12;
  for (let t = 0; t < 160; t += 1) {
    const nums = [
      Math.floor(rng() * maxCard) + 1,
      Math.floor(rng() * maxCard) + 1,
      Math.floor(rng() * maxCard) + 1,
      Math.floor(rng() * maxCard) + 1,
    ];
    const sig = nums.slice().sort((a, b) => a - b).join(",");
    if (sig === excludeKey) continue;
    const sol = solveTwentyFour(nums);
    if (!sol) continue;
    if (difficulty !== "hard" && sol.hasFractionStep) continue;
    return {
      key: sig,
      difficulty,
      numbers: nums,
      solution: sol,
    };
  }

  const fallback = candidates[0] || pool[0];
  return {
    key: fallback.slice().sort((a, b) => a - b).join(","),
    difficulty,
    numbers: shuffledCopy(fallback, rng),
    solution: solveTwentyFour(fallback),
  };
}
