import {
  annotatePinyinItems,
  finishQuizSession,
  submitQuizAnswer,
  submitRetryAnswer,
} from "./api.js?v=2faded3e36";
import {
  launchCelebration,
  playBadgeSound,
  playCorrectSound,
  playFinishSound,
  playToggleSound,
  playWrongSound,
  showFloatingStar,
} from "./feedback.js?v=2faded3e36";
import { createMascotWidget } from "./mascot.js?v=2faded3e36";
import { recordDailyCheckin } from "./playground_shared.js?v=2faded3e36";
import { isSpeechSupported, speakText, stopSpeaking } from "./tts_helper.js?v=2faded3e36";
import {
  clearChildren,
  createClockFigure,
  el,
  formatAccuracy,
  formatClockTimer,
  formatDuration,
  formatGradeLabel,
  getAutoAdvanceDelayMs,
  getDifficultyLabel,
  getQuestionTypeLabel,
  getSubjectIcon,
  getSubjectLabel,
  isPinyinEnabled,
  pickPraiseMessage,
  renderRubyContent,
  setPinyinEnabled,
  subscribePinyinChange,
  triggerPopAnimation,
} from "./utils.js?v=2faded3e36";

const OPTION_LETTERS = ["A", "B", "C", "D"];

function buildBadgeUnlockModal(badges, onClose) {
  const closeBtn = el("button", {
    type: "button",
    className: "badge-modal-close",
    "aria-label": "关闭弹窗",
    text: "✕",
    onclick: onClose,
  });

  const confirmBtn = el("button", {
    type: "button",
    className: "btn btn-primary btn-lg badge-modal-confirm",
    text: "太棒啦，收下勋章！",
    onclick: onClose,
  });

  const badgeItems = badges.map((b) =>
    el("div", { className: "badge-modal-item" }, [
      el("span", { className: "badge-modal-icon", text: b.icon || "🏅" }),
      el("div", { className: "badge-modal-info" }, [
        el("strong", { className: "badge-modal-name", text: b.name || "神秘勋章" }),
        b.description
          ? el("p", { className: "badge-modal-desc", text: b.description })
          : null,
      ]),
    ]),
  );

  const dialogCard = el("div", { className: "badge-modal-card" }, [
    closeBtn,
    el("div", { className: "badge-modal-sparkle", text: "🎊" }),
    el("h2", { id: "badge-modal-title", className: "badge-modal-title", text: "🏅 解锁新勋章！" }),
    el("p", {
      className: "badge-modal-sub",
      text: "太厉害啦！你在本场闯关中收获了新的荣耀勋章：",
    }),
    el("div", { className: "badge-modal-list" }, badgeItems),
    el("div", { className: "badge-modal-actions" }, [confirmBtn]),
  ]);

  const backdrop = el(
    "div",
    {
      className: "badge-modal-backdrop",
      role: "dialog",
      "aria-modal": "true",
      "aria-labelledby": "badge-modal-title",
      onclick: (event) => {
        if (event.target === backdrop) {
          onClose();
        }
      },
    },
    [dialogCard],
  );

  return { backdrop, confirmBtn };
}

function openBadgeUnlockModal(badges, onModalCleared) {
  if (!Array.isArray(badges) || badges.length === 0 || typeof document === "undefined") {
    return null;
  }

  let closed = false;
  const handleEsc = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeModal();
    }
  };

  const closeModal = () => {
    if (closed) return;
    closed = true;
    window.removeEventListener("keydown", handleEsc);
    backdrop.remove();
    onModalCleared?.(closeModal);
  };

  const { backdrop, confirmBtn } = buildBadgeUnlockModal(badges, closeModal);
  window.addEventListener("keydown", handleEsc);
  document.body.appendChild(backdrop);
  window.requestAnimationFrame(() => confirmBtn.focus());
  return closeModal;
}

function buildQuestionMetaRow(q) {
  const isOlympiad = q.difficulty === "olympiad";
  return el("div", { className: "question-meta-row" }, [
    el("span", { className: "tag tag-grade", text: formatGradeLabel(q.grade, q.term || 0) }),
    el("span", {
      className: "tag tag-subject",
      text: `${getSubjectIcon(q.subject)} ${getSubjectLabel(q.subject)}`,
    }),
    el("span", { className: "tag tag-type", text: getQuestionTypeLabel(q.question_type) }),
    el("span", { className: "tag tag-category", text: q.category }),
    isOlympiad
      ? el("span", { className: "tag tag-olympiad", text: "👑 奥数思维 +2⭐" })
      : el("span", { className: "tag tag-diff", text: getDifficultyLabel(q.difficulty) }),
  ]);
}

function renderQuestionAnswerControls({
  q,
  answerArea,
  activeOptionActions,
  isBusy,
  onSubmit,
}) {
  if (q.question_type === "single_choice") {
    const grid = el("div", { className: "options-grid" });
    const buttons = [];

    q.options.forEach((optText, idx) => {
      const letter = OPTION_LETTERS[idx] || String(idx + 1);
      const btn = el(
        "button",
        { type: "button", className: "option-card", "data-option-value": optText },
        [
          el("span", { className: "option-letter", text: letter }),
          el("span", { className: "option-text", text: optText }),
        ],
      );
      const trigger = () => onSubmit(optText, btn, buttons);
      btn.addEventListener("click", trigger);
      activeOptionActions.push(trigger);
      buttons.push(btn);
      grid.appendChild(btn);
    });

    answerArea.appendChild(grid);
    answerArea.appendChild(
      el("p", {
        className: "shortcut-hint",
        text: "小提示：也可以按键盘 A / B / C / D 或数字 1–4 快速选择",
      }),
    );
    return;
  }

  if (q.question_type === "true_false") {
    const tfGrid = el("div", { className: "tf-grid" });
    const buttons = [];
    const tfDefs = [
      { value: "对", icon: "⭕", label: "对（正确）", cls: "tf-btn-true" },
      { value: "错", icon: "✖️", label: "错（不对）", cls: "tf-btn-false" },
    ];

    tfDefs.forEach((item) => {
      const btn = el("button", { type: "button", className: `tf-card ${item.cls}` }, [
        el("span", { className: "tf-icon", text: item.icon }),
        el("span", { className: "tf-label", text: item.label }),
      ]);
      const trigger = () => onSubmit(item.value, btn, buttons);
      btn.addEventListener("click", trigger);
      activeOptionActions.push(trigger);
      buttons.push(btn);
      tfGrid.appendChild(btn);
    });

    answerArea.appendChild(tfGrid);
    return;
  }

  const input = el("input", {
    type: "text",
    className: "fill-input",
    placeholder: "在这里输入你的答案...",
    autocomplete: "off",
  });
  const warnHint = el("p", { className: "inline-warn is-hidden" });
  const submitBtn = el("button", {
    type: "button",
    className: "btn btn-primary btn-lg",
    text: "提交检查",
  });

  const handleFillSubmit = () => {
    if (isBusy()) return;
    const val = input.value.trim();
    if (!val) {
      warnHint.textContent = "先写上你的答案再检查哦";
      warnHint.classList.remove("is-hidden");
      input.focus();
      return;
    }
    warnHint.classList.add("is-hidden");
    onSubmit(val, submitBtn, [submitBtn], input);
  };

  submitBtn.addEventListener("click", handleFillSubmit);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleFillSubmit();
    }
  });
  input.addEventListener("input", () => {
    warnHint.classList.add("is-hidden");
  });

  answerArea.appendChild(el("div", { className: "fill-row" }, [input, submitBtn]));
  answerArea.appendChild(warnHint);
  window.requestAnimationFrame(() => input.focus());
}

function applyAnswerVisualFeedback({ q, res, triggerEl, disableControls, inputEl }) {
  if (q.question_type !== "fill_blank") {
    for (const btn of disableControls) {
      const labelNode = btn.querySelector(".option-text, .tf-label");
      const btnValue =
        q.question_type === "true_false"
          ? btn.classList.contains("tf-btn-true")
            ? "对"
            : "错"
          : btn.dataset.optionValue ?? labelNode?.textContent;
      if (btnValue === res.correct_answer) {
        btn.classList.add("is-correct");
      } else if (btn === triggerEl && !res.is_correct) {
        btn.classList.add("is-gentle-wrong");
      }
    }
  } else if (inputEl) {
    inputEl.classList.add(res.is_correct ? "is-correct" : "is-gentle-wrong");
  }
}

function buildFeedbackBox({ res, isRetry, isLast, autoAdvanceMs = 0, onNext }) {
  const badgeBanner =
    Array.isArray(res.new_badges) && res.new_badges.length > 0
      ? el("div", { className: "new-badges-banner" }, [
          el("strong", { text: "🎉 解锁新勋章：" }),
          ...res.new_badges.map((b) =>
            el("span", { className: "badge-pill-unlocked", text: `${b.icon} ${b.name}` }),
          ),
        ])
      : null;

  const rewardLine = res.is_correct
    ? el("span", {
        className: "feedback-reward-pill",
        text:
          Number(res.bonus_stars || 0) > 0
            ? `获得 ${res.stars_earned} ⭐（含连对奖励 +${res.bonus_stars} ⭐）`
            : `获得 +${res.stars_earned} ⭐`,
      })
    : el("span", {
        className: "feedback-gentle-pill",
        text: isRetry ? "继续加油，再试一次就能掌握" : "已自动加入错题本",
      });

  const willAutoAdvance = autoAdvanceMs > 0;
  const nextBtn = el("button", {
    type: "button",
    className: "btn btn-primary btn-lg js-next-question-btn",
    text: willAutoAdvance
      ? isLast
        ? "立即查看成绩单 🎉"
        : "立即下一题 →"
      : isLast
        ? "查看本场成绩单 🎉"
        : "下一题 →",
    onclick: () => onNext(nextBtn),
  });

  const actionNodes = [];
  if (willAutoAdvance) {
    actionNodes.push(
      el("span", {
        className: "feedback-auto-hint",
        text: isLast ? "✨ 全部做对收官，即将自动打开成绩单..." : "✨ 即将自动进入下一题...",
      }),
    );
  }
  actionNodes.push(nextBtn);

  return el(
    "div",
    {
      className: res.is_correct
        ? "feedback-box feedback-correct"
        : "feedback-box feedback-encourage",
    },
    [
      el("div", { className: "feedback-head" }, [
        el("strong", {
          className: "feedback-title",
          text: res.is_correct ? "🌟 答对啦！" : "💡 差一点点，一起来看看解析吧~",
        }),
        rewardLine,
      ]),
      el("p", { className: "feedback-answer" }, [
        el("span", { className: "feedback-label-prefix", text: "标准答案：" }),
        el("span", { className: "feedback-answer-text", text: res.correct_answer }),
      ]),
      el("p", { className: "feedback-explanation" }, [
        el("span", { className: "feedback-label-prefix", text: "思路解析：" }),
        el("span", { className: "feedback-explanation-text", text: res.explanation }),
      ]),
      badgeBanner,
      el("div", { className: "feedback-actions" }, actionNodes),
    ],
  );
}

function buildSummaryCard({
  summary,
  accText,
  great,
  isRetry,
  unlockedList,
  elapsedSeconds = 0,
  onBackHome,
  onOpenWrongBook,
}) {
  const durationSec =
    typeof summary.duration_seconds === "number" ? summary.duration_seconds : elapsedSeconds;
  const summaryChildren = [
    el("div", { className: "summary-hero" }, [
      el("span", { className: "summary-trophy", text: great ? "🏆" : "🌟" }),
      el("h2", {
        text: isRetry ? "错题重练完成！" : "本场闯关顺利完成！",
      }),
      el("p", {
        className: "summary-sub",
        text: great
          ? "表现超级出色，继续保持这份认真和好奇心！"
          : "坚持完成就是最棒的！记得常去错题本巩固薄弱点哦~",
      }),
    ]),
    el("div", { className: "summary-kpi-grid" }, [
      el("div", { className: "summary-kpi" }, [
        el("span", { className: "summary-kpi-val", text: accText }),
        el("span", { className: "summary-kpi-label", text: "本场正确率" }),
      ]),
      el("div", { className: "summary-kpi" }, [
        el("span", {
          className: "summary-kpi-val",
          text: `${summary.correct_count} / ${summary.total_count}`,
        }),
        el("span", { className: "summary-kpi-label", text: "答对题数" }),
      ]),
      el("div", { className: "summary-kpi" }, [
        el("span", { className: "summary-kpi-val", text: `+${summary.stars_earned} ⭐` }),
        el("span", { className: "summary-kpi-label", text: "本场星星" }),
      ]),
      el("div", { className: "summary-kpi" }, [
        el("span", {
          className: "summary-kpi-val",
          text: isRetry ? `${summary.total_stars} ⭐` : `${summary.max_streak} 题`,
        }),
        el("span", {
          className: "summary-kpi-label",
          text: isRetry ? "累计总星星" : "最高连对",
        }),
      ]),
      el("div", { className: "summary-kpi" }, [
        el("span", {
          className: "summary-kpi-val",
          text: formatDuration(durationSec),
        }),
        el("span", {
          className: "summary-kpi-label",
          text: "⏱ 本次用时",
        }),
      ]),
    ]),
  ];

  if (unlockedList.length > 0) {
    summaryChildren.push(
      el("div", { className: "summary-badges-box" }, [
        el("h3", { text: "🎉 本场新解锁勋章" }),
        el(
          "div",
          { className: "summary-badges-row" },
          unlockedList.map((b) =>
            el("div", { className: "badge-pill-unlocked" }, [
              el("span", { text: `${b.icon} ${b.name}` }),
            ]),
          ),
        ),
      ]),
    );
  }

  summaryChildren.push(
    el("div", { className: "summary-actions" }, [
      el("button", {
        type: "button",
        className: "btn btn-primary btn-lg",
        text: "🚀 再来一组新练习",
        onclick: () => onBackHome?.(),
      }),
      el("button", {
        type: "button",
        className: "btn btn-secondary btn-lg",
        text: "📒 去看看错题本",
        onclick: () => onOpenWrongBook?.(),
      }),
    ]),
  );

  return el("div", { className: "summary-card-inner" }, summaryChildren);
}

/**
 * Mount the interactive quiz player (normal or retry mode) into container.
 * Returns a cleanup function to detach keyboard listeners when leaving the view.
 */
export function mountQuizView(
  container,
  {
    sessionId,
    sessionType = "normal",
    questions = [],
    onStarsUpdated,
    onMetaRefresh,
    onBackHome,
    onOpenWrongBook,
    onSessionFinished,
  },
) {
  clearChildren(container);

  if (!questions.length) {
    container.appendChild(
      el("div", { className: "card empty-state-card" }, [
        el("p", { className: "empty-emoji", text: "🌱" }),
        el("h2", { text: "暂时没有可练习的题目" }),
        el("button", {
          className: "btn btn-primary",
          text: "返回首页",
          onclick: () => onBackHome?.(),
        }),
      ]),
    );
    return () => {};
  }

  let currentIndex = 0;
  let currentStreak = 0;
  let answeredCount = 0;
  let sessionStars = 0;
  let lastRenderedSessionStars = 0;
  let isSubmitting = false;
  let isGraded = false;
  let isAdvancing = false;
  let autoAdvanceTimer = null;
  let elapsedTimer = null;
  let elapsedSeconds = 0;
  const quizStartedAt = Date.now();
  let closeActiveBadgeModal = null;
  const earnedBadgesMap = new Map();
  const isRetry = sessionType === "retry";
  const pinyinCache = new Map();
  let questionRenderToken = 0;
  let pinyinRequestToken = 0;
  let activeQuestionView = null;

  function applyActiveQuestionPinyin(viewState) {
    if (!viewState || !root.isConnected) return;
    const enabled = isPinyinEnabled();
    const cached = enabled ? pinyinCache.get(viewState.cacheKey) : null;
    const ann = cached && !cached.exempt ? cached : null;

    renderRubyContent(
      viewState.promptEl,
      ann?.prompt_segments || null,
      viewState.q.prompt || "",
    );

    viewState.optionEntries.forEach((entry, idx) => {
      const segs = Array.isArray(ann?.options_segments) ? ann.options_segments[idx] : null;
      renderRubyContent(entry.el, segs || null, entry.text);
    });

    if (viewState.feedback) {
      renderRubyContent(
        viewState.feedback.answerEl,
        ann?.answer_segments || null,
        viewState.feedback.answerText,
      );
      renderRubyContent(
        viewState.feedback.explanationEl,
        ann?.explanation_segments || null,
        viewState.feedback.explanationText,
      );
    }
  }

  async function syncActiveQuestionPinyin() {
    const viewState = activeQuestionView;
    if (!viewState || !root.isConnected) return;
    applyActiveQuestionPinyin(viewState);
    if (!isPinyinEnabled()) return;

    const cached = pinyinCache.get(viewState.cacheKey);
    const needsBase = !cached;
    const needsFeedback = Boolean(viewState.feedback && cached && !cached.exempt && !cached.hasFeedback);
    if (!needsBase && !needsFeedback) {
      return;
    }

    const reqToken = ++pinyinRequestToken;
    const renderToken = viewState.renderToken;
    try {
      const payloadItem = {
        prompt: viewState.q.prompt || "",
        category: viewState.q.category || "",
        options: Array.isArray(viewState.q.options) ? viewState.q.options : [],
      };
      if (viewState.feedback) {
        payloadItem.answer = viewState.feedback.answerText;
        payloadItem.explanation = viewState.feedback.explanationText;
      }
      const data = await annotatePinyinItems([payloadItem]);
      if (!root.isConnected || reqToken !== pinyinRequestToken) return;
      const result = Array.isArray(data?.results) ? data.results[0] : null;
      if (!result) return;

      const prev = pinyinCache.get(viewState.cacheKey) || {};
      pinyinCache.set(viewState.cacheKey, {
        ...prev,
        ...result,
        hasFeedback: Boolean(viewState.feedback || prev.hasFeedback),
      });
      if (activeQuestionView && activeQuestionView.renderToken === renderToken) {
        applyActiveQuestionPinyin(activeQuestionView);
      }
    } catch {
      // Keep plain text gracefully when annotation lookup fails.
    }
  }

  const unsubscribePinyin = subscribePinyinChange(() => {
    updateQuizPinyinButton();
    if (!root.isConnected || !activeQuestionView) return;
    syncActiveQuestionPinyin();
  });

  function cancelAutoAdvance() {
    if (autoAdvanceTimer !== null) {
      clearTimeout(autoAdvanceTimer);
      autoAdvanceTimer = null;
    }
  }

  function stopElapsedTimer() {
    if (elapsedTimer !== null) {
      clearInterval(elapsedTimer);
      elapsedTimer = null;
    }
  }

  const progressText = el("span", { className: "quiz-progress-text" });
  const progressFill = el("div", { className: "progress-fill" });
  const timerBadge = el("span", { className: "pill pill-timer", text: "⏱ 00:00" });
  const sessionStarsBadge = el("span", { className: "pill pill-star", text: "本场 +0 ⭐" });
  const streakBadge = el("span", { className: "pill pill-streak is-hidden", text: "🔥 连对 0 题" });
  const quizPinyinBtn = el("button", {
    type: "button",
    className: "btn btn-mute btn-pinyin quiz-pinyin-btn",
    "aria-pressed": "false",
    text: "📖 注音",
    onclick: () => {
      const next = setPinyinEnabled(!isPinyinEnabled());
      updateQuizPinyinButton();
      playToggleSound(next);
    },
  });

  function updateQuizPinyinButton() {
    const enabled = isPinyinEnabled();
    quizPinyinBtn.textContent = enabled ? "📖 注音开" : "📖 注音关";
    quizPinyinBtn.setAttribute("aria-pressed", enabled ? "true" : "false");
    quizPinyinBtn.classList.toggle("is-active", enabled);
  }
  updateQuizPinyinButton();

  function updateElapsedTimerDisplay() {
    elapsedSeconds = Math.max(0, Math.floor((Date.now() - quizStartedAt) / 1000));
    timerBadge.textContent = `⏱ ${formatClockTimer(elapsedSeconds)}`;
  }

  elapsedTimer = setInterval(() => {
    if (!root.isConnected) {
      stopElapsedTimer();
      return;
    }
    updateElapsedTimerDisplay();
  }, 1000);

  const headerBar = el("div", { className: "card quiz-topbar" }, [
    el("button", {
      type: "button",
      className: "btn btn-ghost btn-sm quiz-back-btn",
      text: "← 返回",
      onclick: () => {
        if (
          answeredCount > 0 &&
          root.classList.contains("is-answering") &&
          typeof window !== "undefined" &&
          typeof window.confirm === "function" &&
          !window.confirm(`当前已作答 ${answeredCount} 题尚未结算，确定退出吗？`)
        ) {
          return;
        }
        if (isRetry) {
          onOpenWrongBook?.();
        } else {
          onBackHome?.();
        }
      },
    }),
    el("div", { className: "quiz-progress-row" }, [
      progressText,
      el("div", { className: "progress-track" }, [progressFill]),
    ]),
    quizPinyinBtn,
  ]);

  const mascot = createMascotWidget({
    initialState: "idle",
    initialText: isRetry
      ? "把之前做错的题再挑战一次，打败小怪兽！"
      : "仔细读题，小柴犬相信你一定行！",
    compact: true,
  });

  const questionCard = el("div", { className: "card quiz-question-card" });
  const root = el("div", { className: "quiz-layout is-answering" }, [
    headerBar,
    mascot.el,
    questionCard,
  ]);
  if (typeof document !== "undefined" && document.body?.classList) {
    document.body.classList.add("is-quiz-mode");
  }
  container.appendChild(root);

  let activeOptionActions = [];

  function showBadgeModal(badges) {
    closeActiveBadgeModal?.();
    const closer = openBadgeUnlockModal(badges, (closedRef) => {
      if (closeActiveBadgeModal === closedRef) {
        closeActiveBadgeModal = null;
      }
    });
    if (closer) {
      closeActiveBadgeModal = closer;
    }
  }

  function handleKeyDown(event) {
    if (!root.isConnected || closeActiveBadgeModal) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    const tag = target?.tagName?.toLowerCase();
    const isTypingInput = tag === "input" || tag === "textarea";
    const isInteractiveTarget =
      typeof target?.closest === "function" &&
      Boolean(target.closest("button, a, select, input, textarea"));

    if (isGraded) {
      if (event.key === "Enter" && !isInteractiveTarget) {
        const nextBtn = questionCard.querySelector(".js-next-question-btn");
        if (nextBtn) {
          event.preventDefault();
          nextBtn.click();
        }
      }
      return;
    }

    if (isSubmitting) return;

    if (!isTypingInput && activeOptionActions.length > 0) {
      const upper = event.key.toUpperCase();
      const idxMap = { "1": 0, "2": 1, "3": 2, "4": 3, A: 0, B: 1, C: 2, D: 3 };
      if (upper in idxMap && idxMap[upper] < activeOptionActions.length) {
        event.preventDefault();
        activeOptionActions[idxMap[upper]]();
      }
    }
  }

  window.addEventListener("keydown", handleKeyDown);

  function updateProgressHeader() {
    const total = questions.length;
    const displayStep = Math.min(currentIndex + 1, total);
    progressText.textContent = `${displayStep} / ${total}`;
    const pct = Math.round(((currentIndex + (isGraded ? 1 : 0)) / total) * 100);
    progressFill.style.width = `${pct}%`;
    sessionStarsBadge.textContent = `本场 +${sessionStars} ⭐`;
    if (sessionStars > lastRenderedSessionStars) {
      triggerPopAnimation(sessionStarsBadge);
      lastRenderedSessionStars = sessionStars;
    }

    if (!isRetry && currentStreak > 0) {
      streakBadge.classList.remove("is-hidden");
      streakBadge.textContent = `🔥 连对 ${currentStreak} 题`;
    } else {
      streakBadge.classList.add("is-hidden");
    }
  }

  function applyGradingFeedback(res, isOlympiad, triggerEl) {
    const earned = Number(res.stars_earned || 0);
    if (res.is_correct) {
      const streakForEffect = isRetry ? 1 : currentStreak;
      playCorrectSound(streakForEffect);
      launchCelebration({ intense: !isRetry && currentStreak >= 3 });

      const bonus = Number(res.bonus_stars || 0);
      const base = Number(res.base_stars || earned);
      const toastText = bonus > 0 ? `+${base} ⭐  连对加星 +${bonus} ⭐` : `+${earned} ⭐`;
      showFloatingStar(toastText, triggerEl);

      const praise = isRetry
        ? "太棒了！这道错题你已经成功攻克掌握啦！"
        : pickPraiseMessage(currentStreak, isOlympiad);
      mascot.setState(!isRetry && currentStreak >= 3 ? "crown" : "happy", praise);
      return;
    }

    playWrongSound();
    mascot.setState(
      "encourage",
      isRetry
        ? "再仔细看看解析，马上就能完全弄懂！"
        : "没关系哦，先看看解析，这道题已帮你收进错题本！",
    );
  }

  function renderQuestion() {
    cancelAutoAdvance();
    isSubmitting = false;
    isGraded = false;
    isAdvancing = false;
    activeOptionActions = [];
    clearChildren(questionCard);
    updateProgressHeader();

    const q = questions[currentIndex];
    const isOlympiad = q.difficulty === "olympiad";

    mascot.setState(
      "idle",
      isOlympiad
        ? "这是一道奥数思维题，答对直接得 2 颗星哦！"
        : isRetry
          ? "认真回想一下解题方法，这一次一定稳稳拿下！"
          : "慢慢看题不着急，选出你认为正确的答案吧~",
    );

    questionCard.appendChild(buildQuestionMetaRow(q));
    const promptEl = el("h2", { className: "question-prompt", text: q.prompt });
    if (isSpeechSupported()) {
      const speakRow = el("div", { className: "question-speak-row" }, [
        el("button", {
          type: "button",
          className: "btn btn-ghost btn-sm question-speak-btn",
          text: q.subject === "english" ? "🔊 朗读英文" : "🔊 读题目",
          onclick: () => {
            speakText(q.prompt, { lang: q.subject === "english" ? "en-US" : "zh-CN", rate: 0.88 });
          },
        }),
      ]);
      questionCard.appendChild(speakRow);
    }
    questionCard.appendChild(promptEl);

    const renderToken = ++questionRenderToken;
    activeQuestionView = {
      renderToken,
      cacheKey: `${currentIndex}:${q.id}`,
      q,
      promptEl,
      optionEntries: [],
      feedback: null,
    };

    const clockFigure = createClockFigure(q.visual, 240, {
      caption: "请看表盘上的时针（橙色短针）和分针（蓝色长针）",
    });
    if (clockFigure) {
      questionCard.appendChild(clockFigure);
    }

    const answerArea = el("div", { className: "answer-area" });
    const feedbackSlot = el("div", { className: "feedback-slot" });
    questionCard.appendChild(answerArea);
    questionCard.appendChild(feedbackSlot);

    async function handleSubmit(userAnswer, triggerEl, disableControls = [], inputEl = null) {
      if (isSubmitting || isGraded) return;
      isSubmitting = true;
      for (const ctrl of disableControls) {
        ctrl.disabled = true;
      }
      if (inputEl) {
        inputEl.disabled = true;
      }

      try {
        const submitFn = isRetry ? submitRetryAnswer : submitQuizAnswer;
        const res = await submitFn({
          session_id: sessionId,
          question_id: q.id,
          user_answer: userAnswer,
        });

        isGraded = true;
        isSubmitting = false;
        answeredCount += 1;
        if (!root.isConnected) return;

        sessionStars += Number(res.stars_earned || 0);
        if (typeof res.total_stars === "number") {
          onStarsUpdated?.(res.total_stars);
        }
        if ((!isRetry && !res.is_correct) || (isRetry && res.is_correct)) {
          onMetaRefresh?.();
        }
        if (Array.isArray(res.new_badges)) {
          for (const b of res.new_badges) {
            earnedBadgesMap.set(b.badge_key, b);
          }
        }
        if (!isRetry) {
          currentStreak = Number(res.streak || 0);
        }

        applyAnswerVisualFeedback({ q, res, triggerEl, disableControls, inputEl });
        applyGradingFeedback(res, isOlympiad, triggerEl);
        updateProgressHeader();

        const isLast = currentIndex === questions.length - 1;
        const autoAdvanceMs = getAutoAdvanceDelayMs(res);

        async function advanceToNext(nextBtn) {
          cancelAutoAdvance();
          if (!root.isConnected || isAdvancing) return;
          isAdvancing = true;
          if (isLast) {
            if (nextBtn) {
              nextBtn.disabled = true;
              nextBtn.textContent = "正在生成成绩单...";
            }
            await showSummary();
          } else {
            currentIndex += 1;
            renderQuestion();
          }
        }

        clearChildren(feedbackSlot);
        if (autoAdvanceMs > 0) {
          feedbackSlot.appendChild(
            el("div", {
              className: "quiz-auto-flash",
              text: isLast ? "🌟 答对啦！正在打开成绩单..." : "🌟 答对啦！自动进入下一题...",
            }),
          );
          autoAdvanceTimer = setTimeout(() => {
            autoAdvanceTimer = null;
            if (!root.isConnected || !isGraded || isAdvancing) return;
            advanceToNext(null);
          }, autoAdvanceMs);
        } else {
          const feedbackBox = buildFeedbackBox({
            res,
            isRetry,
            isLast,
            autoAdvanceMs: 0,
            onNext: advanceToNext,
          });
          feedbackSlot.appendChild(feedbackBox);

          if (activeQuestionView && activeQuestionView.renderToken === renderToken) {
            activeQuestionView.feedback = {
              answerEl: feedbackBox.querySelector(".feedback-answer-text"),
              answerText: res.correct_answer || "",
              explanationEl: feedbackBox.querySelector(".feedback-explanation-text"),
              explanationText: res.explanation || "",
            };
            syncActiveQuestionPinyin();
          }

          if (
            typeof window !== "undefined" &&
            window.innerWidth <= 720 &&
            typeof feedbackBox.scrollIntoView === "function"
          ) {
            feedbackBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }
        }
      } catch (err) {
        isSubmitting = false;
        for (const ctrl of disableControls) {
          ctrl.disabled = false;
        }
        if (inputEl) {
          inputEl.disabled = false;
        }
        clearChildren(feedbackSlot);
        feedbackSlot.appendChild(
          el("div", { className: "feedback-box feedback-warn" }, [
            el("p", { text: err.message || "提交答案时遇到了一点小问题，请再试一次~" }),
          ]),
        );
      }
    }

    renderQuestionAnswerControls({
      q,
      answerArea,
      activeOptionActions,
      isBusy: () => isSubmitting || isGraded,
      onSubmit: handleSubmit,
    });

    if (q.question_type === "single_choice" && Array.isArray(q.options)) {
      const optSpans = Array.from(answerArea.querySelectorAll(".option-card .option-text"));
      activeQuestionView.optionEntries = optSpans.map((spanEl, idx) => ({
        text: q.options[idx] ?? "",
        el: spanEl,
      }));
    }
    syncActiveQuestionPinyin();
  }

  async function showSummary() {
    activeQuestionView = null;
    root.classList.remove("is-answering");
    quizPinyinBtn.classList.add("is-hidden");
    if (typeof document !== "undefined" && document.body?.classList) {
      document.body.classList.remove("is-quiz-mode");
    }
    cancelAutoAdvance();
    updateElapsedTimerDisplay();
    stopElapsedTimer();
    window.removeEventListener("keydown", handleKeyDown);
    clearChildren(questionCard);

    try {
      const summary = await finishQuizSession(sessionId);
      if (!root.isConnected) return;
      if (typeof summary.total_stars === "number") {
        onStarsUpdated?.(summary.total_stars);
      }
      if (Array.isArray(summary.new_badges)) {
        for (const b of summary.new_badges) {
          earnedBadgesMap.set(b.badge_key, b);
        }
      }
      onSessionFinished?.();
      if (!isRetry && Number(summary.answered_count || 0) >= 5) {
        recordDailyCheckin();
      }

      const accText = formatAccuracy(summary.correct_count, summary.answered_count);
      const great = summary.accuracy >= 0.8;
      playFinishSound(great);
      launchCelebration({ intense: true });

      mascot.setState(
        great ? "crown" : "happy",
        great
          ? `太棒了！本场正确率 ${accText}，小柴犬为你鼓掌！`
          : `完成本场 ${summary.answered_count} 道题，每次练习都会让你更进步！`,
      );

      progressText.textContent = `全部完成（${summary.answered_count} / ${summary.total_count} 题）`;
      progressFill.style.width = "100%";

      const unlockedList = Array.from(earnedBadgesMap.values());
      questionCard.appendChild(
        buildSummaryCard({
          summary,
          accText,
          great,
          isRetry,
          unlockedList,
          elapsedSeconds,
          onBackHome,
          onOpenWrongBook,
        }),
      );
      if (unlockedList.length > 0) {
        playBadgeSound();
        showBadgeModal(unlockedList);
      }
    } catch (err) {
      if (!root.isConnected) return;
      questionCard.appendChild(
        el("div", { className: "feedback-box feedback-warn" }, [
          el("p", {
            text:
              err.message ||
              (isRetry
                ? "结算成绩时出错，请返回错题本查看记录。"
                : "结算成绩时出错，请返回首页查看记录。"),
          }),
          el("button", {
            type: "button",
            className: "btn btn-primary",
            text: isRetry ? "返回错题本" : "返回首页",
            onclick: () => (isRetry ? onOpenWrongBook?.() : onBackHome?.()),
          }),
        ]),
      );
    }
  }

  renderQuestion();

  return () => {
    stopSpeaking();
    activeQuestionView = null;
    if (typeof document !== "undefined" && document.body?.classList) {
      document.body.classList.remove("is-quiz-mode");
    }
    unsubscribePinyin();
    cancelAutoAdvance();
    stopElapsedTimer();
    window.removeEventListener("keydown", handleKeyDown);
    closeActiveBadgeModal?.();
  };
}
