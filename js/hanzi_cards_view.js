import {
  playCorrectSound,
  playToggleSound,
  showFloatingStar,
} from "./feedback.js?v=f875a54271";
import {
  DICTATION_WORDS,
  HANZI_CONFUSABLES,
  HANZI_POLYPHONES,
  HANZI_STROKE_CARDS,
} from "./hanzi_cards_engine.js?v=f875a54271";
import {
  buildPlaygroundHeader,
  createRubyBinder,
  loadPlaygroundStats,
  toggleReviewWord,
} from "./playground_shared.js?v=f875a54271";
import { isSpeechSupported, speakText } from "./tts_helper.js?v=f875a54271";
import { clearChildren, el } from "./utils.js?v=f875a54271";

const TABS = [
  { key: "poly", label: "🔊 多音字宝库" },
  { key: "confuse", label: "🔍 形近字辨析" },
  { key: "stroke", label: "✏️ 易错笔顺" },
  { key: "dictation", label: "🎧 报听写小助手" },
];

export function mountHanziCardsView(container, { onBackHome } = {}) {
  clearChildren(container);

  let activeTab = "poly";
  let dictLangFilter = "all";
  let dictGradeFilter = "all";
  let onlyReview = false;
  let dictIdx = 0;
  let dictRevealed = false;
  let dictCountDone = 0;

  const root = el("div", { className: "playground-layout hanzi-layout" });
  const ruby = createRubyBinder(root);
  const headerCtrl = buildPlaygroundHeader({
    title: "✏️ 识字百宝箱 · 笔顺与报听写",
    winsBadgeText: isSpeechSupported() ? "🗣️ 语音就绪" : "📖 卡片模式",
    onBackHome,
  });

  if (typeof document !== "undefined" && document.body?.classList) {
    document.body.classList.add("is-quiz-mode");
  }

  const tabsBar = el("div", { className: "playground-pill-bar" });
  const stageCard = el("section", { className: "card cr-stage-card" });
  root.append(headerCtrl.header, tabsBar, stageCard);
  container.appendChild(root);

  function renderTabs() {
    clearChildren(tabsBar);
    TABS.forEach((t) => {
      tabsBar.appendChild(
        el("button", {
          type: "button",
          className: activeTab === t.key ? "select-chip is-selected" : "select-chip",
          text: t.label,
          onclick: () => {
            if (activeTab !== t.key) {
              activeTab = t.key;
              playToggleSound(true);
              renderAll();
            }
          },
        }),
      );
    });
  }

  function renderPolyphones() {
    const grid = el("div", { className: "hanzi-cards-grid" });
    HANZI_POLYPHONES.forEach((item) => {
      const card = el("article", { className: "hanzi-card" }, [
        el("div", { className: "hanzi-stroke-head" }, [
          el("div", { className: "hanzi-big-char", text: item.char }),
          item.gradeGroup
            ? el("span", { className: "pill", text: `${item.gradeGroup}年级` })
            : null,
        ]),
        el(
          "div",
          { className: "hanzi-readings-list" },
          item.readings.map((r) => {
            const tipNode = el("span", { className: "hanzi-tip-text" });
            ruby.bind(tipNode, r.tip);
            return el("div", { className: "hanzi-reading-row" }, [
              el("span", { className: "pill pill-star", text: r.pinyin }),
              ...r.words.map((w) =>
                el("button", {
                  type: "button",
                  className: "btn btn-ghost btn-sm",
                  text: `🔊 ${w}`,
                  onclick: () => speakText(w, { lang: "zh-CN" }),
                }),
              ),
              tipNode,
            ]);
          }),
        ),
      ]);
      grid.appendChild(card);
    });
    stageCard.appendChild(grid);
  }

  function renderConfusables() {
    const grid = el("div", { className: "hanzi-cards-grid" });
    HANZI_CONFUSABLES.forEach((item) => {
      const tipP = el("p", { className: "hanzi-confuse-tip" });
      ruby.bind(tipP, `💡 口诀：${item.tip}`);
      const card = el("article", { className: "hanzi-card" }, [
        el("div", { className: "hanzi-pair-head" }, [
          el("span", { className: "hanzi-pair-char", text: item.pair[0] }),
          el("span", { className: "hanzi-pair-vs", text: "vs" }),
          el("span", { className: "hanzi-pair-char", text: item.pair[1] }),
        ]),
        el(
          "div",
          { className: "hanzi-words-col" },
          item.words.map((w) =>
            el("button", {
              type: "button",
              className: "btn btn-ghost btn-sm hanzi-word-btn",
              text: `🔊 ${w}`,
              onclick: () => speakText(w.split("（")[0], { lang: "zh-CN" }),
            }),
          ),
        ),
        tipP,
      ]);
      grid.appendChild(card);
    });
    stageCard.appendChild(grid);
  }

  function renderStrokes() {
    const grid = el("div", { className: "hanzi-cards-grid" });
    HANZI_STROKE_CARDS.forEach((item) => {
      const mistakeEl = el("p", { className: "hanzi-confuse-tip" });
      ruby.bind(mistakeEl, `⚠️ 易错提醒：${item.mistake}`);
      const card = el("article", { className: "hanzi-card" }, [
        el("div", { className: "hanzi-stroke-head" }, [
          el("div", { className: "hanzi-tianzige", text: item.char }),
          el("div", { className: "hanzi-stroke-meta" }, [
            el("span", { className: "pill pill-star", text: `${item.pinyin} · 共 ${item.strokesCount} 画` }),
            el("button", {
              type: "button",
              className: "btn btn-ghost btn-sm",
              text: "🔊 读笔顺",
              onclick: () => speakText(`${item.char}，共${item.strokesCount}画，笔顺是：${item.order}`, { lang: "zh-CN" }),
            }),
          ]),
        ]),
        el("div", { className: "hanzi-order-pill", text: `✏️ 笔顺：${item.order}` }),
        mistakeEl,
      ]);
      grid.appendChild(card);
    });
    stageCard.appendChild(grid);
  }

  function renderDictation() {
    const pgStats = loadPlaygroundStats();
    const reviewSet = new Set(pgStats.reviewWords || []);

    let pool = DICTATION_WORDS.filter(
      (w) =>
        (dictLangFilter === "all" || w.lang === dictLangFilter) &&
        (dictGradeFilter === "all" || w.gradeGroup === dictGradeFilter),
    );
    if (onlyReview) {
      const revPool = pool.filter((w) => reviewSet.has(w.word));
      if (revPool.length > 0) pool = revPool;
    }

    const filterRow = el("div", { className: "playground-pill-bar" }, [
      { key: "all", label: "📚 全部学科" },
      { key: "zh", label: "📖 语文生词" },
      { key: "en", label: "🔤 英语单词" },
    ].map((f) =>
      el("button", {
        type: "button",
        className: dictLangFilter === f.key ? "select-chip is-selected" : "select-chip",
        text: f.label,
        onclick: () => {
          dictLangFilter = f.key;
          dictIdx = 0;
          dictRevealed = false;
          renderStage();
        },
      }),
    ));

    const gradeRow = el("div", { className: "playground-pill-bar" }, [
      ...[
        { key: "all", label: "全年级" },
        { key: "1-2", label: "1–2年级" },
        { key: "3-4", label: "3–4年级" },
        { key: "5-6", label: "5–6年级" },
      ].map((g) =>
        el("button", {
          type: "button",
          className: dictGradeFilter === g.key ? "select-chip is-selected" : "select-chip",
          text: g.label,
          onclick: () => {
            dictGradeFilter = g.key;
            dictIdx = 0;
            dictRevealed = false;
            renderStage();
          },
        }),
      ),
      el("button", {
        type: "button",
        className: onlyReview ? "select-chip is-selected" : "select-chip",
        disabled: reviewSet.size === 0,
        text: `🔖 只练易错本 (${reviewSet.size})`,
        onclick: () => {
          onlyReview = !onlyReview;
          dictIdx = 0;
          dictRevealed = false;
          renderStage();
        },
      }),
    ]);

    stageCard.append(filterRow, gradeRow);

    const current = pool[dictIdx % pool.length];
    const inReview = reviewSet.has(current.word);

    const card = el("div", { className: "dictation-box" });
    card.appendChild(
      el("div", { className: "cr-clue-row" }, [
        el("span", { className: "pill pill-star", text: `第 ${(dictIdx % pool.length) + 1} / ${pool.length} 词（${current.gradeGroup}年级）` }),
        el("span", { className: "pill pill-timer", text: `✅ 本次已听写 ${dictCountDone} 个` }),
      ]),
    );

    const hintP = el("p", { className: "cr-story-text" });
    ruby.bind(hintP, `💡 提示词义：${current.hint}`);
    card.appendChild(hintP);

    if (dictRevealed) {
      card.appendChild(
        el("div", { className: "dictation-reveal-word" }, [
          el("span", { className: "dictation-word-main", text: current.word }),
          el("span", { className: "pill cr-rule-pill", text: current.pinyin }),
        ]),
      );
    } else {
      card.appendChild(
        el("div", { className: "dictation-masked", text: "🎧 请拿起小本子听声音写一写，写好点下方核对！" }),
      );
    }

    const actions = el("div", { className: "tf-actions-bar" }, [
      el("button", {
        type: "button",
        className: "btn btn-primary",
        text: "🔊 报听写（慢速朗读）",
        onclick: () => {
          speakText(current.word, { lang: current.lang === "en" ? "en-US" : "zh-CN", rate: 0.78 });
        },
      }),
      el("button", {
        type: "button",
        className: "btn btn-secondary",
        text: dictRevealed ? "✅ 写对啦，下一个 →" : "👀 翻开核对答案",
        onclick: () => {
          if (!dictRevealed) {
            dictRevealed = true;
            playToggleSound(true);
            renderStage();
          } else {
            dictCountDone += 1;
            dictIdx = (dictIdx + 1) % pool.length;
            dictRevealed = false;
            playCorrectSound();
            showFloatingStar("✅ 记牢啦！", card);
            renderStage();
          }
        },
      }),
      el("button", {
        type: "button",
        className: inReview ? "btn btn-secondary" : "btn btn-ghost",
        text: inReview ? "🔖 已在易错词本（点击移出）" : "📌 记入易错词本",
        onclick: () => {
          toggleReviewWord(current.word);
          playToggleSound(!inReview);
          renderStage();
        },
      }),
      el("button", {
        type: "button",
        className: "btn btn-ghost",
        text: "⏭️ 跳过这个",
        onclick: () => {
          dictIdx = (dictIdx + 1) % pool.length;
          dictRevealed = false;
          renderStage();
        },
      }),
    ]);

    card.appendChild(actions);
    stageCard.appendChild(card);
  }

  function renderStage() {
    clearChildren(stageCard);
    if (activeTab === "poly") renderPolyphones();
    else if (activeTab === "confuse") renderConfusables();
    else if (activeTab === "stroke") renderStrokes();
    else renderDictation();
  }

  function renderAll() {
    renderTabs();
    renderStage();
  }

  renderAll();

  return () => {
    ruby.destroy();
    headerCtrl.destroy();
    if (typeof document !== "undefined" && document.body?.classList) {
      document.body.classList.remove("is-quiz-mode");
    }
  };
}
