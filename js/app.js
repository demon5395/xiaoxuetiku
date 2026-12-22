import { fetchMeta, generateQuiz } from "./api.js?v=401a631dec";
import { mountStaticEngineStatusBanner, scheduleStaticPrefetch } from "./pages_ui.js?v=401a631dec";
import { isMuted, playToggleSound, toggleMute } from "./feedback.js?v=401a631dec";
import { createMascotWidget } from "./mascot.js?v=401a631dec";
import { mountPaperView } from "./paper_view.js?v=401a631dec";
import { openDailyCheckinModal } from "./daily_checkin.js?v=401a631dec";
import { computeAvailableStars, computeCheckinStreak } from "./pet_shop_engine.js?v=401a631dec";
import { getLocalDateKey, loadPlaygroundStats, loadSavedQuizConfig, saveQuizConfig } from "./playground_shared.js?v=401a631dec";
import { mountQuizView } from "./quiz_view.js?v=401a631dec";
import { mountStatsView } from "./stats_view.js?v=401a631dec";
import { mountChickenRabbitView } from "./chicken_rabbit_view.js?v=401a631dec";
import { mountClockLabView } from "./clock_lab_view.js?v=401a631dec";
import { mountGeometryPuzzleView } from "./geometry_puzzle_view.js?v=401a631dec";
import { mountHanziCardsView } from "./hanzi_cards_view.js?v=401a631dec";
import { mountMulDivView } from "./mul_div_view.js?v=401a631dec";
import { mountPetShopView } from "./pet_shop_view.js?v=401a631dec";
import { mountPkBattleView } from "./pk_battle_view.js?v=401a631dec";
import { mountTreeLineView } from "./tree_line_view.js?v=401a631dec";
import { mountTwentyFourView } from "./twenty_four_view.js?v=401a631dec";
import { mountWordRelayView } from "./word_relay_view.js?v=401a631dec";
import {
  GRADE_TERM_OPTIONS,
  clearChildren,
  el,
  getSubjectIcon,
  getSubjectLabel,
  isPinyinEnabled,
  setBannerMessage,
  setPinyinEnabled,
  subscribePinyinChange,
  triggerPopAnimation,
} from "./utils.js?v=401a631dec";
import { mountWrongBookView } from "./wrong_book_view.js?v=401a631dec";

const DIFFICULTY_OPTIONS = [
  { value: "basic", label: "基础巩固", desc: "紧扣课本基础" },
  { value: "advanced", label: "能力提升", desc: "拓展思考练习" },
  { value: "mixed", label: "混合挑战", desc: "基础+提升综合" },
];

const OLYMPIAD_RATIO_OPTIONS = [
  { value: 0, label: "0% 仅课内" },
  { value: 0.2, label: "20% 轻度拓展" },
  { value: 0.5, label: "50% 半数奥数" },
  { value: 1.0, label: "100% 奥数专练" },
];

const COUNT_OPTIONS = [5, 10, 15, 20];

const appState = {
  view: "home",
  homeTab: "quiz",
  metaVersion: 0,
  meta: {
    grades: [1, 2, 3, 4, 5, 6],
    subjects: ["chinese", "math", "english", "science", "morality"],
    olympiad_topics: {},
    total_stars: 0,
    today_count: 0,
    today_correct: 0,
    unmastered_wrong_count: 0,
  },
  config: loadSavedQuizConfig(),
  activeQuizCleanup: null,
  activeViewToken: 0,
};

let lastRenderedStars = null;

const mainContainer = document.getElementById("main-content");
const totalStarsEl = document.getElementById("nav-total-stars");
const wrongCountBadgeEl = document.getElementById("nav-wrong-badge");
const pinyinBtnEl = document.getElementById("btn-pinyin-toggle");
const muteBtnEl = document.getElementById("btn-mute-toggle");
const navButtons = Array.from(document.querySelectorAll("[data-nav-view]"));

function updatePinyinButton() {
  if (!pinyinBtnEl) return;
  const enabled = isPinyinEnabled();
  pinyinBtnEl.textContent = enabled ? "📖 注音开" : "📖 注音关";
  pinyinBtnEl.setAttribute("aria-pressed", enabled ? "true" : "false");
  pinyinBtnEl.classList.toggle("is-active", enabled);
}

function updateMuteButton() {
  if (!muteBtnEl) return;
  const muted = isMuted();
  muteBtnEl.textContent = muted ? "🔇 已静音" : "🔊 音效开";
  muteBtnEl.setAttribute("aria-pressed", muted ? "true" : "false");
  muteBtnEl.classList.toggle("is-muted", muted);
}

function updateTopBarCounts() {
  if (totalStarsEl) {
    const nextStars = Number(appState.meta.total_stars ?? 0);
    totalStarsEl.textContent = `⭐ ${nextStars}`;
    if (lastRenderedStars !== null && nextStars > lastRenderedStars) {
      triggerPopAnimation(totalStarsEl);
    }
    lastRenderedStars = nextStars;
  }
  if (wrongCountBadgeEl) {
    const cnt = Number(appState.meta.unmastered_wrong_count || 0);
    wrongCountBadgeEl.textContent = cnt > 99 ? "99+" : String(cnt);
    wrongCountBadgeEl.classList.toggle("is-hidden", cnt <= 0);
  }
}

function updateNavActive(activeView) {
  for (const btn of navButtons) {
    const isActive = btn.dataset.navView === activeView;
    btn.classList.toggle("is-active", isActive);
  }
}

function cleanupCurrentView() {
  if (typeof appState.activeQuizCleanup === "function") {
    appState.activeQuizCleanup();
    appState.activeQuizCleanup = null;
  }
}

async function refreshMeta() {
  const reqVersion = ++appState.metaVersion;
  try {
    const meta = await fetchMeta();
    if (reqVersion !== appState.metaVersion) {
      return appState.meta;
    }
    appState.meta = { ...appState.meta, ...meta };
    updateTopBarCounts();
    return appState.meta;
  } catch {
    // Keep existing meta if transient error occurs.
    return appState.meta;
  }
}

const PLAYGROUND_HOME_ROUTES = new Set([
  "quiz",
  "game-24",
  "game-chicken-rabbit",
  "game-clock",
  "game-tree",
  "game-geo",
  "game-relay",
  "game-pk",
  "game-hanzi",
  "game-mul-div",
  "pet-shop",
]);

function navigateTo(view, options = {}) {
  cleanupCurrentView();
  appState.activeViewToken += 1;
  const viewToken = appState.activeViewToken;
  appState.view = view;
  updateNavActive(PLAYGROUND_HOME_ROUTES.has(view) ? "home" : view);

  if (view === "home") {
    if (options.homeTab === "quiz" || options.homeTab === "playground") {
      appState.homeTab = options.homeTab;
    }
    const homeView = renderHomeView();
    refreshMeta().then(() => {
      if (appState.view === "home" && appState.activeViewToken === viewToken) {
        homeView.refreshMetaDisplay();
      }
    });
  } else if (view === "game-24") {
    appState.activeQuizCleanup = mountTwentyFourView(mainContainer, {
      onBackHome: () => navigateTo("home", { homeTab: "playground" }),
    });
  } else if (view === "game-chicken-rabbit") {
    appState.activeQuizCleanup = mountChickenRabbitView(mainContainer, {
      onBackHome: () => navigateTo("home", { homeTab: "playground" }),
    });
  } else if (view === "game-clock") {
    appState.activeQuizCleanup = mountClockLabView(mainContainer, {
      onBackHome: () => navigateTo("home", { homeTab: "playground" }),
    });
  } else if (view === "game-tree") {
    appState.activeQuizCleanup = mountTreeLineView(mainContainer, {
      onBackHome: () => navigateTo("home", { homeTab: "playground" }),
    });
  } else if (view === "game-geo") {
    appState.activeQuizCleanup = mountGeometryPuzzleView(mainContainer, {
      onBackHome: () => navigateTo("home", { homeTab: "playground" }),
    });
  } else if (view === "game-relay") {
    appState.activeQuizCleanup = mountWordRelayView(mainContainer, {
      onBackHome: () => navigateTo("home", { homeTab: "playground" }),
    });
  } else if (view === "game-pk") {
    appState.activeQuizCleanup = mountPkBattleView(mainContainer, {
      onBackHome: () => navigateTo("home", { homeTab: "playground" }),
    });
  } else if (view === "game-hanzi") {
    appState.activeQuizCleanup = mountHanziCardsView(mainContainer, {
      onBackHome: () => navigateTo("home", { homeTab: "playground" }),
    });
  } else if (view === "game-mul-div") {
    appState.activeQuizCleanup = mountMulDivView(mainContainer, {
      onBackHome: () => navigateTo("home", { homeTab: "playground" }),
    });
  } else if (view === "pet-shop") {
    const pgStats = loadPlaygroundStats();
    appState.activeQuizCleanup = mountPetShopView(mainContainer, {
      totalStars: Number(appState.meta.total_stars || 0) + Number(pgStats.bonusStars || 0),
      onBackHome: () => navigateTo("home", { homeTab: "playground" }),
    });
  } else if (view === "paper") {
    appState.activeQuizCleanup = mountPaperView(mainContainer, appState, options);
    refreshMeta();
  } else if (view === "wrong-book") {
    appState.activeQuizCleanup = mountWrongBookView(mainContainer, {
      subjects: appState.meta.subjects,
      onStartRetrySession: (session) => startQuizSession(session),
      onOpenPaperPrint: (paperOptions) => navigateTo("paper", paperOptions),
      onMetaRefresh: refreshMeta,
    });
    refreshMeta();
  } else if (view === "stats") {
    mountStatsView(mainContainer, {
      onStartRetrySession: (session) => startQuizSession(session),
    });
    refreshMeta();
  }
}

function startQuizSession(session) {
  cleanupCurrentView();
  appState.activeViewToken += 1;
  appState.view = "quiz";
  updateNavActive(session.session_type === "retry" ? "wrong-book" : "home");

  appState.activeQuizCleanup = mountQuizView(mainContainer, {
    sessionId: session.session_id,
    sessionType: session.session_type || "normal",
    questions: session.questions || [],
    onStarsUpdated: (totalStars) => {
      appState.metaVersion += 1;
      if (lastRenderedStars === null) {
        lastRenderedStars = Number(appState.meta.total_stars ?? 0);
      }
      appState.meta.total_stars = totalStars;
      updateTopBarCounts();
    },
    onMetaRefresh: refreshMeta,
    onBackHome: () => navigateTo("home"),
    onOpenWrongBook: () => navigateTo("wrong-book"),
    onSessionFinished: () => refreshMeta(),
  });
}

function renderHomeView() {
  clearChildren(mainContainer);

  const mascot = createMascotWidget({
    initialState: "idle",
    initialText: "你好呀小同学！选好年级和科目，我们一起摘星星吧！",
  });

  const todaySummaryNode = el("p", { className: "hero-today-stat" });

  function updateTodaySummaryText() {
    const count = Number(appState.meta.today_count || 0);
    const correct = Number(appState.meta.today_correct || 0);
    todaySummaryNode.textContent =
      count > 0
        ? `今日已刷 ${count} 题，答对 ${correct} 题，继续加油！`
        : "今天还没有开始练习，挑一组题目出发吧！";
  }

  updateTodaySummaryText();

  const bannerImg = el("img", {
    className: "hero-banner-img",
    src: "./assets/hero-banner.png",
    alt: "小学刷题乐园童趣书桌插画",
  });
  bannerImg.addEventListener("error", () => {
    bannerImg.style.display = "none";
  });

  const pgStats = loadPlaygroundStats();
  const todayKey = getLocalDateKey();
  const checkinStreak = computeCheckinStreak(pgStats.checkinDates, todayKey);
  const doneCheckinToday = (pgStats.checkinDates || []).includes(todayKey);

  const shopBtn = el("button", {
    type: "button",
    className: "btn btn-secondary btn-sm",
    text: `🐾 小柴犬小屋 (${computeAvailableStars(Number(appState.meta.total_stars || 0) + Number(pgStats.bonusStars || 0), pgStats.petShop)}⭐)`,
    onclick: () => {
      playToggleSound(true);
      navigateTo("pet-shop");
    },
  });

  const checkinBtn = el("button", {
    type: "button",
    className: "btn btn-ghost btn-sm",
    text: doneCheckinToday ? `🔥 今日已打卡 (${checkinStreak}天)` : `📅 打卡日历 (${checkinStreak}天)`,
    onclick: () => {
      playToggleSound(true);
      openDailyCheckinModal({
        onStartQuickFive: () => startQuickFiveFromHome(),
      });
    },
  });

  const quickFiveBtn = el("button", {
    type: "button",
    className: "btn btn-primary btn-sm",
    text: "⚡ 今日5题打卡",
    onclick: () => {
      playToggleSound(true);
      startQuickFiveFromHome();
    },
  });

  function updateHeroActionPills() {
    const latestStats = loadPlaygroundStats();
    const streak = computeCheckinStreak(latestStats.checkinDates, getLocalDateKey());
    const doneToday = (latestStats.checkinDates || []).includes(getLocalDateKey());
    const avail = computeAvailableStars(
      Number(appState.meta.total_stars || 0) + Number(latestStats.bonusStars || 0),
      latestStats.petShop,
    );
    shopBtn.textContent = `🐾 小柴犬小屋 (${avail}⭐)`;
    checkinBtn.textContent = doneToday ? `🔥 今日已打卡 (${streak}天)` : `📅 打卡日历 (${streak}天)`;
  }

  const heroQuickRow = el("div", { className: "hero-quick-actions" }, [
    quickFiveBtn,
    checkinBtn,
    shopBtn,
  ]);

  async function startQuickFiveFromHome() {
    const requestToken = appState.activeViewToken;
    setBannerMessage(errorBox, "");
    quickFiveBtn.disabled = true;
    quickFiveBtn.textContent = "⏳ 组题中...";
    try {
      const session = await generateQuiz({
        grade: appState.config.grade,
        term: appState.config.term,
        subject: "all",
        difficulty: "mixed",
        count: 5,
        olympiad_ratio: 0.2,
      });
      if (requestToken !== appState.activeViewToken) return;
      startQuizSession({ ...session, session_type: "normal" });
    } catch (err) {
      if (requestToken !== appState.activeViewToken) return;
      quickFiveBtn.disabled = false;
      quickFiveBtn.textContent = "⚡ 今日5题打卡";
      setBannerMessage(errorBox, err?.message || "组题失败，请稍后重试。");
    }
  }

  const heroCard = el("section", { className: "card home-hero-card" }, [
    el("div", { className: "hero-left" }, [
      el("span", { className: "hero-pill", text: "✨ 小学 1–6 年级全科智能出题" }),
      el("h1", { className: "hero-title", text: "每天开心刷一刷，知识星星装满袋！" }),
      todaySummaryNode,
      heroQuickRow,
      mascot.el,
    ]),
    el("div", { className: "hero-right" }, [bannerImg]),
  ]);

  const errorBox = el("div", { className: "feedback-box feedback-warn is-hidden" });

  // Grade-term selector (12 buttons: 1上..6下)
  const gradeGroup = el("div", { className: "chip-grid chip-grid-grade-terms" });
  // Subject selector
  const subjectGroup = el("div", { className: "chip-grid chip-grid-3" });
  // Difficulty selector
  const diffGroup = el("div", { className: "chip-grid chip-grid-3" });
  // Olympiad selector
  const olympiadGroup = el("div", { className: "chip-grid chip-grid-4" });
  const olympiadTopicPreview = el("p", { className: "olympiad-topics-note" });
  // Count selector
  const countGroup = el("div", { className: "chip-grid chip-grid-4" });

  const startBtn = el("button", {
    type: "button",
    className: "btn btn-primary btn-xl start-quiz-btn",
    text: "🚀 开始开心刷题！",
  });

  function renderSelectorChips() {
    clearChildren(gradeGroup);
    for (const item of GRADE_TERM_OPTIONS) {
      const isSelected =
        appState.config.grade === item.grade && Number(appState.config.term || 1) === item.term;
      const btn = el("button", {
        type: "button",
        className: isSelected ? "select-chip is-selected" : "select-chip",
        text: item.label,
        onclick: () => {
          appState.config.grade = item.grade;
          appState.config.term = item.term;
          saveQuizConfig(appState.config);
          renderSelectorChips();
        },
      });
      gradeGroup.appendChild(btn);
    }

    clearChildren(subjectGroup);
    const subjectList = ["all", ...(appState.meta.subjects || [])];
    for (const subj of subjectList) {
      const btn = el("button", {
        type: "button",
        className: appState.config.subject === subj ? "select-chip is-selected" : "select-chip",
        text: `${getSubjectIcon(subj)} ${getSubjectLabel(subj)}`,
        onclick: () => {
          appState.config.subject = subj;
          saveQuizConfig(appState.config);
          renderSelectorChips();
        },
      });
      subjectGroup.appendChild(btn);
    }

    clearChildren(diffGroup);
    for (const d of DIFFICULTY_OPTIONS) {
      const btn = el("button", {
        type: "button",
        className:
          appState.config.difficulty === d.value
            ? "select-chip select-chip-col is-selected"
            : "select-chip select-chip-col",
        onclick: () => {
          appState.config.difficulty = d.value;
          saveQuizConfig(appState.config);
          renderSelectorChips();
        },
      }, [
        el("strong", { text: d.label }),
        el("span", { className: "chip-sub", text: d.desc }),
      ]);
      diffGroup.appendChild(btn);
    }

    const olympiadEnabled =
      appState.config.subject === "math" || appState.config.subject === "all";

    clearChildren(olympiadGroup);
    for (const opt of OLYMPIAD_RATIO_OPTIONS) {
      const isSelected = olympiadEnabled && appState.config.olympiad_ratio === opt.value;
      const btn = el("button", {
        type: "button",
        disabled: !olympiadEnabled,
        className: isSelected ? "select-chip is-selected" : "select-chip",
        text: opt.label,
        onclick: () => {
          appState.config.olympiad_ratio = opt.value;
          saveQuizConfig(appState.config);
          renderSelectorChips();
        },
      });
      olympiadGroup.appendChild(btn);
    }

    const termKey = `${appState.config.grade}-${appState.config.term || 1}`;
    const topics =
      appState.meta.olympiad_topics_by_term?.[termKey] ||
      appState.meta.olympiad_topics?.[String(appState.config.grade)] ||
      appState.meta.olympiad_topics?.[appState.config.grade] ||
      [];
    if (!olympiadEnabled) {
      olympiadTopicPreview.textContent =
        "💡 当前单科暂无奥数题；选择「数学」或「全科综合大冒险」即可开启奥数思维挑战！";
    } else if (topics.length > 0) {
      const termSuffix = Number(appState.config.term || 1) === 2 ? "下" : "上";
      olympiadTopicPreview.textContent = `${appState.config.grade}年级${termSuffix}奥数专题包含：${topics.join("、")}（每题答对得 2 ⭐）`;
    } else {
      olympiadTopicPreview.textContent = "奥数拓展题每答对 1 题可获得 2 颗星星哦！";
    }

    scheduleStaticPrefetch(() => appState.config, isPinyinEnabled, { delayMs: 180 });
    clearChildren(countGroup);
    for (const cnt of COUNT_OPTIONS) {
      const btn = el("button", {
        type: "button",
        className: appState.config.count === cnt ? "select-chip is-selected" : "select-chip",
        text: `${cnt} 题`,
        onclick: () => {
          appState.config.count = cnt;
          saveQuizConfig(appState.config);
          renderSelectorChips();
        },
      });
      countGroup.appendChild(btn);
    }
  }

  async function startQuizFromHome() {
    const requestToken = appState.activeViewToken;
    setBannerMessage(errorBox, "");
    startBtn.disabled = true;
    startBtn.textContent = "⏳ 正在精心出题中...";

    const olympiadEnabled =
      appState.config.subject === "math" || appState.config.subject === "all";
    const effectiveRatio = olympiadEnabled ? appState.config.olympiad_ratio : 0;

    try {
      const session = await generateQuiz({
        grade: appState.config.grade,
        term: appState.config.term,
        subject: appState.config.subject,
        difficulty: appState.config.difficulty,
        count: appState.config.count,
        olympiad_ratio: effectiveRatio,
      });
      if (requestToken !== appState.activeViewToken) return;
      startQuizSession({ ...session, session_type: "normal" });
    } catch (err) {
      if (requestToken !== appState.activeViewToken) return;
      startBtn.disabled = false;
      startBtn.textContent = "🚀 开始开心刷题！";
      setBannerMessage(errorBox, err.message || "组卷失败，请稍后重试。");
    }
  }

  startBtn.addEventListener("click", startQuizFromHome);

  renderSelectorChips();

  const configCard = el("section", { className: "card home-config-card" }, [
    el("div", { className: "config-block" }, [
      el("h3", { className: "config-title", text: "1. 选择你的年级" }),
      gradeGroup,
    ]),
    el("div", { className: "config-block" }, [
      el("h3", { className: "config-title", text: "2. 选择练习学科" }),
      subjectGroup,
    ]),
    el("div", { className: "config-block" }, [
      el("h3", { className: "config-title", text: "3. 选择题目难度" }),
      diffGroup,
    ]),
    el("div", { className: "config-block" }, [
      el("h3", { className: "config-title", text: "4. 奥数思维比例" }),
      olympiadGroup,
      olympiadTopicPreview,
    ]),
    el("div", { className: "config-block" }, [
      el("h3", { className: "config-title", text: "5. 本次练习题量" }),
      countGroup,
    ]),
    errorBox,
    el("div", { className: "start-btn-wrap" }, [startBtn]),
  ]);

  const playgroundTiles = [
    { route: "game-24", cls: "is-24", icon: "🃏", title: "算24点", desc: "扑克凑24", badge: `${pgStats.twentyFourWins}局` },
    { route: "game-chicken-rabbit", cls: "is-cr", icon: "🐔🐰", title: "鸡兔同笼", desc: "动画抬腿法", badge: `${pgStats.chickenRabbitWins}起` },
    { route: "game-clock", cls: "is-clock", icon: "🕒", title: "认钟表", desc: "拨指针学时间", badge: `${pgStats.clockWins}关` },
    { route: "game-tree", cls: "is-tree", icon: "🌳", title: "植树问题", desc: "间隔小剧场", badge: `${pgStats.treeWins}题` },
    { route: "game-geo", cls: "is-geo", icon: "🧩", title: "巧算周长", desc: "平移变长方形", badge: `${pgStats.geoWins}道` },
    { route: "game-relay", cls: "is-relay", icon: "🏮", title: "飞花接龙", desc: "诗词与成语", badge: `${pgStats.relayWins}轮` },
    { route: "game-pk", cls: "is-pk", icon: "⚔️", title: "双人PK", desc: "同屏抢答赛", badge: `${pgStats.pkMatches}场` },
    { route: "game-hanzi", cls: "is-hanzi", icon: "✏️", title: "识字听写", desc: "笔顺与朗读", badge: "百宝箱" },
    { route: "game-mul-div", cls: "is-mul-div", icon: "✖️➗", title: "乘除法", desc: "人教版同步学", badge: `${pgStats.mulDivWins}题` },
  ];

  const playgroundStrip = el(
    "section",
    { className: "playground-strip playground-grid-8", "aria-label": "趣味思维游乐场" },
    playgroundTiles.map((tile) =>
      el(
        "button",
        {
          type: "button",
          className: `playground-entry-card playground-mini-tile ${tile.cls}`,
          onclick: () => {
            playToggleSound(true);
            navigateTo(tile.route);
          },
        },
        [
          el("div", { className: "pg-tile-head" }, [
            el("span", { className: "pg-entry-icon pg-mini-icon", text: tile.icon }),
            el("span", { className: "pg-entry-badge", text: tile.badge }),
          ]),
          el("strong", { className: "pg-entry-title", text: tile.title }),
          el("p", { className: "pg-entry-desc", text: tile.desc }),
        ],
      ),
    ),
  );

  const quizTabBtn = el("button", {
    type: "button",
    className: "home-mode-tab",
    "data-home-tab": "quiz",
    text: "📚 智能刷题",
  });
  const playgroundTabBtn = el("button", {
    type: "button",
    className: "home-mode-tab",
    "data-home-tab": "playground",
    text: `🎮 趣味游乐场 (${playgroundTiles.length})`,
  });
  const homeTabsBar = el("div", { className: "home-mode-tabs", role: "tablist", "aria-label": "首页功能切换" }, [
    quizTabBtn,
    playgroundTabBtn,
  ]);

  function applyHomeTab(tabKey) {
    appState.homeTab = tabKey === "playground" ? "playground" : "quiz";
    const isQuiz = appState.homeTab === "quiz";
    quizTabBtn.classList.toggle("is-active", isQuiz);
    quizTabBtn.setAttribute("aria-selected", isQuiz ? "true" : "false");
    playgroundTabBtn.classList.toggle("is-active", !isQuiz);
    playgroundTabBtn.setAttribute("aria-selected", !isQuiz ? "true" : "false");
    configCard.classList.toggle("is-hidden", !isQuiz);
    playgroundStrip.classList.toggle("is-hidden", isQuiz);
  }

  quizTabBtn.addEventListener("click", () => {
    if (appState.homeTab !== "quiz") {
      playToggleSound(true);
      applyHomeTab("quiz");
    }
  });
  playgroundTabBtn.addEventListener("click", () => {
    if (appState.homeTab !== "playground") {
      playToggleSound(true);
      applyHomeTab("playground");
    }
  });

  applyHomeTab(appState.homeTab);

  mainContainer.appendChild(
    el("div", { className: "home-layout" }, [heroCard, homeTabsBar, configCard, playgroundStrip]),
  );

  return {
    refreshMetaDisplay() {
      updateTodaySummaryText();
      updateHeroActionPills();
      renderSelectorChips();
    },
  };
}

function init() {
  mountStaticEngineStatusBanner(mainContainer);
  window.addEventListener("primary-quiz:state-imported", () => {
    refreshMeta();
    if (appState.view === "stats") navigateTo("stats");
  });
  updatePinyinButton();
  updateMuteButton();
  subscribePinyinChange(() => {
    updatePinyinButton();
    if (isPinyinEnabled()) {
      scheduleStaticPrefetch(() => appState.config, isPinyinEnabled, { delayMs: 60 });
    }
  });

  if (pinyinBtnEl) {
    pinyinBtnEl.addEventListener("click", () => {
      const next = setPinyinEnabled(!isPinyinEnabled());
      updatePinyinButton();
      playToggleSound(next);
    });
  }

  if (muteBtnEl) {
    muteBtnEl.addEventListener("click", () => {
      const muted = toggleMute();
      updateMuteButton();
      if (!muted) {
        playToggleSound(true);
      }
    });
  }

  for (const btn of navButtons) {
    btn.addEventListener("click", () => {
      const target = btn.dataset.navView;
      if (target) {
        navigateTo(target, target === "home" ? { homeTab: "quiz" } : {});
      }
    });
  }

  navigateTo("home");
}

init();
