/**
 * game.js
 * Main controller & state machine for 《数学口算大逃亡》.
 * Guarantees:
 * - Same-frame pointerdown tactile feedback + audio + haptics
 * - Spam-tap & multi-touch safe (30+ rapid taps never double-score, stall, or crash)
 * - Backgrounding (visibilitychange/pagehide/blur) safely auto-pauses & suspends audio
 * - Complete reset on Restart / Play Again
 * - Strict 30–90s run pacing via escape target distance + storm countdown
 */
(function (global) {
  'use strict';

  const TARGET_DISTANCE = 1000;
  const MAX_TIME_SEC = 90;
  const STORAGE_KEY_BEST = 'math_escape_best_v1';
  const STORAGE_KEY_MODE = 'math_escape_mode_v1';

  const MODE_CFG = {
    easy: {
      label: '轻快',
      baseSpeed: 16.5,
      minSpeed: 11.5,
      maxSpeed: 31,
      monsterBaseSpeed: 13.8,
      correctBoost: 7.4,
      correctGap: 8.5,
      wrongPenaltyGap: 16,
      wrongSpeedDrop: 7.0,
      graceSec: 4.0,
    },
    normal: {
      label: '标准',
      baseSpeed: 15.0,
      minSpeed: 9.8,
      maxSpeed: 32,
      monsterBaseSpeed: 14.2,
      correctBoost: 8.0,
      correctGap: 7.8,
      wrongPenaltyGap: 19,
      wrongSpeedDrop: 8.2,
      graceSec: 3.3,
    },
    hard: {
      label: '挑战',
      baseSpeed: 14.2,
      minSpeed: 9.0,
      maxSpeed: 33.5,
      monsterBaseSpeed: 14.9,
      correctBoost: 8.6,
      correctGap: 7.2,
      wrongPenaltyGap: 22,
      wrongSpeedDrop: 9.2,
      graceSec: 2.7,
    },
  };

  // Safe localStorage wrapper
  function loadStorage(key, fallback) {
    try {
      const val = localStorage.getItem(key);
      return val === null ? fallback : JSON.parse(val);
    } catch (_) {
      return fallback;
    }
  }
  function saveStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {}
  }

  // DOM Cache
  const $ = (id) => document.getElementById(id);
  const el = {
    stage: $('game-stage'),
    canvas: $('world-canvas'),
    coverScreen: $('screen-cover'),
    playScreen: $('screen-play'),
    resultScreen: $('screen-result'),
    pauseOverlay: $('overlay-pause'),
    posterModal: $('modal-poster'),
    countdownBadge: $('countdown-badge'),
    toast: $('toast-tip'),
    btnStart: $('btn-start'),
    btnPause: $('btn-pause'),
    btnMute: $('btn-mute'),
    btnRestart: $('btn-restart'),
    btnResume: $('btn-resume'),
    btnPauseRestart: $('btn-pause-restart'),
    btnBackCover: $('btn-back-cover'),
    btnPlayAgain: $('btn-play-again'),
    btnPoster: $('btn-poster'),
    btnCopyShare: $('btn-copy-share'),
    btnSwapShare: $('btn-swap-share'),
    btnClosePoster: $('btn-close-poster'),
    btnDownloadPoster: $('btn-download-poster'),
    btnResultCover: $('btn-result-cover'),
    posterPreviewImg: $('poster-preview-img'),
    coverBestText: $('cover-best-text'),
    coverModeGroup: $('cover-mode-group'),
    platformSwitch: $('platform-switch'),
    runtimeInfo: $('runtime-info'),
    pauseSubtitle: $('pause-subtitle'),
    hudProgressFill: $('hud-progress-fill'),
    hudRunnerPin: $('hud-runner-pin'),
    hudDistance: $('hud-distance'),
    hudTimer: $('hud-timer'),
    hudSpeed: $('hud-speed'),
    hudGap: $('hud-gap'),
    hudGapPill: $('hud-gap-pill'),
    hudComboBadge: $('hud-combo-badge'),
    hudSourceBadge: $('hud-source-badge'),
    questionExpr: $('question-expr'),
    questionCard: $('question-card'),
    questionHeatFill: $('question-heat-fill'),
    questionTag: $('question-tag'),
    answerGrid: $('answer-grid'),
    answerBtns: Array.from(document.querySelectorAll('.ans-btn')),
    resultHeroIcon: $('result-hero-icon'),
    resultHeading: $('result-heading'),
    resultSub: $('result-sub'),
    resultNewBest: $('result-new-best'),
    resultScore: $('result-score'),
    resultTitleBadge: $('result-title-badge'),
    resultTitleName: $('result-title-name'),
    resultTitleDesc: $('result-title-desc'),
    resultDistance: $('result-distance'),
    resultAccuracy: $('result-accuracy'),
    resultMaxCombo: $('result-max-combo'),
    resultTime: $('result-time'),
    shareCopyText: $('share-copy-text'),
    rippleLayer: $('ripple-layer'),
  };

  const bestData = loadStorage(STORAGE_KEY_BEST, { score: 0, distance: 0 });
  const savedMode = loadStorage(STORAGE_KEY_MODE, 'normal');

  const state = {
    phase: 'cover', // 'cover' | 'countdown' | 'playing' | 'paused' | 'result'
    prevPhaseBeforePause: 'playing',
    mode: MODE_CFG[savedMode] ? savedMode : 'normal',
    distance: 0,
    targetDistance: TARGET_DISTANCE,
    speed: MODE_CFG.normal.baseSpeed,
    gap: 40,
    elapsed: 0,
    combo: 0,
    maxCombo: 0,
    correct: 0,
    wrong: 0,
    score: 0,
    victory: false,
    defeatReason: '',
    currentQuestion: null,
    questionAge: 0,
    questionToken: 0,
    answerLockUntil: 0,
    countdownRemain: 0,
    lastCountdownTick: 4,
    lastAlertAt: 0,
    activePointerIds: new Set(),
    lastResultStats: null,
    lastPosterUrl: '',
    isNewBest: false,
    wasAutoPaused: false,
  };

  const renderer = global.WorldRenderer.createWorldRenderer(el.canvas);
  let rafId = null;
  let lastFrameTime = null;
  let questionSwapTimer = null;
  let toastTimer = null;
  let feedbackCleanTimer = null;

  function showToast(message) {
    if (!el.toast) return;
    el.toast.textContent = message;
    el.toast.classList.add('visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.remove('visible');
    }, 1800);
  }

  function clearTimers() {
    if (questionSwapTimer) {
      clearTimeout(questionSwapTimer);
      questionSwapTimer = null;
    }
    if (feedbackCleanTimer) {
      clearTimeout(feedbackCleanTimer);
      feedbackCleanTimer = null;
    }
  }

  function clearButtonVisuals() {
    state.activePointerIds.clear();
    el.answerBtns.forEach((btn) => {
      btn.classList.remove('is-pressed', 'is-correct', 'is-wrong', 'is-reveal');
      btn.disabled = false;
    });
    if (el.questionCard) {
      el.questionCard.classList.remove('pulse-good', 'shake-bad');
    }
  }

  function spawnRipple(clientX, clientY, isGood) {
    if (!el.rippleLayer || !el.stage) return;
    const rect = el.stage.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    // Cap ripple DOM count so 30x rapid taps stay ultra smooth
    while (el.rippleLayer.childElementCount > 6) {
      el.rippleLayer.removeChild(el.rippleLayer.firstChild);
    }
    const dot = document.createElement('span');
    dot.className = 'tap-ripple ' + (isGood ? 'good' : 'bad');
    dot.style.left = `${x}px`;
    dot.style.top = `${y}px`;
    el.rippleLayer.appendChild(dot);
    setTimeout(() => {
      if (dot.parentNode) dot.parentNode.removeChild(dot);
    }, 360);
  }

  function updateMuteUI() {
    const muted = global.GameAudio.isMuted();
    el.btnMute.classList.toggle('is-muted', muted);
    el.btnMute.setAttribute('aria-label', muted ? '取消静音' : '静音');
    const icon = el.btnMute.querySelector('.ctl-icon');
    if (icon) icon.textContent = muted ? '🔇' : '🔊';
  }

  function updateModeButtonsUI() {
    if (!el.coverModeGroup) return;
    Array.from(el.coverModeGroup.querySelectorAll('.mode-pill')).forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === state.mode);
    });
  }

  function updatePlatformUI() {
    const info = global.PlatformAdapter.getRuntimeInfo();
    if (el.hudSourceBadge) {
      el.hudSourceBadge.textContent = info.sourceLabel;
    }
    if (el.runtimeInfo) {
      el.runtimeInfo.textContent = `当前来源：${info.sourceLabel} · 预生成题池 ${info.poolCount} 题`;
    }
    if (el.platformSwitch) {
      Array.from(el.platformSwitch.querySelectorAll('.plat-btn')).forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.platform === info.platform);
      });
    }
  }

  function updateCoverBest() {
    if (!el.coverBestText) return;
    if (bestData.score > 0) {
      el.coverBestText.textContent = `最佳 ${bestData.score} 分 · ${Math.round(bestData.distance)}m`;
      el.coverBestText.classList.remove('hidden');
    } else {
      el.coverBestText.classList.add('hidden');
    }
  }

  function setScreenVisibility() {
    el.coverScreen.classList.toggle('hidden', state.phase !== 'cover');
    el.playScreen.classList.toggle('hidden', state.phase !== 'playing' && state.phase !== 'countdown' && state.phase !== 'paused');
    el.resultScreen.classList.toggle('hidden', state.phase !== 'result');
    el.pauseOverlay.classList.toggle('hidden', state.phase !== 'paused');
    el.countdownBadge.classList.toggle('hidden', state.phase !== 'countdown');
    if (state.phase !== 'result') {
      el.posterModal.classList.add('hidden');
    }
  }

  function renderQuestion(q) {
    state.currentQuestion = q;
    state.questionAge = 0;
    state.questionToken += 1;
    clearButtonVisuals();
    el.questionExpr.textContent = q.prompt;
    const tierNames = { 1: '热身冲刺', 2: '丛林提速', 3: '遗迹狂飙', 4: '终极冲刺' };
    if (el.questionTag) {
      el.questionTag.textContent = tierNames[q.tier] || '冲刺作答';
      el.questionTag.dataset.tier = String(q.tier || 1);
    }
    el.answerBtns.forEach((btn, idx) => {
      const val = q.options[idx];
      btn.dataset.value = String(val);
      const numEl = btn.querySelector('.ans-num');
      if (numEl) numEl.textContent = String(val);
    });
    if (el.questionHeatFill) {
      el.questionHeatFill.style.transform = 'scaleX(1)';
      el.questionHeatFill.classList.remove('warn', 'danger');
    }
    // Subtle pop-in animation
    el.questionExpr.classList.remove('q-pop');
    void el.questionExpr.offsetWidth;
    el.questionExpr.classList.add('q-pop');
  }

  function loadNextQuestion() {
    const total = state.correct + state.wrong;
    const acc = total > 0 ? state.correct / total : 0.85;
    const tier = global.MathEngine.getTierForDistance(state.distance, state.targetDistance);
    const q = global.PlatformAdapter.getNextQuestion(state.mode, tier, acc);
    renderQuestion(q);
  }

  function updateHud() {
    const ratio = Math.min(1, Math.max(0, state.distance / state.targetDistance));
    const remainSec = Math.max(0, MAX_TIME_SEC - state.elapsed);

    el.hudProgressFill.style.width = `${(ratio * 100).toFixed(1)}%`;
    el.hudRunnerPin.style.left = `${(ratio * 100).toFixed(1)}%`;
    el.hudDistance.textContent = `${Math.round(state.distance)}m`;
    el.hudTimer.textContent = `${Math.ceil(remainSec)}s`;
    el.hudTimer.classList.toggle('is-urgent', remainSec <= 15);
    el.hudSpeed.textContent = `${state.speed.toFixed(1)} m/s`;
    el.hudGap.textContent = `${Math.max(0, Math.round(state.gap))}m`;

    const danger = state.gap < 20;
    const warn = state.gap >= 20 && state.gap < 32;
    el.hudGapPill.classList.toggle('is-danger', danger);
    el.hudGapPill.classList.toggle('is-warn', warn);

    if (state.combo >= 2) {
      el.hudComboBadge.textContent = `🔥 x${state.combo}`;
      el.hudComboBadge.classList.remove('hidden');
      el.hudComboBadge.classList.toggle('is-fever', state.combo >= 5);
    } else {
      el.hudComboBadge.classList.add('hidden');
    }

    // Question speed/grace bar
    const cfg = MODE_CFG[state.mode];
    const heat = Math.max(0, 1 - state.questionAge / (cfg.graceSec + 1.2));
    if (el.questionHeatFill) {
      el.questionHeatFill.style.transform = `scaleX(${heat.toFixed(3)})`;
      el.questionHeatFill.classList.toggle('warn', heat < 0.45 && heat >= 0.22);
      el.questionHeatFill.classList.toggle('danger', heat < 0.22);
    }
  }

  function startNewRun() {
    global.GameAudio.unlock();
    clearTimers();
    global.PlatformAdapter.resetSession();

    const cfg = MODE_CFG[state.mode];
    state.phase = 'countdown';
    state.distance = 0;
    state.speed = cfg.baseSpeed;
    state.gap = 42;
    state.elapsed = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.correct = 0;
    state.wrong = 0;
    state.score = 0;
    state.victory = false;
    state.defeatReason = '';
    state.questionAge = 0;
    state.answerLockUntil = 0;
    state.countdownRemain = 0.92;
    state.lastCountdownTick = 4;
    state.lastAlertAt = 0;
    state.wasAutoPaused = false;
    state.lastPosterUrl = '';
    state.isNewBest = false;

    renderer.reset();
    loadNextQuestion();
    updatePlatformUI();
    updateHud();
    setScreenVisibility();
    el.countdownBadge.textContent = '3';
    el.countdownBadge.classList.remove('go');
    lastFrameTime = performance.now();
    ensureLoopRunning();
  }

  function finishRun(victory, reason) {
    if (state.phase === 'result') return;
    clearTimers();
    clearButtonVisuals();

    state.phase = 'result';
    state.victory = victory;
    state.defeatReason = reason || '';
    if (victory) state.distance = state.targetDistance;

    const total = state.correct + state.wrong;
    const accuracy = total > 0 ? state.correct / total : 0;
    const score = global.MathEngine.computeScore({
      distance: state.distance,
      correct: state.correct,
      maxCombo: state.maxCombo,
      accuracy,
      elapsed: state.elapsed,
      maxTime: MAX_TIME_SEC,
      victory,
      mode: state.mode,
    });
    state.score = score;

    const isNewBest = score > bestData.score;
    state.isNewBest = isNewBest;
    if (isNewBest || state.distance > bestData.distance) {
      if (isNewBest) bestData.score = score;
      if (state.distance > bestData.distance) bestData.distance = Math.round(state.distance);
      saveStorage(STORAGE_KEY_BEST, bestData);
      updateCoverBest();
    }

    const stats = {
      victory,
      distance: state.distance,
      score,
      accuracy,
      maxCombo: state.maxCombo,
      correct: state.correct,
      wrong: state.wrong,
      elapsed: Math.max(0.1, state.elapsed),
      gap: state.gap,
      isNewBest,
      mode: state.mode,
      modeLabel: MODE_CFG[state.mode].label,
      sourceLabel: global.PlatformAdapter.getRuntimeInfo().sourceLabel,
    };
    stats.title = global.MathEngine.resolveTitle(stats, global.PlatformAdapter.getTitles());
    stats.shareCopy = global.PlatformAdapter.getShareCopySync(stats, false);
    state.lastResultStats = stats;

    // Populate Result UI
    el.resultScreen.classList.toggle('is-victory', victory);
    el.resultScreen.classList.toggle('is-defeat', !victory);
    el.resultHeroIcon.textContent = victory ? '🏆' : '👾';
    el.resultHeading.textContent = victory ? '逃出生天！' : '被怪兽追上啦';
    el.resultSub.textContent = victory
      ? `用时 ${stats.elapsed.toFixed(1)} 秒甩开怪兽冲出传送门`
      : (reason === 'time' ? '90 秒石门关闭，差一点就逃出去啦' : `狂奔 ${Math.round(stats.distance)}m，再战一把一定能赢`);
    el.resultNewBest.classList.toggle('hidden', !isNewBest);
    el.resultScore.textContent = String(score);
    el.resultTitleBadge.textContent = stats.title.badge || '⭐';
    el.resultTitleName.textContent = stats.title.name;
    el.resultTitleDesc.textContent = stats.title.desc;
    el.resultDistance.textContent = `${Math.round(stats.distance)}m`;
    el.resultAccuracy.textContent = `${Math.round(accuracy * 100)}%`;
    el.resultMaxCombo.textContent = `${state.maxCombo} 连击`;
    el.resultTime.textContent = `${stats.elapsed.toFixed(1)}s`;
    el.shareCopyText.textContent = stats.shareCopy;

    if (victory) {
      global.GameAudio.playVictory();
      renderer.triggerVictoryBurst();
    } else {
      global.GameAudio.playDefeat();
    }

    // Notify host shell (e.g. 小学刷题乐园) so completed rounds can award bonus stars
    try {
      if (window.parent && window.parent !== window) {
        const targetOrigin =
          window.location.origin && window.location.origin !== 'null'
            ? window.location.origin
            : '*';
        window.parent.postMessage(
          {
            type: 'math-escape:result',
            victory,
            score,
            distance: Math.round(state.distance),
            elapsed: Math.round(stats.elapsed * 10) / 10,
            accuracy: Math.round(accuracy * 100),
            maxCombo: state.maxCombo,
            titleName: stats.title ? stats.title.name : '',
            mode: state.mode,
          },
          targetOrigin
        );
      }
    } catch (_) {}

    // In WeChat mode, upgrade share copy asynchronously if cloud AI replies quickly
    global.PlatformAdapter.requestShareCopyAsync(stats).then((aiCopy) => {
      if (state.phase === 'result' && state.lastResultStats === stats && aiCopy) {
        stats.shareCopy = aiCopy;
        el.shareCopyText.textContent = aiCopy;
        state.lastPosterUrl = '';
      }
    });

    setScreenVisibility();
  }

  function handleAnswerPress(btn, ev) {
    if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
    if (state.phase !== 'playing' || !state.currentQuestion) return;

    // Multi-touch safety: ignore simultaneous extra fingers while committing an answer
    const pointerId = ev && ev.pointerId !== undefined ? ev.pointerId : 'kb';
    if (state.activePointerIds.size > 0 && !state.activePointerIds.has(pointerId)) {
      return;
    }

    const now = performance.now();
    if (now < state.answerLockUntil) {
      return;
    }

    state.activePointerIds.add(pointerId);
    const chosen = Number(btn.dataset.value);
    const q = state.currentQuestion;
    const isCorrect = Number.isFinite(chosen) && chosen === q.answer;
    const cfg = MODE_CFG[state.mode];
    const token = state.questionToken;

    // SAME-FRAME immediate visual + audio + haptic feedback!
    btn.classList.add('is-pressed');
    if (ev && Number.isFinite(ev.clientX) && Number.isFinite(ev.clientY)) {
      spawnRipple(ev.clientX, ev.clientY, isCorrect);
    }

    if (isCorrect) {
      state.correct += 1;
      state.combo += 1;
      if (state.combo > state.maxCombo) state.maxCombo = state.combo;

      const isFast = state.questionAge < 1.35;
      const comboBonus = Math.min(4.2, state.combo * 0.52);
      state.speed = Math.min(cfg.maxSpeed, state.speed + cfg.correctBoost + (isFast ? 1.4 : 0) + comboBonus * 0.35);
      state.gap = Math.min(92, state.gap + cfg.correctGap + (isFast ? 1.8 : 0) + (state.combo >= 5 ? 1.8 : 0));

      btn.classList.add('is-correct');
      el.questionCard.classList.remove('shake-bad');
      el.questionCard.classList.add('pulse-good');

      const cheer = isFast ? '神速!' : global.PlatformAdapter.getEncouragement();
      renderer.triggerCorrect(state.combo, state.gap, cheer);
      global.GameAudio.playCorrect(state.combo);

      state.answerLockUntil = now + 150;
      questionSwapTimer = setTimeout(() => {
        if (state.phase === 'playing' && state.questionToken === token) {
          loadNextQuestion();
        }
      }, 155);
    } else {
      state.wrong += 1;
      state.combo = 0;
      state.speed = Math.max(cfg.minSpeed, state.speed - cfg.wrongSpeedDrop);
      state.gap = Math.max(0, state.gap - cfg.wrongPenaltyGap);

      btn.classList.add('is-wrong');
      el.answerBtns.forEach((b) => {
        if (Number(b.dataset.value) === q.answer) b.classList.add('is-reveal');
      });
      el.questionCard.classList.remove('pulse-good');
      el.questionCard.classList.add('shake-bad');

      renderer.triggerWrong(state.gap, global.PlatformAdapter.getMonsterTaunt());
      global.GameAudio.playWrong();

      if (state.gap <= 0) {
        state.answerLockUntil = now + 300;
        updateHud();
        questionSwapTimer = setTimeout(() => {
          finishRun(false, 'caught');
        }, 240);
        return;
      }

      state.answerLockUntil = now + 260;
      questionSwapTimer = setTimeout(() => {
        if (state.phase === 'playing' && state.questionToken === token) {
          loadNextQuestion();
        }
      }, 270);
    }

    // Safety cleanup so pressed state never sticks after rapid taps
    if (feedbackCleanTimer) clearTimeout(feedbackCleanTimer);
    feedbackCleanTimer = setTimeout(() => {
      state.activePointerIds.delete(pointerId);
      btn.classList.remove('is-pressed');
    }, 120);

    updateHud();
  }

  function pauseGame(isAuto) {
    if (state.phase !== 'playing' && state.phase !== 'countdown') return;
    state.prevPhaseBeforePause = state.phase;
    state.phase = 'paused';
    state.wasAutoPaused = Boolean(isAuto);
    clearButtonVisuals();
    global.GameAudio.suspend();
    if (el.pauseSubtitle) {
      el.pauseSubtitle.textContent = isAuto
        ? '检测到切换后台，已为你贴心暂停'
        : '喘口气，怪兽也被按住啦';
    }
    updatePlatformUI();
    setScreenVisibility();
  }

  function resumeGame() {
    if (state.phase !== 'paused') return;
    state.phase = state.prevPhaseBeforePause === 'countdown' ? 'countdown' : 'playing';
    state.wasAutoPaused = false;
    lastFrameTime = performance.now();
    global.GameAudio.unlock();
    if (state.phase === 'playing') {
      global.GameAudio.resumeBgmIfNeeded();
    }
    global.GameAudio.playTap();
    setScreenVisibility();
    ensureLoopRunning();
  }

  function returnToCover() {
    clearTimers();
    clearButtonVisuals();
    global.GameAudio.stopBgm();
    state.phase = 'cover';
    state.speed = MODE_CFG[state.mode].baseSpeed;
    state.gap = 42;
    state.distance = 0;
    renderer.reset();
    updateCoverBest();
    setScreenVisibility();
  }

  function stepSimulation(dt) {
    if (state.phase === 'countdown') {
      state.countdownRemain -= dt;
      const tick = Math.ceil(state.countdownRemain / 0.3);
      if (tick !== state.lastCountdownTick && tick >= 1 && tick <= 3) {
        state.lastCountdownTick = tick;
        el.countdownBadge.textContent = String(tick);
        el.countdownBadge.classList.remove('go');
        void el.countdownBadge.offsetWidth;
        el.countdownBadge.classList.add('pop');
        global.GameAudio.playCountdownTick(false);
      }
      if (state.countdownRemain <= 0) {
        state.phase = 'playing';
        el.countdownBadge.textContent = '冲!';
        el.countdownBadge.classList.add('go');
        global.GameAudio.playCountdownTick(true);
        global.GameAudio.startBgm();
        setScreenVisibility();
      }
      return;
    }

    if (state.phase !== 'playing') return;

    const cfg = MODE_CFG[state.mode];
    state.elapsed += dt;
    state.questionAge += dt;

    // Speed naturally eases slightly back toward cruise speed if player pauses mentally
    const targetCruise = state.questionAge > cfg.graceSec ? cfg.minSpeed : cfg.baseSpeed;
    const decayRate = state.speed > targetCruise ? 1.55 : 0.7;
    state.speed += (targetCruise - state.speed) * Math.min(1, decayRate * dt);

    // Distance advances with runner speed
    state.distance = Math.min(state.targetDistance, state.distance + state.speed * dt);

    // Monster speed escalates gently over time so rounds stay thrilling and finish within 30–90s
    const timePressure = (state.elapsed / MAX_TIME_SEC) * 5.2;
    const idlePressure = state.questionAge > cfg.graceSec ? (state.questionAge - cfg.graceSec) * 1.45 : 0;
    const monsterSpeed = cfg.monsterBaseSpeed + timePressure + idlePressure;
    const deltaGap = (state.speed - monsterSpeed) * dt;
    state.gap = Math.min(95, Math.max(0, state.gap + deltaGap));

    // Adaptive BGM excitement intensity
    const intensity = Math.max(
      state.distance / state.targetDistance * 0.85,
      state.gap < 22 ? 0.95 : state.combo >= 5 ? 0.7 : 0.15
    );
    global.GameAudio.setBgmIntensity(intensity);

    // Periodic danger thump if monster is really close
    if (state.gap < 18 && state.elapsed - state.lastAlertAt > 1.25) {
      state.lastAlertAt = state.elapsed;
      global.GameAudio.playMonsterAlert();
    }

    updateHud();

    if (state.distance >= state.targetDistance) {
      finishRun(true, 'escaped');
    } else if (state.gap <= 0) {
      finishRun(false, 'caught');
    } else if (state.elapsed >= MAX_TIME_SEC) {
      finishRun(false, 'time');
    }
  }

  function frame(now) {
    if (lastFrameTime === null) lastFrameTime = now;
    const rawDt = (now - lastFrameTime) / 1000;
    lastFrameTime = now;
    // Strict clamp guarantees returning from background never teleports runner/monster
    const dt = Math.min(0.05, Math.max(0, rawDt));

    stepSimulation(dt);
    renderer.render(dt, state);

    rafId = requestAnimationFrame(frame);
  }

  function ensureLoopRunning() {
    if (rafId === null) {
      lastFrameTime = performance.now();
      rafId = requestAnimationFrame(frame);
    }
  }

  // Wire UI Events
  function bindEvents() {
    el.btnStart.addEventListener('click', () => {
      global.GameAudio.playTap();
      startNewRun();
    });

    if (el.coverModeGroup) {
      el.coverModeGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('.mode-pill');
        if (!btn || !MODE_CFG[btn.dataset.mode]) return;
        state.mode = btn.dataset.mode;
        saveStorage(STORAGE_KEY_MODE, state.mode);
        updateModeButtonsUI();
        global.GameAudio.playTap();
      });
    }

    if (el.platformSwitch) {
      el.platformSwitch.addEventListener('click', (e) => {
        const btn = e.target.closest('.plat-btn');
        if (!btn || !btn.dataset.platform) return;
        global.PlatformAdapter.setPlatform(btn.dataset.platform);
        updatePlatformUI();
        global.GameAudio.playTap();
        showToast(`已切换：${global.PlatformAdapter.getRuntimeInfo().sourceLabel}`);
      });
    }

    // Answer buttons: instant pointerdown (zero 300ms click delay!)
    el.answerBtns.forEach((btn) => {
      btn.addEventListener('pointerdown', (ev) => handleAnswerPress(btn, ev), { passive: false });
      btn.addEventListener('pointerup', (ev) => {
        state.activePointerIds.delete(ev.pointerId);
        btn.classList.remove('is-pressed');
      });
      btn.addEventListener('pointercancel', (ev) => {
        state.activePointerIds.delete(ev.pointerId);
        btn.classList.remove('is-pressed');
      });
      btn.addEventListener('contextmenu', (ev) => ev.preventDefault());
    });

    // Keyboard support for desktop testing (1-4 answer, Space/P pause, M mute, R restart)
    window.addEventListener('keydown', (ev) => {
      if (state.phase === 'playing') {
        if (['1', '2', '3', '4'].includes(ev.key)) {
          const btn = el.answerBtns[Number(ev.key) - 1];
          if (btn) handleAnswerPress(btn, { preventDefault: () => {}, pointerId: `kb-${ev.key}` });
          return;
        }
      }
      if (ev.key === 'p' || ev.key === 'P' || ev.key === 'Escape') {
        if (state.phase === 'playing' || state.phase === 'countdown') pauseGame(false);
        else if (state.phase === 'paused') resumeGame();
      } else if (ev.key === 'm' || ev.key === 'M') {
        global.GameAudio.toggleMute();
        updateMuteUI();
      } else if ((ev.key === 'r' || ev.key === 'R') && (state.phase === 'playing' || state.phase === 'paused' || state.phase === 'result')) {
        startNewRun();
      }
    });

    // Persistent Top Controls
    el.btnPause.addEventListener('click', () => {
      global.GameAudio.playTap();
      if (state.phase === 'playing' || state.phase === 'countdown') pauseGame(false);
      else if (state.phase === 'paused') resumeGame();
    });

    el.btnMute.addEventListener('click', () => {
      const muted = global.GameAudio.toggleMute();
      updateMuteUI();
      showToast(muted ? '已静音' : '音效已开启');
    });

    el.btnRestart.addEventListener('click', () => {
      global.GameAudio.playTap();
      startNewRun();
      showToast('已重新开跑！');
    });

    // Pause Overlay Buttons
    el.btnResume.addEventListener('click', resumeGame);
    el.btnPauseRestart.addEventListener('click', () => {
      global.GameAudio.playTap();
      startNewRun();
    });
    el.btnBackCover.addEventListener('click', () => {
      global.GameAudio.playTap();
      returnToCover();
    });

    // Result Screen Buttons
    el.btnPlayAgain.addEventListener('click', () => {
      global.GameAudio.playTap();
      startNewRun();
    });
    el.btnResultCover.addEventListener('click', () => {
      global.GameAudio.playTap();
      returnToCover();
    });

    el.btnSwapShare.addEventListener('click', () => {
      if (!state.lastResultStats) return;
      global.GameAudio.playTap();
      const next = global.PlatformAdapter.getShareCopySync(state.lastResultStats, true);
      state.lastResultStats.shareCopy = next;
      state.lastPosterUrl = '';
      el.shareCopyText.textContent = next;
      showToast('已换一句转发文案');
    });

    el.btnCopyShare.addEventListener('click', () => {
      if (!state.lastResultStats) return;
      global.GameAudio.playTap();
      const text = state.lastResultStats.shareCopy || '';
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(
          () => showToast('转发文案已复制！'),
          () => fallbackCopy(text)
        );
      } else {
        fallbackCopy(text);
      }
    });

    el.btnPoster.addEventListener('click', async () => {
      if (!state.lastResultStats) return;
      global.GameAudio.playTap();
      el.posterModal.classList.remove('hidden');
      try {
        if (!state.lastPosterUrl) {
          state.lastPosterUrl = await global.PosterGenerator.generatePosterDataUrl(state.lastResultStats);
        }
        el.posterPreviewImg.src = state.lastPosterUrl;
      } catch (_) {
        showToast('海报生成失败，请重试');
      }
    });

    el.btnClosePoster.addEventListener('click', () => {
      global.GameAudio.playTap();
      el.posterModal.classList.add('hidden');
    });

    el.btnDownloadPoster.addEventListener('click', () => {
      if (!state.lastPosterUrl) return;
      try {
        const a = document.createElement('a');
        a.href = state.lastPosterUrl;
        a.download = `数学口算大逃亡-${Math.round(state.lastResultStats.score)}分.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        showToast('海报已触发保存');
      } catch (_) {
        showToast('请长按海报图片保存');
      }
    });

    // Global anti-zoom / anti-scroll / anti-overscroll guards
    const prevent = (e) => {
      if (e.cancelable) e.preventDefault();
    };
    document.addEventListener('gesturestart', prevent, { passive: false });
    document.addEventListener('gesturechange', prevent, { passive: false });
    document.addEventListener('gestureend', prevent, { passive: false });
    document.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length > 1) prevent(e);
      else if (state.phase === 'playing' || state.phase === 'countdown') prevent(e);
    }, { passive: false });

    // Background / visibility safety
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (state.phase === 'playing' || state.phase === 'countdown') {
          pauseGame(true);
        } else {
          global.GameAudio.suspend();
        }
        clearButtonVisuals();
      } else {
        lastFrameTime = performance.now();
      }
    });

    window.addEventListener('pagehide', () => {
      if (state.phase === 'playing' || state.phase === 'countdown') pauseGame(true);
      else global.GameAudio.suspend();
    });

    window.addEventListener('blur', () => {
      clearButtonVisuals();
      if (state.phase === 'playing' || state.phase === 'countdown') pauseGame(true);
    });

    window.addEventListener('resize', () => {
      renderer.resize();
    });

    window.addEventListener('orientationchange', () => {
      setTimeout(() => renderer.resize(), 120);
    });
  }

  function fallbackCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast('转发文案已复制！');
    } catch (_) {
      showToast('请长按文案手动复制');
    }
  }

  // Expose minimal read-only inspection hook for automated verification
  global.__MATH_ESCAPE_STATE__ = () => ({
    phase: state.phase,
    mode: state.mode,
    distance: Math.round(state.distance * 10) / 10,
    speed: Math.round(state.speed * 10) / 10,
    gap: Math.round(state.gap * 10) / 10,
    elapsed: Math.round(state.elapsed * 10) / 10,
    combo: state.combo,
    maxCombo: state.maxCombo,
    correct: state.correct,
    wrong: state.wrong,
    score: state.score,
    victory: state.victory,
    answer: state.currentQuestion ? state.currentQuestion.answer : null,
    prompt: state.currentQuestion ? state.currentQuestion.prompt : null,
    activePointers: state.activePointerIds.size,
  });

  // Boot
  updateMuteUI();
  updateModeButtonsUI();
  updatePlatformUI();
  updateCoverBest();
  bindEvents();
  setScreenVisibility();
  ensureLoopRunning();
})(window);
