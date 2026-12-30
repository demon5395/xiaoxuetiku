/**
 * platform-adapter.js
 * Dual-platform content & AI adapter for 《数学口算大逃亡》:
 *   - WeChat mode (`wechat`): calls CloudBase function `math-escape-ai` for real-time AI questions & share copy,
 *     strictly verifying every returned expression and degrading gracefully on timeout/offline.
 *   - Douyin mode (`douyin`): uses the verified pre-generated fallback pool (`douyin-pool.js` / `data/douyin-pool.json`).
 *   - H5 Auto mode (`h5`): instant zero-latency local generator blended with pool encouragements/templates.
 *
 * Force any mode via URL query: ?platform=wechat | ?platform=douyin | ?platform=h5
 */
(function (global) {
  'use strict';

  const POOL = global.DOUYIN_PREGEN_POOL || null;

  function detectInitialPlatform() {
    try {
      const params = new URLSearchParams(window.location.search);
      const forced = params.get('platform');
      if (forced === 'wechat' || forced === 'douyin' || forced === 'h5') {
        return forced;
      }
    } catch (_) {
      /* ignore */
    }
    if (typeof global.wx !== 'undefined' && global.wx && global.wx.cloud && typeof global.wx.cloud.callFunction === 'function') {
      return 'wechat';
    }
    if (typeof global.tt !== 'undefined' && global.tt) {
      return 'douyin';
    }
    return 'h5';
  }

  const state = {
    platform: detectInitialPlatform(),
    cloudAvailable: false,
    lastSourceLabel: '瞬时题库',
    recentPrompts: new Set(),
    poolData: POOL,
    poolCursor: {},
    aiPrefetchQueue: [],
    aiInflight: false,
    shareCopyCursor: 0,
    lastLatencyMs: 0,
  };

  function updateSourceLabel() {
    if (state.platform === 'wechat') {
      state.lastSourceLabel = state.cloudAvailable ? '微信AI实时出题' : '微信云降级题库';
    } else if (state.platform === 'douyin') {
      state.lastSourceLabel = '抖音预生成池';
    } else {
      state.lastSourceLabel = '本地瞬时题库';
    }
  }
  updateSourceLabel();

  // Optionally try refreshing JSON pool when hosted over HTTP (no error under file://)
  function tryLoadDouyinPoolJson() {
    if (state.poolData) return;
    if (typeof fetch !== 'function') return;
    if (window.location.protocol === 'file:') return;
    fetch('./data/douyin-pool.json', { cache: 'force-cache' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json && json.modes) state.poolData = json;
      })
      .catch(() => {
        /* ignore offline/CORS */
      });
  }
  tryLoadDouyinPoolJson();

  function setPlatform(nextPlatform) {
    if (!['h5', 'wechat', 'douyin'].includes(nextPlatform)) return;
    state.platform = nextPlatform;
    state.aiPrefetchQueue = [];
    updateSourceLabel();
    if (nextPlatform === 'wechat') {
      checkWeChatCloud();
    }
  }

  function checkWeChatCloud() {
    const ok = Boolean(
      typeof global.wx !== 'undefined' &&
      global.wx &&
      global.wx.cloud &&
      typeof global.wx.cloud.callFunction === 'function'
    );
    state.cloudAvailable = ok;
    updateSourceLabel();
    return ok;
  }
  checkWeChatCloud();

  function rememberPrompt(prompt) {
    state.recentPrompts.add(prompt);
    if (state.recentPrompts.size > 40) {
      const first = state.recentPrompts.values().next().value;
      state.recentPrompts.delete(first);
    }
  }

  function pickFromDouyinPool(mode, tier) {
    const pool = state.poolData;
    if (!pool || !pool.modes) return null;
    const modeBucket = pool.modes[mode] || pool.modes.normal;
    if (!modeBucket) return null;
    const list = modeBucket[tier] || modeBucket[1];
    if (!Array.isArray(list) || list.length === 0) return null;

    const key = `${mode}-${tier}`;
    let cursor = state.poolCursor[key] || 0;
    for (let i = 0; i < list.length; i++) {
      const idx = (cursor + i) % list.length;
      const item = list[idx];
      if (!state.recentPrompts.has(item.prompt)) {
        state.poolCursor[key] = (idx + 1) % list.length;
        const verified = global.MathEngine.verifyQuestion({
          ...item,
          source: 'douyin-pregen-pool',
        });
        if (verified) return verified;
      }
    }
    const fallback = list[cursor % list.length];
    state.poolCursor[key] = (cursor + 1) % list.length;
    return global.MathEngine.verifyQuestion({ ...fallback, source: 'douyin-pregen-pool' });
  }

  function callWeChatCloudWithTimeout(payload, timeoutMs) {
    return new Promise((resolve, reject) => {
      if (!checkWeChatCloud()) {
        return reject(new Error('wx.cloud unavailable'));
      }
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('wx.cloud timeout'));
        }
      }, timeoutMs);

      try {
        global.wx.cloud.callFunction({
          name: 'math-escape-ai',
          data: payload,
          success: (res) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(res && res.result ? res.result : null);
          },
          fail: (err) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            reject(err || new Error('wx.cloud call failed'));
          },
        });
      } catch (err) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      }
    });
  }

  function prefetchWeChatBatch(mode, tier, recentAccuracy) {
    if (state.platform !== 'wechat' || !state.cloudAvailable) return;
    if (state.aiInflight || state.aiPrefetchQueue.length >= 4) return;
    state.aiInflight = true;
    const t0 = performance.now();

    callWeChatCloudWithTimeout(
      { action: 'questions', mode, tier, count: 8, recentAccuracy },
      2400
    )
      .then((res) => {
        state.lastLatencyMs = Math.round(performance.now() - t0);
        const list = res && Array.isArray(res.questions) ? res.questions : [];
        for (const raw of list) {
          const v = global.MathEngine.verifyQuestion({ ...raw, source: res.mode === 'ai' ? 'wechat-cloud-ai' : 'wechat-cloud-fallback' });
          if (v && !state.recentPrompts.has(v.prompt)) {
            state.aiPrefetchQueue.push(v);
          }
        }
        state.lastSourceLabel = res && res.mode === 'ai' ? '微信AI实时出题' : '微信云降级题库';
      })
      .catch(() => {
        state.lastSourceLabel = '微信云降级题库';
      })
      .finally(() => {
        state.aiInflight = false;
      });
  }

  /**
   * Synchronous zero-latency question provider so gameplay NEVER waits or stalls on network.
   * In WeChat mode it consumes verified prefetched AI questions when ready and triggers background refill.
   */
  function getNextQuestion(mode, tier, recentAccuracy) {
    let q = null;

    if (state.platform === 'wechat') {
      while (state.aiPrefetchQueue.length > 0 && !q) {
        const candidate = state.aiPrefetchQueue.shift();
        if (candidate && candidate.tier === tier) {
          q = candidate;
        }
      }
      if (state.aiPrefetchQueue.length < 4) {
        prefetchWeChatBatch(mode, tier, recentAccuracy);
      }
      if (!q) {
        q = pickFromDouyinPool(mode, tier) || global.MathEngine.generateQuestion(mode, tier, state.recentPrompts);
      }
    } else if (state.platform === 'douyin') {
      q = pickFromDouyinPool(mode, tier) || global.MathEngine.generateQuestion(mode, tier, state.recentPrompts);
    } else {
      // H5 instant local engine blended nicely
      q = Math.random() < 0.35
        ? (pickFromDouyinPool(mode, tier) || global.MathEngine.generateQuestion(mode, tier, state.recentPrompts))
        : global.MathEngine.generateQuestion(mode, tier, state.recentPrompts);
    }

    if (q) rememberPrompt(q.prompt);
    return q;
  }

  function resetSession() {
    state.recentPrompts.clear();
    state.aiPrefetchQueue = [];
    state.shareCopyCursor = 0;
  }

  function getEncouragement() {
    const list = (state.poolData && state.poolData.encouragements) || ['神速！', '太猛啦！', '怪兽吃灰！', '完美加速！'];
    return list[Math.floor(Math.random() * list.length)];
  }

  function getMonsterTaunt() {
    const list = (state.poolData && state.poolData.monsterTaunts) || ['差点咬到鞋跟！', '快跑呀！', '稳住加速！'];
    return list[Math.floor(Math.random() * list.length)];
  }

  function getTitles() {
    return (state.poolData && state.poolData.titles) || global.MathEngine.DEFAULT_TITLES;
  }

  function formatTemplate(tpl, stats) {
    return tpl
      .replace(/\{distance\}/g, String(Math.round(stats.distance)))
      .replace(/\{score\}/g, String(Math.round(stats.score)))
      .replace(/\{title\}/g, stats.title.name)
      .replace(/\{accuracy\}/g, String(Math.round(stats.accuracy * 100)))
      .replace(/\{maxCombo\}/g, String(stats.maxCombo))
      .replace(/\{time\}/g, stats.elapsed.toFixed(1))
      .replace(/\{gap\}/g, String(Math.max(1, Math.round(stats.gap))));
  }

  function getShareCopySync(stats, advance) {
    const bucket = stats.victory ? 'victory' : 'defeat';
    const templates = (state.poolData && state.poolData.shareTemplates && state.poolData.shareTemplates[bucket]) || [
      stats.victory
        ? '我在《数学口算大逃亡》跑出 {distance}m 拿下 {score} 分，荣获【{title}】！敢来挑战吗？'
        : '我在《数学口算大逃亡》狂奔 {distance}m 拿下 {score} 分【{title}】，快来帮我复仇！',
    ];
    if (advance) {
      state.shareCopyCursor = (state.shareCopyCursor + 1) % templates.length;
    }
    const tpl = templates[state.shareCopyCursor % templates.length];
    return formatTemplate(tpl, stats);
  }

  function requestShareCopyAsync(stats) {
    if (state.platform === 'wechat' && state.cloudAvailable) {
      return callWeChatCloudWithTimeout(
        {
          action: 'shareCopy',
          stats: {
            victory: stats.victory,
            distance: Math.round(stats.distance),
            score: Math.round(stats.score),
            accuracy: Math.round(stats.accuracy * 100),
            maxCombo: stats.maxCombo,
            title: stats.title.name,
          },
        },
        2200
      )
        .then((res) => (res && res.copy ? res.copy : getShareCopySync(stats, false)))
        .catch(() => getShareCopySync(stats, false));
    }
    return Promise.resolve(getShareCopySync(stats, false));
  }

  function getRuntimeInfo() {
    const poolCount = state.poolData && state.poolData.modes
      ? Object.values(state.poolData.modes).reduce(
          (sum, tiers) => sum + Object.values(tiers).reduce((s, arr) => s + arr.length, 0),
          0
        )
      : 0;
    return {
      platform: state.platform,
      cloudAvailable: state.cloudAvailable,
      sourceLabel: state.lastSourceLabel,
      poolCount,
      lastLatencyMs: state.lastLatencyMs,
    };
  }

  global.PlatformAdapter = {
    getPlatform: () => state.platform,
    setPlatform,
    getNextQuestion,
    resetSession,
    getEncouragement,
    getMonsterTaunt,
    getTitles,
    getShareCopySync,
    requestShareCopyAsync,
    getRuntimeInfo,
  };
})(window);
