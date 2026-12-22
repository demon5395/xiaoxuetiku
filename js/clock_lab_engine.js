/**
 * Pure-JS interactive clock dial lab engine for Grades 1-3.
 */

function randInt(rng, min, max) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export function normalizeClockHour(hour) {
  const n = ((Number(hour) % 12) + 12) % 12;
  return n === 0 ? 12 : n;
}

export function stepClockTime(hour, minute, deltaMinutes) {
  const h = normalizeClockHour(hour);
  const m = ((Number(minute) % 60) + 60) % 60;
  let total = ((h % 12) * 60 + m + Number(deltaMinutes)) % 720;
  if (total < 0) total += 720;
  const nextHourRaw = Math.floor(total / 60);
  const nextHour = nextHourRaw === 0 ? 12 : nextHourRaw;
  const nextMinute = total % 60;
  return { hour: nextHour, minute: nextMinute };
}

/**
 * Convert pointer offset (dx, dy from clock center) into snapped { hour, minute }.
 * Outer ring (> 44% radius) turns the minute hand with smooth 12-o'clock hour rollover;
 * inner ring (<= 44% radius) sets the hour hand directly.
 */
export function updateClockFromPointer(curHour, curMinute, dx, dy, radius) {
  const r = Math.hypot(dx, dy);
  let deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  if (deg < 0) deg += 360;

  if (r <= radius * 0.44) {
    const hTick = Math.round(deg / 30) % 12;
    return { hour: hTick === 0 ? 12 : hTick, minute: ((curMinute % 60) + 60) % 60 };
  }

  const nextMin = (Math.round(deg / 30) * 5) % 60;
  const prevMin = ((curMinute % 60) + 60) % 60;
  let h = normalizeClockHour(curHour);
  // Smooth rollover when crossing 12 o'clock between 50/55 and 0/5/10
  if (prevMin >= 45 && nextMin <= 15) {
    h = normalizeClockHour(h + 1);
  } else if (prevMin <= 15 && nextMin >= 45) {
    h = normalizeClockHour(h - 1);
  }
  return { hour: h, minute: nextMin };
}

export function formatClockCn(hour, minute) {
  const h = normalizeClockHour(hour);
  const m = ((Number(minute) % 60) + 60) % 60;
  const mm = String(m).padStart(2, "0");
  return `${h}时${mm}分`;
}

export function formatClockDigital(hour, minute) {
  const h = normalizeClockHour(hour);
  const m = ((Number(minute) % 60) + 60) % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
}

export function describeClockFriendly(hour, minute) {
  const h = normalizeClockHour(hour);
  const m = ((Number(minute) % 60) + 60) % 60;
  if (m === 0) return `${h}点整`;
  if (m === 30) return `${h}点半`;
  if (m === 15) return `${h}点一刻`;
  if (m === 45) return `${h}点三刻`;
  return formatClockCn(h, m);
}

const MINUTE_POOL = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

export function generateClockChallenge(mode = "set", { rng = Math.random } = {}) {
  const safeMode = ["read", "set", "elapsed"].includes(mode) ? mode : "set";
  const baseHour = randInt(rng, 1, 12);
  const baseMin = MINUTE_POOL[randInt(rng, 0, MINUTE_POOL.length - 1)];

  if (safeMode === "read") {
    return {
      mode: "read",
      displayHour: baseHour,
      displayMinute: baseMin,
      targetHour: baseHour,
      targetMinute: baseMin,
      elapsedDelta: 0,
      prompt: "看一看表盘上的时针（短针）和分针（长针），现在是几点几分呢？",
      explanation: `时针走过 ${baseHour}、指向第 ${baseMin} 小格，所以现在是 ${formatClockCn(baseHour, baseMin)}（${describeClockFriendly(baseHour, baseMin)}）。`,
    };
  }

  if (safeMode === "set") {
    const startH = normalizeClockHour(baseHour + 4);
    return {
      mode: "set",
      displayHour: startH,
      displayMinute: 0,
      targetHour: baseHour,
      targetMinute: baseMin,
      elapsedDelta: 0,
      prompt: `小闹钟任务：请用下面按钮把时针和分针拨到「${formatClockCn(baseHour, baseMin)}」（${describeClockFriendly(baseHour, baseMin)}）！`,
      explanation: `把时针拨到 ${baseHour}（再偏一点点），分针指到 ${baseMin / 5 === 0 ? 12 : baseMin / 5}（也就是 ${baseMin} 分），就是 ${formatClockCn(baseHour, baseMin)}。`,
    };
  }

  const deltas = [15, 20, 25, 30, 40, 45, 60];
  const delta = deltas[randInt(rng, 0, deltas.length - 1)];
  const target = stepClockTime(baseHour, baseMin, delta);
  return {
    mode: "elapsed",
    displayHour: baseHour,
    displayMinute: baseMin,
    targetHour: target.hour,
    targetMinute: target.minute,
    elapsedDelta: delta,
    prompt: `现在表盘显示是「${formatClockCn(baseHour, baseMin)}」，再过 ${delta} 分钟后是几点几分？请动手拨出来！`,
    explanation: `从 ${formatClockCn(baseHour, baseMin)} 往后拨 ${delta} 分钟，分针多走 ${delta} 小格，就到达 ${formatClockCn(target.hour, target.minute)}。`,
  };
}

export function checkClockChallenge(challenge, userHour, userMinute) {
  const th = normalizeClockHour(challenge.targetHour);
  const tm = ((Number(challenge.targetMinute) % 60) + 60) % 60;
  const uh = normalizeClockHour(userHour);
  const um = ((Number(userMinute) % 60) + 60) % 60;
  const isCorrect = th === uh && tm === um;
  return {
    isCorrect,
    feedbackText: isCorrect
      ? `🎉 真棒！拨得一点不差，就是 ${formatClockCn(th, tm)}（${describeClockFriendly(th, tm)}）！`
      : `你现在拨到的是 ${formatClockCn(uh, um)}，离目标 ${formatClockCn(th, tm)} 还有点差别，再调调分针或时针试试！`,
  };
}
