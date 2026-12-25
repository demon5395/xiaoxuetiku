import { downloadPaperPdf, generatePaper } from "./api.js?v=4ebe904f70";
import {
  GRADE_TERM_OPTIONS,
  buildDefaultPaperTitle,
  buildPaperPayload,
  clearChildren,
  computeA4PreviewLayout,
  el,
  getSubjectIcon,
  getSubjectLabel,
  isPinyinEnabled,
  isWeChatBrowser,
  setBannerMessage,
  subscribePinyinChange,
  syncArithmeticPresentationPaper,
  triggerBrowserDownload,
} from "./utils.js?v=4ebe904f70";

const A4_PREVIEW_NATURAL_WIDTH = 824;
const A4_PREVIEW_NATURAL_HEIGHT = 1160;

const PAPER_MODES = [
  {
    id: "subject",
    icon: "📚",
    label: "学科综合卷",
    desc: "支持全科或单科自由组卷，可调基础/提升/混合难度与奥数比例（最多 60 题）",
  },
  {
    id: "textbook",
    icon: "📖",
    label: "课本巩固（人教版）",
    desc: "紧扣人教版教材核心知识，自动锁定基础巩固难度与 0% 奥数，适合课后夯实基础",
  },
  {
    id: "arithmetic",
    icon: "🧮",
    label: "口算计算专练",
    desc: "支持 10 种计算题型自由组合，横式/竖式/脱式三种排版，最高一次生成 100 题",
  },
  {
    id: "wrong_book",
    icon: "📒",
    label: "错题巩固卷",
    desc: "从错题本导出未掌握错题生成专属A4重练卷，纸质刷题逐个击破",
  },
];

const DIFFICULTY_OPTIONS = [
  { value: "basic", label: "基础巩固" },
  { value: "advanced", label: "能力提升" },
  { value: "mixed", label: "混合挑战" },
];

const OLYMPIAD_RATIO_OPTIONS = [
  { value: 0, label: "0% 仅课内" },
  { value: 0.2, label: "20% 轻度" },
  { value: 0.5, label: "50% 半数" },
  { value: 1.0, label: "100% 奥数" },
];

const ARITHMETIC_OPERATIONS = [
  { value: "add", label: "加法" },
  { value: "sub", label: "减法" },
  { value: "mul", label: "乘法" },
  { value: "div", label: "除法" },
  { value: "mixed", label: "四则混合" },
  { value: "compare", label: "大小比较" },
  { value: "missing_term", label: "求未知数" },
  { value: "decimal", label: "小数运算" },
  { value: "fraction", label: "分数运算" },
  { value: "unit_convert", label: "单位换算" },
];

const NUMBER_RANGE_OPTIONS = [10, 20, 50, 100, 1000, 10000];

const CARRY_MODES = [
  { value: "any", label: "不限（混合）" },
  { value: "force", label: "必含进退位" },
  { value: "none", label: "不进位/不退位" },
];

const PRESENTATION_OPTIONS = [
  { value: "horizontal", label: "横式口算" },
  { value: "vertical", label: "竖式计算" },
  { value: "step_by_step", label: "脱式分步" },
];

const ARITHMETIC_GRADE_PRESETS = {
  1: {
    operations: ["add", "sub", "compare", "missing_term"],
    number_range: 20,
    presentation: "horizontal",
    with_remainder: false,
  },
  2: {
    operations: ["add", "sub", "mul", "div"],
    number_range: 100,
    presentation: "horizontal",
    with_remainder: false,
  },
  3: {
    operations: ["add", "sub", "mul", "div", "unit_convert"],
    number_range: 1000,
    presentation: "horizontal",
    with_remainder: false,
  },
  4: {
    operations: ["add", "sub", "mul", "div", "mixed", "decimal"],
    number_range: 1000,
    presentation: "step_by_step",
    with_remainder: false,
  },
  5: {
    operations: ["decimal", "mul", "div", "mixed", "fraction"],
    number_range: 1000,
    presentation: "step_by_step",
    with_remainder: false,
  },
  6: {
    operations: ["fraction", "decimal", "mixed", "compare", "unit_convert"],
    number_range: 1000,
    presentation: "horizontal",
    with_remainder: false,
  },
};

const COUNT_PRESETS_BY_MODE = {
  subject: [10, 15, 20, 30, 40, 60],
  textbook: [10, 15, 20, 30, 40, 60],
  arithmetic: [20, 30, 40, 60, 80, 100],
  wrong_book: [10, 20, 30, 50, 100],
};

function clampCount(rawCount, mode) {
  const max = mode === "arithmetic" || mode === "wrong_book" ? 100 : 60;
  const parsed = Number(rawCount);
  if (!Number.isFinite(parsed)) {
    return mode === "arithmetic" ? 30 : 20;
  }
  return Math.max(1, Math.min(max, Math.round(parsed)));
}

const ARITHMETIC_TERM_PRESETS = {
  "1-1": { operations: ["add", "sub", "compare", "missing_term"], number_range: 20, presentation: "horizontal", with_remainder: false },
  "1-2": { operations: ["add", "sub", "compare", "missing_term", "unit_convert"], number_range: 100, presentation: "horizontal", with_remainder: false },
  "2-1": { operations: ["add", "sub", "mul"], number_range: 100, presentation: "horizontal", with_remainder: false },
  "2-2": { operations: ["add", "sub", "mul", "div"], number_range: 1000, presentation: "horizontal", with_remainder: true },
  "3-1": { operations: ["add", "sub", "mul", "unit_convert"], number_range: 1000, presentation: "horizontal", with_remainder: false },
  "3-2": { operations: ["add", "sub", "mul", "div", "decimal", "unit_convert"], number_range: 1000, presentation: "horizontal", with_remainder: false },
  "4-1": { operations: ["add", "sub", "mul", "div", "unit_convert"], number_range: 1000, presentation: "step_by_step", with_remainder: false },
  "4-2": { operations: ["add", "sub", "mul", "div", "mixed", "decimal"], number_range: 1000, presentation: "step_by_step", with_remainder: false },
  "5-1": { operations: ["decimal", "mul", "div", "mixed"], number_range: 1000, presentation: "step_by_step", with_remainder: false },
  "5-2": { operations: ["decimal", "mul", "div", "mixed", "fraction"], number_range: 1000, presentation: "step_by_step", with_remainder: false },
  "6-1": { operations: ["fraction", "decimal", "mixed", "compare"], number_range: 1000, presentation: "horizontal", with_remainder: false },
  "6-2": { operations: ["fraction", "decimal", "mixed", "compare", "unit_convert"], number_range: 1000, presentation: "horizontal", with_remainder: false },
};

function getArithmeticPreset(grade, term = 0) {
  if (term === 1 || term === 2) {
    return ARITHMETIC_TERM_PRESETS[`${grade}-${term}`] || ARITHMETIC_GRADE_PRESETS[grade] || ARITHMETIC_GRADE_PRESETS[3];
  }
  return ARITHMETIC_GRADE_PRESETS[grade] || ARITHMETIC_GRADE_PRESETS[3];
}

function printPreviewIframe(iframe) {
  if (!iframe || !iframe.contentWindow || typeof iframe.contentWindow.print !== "function") {
    return false;
  }
  try {
    iframe.contentWindow.focus?.();
    iframe.contentWindow.print();
    return true;
  } catch {
    return false;
  }
}

function createInfoBanner(className) {
  return el("div", { className: `${className} is-hidden` });
}

/**
 * Mount the A4 Paper Builder & Print Preview view.
 * @param {HTMLElement} container
 * @param {Record<string, any>} appState
 * @param {Record<string, any>} [options]
 * @returns {() => void} cleanup callback
 */
export function mountPaperView(container, appState, options = {}) {
  clearChildren(container);

  const initialMode = PAPER_MODES.some((m) => m.id === options.mode)
    ? options.mode
    : "subject";
  const initialNumericGrade = Number(appState?.config?.grade) || 3;
  const initialTerm = Number(appState?.config?.term || 1);
  const initialPreset = getArithmeticPreset(initialNumericGrade, initialTerm);

  const parsedOptionGrade =
    options.grade !== undefined &&
    options.grade !== null &&
    options.grade !== "" &&
    options.grade !== "all"
      ? Number(options.grade)
      : null;

  const state = {
    mode: initialMode,
    lastNumericGrade: parsedOptionGrade || initialNumericGrade,
    term: options.term !== undefined ? Number(options.term) : initialTerm,
    grade:
      initialMode === "wrong_book"
        ? parsedOptionGrade ?? "all"
        : parsedOptionGrade || initialNumericGrade,
    subject: options.subject || appState?.config?.subject || "all",
    difficulty: appState?.config?.difficulty || "mixed",
    olympiad_ratio: appState?.config?.olympiad_ratio ?? 0.2,
    countByMode: {
      subject: 20,
      textbook: 20,
      arithmetic: 30,
      wrong_book: clampCount(options.count ?? 30, "wrong_book"),
    },
    columnsByMode: {
      subject: 1,
      textbook: 1,
      arithmetic: initialPreset.presentation === "horizontal" ? 3 : 2,
      wrong_book: 1,
    },
    operations: [...initialPreset.operations],
    number_range: initialPreset.number_range,
    carry_borrow_mode: "any",
    with_remainder: initialPreset.with_remainder,
    presentation: initialPreset.presentation,
    title: "",
    include_answers: true,
    include_explanations: true,
    show_pinyin: isPinyinEnabled(),
    hasManualPinyinChoice: false,
    wrong_ids: Array.isArray(options.wrong_ids) ? [...options.wrong_ids] : null,
    currentPaper: null,
    defaultPaperTitle: "",
    previewHtml: "",
    pdfAvailable: true,
    questionCount: 0,
    isGenerating: false,
    isDownloading: false,
  };

  let requestSeq = 0;
  let titleDebounceTimer = null;
  let disposed = false;
  let previewContentHeight = A4_PREVIEW_NATURAL_HEIGHT;
  let activeFullscreenModal = null;

  const modeTabsRow = el("div", { className: "paper-mode-tabs", role: "tablist" });
  const modeDescText = el("p", { className: "paper-mode-desc" });
  const headerCard = el("section", { className: "card paper-header-card" }, [
    el("div", { className: "paper-header-top" }, [
      el("div", {}, [
        el("h2", { className: "paper-view-title", text: "📄 A4 组卷与打印中心" }),
        modeDescText,
      ]),
    ]),
    modeTabsRow,
  ]);

  const configDynamicWrap = el("div", { className: "paper-config-dynamic" });
  const layoutDynamicWrap = el("div", { className: "paper-layout-dynamic" });

  const titleInput = el("input", {
    type: "text",
    className: "text-input paper-title-input",
    placeholder: "留空则按年级与模式自动命名（如：三年级数学综合练习卷）",
    maxlength: 80,
    value: state.title,
    "aria-label": "自定义试卷标题",
  });

  const includeAnswersCheck = el("input", {
    type: "checkbox",
    checked: state.include_answers,
  });
  const includeExplanationsCheck = el("input", {
    type: "checkbox",
    checked: state.include_explanations,
  });
  const showPinyinCheck = el("input", {
    type: "checkbox",
    checked: state.show_pinyin,
  });

  const generateBtn = el("button", {
    type: "button",
    className: "btn btn-primary btn-lg paper-generate-btn",
    text: "✨ 生成新试卷",
  });

  const configErrorBox = createInfoBanner("feedback-box feedback-warn");

  const configCard = el("aside", { className: "card paper-config-card" }, [
    configDynamicWrap,
    el("div", { className: "paper-divider" }),
    layoutDynamicWrap,
    el("div", { className: "config-block" }, [
      el("label", { className: "config-title", text: "自定义试卷标题（可选）" }, []),
      titleInput,
    ]),
    el("div", { className: "paper-checkbox-row" }, [
      el("label", { className: "paper-check-label" }, [
        includeAnswersCheck,
        el("span", { text: "末页附带参考答案" }),
      ]),
      el("label", { className: "paper-check-label" }, [
        includeExplanationsCheck,
        el("span", { text: "附带逐题思路解析" }),
      ]),
      el("label", { className: "paper-check-label" }, [
        showPinyinCheck,
        el("span", { text: "为试卷与答案加注拼音（自动跳过考拼音题目）" }),
      ]),
    ]),
    configErrorBox,
    el("div", { className: "paper-generate-wrap" }, [generateBtn]),
  ]);

  const previewMetaPill = el("span", {
    className: "pill pill-mode",
    text: "尚未生成试卷",
  });
  const fullscreenPreviewBtn = el("button", {
    type: "button",
    className: "btn btn-ghost",
    disabled: true,
    text: "🔍 全屏查看",
  });
  const downloadPdfBtn = el("button", {
    type: "button",
    className: "btn btn-secondary",
    disabled: true,
    text: "⬇️ 导出 PDF",
  });
  const printBtn = el("button", {
    type: "button",
    className: "btn btn-ghost",
    disabled: true,
    text: "🖨️ 浏览器打印",
  });

  const previewWarningBox = createInfoBanner("paper-notice paper-notice-warn");
  const previewFallbackBox = createInfoBanner("paper-notice paper-notice-info");
  const previewErrorBox = createInfoBanner("feedback-box feedback-warn");

  const emptyPreviewCard = el("div", { className: "paper-empty-preview" }, [
    el("p", { className: "empty-emoji", text: "📄" }),
    el("h3", { text: "选择左侧条件，点击「生成新试卷」" }),
    el("p", {
      className: "empty-sub",
      text: "支持即时 A4 排版预览、分栏调整、参考答案开关，以及一键下载高清 PDF 或直接打印。",
    }),
  ]);

  // Set sandbox without allow-scripts; srcdoc is assigned safely via property below (never via el()).
  const previewIframe = el("iframe", {
    className: "paper-preview-iframe is-hidden",
    title: "A4 试卷排版预览",
    sandbox: "allow-same-origin allow-modals",
  });

  const previewViewport = el("div", { className: "paper-preview-viewport is-hidden" }, [
    previewIframe,
  ]);

  const previewStage = el("div", { className: "paper-preview-stage" }, [
    emptyPreviewCard,
    previewViewport,
  ]);

  const previewCard = el("section", { className: "card paper-preview-card" }, [
    el("div", { className: "paper-preview-toolbar" }, [
      previewMetaPill,
      el("div", { className: "paper-toolbar-actions" }, [
        fullscreenPreviewBtn,
        downloadPdfBtn,
        printBtn,
      ]),
    ]),
    previewWarningBox,
    previewFallbackBox,
    previewErrorBox,
    previewStage,
  ]);

  const root = el("div", { className: "paper-view-wrap" }, [
    headerCard,
    el("div", { className: "paper-workspace" }, [configCard, previewCard]),
  ]);
  container.appendChild(root);

  function measurePreviewIframeHeight() {
    try {
      const doc = previewIframe.contentDocument;
      if (!doc) return A4_PREVIEW_NATURAL_HEIGHT;
      const docHeight = doc.documentElement?.scrollHeight || 0;
      const bodyHeight = doc.body?.scrollHeight || 0;
      return Math.max(A4_PREVIEW_NATURAL_HEIGHT, docHeight, bodyHeight);
    } catch {
      return A4_PREVIEW_NATURAL_HEIGHT;
    }
  }

  function updatePreviewScale() {
    if (disposed || !root.isConnected || previewViewport.classList.contains("is-hidden")) {
      return;
    }
    const stageWidth = previewStage.clientWidth;
    if (!stageWidth) return;
    const availableWidth = Math.max(120, stageWidth - 24);
    const naturalHeight = Math.max(A4_PREVIEW_NATURAL_HEIGHT, previewContentHeight);
    const { scale, width, height } = computeA4PreviewLayout(
      availableWidth,
      A4_PREVIEW_NATURAL_WIDTH,
      naturalHeight,
    );
    previewViewport.style.width = `${width}px`;
    previewViewport.style.height = `${height}px`;
    previewIframe.style.width = `${A4_PREVIEW_NATURAL_WIDTH}px`;
    previewIframe.style.height = `${naturalHeight}px`;
    previewIframe.style.transformOrigin = "top left";
    previewIframe.style.transform = `scale(${scale})`;
  }

  previewIframe.addEventListener("load", () => {
    if (disposed || !root.isConnected) return;
    previewContentHeight = measurePreviewIframeHeight();
    updatePreviewScale();
  });

  const resizeObserver =
    typeof ResizeObserver === "function"
      ? new ResizeObserver(() => updatePreviewScale())
      : null;
  if (resizeObserver) {
    resizeObserver.observe(previewStage);
  }
  window.addEventListener("resize", updatePreviewScale);

  function getActiveCount() {
    return state.countByMode[state.mode] ?? 20;
  }

  function setActiveCount(nextVal) {
    state.countByMode[state.mode] = clampCount(nextVal, state.mode);
  }

  function getActiveColumns() {
    return state.columnsByMode[state.mode] ?? 1;
  }

  function setActiveColumns(cols) {
    state.columnsByMode[state.mode] = cols;
  }

  function syncToolbarState() {
    const hasPaper = Boolean(state.currentPaper && state.previewHtml);
    const pdfUnavailable = !state.pdfAvailable;
    generateBtn.disabled = state.isGenerating;
    generateBtn.textContent = state.isGenerating ? "⏳ 正在组卷排版..." : "✨ 生成新试卷";

    fullscreenPreviewBtn.disabled = !hasPaper || state.isGenerating;
    downloadPdfBtn.classList.toggle("is-hidden", !hasPaper || pdfUnavailable);
    downloadPdfBtn.disabled = !hasPaper || state.isGenerating || state.isDownloading || pdfUnavailable;
    downloadPdfBtn.textContent = state.isDownloading ? "⏳ 正在生成 PDF..." : "⬇️ 导出 PDF";

    printBtn.disabled = !hasPaper || state.isGenerating;
    printBtn.textContent = pdfUnavailable ? "🖨️ 打印 / 另存为 PDF" : "🖨️ 浏览器打印";
    printBtn.className = pdfUnavailable ? "btn btn-secondary" : "btn btn-ghost";

    if (hasPaper) {
      previewMetaPill.textContent = `已生成 ${state.questionCount} 题 · A4 预览就绪`;
    } else {
      previewMetaPill.textContent = "尚未生成试卷";
    }
  }

  function applyPreviewResponse(data) {
    state.currentPaper = data.paper;
    if (!state.title.trim()) {
      state.defaultPaperTitle = data.paper?.title || state.defaultPaperTitle;
    } else if (!state.defaultPaperTitle) {
      state.defaultPaperTitle = buildDefaultPaperTitle({
        mode: state.mode,
        grade: state.grade,
        term: state.term,
        subject: state.subject,
        presentation: state.presentation,
      });
    }
    state.previewHtml = data.preview_html || "";
    state.pdfAvailable = data.pdf_available !== false;
    state.questionCount = Number(data.question_count ?? 0);

    emptyPreviewCard.classList.add("is-hidden");
    previewViewport.classList.remove("is-hidden");
    previewIframe.classList.remove("is-hidden");
    previewContentHeight = A4_PREVIEW_NATURAL_HEIGHT;
    previewIframe.srcdoc = state.previewHtml;
    updatePreviewScale();
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => updatePreviewScale());
    }

    const warnings = Array.isArray(data.paper?.warnings) ? data.paper.warnings : [];
    setBannerMessage(previewWarningBox, warnings.join("；"));

    if (!state.pdfAvailable) {
      setBannerMessage(
        previewFallbackBox,
        "💡 当前环境不支持直接导出 PDF，请直接使用右上角「🖨️ 打印 / 另存为 PDF」并在系统打印窗口中选择「另存为 PDF」，或点「🔍 全屏查看」阅读。",
      );
    } else {
      setBannerMessage(previewFallbackBox, "");
    }
    syncToolbarState();
  }

  async function requestNewPaper() {
    if (disposed) return;
    if (state.mode === "arithmetic" && state.operations.length === 0) {
      setBannerMessage(configErrorBox, "请至少选择 1 种口算运算类型。");
      return;
    }

    const token = ++requestSeq;
    state.isGenerating = true;
    setBannerMessage(configErrorBox, "");
    setBannerMessage(previewErrorBox, "");
    syncToolbarState();

    try {
      const payload = buildPaperPayload({
        mode: state.mode,
        grade: state.grade,
        term: state.mode === "wrong_book" ? 0 : state.term,
        subject: state.subject,
        difficulty: state.difficulty,
        olympiad_ratio: state.olympiad_ratio,
        count: getActiveCount(),
        columns: getActiveColumns(),
        operations: state.operations,
        number_range: state.number_range,
        carry_borrow_mode: state.carry_borrow_mode,
        presentation: state.presentation,
        with_remainder: state.with_remainder,
        title: state.title,
        include_answers: state.include_answers,
        include_explanations: state.include_explanations,
        show_pinyin: state.show_pinyin,
        wrong_ids: state.mode === "wrong_book" ? state.wrong_ids : null,
      });

      const data = await generatePaper(payload);
      if (disposed || !root.isConnected || token !== requestSeq) return;
      const fallbackDefaultTitle = buildDefaultPaperTitle({
        mode: state.mode,
        grade: state.grade,
        term: state.mode === "wrong_book" ? 0 : state.term,
        subject: state.subject,
        presentation: state.presentation,
      });
      state.defaultPaperTitle = !state.title.trim()
        ? (data.paper?.title || fallbackDefaultTitle)
        : fallbackDefaultTitle;
      applyPreviewResponse(data);
    } catch (err) {
      if (disposed || !root.isConnected || token !== requestSeq) return;
      setBannerMessage(configErrorBox, err.message || "组卷失败，请稍后重试。");
    } finally {
      if (!disposed && root.isConnected && token === requestSeq) {
        state.isGenerating = false;
        syncToolbarState();
      }
    }
  }

  async function refreshExistingPaper() {
    if (disposed || !state.currentPaper) return false;
    const token = ++requestSeq;
    state.isGenerating = true;
    setBannerMessage(previewErrorBox, "");
    syncToolbarState();

    try {
      const data = await generatePaper({ paper: state.currentPaper });
      if (disposed || !root.isConnected || token !== requestSeq) return false;
      applyPreviewResponse(data);
      return true;
    } catch (err) {
      if (disposed || !root.isConnected || token !== requestSeq) return false;
      setBannerMessage(previewErrorBox, err.message || "刷新试卷预览失败，请重试。");
      return false;
    } finally {
      if (!disposed && root.isConnected && token === requestSeq) {
        state.isGenerating = false;
        syncToolbarState();
      }
    }
  }

  function applyColumnsUpdate(cols) {
    setActiveColumns(cols);
    renderLayoutControls();
    if (!state.currentPaper) return;
    state.currentPaper.columns = cols;
    if (Array.isArray(state.currentPaper.sections)) {
      for (const sec of state.currentPaper.sections) {
        sec.columns = cols;
      }
    }
    refreshExistingPaper();
  }

  function applyPresentationUpdate(pres) {
    state.presentation = pres;
    if (!state.currentPaper || state.currentPaper.mode !== "arithmetic") {
      renderAllControls();
      return;
    }
    const updatedDefaultTitle = syncArithmeticPresentationPaper(
      state.currentPaper,
      pres,
      state.title,
    );
    state.defaultPaperTitle = updatedDefaultTitle;
    renderAllControls();
    refreshExistingPaper();
  }

  function syncTitleIntoCurrentPaper() {
    if (!state.currentPaper) return false;
    const desired = state.title.trim() || state.defaultPaperTitle || state.currentPaper.title;
    if (desired && desired !== state.currentPaper.title) {
      state.currentPaper.title = desired;
      return true;
    }
    return false;
  }

  function renderModeTabs() {
    clearChildren(modeTabsRow);
    const activeMeta = PAPER_MODES.find((m) => m.id === state.mode) || PAPER_MODES[0];
    modeDescText.textContent = activeMeta.desc;

    for (const modeInfo of PAPER_MODES) {
      const isSelected = state.mode === modeInfo.id;
      modeTabsRow.appendChild(
        el("button", {
          type: "button",
          role: "tab",
          "aria-selected": isSelected ? "true" : "false",
          className: isSelected ? "paper-mode-tab is-active" : "paper-mode-tab",
          text: `${modeInfo.icon} ${modeInfo.label}`,
          onclick: () => {
            if (state.mode === modeInfo.id) return;
            state.mode = modeInfo.id;
            if (state.mode === "wrong_book") {
              if (state.grade !== "all") {
                state.lastNumericGrade = Number(state.grade) || 3;
              }
            } else if (state.grade === "all") {
              state.grade = state.lastNumericGrade || 3;
            }
            if (state.mode !== "wrong_book") {
              state.wrong_ids = null;
            }
            setBannerMessage(configErrorBox, "");
            renderAllControls();
          },
        }),
      );
    }
  }

  function renderGradeBlock(parent) {
    if (state.mode === "wrong_book") {
      const grades = appState?.meta?.grades || [1, 2, 3, 4, 5, 6];
      const items = ["all", ...grades];
      const grid = el("div", { className: "chip-grid chip-grid-4" });
      for (const g of items) {
        const isSelected = String(state.grade) === String(g);
        grid.appendChild(
          el("button", {
            type: "button",
            className: isSelected ? "select-chip select-chip-sm is-selected" : "select-chip select-chip-sm",
            text: g === "all" ? "全部年级" : `${g} 年级`,
            onclick: () => {
              state.grade = g;
              state.wrong_ids = null;
              if (g !== "all") {
                state.lastNumericGrade = Number(g);
              }
              renderAllControls();
            },
          }),
        );
      }
      parent.appendChild(
        el("div", { className: "config-block" }, [
          el("h3", { className: "config-title", text: "1. 选择年级" }),
          grid,
        ]),
      );
      return;
    }

    const grid = el("div", { className: "chip-grid chip-grid-grade-terms" });
    for (const item of GRADE_TERM_OPTIONS) {
      const isSelected =
        Number(state.grade) === item.grade && Number(state.term || 1) === item.term;
      grid.appendChild(
        el("button", {
          type: "button",
          className: isSelected ? "select-chip select-chip-sm is-selected" : "select-chip select-chip-sm",
          text: item.label,
          onclick: () => {
            state.grade = item.grade;
            state.term = item.term;
            state.lastNumericGrade = item.grade;
            if (state.mode === "arithmetic") {
              const preset = getArithmeticPreset(item.grade, item.term);
              state.operations = [...preset.operations];
              state.number_range = preset.number_range;
              state.presentation = preset.presentation;
              state.with_remainder = preset.with_remainder;
              setActiveColumns(preset.presentation === "horizontal" ? 3 : 2);
            }
            renderAllControls();
          },
        }),
      );
    }

    parent.appendChild(
      el("div", { className: "config-block" }, [
        el("h3", { className: "config-title", text: "1. 选择年级学期" }),
        grid,
      ]),
    );
  }

  function renderSubjectBlock(parent) {
    if (state.mode === "arithmetic") {
      parent.appendChild(
        el("div", { className: "config-block" }, [
          el("h3", { className: "config-title", text: "2. 练习学科" }),
          el("p", {
            className: "paper-locked-note",
            text: "🔢 口算计算专练固定为「数学」学科，由算法引擎实时随机生成不重复算式。",
          }),
        ]),
      );
      return;
    }

    const subjects = ["all", ...(appState?.meta?.subjects || ["chinese", "math", "english", "science", "morality"])];
    const grid = el("div", { className: "chip-grid chip-grid-3 paper-subject-grid" });
    for (const subj of subjects) {
      const label =
        state.mode === "wrong_book" && subj === "all"
          ? "全部学科"
          : `${getSubjectIcon(subj)} ${getSubjectLabel(subj)}`;
      grid.appendChild(
        el("button", {
          type: "button",
          className:
            state.subject === subj
              ? "select-chip select-chip-sm is-selected"
              : "select-chip select-chip-sm",
          text: label,
          onclick: () => {
            state.subject = subj;
            if (state.mode === "wrong_book") {
              state.wrong_ids = null;
            }
            renderAllControls();
          },
        }),
      );
    }
    parent.appendChild(
      el("div", { className: "config-block" }, [
        el("h3", { className: "config-title", text: "2. 选择学科" }),
        grid,
      ]),
    );
  }

  function renderSubjectOrTextbookOptions(parent) {
    if (state.mode === "textbook") {
      parent.appendChild(
        el("div", { className: "config-block" }, [
          el("h3", { className: "config-title", text: "3. 教材巩固锁定策略" }),
          el("div", { className: "paper-locked-note" }, [
            el("strong", { text: "📖 人教版课本巩固模式：" }),
            el("span", { text: "已自动锁定「基础巩固」难度与「0% 奥数比例」，确保题题紧扣课内基础。" }),
          ]),
        ]),
      );
      return;
    }

    if (state.mode !== "subject") return;

    const diffGrid = el("div", { className: "chip-grid chip-grid-3" });
    for (const d of DIFFICULTY_OPTIONS) {
      diffGrid.appendChild(
        el("button", {
          type: "button",
          className:
            state.difficulty === d.value
              ? "select-chip select-chip-sm is-selected"
              : "select-chip select-chip-sm",
          text: d.label,
          onclick: () => {
            state.difficulty = d.value;
            renderAllControls();
          },
        }),
      );
    }

    const olympiadEnabled = state.subject === "math" || state.subject === "all";
    const olyGrid = el("div", { className: "chip-grid chip-grid-4" });
    for (const opt of OLYMPIAD_RATIO_OPTIONS) {
      const isSelected = olympiadEnabled && state.olympiad_ratio === opt.value;
      olyGrid.appendChild(
        el("button", {
          type: "button",
          disabled: !olympiadEnabled,
          className: isSelected ? "select-chip select-chip-sm is-selected" : "select-chip select-chip-sm",
          text: opt.label,
          onclick: () => {
            state.olympiad_ratio = opt.value;
            renderAllControls();
          },
        }),
      );
    }

    parent.appendChild(
      el("div", { className: "config-block" }, [
        el("h3", { className: "config-title", text: "3. 难度与奥数比例" }),
        diffGrid,
        olyGrid,
        !olympiadEnabled
          ? el("p", {
              className: "olympiad-topics-note",
              text: "💡 选择「数学」或「全科综合」后可加入奥数拓展题。",
            })
          : null,
      ]),
    );
  }

  function renderArithmeticOptions(parent) {
    if (state.mode !== "arithmetic") return;

    const opsWrap = el("div", { className: "paper-ops-grid" });
    for (const op of ARITHMETIC_OPERATIONS) {
      const isChecked = state.operations.includes(op.value);
      const checkbox = el("input", {
        type: "checkbox",
        checked: isChecked,
        onchange: () => {
          if (checkbox.checked) {
            if (!state.operations.includes(op.value)) {
              state.operations = [...state.operations, op.value];
            }
          } else {
            if (state.operations.length <= 1) {
              checkbox.checked = true;
              setBannerMessage(configErrorBox, "请至少保留 1 种口算运算类型。");
              return;
            }
            state.operations = state.operations.filter((item) => item !== op.value);
          }
          setBannerMessage(configErrorBox, "");
          renderAllControls();
        },
      });
      opsWrap.appendChild(
        el("label", { className: isChecked ? "paper-op-chip is-selected" : "paper-op-chip" }, [
          checkbox,
          el("span", { text: op.label }),
        ]),
      );
    }

    const rangeGrid = el("div", { className: "chip-grid chip-grid-3" });
    for (const nr of NUMBER_RANGE_OPTIONS) {
      rangeGrid.appendChild(
        el("button", {
          type: "button",
          className:
            state.number_range === nr
              ? "select-chip select-chip-sm is-selected"
              : "select-chip select-chip-sm",
          text: `${nr} 以内`,
          onclick: () => {
            state.number_range = nr;
            renderAllControls();
          },
        }),
      );
    }

    const carryGrid = el("div", { className: "chip-grid chip-grid-3" });
    for (const cm of CARRY_MODES) {
      carryGrid.appendChild(
        el("button", {
          type: "button",
          className:
            state.carry_borrow_mode === cm.value
              ? "select-chip select-chip-sm is-selected"
              : "select-chip select-chip-sm",
          text: cm.label,
          onclick: () => {
            state.carry_borrow_mode = cm.value;
            renderAllControls();
          },
        }),
      );
    }

    const remainderCheck = el("input", {
      type: "checkbox",
      checked: state.with_remainder,
      onchange: () => {
        state.with_remainder = Boolean(remainderCheck.checked);
      },
    });

    const presGrid = el("div", { className: "chip-grid chip-grid-3" });
    for (const p of PRESENTATION_OPTIONS) {
      presGrid.appendChild(
        el("button", {
          type: "button",
          className:
            state.presentation === p.value
              ? "select-chip select-chip-sm is-selected"
              : "select-chip select-chip-sm",
          text: p.label,
          onclick: () => {
            applyPresentationUpdate(p.value);
          },
        }),
      );
    }

    parent.appendChild(
      el("div", { className: "config-block" }, [
        el("h3", { className: "config-title", text: "3. 运算题型与算式规则" }),
        opsWrap,
        el("p", { className: "paper-sub-label", text: "数值范围" }),
        rangeGrid,
        el("p", { className: "paper-sub-label", text: "进退位要求" }),
        carryGrid,
        el("label", { className: "paper-check-label paper-remainder-check" }, [
          remainderCheck,
          el("span", { text: "除法允许带余数（如 17 ÷ 5 = 3 …… 2）" }),
        ]),
        el("p", { className: "paper-sub-label", text: "算式版式（竖式与脱式自动预留作答空间）" }),
        presGrid,
      ]),
    );
  }

  function renderCountBlock(parent) {
    const maxCount = state.mode === "arithmetic" || state.mode === "wrong_book" ? 100 : 60;
    const activeCount = getActiveCount();
    const presets = COUNT_PRESETS_BY_MODE[state.mode] || [10, 20, 30];

    const countChips = el("div", { className: "chip-grid chip-grid-3" });
    for (const cnt of presets) {
      countChips.appendChild(
        el("button", {
          type: "button",
          className:
            activeCount === cnt
              ? "select-chip select-chip-sm is-selected"
              : "select-chip select-chip-sm",
          text: `${cnt} 题`,
          onclick: () => {
            setActiveCount(cnt);
            renderAllControls();
          },
        }),
      );
    }

    const customInput = el("input", {
      type: "number",
      className: "number-input paper-count-input",
      min: 1,
      max: maxCount,
      value: activeCount,
      "aria-label": "自定义题量",
      onchange: () => {
        setActiveCount(customInput.value);
        customInput.value = String(getActiveCount());
        renderAllControls();
      },
    });

    const titleText =
      state.mode === "wrong_book"
        ? `3. 最多导出题数（1–${maxCount} 题）`
        : `4. 组卷题量（1–${maxCount} 题）`;

    parent.appendChild(
      el("div", { className: "config-block" }, [
        el("h3", { className: "config-title", text: titleText }),
        countChips,
        el("label", { className: "paper-inline-field" }, [
          el("span", { text: "精确题量：" }),
          customInput,
          el("span", { className: "paper-field-unit", text: `题（上限 ${maxCount}）` }),
        ]),
      ]),
    );
  }

  function renderLayoutControls() {
    clearChildren(layoutDynamicWrap);
    const activeCols = getActiveColumns();
    const colGrid = el("div", { className: "chip-grid chip-grid-4" });
    for (const col of [1, 2, 3, 4]) {
      colGrid.appendChild(
        el("button", {
          type: "button",
          className:
            activeCols === col
              ? "select-chip select-chip-sm is-selected"
              : "select-chip select-chip-sm",
          text: `${col} 栏`,
          onclick: () => applyColumnsUpdate(col),
        }),
      );
    }

    includeExplanationsCheck.disabled = !state.include_answers;

    layoutDynamicWrap.appendChild(
      el("div", { className: "config-block" }, [
        el("h3", { className: "config-title", text: "A4 版面分栏" }),
        colGrid,
      ]),
    );
  }

  function renderAllControls() {
    renderModeTabs();
    clearChildren(configDynamicWrap);
    renderGradeBlock(configDynamicWrap);
    renderSubjectBlock(configDynamicWrap);
    renderSubjectOrTextbookOptions(configDynamicWrap);
    renderArithmeticOptions(configDynamicWrap);
    renderCountBlock(configDynamicWrap);
    renderLayoutControls();
    syncToolbarState();
  }

  titleInput.addEventListener("input", () => {
    state.title = titleInput.value;
    if (!state.currentPaper) return;
    if (titleDebounceTimer) {
      clearTimeout(titleDebounceTimer);
    }
    titleDebounceTimer = setTimeout(() => {
      titleDebounceTimer = null;
      if (syncTitleIntoCurrentPaper()) {
        refreshExistingPaper();
      }
    }, 350);
  });

  titleInput.addEventListener("change", () => {
    if (titleDebounceTimer) {
      clearTimeout(titleDebounceTimer);
      titleDebounceTimer = null;
    }
    state.title = titleInput.value;
    if (syncTitleIntoCurrentPaper()) {
      refreshExistingPaper();
    }
  });

  includeAnswersCheck.addEventListener("change", () => {
    state.include_answers = Boolean(includeAnswersCheck.checked);
    includeExplanationsCheck.disabled = !state.include_answers;
    if (state.currentPaper) {
      state.currentPaper.include_answers = state.include_answers;
      refreshExistingPaper();
    }
  });

  includeExplanationsCheck.addEventListener("change", () => {
    state.include_explanations = Boolean(includeExplanationsCheck.checked);
    if (state.currentPaper) {
      state.currentPaper.include_explanations = state.include_explanations;
      refreshExistingPaper();
    }
  });

  showPinyinCheck.addEventListener("change", () => {
    state.show_pinyin = Boolean(showPinyinCheck.checked);
    state.hasManualPinyinChoice = true;
    if (state.currentPaper) {
      state.currentPaper.show_pinyin = state.show_pinyin;
      refreshExistingPaper();
    }
  });

  const unsubscribePinyin = subscribePinyinChange((enabled) => {
    if (disposed || !root.isConnected || state.hasManualPinyinChoice) return;
    state.show_pinyin = Boolean(enabled);
    showPinyinCheck.checked = state.show_pinyin;
    if (state.currentPaper) {
      state.currentPaper.show_pinyin = state.show_pinyin;
      refreshExistingPaper();
    }
  });

  generateBtn.addEventListener("click", requestNewPaper);

  downloadPdfBtn.addEventListener("click", async () => {
    if (!state.currentPaper || state.isDownloading) return;
    if (titleDebounceTimer) {
      clearTimeout(titleDebounceTimer);
      titleDebounceTimer = null;
    }
    if (syncTitleIntoCurrentPaper()) {
      const ok = await refreshExistingPaper();
      if (!ok || disposed || !root.isConnected || !state.currentPaper) return;
    }

    state.isDownloading = true;
    setBannerMessage(previewErrorBox, "");
    syncToolbarState();

    try {
      const { blob, filename } = await downloadPaperPdf(state.currentPaper);
      if (disposed || !root.isConnected) return;
      triggerBrowserDownload(blob, filename);
    } catch (err) {
      if (disposed || !root.isConnected) return;
      if (err && err.code === "PDF_BROWSER_UNAVAILABLE") {
        if (isWeChatBrowser()) {
          setBannerMessage(
            previewFallbackBox,
            "📱 检测到当前正在微信内置浏览器中打开：微信不支持直接打印或另存 PDF。请点击右上角「···」选择「在默认浏览器中打开」（如 Safari / Chrome）后再导出！",
          );
        } else {
          const opened = printPreviewIframe(previewIframe);
          setBannerMessage(
            previewFallbackBox,
            opened
              ? "未检测到本机 Edge 或 Chrome 浏览器，已自动为您打开浏览器打印窗口：请在打印机选项中选择「另存为 PDF」保存。"
              : "未检测到本机 Edge 或 Chrome 浏览器，且未能自动打开打印窗口；请先点击右侧「🖨️ 浏览器打印」并选择「另存为 PDF」保存。",
          );
        }
      } else {
        setBannerMessage(previewErrorBox, err?.message || "导出 PDF 失败，请稍后重试。");
      }
    } finally {
      if (!disposed && root.isConnected) {
        state.isDownloading = false;
        syncToolbarState();
      }
    }
  });

  function closeFullscreenPreview() {
    if (activeFullscreenModal) {
      activeFullscreenModal.remove();
      activeFullscreenModal = null;
    }
  }

  function openFullscreenPreview() {
    if (!state.previewHtml) return;
    closeFullscreenPreview();

    let mobileReflow = typeof window !== "undefined" ? window.innerWidth <= 860 : false;
    const modalIframe = el("iframe", {
      className: "paper-fullscreen-iframe",
      title: "试卷与答案全屏阅读",
      sandbox: "allow-same-origin allow-modals",
    });

    function syncModalReflowCss() {
      try {
        const doc = modalIframe.contentDocument;
        if (!doc || !doc.head) return;
        const existing = doc.getElementById("mobile-reflow-style");
        if (mobileReflow) {
          if (!existing) {
            const styleEl = doc.createElement("style");
            styleEl.id = "mobile-reflow-style";
            styleEl.textContent = [
              "@media screen {",
              "  body { padding: 8px !important; font-size: 14px !important; background: #ffffff !important; }",
              "  .paper-sheet { width: 100% !important; min-height: auto !important; padding: 14px 12px !important; box-shadow: none !important; box-sizing: border-box !important; }",
              "  .section-grid.cols-3, .section-grid.cols-4 { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }",
              "}",
            ].join("\n");
            doc.head.appendChild(styleEl);
          }
        } else if (existing) {
          existing.remove();
        }
      } catch {
        // Ignore cross-origin/frame errors cleanly.
      }
    }

    const modeToggleBtn = el("button", {
      type: "button",
      className: "btn btn-ghost btn-sm",
      text: mobileReflow ? "📄 切换 A4 原宽" : "📱 适应手机阅读",
      onclick: () => {
        mobileReflow = !mobileReflow;
        modeToggleBtn.textContent = mobileReflow ? "📄 切换 A4 原宽" : "📱 适应手机阅读";
        modalIframe.classList.toggle("is-a4-width", !mobileReflow);
        syncModalReflowCss();
      },
    });
    if (!mobileReflow) {
      modalIframe.classList.add("is-a4-width");
    }

    modalIframe.addEventListener("load", syncModalReflowCss);
    modalIframe.srcdoc = state.previewHtml;

    const modal = el("div", { className: "paper-fullscreen-modal", role: "dialog", "aria-modal": "true" }, [
      el("div", { className: "paper-fullscreen-bar" }, [
        el("strong", { className: "paper-fullscreen-title", text: "📄 试卷与答案全屏阅读" }),
        el("div", { className: "paper-fullscreen-actions" }, [
          modeToggleBtn,
          el("button", {
            type: "button",
            className: "btn btn-primary btn-sm",
            text: "✕ 关闭",
            onclick: closeFullscreenPreview,
          }),
        ]),
      ]),
      el("div", { className: "paper-fullscreen-body" }, [modalIframe]),
    ]);

    document.body.appendChild(modal);
    activeFullscreenModal = modal;
  }

  fullscreenPreviewBtn.addEventListener("click", openFullscreenPreview);

  printBtn.addEventListener("click", () => {
    if (!state.previewHtml) return;
    if (isWeChatBrowser()) {
      setBannerMessage(
        previewFallbackBox,
        "📱 检测到当前正在微信内打开：微信内置浏览器通常屏蔽打印窗口，请点右上角「···」选择「在默认浏览器中打开」后再打印或另存 PDF！",
      );
      return;
    }
    const ok = printPreviewIframe(previewIframe);
    if (!ok) {
      setBannerMessage(previewErrorBox, "当前预览尚未就绪，请先重新生成试卷再尝试打印。");
    }
  });

  renderAllControls();

  if (options.autoGenerate) {
    requestNewPaper();
  }

  return () => {
    disposed = true;
    requestSeq += 1;
    closeFullscreenPreview();
    unsubscribePinyin();
    if (resizeObserver) {
      resizeObserver.disconnect();
    }
    window.removeEventListener("resize", updatePreviewScale);
    if (titleDebounceTimer) {
      clearTimeout(titleDebounceTimer);
      titleDebounceTimer = null;
    }
  };
}
