import {
  launchCelebration,
  playCorrectSound,
  playTapSound,
  playToggleSound,
  playWrongSound,
  showFloatingStar,
} from "./feedback.js?v=2faded3e36";
import {
  MUL_DIV_STAGES,
  buildDivisionConcept,
  buildMultiplicationConcept,
  checkMulDivAnswer,
  generateMulDivChallenge,
  getPithyRhyme,
} from "./mul_div_engine.js?v=2faded3e36";
import {
  buildPlaygroundHeader,
  createRubyBinder,
  loadPlaygroundStats,
  recordPlaygroundWin,
} from "./playground_shared.js?v=2faded3e36";
import { speakText } from "./tts_helper.js?v=2faded3e36";
import { clearChildren, el, triggerPopAnimation } from "./utils.js?v=2faded3e36";

const TABS = [
  { key: "intro", label: "🧱 动手学原理" },
  { key: "table", label: "📜 九九口诀表" },
  { key: "quiz", label: "🎯 课本闯关练" },
];

export function mountMulDivView(container, { onBackHome } = {}) {
  clearChildren(container);

  let stats = loadPlaygroundStats();
  let activeTab = "intro";

  // Intro lab state
  let demoMode = "mul"; // "mul" | "equal_share" | "grouping"
  let mulGroups = 3;
  let mulPerGroup = 4;
  let divTotal = 14;
  let divDivisor = 4;

  // Table state
  let tableA = 3;
  let tableB = 4;

  // Quiz state
  let stageKey = "mul_meaning";
  let currentQuiz = generateMulDivChallenge(stageKey);
  let chosenOption = null;
  let quizResult = null;

  const root = el("div", { className: "playground-layout mul-div-layout" });
  const ruby = createRubyBinder(root);
  const headerCtrl = buildPlaygroundHeader({
    title: "✖️➗ 人教版乘除法小课堂",
    winsBadgeText: `🏆 通关 ${stats.mulDivWins || 0} 题`,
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
    TABS.forEach((tab) => {
      tabsBar.appendChild(
        el("button", {
          type: "button",
          className: activeTab === tab.key ? "select-chip is-selected" : "select-chip",
          text: tab.label,
          onclick: () => {
            if (activeTab !== tab.key) {
              activeTab = tab.key;
              playToggleSound(true);
              renderAll();
            }
          },
        }),
      );
    });
  }

  function buildTrayGroups(buckets, icon, remainder = 0) {
    const traysWrap = el("div", { className: "md-trays-wrap" });
    buckets.forEach((b, idx) => {
      const count = typeof b === "number" ? b : b.count;
      const itemsRow = el(
        "div",
        { className: "md-tray-dots" },
        Array.from({ length: count }, () => el("span", { className: "md-item-emoji", text: icon })),
      );
      traysWrap.appendChild(
        el("div", { className: "md-group-tray" }, [
          el("span", { className: "md-tray-label", text: `第 ${idx + 1} 份（${count}）` }),
          itemsRow,
        ]),
      );
    });
    if (remainder > 0) {
      traysWrap.appendChild(
        el("div", { className: "md-group-tray is-remainder" }, [
          el("span", { className: "md-tray-label", text: `🎁 余数：还剩 ${remainder} 个` }),
          el(
            "div",
            { className: "md-tray-dots" },
            Array.from({ length: remainder }, () => el("span", { className: "md-item-emoji", text: icon })),
          ),
        ]),
      );
    }
    return traysWrap;
  }

  function renderStepper(label, value, min, max, onChange) {
    return el("div", { className: "md-stepper-box" }, [
      el("span", { className: "md-stepper-label", text: label }),
      el("div", { className: "md-stepper-ctrl" }, [
        el("button", {
          type: "button",
          className: "btn btn-ghost btn-sm",
          disabled: value <= min,
          text: "➖",
          onclick: () => {
            if (value > min) {
              playTapSound();
              onChange(value - 1);
            }
          },
        }),
        el("strong", { className: "md-stepper-val", text: String(value) }),
        el("button", {
          type: "button",
          className: "btn btn-ghost btn-sm",
          disabled: value >= max,
          text: "➕",
          onclick: () => {
            if (value < max) {
              playTapSound();
              onChange(value + 1);
            }
          },
        }),
      ]),
    ]);
  }

  function renderIntroLab() {
    const modeRow = el("div", { className: "playground-pill-bar" }, [
      { key: "mul", label: "🍎 乘法：几个几相加" },
      { key: "equal_share", label: "🍓 除法：平均分盘子" },
      { key: "grouping", label: "🧱 除法：装袋与余数" },
    ].map((m) =>
      el("button", {
        type: "button",
        className: demoMode === m.key ? "select-chip is-selected" : "select-chip",
        text: m.label,
        onclick: () => {
          demoMode = m.key;
          playToggleSound(true);
          renderStage();
        },
      }),
    ));

    stageCard.appendChild(modeRow);

    if (demoMode === "mul") {
      const concept = buildMultiplicationConcept(mulGroups, mulPerGroup);
      const steppers = el("div", { className: "md-steppers-row" }, [
        renderStepper("份数（几盘）", mulGroups, 1, 7, (v) => {
          mulGroups = v;
          renderStage();
        }),
        renderStepper("每份个数", mulPerGroup, 1, 8, (v) => {
          mulPerGroup = v;
          renderStage();
        }),
      ]);
      const trays = buildTrayGroups(
        Array.from({ length: concept.groups }, () => concept.perGroup),
        "🍎",
        0,
      );
      const summary = el("div", { className: "md-formula-card" }, [
        el("div", { className: "cr-clue-row" }, [
          el("span", { className: "pill pill-star", text: `📜 口诀：${concept.rhyme}` }),
          el("span", { className: "pill pill-timer", text: `🔢 连加：${concept.additionExpr}` }),
        ]),
        el("p", { className: "md-main-eq", text: concept.mulExprs.join("   或   ") }),
      ]);
      const ruleP = el("p", { className: "cr-story-text" });
      ruby.bind(ruleP, `📘 人教版二上概念：${concept.factorsText}。一句口诀也能算除法：${concept.divExprs.join("，")}。`);
      summary.append(
        ruleP,
        el("button", {
          type: "button",
          className: "btn btn-ghost btn-sm",
          text: "🔊 语音讲解",
          onclick: () => {
            speakText(
              `${concept.groups} 个 ${concept.perGroup} 相加等于 ${concept.total}，乘法算式是 ${concept.groups} 乘 ${concept.perGroup} 等于 ${concept.total}，口诀 ${concept.rhyme}。`,
              { lang: "zh-CN", rate: 0.88 },
            );
          },
        }),
      );
      stageCard.append(steppers, trays, summary);
      return;
    }

    const divConcept = buildDivisionConcept(divTotal, divDivisor, demoMode);
    const steppers = el("div", { className: "md-steppers-row" }, [
      renderStepper("总个数（被除数）", divTotal, 4, 30, (v) => {
        divTotal = v;
        renderStage();
      }),
      renderStepper(
        demoMode === "equal_share" ? "平均分给几盘（除数）" : "每几个装 1 袋（除数）",
        divDivisor,
        2,
        8,
        (v) => {
          divDivisor = v;
          renderStage();
        },
      ),
    ]);

    const trays = buildTrayGroups(
      divConcept.buckets,
      demoMode === "equal_share" ? "🍓" : "🧱",
      divConcept.leftover,
    );

    const summary = el("div", { className: "md-formula-card" }, [
      el("div", { className: "cr-clue-row" }, [
        el("span", { className: "pill pill-star", text: `📐 ${divConcept.divisionTypeLabel}` }),
        ...(divConcept.rhyme
          ? [el("span", { className: "pill pill-timer", text: `📜 想口诀：${divConcept.rhyme}` })]
          : []),
        ...(divConcept.remainder > 0
          ? [el("span", { className: "pill cr-rule-pill", text: `⚠️ 余数 ${divConcept.remainder} ＜ 除数 ${divConcept.divisor}` })]
          : []),
      ]),
      el("p", { className: "md-main-eq", text: divConcept.expr }),
    ]);

    const ruleP = el("p", { className: "cr-story-text" });
    ruby.bind(ruleP, `📘 ${divConcept.ruleTip}（被除数 ${divConcept.total} ÷ 除数 ${divConcept.divisor} = 商 ${divConcept.quotient}${divConcept.remainder > 0 ? ` …… 余数 ${divConcept.remainder}` : ""}）`);
    summary.append(
      ruleP,
      el("button", {
        type: "button",
        className: "btn btn-ghost btn-sm",
        text: "🔊 语音讲解",
        onclick: () => {
          speakText(divConcept.ruleTip, { lang: "zh-CN", rate: 0.88 });
        },
      }),
    );

    stageCard.append(steppers, trays, summary);
  }

  function renderRhymeTable() {
    const introP = el("p", { className: "muted-note" });
    ruby.bind(introP, "👆 点击任意一句乘法口诀，下方自动画出方阵点图，并列出「一句口诀算四道式」！");

    const tableWrap = el("div", { className: "md-table-scroll" });
    const grid = el("div", { className: "md-rhyme-staircase" });

    for (let row = 1; row <= 9; row += 1) {
      const rowDiv = el("div", { className: "md-rhyme-row" });
      for (let col = 1; col <= row; col += 1) {
        const active = Math.min(tableA, tableB) === col && Math.max(tableA, tableB) === row;
        rowDiv.appendChild(
          el("button", {
            type: "button",
            className: active ? "md-rhyme-cell is-selected" : "md-rhyme-cell",
            text: `${col}×${row}=${col * row}`,
            title: getPithyRhyme(col, row),
            onclick: () => {
              tableA = col;
              tableB = row;
              playTapSound();
              renderStage();
            },
          }),
        );
      }
      grid.appendChild(rowDiv);
    }
    tableWrap.appendChild(grid);

    const detail = buildMultiplicationConcept(tableA, tableB);
    const matrixBox = el("div", { className: "md-matrix-card" }, [
      el("div", { className: "md-matrix-head" }, [
        el("strong", { className: "md-rhyme-big", text: `📜 ${detail.rhyme}` }),
        el("button", {
          type: "button",
          className: "btn btn-ghost btn-sm",
          text: "🔊 读口诀",
          onclick: () => {
            speakText(`${detail.rhyme}。${detail.mulExprs.join("，")}。`, { lang: "zh-CN", rate: 0.85 });
          },
        }),
      ]),
      el(
        "div",
        { className: "md-dot-matrix" },
        Array.from({ length: detail.groups }, () =>
          el(
            "div",
            { className: "md-dot-row" },
            Array.from({ length: detail.perGroup }, () => el("span", { className: "md-dot-ball" })),
          ),
        ),
      ),
      el("div", { className: "md-four-eqs" }, [
        el("span", { className: "pill pill-star", text: `乘法：${detail.mulExprs.join(" ｜ ")}` }),
        el("span", { className: "pill pill-timer", text: `除法：${detail.divExprs.join(" ｜ ")}` }),
      ]),
    ]);

    stageCard.append(introP, tableWrap, matrixBox);
  }

  function renderQuizVisual(spec) {
    if (!spec) return null;
    if (spec.kind === "groups") {
      return buildTrayGroups(Array.from({ length: spec.groups }, () => spec.perGroup), spec.icon, 0);
    }
    if (spec.kind === "division") {
      const c = buildDivisionConcept(spec.total, spec.divisor, spec.mode);
      return buildTrayGroups(c.buckets, spec.icon, c.leftover);
    }
    if (spec.kind === "split_mul") {
      return el("div", { className: "md-split-mul-box" }, [
        el("span", { className: "pill pill-star", text: `拆数：${spec.twoDigit} = ${spec.tensVal} + ${spec.onesDigit}` }),
        el("span", { className: "pill pill-timer", text: `① ${spec.tensVal} × ${spec.factor} = ${spec.partTens}` }),
        el("span", { className: "pill pill-timer", text: `② ${spec.onesDigit} × ${spec.factor} = ${spec.partOnes}` }),
        el("span", { className: "pill cr-rule-pill", text: `③ 合起来：${spec.partTens} + ${spec.partOnes} = ？` }),
      ]);
    }
    return null;
  }

  function renderQuizStage() {
    const stageBar = el(
      "div",
      { className: "playground-pill-bar" },
      Object.values(MUL_DIV_STAGES).map((st) =>
        el("button", {
          type: "button",
          className: stageKey === st.key ? "select-chip is-selected" : "select-chip",
          text: `${st.icon} ${st.label}`,
          onclick: () => {
            if (stageKey !== st.key) {
              stageKey = st.key;
              currentQuiz = generateMulDivChallenge(stageKey);
              chosenOption = null;
              quizResult = null;
              playToggleSound(true);
              renderStage();
            }
          },
        }),
      ),
    );

    const stageMeta = MUL_DIV_STAGES[stageKey];
    const tipP = el("p", { className: "muted-note" });
    ruby.bind(tipP, `💡 ${stageMeta.tip}`);

    const promptP = el("p", { className: "cr-story-text" });
    ruby.bind(promptP, currentQuiz.prompt);

    const visualNode = renderQuizVisual(currentQuiz.visualSpec);

    const optsGrid = el(
      "div",
      { className: "pk-options-grid md-options-grid" },
      currentQuiz.options.map((opt) => {
        let cls = "btn btn-secondary md-choice-btn";
        if (quizResult) {
          if (opt === currentQuiz.answer) cls += " is-correct";
          else if (opt === chosenOption && !quizResult.isCorrect) cls += " is-wrong";
        }
        return el("button", {
          type: "button",
          className: cls,
          disabled: Boolean(quizResult),
          text: opt,
          onclick: () => {
            if (quizResult) return;
            chosenOption = opt;
            quizResult = checkMulDivAnswer(currentQuiz, opt);
            if (quizResult.isCorrect) {
              stats = recordPlaygroundWin("mul-div");
              headerCtrl.setWinsText(`🏆 通关 ${stats.mulDivWins || 0} 题`);
              playCorrectSound(stats.mulDivWins || 1);
              showFloatingStar("⭐ +1 颗星星！", stageCard);
              triggerPopAnimation(stageCard);
              if ((stats.mulDivWins || 0) % 3 === 0) launchCelebration();
            } else {
              playWrongSound();
            }
            renderStage();
          },
        });
      }),
    );

    stageCard.append(stageBar, tipP, promptP);
    if (visualNode) stageCard.appendChild(visualNode);
    stageCard.appendChild(optsGrid);

    if (quizResult) {
      const fbBox = el("div", {
        className: quizResult.isCorrect ? "feedback-box feedback-good" : "feedback-box feedback-warn",
      });
      const fbP = el("p", { className: "feedback-explain" });
      ruby.bind(fbP, quizResult.feedbackText);
      fbBox.appendChild(fbP);
      stageCard.appendChild(fbBox);
    }

    stageCard.appendChild(
      el("div", { className: "tf-actions-bar" }, [
        el("button", {
          type: "button",
          className: "btn btn-ghost",
          text: "🔊 读题目",
          onclick: () => speakText(currentQuiz.prompt, { lang: "zh-CN", rate: 0.9 }),
        }),
        el("button", {
          type: "button",
          className: "btn btn-primary",
          text: quizResult ? "➡️ 下一题" : "🔄 换一题",
          onclick: () => {
            currentQuiz = generateMulDivChallenge(stageKey);
            chosenOption = null;
            quizResult = null;
            playToggleSound(true);
            renderStage();
          },
        }),
      ]),
    );
  }

  function renderStage() {
    clearChildren(stageCard);
    if (activeTab === "intro") renderIntroLab();
    else if (activeTab === "table") renderRhymeTable();
    else renderQuizStage();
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
