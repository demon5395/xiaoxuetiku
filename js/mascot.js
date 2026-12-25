import { loadPlaygroundStats } from "./playground_shared.js?v=2faded3e36";
import { clearChildren, el, resolveAssetUrl } from "./utils.js?v=2faded3e36";

const SVG_NS = "http://www.w3.org/2000/svg";

function mkSvgNode(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

function buildGearSvg(itemId) {
  if (!itemId || typeof document === "undefined") return null;
  const svg = mkSvgNode("svg", { viewBox: "0 0 64 40", class: "mascot-gear-svg", "aria-hidden": "true" });
  if (itemId === "hat_cap") {
    svg.append(
      mkSvgNode("path", { d: "M12 28 C12 12, 52 12, 52 28 Z", fill: "#3b82f6", stroke: "#1e3a8a", "stroke-width": 2 }),
      mkSvgNode("path", { d: "M10 28 H58 C58 33, 46 34, 34 32 H12 Z", fill: "#ef4444", stroke: "#1e3a8a", "stroke-width": 2 }),
      mkSvgNode("circle", { cx: 32, cy: 19, r: 4, fill: "#fde047" }),
    );
    return svg;
  }
  if (itemId === "hat_grad") {
    svg.append(
      mkSvgNode("polygon", { points: "32,6 60,16 32,26 4,16", fill: "#1e293b", stroke: "#0f172a", "stroke-width": 2 }),
      mkSvgNode("path", { d: "M16 21 V31 C24 35, 40 35, 48 31 V21", fill: "#334155", stroke: "#0f172a", "stroke-width": 2 }),
      mkSvgNode("line", { x1: 54, y1: 18, x2: 54, y2: 34, stroke: "#facc15", "stroke-width": 2.5 }),
      mkSvgNode("circle", { cx: 54, cy: 35, r: 3, fill: "#facc15" }),
    );
    return svg;
  }
  if (itemId === "hat_crown") {
    svg.append(
      mkSvgNode("path", { d: "M10 34 L14 12 L25 23 L32 8 L39 23 L50 12 L54 34 Z", fill: "#facc15", stroke: "#b45309", "stroke-width": 2.2 }),
      mkSvgNode("circle", { cx: 32, cy: 25, r: 3.5, fill: "#ef4444" }),
      mkSvgNode("circle", { cx: 20, cy: 27, r: 2.5, fill: "#3b82f6" }),
      mkSvgNode("circle", { cx: 44, cy: 27, r: 2.5, fill: "#10b981" }),
    );
    return svg;
  }
  if (itemId === "acc_glasses") {
    svg.append(
      mkSvgNode("rect", { x: 6, y: 12, width: 22, height: 15, rx: 5, fill: "#1e293b", stroke: "#facc15", "stroke-width": 2.2 }),
      mkSvgNode("rect", { x: 36, y: 12, width: 22, height: 15, rx: 5, fill: "#1e293b", stroke: "#facc15", "stroke-width": 2.2 }),
      mkSvgNode("line", { x1: 28, y1: 18, x2: 36, y2: 18, stroke: "#facc15", "stroke-width": 2.5 }),
    );
    return svg;
  }
  if (itemId === "acc_bag") {
    svg.append(
      mkSvgNode("rect", { x: 14, y: 8, width: 36, height: 28, rx: 9, fill: "#f97316", stroke: "#9a3412", "stroke-width": 2.2 }),
      mkSvgNode("rect", { x: 20, y: 18, width: 24, height: 14, rx: 5, fill: "#ffedd5", stroke: "#9a3412", "stroke-width": 1.6 }),
      mkSvgNode("path", { d: "M24 8 C24 2, 40 2, 40 8", fill: "none", stroke: "#9a3412", "stroke-width": 2.5 }),
    );
    return svg;
  }
  if (itemId === "acc_ribbon") {
    svg.append(
      mkSvgNode("path", { d: "M32 20 L10 8 V32 Z", fill: "#f43f5e", stroke: "#9f1239", "stroke-width": 2 }),
      mkSvgNode("path", { d: "M32 20 L54 8 V32 Z", fill: "#f43f5e", stroke: "#9f1239", "stroke-width": 2 }),
      mkSvgNode("circle", { cx: 32, cy: 20, r: 5.5, fill: "#fda4af", stroke: "#9f1239", "stroke-width": 2 }),
    );
    return svg;
  }
  return null;
}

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
    src: resolveAssetUrl(IDLE_SRC),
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
      img.src = resolveAssetUrl(preferredSrc);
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
    img.src = resolveAssetUrl(IDLE_SRC);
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
    clearChildren(gearHatEl);
    clearChildren(gearAccEl);
    const hatSvg = buildGearSvg(equipped.hat);
    const accSvg = buildGearSvg(equipped.acc);
    if (hatSvg) gearHatEl.appendChild(hatSvg);
    gearHatEl.classList.toggle("is-visible", Boolean(hatSvg));
    if (accSvg) gearAccEl.appendChild(accSvg);
    gearAccEl.classList.toggle("is-visible", Boolean(accSvg));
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
