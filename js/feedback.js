import { el } from "./utils.js?v=8a6c9e358d";

const MUTE_STORAGE_KEY = "primary_quiz_muted";

let audioCtx = null;
let confettiCanvas = null;
let confettiCtx = null;
let confettiRaf = null;
let particles = [];

export function isMuted() {
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setMuted(muted) {
  try {
    window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? "1" : "0");
  } catch {
    // Ignore storage errors in restricted contexts.
  }
  return Boolean(muted);
}

export function toggleMute() {
  const next = !isMuted();
  setMuted(next);
  return next;
}

function getAudioContext() {
  if (typeof window === "undefined") return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!audioCtx) {
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playNotes(notes, { type = "triangle", gainPeak = 0.14 } = {}) {
  if (isMuted()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const baseTime = ctx.currentTime + 0.01;

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = baseTime + note.delay;
      const dur = note.duration;

      osc.type = note.type || type;
      osc.frequency.setValueAtTime(note.freq, start);
      if (typeof note.slideTo === "number") {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(40, note.slideTo),
          start + dur,
        );
      }

      const peak = note.volume ?? gainPeak;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + Math.min(0.018, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc.stop(start + dur + 0.025);
    }
  } catch {
    // Web Audio failure should never interrupt quiz flow.
  }
}

/**
 * Play a tiny playful water-drop pop when tapping switches or controls.
 */
export function playTapSound() {
  playNotes(
    [{ freq: 580, slideTo: 760, delay: 0.0, duration: 0.055, volume: 0.08, type: "sine" }],
  );
}

/**
 * Play a cute 2-note chime for toggle switches (e.g., pinyin / sound on-off).
 * @param {boolean} active
 */
export function playToggleSound(active = true) {
  if (active) {
    playNotes([
      { freq: 587.33, delay: 0.0, duration: 0.08, volume: 0.09, type: "sine" },
      { freq: 880.0, delay: 0.05, duration: 0.12, volume: 0.1, type: "triangle" },
    ]);
    return;
  }
  playNotes([
    { freq: 740.0, delay: 0.0, duration: 0.07, volume: 0.08, type: "sine" },
    { freq: 523.25, delay: 0.05, duration: 0.1, volume: 0.08, type: "sine" },
  ]);
}

/**
 * Play bubbly music-box chimes when answering correctly.
 * @param {number} streak
 */
export function playCorrectSound(streak = 1) {
  if (streak >= 3) {
    // Rainbow combo arpeggio with sparkling octave bell
    playNotes([
      { freq: 659.25, delay: 0.0, duration: 0.11, volume: 0.12, type: "triangle" }, // E5
      { freq: 783.99, delay: 0.06, duration: 0.11, volume: 0.12, type: "triangle" }, // G5
      { freq: 880.0, delay: 0.12, duration: 0.11, volume: 0.12, type: "triangle" }, // A5
      { freq: 1046.5, delay: 0.18, duration: 0.14, volume: 0.14, type: "sine" }, // C6
      { freq: 1318.51, delay: 0.24, duration: 0.26, volume: 0.14, type: "sine" }, // E6
      { freq: 2093.0, delay: 0.25, duration: 0.22, volume: 0.05, type: "sine" }, // C7 sparkle
    ]);
    return;
  }

  // Cheerful "ding-dong-bling!" marimba + bell pop
  playNotes([
    { freq: 587.33, delay: 0.0, duration: 0.1, volume: 0.12, type: "triangle" }, // D5
    { freq: 783.99, delay: 0.06, duration: 0.11, volume: 0.13, type: "triangle" }, // G5
    { freq: 1046.5, delay: 0.13, duration: 0.22, volume: 0.14, type: "sine" }, // C6
    { freq: 1567.98, delay: 0.14, duration: 0.18, volume: 0.05, type: "sine" }, // G6 sparkle
  ]);
}

/**
 * Play a soft, cute bouncy "boing~" encouraging sound on incorrect answer.
 */
export function playWrongSound() {
  playNotes([
    { freq: 392.0, slideTo: 293.66, delay: 0.0, duration: 0.14, volume: 0.09, type: "sine" },
    { freq: 293.66, slideTo: 329.63, delay: 0.13, duration: 0.18, volume: 0.08, type: "sine" },
  ]);
}

/**
 * Play a cute music-box badge chime when unlocking a new medal.
 */
export function playBadgeSound() {
  playNotes([
    { freq: 783.99, delay: 0.0, duration: 0.1, volume: 0.11, type: "sine" },
    { freq: 1046.5, delay: 0.07, duration: 0.1, volume: 0.12, type: "sine" },
    { freq: 1318.51, delay: 0.14, duration: 0.12, volume: 0.13, type: "sine" },
    { freq: 1567.98, delay: 0.21, duration: 0.3, volume: 0.14, type: "triangle" },
  ]);
}

/**
 * Play celebration music-box fanfare on completing a quiz session.
 * @param {boolean} [great]
 */
export function playFinishSound(great = true) {
  if (great) {
    playNotes([
      { freq: 523.25, delay: 0.0, duration: 0.11, volume: 0.12, type: "triangle" },
      { freq: 659.25, delay: 0.08, duration: 0.11, volume: 0.12, type: "triangle" },
      { freq: 783.99, delay: 0.16, duration: 0.11, volume: 0.13, type: "triangle" },
      { freq: 1046.5, delay: 0.24, duration: 0.13, volume: 0.14, type: "sine" },
      { freq: 783.99, delay: 0.34, duration: 0.09, volume: 0.11, type: "triangle" },
      { freq: 1046.5, delay: 0.42, duration: 0.34, volume: 0.16, type: "sine" },
      { freq: 1567.98, delay: 0.43, duration: 0.3, volume: 0.07, type: "sine" },
    ]);
    return;
  }
  playNotes([
    { freq: 523.25, delay: 0.0, duration: 0.12, volume: 0.11, type: "sine" },
    { freq: 659.25, delay: 0.09, duration: 0.12, volume: 0.12, type: "sine" },
    { freq: 783.99, delay: 0.18, duration: 0.26, volume: 0.13, type: "triangle" },
  ]);
}

const CONFETTI_COLORS = [
  "#FF7A7A",
  "#FFD166",
  "#4ECDC4",
  "#6C9BFF",
  "#FF9FF3",
  "#58D68D",
];

function ensureConfettiCanvas() {
  if (typeof document === "undefined") return null;
  if (!confettiCanvas) {
    confettiCanvas = document.createElement("canvas");
    confettiCanvas.className = "confetti-overlay";
    confettiCanvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(confettiCanvas);
    confettiCtx = confettiCanvas.getContext("2d");
  }
  const dpr = window.devicePixelRatio || 1;
  const w = window.innerWidth;
  const h = window.innerHeight;
  confettiCanvas.width = Math.floor(w * dpr);
  confettiCanvas.height = Math.floor(h * dpr);
  confettiCanvas.style.width = `${w}px`;
  confettiCanvas.style.height = `${h}px`;
  if (confettiCtx) {
    confettiCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  return confettiCtx;
}

function drawStarShape(ctx, x, y, r, rotation) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  for (let i = 0; i < 5; i += 1) {
    const outerAngle = (i * 2 * Math.PI) / 5 - Math.PI / 2;
    const innerAngle = outerAngle + Math.PI / 5;
    if (i === 0) {
      ctx.moveTo(Math.cos(outerAngle) * r, Math.sin(outerAngle) * r);
    } else {
      ctx.lineTo(Math.cos(outerAngle) * r, Math.sin(outerAngle) * r);
    }
    ctx.lineTo(Math.cos(innerAngle) * (r * 0.48), Math.sin(innerAngle) * (r * 0.48));
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Launch a cheerful confetti + star burst overlay.
 * @param {{ intense?: boolean }} [options]
 */
export function launchCelebration({ intense = false } = {}) {
  const ctx = ensureConfettiCanvas();
  if (!ctx) return;

  const w = window.innerWidth;
  const h = window.innerHeight;
  const count = intense ? 85 : 44;

  const origins = intense
    ? [
        { x: w * 0.25, y: h * 0.48 },
        { x: w * 0.5, y: h * 0.35 },
        { x: w * 0.75, y: h * 0.48 },
      ]
    : [{ x: w * 0.5, y: h * 0.42 }];

  for (let i = 0; i < count; i += 1) {
    const origin = origins[i % origins.length];
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.1;
    const speed = (intense ? 5.5 : 4.2) + Math.random() * 6.5;
    particles.push({
      x: origin.x + (Math.random() - 0.5) * 36,
      y: origin.y + (Math.random() - 0.5) * 20,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.5,
      size: 6 + Math.random() * 6,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      isStar: i % 2 === 0,
      rotation: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.22,
      life: 0,
      maxLife: 65 + Math.random() * 35,
    });
  }

  if (confettiRaf !== null) return;

  const tick = () => {
    if (!confettiCtx || !confettiCanvas) {
      confettiRaf = null;
      return;
    }
    const cw = window.innerWidth;
    const ch = window.innerHeight;
    confettiCtx.clearRect(0, 0, cw, ch);

    const alive = [];
    for (const p of particles) {
      p.life += 1;
      if (p.life >= p.maxLife) continue;
      p.vy += 0.19;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.vr;

      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      confettiCtx.globalAlpha = alpha;
      confettiCtx.fillStyle = p.color;

      if (p.isStar) {
        drawStarShape(confettiCtx, p.x, p.y, p.size * 0.85, p.rotation);
      } else {
        confettiCtx.save();
        confettiCtx.translate(p.x, p.y);
        confettiCtx.rotate(p.rotation);
        confettiCtx.fillRect(-p.size * 0.55, -p.size * 0.3, p.size * 1.1, p.size * 0.6);
        confettiCtx.restore();
      }
      alive.push(p);
    }

    confettiCtx.globalAlpha = 1;
    particles = alive;
    if (particles.length > 0) {
      confettiRaf = window.requestAnimationFrame(tick);
    } else {
      confettiCtx.clearRect(0, 0, cw, ch);
      confettiRaf = null;
    }
  };

  confettiRaf = window.requestAnimationFrame(tick);
}

/**
 * Show a floating star reward pill (e.g. "+1 ⭐", "连对加星 +1 ⭐").
 * @param {string} text
 * @param {HTMLElement | null} [anchorEl]
 */
export function showFloatingStar(text, anchorEl = null) {
  if (typeof document === "undefined") return;
  const popup = el("div", { className: "floating-star-toast", text });

  let left = window.innerWidth * 0.5;
  let top = Math.max(24, window.innerHeight * 0.14);
  if (anchorEl && typeof anchorEl.getBoundingClientRect === "function") {
    const rect = anchorEl.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      left = rect.left + rect.width / 2;
      top = Math.max(16, rect.top - 12);
    }
  }
  const safeMargin = Math.min(110, window.innerWidth * 0.28);
  left = Math.max(safeMargin, Math.min(window.innerWidth - safeMargin, left));

  popup.style.left = `${left}px`;
  popup.style.top = `${top}px`;
  document.body.appendChild(popup);

  window.setTimeout(() => {
    popup.remove();
  }, 1350);
}
