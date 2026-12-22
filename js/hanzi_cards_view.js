import {
  playCorrectSound,
  playTapSound,
  playToggleSound,
  playWrongSound,
  showFloatingStar,
} from "./feedback.js?v=cf07de11a5";
import {
  DICTATION_WORDS,
  HANZI_CONFUSABLES,
  HANZI_POLYPHONES,
  HANZI_STROKE_CARDS,
  buildChinesePickPuzzle,
  buildEnglishTilePuzzle,
} from "./hanzi_cards_engine.js?v=cf07de11a5";
import {
  buildPlaygroundHeader,
  createRubyBinder,
  loadPlaygroundStats,
  toggleReviewWord,
} from "./playground_shared.js?v=cf07de11a5";
import { isSpeechSupported, speakText } from "./tts_helper.js?v=cf07de11a5";
import { clearChildren, el } from "./utils.js?v=cf07de11a5";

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
  let dictInputMode = "interactive";
  let onlyReview = false;
  let dictIdx = 0;
  let dictRevealed = false;
  let dictCountDone = 0;
  let dictPuzzleCacheKey = "";
  let dictPuzzle = null;
  let dictEnPickedIds = [];
  let dictZhPicked = [];
  let dictScreenResult = "idle"; // "idle" | "correct" | "wrong"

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
    const cacheKey = `${current.lang}:${current.word}:${dictIdx % pool.length}`;
    if (dictPuzzleCacheKey !== cacheKey || !dictPuzzle) {
      dictPuzzleCacheKey = cacheKey;
      dictPuzzle =
        current.lang === "en"
          ? buildEnglishTilePuzzle(current.word)
          : buildChinesePickPuzzle(current);
      dictEnPickedIds = [];
      dictZhPicked = new Array(Array.from(current.word).length).fill("");
      dictScreenResult = "idle";
    }

    function resetCurrentScreenAttempt() {
      dictEnPickedIds = [];
      dictZhPicked = new Array(Array.from(current.word).length).fill("");
      dictScreenResult = "idle";
    }

    function goToNextDictWord() {
      dictIdx = (dictIdx + 1) % pool.length;
      dictRevealed = false;
      dictPuzzleCacheKey = "";
      dictPuzzle = null;
      dictScreenResult = "idle";
    }

    const card = el("div", { className: "dictation-box" });
    card.appendChild(
      el("div", { className: "cr-clue-row" }, [
        el("span", { className: "pill pill-star", text: `第 ${(dictIdx % pool.length) + 1} / ${pool.length} 词（${current.gradeGroup}年级）` }),
        el("span", { className: "pill pill-timer", text: `✅ 本次已听写 ${dictCountDone} 个` }),
      ]),
    );

    card.appendChild(
      el("div", { className: "dictation-mode-row" }, [
        el("button", {
          type: "button",
          className: dictInputMode === "interactive" ? "select-chip is-selected" : "select-chip",
          text: "📱 屏幕拼写闯关",
          onclick: () => {
            dictInputMode = "interactive";
            playToggleSound(true);
            renderStage();
          },
        }),
        el("button", {
          type: "button",
          className: dictInputMode === "paper" ? "select-chip is-selected" : "select-chip",
          text: "📝 纸笔听写",
          onclick: () => {
            dictInputMode = "paper";
            playToggleSound(false);
            renderStage();
          },
        }),
      ]),
    );

    const hintP = el("p", { className: "cr-story-text" });
    ruby.bind(hintP, `💡 提示词义：${current.hint}`);
    card.appendChild(hintP);

    if (dictInputMode === "paper") {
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
              goToNextDictWord();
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
            goToNextDictWord();
            renderStage();
          },
        }),
      ]);
      card.appendChild(actions);
    } else {
      const interactiveArea = el("div", { className: "dictation-interactive-wrap" });

      if (current.lang === "en") {
        const pickedSet = new Set(dictEnPickedIds);
        const pickedLetters = dictEnPickedIds.map(
          (id) => dictPuzzle.tiles.find((t) => t.id === id)?.ch || "",
        );
        const slotsRow = el("div", { className: "dictation-slots-row" });
        for (let i = 0; i < dictPuzzle.length; i += 1) {
          const ch = pickedLetters[i] || "";
          slotsRow.appendChild(
            el("button", {
              type: "button",
              className: ch ? "dictation-letter-slot is-filled" : "dictation-letter-slot",
              disabled: !ch || dictScreenResult === "correct",
              text: ch || "_",
              onclick: () => {
                if (dictScreenResult === "correct") return;
                dictEnPickedIds = dictEnPickedIds.slice(0, i).concat(dictEnPickedIds.slice(i + 1));
                dictScreenResult = "idle";
                playTapSound();
                renderStage();
              },
            }),
          );
        }

        const tilesRow = el(
          "div",
          { className: "dictation-tiles-grid" },
          dictPuzzle.tiles.map((tile) => {
            const used = pickedSet.has(tile.id);
            return el("button", {
              type: "button",
              className: used ? "dictation-tile-btn is-used" : "dictation-tile-btn",
              disabled: used || dictEnPickedIds.length >= dictPuzzle.length || dictScreenResult === "correct",
              text: tile.ch,
              onclick: () => {
                if (dictEnPickedIds.length >= dictPuzzle.length) return;
                dictEnPickedIds = [...dictEnPickedIds, tile.id];
                dictScreenResult = "idle";
                playTapSound();
                renderStage();
              },
            });
          }),
        );

        interactiveArea.append(
          el("p", { className: "muted-note", text: `🔊 听读音，按顺序点选 ${dictPuzzle.length} 个字母拼出单词（${current.pinyin}）：` }),
          slotsRow,
          tilesRow,
        );
      } else {
        const zhGrid = el(
          "div",
          { className: "dictation-zh-slots" },
          dictPuzzle.slots.map((slot, sIdx) =>
            el("div", { className: "dictation-zh-slot-card" }, [
              el("div", { className: "dictation-zh-slot-head" }, [
                el("span", { className: "pill cr-rule-pill", text: `第 ${sIdx + 1} 字 · ${slot.pinyin}` }),
                el("strong", {
                  className: "dictation-zh-picked",
                  text: dictZhPicked[sIdx] || "？",
                }),
              ]),
              el(
                "div",
                { className: "dictation-zh-choices" },
                slot.choices.map((ch) =>
                  el("button", {
                    type: "button",
                    className: dictZhPicked[sIdx] === ch ? "select-chip is-selected" : "select-chip",
                    disabled: dictScreenResult === "correct",
                    text: ch,
                    onclick: () => {
                      dictZhPicked[sIdx] = ch;
                      dictScreenResult = "idle";
                      playTapSound();
                      renderStage();
                    },
                  }),
                ),
              ),
            ]),
          ),
        );
        interactiveArea.append(
          el("p", { className: "muted-note", text: "🔍 听一听读音，再为每个拼音选出正确汉字（小心形近字干扰哦）：" }),
          zhGrid,
        );
      }

      if (dictScreenResult === "correct") {
        interactiveArea.appendChild(
          el("div", { className: "feedback-box feedback-good" }, [
            el("strong", { text: `🎉 拼写全对！${current.word}（${current.pinyin}）` }),
          ]),
        );
      } else if (dictScreenResult === "wrong") {
        interactiveArea.appendChild(
          el("div", { className: "feedback-box feedback-warn" }, [
            el("strong", { text: "💡 再检查一下字母或偏旁顺序哦！你可以点下面「🔊 报听写」再听一遍。" }),
          ]),
        );
      }

      const readyToCheck =
        current.lang === "en"
          ? dictEnPickedIds.length === dictPuzzle.length
          : dictZhPicked.every((c) => Boolean(c));

      const screenActions = el("div", { className: "tf-actions-bar" }, [
        el("button", {
          type: "button",
          className: "btn btn-primary",
          text: "🔊 报听写（慢速朗读）",
          onclick: () => {
            speakText(current.word, { lang: current.lang === "en" ? "en-US" : "zh-CN", rate: 0.78 });
          },
        }),
        dictScreenResult === "correct"
          ? el("button", {
              type: "button",
              className: "btn btn-secondary",
              text: "➡️ 下一题",
              onclick: () => {
                goToNextDictWord();
                playToggleSound(true);
                renderStage();
              },
            })
          : el("button", {
              type: "button",
              className: "btn btn-secondary",
              disabled: !readyToCheck,
              text: "✅ 提交检查",
              onclick: () => {
                const attempt =
                  current.lang === "en"
                    ? dictEnPickedIds
                        .map((id) => dictPuzzle.tiles.find((t) => t.id === id)?.ch || "")
                        .join("")
                    : dictZhPicked.join("");
                if (attempt.toLowerCase() === current.word.toLowerCase()) {
                  dictScreenResult = "correct";
                  dictCountDone += 1;
                  playCorrectSound();
                  showFloatingStar("⭐ 拼写满分！", card);
                } else {
                  dictScreenResult = "wrong";
                  playWrongSound();
                }
                renderStage();
              },
            }),
        el("button", {
          type: "button",
          className: "btn btn-ghost",
          text: "🔄 清空重选",
          onclick: () => {
            resetCurrentScreenAttempt();
            playTapSound();
            renderStage();
          },
        }),
        el("button", {
          type: "button",
          className: inReview ? "btn btn-secondary" : "btn btn-ghost",
          text: inReview ? "🔖 已在易错词本" : "📌 记入易错词本",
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
            goToNextDictWord();
            renderStage();
          },
        }),
      ]);

      card.append(interactiveArea, screenActions);
    }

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
