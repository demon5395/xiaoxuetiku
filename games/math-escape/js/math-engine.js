/**
 * math-engine.js
 * Deterministic mental math generator, strict arithmetic verifier,
 * smart distractors, and scoring/title engine for 《数学口算大逃亡》.
 */
(function (global) {
  'use strict';

  function randInt(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
  }

  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function normalizeOp(op) {
    if (op === '-' || op === '—') return '−';
    if (op === '*' || op === 'x' || op === 'X') return '×';
    if (op === '/') return '÷';
    return op;
  }

  function evalArithmetic(a, op, b) {
    switch (normalizeOp(op)) {
      case '+': return a + b;
      case '−': return a - b;
      case '×': return a * b;
      case '÷': return b !== 0 ? a / b : NaN;
      default: return NaN;
    }
  }

  function verifyQuestion(q) {
    if (!q || typeof q !== 'object') return null;
    const a = Number(q.a);
    const b = Number(q.b);
    const op = normalizeOp(String(q.op || '').trim());
    if (!Number.isInteger(a) || !Number.isInteger(b) || !['+', '−', '×', '÷'].includes(op)) {
      return null;
    }
    const answer = evalArithmetic(a, op, b);
    if (!Number.isInteger(answer) || answer < 0 || answer > 999) return null;

    const optSet = new Set([answer]);
    const rawOpts = Array.isArray(q.options) ? q.options : [];
    for (let i = 0; i < rawOpts.length && optSet.size < 4; i++) {
      const n = Number(rawOpts[i]);
      if (Number.isInteger(n) && n >= 0 && n !== answer) optSet.add(n);
    }
    const filled = buildDistractors(answer, op, a, b, Array.from(optSet));
    return {
      id: q.id || `q-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
      tier: Math.min(4, Math.max(1, Number(q.tier || 1))),
      mode: q.mode || 'normal',
      a,
      b,
      op,
      prompt: `${a} ${op} ${b} = ?`,
      answer,
      options: filled,
      source: q.source || 'local',
    };
  }

  function buildDistractors(answer, op, a, b, seedList) {
    const set = new Set(seedList && seedList.length ? seedList : [answer]);
    set.add(answer);

    const candidates = [];
    if (op === '+' || op === '−') {
      candidates.push(
        answer + 1, answer - 1,
        answer + 2, answer - 2,
        answer + 10, answer - 10,
        answer + 3, answer - 3
      );
    } else if (op === '×') {
      candidates.push(
        answer + a, answer - a,
        answer + b, answer - b,
        answer + 1, answer - 1,
        answer + 2, answer - 2,
        answer + 10, answer - 10
      );
    } else {
      candidates.push(
        answer + 1, answer - 1,
        answer + 2, answer - 2,
        answer + 3, answer * 2
      );
    }

    const mixed = shuffle(candidates);
    for (let i = 0; i < mixed.length && set.size < 4; i++) {
      const c = mixed[i];
      if (Number.isInteger(c) && c >= 0 && c !== answer) set.add(c);
    }
    let step = 1;
    while (set.size < 4) {
      const c = answer + step;
      if (c >= 0) set.add(c);
      step = step > 0 ? -step : -step + 1;
      if (answer + step < 0) step = Math.abs(step) + 1;
    }

    return shuffle(Array.from(set).slice(0, 4));
  }

  function getTierForDistance(distance, targetDistance) {
    const ratio = distance / Math.max(1, targetDistance);
    if (ratio < 0.25) return 1;
    if (ratio < 0.55) return 2;
    if (ratio < 0.8) return 3;
    return 4;
  }

  function generateQuestion(mode, tier, avoidPromptSet) {
    const m = mode === 'easy' || mode === 'hard' ? mode : 'normal';
    const t = Math.min(4, Math.max(1, tier || 1));

    for (let attempt = 0; attempt < 24; attempt++) {
      const r = Math.random();
      let a = 1;
      let b = 1;
      let op = '+';

      if (m === 'easy') {
        if (t <= 1) {
          op = r < 0.62 ? '+' : '−';
          if (op === '+') { a = randInt(2, 9); b = randInt(1, 9); }
          else { a = randInt(5, 16); b = randInt(1, Math.min(9, a - 1)); }
        } else if (t === 2) {
          op = r < 0.52 ? '+' : '−';
          if (op === '+') { a = randInt(5, 18); b = randInt(2, 11); }
          else { a = randInt(10, 26); b = randInt(2, 11); }
        } else {
          if (r < 0.4) { op = '+'; a = randInt(8, 25); b = randInt(4, 15); }
          else if (r < 0.75) { op = '−'; a = randInt(12, 34); b = randInt(4, 16); }
          else { op = '×'; a = randInt(2, 6); b = randInt(2, 6); }
        }
      } else if (m === 'normal') {
        if (t === 1) {
          op = r < 0.55 ? '+' : '−';
          if (op === '+') { a = randInt(3, 14); b = randInt(2, 12); }
          else { a = randInt(8, 22); b = randInt(2, Math.min(12, a - 1)); }
        } else if (t === 2) {
          if (r < 0.36) { op = '+'; a = randInt(11, 34); b = randInt(6, 18); }
          else if (r < 0.66) { op = '−'; a = randInt(17, 44); b = randInt(6, 19); }
          else { op = '×'; a = randInt(2, 9); b = randInt(2, 7); }
        } else if (t === 3) {
          if (r < 0.25) { op = '+'; a = randInt(16, 48); b = randInt(11, 28); }
          else if (r < 0.5) { op = '−'; a = randInt(28, 72); b = randInt(9, 29); }
          else if (r < 0.8) { op = '×'; a = randInt(3, 9); b = randInt(3, 9); }
          else { op = '÷'; b = randInt(2, 9); a = b * randInt(2, 9); }
        } else {
          if (r < 0.22) { op = '+'; a = randInt(24, 65); b = randInt(14, 36); }
          else if (r < 0.44) { op = '−'; a = randInt(40, 86); b = randInt(13, 38); }
          else if (r < 0.74) { op = '×'; a = randInt(4, 9); b = randInt(4, 9); }
          else { op = '÷'; b = randInt(3, 9); a = b * randInt(3, 9); }
        }
      } else {
        if (t === 1) {
          if (r < 0.4) { op = '+'; a = randInt(14, 39); b = randInt(8, 28); }
          else if (r < 0.7) { op = '−'; a = randInt(24, 58); b = randInt(9, 27); }
          else { op = '×'; a = randInt(3, 9); b = randInt(3, 8); }
        } else if (t === 2) {
          if (r < 0.28) { op = '+'; a = randInt(25, 67); b = randInt(16, 48); }
          else if (r < 0.56) { op = '−'; a = randInt(42, 96); b = randInt(17, 45); }
          else if (r < 0.8) { op = '×'; a = randInt(4, 12); b = randInt(3, 9); }
          else { op = '÷'; b = randInt(3, 9); a = b * randInt(4, 12); }
        } else {
          if (r < 0.24) { op = '+'; a = randInt(38, 95); b = randInt(19, 64); }
          else if (r < 0.48) { op = '−'; a = randInt(55, 120); b = randInt(19, 58); }
          else if (r < 0.76) { op = '×'; a = randInt(6, 12); b = randInt(4, 9); }
          else { op = '÷'; b = randInt(4, 9); a = b * randInt(5, 12); }
        }
      }

      const answer = evalArithmetic(a, op, b);
      const prompt = `${a} ${op} ${b} = ?`;
      if (avoidPromptSet && avoidPromptSet.has(prompt) && attempt < 20) continue;

      return {
        id: `local-${m}-t${t}-${Date.now()}-${Math.floor(Math.random() * 99999)}`,
        tier: t,
        mode: m,
        a,
        b,
        op,
        prompt,
        answer,
        options: buildDistractors(answer, op, a, b),
        source: 'local-engine',
      };
    }

    // Guaranteed fallback
    const a = randInt(2, 9);
    const b = randInt(2, 9);
    return {
      id: `local-fb-${Date.now()}`,
      tier: t,
      mode: m,
      a,
      b,
      op: '+',
      prompt: `${a} + ${b} = ?`,
      answer: a + b,
      options: buildDistractors(a + b, '+', a, b),
      source: 'local-engine',
    };
  }

  function computeScore(stats) {
    const distanceScore = Math.round(stats.distance);
    const correctScore = Math.min(1350, stats.correct * 36);
    const comboScore = Math.min(900, stats.maxCombo * 34);
    const accScore = Math.round(stats.accuracy * 340);
    const speedBonus = stats.victory ? Math.round(Math.max(0, stats.maxTime - stats.elapsed) * 12) : 0;
    const modeMul = stats.mode === 'hard' ? 1.25 : stats.mode === 'easy' ? 0.9 : 1.0;
    return Math.round((distanceScore + correctScore + comboScore + accScore + speedBonus) * modeMul);
  }

  const DEFAULT_TITLES = [
    { id: 'legend', minScore: 2600, victoryOnly: true, badge: '👑', name: '口算绝影宗师', desc: '怪兽连你的尾灯都看不见！' },
    { id: 'lightning', minScore: 2150, victoryOnly: true, badge: '⚡', name: '遗迹闪电侠', desc: '大脑转速突破音障！' },
    { id: 'demon', minScore: 1750, victoryOnly: true, badge: '🔥', name: '极速心算王', desc: '每一道题都是你的氮气瓶！' },
    { id: 'wind', minScore: 1350, victoryOnly: true, badge: '🌪️', name: '丛林追风者', desc: '脚步轻盈，心算飞快！' },
    { id: 'sprinter', minScore: 900, victoryOnly: true, badge: '🏃', name: '逃亡小达人', desc: '成功冲出遗迹传送门！' },
    { id: 'survivor', minScore: 0, victoryOnly: true, badge: '✨', name: '险象环生侠', desc: '惊险逃脱，下次更快！' },
    { id: 'almost', minDistance: 750, victoryOnly: false, badge: '😅', name: '只差临门一脚', desc: '传送门就在眼前，再战一把！' },
    { id: 'runner', minDistance: 450, victoryOnly: false, badge: '💪', name: '算力进阶跑者', desc: '热身完毕，手感正在发烫！' },
    { id: 'rookie', minDistance: 0, victoryOnly: false, badge: '🌱', name: '呆萌小试牛刀', desc: '刚被怪兽挠痒痒，再来复仇！' },
  ];

  function resolveTitle(stats, customTitles) {
    const titles = Array.isArray(customTitles) && customTitles.length ? customTitles : DEFAULT_TITLES;
    if (stats.victory) {
      const victoryList = titles.filter((t) => t.victoryOnly);
      for (const t of victoryList) {
        if (stats.score >= (t.minScore || 0)) return t;
      }
      return victoryList[victoryList.length - 1] || DEFAULT_TITLES[5];
    }
    const defeatList = titles.filter((t) => !t.victoryOnly);
    for (const t of defeatList) {
      if (stats.distance >= (t.minDistance || 0)) return t;
    }
    return defeatList[defeatList.length - 1] || DEFAULT_TITLES[8];
  }

  global.MathEngine = {
    evalArithmetic,
    normalizeOp,
    verifyQuestion,
    buildDistractors,
    getTierForDistance,
    generateQuestion,
    computeScore,
    resolveTitle,
    DEFAULT_TITLES,
  };
})(window);
