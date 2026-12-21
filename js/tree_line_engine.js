/**
 * Pure-JS Planting Trees & Queue Interval Playground Engine (植树与排队问题).
 */

export const TREE_MODES = Object.freeze({
  both_ends: {
    key: "both_ends",
    label: "两端都种",
    icon: "🌳",
    formulaHint: "棵数 = 间隔数 + 1",
    calcCount: (intervals) => intervals + 1,
    buildPrompt: (roadLen, stepLen) =>
      `一条笔直的小路长 ${roadLen} 米，每隔 ${stepLen} 米种 1 棵小树，小路的两头都要种，一共需要多少棵树？`,
    buildSteps: (roadLen, stepLen, intervals, trees) => [
      `第 1 步（先算有几个间隔）：${roadLen} ÷ ${stepLen} = ${intervals}（个间隔）。`,
      `第 2 步（两端都种多 1 棵）：间隔两端都有树，棵数 = 间隔数 + 1 = ${intervals} + 1 = ${trees}（棵）。`,
    ],
  },
  one_end: {
    key: "one_end",
    label: "只种一端",
    icon: "🌲",
    formulaHint: "棵数 = 间隔数",
    calcCount: (intervals) => intervals,
    buildPrompt: (roadLen, stepLen) =>
      `小路一端有大门不种树，另一端要种，小路全长 ${roadLen} 米，每隔 ${stepLen} 米种 1 棵，一共种多少棵？`,
    buildSteps: (roadLen, stepLen, intervals, trees) => [
      `第 1 步（先算间隔数）：${roadLen} ÷ ${stepLen} = ${intervals}（个间隔）。`,
      `第 2 步（只种一端一一对应）：1 棵树配 1 个间隔，所以棵数 = 间隔数 = ${trees}（棵）。`,
    ],
  },
  circle: {
    key: "circle",
    label: "环形操场",
    icon: "⭕",
    formulaHint: "环形棵数 = 间隔数",
    calcCount: (intervals) => intervals,
    buildPrompt: (roadLen, stepLen) =>
      `一个圆形小花坛一圈长 ${roadLen} 米，沿花坛边每隔 ${stepLen} 米摆 1 盆花，一共要摆多少盆花？`,
    buildSteps: (roadLen, stepLen, intervals, trees) => [
      `第 1 步（先算圈上有多少段）：${roadLen} ÷ ${stepLen} = ${intervals}（个间隔）。`,
      `第 2 步（首尾相连变圆圈）：第一盆和最后一盆中间刚好隔 1 段，所以盆数 = 间隔数 = ${trees}（盆）。`,
    ],
  },
  neither_end: {
    key: "neither_end",
    label: "两端不种",
    icon: "🪵",
    formulaHint: "棵数 = 间隔数 - 1",
    calcCount: (intervals) => Math.max(1, intervals - 1),
    buildPrompt: (roadLen, stepLen) =>
      `两座教学楼相距 ${roadLen} 米，在两楼之间每隔 ${stepLen} 米放 1 个花箱（紧靠两栋楼墙边不放），需要多少个花箱？`,
    buildSteps: (roadLen, stepLen, intervals, trees) => [
      `第 1 步（先算间隔数）：${roadLen} ÷ ${stepLen} = ${intervals}（个间隔）。`,
      `第 2 步（两端都不放少 1 个）：棵数 = 间隔数 - 1 = ${intervals} - 1 = ${trees}（个）。`,
    ],
  },
});

function randInt(rng, min, max) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export function generateTreeLineCase(modeKey = "both_ends", { rng = Math.random } = {}) {
  const mode = TREE_MODES[modeKey] || TREE_MODES.both_ends;
  const intervals = randInt(rng, modeKey === "neither_end" ? 4 : 3, 8);
  const stepOptions = [2, 3, 4, 5, 10];
  const stepLen = stepOptions[randInt(rng, 0, stepOptions.length - 1)];
  const roadLen = intervals * stepLen;
  const expectedTrees = mode.calcCount(intervals);

  return {
    id: `tree-${mode.key}-${Date.now()}-${Math.floor(rng() * 9999)}`,
    modeKey: mode.key,
    label: mode.label,
    icon: mode.icon,
    formulaHint: mode.formulaHint,
    intervals,
    stepLen,
    roadLen,
    expectedTrees,
    prompt: mode.buildPrompt(roadLen, stepLen),
    steps: mode.buildSteps(roadLen, stepLen, intervals, expectedTrees),
  };
}

export function diagnoseTreeLineGuess(puzzle, rawGuess) {
  const guess = Number(rawGuess);
  if (!Number.isInteger(guess) || guess < 0) {
    return { isCorrect: false, feedbackText: "请输入大于等于 0 的整数哦！" };
  }
  if (guess === puzzle.expectedTrees) {
    return {
      isCorrect: true,
      feedbackText: `🎉 算对啦！${puzzle.roadLen} ÷ ${puzzle.stepLen} = ${puzzle.intervals} 个间隔，在「${puzzle.label}」规则下刚好需要 ${puzzle.expectedTrees} 个！`,
    };
  }
  const diff = guess - puzzle.expectedTrees;
  return {
    isCorrect: false,
    feedbackText:
      diff > 0
        ? `你填的 ${guess} 多了 ${diff}，注意先算「间隔数 = ${puzzle.roadLen} ÷ ${puzzle.stepLen} = ${puzzle.intervals}」，再想「${puzzle.label}」要加减几哦！`
        : `你填的 ${guess} 少了 ${-diff}，先数一数「${puzzle.intervals} 个间隔」在「${puzzle.label}」模式下对应几棵呀？`,
  };
}
