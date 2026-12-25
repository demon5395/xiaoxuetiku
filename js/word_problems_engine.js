/**
 * 十大经典应用题互动实验室引擎（零依赖纯 JS）
 * 覆盖除「鸡兔同笼」「植树问题」之外的其余 8 大母题，配合已有 2 个模块凑齐完整十大母题。
 */

export const WORD_PROBLEM_TOPICS = {
  surplus_deficit: {
    key: "surplus_deficit",
    name: "盈亏问题",
    shortName: "盈亏",
    icon: "⚖️",
    gradeHint: "四年级下",
    formula: "份数 = (盈 + 亏) ÷ 两次分配差",
    tip: "第一次多出来的糖 + 第二次不够的糖，正好等于每次多发的差额总和！",
  },
  buy_get_free: {
    key: "buy_get_free",
    name: "买赠促销",
    shortName: "买赠",
    icon: "🛒",
    gradeHint: "三年级下",
    formula: "组数 = 总数 ÷ (买 + 送)，余数照原价付",
    tip: "先把“买的”和“送的”打包成一组算账，最后剩下的零头单独加钱。",
  },
  engineering: {
    key: "engineering",
    name: "工程问题",
    shortName: "工程",
    icon: "👷",
    gradeHint: "六年级上",
    formula: "合作时间 = 1 ÷ (甲效率 + 乙效率)",
    tip: "把整项工程看作总量 1，每天各自推进一小段，合起来就快多啦！",
  },
  tea_making: {
    key: "tea_making",
    name: "沏茶问题",
    shortName: "沏茶",
    icon: "🫖",
    gradeHint: "四年级上",
    formula: "最短时间 = 必做串联步骤 + max(烧水, 并行准备)",
    tip: "烧水的时候别干等，把洗茶杯、找茶叶一起安排上，就能省下好几分钟。",
  },
  climb_hill: {
    key: "climb_hill",
    name: "爬坡与爬井",
    shortName: "爬井",
    icon: "🐌",
    gradeHint: "五年级上",
    formula: "天数 = ⌈(井深 - 白天爬高) ÷ 净爬高度⌉ + 1",
    tip: "小蜗牛最后一天白天已经爬出井口啦，千万别让它晚上再滑下去！",
  },
  chase: {
    key: "chase",
    name: "追及问题",
    shortName: "追及",
    icon: "🚗",
    gradeHint: "五年级上",
    formula: "追及时间 = 路程差 ÷ 速度差",
    tip: "每小时后车比前车多跑的千米数，就是在一点点缩短两车之间的距离。",
  },
  cow_grass: {
    key: "cow_grass",
    name: "牛吃草问题",
    shortName: "牛吃草",
    icon: "🐄",
    gradeHint: "五年级下",
    formula: "天数 = 原有草量 ÷ (牛数 - 每天长草)",
    tip: "先派一部分牛专门吃每天新长的草，剩下的牛专心把原来的老草吃光。",
  },
  train_bridge: {
    key: "train_bridge",
    name: "火车过桥",
    shortName: "过桥",
    icon: "🚂",
    gradeHint: "五年级上",
    formula: "过桥时间 = (桥长 + 车长) ÷ 车速",
    tip: "从车头刚上桥算起，直到车尾完全离开桥面，火车多跑了自己一个车身的长度。",
  },
};

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

function shuffle(rng, arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildNumericOptions(answer, rng, { min = 1, step = 1 } = {}) {
  const values = new Set([answer]);
  const deltas = [-3, -2, -1, 1, 2, 3, 4, -4, 5, 6];
  for (const d of shuffle(rng, deltas)) {
    if (values.size >= 4) break;
    const candidate = answer + d * step;
    if (candidate >= min && candidate !== answer) {
      values.add(candidate);
    }
  }
  let bump = 1;
  while (values.size < 4) {
    const candidate = answer + bump * step;
    if (candidate >= min) values.add(candidate);
    bump += 1;
  }
  return shuffle(rng, Array.from(values));
}

const ENGINEERING_PAIRS = [
  [6, 12, 4],
  [10, 15, 6],
  [12, 24, 8],
  [6, 3, 2],
  [12, 4, 3],
  [20, 30, 12],
  [15, 30, 10],
  [8, 24, 6],
  [9, 18, 6],
  [10, 40, 8],
  [12, 6, 4],
  [6, 6, 3],
];

const COW_GRASS_CASES = [
  { initGrass: 60, growRate: 10, cows1: 20, days1: 6, cows2: 15, days2: 12, cowsAsk: 30, ansDays: 3 },
  { initGrass: 48, growRate: 8, cows1: 16, days1: 6, cows2: 12, days2: 12, cowsAsk: 24, ansDays: 3 },
  { initGrass: 40, growRate: 5, cows1: 13, days1: 5, cows2: 9, days2: 10, cowsAsk: 15, ansDays: 4 },
  { initGrass: 60, growRate: 6, cows1: 21, days1: 4, cows2: 12, days2: 10, cowsAsk: 18, ansDays: 5 },
  { initGrass: 36, growRate: 6, cows1: 15, days1: 4, cows2: 10, days2: 9, cowsAsk: 18, ansDays: 3 },
  { initGrass: 48, growRate: 6, cows1: 18, days1: 4, cows2: 12, days2: 8, cowsAsk: 14, ansDays: 6 },
  { initGrass: 72, growRate: 12, cows1: 30, days1: 4, cows2: 20, days2: 9, cowsAsk: 36, ansDays: 3 },
  { initGrass: 30, growRate: 5, cows1: 15, days1: 3, cows2: 10, days2: 6, cowsAsk: 11, ansDays: 5 },
];

const TRAIN_BRIDGE_CASES = [
  { trainLen: 80, bridgeLen: 160, speed: 40, time: 6 },
  { trainLen: 100, bridgeLen: 200, speed: 50, time: 6 },
  { trainLen: 120, bridgeLen: 240, speed: 60, time: 6 },
  { trainLen: 100, bridgeLen: 300, speed: 80, time: 5 },
  { trainLen: 120, bridgeLen: 280, speed: 50, time: 8 },
  { trainLen: 80, bridgeLen: 220, speed: 60, time: 5 },
  { trainLen: 150, bridgeLen: 250, speed: 50, time: 8 },
  { trainLen: 160, bridgeLen: 320, speed: 60, time: 8 },
  { trainLen: 120, bridgeLen: 360, speed: 80, time: 6 },
  { trainLen: 100, bridgeLen: 180, speed: 40, time: 7 },
];

export function generateWordProblemCase(topicKey, { rng = Math.random } = {}) {
  const meta = WORD_PROBLEM_TOPICS[topicKey];
  if (!meta) {
    throw new Error(`Unknown word problem topic: ${topicKey}`);
  }

  if (topicKey === "surplus_deficit") {
    const count = randInt(rng, 4, 10);
    const a = randInt(rng, 3, 6);
    const diff = randInt(rng, 2, 4);
    const b = a + diff;
    const totalDiff = count * diff;
    const surplus = randInt(rng, 2, Math.max(2, totalDiff - 2));
    const deficit = totalDiff - surplus;
    const total = count * a + surplus;
    return {
      topicKey,
      topicName: meta.name,
      icon: meta.icon,
      gradeHint: meta.gradeHint,
      formula: meta.formula,
      tip: meta.tip,
      unit: "人",
      answer: count,
      options: buildNumericOptions(count, rng, { min: 2, step: 1 }),
      prompt: `老师给小朋友分糖果：每人分 ${a} 颗，还剩 ${surplus} 颗；如果每人分 ${b} 颗，还差 ${deficit} 颗。一共有多少位小朋友？`,
      explanation: `两种分法每人相差 ${b} - ${a} = ${diff} 颗，总数一共相差 ${surplus} + ${deficit} = ${totalDiff} 颗。所以人数 = ${totalDiff} ÷ ${diff} = ${count} 人（糖果共 ${total} 颗）。`,
      params: { count, a, b, diff, surplus, deficit, totalDiff, total },
      totalSteps: 3,
    };
  }

  if (topicKey === "buy_get_free") {
    const buy = randInt(rng, 2, 4);
    const free = 1;
    const groupSize = buy + free;
    const groups = randInt(rng, 2, 4);
    const extra = randInt(rng, 0, buy - 1);
    const price = randInt(rng, 4, 10);
    const need = groups * groupSize + extra;
    const paidQty = groups * buy + extra;
    const totalCost = paidQty * price;
    return {
      topicKey,
      topicName: meta.name,
      icon: meta.icon,
      gradeHint: meta.gradeHint,
      formula: meta.formula,
      tip: meta.tip,
      unit: "元",
      answer: totalCost,
      options: buildNumericOptions(totalCost, rng, { min: price, step: price }),
      prompt: `超市开展“买 ${buy} 送 ${free}”活动，每瓶牛奶原价 ${price} 元。班级需要 ${need} 瓶，最少要花多少元？`,
      explanation: `每组 ${buy} + ${free} = ${groupSize} 瓶，${need} ÷ ${groupSize} = ${groups} 组余 ${extra} 瓶。实际付款 ${groups} × ${buy} + ${extra} = ${paidQty} 瓶，最少花 ${paidQty} × ${price} = ${totalCost} 元。`,
      params: { buy, free, groupSize, groups, extra, price, need, paidQty, totalCost },
      totalSteps: groups + (extra > 0 ? 1 : 0),
    };
  }

  if (topicKey === "engineering") {
    const [daysA, daysB, totalDays] = pick(rng, ENGINEERING_PAIRS);
    return {
      topicKey,
      topicName: meta.name,
      icon: meta.icon,
      gradeHint: meta.gradeHint,
      formula: meta.formula,
      tip: meta.tip,
      unit: "天",
      answer: totalDays,
      options: buildNumericOptions(totalDays, rng, { min: 1, step: 1 }),
      prompt: `修一条小路，甲队单独修需要 ${daysA} 天，乙队单独修需要 ${daysB} 天。两队一起合作，多少天可以修完？`,
      explanation: `把整条路看作 1：甲每天修 1/${daysA}，乙每天修 1/${daysB}，合修每天完成 1/${totalDays}，所以合作需要 ${totalDays} 天。`,
      params: { daysA, daysB, totalDays },
      totalSteps: totalDays,
    };
  }

  if (topicKey === "tea_making") {
    const washKettle = randInt(rng, 1, 2);
    const fillWater = randInt(rng, 1, 2);
    const boil = randInt(rng, 6, 10);
    const washCup = randInt(rng, 1, 3);
    const getTea = randInt(rng, 1, 2);
    const pourTea = randInt(rng, 1, 2);
    const parallelSum = washCup + getTea;
    const midTime = Math.max(boil, parallelSum);
    const totalTime = washKettle + fillWater + midTime + pourTea;
    const naiveTime = washKettle + fillWater + boil + washCup + getTea + pourTea;
    return {
      topicKey,
      topicName: meta.name,
      icon: meta.icon,
      gradeHint: meta.gradeHint,
      formula: meta.formula,
      tip: meta.tip,
      unit: "分钟",
      answer: totalTime,
      options: buildNumericOptions(totalTime, rng, { min: 5, step: 1 }),
      prompt: `给客人沏茶：洗水壶 ${washKettle} 分钟、接水 ${fillWater} 分钟、烧水 ${boil} 分钟、洗茶杯 ${washCup} 分钟、找茶叶 ${getTea} 分钟、沏茶 ${pourTea} 分钟。合理安排，最快几分钟能喝上茶？`,
      explanation: `烧水 ${boil} 分钟的同时可以洗茶杯和找茶叶（共 ${parallelSum} 分钟），省下 ${naiveTime - totalTime} 分钟！最短时间 = ${washKettle} + ${fillWater} + ${midTime} + ${pourTea} = ${totalTime} 分钟。`,
      params: {
        washKettle,
        fillWater,
        boil,
        washCup,
        getTea,
        pourTea,
        parallelSum,
        midTime,
        totalTime,
        naiveTime,
        savedTime: naiveTime - totalTime,
      },
      totalSteps: totalTime,
    };
  }

  if (topicKey === "climb_hill") {
    const up = randInt(rng, 4, 6);
    const down = randInt(rng, 1, up - 2);
    const net = up - down;
    const preDays = randInt(rng, 2, 5);
    const extra = randInt(rng, 1, net);
    const height = preDays * net + extra + up - net;
    const beforeLast = height - up;
    const fullCycles = Math.ceil(beforeLast / net);
    const ans = fullCycles + 1;
    return {
      topicKey,
      topicName: meta.name,
      icon: meta.icon,
      gradeHint: meta.gradeHint,
      formula: meta.formula,
      tip: meta.tip,
      unit: "天",
      answer: ans,
      options: buildNumericOptions(ans, rng, { min: 2, step: 1 }),
      prompt: `一只小蜗牛从 ${height} 米深的井底往上爬，白天爬 ${up} 米，晚上滑下 ${down} 米。第几天白天能爬出井口？`,
      explanation: `先留出最后一天白天的 ${up} 米，前面要爬 ${height} - ${up} = ${beforeLast} 米。每天净爬 ${up} - ${down} = ${net} 米，前面需要 ${fullCycles} 天，第 ${ans} 天白天直接爬出井口！`,
      params: { height, up, down, net, beforeLast, fullCycles, ans },
      totalSteps: ans,
    };
  }

  if (topicKey === "chase") {
    const vSlow = pick(rng, [40, 45, 50, 55, 60, 65]);
    const diffV = pick(rng, [10, 15, 20, 25]);
    const vFast = vSlow + diffV;
    const time = randInt(rng, 3, 6);
    const gap = diffV * time;
    return {
      topicKey,
      topicName: meta.name,
      icon: meta.icon,
      gradeHint: meta.gradeHint,
      formula: meta.formula,
      tip: meta.tip,
      unit: "小时",
      answer: time,
      options: buildNumericOptions(time, rng, { min: 1, step: 1 }),
      prompt: `红车和蓝车同向出发，蓝车在前面领先 ${gap} 千米，速度 ${vSlow} 千米/时；红车在后面追赶，速度 ${vFast} 千米/时。红车几小时追上蓝车？`,
      explanation: `两车每小时的速度差是 ${vFast} - ${vSlow} = ${diffV} 千米/时，要追上 ${gap} 千米的距离差，需要 ${gap} ÷ ${diffV} = ${time} 小时。`,
      params: { vSlow, vFast, diffV, time, gap },
      totalSteps: time,
    };
  }

  if (topicKey === "cow_grass") {
    const picked = pick(rng, COW_GRASS_CASES);
    return {
      topicKey,
      topicName: meta.name,
      icon: meta.icon,
      gradeHint: meta.gradeHint,
      formula: meta.formula,
      tip: meta.tip,
      unit: "天",
      answer: picked.ansDays,
      options: buildNumericOptions(picked.ansDays, rng, { min: 1, step: 1 }),
      prompt: `牧场每天匀速长出新草。${picked.cows1} 头牛 ${picked.days1} 天吃完，${picked.cows2} 头牛 ${picked.days2} 天吃完。如果放 ${picked.cowsAsk} 头牛，几天能把草吃完？`,
      explanation: `每天新长草 ${picked.growRate} 份，原有草 ${picked.initGrass} 份。${picked.cowsAsk} 头牛中派 ${picked.growRate} 头专门吃新草，剩下 ${picked.cowsAsk - picked.growRate} 头吃老草，需要 ${picked.initGrass} ÷ ${picked.cowsAsk - picked.growRate} = ${picked.ansDays} 天。`,
      params: picked,
      totalSteps: picked.ansDays,
    };
  }

  // train_bridge
  const tb = pick(rng, TRAIN_BRIDGE_CASES);
  const totalDist = tb.trainLen + tb.bridgeLen;
  return {
    topicKey,
    topicName: meta.name,
    icon: meta.icon,
    gradeHint: meta.gradeHint,
    formula: meta.formula,
    tip: meta.tip,
    unit: "秒",
    answer: tb.time,
    options: buildNumericOptions(tb.time, rng, { min: 2, step: 1 }),
    prompt: `一列长 ${tb.trainLen} 米的小火车，每秒行驶 ${tb.speed} 米，要完全通过一座长 ${tb.bridgeLen} 米的大桥，需要多少秒？`,
    explanation: `从车头上桥到车尾离桥，总路程 = 桥长 + 车长 = ${tb.bridgeLen} + ${tb.trainLen} = ${totalDist} 米，需要 ${totalDist} ÷ ${tb.speed} = ${tb.time} 秒。`,
    params: { ...tb, totalDist },
    totalSteps: tb.time,
  };
}

export function computeWordProblemVisualState(caseData, rawStep = 0) {
  const maxStep = Math.max(1, Number(caseData.totalSteps || 1));
  const step = Math.max(0, Math.min(maxStep, Math.round(Number(rawStep) || 0)));
  const progressPct = Math.round((step / maxStep) * 100);
  const p = caseData.params;

  if (caseData.topicKey === "surplus_deficit") {
    const captions = [
      `方案一：每人分 ${p.a} 颗，还剩 ${p.surplus} 颗`,
      `方案二：每人分 ${p.b} 颗，却差了 ${p.deficit} 颗`,
      `差额汇总：一共差 ${p.surplus} + ${p.deficit} = ${p.totalDiff} 颗`,
      `算式揭晓：${p.totalDiff} ÷ (${p.b} - ${p.a}) = ${p.count} 人`,
    ];
    return {
      step,
      maxStep,
      progressPct,
      caption: captions[step] || captions[captions.length - 1],
      showPlanB: step >= 1,
      showDiffBridge: step >= 2,
      showAnswer: step >= 3,
    };
  }

  if (caseData.topicKey === "buy_get_free") {
    const packedGroups = Math.min(step, p.groups);
    const showExtra = p.extra > 0 && step > p.groups;
    const paidSoFar = packedGroups * p.buy + (showExtra ? p.extra : 0);
    const gotSoFar = packedGroups * p.groupSize + (showExtra ? p.extra : 0);
    const costSoFar = paidSoFar * p.price;
    const caption =
      step === 0
        ? `准备买 ${p.need} 瓶，先把每 ${p.groupSize} 瓶打包成 1 组`
        : showExtra
          ? `加上剩下 ${p.extra} 瓶零头，共付款 ${paidSoFar} 瓶 = ${costSoFar} 元`
          : `已凑满 ${packedGroups} 组，拿到 ${gotSoFar} 瓶（只需付 ${paidSoFar} 瓶的钱 = ${costSoFar} 元）`;
    return {
      step,
      maxStep,
      progressPct,
      caption,
      packedGroups,
      showExtra,
      paidSoFar,
      gotSoFar,
      costSoFar,
    };
  }

  if (caseData.topicKey === "engineering") {
    const doneA = Math.min(1, step / p.daysA);
    const doneB = Math.min(1, step / p.daysB);
    const doneTotal = Math.min(1, doneA + doneB);
    const pctA = Math.round(doneA * 100);
    const pctB = Math.round(doneB * 100);
    const pctTotal = Math.min(100, Math.round(doneTotal * 100));
    const caption =
      step === 0
        ? `甲队单修需 ${p.daysA} 天，乙队单修需 ${p.daysB} 天，点击播放看两队合修`
        : step < p.totalDays
          ? `第 ${step} 天结束：甲完成 ${pctA}%，乙完成 ${pctB}%，合计推进到 ${pctTotal}%`
          : `第 ${p.totalDays} 天结束：两队刚好携手修完整条路（100%）！`;
    return {
      step,
      maxStep,
      progressPct,
      caption,
      pctA,
      pctB,
      pctTotal,
    };
  }

  if (caseData.topicKey === "tea_making") {
    const t = step;
    const boilStart = p.washKettle + p.fillWater;
    const boilEnd = boilStart + p.boil;
    const parallelEnd = boilStart + p.parallelSum;
    const mainTask =
      t === 0
        ? "准备开始"
        : t <= p.washKettle
          ? "洗水壶"
          : t <= boilStart
            ? "接水"
            : t <= boilEnd
              ? "烧水（同时准备茶具）"
              : t <= boilStart + p.midTime
                ? "完成最后准备"
                : "沏茶端给客人";
    const caption =
      t === 0
        ? `傻傻排队做要 ${p.naiveTime} 分钟，试试把洗杯和找茶塞进烧水里！`
        : t < p.totalTime
          ? `第 ${t} 分钟：正在【${mainTask}】`
          : `第 ${p.totalTime} 分钟端茶上桌！一共省下了 ${p.savedTime} 分钟！`;
    return {
      step,
      maxStep,
      progressPct,
      caption,
      currentTime: t,
      boilStart,
      boilEnd,
      parallelEnd,
      savedTime: p.savedTime,
    };
  }

  if (caseData.topicKey === "climb_hill") {
    let currentHeight = 0;
    let statusText = "在井底准备出发";
    if (step > 0 && step < p.ans) {
      currentHeight = step * p.net;
      statusText = `第 ${step} 天：白天爬到 ${currentHeight + p.down} 米，晚上滑回 ${currentHeight} 米`;
    } else if (step >= p.ans) {
      currentHeight = Math.max(p.height, p.fullCycles * p.net + p.up);
      statusText = `第 ${p.ans} 天白天冲出井口啦！（≥ ${p.height} 米，不再下滑）`;
    }
    const heightPct = Math.min(100, Math.round((currentHeight / p.height) * 100));
    return {
      step,
      maxStep,
      progressPct,
      caption: statusText,
      currentHeight,
      heightPct,
    };
  }

  if (caseData.topicKey === "chase") {
    const posFast = p.vFast * step;
    const posSlow = p.gap + p.vSlow * step;
    const remainingGap = Math.max(0, posSlow - posFast);
    const maxTrack = p.vFast * p.time;
    const fastPct = Math.round((posFast / maxTrack) * 100);
    const slowPct = Math.round((posSlow / maxTrack) * 100);
    const caption =
      step === 0
        ? `出发瞬间：蓝车领先 ${p.gap} 千米，红车每小时能追回 ${p.diffV} 千米`
        : step < p.time
          ? `第 ${step} 小时：红车追回了 ${p.diffV * step} 千米，两车还差 ${remainingGap} 千米`
          : `第 ${p.time} 小时：两车齐头并进，红车成功追上！`;
    return {
      step,
      maxStep,
      progressPct,
      caption,
      posFast,
      posSlow,
      remainingGap,
      fastPct,
      slowPct,
    };
  }

  if (caseData.topicKey === "cow_grass") {
    const grassLeft = Math.max(0, p.initGrass - (p.cowsAsk - p.growRate) * step);
    const grassPct = Math.round((grassLeft / p.initGrass) * 100);
    const caption =
      step === 0
        ? `原有老草 ${p.initGrass} 份，每天新长 ${p.growRate} 份，${p.cowsAsk} 头牛每天净消耗 ${p.cowsAsk - p.growRate} 份`
        : step < p.ansDays
          ? `第 ${step} 天结束：牧场老草还剩 ${grassLeft} 份`
          : `第 ${p.ansDays} 天结束：老草刚好全部吃光！`;
    return {
      step,
      maxStep,
      progressPct,
      caption,
      grassLeft,
      grassPct,
    };
  }

  // train_bridge
  const frontPos = p.speed * step;
  const tailPos = frontPos - p.trainLen;
  const caption =
    step === 0
      ? `第 0 秒：车头刚碰上桥头，需要走满 桥长(${p.bridgeLen}) + 车长(${p.trainLen}) = ${p.totalDist} 米`
      : step < p.time
        ? `第 ${step} 秒：车头已行驶 ${frontPos} 米（总路程 ${p.totalDist} 米）`
        : `第 ${p.time} 秒：车尾刚好离开桥尾！总路程 = ${p.bridgeLen} + ${p.trainLen} = ${p.totalDist} 米`;
  return {
    step,
    maxStep,
    progressPct,
    caption,
    frontPos,
    tailPos,
    totalDist: p.totalDist,
  };
}

export function checkWordProblemAnswer(caseData, chosen) {
  const num = Number(chosen);
  const isCorrect = Number.isFinite(num) && num === Number(caseData.answer);
  return {
    isCorrect,
    message: isCorrect
      ? `🎉 答对啦！正确答案就是 ${caseData.answer} ${caseData.unit}！`
      : `再想想哦！本题正确答案是 ${caseData.answer} ${caseData.unit}。`,
    explanation: caseData.explanation,
  };
}
