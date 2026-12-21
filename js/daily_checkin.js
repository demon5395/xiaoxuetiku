import { computeCheckinStreak } from "./pet_shop_engine.js?v=ab4de8976b";
import { getLocalDateKey, loadPlaygroundStats } from "./playground_shared.js?v=ab4de8976b";
import { el } from "./utils.js?v=ab4de8976b";

export function openDailyCheckinModal({ onStartQuickFive } = {}) {
  if (typeof document === "undefined") return () => {};

  const stats = loadPlaygroundStats();
  const todayKey = getLocalDateKey();
  const checkinSet = new Set(stats.checkinDates || []);
  const streak = computeCheckinStreak(stats.checkinDates, todayKey);
  const doneToday = checkinSet.has(todayKey);

  const now = new Date();
  const year = now.getFullYear();
  const monthIdx = now.getMonth();
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const firstDow = new Date(year, monthIdx, 1).getDay();

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    window.removeEventListener("keydown", onEsc);
    backdrop.remove();
  };
  const onEsc = (e) => {
    if (e.key === "Escape") close();
  };

  const calGrid = el("div", { className: "checkin-cal-grid" });
  ["日", "一", "二", "三", "四", "五", "六"].forEach((w) => {
    calGrid.appendChild(el("div", { className: "checkin-cal-head", text: w }));
  });
  for (let b = 0; b < firstDow; b += 1) {
    calGrid.appendChild(el("div", { className: "checkin-cal-cell is-empty" }));
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const isChecked = checkinSet.has(key);
    const isToday = key === todayKey;
    const cellCls = [
      "checkin-cal-cell",
      isChecked ? "is-checked" : "",
      isToday ? "is-today" : "",
    ]
      .filter(Boolean)
      .join(" ");
    calGrid.appendChild(
      el("div", { className: cellCls }, [
        el("span", { className: "checkin-day-num", text: String(day) }),
        isChecked ? el("span", { className: "checkin-day-mark", text: "✅" }) : null,
      ]),
    );
  }

  const card = el("div", { className: "badge-modal-card checkin-modal-card" }, [
    el("button", {
      type: "button",
      className: "badge-modal-close",
      "aria-label": "关闭弹窗",
      text: "✕",
      onclick: close,
    }),
    el("div", { className: "badge-modal-sparkle", text: doneToday ? "🔥" : "📅" }),
    el("h2", {
      id: "checkin-modal-title",
      className: "badge-modal-title",
      text: `每日打卡日历 · ${year}年${monthIdx + 1}月`,
    }),
    el("p", {
      className: "badge-modal-sub",
      text: doneToday
        ? `今日已完成打卡！当前已连续打卡 ${streak} 天，明天继续保持哦！`
        : `今天完成 1 轮极速 5 题练习即可点亮今日打卡！（当前连签 ${streak} 天）`,
    }),
    calGrid,
    el("div", { className: "checkin-milestones" }, [
      el("span", { className: `pill ${streak >= 3 ? "pill-star" : ""}`, text: "🥉 连签3天小能手" }),
      el("span", { className: `pill ${streak >= 7 ? "pill-star" : ""}`, text: "🥈 连签7天坚持星" }),
      el("span", { className: `pill ${streak >= 14 ? "pill-star" : ""}`, text: "🥇 连签14天超级学霸" }),
    ]),
    el("div", { className: "badge-modal-actions" }, [
      el("button", {
        type: "button",
        className: "btn btn-primary btn-lg",
        text: doneToday ? "⚡ 再练 5 题巩固" : "⚡ 立即开启今日 5 题打卡！",
        onclick: () => {
          close();
          onStartQuickFive?.();
        },
      }),
    ]),
  ]);

  const backdrop = el(
    "div",
    {
      className: "badge-modal-backdrop",
      role: "dialog",
      "aria-modal": "true",
      "aria-labelledby": "checkin-modal-title",
      onclick: (e) => {
        if (e.target === backdrop) close();
      },
    },
    [card],
  );

  window.addEventListener("keydown", onEsc);
  document.body.appendChild(backdrop);
  return close;
}
