import {
  annotatePinyinItems,
  createRetrySession,
  deleteWrongQuestion,
  fetchWrongBook,
} from "./api.js?v=e42c7a9169";
import {
  clearChildren,
  createClockFigure,
  el,
  formatDateTime,
  getDifficultyLabel,
  getSubjectIcon,
  getSubjectLabel,
  isPinyinEnabled,
  renderRubyContent,
  setBannerMessage,
  subscribePinyinChange,
} from "./utils.js?v=e42c7a9169";

/**
 * Mount the Wrong Book view with filters, clock preview, single/batch retry, and delete.
 */
export function mountWrongBookView(
  container,
  { subjects = [], onStartRetrySession, onOpenPaperPrint, onMetaRefresh },
) {
  clearChildren(container);

  const state = {
    grade: "",
    subject: "",
    mastered: "",
    items: [],
    pinyinByWrongId: new Map(),
  };

  const gradeSelect = el("select", { className: "filter-select", "aria-label": "按年级筛选" }, [
    el("option", { value: "", text: "全部年级" }),
    ...[1, 2, 3, 4, 5, 6].map((g) => el("option", { value: String(g), text: `${g} 年级` })),
  ]);

  const subjectSelect = el("select", { className: "filter-select", "aria-label": "按学科筛选" }, [
    el("option", { value: "", text: "全部学科" }),
    ...subjects.map((subj) =>
      el("option", { value: subj, text: `${getSubjectIcon(subj)} ${getSubjectLabel(subj)}` }),
    ),
  ]);

  const masteredSelect = el("select", { className: "filter-select", "aria-label": "按掌握状态筛选" }, [
    el("option", { value: "", text: "全部状态" }),
    el("option", { value: "0", text: "待攻克（未掌握）" }),
    el("option", { value: "1", text: "已掌握 ✓" }),
  ]);

  const retryAllBtn = el("button", {
    type: "button",
    className: "btn btn-primary",
    disabled: true,
    text: "🔥 重练未掌握错题",
  });

  const printPaperBtn = el("button", {
    type: "button",
    className: "btn btn-secondary",
    disabled: true,
    text: "📄 打印错题巩固卷",
  });

  const statusText = el("p", { className: "wrong-summary-text", text: "正在加载错题本..." });
  const errorBanner = el("div", { className: "feedback-box feedback-warn is-hidden" });
  const listContainer = el("div", { className: "wrong-list" });

  const headerCard = el("div", { className: "card wrong-header-card" }, [
    el("div", { className: "wrong-title-row" }, [
      el("div", {}, [
        el("h2", { text: "📒 我的错题攻克本" }),
        statusText,
      ]),
      el("div", { className: "wrong-header-actions" }, [printPaperBtn, retryAllBtn]),
    ]),
    el("div", { className: "wrong-filters-row" }, [
      el("label", { className: "filter-label" }, [el("span", { text: "年级：" }), gradeSelect]),
      el("label", { className: "filter-label" }, [el("span", { text: "学科：" }), subjectSelect]),
      el("label", { className: "filter-label" }, [el("span", { text: "状态：" }), masteredSelect]),
    ]),
    errorBanner,
  ]);

  container.appendChild(el("div", { className: "wrong-view-wrap" }, [headerCard, listContainer]));

  let activeLoadToken = 0;
  let activePinyinToken = 0;
  let renderedCardRefs = [];
  let isStartingRetry = false;

  function applyPinyinToCards() {
    if (!headerCard.isConnected) return;
    const enabled = isPinyinEnabled();
    for (const ref of renderedCardRefs) {
      const cached = enabled ? state.pinyinByWrongId.get(ref.wrongId) : null;
      const ann = cached && !cached.exempt ? cached : null;
      renderRubyContent(ref.promptEl, ann?.prompt_segments || null, ref.promptText);
      ref.optionEntries.forEach((optEntry, idx) => {
        const segs = Array.isArray(ann?.options_segments) ? ann.options_segments[idx] : null;
        renderRubyContent(optEntry.el, segs || null, optEntry.text);
      });
      renderRubyContent(ref.answerEl, ann?.answer_segments || null, ref.answerText);
      renderRubyContent(ref.explanationEl, ann?.explanation_segments || null, ref.explanationText);
    }
  }

  async function syncWrongBookPinyin() {
    applyPinyinToCards();
    if (!headerCard.isConnected || !isPinyinEnabled() || state.items.length === 0) {
      return;
    }

    const missingItems = state.items.filter((item) => !state.pinyinByWrongId.has(item.id));
    if (missingItems.length === 0) {
      return;
    }

    const token = ++activePinyinToken;
    try {
      for (let offset = 0; offset < missingItems.length; offset += 100) {
        const batch = missingItems.slice(offset, offset + 100);
        const payload = batch.map((item) => {
          const q = item.question || {};
          return {
            prompt: q.prompt || "",
            category: item.category || "",
            options: Array.isArray(q.options) ? q.options : [],
            answer: q.answer || "",
            explanation: q.explanation || "",
          };
        });
        const data = await annotatePinyinItems(payload);
        if (!headerCard.isConnected || token !== activePinyinToken) return;
        const results = Array.isArray(data?.results) ? data.results : [];
        batch.forEach((item, idx) => {
          if (results[idx]) {
            state.pinyinByWrongId.set(item.id, results[idx]);
          }
        });
      }
      if (headerCard.isConnected && token === activePinyinToken) {
        applyPinyinToCards();
      }
    } catch {
      // Keep plain text gracefully when annotation lookup fails.
    }
  }

  const unsubscribePinyin = subscribePinyinChange(() => {
    if (!headerCard.isConnected) return;
    syncWrongBookPinyin();
  });

  async function loadItems({ preserveError = false } = {}) {
    const token = ++activeLoadToken;
    if (!preserveError) {
      setBannerMessage(errorBanner, "");
    }
    try {
      const data = await fetchWrongBook({
        grade: state.grade,
        subject: state.subject,
        mastered: state.mastered,
      });
      if (!headerCard.isConnected || token !== activeLoadToken) return;
      state.items = Array.isArray(data.items) ? data.items : [];
      renderItems();
    } catch (err) {
      if (!headerCard.isConnected || token !== activeLoadToken) return;
      setBannerMessage(errorBanner, err.message || "读取错题本失败，请稍后重试。");
    }
  }

  function renderItems() {
    clearChildren(listContainer);
    renderedCardRefs = [];

    const unmasteredCount = state.items.filter((i) => i.mastered === 0).length;
    statusText.textContent = `当前筛选共 ${state.items.length} 道题，其中 ${unmasteredCount} 道待攻克`;
    retryAllBtn.disabled = isStartingRetry || unmasteredCount === 0;
    printPaperBtn.disabled = isStartingRetry || unmasteredCount === 0;

    if (state.items.length === 0) {
      listContainer.appendChild(
        el("div", { className: "card empty-state-card" }, [
          el("p", { className: "empty-emoji", text: "🎉" }),
          el("h3", { text: "太棒啦！当前条件下没有错题" }),
          el("p", {
            className: "empty-sub",
            text: "保持认真审题的好习惯，也可以切换筛选条件查看已掌握的题目哦~",
          }),
        ]),
      );
      return;
    }

    for (const item of state.items) {
      const q = item.question || {};
      const isMastered = item.mastered === 1;
      const isOlympiad = item.difficulty === "olympiad";

      const metaRow = el("div", { className: "question-meta-row" }, [
        el("span", {
          className: isMastered ? "tag tag-mastered" : "tag tag-unmastered",
          text: isMastered ? "✓ 已掌握" : `待攻克 · 错 ${item.wrong_count} 次`,
        }),
        el("span", { className: "tag tag-grade", text: `${item.grade}年级` }),
        el("span", {
          className: "tag tag-subject",
          text: `${getSubjectIcon(item.subject)} ${getSubjectLabel(item.subject)}`,
        }),
        el("span", { className: "tag tag-category", text: item.category }),
        isOlympiad
          ? el("span", { className: "tag tag-olympiad", text: "👑 奥数思维" })
          : el("span", { className: "tag tag-diff", text: getDifficultyLabel(item.difficulty) }),
      ]);

      const promptText = q.prompt || "";
      const promptEl = el("h3", { className: "wrong-prompt", text: promptText });
      const cardChildren = [
        metaRow,
        promptEl,
      ];

      const clockFigure = createClockFigure(q.visual, 170, { compact: true });
      if (clockFigure) {
        cardChildren.push(clockFigure);
      }

      const optionEntries = [];
      if (Array.isArray(q.options) && q.options.length > 0) {
        const optChips = el(
          "div",
          { className: "wrong-options-preview" },
          q.options.map((opt) => {
            const chipEl = el("span", {
              className: opt === q.answer ? "wrong-opt-chip is-answer" : "wrong-opt-chip",
              text: opt,
            });
            optionEntries.push({ text: opt, el: chipEl });
            return chipEl;
          }),
        );
        cardChildren.push(optChips);
      }

      const answerText = q.answer || "";
      const explanationText = q.explanation || "";
      const answerEl = el("span", { className: "wrong-answer-text", text: answerText });
      const explanationEl = el("span", {
        className: "wrong-explanation-text",
        text: explanationText,
      });

      cardChildren.push(
        el("div", { className: "wrong-answer-box" }, [
          el("p", { className: "wrong-answer-line" }, [
            el("span", { text: "标准答案：" }),
            answerEl,
          ]),
          el("p", { className: "wrong-explanation-line" }, [
            el("span", { text: "思路解析：" }),
            explanationEl,
          ]),
        ]),
      );

      renderedCardRefs.push({
        wrongId: item.id,
        promptEl,
        promptText,
        optionEntries,
        answerEl,
        answerText,
        explanationEl,
        explanationText,
      });

      const actionButtons = [];
      if (!isMastered) {
        const retryOneBtn = el("button", {
          type: "button",
          className: "btn btn-primary btn-sm",
          text: "再练这题",
        });
        retryOneBtn.addEventListener("click", async () => {
          if (isStartingRetry) return;
          isStartingRetry = true;
          retryOneBtn.disabled = true;
          retryAllBtn.disabled = true;
          setBannerMessage(errorBanner, "");
          let started = false;
          try {
            const session = await createRetrySession({
              wrong_ids: [item.id],
              limit: 1,
            });
            if (!headerCard.isConnected) return;
            onStartRetrySession?.(session);
            started = true;
          } catch (err) {
            if (!headerCard.isConnected) return;
            setBannerMessage(errorBanner, err.message || "无法发起单题重练。");
          } finally {
            if (!started) {
              isStartingRetry = false;
              if (headerCard.isConnected) {
                retryOneBtn.disabled = false;
                const remaining = state.items.filter((i) => i.mastered === 0).length;
                retryAllBtn.disabled = remaining === 0;
              }
            }
          }
        });
        actionButtons.push(retryOneBtn);
      }

      const deleteBtn = el("button", {
        type: "button",
        className: "btn btn-ghost btn-sm",
        text: "移除",
      });
      deleteBtn.addEventListener("click", async () => {
        deleteBtn.disabled = true;
        setBannerMessage(errorBanner, "");
        try {
          await deleteWrongQuestion(item.id);
          if (!headerCard.isConnected) return;
          await loadItems();
          if (!headerCard.isConnected) return;
          onMetaRefresh?.();
        } catch (err) {
          if (!headerCard.isConnected) return;
          deleteBtn.disabled = false;
          setBannerMessage(errorBanner, err.message || "移除错题失败。");
        }
      });
      actionButtons.push(deleteBtn);

      cardChildren.push(
        el("div", { className: "wrong-card-footer" }, [
          el("span", {
            className: "wrong-time",
            text: `最近做错：${formatDateTime(item.last_wrong_at)}`,
          }),
          el("div", { className: "wrong-card-actions" }, actionButtons),
        ]),
      );

      listContainer.appendChild(el("div", { className: "card wrong-item-card" }, cardChildren));
    }

    syncWrongBookPinyin();
  }

  retryAllBtn.addEventListener("click", async () => {
    if (isStartingRetry) return;
    isStartingRetry = true;
    retryAllBtn.disabled = true;
    setBannerMessage(errorBanner, "");
    let started = false;
    try {
      const session = await createRetrySession({
        grade: state.grade || null,
        subject: state.subject || null,
        limit: 10,
      });
      if (!headerCard.isConnected) return;
      onStartRetrySession?.(session);
      started = true;
    } catch (err) {
      if (!headerCard.isConnected) return;
      setBannerMessage(errorBanner, err.message || "暂无可重练的未掌握错题。");
      await loadItems({ preserveError: true });
    } finally {
      if (!started) {
        isStartingRetry = false;
        if (headerCard.isConnected) {
          const remaining = state.items.filter((i) => i.mastered === 0).length;
          retryAllBtn.disabled = remaining === 0;
        }
      }
    }
  });

  printPaperBtn.addEventListener("click", () => {
    const unmasteredIds = state.items
      .filter((item) => item.mastered === 0)
      .slice(0, 100)
      .map((item) => item.id);
    if (unmasteredIds.length === 0) return;
    onOpenPaperPrint?.({
      mode: "wrong_book",
      grade: state.grade || "all",
      subject: state.subject || "all",
      wrong_ids: unmasteredIds,
      count: unmasteredIds.length,
      autoGenerate: true,
    });
  });

  gradeSelect.addEventListener("change", () => {
    state.grade = gradeSelect.value;
    loadItems();
  });
  subjectSelect.addEventListener("change", () => {
    state.subject = subjectSelect.value;
    loadItems();
  });
  masteredSelect.addEventListener("change", () => {
    state.mastered = masteredSelect.value;
    loadItems();
  });

  loadItems();

  return () => {
    activeLoadToken += 1;
    activePinyinToken += 1;
    renderedCardRefs = [];
    unsubscribePinyin();
  };
}
