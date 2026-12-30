import { launchCelebration, showFloatingStar } from "./feedback.js?v=135ac3ee6a";
import {
  buildPlaygroundHeader,
  loadPlaygroundStats,
  recordMathEscapeResult,
} from "./playground_shared.js?v=135ac3ee6a";
import { clearChildren, el } from "./utils.js?v=135ac3ee6a";

const GAME_URL = "./games/math-escape/index.html";

export function mountMathEscapeView(container, { onBackHome, onStarsChanged } = {}) {
  clearChildren(container);

  let stats = loadPlaygroundStats();
  let lastAwardAt = 0;

  if (typeof document !== "undefined" && document.body?.classList) {
    document.body.classList.add("is-quiz-mode");
  }

  const root = el("div", { className: "playground-layout math-escape-layout" });
  const headerCtrl = buildPlaygroundHeader({
    title: "🏃 数学口算大逃亡",
    winsBadgeText:
      stats.mathEscapeBest > 0
        ? `🏆 最高 ${stats.mathEscapeBest} 分`
        : `🎮 已玩 ${stats.mathEscapeRuns || 0} 局`,
    onBackHome,
  });

  const rewardBanner = el("div", { className: "math-escape-reward is-hidden" });

  const openFullLink = el("a", {
    className: "btn btn-ghost math-escape-full-link",
    href: GAME_URL,
    target: "_blank",
    rel: "noopener",
    text: "全屏新窗口",
  });
  headerCtrl.header.appendChild(openFullLink);

  const iframe = el("iframe", {
    className: "math-escape-frame",
    src: GAME_URL,
    title: "数学口算大逃亡",
    allow: "autoplay",
  });

  const stageWrap = el("div", { className: "math-escape-stage-wrap" }, [iframe]);
  const tipLine = el("p", {
    className: "math-escape-tip",
    text: "✨ 纯单机即开即玩 · 每局完赛自动兑换「小学刷题乐园」星星奖励",
  });

  root.append(headerCtrl.header, rewardBanner, stageWrap, tipLine);
  container.appendChild(root);

  function showReward(text, isVictory) {
    rewardBanner.textContent = text;
    rewardBanner.classList.remove("is-hidden", "is-win", "is-retry");
    rewardBanner.classList.add(isVictory ? "is-win" : "is-retry");
  }

  function onMessage(event) {
    if (!root.isConnected) return;
    if (event.origin !== window.location.origin) return;
    if (event.source !== iframe.contentWindow) return;
    const data = event.data;
    if (!data || data.type !== "math-escape:result") return;

    // Guard against duplicate messages inside a tiny window
    const now = Date.now();
    if (now - lastAwardAt < 800) return;
    lastAwardAt = now;

    const result = recordMathEscapeResult({
      victory: Boolean(data.victory),
      score: Number(data.score || 0),
      distance: Number(data.distance || 0),
    });
    stats = result.stats;
    headerCtrl.setWinsText(`🏆 最高 ${stats.mathEscapeBest} 分`);

    const label = data.victory
      ? `🎉 逃出生天！获得 +${result.earnedStars} 颗星星奖励`
      : `💪 狂奔 ${Math.round(Number(data.distance || 0))}m，获得 +${result.earnedStars} 颗鼓励星`;
    showReward(label, Boolean(data.victory));

    if (typeof onStarsChanged === "function") {
      onStarsChanged();
    }
    if (data.victory) {
      launchCelebration();
    }
    showFloatingStar(`+${result.earnedStars}⭐`, headerCtrl.header);
  }

  window.addEventListener("message", onMessage);

  return () => {
    window.removeEventListener("message", onMessage);
    headerCtrl.destroy();
    if (typeof document !== "undefined" && document.body?.classList) {
      document.body.classList.remove("is-quiz-mode");
    }
  };
}
