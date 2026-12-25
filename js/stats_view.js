import { createRetrySession, fetchStats, fetchWrongBook } from "./api.js?v=4ebe904f70";
import { mountBackupCard } from "./pages_ui.js?v=4ebe904f70";
import { computeCheckinStreak } from "./pet_shop_engine.js?v=4ebe904f70";
import {
  computePlaygroundMedals,
  computeWeaknessHotspots,
  getLocalDateKey,
  loadPlaygroundStats,
} from "./playground_shared.js?v=4ebe904f70";
import {
  clearChildren,
  el,
  formatAccuracy,
  formatDateTime,
  formatDuration,
  getDifficultyLabel,
  getSubjectIcon,
  getSubjectLabel,
  setBannerMessage,
} from "./utils.js?v=4ebe904f70";

const ORDERED_SUBJECTS = ["chinese", "math", "english", "science", "morality"];

/**
 * Mount the Achievements & Practice Stats view.
 */
export function mountStatsView(container, options = {}) {
  clearChildren(container);

  const loadingCard = el("div", { className: "card empty-state-card" }, [
    el("p", { className: "empty-emoji", text: "✨" }),
    el("p", { text: "正在统计你的学习成就..." }),
  ]);
  container.appendChild(loadingCard);

  Promise.all([
    fetchStats(),
    fetchWrongBook({ mastered: 0 }).catch(() => ({ items: [] })),
  ])
    .then(([stats, wrongRes]) => {
      if (!loadingCard.isConnected) return;
      const hotspots = computeWeaknessHotspots(wrongRes?.items || [], 3);
      renderStats(container, stats, hotspots, options);
    })
    .catch((err) => {
      if (!loadingCard.isConnected) return;
      clearChildren(container);
      container.appendChild(
        el("div", { className: "card feedback-box feedback-warn" }, [
          el("p", { text: err.message || "加载学习统计失败，请稍后重试。" }),
        ]),
      );
    });
}

function renderStats(container, stats, hotspots = [], options = {}) {
  clearChildren(container);

  const kpiGrid = el("div", { className: "stats-kpi-grid" }, [
    buildKpiCard("⭐", `${stats.total_stars ?? 0}`, "累计获得星星", "kpi-gold"),
    buildKpiCard("📝", `${stats.total_questions ?? 0}`, "常规刷题总数", "kpi-blue"),
    buildKpiCard(
      "🎯",
      formatAccuracy(stats.total_correct ?? 0, stats.total_questions ?? 0),
      "综合正确率",
      "kpi-mint",
    ),
    buildKpiCard(
      "🛡️",
      `${stats.mastered_wrong_count ?? 0}`,
      `已消灭错题（待攻克 ${stats.unmastered_wrong_count ?? 0}）`,
      "kpi-coral",
    ),
  ]);

  // Five-subject progress bars
  const subjectStats = stats.subject_stats || {};
  const subjectBars = ORDERED_SUBJECTS.map((subj) => {
    const row = subjectStats[subj] || { total: 0, correct: 0 };
    const accStr = formatAccuracy(row.correct, row.total);
    return el("div", { className: "subject-stat-row" }, [
      el("div", { className: "subject-stat-head" }, [
        el("span", {
          className: "subject-stat-name",
          text: `${getSubjectIcon(subj)} ${getSubjectLabel(subj)}`,
        }),
        el("span", {
          className: "subject-stat-num",
          text: `${row.correct}/${row.total} 题 · ${accStr}`,
        }),
      ]),
      el("div", { className: "progress-track" }, [
        el("div", {
          className: `progress-fill subject-fill-${subj}`,
          style: { width: accStr },
        }),
      ]),
    ]);
  });

  const subjectCard = el("div", { className: "card stats-section-card" }, [
    el("h2", { text: "📊 五大学科掌握情况" }),
    el("div", { className: "subject-stats-list" }, subjectBars),
  ]);

  // 8-badge wall
  const badges = Array.isArray(stats.badges) ? stats.badges : [];
  const unlockedCount = badges.filter((b) => b.unlocked).length;
  const badgeGrid = el(
    "div",
    { className: "badges-wall-grid" },
    badges.map((b) =>
      el("div", { className: b.unlocked ? "badge-card is-unlocked" : "badge-card is-locked" }, [
        el("div", { className: "badge-icon", text: b.icon || "🏅" }),
        el("h3", { className: "badge-name", text: b.name }),
        el("p", { className: "badge-desc", text: b.description }),
        el("span", {
          className: "badge-status",
          text: b.unlocked ? `✓ 解锁于 ${formatDateTime(b.unlocked_at)}` : "🔒 待解锁",
        }),
      ]),
    ),
  );

  const badgeCard = el("div", { className: "card stats-section-card" }, [
    el("div", { className: "section-head-row" }, [
      el("h2", { text: "🏆 荣耀勋章墙" }),
      el("span", { className: "pill pill-star", text: `已解锁 ${unlockedCount} / ${badges.length}` }),
    ]),
    badgeGrid,
  ]);

  // Recent 10 normal sessions (exclude 0-answered abandoned starts)
  const recent = (Array.isArray(stats.recent_sessions) ? stats.recent_sessions : []).filter(
    (s) => Number(s?.answered_count || 0) > 0,
  );
  const historyBody =
    recent.length === 0
      ? el("div", { className: "empty-inline", text: "还没有常规练习记录，快去首页开启第一次闯关吧！" })
      : el(
          "div",
          { className: "history-list" },
          recent.map((s) =>
            el("div", { className: "history-row" }, [
              el("div", { className: "history-main" }, [
                el("span", { className: "tag tag-grade", text: `${s.grade}年级` }),
                el("span", {
                  className: "tag tag-subject",
                  text: `${getSubjectIcon(s.subject)} ${getSubjectLabel(s.subject)}`,
                }),
                el("span", { className: "tag tag-diff", text: getDifficultyLabel(s.difficulty) }),
                el("span", { className: "history-time", text: formatDateTime(s.created_at) }),
              ]),
              el("div", { className: "history-metrics" }, [
                el("span", {
                  className: "history-score",
                  text: `答对 ${s.correct_count}/${s.answered_count}（${formatAccuracy(s.correct_count, s.answered_count)}）`,
                }),
                typeof s.duration_seconds === "number"
                  ? el("span", {
                      className: "history-duration",
                      text: `⏱ ${formatDuration(s.duration_seconds)}`,
                    })
                  : null,
                el("span", { className: "pill pill-star", text: `+${s.stars_earned} ⭐` }),
                el("span", { className: "history-streak", text: `最高连对 ${s.max_streak}` }),
              ]),
            ]),
          ),
        );

  const historyCard = el("div", { className: "card stats-section-card" }, [
    el("h2", { text: "🕒 最近 10 次常规练习记录" }),
    historyBody,
  ]);

  const pgStats = loadPlaygroundStats();
  const pgStreak = computeCheckinStreak(pgStats.checkinDates || [], getLocalDateKey());
  const pgMedals = computePlaygroundMedals(pgStats);
  const pgUnlocked = pgMedals.filter((m) => m.unlocked).length;
  const playgroundCard = el("div", { className: "card stats-section-card" }, [
    el("div", { className: "section-head-row" }, [
      el("h2", { text: "🎮 游乐场与每日打卡成就" }),
      el("span", {
        className: "pill pill-star",
        text: `游乐场已赚 +${pgStats.bonusStars || 0} ⭐ · 勋章 ${pgUnlocked}/${pgMedals.length}`,
      }),
    ]),
    el("div", { className: "cr-clue-row" }, [
      el("span", { className: "pill pill-timer", text: `🔥 连续打卡 ${pgStreak} 天` }),
      el("span", { className: "pill", text: `🃏 算24：${pgStats.twentyFourWins} 局` }),
      el("span", { className: "pill", text: `🐔 鸡兔同笼：${pgStats.chickenRabbitWins} 起` }),
      el("span", { className: "pill", text: `🕒 认钟表：${pgStats.clockWins} 关` }),
      el("span", { className: "pill", text: `🌳 植树：${pgStats.treeWins} 题` }),
      el("span", { className: "pill", text: `🧩 周长：${pgStats.geoWins} 道` }),
      el("span", { className: "pill", text: `🏮 飞花接龙：${pgStats.relayWins} 轮` }),
      el("span", { className: "pill", text: `⚔️ 双人PK：${pgStats.pkMatches} 场` }),
      el("span", { className: "pill", text: `✖️ 乘除法：${pgStats.mulDivWins} 题` }),
      el("span", { className: "pill", text: `🎪 应用题：${pgStats.wordProblemWins || 0} 题` }),
    ]),
    el(
      "div",
      { className: "badges-wall-grid" },
      pgMedals.map((m) =>
        el("div", { className: m.unlocked ? "badge-card is-unlocked" : "badge-card is-locked" }, [
          el("div", { className: "badge-icon", text: m.icon }),
          el("h3", { className: "badge-name", text: m.name }),
          el("p", { className: "badge-desc", text: m.desc }),
          el("span", {
            className: "badge-status",
            text: m.unlocked ? "✓ 已解锁" : "🔒 继续闯关解锁",
          }),
        ]),
      ),
    ),
  ]);

  const weaknessFeedback = el("div", { className: "feedback-box feedback-warn is-hidden" });
  const prioritizedWrongIds = Array.from(
    new Set(hotspots.flatMap((h) => h.wrongIds)),
  ).slice(0, 10);

  async function launchTargetedDrill(btn, wrongIds, fallbackLabel) {
    if (!Array.isArray(wrongIds) || wrongIds.length === 0) return;
    setBannerMessage(weaknessFeedback, "");
    btn.disabled = true;
    btn.textContent = "⏳ 组题中...";
    try {
      const session = await createRetrySession({
        wrong_ids: wrongIds.slice(0, 10),
        limit: Math.min(10, wrongIds.length),
      });
      options.onStartRetrySession?.(session);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = fallbackLabel;
      setBannerMessage(weaknessFeedback, err?.message || "启动专项练习失败，请稍后重试。");
    }
  }

  const drillAllBtn = el("button", {
    type: "button",
    className: "btn btn-primary btn-sm",
    text: `🎯 针对薄弱项再练 ${Math.min(10, prioritizedWrongIds.length)} 题`,
    onclick: () =>
      launchTargetedDrill(
        drillAllBtn,
        prioritizedWrongIds,
        `🎯 针对薄弱项再练 ${Math.min(10, prioritizedWrongIds.length)} 题`,
      ),
  });

  const weaknessCard = el("section", { className: "card stats-section-card weakness-hotspot-card" }, [
    el("div", { className: "weakness-head-row" }, [
      el("div", {}, [
        el("h2", { className: "section-title", text: "⚠️ 本周易错热点" }),
        el("p", {
          className: "muted-note",
          text: "自动聚合同类未掌握错题，先攻克扣分最多的考点",
        }),
      ]),
      ...(prioritizedWrongIds.length > 0 && typeof options.onStartRetrySession === "function"
        ? [drillAllBtn]
        : []),
    ]),
    weaknessFeedback,
    ...(hotspots.length === 0
      ? [el("p", { className: "muted-note", text: "🎉 太棒了！目前没有未掌握的错题热点。" })]
      : [
          el(
            "div",
            { className: "weakness-list" },
            hotspots.map((spot) => {
              const singleLabel = "🎯 专项巩固";
              const singleBtn = el("button", {
                type: "button",
                className: "btn btn-secondary btn-sm",
                text: singleLabel,
                onclick: () => launchTargetedDrill(singleBtn, spot.wrongIds, singleLabel),
              });
              return el("div", { className: "weakness-row" }, [
                el("div", { className: "weakness-meta" }, [
                  el("strong", {
                    text: `${getSubjectIcon(spot.subject)} ${getSubjectLabel(spot.subject)} · ${spot.category}`,
                  }),
                  el("span", {
                    className: "weakness-sub",
                    text: `待攻克 ${spot.count} 题 · 累计错 ${spot.totalWrongs} 次`,
                  }),
                ]),
                ...(typeof options.onStartRetrySession === "function" ? [singleBtn] : []),
              ]);
            }),
          ),
        ]),
  ]);

  const wrap = el("div", { className: "stats-view-wrap" }, [
    kpiGrid,
    weaknessCard,
    subjectCard,
    badgeCard,
    playgroundCard,
    historyCard,
  ]);
  mountBackupCard(wrap, { onImported: () => mountStatsView(container, options) });
  container.appendChild(wrap);
}

function buildKpiCard(icon, value, label, toneClass) {
  return el("div", { className: `card kpi-card ${toneClass}` }, [
    el("span", { className: "kpi-icon", text: icon }),
    el("strong", { className: "kpi-value", text: value }),
    el("span", { className: "kpi-label", text: label }),
  ]);
}
