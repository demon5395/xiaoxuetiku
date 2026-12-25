import {
  launchCelebration,
  playCorrectSound,
  playFinishSound,
  playToggleSound,
  playWrongSound,
  showFloatingStar,
} from "./feedback.js?v=4ebe904f70";
import {
  buildPlaygroundHeader,
  createRubyBinder,
  loadPlaygroundStats,
  recordPlaygroundWin,
} from "./playground_shared.js?v=4ebe904f70";
import {
  OP_SYMBOLS,
  applyOperationStep,
  dealTwentyFourPuzzle,
  isTwentyFour,
  solveTwentyFour,
} from "./twenty_four_engine.js?v=4ebe904f70";
import { clearChildren, el, triggerPopAnimation } from "./utils.js?v=4ebe904f70";

const SUITS = ["♠️", "♥️", "♣️", "♦️"];
const CARD_TONES = ["is-rose", "is-sky", "is-sun", "is-mint"];

const DIFFICULTIES = [
  { key: "easy", label: "🌱 萌芽入门", desc: "加减乘基础" },
  { key: "medium", label: "🌟 快乐进阶", desc: "加减乘除综合" },
  { key: "hard", label: "👑 大师挑战", desc: "巧用分数凑24" },
  { key: "custom", label: "🔍 自定义查解法", desc: "输4张牌测算" },
];

const OPERATORS = [
  { op: "+", sym: "➕", label: "加", cls: "op-add" },
  { op: "-", sym: "➖", label: "减", cls: "op-sub" },
  { op: "*", sym: "✖️", label: "乘", cls: "op-mul" },
  { op: "/", sym: "➗", label: "除", cls: "op-div" },
];

function makeInitialCards(numbers) {
  return numbers.map((n, idx) => ({
    id: `base-${idx}-${n}`,
    value: { n, d: 1 },
    label: String(n),
    expr: String(n),
    hasOp: false,
    suit: SUITS[idx % SUITS.length],
    tone: CARD_TONES[idx % CARD_TONES.length],
  }));
}

export function mountTwentyFourView(container, { onBackHome } = {}) {
  clearChildren(container);

  let difficulty = "easy";
  let currentPuzzle = dealTwentyFourPuzzle(difficulty);
  let cards = makeInitialCards(currentPuzzle.numbers);
  let history = [];
  let selectedIdx = null;
  let selectedOp = null;
  let solvedThisRound = false;
  let stats = loadPlaygroundStats();

  const root = el("div", { className: "playground-layout tf-layout" });
  const ruby = createRubyBinder(root);
  const headerCtrl = buildPlaygroundHeader({
    title: "🃏 算24点 · 魔法扑克屋",
    winsBadgeText: `🏆 通关 ${stats.twentyFourWins} 局`,
    onBackHome,
  });

  if (typeof document !== "undefined" && document.body?.classList) {
    document.body.classList.add("is-quiz-mode");
  }

  const diffBar = el("div", { className: "playground-pill-bar" });
  const customBar = el("div", { className: "tf-custom-bar is-hidden" });
  const customVals = ["3", "3", "8", "8"];
  const stageCard = el("section", { className: "card tf-stage-card" });
  const bannerPrompt = el("p", { className: "tf-guide-text" });
  const cardsGrid = el("div", { className: "tf-cards-grid" });
  const opsGrid = el("div", { className: "tf-ops-grid" });
  const formulaBar = el("div", { className: "tf-formula-bar" });
  const feedbackTextEl = el("p", { className: "tf-feedback-line" });
  const feedbackBox = el("div", { className: "feedback-box is-hidden" }, [feedbackTextEl]);
  const hintBox = el("div", { className: "tf-hint-box is-hidden" });
  const actionsBar = el("div", { className: "tf-actions-bar" });

  stageCard.append(
    diffBar,
    customBar,
    bannerPrompt,
    cardsGrid,
    formulaBar,
    opsGrid,
    feedbackBox,
    hintBox,
    actionsBar,
  );
  root.append(headerCtrl.header, stageCard);
  container.appendChild(root);

  function showFeedback(text, tone = "info") {
    feedbackBox.className = `feedback-box feedback-${tone}`;
    ruby.bind(feedbackTextEl, text);
  }

  function hideFeedback() {
    feedbackBox.className = "feedback-box is-hidden";
  }

  function startNewPuzzle(nextDiff = difficulty) {
    difficulty = nextDiff;
    if (difficulty === "custom") {
      applyCustomCards();
      return;
    }
    currentPuzzle = dealTwentyFourPuzzle(difficulty, { excludeKey: currentPuzzle?.key || "" });
    cards = makeInitialCards(currentPuzzle.numbers);
    history = [];
    selectedIdx = null;
    selectedOp = null;
    solvedThisRound = false;
    hintBox.className = "tf-hint-box is-hidden";
    hideFeedback();
    renderAll();
  }

  function applyCustomCards() {
    const nums = customVals.map((v) => Number.parseInt(v, 10));
    if (nums.some((n) => !Number.isInteger(n) || n < 1 || n > 13)) {
      playWrongSound();
      showFeedback("请输入 4 个 1 到 13 之间的整数扑克点数（A=1, J=11, Q=12, K=13）哦！", "warn");
      renderAll();
      return;
    }
    const sol = solveTwentyFour(nums);
    currentPuzzle = {
      key: nums.slice().sort((a, b) => a - b).join(","),
      difficulty: "custom",
      numbers: nums,
      solution: sol,
    };
    cards = makeInitialCards(nums);
    history = [];
    selectedIdx = null;
    selectedOp = null;
    solvedThisRound = false;
    hintBox.className = "tf-hint-box is-hidden";
    if (!sol) {
      playWrongSound();
      showFeedback(`这 4 张牌（${nums.join("、")}）无法通过加减乘除算出 24 哦，换一张牌试试！`, "warn");
    } else {
      playToggleSound(true);
      showFeedback(`已把（${nums.join("、")}）摆上牌桌，这副牌有解法！试试点牌凑出 24，或点「看答案」吧！`, "info");
    }
    renderAll();
  }

  function resetCurrentCards() {
    cards = makeInitialCards(currentPuzzle.numbers);
    history = [];
    selectedIdx = null;
    selectedOp = null;
    solvedThisRound = false;
    hideFeedback();
    renderAll();
  }

  function undoStep() {
    if (history.length === 0 || solvedThisRound) return;
    const prev = history.pop();
    cards = prev;
    selectedIdx = null;
    selectedOp = null;
    hideFeedback();
    playToggleSound(false);
    renderAll();
  }

  function handleCardTap(idx) {
    if (solvedThisRound) return;

    if (selectedIdx === null) {
      selectedIdx = idx;
      playToggleSound(true);
      renderBoard();
      return;
    }

    if (selectedIdx === idx) {
      selectedIdx = null;
      renderBoard();
      return;
    }

    if (!selectedOp) {
      selectedIdx = idx;
      playToggleSound(true);
      renderBoard();
      return;
    }

    const snapshot = cards.slice();
    const res = applyOperationStep(cards, selectedIdx, selectedOp, idx);
    if (!res.ok) {
      playWrongSound();
      showFeedback(res.error, "warn");
      selectedOp = null;
      renderBoard();
      return;
    }

    history.push(snapshot);
    const mergedCard = {
      ...res.merged,
      suit: "✨",
      tone: "is-merged",
    };
    cards = res.cards.map((c) => (c.id === res.merged.id ? mergedCard : c));
    selectedIdx = null;
    selectedOp = null;
    hideFeedback();

    if (cards.length === 1) {
      if (isTwentyFour(cards[0].value)) {
        solvedThisRound = true;
        stats = recordPlaygroundWin("24");
        headerCtrl.setWinsText(`🏆 通关 ${stats.twentyFourWins} 局`);
        playCorrectSound();
        setTimeout(() => playFinishSound(), 220);
        launchCelebration();
        showFloatingStar("+1 🌟 凑出24！", cardsGrid);
        showFeedback(`🎉 太厉害啦！算式：${cards[0].expr} = 24！`, "correct");
      } else {
        playWrongSound();
        showFeedback(
          `结果算成了 ${cards[0].label}，距离 24 还差一点点！点「↩️ 撤回」换个顺序试试吧~`,
          "warn",
        );
      }
    } else {
      playToggleSound(true);
    }
    renderAll();
  }

  function showFirstStepHint() {
    const sol = currentPuzzle.solution;
    if (!sol || !Array.isArray(sol.steps) || sol.steps.length === 0) return;
    hintBox.className = "tf-hint-box";
    clearChildren(hintBox);
    const title = el("strong", { text: "💡 小小提示第 1 步：" });
    const body = el("span");
    ruby.bind(body, `可以先试着算「${sol.steps[0]}」，剩下的牌再接着凑 24 哦！`);
    hintBox.append(title, body);
    playToggleSound(true);
  }

  function showFullSolution() {
    const sol = currentPuzzle.solution;
    if (!sol) return;
    hintBox.className = "tf-hint-box is-solution";
    clearChildren(hintBox);
    const title = el("strong", { text: "📖 参考巧算方法：" });
    const exprLine = el("div", { className: "tf-solution-expr", text: `${sol.expression} = 24` });
    const stepsWrap = el("div", { className: "tf-solution-steps" });
    sol.steps.forEach((st, i) => {
      const line = el("div", { className: "tf-solution-step" });
      ruby.bind(line, `第 ${i + 1} 步：${st}`);
      stepsWrap.appendChild(line);
    });
    hintBox.append(title, exprLine, stepsWrap);
    playToggleSound(false);
  }

  function renderCustomBar() {
    clearChildren(customBar);
    if (difficulty !== "custom") {
      customBar.classList.add("is-hidden");
      return;
    }
    customBar.classList.remove("is-hidden");
    const inputs = customVals.map((val, i) => {
      const inp = el("input", {
        type: "number",
        min: "1",
        max: "13",
        className: "tf-custom-num-input",
        value: val,
        "aria-label": `第 ${i + 1} 张牌`,
      });
      inp.addEventListener("input", () => {
        customVals[i] = inp.value;
      });
      return inp;
    });
    customBar.append(
      el("span", { className: "tf-custom-label", text: "输入 4 张牌（1–13）：" }),
      el("div", { className: "tf-custom-inputs" }, inputs),
      el("button", {
        type: "button",
        className: "btn btn-primary btn-sm",
        text: "✨ 测算并摆上桌",
        onclick: applyCustomCards,
      }),
    );
  }

  function renderDiffBar() {
    clearChildren(diffBar);
    DIFFICULTIES.forEach((item) => {
      const btn = el(
        "button",
        {
          type: "button",
          className: difficulty === item.key ? "select-chip is-selected" : "select-chip",
          onclick: () => {
            if (difficulty !== item.key) startNewPuzzle(item.key);
          },
        },
        [el("span", { text: item.label })],
      );
      diffBar.appendChild(btn);
    });
    renderCustomBar();
  }

  function renderBoard() {
    ruby.bind(
      bannerPrompt,
      solvedThisRound
        ? "🌟 挑战成功！点下面「🎲 换一题」继续玩下一副魔法牌吧！"
        : "点选第 1 张牌 → 点选运算符号 → 再点第 2 张牌，把 4 张牌合并成 24！",
    );

    clearChildren(cardsGrid);
    cards.forEach((card, idx) => {
      const isSelected = selectedIdx === idx;
      const is24 = cards.length === 1 && isTwentyFour(card.value);
      const cls = [
        "tf-poker-card",
        card.tone || "is-sky",
        isSelected ? "is-selected" : "",
        is24 ? "is-victory" : "",
        cards.length === 1 && !is24 ? "is-near-miss" : "",
      ]
        .filter(Boolean)
        .join(" ");

      const cardBtn = el(
        "button",
        {
          type: "button",
          className: cls,
          disabled: solvedThisRound,
          onclick: () => handleCardTap(idx),
        },
        [
          el("span", { className: "tf-card-corner top-left", text: card.suit || "✨" }),
          el("span", { className: "tf-card-num", text: card.label }),
          card.hasOp
            ? el("span", { className: "tf-card-sub", text: card.expr })
            : el("span", { className: "tf-card-sub", text: "点我出战" }),
          el("span", { className: "tf-card-corner bottom-right", text: card.suit || "✨" }),
        ],
      );
      if (card.isMerged) {
        triggerPopAnimation(cardBtn);
        card.isMerged = false;
      }
      cardsGrid.appendChild(cardBtn);
    });

    clearChildren(formulaBar);
    if (solvedThisRound) {
      formulaBar.appendChild(el("span", { className: "tf-formula-done", text: `${cards[0].expr} = 24 ✨` }));
    } else if (selectedIdx !== null && cards[selectedIdx]) {
      const firstLabel = cards[selectedIdx].label;
      const opText = selectedOp ? ` ${OP_SYMBOLS[selectedOp]} （请点第 2 张牌）` : " （请点选 ➕ ➖ ✖️ ➗）";
      const preview = el("span", { className: "tf-formula-active" });
      ruby.bind(preview, `已选 ${firstLabel}${opText}`);
      formulaBar.appendChild(preview);
    } else {
      const idleTip = el("span", { className: "tf-formula-idle" });
      ruby.bind(idleTip, `场上还有 ${cards.length} 张牌，目标凑出 24！`);
      formulaBar.appendChild(idleTip);
    }

    clearChildren(opsGrid);
    OPERATORS.forEach(({ op, sym, label, cls }) => {
      const isOpActive = selectedOp === op;
      const opBtn = el(
        "button",
        {
          type: "button",
          className: `tf-op-btn ${cls}${isOpActive ? " is-active" : ""}`,
          disabled: solvedThisRound || cards.length < 2,
          onclick: () => {
            if (selectedIdx === null) {
              showFeedback("请先点选上面的一张扑克牌哦~", "info");
              return;
            }
            selectedOp = isOpActive ? null : op;
            playToggleSound(true);
            renderBoard();
          },
        },
        [
          el("span", { className: "tf-op-sym", text: sym }),
          el("span", { className: "tf-op-word", text: label }),
        ],
      );
      opsGrid.appendChild(opBtn);
    });
  }

  function renderActions() {
    clearChildren(actionsBar);
    const undoBtn = el("button", {
      type: "button",
      className: "btn btn-ghost",
      text: "↩️ 撤回",
      disabled: history.length === 0 || solvedThisRound,
      onclick: undoStep,
    });
    const resetBtn = el("button", {
      type: "button",
      className: "btn btn-ghost",
      text: "🔄 重摆",
      disabled: history.length === 0,
      onclick: resetCurrentCards,
    });
    const hintBtn = el("button", {
      type: "button",
      className: "btn btn-secondary",
      text: "💡 提示",
      disabled: !currentPuzzle.solution,
      onclick: showFirstStepHint,
    });
    const ansBtn = el("button", {
      type: "button",
      className: "btn btn-secondary",
      text: "📖 看答案",
      disabled: !currentPuzzle.solution,
      onclick: showFullSolution,
    });
    const nextBtn = el("button", {
      type: "button",
      className: solvedThisRound ? "btn btn-primary" : "btn btn-ghost",
      text: solvedThisRound ? "🎲 挑战下一题 →" : "🎲 换一题",
      onclick: () => startNewPuzzle(difficulty),
    });

    actionsBar.append(undoBtn, resetBtn, hintBtn, ansBtn, nextBtn);
  }

  function renderAll() {
    renderDiffBar();
    renderBoard();
    renderActions();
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
