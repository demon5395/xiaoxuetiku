import { PET_SHOP_ITEMS } from "./pet_shop_engine.js?v=c2e31204e0";
import { loadPlaygroundStats } from "./playground_shared.js?v=c2e31204e0";
import { el } from "./utils.js?v=c2e31204e0";

const IDLE_SRC = "./assets/mascot-idle.png";

const MASCOT_STATES = {
  idle: {
    src: IDLE_SRC,
    sticker: "🐾",
    animClass: "mascot-anim-idle",
    defaultBubble: "选好年级和学科，我们一起开心闯关吧！",
  },
  happy: {
    src: "./assets/mascot-happy.png",
    sticker: "✨",
    animClass: "mascot-anim-happy",
    defaultBubble: "太棒啦！你答对这题啦！",
  },
  crown: {
    src: "./assets/mascot-crown.png",
    sticker: "👑",
    animClass: "mascot-anim-crown",
    defaultBubble: "连对小冠军！小柴犬为你戴上皇冠！",
  },
  encourage: {
    src: "./assets/mascot-encourage.png",
    sticker: "💪",
    animClass: "mascot-anim-encourage",
    defaultBubble: "没关系哦，看看解析，下次一定拿满分！",
  },
};

const enabledPoses = new Set(["idle"]);
const missingAssets = new Set();
let manifestPromise = null;

/**
 * Parse manifest JSON payload into a normalized Set of enabled mascot pose names.
 * Always includes "idle" as a safe baseline.
 * @param {unknown} payload
 * @returns {Set<string>}
 */
export function parseMascotManifest(payload) {
  const poses = new Set(["idle"]);
  if (payload && typeof payload === "object" && Array.isArray(payload.mascotPoses)) {
    for (const pose of payload.mascotPoses) {
      if (typeof pose === "string" && pose in MASCOT_STATES) {
        poses.add(pose);
      }
    }
  }
  return poses;
}

/**
 * Resolve which image URL should be rendered for a given state without triggering 404s.
 * @param {string} stateName
 * @param {Set<string>} [posesSet]
 * @param {Set<string>} [failedSet]
 * @returns {string}
 */
export function resolveMascotSrc(
  stateName,
  posesSet = enabledPoses,
  failedSet = missingAssets,
) {
  const key = stateName in MASCOT_STATES ? stateName : "idle";
  const cfg = MASCOT_STATES[key];
  if (!posesSet.has(key) || failedSet.has(cfg.src)) {
    return IDLE_SRC;
  }
  return cfg.src;
}

/**
 * Load /assets/manifest.json once on startup to discover which mascot poses exist on disk.
 * @returns {Promise<Set<string>>}
 */
export function loadMascotManifest() {
  if (typeof fetch !== "function") {
    return Promise.resolve(enabledPoses);
  }
  if (!manifestPromise) {
    manifestPromise = fetch("./assets/manifest.json")
      .then((res) => (res && res.ok ? res.json() : null))
      .then((data) => {
        const parsed = parseMascotManifest(data);
        for (const pose of parsed) {
          enabledPoses.add(pose);
        }
        return enabledPoses;
      })
      .catch(() => enabledPoses);
  }
  return manifestPromise;
}

if (typeof window !== "undefined" && typeof fetch === "function") {
  loadMascotManifest();
}

/**
 * Create a self-contained Shiba Inu mascot widget with safe fallback to idle image.
 * @param {{ initialState?: string, initialText?: string, compact?: boolean }} [options]
 */
export function createMascotWidget({
  initialState = "idle",
  initialText = "",
  compact = false,
} = {}) {
  const img = el("img", {
    className: "mascot-img",
    alt: "学习伙伴小柴犬",
    src: IDLE_SRC,
  });

  const stickerEl = el("span", { className: "mascot-sticker", text: "🐾" });
  const gearHatEl = el("span", { className: "mascot-gear-hat", text: "" });
  const gearAccEl = el("span", { className: "mascot-gear-acc", text: "" });
  const stageEl = el("div", { className: "mascot-stage" }, [img, stickerEl, gearHatEl, gearAccEl]);
  const bubbleText = el("p", { className: "mascot-bubble-text", text: "" });
  const bubbleEl = el("div", { className: "mascot-bubble" }, [bubbleText]);
  const root = el(
    "div",
    { className: compact ? "mascot-widget mascot-compact" : "mascot-widget" },
    [stageEl, bubbleEl],
  );

  let currentStateName = initialState in MASCOT_STATES ? initialState : "idle";
  let currentTargetSrc = IDLE_SRC;

  function syncImageForCurrentState() {
    const preferredSrc = resolveMascotSrc(currentStateName);
    if (currentTargetSrc !== preferredSrc) {
      currentTargetSrc = preferredSrc;
      img.dataset.fallbackApplied = preferredSrc === IDLE_SRC ? "1" : "0";
      img.src = preferredSrc;
    }
  }

  img.addEventListener("error", () => {
    missingAssets.add(currentTargetSrc);
    if (img.dataset.fallbackApplied === "1" || currentTargetSrc === IDLE_SRC) {
      // Prevent any infinite onerror loop if fallback itself fails.
      img.style.visibility = "hidden";
      return;
    }
    img.dataset.fallbackApplied = "1";
    currentTargetSrc = IDLE_SRC;
    img.src = IDLE_SRC;
  });

  img.addEventListener("load", () => {
    img.style.visibility = "visible";
  });

  function setState(stateName, message) {
    currentStateName = stateName in MASCOT_STATES ? stateName : "idle";
    const cfg = MASCOT_STATES[currentStateName];

    for (const st of Object.values(MASCOT_STATES)) {
      stageEl.classList.remove(st.animClass);
    }
    // Force reflow so repeat triggers replay CSS keyframes cleanly.
    void stageEl.offsetWidth;
    stageEl.classList.add(cfg.animClass);

    stickerEl.textContent = cfg.sticker;
    bubbleText.textContent = message || cfg.defaultBubble;

    syncImageForCurrentState();
  }

  function refreshGear() {
    const equipped = loadPlaygroundStats()?.petShop?.equipped || {};
    const hatItem = PET_SHOP_ITEMS.find((it) => it.id === equipped.hat);
    const accItem = PET_SHOP_ITEMS.find((it) => it.id === equipped.acc);
    gearHatEl.textContent = hatItem ? hatItem.icon : "";
    gearHatEl.classList.toggle("is-visible", Boolean(hatItem));
    gearAccEl.textContent = accItem ? accItem.icon : "";
    gearAccEl.classList.toggle("is-visible", Boolean(accItem));
  }
  refreshGear();

  setState(initialState, initialText);
  loadMascotManifest().then(() => {
    if (root.isConnected) {
      syncImageForCurrentState();
    }
  });

  return {
    el: root,
    setState,
    refreshGear,
  };
}
