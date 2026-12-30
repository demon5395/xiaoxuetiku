/**
 * audio.js
 * Zero-latency Web Audio API synthesizer + adaptive playful chase beat + safe haptics.
 * No external MP3 dependencies so sound works offline, in WeChat/Douyin WebViews, and instantly on first tap.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY_MUTE = 'math_escape_muted_v1';
  // Bright C-major pentatonic frequencies climbing upward for combo exhilaration
  const COMBO_NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

  let ctx = null;
  let muted = false;
  let masterGain = null;
  let bgmTimer = null;
  let bgmStep = 0;
  let bgmActive = false;
  let bgmIntensity = 0; // 0..1 (higher near 1000m or monster close)

  try {
    muted = localStorage.getItem(STORAGE_KEY_MUTE) === '1';
  } catch (_) {
    muted = false;
  }

  function ensureContext() {
    if (ctx) return ctx;
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.72;
      masterGain.connect(ctx.destination);
    } catch (_) {
      ctx = null;
    }
    return ctx;
  }

  function unlock() {
    const c = ensureContext();
    if (!c) return;
    if (c.state === 'suspended') {
      try {
        c.resume().catch(() => {});
      } catch (_) {}
    }
  }

  function suspend() {
    if (ctx && ctx.state === 'running') {
      try {
        ctx.suspend().catch(() => {});
      } catch (_) {}
    }
    stopBgmLoop();
  }

  function resumeBgmIfNeeded() {
    if (bgmActive && !muted) {
      unlock();
      startBgmLoop();
    }
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    try {
      localStorage.setItem(STORAGE_KEY_MUTE, muted ? '1' : '0');
    } catch (_) {}
    if (masterGain && ctx) {
      try {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, ctx.currentTime, 0.015);
      } catch (_) {
        masterGain.gain.value = muted ? 0 : 0.72;
      }
    }
    if (muted) stopBgmLoop();
    else if (bgmActive) startBgmLoop();
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function vibrate(pattern) {
    if (muted) return;
    try {
      if (navigator && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch (_) {}
  }

  function playTone(freq, startOffset, duration, type, peakGain, slideToFreq) {
    if (muted) return;
    const c = ensureContext();
    if (!c || !masterGain) return;
    try {
      const now = c.currentTime + (startOffset || 0);
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (slideToFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideToFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peakGain || 0.18, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch (_) {}
  }

  function playNoiseBurst(duration, peakGain, filterFreq) {
    if (muted) return;
    const c = ensureContext();
    if (!c || !masterGain) return;
    try {
      const sampleRate = c.sampleRate;
      const len = Math.max(1, Math.floor(sampleRate * duration));
      const buf = c.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq || 1200;
      filter.Q.value = 1.1;
      const gain = c.createGain();
      gain.gain.setValueAtTime(peakGain || 0.08, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);
      src.start();
    } catch (_) {}
  }

  function playTap() {
    unlock();
    playTone(320, 0, 0.045, 'triangle', 0.1, 460);
  }

  function playCorrect(combo) {
    unlock();
    const idx = Math.min(COMBO_NOTES.length - 1, Math.max(0, (combo || 1) - 1));
    const root = COMBO_NOTES[idx];
    // Crisp marimba chime
    playTone(root, 0, 0.14, 'triangle', 0.22, root * 1.01);
    playTone(root * 2, 0.02, 0.11, 'sine', 0.08);
    // Boost shimmer on 3+ combo
    if (combo >= 3) {
      playTone(root * 1.25, 0.045, 0.18, 'triangle', 0.14);
      playNoiseBurst(0.11, 0.045, 2200);
    }
    if (combo >= 5) {
      playTone(root * 1.5, 0.08, 0.24, 'sine', 0.15);
      vibrate([14, 22, 18]);
    } else {
      vibrate(16);
    }
  }

  function playWrong() {
    unlock();
    // Playful cartoon bonk descending buzz
    playTone(215, 0, 0.18, 'sawtooth', 0.14, 118);
    playTone(158, 0.06, 0.22, 'triangle', 0.16, 86);
    playNoiseBurst(0.09, 0.07, 420);
    vibrate([42, 28, 52]);
  }

  function playCountdownTick(isGo) {
    unlock();
    if (isGo) {
      playTone(587.33, 0, 0.14, 'triangle', 0.2);
      playTone(880.0, 0.05, 0.26, 'triangle', 0.22);
      vibrate([18, 16, 22]);
    } else {
      playTone(440, 0, 0.09, 'sine', 0.14);
    }
  }

  function playVictory() {
    unlock();
    stopBgm();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      playTone(n, i * 0.095, 0.28 + (i === 3 ? 0.35 : 0), 'triangle', 0.2);
      playTone(n * 1.5, i * 0.095 + 0.03, 0.18, 'sine', 0.06);
    });
    vibrate([22, 35, 22, 35, 68]);
  }

  function playDefeat() {
    unlock();
    stopBgm();
    playTone(330, 0, 0.2, 'sawtooth', 0.11, 260);
    playTone(260, 0.16, 0.24, 'triangle', 0.14, 180);
    playTone(190, 0.34, 0.38, 'triangle', 0.16, 110);
    vibrate([70, 35, 110]);
  }

  function playMonsterAlert() {
    if (muted) return;
    playTone(115, 0, 0.12, 'triangle', 0.12, 82);
  }

  // Cheerful light marimba/percussion chase groove
  const BASS_PATTERN = [130.81, 0, 146.83, 0, 164.81, 0, 146.83, 0];
  const MARIMBA_PATTERN = [523.25, 0, 659.25, 587.33, 783.99, 0, 659.25, 0];

  function scheduleBgmStep() {
    if (!bgmActive || muted) return;
    const c = ensureContext();
    if (!c || c.state !== 'running') return;
    const s = bgmStep % 8;
    const bass = BASS_PATTERN[s];
    const lead = MARIMBA_PATTERN[s];
    const speedLift = 1 + bgmIntensity * 0.06;

    if (bass) playTone(bass, 0, 0.13, 'triangle', 0.048);
    if (lead && (s % 2 === 0 || bgmIntensity > 0.35)) {
      playTone(lead * speedLift, 0, 0.11, 'sine', 0.032 + bgmIntensity * 0.015);
    }
    if (s === 2 || s === 6) {
      playNoiseBurst(0.032, 0.016, 3600);
    }
    bgmStep++;
  }

  function startBgmLoop() {
    stopBgmLoop();
    if (muted || !bgmActive) return;
    const intervalMs = Math.round(235 - bgmIntensity * 48);
    bgmTimer = setInterval(scheduleBgmStep, intervalMs);
  }

  function stopBgmLoop() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  function startBgm() {
    bgmActive = true;
    bgmStep = 0;
    unlock();
    startBgmLoop();
  }

  function setBgmIntensity(val) {
    const clamped = Math.min(1, Math.max(0, val || 0));
    const bucketChanged = Math.floor(clamped * 3) !== Math.floor(bgmIntensity * 3);
    bgmIntensity = clamped;
    if (bgmActive && !muted && bucketChanged) {
      startBgmLoop();
    }
  }

  function stopBgm() {
    bgmActive = false;
    stopBgmLoop();
  }

  global.GameAudio = {
    unlock,
    suspend,
    resumeBgmIfNeeded,
    isMuted,
    setMuted,
    toggleMute,
    vibrate,
    playTap,
    playCorrect,
    playWrong,
    playCountdownTick,
    playVictory,
    playDefeat,
    playMonsterAlert,
    startBgm,
    setBgmIntensity,
    stopBgm,
  };
})(window);
