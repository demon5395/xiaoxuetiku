import { fetchStats } from "./api.js?v=f875a54271";
import { mountBackupCard } from "./pages_ui.js?v=f875a54271";
import { computeCheckinStreak } from "./pet_shop_engine.js?v=f875a54271";
import {
  computePlaygroundMedals,
  getLocalDateKey,
  loadPlaygroundStats,
} from "./playground_shared.js?v=f875a54271";
import {
  clearChildren,
  el,
  formatAccuracy,
  formatDateTime,
  formatDuration,
  getDifficultyLabel,
  getSubjectIcon,
  getSubjectLabel,
} from "./utils.js?v=f875a54271";

const ORDERED_SUBJECTS = ["chinese", "math", "english", "science", "morality"];

/**
 * Mount the Achievements & Practice Stats view.
 */
export function mountStatsView(container) {
  clearChildren(container);

  const loadingCard = el("div", { className: "card empty-state-card" }, [
    el("p", { className: "empty-emoji", text: "✨" }),
    el("p", { text: "正在统计你的学习成就..." }),
  ]);
  container.appendChild(loadingCard);

  fetchStats()
    .then((stats) => {
      if (!loadingCard.isConnected) return;
      renderStats(container, stats);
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

function renderStats(container, stats) {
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

  const wrap = el("div", { className: "stats-view-wrap" }, [
    kpiGrid,
    subjectCard,
    badgeCard,
    playgroundCard,
    historyCard,
  ]);
  mountBackupCard(wrap, { onImported: () => mountStatsView(container) });
  container.appendChild(wrap);
}

function buildKpiCard(icon, value, label, toneClass) {
  return el("div", { className: `card kpi-card ${toneClass}` }, [
    el("span", { className: "kpi-icon", text: icon }),
    el("strong", { className: "kpi-value", text: value }),
    el("span", { className: "kpi-label", text: label }),
  ]);
}
