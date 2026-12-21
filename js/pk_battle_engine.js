/**
 * Pure-JS 2-Player Same-Screen PK Battle Engine (口算抢答 / 24点竞速).
 */

import { dealTwentyFourPuzzle } from "./twenty_four_engine.js?v=c2e31204e0";

function randInt(rng, min, max) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function shuffled(arr, rng = Math.random) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function buildArithChoices(correct, rng) {
  const set = new Set([correct]);
  const offsets = [-10, -4, -3, -2, -1, 1, 2, 3, 4, 10];
  let guard = 0;
  while (set.size < 4 && guard < 40) {
    guard += 1;
    const cand = correct + offsets[randInt(rng, 0, offsets.length - 1)];
    if (cand >= 0 && cand !== correct) {
      set.add(cand);
    }
  }
  let extra = 1;
  while (set.size < 4) {
    if (!set.has(correct + extra)) set.add(correct + extra);
    extra += 1;
  }
  return shuffled(Array.from(set, (n) => String(n)), rng);
}

function makeArithmeticPkRound(rng) {
  const kind = randInt(rng, 0, 3);
  let prompt;
  let ans;
  if (kind === 0) {
    const a = randInt(rng, 11, 68);
    const b = randInt(rng, 8, 99 - a);
    ans = a + b;
    prompt = `${a} + ${b} = ?`;
  } else if (kind === 1) {
    const a = randInt(rng, 25, 95);
    const b = randInt(rng, 7, a - 4);
    ans = a - b;
    prompt = `${a} - ${b} = ?`;
  } else if (kind === 2) {
    const a = randInt(rng, 2, 9);
    const b = randInt(rng, 2, 9);
    ans = a * b;
    prompt = `${a} × ${b} = ?`;
  } else {
    const b = randInt(rng, 2, 9);
    const q = randInt(rng, 2, 9);
    ans = q;
    prompt = `${b * q} ÷ ${b} = ?`;
  }
  return {
    type: "arithmetic",
    prompt,
    answer: String(ans),
    options: buildArithChoices(ans, rng),
  };
}

export function generatePkRounds(mode = "arithmetic", count = 6, { rng = Math.random } = {}) {
  const rounds = [];
  if (mode === "twenty_four") {
    const seen = new Set();
    for (let i = 0; i < count; i += 1) {
      const puzzle = dealTwentyFourPuzzle(i < 2 ? "easy" : "medium", { rng });
      if (seen.has(puzzle.key) && i < 10) {
        // Keep diverse rounds cleanly.
      }
      seen.add(puzzle.key);
      rounds.push({
        type: "twenty_four",
        numbers: puzzle.numbers,
        expression: puzzle.solution.expression,
        steps: puzzle.solution.steps,
      });
    }
    return rounds;
  }

  for (let i = 0; i < count; i += 1) {
    rounds.push(makeArithmeticPkRound(rng));
  }
  return rounds;
}
