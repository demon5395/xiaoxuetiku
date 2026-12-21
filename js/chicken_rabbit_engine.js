/**
 * Pure-JS Chicken-and-Rabbit (鸡兔同笼) scenario generator, visual leg-lift simulator,
 * and interactive guess diagnostician.
 */

export const CHICKEN_RABBIT_SCENARIOS = Object.freeze({
  classic: {
    key: "classic",
    label: "经典鸡兔笼",
    nameA: "小鸡",
    nameB: "小兔",
    iconA: "🐔",
    iconB: "🐰",
    legsA: 2,
    legsB: 4,
    itemUnit: "只",
    headLabel: "个头",
    measureLabel: "条腿",
    totalTargetLabel: "总头数",
    measureTargetLabel: "总腿数",
    perUnitLabel: "条腿",
    liftVerb: "抬起 2 条腿（小鸡就腾空飞起来啦！）",
    buildPrompt(totalItems, totalMeasure) {
      return `草地围栏里关着小鸡和小兔，数一数一共有 ${totalItems} 个头，${totalMeasure} 条腿。笼子里各有几只小鸡、几只小兔？`;
    },
  },
  vehicles: {
    key: "vehicles",
    label: "车棚数轮子",
    nameA: "自行车",
    nameB: "三轮车",
    iconA: "🚲",
    iconB: "🛺",
    legsA: 2,
    legsB: 3,
    itemUnit: "辆",
    headLabel: "辆车",
    measureLabel: "个轮子",
    totalTargetLabel: "总车数",
    measureTargetLabel: "总轮子数",
    perUnitLabel: "个轮子",
    liftVerb: "每辆车先拆下 2 个轮子",
    buildPrompt(totalItems, totalMeasure) {
      return `校园车棚里停着自行车和三轮车共 ${totalItems} 辆，一共有 ${totalMeasure} 个轮子。自行车和三轮车各有几辆？`;
    },
  },
  boats: {
    key: "boats",
    label: "公园划船记",
    nameA: "小船",
    nameB: "大船",
    iconA: "🛶",
    iconB: "🚢",
    legsA: 4,
    legsB: 6,
    itemUnit: "条",
    headLabel: "条船",
    measureLabel: "位同学",
    totalTargetLabel: "总船数",
    measureTargetLabel: "总人数",
    perUnitLabel: "人",
    liftVerb: "假设每条船上先坐 4 位同学",
    buildPrompt(totalItems, totalMeasure) {
      return `同学们去公园划船，一共租了 ${totalItems} 条船，刚好坐满 ${totalMeasure} 位同学（小船坐 4 人，大船坐 6 人）。大船和小船各租了几条？`;
    },
  },
  ocean: {
    key: "ocean",
    label: "海底动物园",
    nameA: "小海龟",
    nameB: "小章鱼",
    iconA: "🐢",
    iconB: "🐙",
    legsA: 4,
    legsB: 8,
    itemUnit: "只",
    headLabel: "只小动物",
    measureLabel: "条腿",
    totalTargetLabel: "总只数",
    measureTargetLabel: "总腿数",
    perUnitLabel: "条腿",
    liftVerb: "每只小动物先收起 4 条腿",
    buildPrompt(totalItems, totalMeasure) {
      return `水族馆里住着小海龟（4 条腿）和小章鱼（8 条腿），共有 ${totalItems} 只，合计 ${totalMeasure} 条腿。小海龟和小章鱼各有几只？`;
    },
  },
});

const DIFFICULTY_RANGES = {
  easy: { min: 2, max: 6 },
  medium: { min: 4, max: 13 },
  hard: { min: 8, max: 24 },
};

function randInt(rng, min, max) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export function computeRaiseLegsSimulation(countA, countB, legsA, legsB) {
  const totalItems = countA + countB;
  const totalMeasure = countA * legsA + countB * legsB;
  const liftedTotal = totalItems * legsA;
  const remainingMeasure = totalMeasure - liftedTotal;
  const remainingPerB = legsB - legsA;
  const solvedB = Math.floor(remainingMeasure / remainingPerB);
  const solvedA = totalItems - solvedB;
  return {
    totalItems,
    totalMeasure,
    liftedTotal,
    remainingMeasure,
    remainingPerB,
    solvedB,
    solvedA,
  };
}

export function generateChickenRabbitCase(
  scenarioKey = "classic",
  difficulty = "easy",
  { rng = Math.random } = {},
) {
  const scenario = CHICKEN_RABBIT_SCENARIOS[scenarioKey] || CHICKEN_RABBIT_SCENARIOS.classic;
  const range = DIFFICULTY_RANGES[difficulty] || DIFFICULTY_RANGES.easy;

  let countA = randInt(rng, range.min, range.max);
  let countB = randInt(rng, range.min, range.max);
  if (difficulty === "easy" && countA + countB > 10) {
    countA = randInt(rng, 2, 5);
    countB = randInt(rng, 2, 10 - countA);
  }

  const sim = computeRaiseLegsSimulation(countA, countB, scenario.legsA, scenario.legsB);
  const { totalItems, totalMeasure, liftedTotal, remainingMeasure, remainingPerB } = sim;

  const steps = [
    `第 1 步（全部假想成${scenario.nameA}）：假设 ${totalItems} ${scenario.itemUnit}全都是${scenario.nameA}，共有 ${totalItems} × ${scenario.legsA} = ${liftedTotal} ${scenario.measureLabel}。`,
    `第 2 步（算出还差多少）：实际共有 ${totalMeasure} ${scenario.measureLabel}，还多出 ${totalMeasure} - ${liftedTotal} = ${remainingMeasure} ${scenario.measureLabel}。`,
    `第 3 步（换算得出答案）：每把 1 ${scenario.itemUnit}${scenario.nameA}换成${scenario.nameB}就多出 ${scenario.legsB} - ${scenario.legsA} = ${remainingPerB} ${scenario.measureLabel}，所以${scenario.nameB}有 ${remainingMeasure} ÷ ${remainingPerB} = ${countB} ${scenario.itemUnit}，${scenario.nameA}有 ${totalItems} - ${countB} = ${countA} ${scenario.itemUnit}。`,
  ];

  return {
    id: `cr-${scenario.key}-${difficulty}-${Date.now()}-${Math.floor(rng() * 10000)}`,
    scenarioKey: scenario.key,
    difficulty,
    label: scenario.label,
    nameA: scenario.nameA,
    nameB: scenario.nameB,
    iconA: scenario.iconA,
    iconB: scenario.iconB,
    legsA: scenario.legsA,
    legsB: scenario.legsB,
    itemUnit: scenario.itemUnit,
    headLabel: scenario.headLabel,
    measureLabel: scenario.measureLabel,
    totalTargetLabel: scenario.totalTargetLabel,
    measureTargetLabel: scenario.measureTargetLabel,
    perUnitLabel: scenario.perUnitLabel,
    liftVerb: scenario.liftVerb,
    countA,
    countB,
    totalItems,
    totalMeasure,
    prompt: scenario.buildPrompt(totalItems, totalMeasure),
    steps,
  };
}

export function diagnoseChickenRabbitGuess(puzzle, rawGuessA, rawGuessB) {
  const guessA = Number(rawGuessA);
  const guessB = Number(rawGuessB);
  if (!Number.isInteger(guessA) || guessA < 0 || !Number.isInteger(guessB) || guessB < 0) {
    return {
      isCorrect: false,
      valid: false,
      totalItemsGuess: 0,
      totalMeasureGuess: 0,
      diffItems: 0,
      diffMeasure: 0,
      feedbackText: "请输入大于等于 0 的整数哦！",
    };
  }

  const totalItemsGuess = guessA + guessB;
  const totalMeasureGuess = guessA * puzzle.legsA + guessB * puzzle.legsB;
  const diffItems = totalItemsGuess - puzzle.totalItems;
  const diffMeasure = totalMeasureGuess - puzzle.totalMeasure;
  const isCorrect = guessA === puzzle.countA && guessB === puzzle.countB;

  if (isCorrect) {
    return {
      isCorrect: true,
      valid: true,
      totalItemsGuess,
      totalMeasureGuess,
      diffItems: 0,
      diffMeasure: 0,
      feedbackText: `破案成功！${guessA} ${puzzle.itemUnit}${puzzle.nameA} + ${guessB} ${puzzle.itemUnit}${puzzle.nameB}，恰好 ${puzzle.totalItems} ${puzzle.headLabel}、${puzzle.totalMeasure} ${puzzle.measureLabel}！`,
    };
  }

  const headMsg =
    diffItems === 0
      ? `总数 ${totalItemsGuess} ${puzzle.itemUnit} ✅ 正好对上！`
      : diffItems > 0
        ? `总数 ${totalItemsGuess} ${puzzle.itemUnit} 比题目多了 ${diffItems} ${puzzle.itemUnit}。`
        : `总数 ${totalItemsGuess} ${puzzle.itemUnit} 比题目少了 ${-diffItems} ${puzzle.itemUnit}。`;

  let measureMsg = "";
  if (diffMeasure === 0) {
    measureMsg = `${puzzle.measureLabel}刚好 ${totalMeasureGuess}，再调整一下总数即可！`;
  } else if (diffMeasure > 0) {
    measureMsg = `不过一共有 ${totalMeasureGuess} ${puzzle.measureLabel}，比要求的 ${puzzle.totalMeasure} 多了 ${diffMeasure}，试着减少一点${puzzle.nameB}、增加${puzzle.nameA}吧！`;
  } else {
    measureMsg = `不过一共有 ${totalMeasureGuess} ${puzzle.measureLabel}，比要求的 ${puzzle.totalMeasure} 少了 ${-diffMeasure}，试着多放几${puzzle.itemUnit}${puzzle.nameB}吧！`;
  }

  return {
    isCorrect: false,
    valid: true,
    totalItemsGuess,
    totalMeasureGuess,
    diffItems,
    diffMeasure,
    feedbackText: `${headMsg}${measureMsg}`,
  };
}
