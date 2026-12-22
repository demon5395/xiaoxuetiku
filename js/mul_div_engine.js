/**
 * Pure-JS PEP Elementary Multiplication & Division Learning Engine (人教版二上–三上乘除法互动教具与闯关题库).
 */

const CN_DIGITS = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

function numToCnProduct(n) {
  if (n < 10) return `得${CN_DIGITS[n]}`;
  if (n === 10) return "一十";
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  const tensWord = tens === 1 ? "十" : `${CN_DIGITS[tens]}十`;
  return ones === 0 ? tensWord : `${tensWord}${CN_DIGITS[ones]}`;
}

/**
 * Return authentic Chinese multiplication rhyme for integers 1..9, e.g. 2*3 -> "二三得六", 7*3 -> "三七二十一".
 */
export function getPithyRhyme(a, b) {
  const x = Math.max(1, Math.min(9, Math.round(Number(a) || 1)));
  const y = Math.max(1, Math.min(9, Math.round(Number(b) || 1)));
  const small = Math.min(x, y);
  const big = Math.max(x, y);
  const prod = small * big;
  return `${CN_DIGITS[small]}${CN_DIGITS[big]}${numToCnProduct(prod)}`;
}

/**
 * Model PEP Grade 2 Term 1 "几个几相加 -> 乘法算式".
 */
export function buildMultiplicationConcept(groups, perGroup) {
  const g = Math.max(1, Math.min(9, Math.round(Number(groups) || 1)));
  const p = Math.max(1, Math.min(9, Math.round(Number(perGroup) || 1)));
  const total = g * p;
  const addTerms = Array.from({ length: g }, () => String(p)).join(" + ");
  const mulExprs =
    g === p
      ? [`${g} × ${p} = ${total}`]
      : [`${g} × ${p} = ${total}`, `${p} × ${g} = ${total}`];
  const divExprs =
    g === p
      ? [`${total} ÷ ${g} = ${p}`]
      : [`${total} ÷ ${g} = ${p}`, `${total} ÷ ${p} = ${g}`];

  return {
    groups: g,
    perGroup: p,
    total,
    additionExpr: `${addTerms} = ${total}`,
    mulExprs,
    divExprs,
    rhyme: getPithyRhyme(g, p),
    factorsText: `乘数 ${g} × 乘数 ${p} = 积 ${total}（表示 ${g} 个 ${p} 相加）`,
  };
}

/**
 * Model PEP Grade 2 Term 2 "表内除法（平均分 / 包含除）与有余数的除法".
 */
export function buildDivisionConcept(total, divisor, mode = "equal_share") {
  const tot = Math.max(2, Math.min(54, Math.round(Number(total) || 12)));
  const div = Math.max(2, Math.min(9, Math.round(Number(divisor) || 3)));
  const normMode = mode === "grouping" ? "grouping" : "equal_share";
  const quotient = Math.floor(tot / div);
  const remainder = tot % div;
  const expr = remainder > 0 ? `${tot} ÷ ${div} = ${quotient} …… ${remainder}` : `${tot} ÷ ${div} = ${quotient}`;
  const rhyme =
    quotient >= 1 && quotient <= 9 && div >= 1 && div <= 9
      ? getPithyRhyme(div, quotient)
      : "";

  const bucketCount = normMode === "equal_share" ? div : quotient;
  const perBucket = normMode === "equal_share" ? quotient : div;
  const buckets = Array.from({ length: bucketCount }, (_, i) => ({
    index: i + 1,
    count: perBucket,
  }));

  let ruleTip = "";
  if (remainder > 0) {
    ruleTip = `余数小课堂：分完还剩 ${remainder} 个，因为余数 ${remainder} ＜ 除数 ${div}，不够再分出完整 1 份！`;
  } else if (normMode === "equal_share") {
    ruleTip = `平均分（等分除）：把 ${tot} 个物品平均放进 ${div} 个盘子里，每盘放 ${quotient} 个。`;
  } else {
    ruleTip = `包含除（每份几个圈一圈）：每 ${div} 个装 1 袋，${tot} 个里面有 ${quotient} 个 ${div}，可装 ${quotient} 袋。`;
  }

  return {
    total: tot,
    divisor: div,
    quotient,
    remainder,
    mode: normMode,
    divisionTypeLabel: normMode === "equal_share" ? "平均分" : "每份几个装袋",
    expr,
    rhyme,
    buckets,
    leftover: remainder,
    ruleTip,
    formulaParts: {
      dividend: tot,
      divisor: div,
      quotient,
      remainder,
    },
  };
}

export const MUL_DIV_STAGES = Object.freeze({
  mul_meaning: {
    key: "mul_meaning",
    label: "二上·乘法初步认识",
    icon: "🍎",
    tip: "几个相同的数相加，可以用乘法更简便地表示！",
  },
  div_meaning: {
    key: "div_meaning",
    label: "二下·平均分与除法",
    icon: "🍓",
    tip: "平均分和每几个分一份都用除法，用乘法口诀就能很快求出商！",
  },
  remainder: {
    key: "remainder",
    label: "二下·有余数的除法",
    icon: "🧱",
    tip: "平均分后剩下的数叫余数，记住：余数一定要比除数小！",
  },
  multi_digit: {
    key: "multi_digit",
    label: "三上·两位数乘一位数",
    icon: "🚀",
    tip: "把两位数拆成「整十 + 几」，分别乘一位数再加起来，又快又准！",
  },
});

function randInt(rng, min, max) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function shuffleWithRng(arr, rng = Math.random) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function buildUniqueChoiceList(answer, pool, rng) {
  const unique = [answer];
  for (const cand of pool) {
    if (cand && !unique.includes(cand)) {
      unique.push(cand);
      if (unique.length === 4) break;
    }
  }
  let bump = 1;
  while (unique.length < 4) {
    const fallback = String(bump);
    if (!unique.includes(fallback)) unique.push(fallback);
    bump += 1;
  }
  return shuffleWithRng(unique, rng);
}

const SCENE_ITEMS = [
  { icon: "🍎", noun: "苹果", container: "盘" },
  { icon: "🍓", noun: "草莓", container: "盒" },
  { icon: "⭐", noun: "星星贴纸", container: "排" },
  { icon: "🧁", noun: "小蛋糕", container: "盒" },
];

export function generateMulDivChallenge(stageKey = "mul_meaning", { rng = Math.random } = {}) {
  const scene = SCENE_ITEMS[randInt(rng, 0, SCENE_ITEMS.length - 1)];

  if (stageKey === "mul_meaning") {
    const groups = randInt(rng, 2, 6);
    const perGroup = randInt(rng, 2, 7);
    const total = groups * perGroup;
    const rhyme = getPithyRhyme(groups, perGroup);
    const variant = randInt(rng, 0, 2);

    if (variant === 0) {
      const addStr = Array.from({ length: groups }, () => String(perGroup)).join(" + ");
      const answer = `${groups} × ${perGroup} = ${total}`;
      const options = buildUniqueChoiceList(
        answer,
        [
          `${groups} + ${perGroup} = ${groups + perGroup}`,
          `${groups} × ${perGroup + 1} = ${groups * (perGroup + 1)}`,
          `${groups + 1} × ${perGroup} = ${(groups + 1) * perGroup}`,
          `${Math.max(1, groups - 1)} × ${perGroup} = ${Math.max(1, groups - 1) * perGroup}`,
        ],
        rng,
      );
      return {
        id: `md-mul-${Date.now()}-${randInt(rng, 100, 9999)}`,
        stageKey,
        prompt: `有 ${groups} ${scene.container}${scene.noun}，每${scene.container}放 ${perGroup} 个（即 ${addStr}），改写成乘法算式是哪一个？`,
        options,
        answer,
        explanation: `有 ${groups} 个 ${perGroup} 相加，改写成乘法算式是 ${groups} × ${perGroup} = ${total}，口诀「${rhyme}」。`,
        visualSpec: { kind: "groups", groups, perGroup, icon: scene.icon },
      };
    }

    if (variant === 1) {
      const answer = String(total);
      const options = buildUniqueChoiceList(
        answer,
        [
          String(groups + perGroup),
          String(total + perGroup),
          String(Math.max(1, total - perGroup)),
          String(total + 2),
        ],
        rng,
      );
      return {
        id: `md-mul-${Date.now()}-${randInt(rng, 100, 9999)}`,
        stageKey,
        prompt: `摆了 ${groups} 组${scene.noun}，每组有 ${perGroup} 个，用口诀「${rhyme}」算出一共有多少个？`,
        options,
        answer,
        explanation: `求 ${groups} 个 ${perGroup} 一共有多少，用乘法 ${groups} × ${perGroup} = ${total}（个）。`,
        visualSpec: { kind: "groups", groups, perGroup, icon: scene.icon },
      };
    }

    const answer = rhyme;
    const wrongRhyme1 = getPithyRhyme(groups, Math.min(9, perGroup + 1));
    const wrongRhyme2 = getPithyRhyme(Math.min(9, groups + 1), perGroup);
    const wrongRhyme3 = getPithyRhyme(Math.max(1, groups - 1), perGroup);
    return {
      id: `md-mul-${Date.now()}-${randInt(rng, 100, 9999)}`,
      stageKey,
      prompt: `看图算式 ${groups} × ${perGroup} 和 ${perGroup} × ${groups}，都用到了哪一句乘法口诀？`,
      options: buildUniqueChoiceList(answer, [wrongRhyme1, wrongRhyme2, wrongRhyme3, "九九八十一"], rng),
      answer,
      explanation: `乘数 ${groups} 和 ${perGroup} 调换位置积不变，都用口诀「${rhyme}」，结果都是 ${total}。`,
      visualSpec: { kind: "groups", groups, perGroup, icon: scene.icon },
    };
  }

  if (stageKey === "div_meaning") {
    const divisor = randInt(rng, 2, 6);
    const quotient = randInt(rng, 2, 7);
    const total = divisor * quotient;
    const rhyme = getPithyRhyme(divisor, quotient);
    const isEqualShare = rng() < 0.55;

    if (isEqualShare) {
      const answer = `${total} ÷ ${divisor} = ${quotient}`;
      const options = buildUniqueChoiceList(
        answer,
        [
          `${total} - ${divisor} = ${total - divisor}`,
          `${divisor} × ${quotient} = ${total}`,
          `${total} ÷ ${divisor} = ${quotient + 1}`,
          `${total} ÷ ${quotient + 1} = ${divisor}`,
        ],
        rng,
      );
      return {
        id: `md-div-${Date.now()}-${randInt(rng, 100, 9999)}`,
        stageKey,
        prompt: `把 ${total} 个${scene.noun}平均放到 ${divisor} 个盘子里，每盘放几个？应该列哪道除法算式？`,
        options,
        answer,
        explanation: `平均分用除法：总数 ${total} ÷ 份数 ${divisor} = 每份 ${quotient} 个，想口诀「${rhyme}」。`,
        visualSpec: { kind: "division", total, divisor, mode: "equal_share", icon: scene.icon },
      };
    }

    const answer = `${quotient} 份`;
    const options = buildUniqueChoiceList(
      answer,
      [
        `${quotient + 1} 份`,
        `${Math.max(1, quotient - 1)} 份`,
        `${divisor} 份`,
        `${total - divisor} 份`,
      ],
      rng,
    );
    return {
      id: `md-div-${Date.now()}-${randInt(rng, 100, 9999)}`,
      stageKey,
      prompt: `有 ${total} 个${scene.noun}，每 ${divisor} 个装 1 ${scene.container}，一共能装几份？`,
      options,
      answer,
      explanation: `求 ${total} 里面有几个 ${divisor}，用除法 ${total} ÷ ${divisor} = ${quotient}（份），想口诀「${rhyme}」。`,
      visualSpec: { kind: "division", total, divisor, mode: "grouping", icon: scene.icon },
    };
  }

  if (stageKey === "remainder") {
    const divisor = randInt(rng, 3, 6);
    const quotient = randInt(rng, 2, 5);
    const remainder = randInt(rng, 1, divisor - 1);
    const total = divisor * quotient + remainder;
    const askRule = rng() < 0.35;

    if (askRule) {
      const answer = String(divisor - 1);
      return {
        id: `md-rem-${Date.now()}-${randInt(rng, 100, 9999)}`,
        stageKey,
        prompt: `在有余数的除法算式 □ ÷ ${divisor} = ${quotient} …… 余数 中，余数最大只能是几？`,
        options: buildUniqueChoiceList(
          answer,
          [String(divisor), String(divisor + 1), String(Math.max(1, divisor - 2)), String(quotient)],
          rng,
        ),
        answer,
        explanation: `人教版核心规律：余数一定要比除数小！除数是 ${divisor}，所以余数最大是 ${divisor} - 1 = ${divisor - 1}。`,
        visualSpec: { kind: "division", total, divisor, mode: "grouping", icon: "🧱" },
      };
    }

    const answer = `分 ${quotient} 组，剩 ${remainder} 个`;
    const altRem = remainder + 1 < divisor ? remainder + 1 : Math.max(1, remainder - 1);
    const options = buildUniqueChoiceList(
      answer,
      [
        `分 ${Math.max(1, quotient - 1)} 组，剩 ${remainder + divisor} 个`,
        `分 ${quotient + 1} 组，剩 ${remainder} 个`,
        `分 ${quotient} 组，剩 ${altRem} 个`,
        `分 ${quotient + 1} 组，剩 0 个`,
      ],
      rng,
    );
    return {
      id: `md-rem-${Date.now()}-${randInt(rng, 100, 9999)}`,
      stageKey,
      prompt: `有 ${total} 个${scene.noun}，每 ${divisor} 个分 1 组，能分几组？还剩几个？`,
      options,
      answer,
      explanation: `${total} ÷ ${divisor} = ${quotient}（组）…… ${remainder}（个），且余数 ${remainder} ＜ 除数 ${divisor}。`,
      visualSpec: { kind: "division", total, divisor, mode: "grouping", icon: scene.icon },
    };
  }

  // multi_digit (三年级上：两位数乘一位数拆分算)
  const tensDigit = randInt(rng, 1, 4);
  const onesDigit = randInt(rng, 2, 7);
  const tensVal = tensDigit * 10;
  const twoDigit = tensVal + onesDigit;
  const factor = randInt(rng, 2, 6);
  const prod = twoDigit * factor;
  const partTens = tensVal * factor;
  const partOnes = onesDigit * factor;

  const answer = String(prod);
  const wrongForgetTen = tensDigit * factor + partOnes;
  const wrongNoCarry = tensVal * factor + (partOnes % 10);
  const options = buildUniqueChoiceList(
    answer,
    [
      String(wrongForgetTen),
      String(wrongNoCarry === prod ? prod + 10 : wrongNoCarry),
      String(prod + factor),
      String(Math.max(10, prod - 10)),
    ],
    rng,
  );
  return {
    id: `md-md-${Date.now()}-${randInt(rng, 100, 9999)}`,
    stageKey: "multi_digit",
    prompt: `用人教版拆数口算计算 ${twoDigit} × ${factor}（先算 ${tensVal} × ${factor}，再算 ${onesDigit} × ${factor}，最后相加），结果是多少？`,
    options,
    answer,
    explanation: `把 ${twoDigit} 拆成 ${tensVal} + ${onesDigit}：${tensVal} × ${factor} = ${partTens}，${onesDigit} × ${factor} = ${partOnes}，合起来 ${partTens} + ${partOnes} = ${prod}。`,
    visualSpec: { kind: "split_mul", twoDigit, tensVal, onesDigit, factor, partTens, partOnes, prod },
  };
}

export function checkMulDivAnswer(challenge, chosen) {
  const cleanChosen = String(chosen ?? "").trim();
  const isCorrect = cleanChosen === challenge.answer;
  return {
    isCorrect,
    feedbackText: isCorrect
      ? `🎉 答对啦！${challenge.explanation}`
      : `💡 再想想哦：正确答案是「${challenge.answer}」。${challenge.explanation}`,
  };
}
