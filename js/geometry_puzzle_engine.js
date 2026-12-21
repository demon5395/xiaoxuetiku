/**
 * Pure-JS Geometry Perimeter & Area Translation Playground Engine.
 */

function randInt(rng, min, max) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export function generateGeometryCase(kind = "staircase", { rng = Math.random } = {}) {
  if (kind === "l_cut") {
    const W = randInt(rng, 6, 10);
    const H = randInt(rng, 5, 8);
    const cutW = randInt(rng, 2, Math.min(4, W - 2));
    const cutH = randInt(rng, 2, Math.min(3, H - 2));
    const perimeter = 2 * (W + H);
    const area = W * H - cutW * cutH;
    return {
      kind: "l_cut",
      title: "缺角凹字/L形巧算周长",
      rows: H,
      cols: W,
      cutRows: cutH,
      cutCols: cutW,
      perimeter,
      area,
      answer: perimeter,
      questionTarget: "perimeter",
      prompt: `一个大长方形纸片原本长 ${W} 厘米、宽 ${H} 厘米，从右上角剪掉一个长 ${cutW} 厘米、宽 ${cutH} 厘米的小长方形。剩下图形的周长是多少厘米？`,
      translationTip: `把凹进去的横边往上平移、竖边往右平移，周长竟和原大长方形 (${W} + ${H}) × 2 = ${perimeter} 厘米完全一样长！`,
      steps: [
        `第 1 步（平移凹边）：剪掉一角后，凹进去的短横边平移到顶边、短竖边平移到右边，正好补全成一个完整大长方形！`,
        `第 2 步（套用长方形周长）：(${W} + ${H}) × 2 = ${perimeter}（厘米）。`,
      ],
    };
  }

  if (kind === "rect_combine") {
    const side = randInt(rng, 2, 5);
    const count = randInt(rng, 2, 4);
    const totalW = side * count;
    const perimeter = 2 * (totalW + side);
    const area = count * side * side;
    return {
      kind: "rect_combine",
      title: "小正方形拼大长方形",
      side,
      count,
      rows: 1,
      cols: count,
      perimeter,
      area,
      answer: perimeter,
      questionTarget: "perimeter",
      prompt: `把 ${count} 个边长都是 ${side} 厘米的小正方形排成一排，拼成一个大长方形。拼成后的大长方形周长是多少厘米？`,
      translationTip: `拼在一起后，中间重叠的公共边躲到图形里面不算周长啦！新长方形长 ${totalW} 厘米、宽 ${side} 厘米。`,
      steps: [
        `第 1 步（算大长方形的长和宽）：长 = ${count} × ${side} = ${totalW}（厘米），宽 = ${side}（厘米）。`,
        `第 2 步（计算周长）：(${totalW} + ${side}) × 2 = ${perimeter}（厘米）。`,
      ],
    };
  }

  // Default: "staircase" (3-step staircase inside W x H bounding box)
  const w1 = randInt(rng, 2, 4);
  const w2 = randInt(rng, 2, 3);
  const w3 = randInt(rng, 2, 3);
  const h1 = randInt(rng, 2, 3);
  const h2 = randInt(rng, 2, 3);
  const h3 = randInt(rng, 2, 3);
  const W = w1 + w2 + w3;
  const H = h1 + h2 + h3;
  const perimeter = 2 * (W + H);
  const area = w1 * H + w2 * (h2 + h3) + w3 * h3;

  return {
    kind: "staircase",
    title: "三层楼梯图巧算周长",
    w1,
    w2,
    w3,
    h1,
    h2,
    h3,
    rows: H,
    cols: W,
    perimeter,
    area,
    answer: perimeter,
    questionTarget: "perimeter",
    prompt: `如图是一个三层阶梯图形，最底边总长 ${W} 厘米，最左边总高 ${H} 厘米。所有台阶外圈的周长一共是多少厘米？`,
    translationTip: `点一点「平移拉直」：3 段朝上的短台阶合起来正好等于底边 ${W}，3 段朝右的短竖边合起来正好等于左边 ${H}！`,
    steps: [
      `第 1 步（水平平移）：所有小台阶的顶面往上合并，总长正好等于最底边 ${W} 厘米。`,
      `第 2 步（竖直平移）：所有小台阶的侧面往右合并，总高正好等于最左边 ${H} 厘米。`,
      `第 3 步（轻松算周长）：整个楼梯周长 = (${W} + ${H}) × 2 = ${perimeter}（厘米）。`,
    ],
  };
}

export function checkGeometryAnswer(puzzle, rawGuess) {
  const guess = Number(rawGuess);
  if (!Number.isInteger(guess) || guess <= 0) {
    return { isCorrect: false, feedbackText: "请输入正整数结果哦！" };
  }
  const isCorrect = guess === puzzle.answer;
  return {
    isCorrect,
    feedbackText: isCorrect
      ? `🎉 太聪明啦！用「平移拉直法」一眼就能算出周长 = ${puzzle.answer} 厘米！`
      : `再点点上面的「✨ 平移演示」观察一下：拉直后相当于长 ${puzzle.cols || puzzle.side * puzzle.count}、宽 ${puzzle.rows || puzzle.side} 的大长方形哦！`,
  };
}
