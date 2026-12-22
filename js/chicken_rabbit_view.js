import {
  CHICKEN_RABBIT_SCENARIOS,
  computeRaiseLegsSimulation,
  diagnoseChickenRabbitGuess,
  generateChickenRabbitCase,
} from "./chicken_rabbit_engine.js?v=cf07de11a5";
import {
  launchCelebration,
  playCorrectSound,
  playFinishSound,
  playToggleSound,
  playWrongSound,
  showFloatingStar,
} from "./feedback.js?v=cf07de11a5";
import {
  buildPlaygroundHeader,
  createRubyBinder,
  loadPlaygroundStats,
  recordPlaygroundWin,
} from "./playground_shared.js?v=cf07de11a5";
import { clearChildren, el, triggerPopAnimation } from "./utils.js?v=cf07de11a5";

const DIFFICULTIES = [
  { key: "easy", label: "🌱 萌芽小笼" },
  { key: "medium", label: "🌟 进阶破案" },
  { key: "hard", label: "👑 侦探高手" },
];

export function mountChickenRabbitView(container, { onBackHome } = {}) {
  clearChildren(container);

  let mode = "demo"; // "demo" (动画小课堂) | "challenge" (大侦探闯关)
  let scenarioKey = "classic";
  let difficulty = "easy";
  let currentCase = generateChickenRabbitCase(scenarioKey, "easy");
  let demoStage = 0; // 0 = 观察笼子, 1 = 抬起legsA条腿, 2 = 配对得出答案
  let guessA = 0;
  let guessB = 0;
  let solvedChallenge = false;
  let showSteps = false;
  let stats = loadPlaygroundStats();

  const root = el("div", { className: "playground-layout cr-layout" });
  const ruby = createRubyBinder(root);
  const headerCtrl = buildPlaygroundHeader({
    title: "🐔 鸡兔同笼 · 动物园大侦探",
    winsBadgeText: `🏅 破案 ${stats.chickenRabbitWins} 起`,
    onBackHome,
  });

  if (typeof document !== "undefined" && document.body?.classList) {
    document.body.classList.add("is-quiz-mode");
  }

  const modeTabs = el("div", { className: "cr-mode-tabs" });
  const scenarioBar = el("div", { className: "playground-pill-bar cr-scenario-bar" });
  const stageCard = el("section", { className: "card cr-stage-card" });

  root.append(headerCtrl.header, modeTabs, scenarioBar, stageCard);
  container.appendChild(root);

  function loadNewCase({ forMode = mode, nextScenario = scenarioKey, nextDiff = difficulty } = {}) {
    mode = forMode;
    scenarioKey = nextScenario;
    difficulty = nextDiff;
    const targetDiff = mode === "demo" ? "easy" : difficulty;
    currentCase = generateChickenRabbitCase(scenarioKey, targetDiff);
    demoStage = 0;
    guessA = Math.floor(currentCase.totalItems / 2);
    guessB = currentCase.totalItems - guessA;
    solvedChallenge = false;
    showSteps = false;
    renderAll();
  }

  function renderModeTabs() {
    clearChildren(modeTabs);
    const defs = [
      { key: "demo", label: "🎬 动画小课堂（秒懂抬腿法）" },
      { key: "challenge", label: "🕵️ 大侦探破案闯关" },
    ];
    defs.forEach((item) => {
      modeTabs.appendChild(
        el("button", {
          type: "button",
          className: mode === item.key ? "select-chip is-selected" : "select-chip",
          text: item.label,
          onclick: () => {
            if (mode !== item.key) {
              playToggleSound(true);
              loadNewCase({ forMode: item.key });
            }
          },
        }),
      );
    });
  }

  function renderScenarioBar() {
    clearChildren(scenarioBar);
    Object.values(CHICKEN_RABBIT_SCENARIOS).forEach((sc) => {
      scenarioBar.appendChild(
        el("button", {
          type: "button",
          className: scenarioKey === sc.key ? "select-chip is-selected" : "select-chip",
          text: `${sc.iconA}${sc.iconB} ${sc.label}`,
          onclick: () => {
            if (scenarioKey !== sc.key) {
              playToggleSound(true);
              loadNewCase({ nextScenario: sc.key });
            }
          },
        }),
      );
    });
  }

  function renderDemoView() {
    const c = currentCase;
    const sim = computeRaiseLegsSimulation(c.countA, c.countB, c.legsA, c.legsB);

    const clueRow = el("div", { className: "cr-clue-row" }, [
      el("span", { className: "pill pill-star", text: `👑 总数：${c.totalItems} ${c.headLabel}` }),
      el("span", { className: "pill pill-timer", text: `🐾 合计：${c.totalMeasure} ${c.measureLabel}` }),
      el("span", {
        className: "pill cr-rule-pill",
        text: `${c.iconA} ${c.legsA}${c.perUnitLabel} · ${c.iconB} ${c.legsB}${c.perUnitLabel}`,
      }),
    ]);

    const pen = el("div", { className: `cr-pen-fence stage-${demoStage}` });
    const slots = [];
    for (let i = 0; i < c.countA; i += 1) slots.push({ kind: "A" });
    for (let i = 0; i < c.countB; i += 1) slots.push({ kind: "B" });

    slots.forEach((slot, idx) => {
      const isB = slot.kind === "B";
      const remainGround = isB ? sim.remainingPerB : 0;
      let avatar = "❔";
      let statusWord = `神秘 ${idx + 1}`;
      let legDotsText = "";

      if (demoStage === 0) {
        avatar = "🐾";
        statusWord = "猜猜是谁";
      } else if (demoStage === 1) {
        avatar = isB ? c.iconB : c.iconA;
        statusWord = isB ? `剩 ${remainGround}` : "飞起 0";
        legDotsText = isB ? "●".repeat(remainGround) : "✨ 腾空";
      } else {
        avatar = isB ? c.iconB : c.iconA;
        statusWord = isB ? c.nameB : c.nameA;
        legDotsText = isB ? `${c.legsB} 条` : `${c.legsA} 条`;
      }

      const token = el(
        "div",
        {
          className: `cr-animal-token${demoStage >= 1 ? (isB ? " is-kind-b" : " is-kind-a is-lifted") : ""}`,
        },
        [
          el("span", { className: "cr-token-emoji", text: avatar }),
          el("span", { className: "cr-token-label", text: statusWord }),
          legDotsText ? el("span", { className: "cr-token-legs", text: legDotsText }) : null,
        ],
      );
      if (demoStage > 0) {
        triggerPopAnimation(token);
      }
      pen.appendChild(token);
    });

    const explainCard = el("div", { className: "cr-demo-explain" });
    const stepText = el("p", { className: "cr-demo-step-text" });
    if (demoStage === 0) {
      ruby.bind(
        stepText,
        `第 1 步：围栏里有 ${c.totalItems} ${c.headLabel}、${c.totalMeasure} ${c.measureLabel}。不知道各自有几${c.itemUnit}？快点击下面「📣 吹口哨抬腿」看看会发生什么神奇的事情！`,
      );
    } else if (demoStage === 1) {
      ruby.bind(
        stepText,
        `第 2 步：听口哨！所有成员先${c.liftVerb}！一共收起 ${c.totalItems} × ${c.legsA} = ${sim.liftedTotal} ${c.measureLabel}，地上只剩下 ${c.totalMeasure} - ${sim.liftedTotal} = ${sim.remainingMeasure} ${c.measureLabel}——这些全都是「${c.nameB}」多出来的！`,
      );
    } else {
      ruby.bind(
        stepText,
        `第 3 步（破案啦！）：每${c.itemUnit}${c.nameB}在地上多留 ${sim.remainingPerB}，所以 ${c.nameB} = ${sim.remainingMeasure} ÷ ${sim.remainingPerB} = ${c.countB} ${c.itemUnit}，${c.nameA} = ${c.totalItems} - ${c.countB} = ${c.countA} ${c.itemUnit}！`,
      );
    }
    explainCard.appendChild(stepText);

    const btnRow = el("div", { className: "cr-demo-actions" });
    if (demoStage === 0) {
      btnRow.appendChild(
        el("button", {
          type: "button",
          className: "btn btn-primary btn-lg",
          text: `📣 吹口哨：全部${c.legsA === 2 ? "抬起 2 条腿" : "先算成" + c.nameA}！`,
          onclick: () => {
            demoStage = 1;
            playToggleSound(true);
            renderStage();
          },
        }),
      );
    } else if (demoStage === 1) {
      btnRow.appendChild(
        el("button", {
          type: "button",
          className: "btn btn-primary btn-lg",
          text: `✨ 算一算：${sim.remainingMeasure} ÷ ${sim.remainingPerB} 揭晓答案！`,
          onclick: () => {
            demoStage = 2;
            playCorrectSound();
            launchCelebration();
            renderStage();
          },
        }),
      );
    } else {
      btnRow.appendChild(
        el("button", {
          type: "button",
          className: "btn btn-primary",
          text: "🎲 再变一笼动物！",
          onclick: () => loadNewCase({ forMode: "demo" }),
        }),
      );
      btnRow.appendChild(
        el("button", {
          type: "button",
          className: "btn btn-secondary",
          text: "🕵️ 我学会了，去闯关！",
          onclick: () => loadNewCase({ forMode: "challenge" }),
        }),
      );
    }

    if (demoStage > 0 && demoStage < 2) {
      btnRow.appendChild(
        el("button", {
          type: "button",
          className: "btn btn-ghost",
          text: "🎲 换一笼",
          onclick: () => loadNewCase({ forMode: "demo" }),
        }),
      );
    }

    stageCard.append(clueRow, pen, explainCard, btnRow);
  }

  function renderChallengeView() {
    const c = currentCase;

    const diffRow = el("div", { className: "playground-pill-bar cr-diff-row" });
    DIFFICULTIES.forEach((item) => {
      diffRow.appendChild(
        el("button", {
          type: "button",
          className: difficulty === item.key ? "select-chip is-selected" : "select-chip",
          text: item.label,
          onclick: () => {
            if (difficulty !== item.key) loadNewCase({ nextDiff: item.key });
          },
        }),
      );
    });

    const promptCard = el("div", { className: "cr-story-prompt" });
    const storyLine = el("p", { className: "cr-story-text" });
    ruby.bind(storyLine, c.prompt);
    const clueRow = el("div", { className: "cr-clue-row" }, [
      el("span", { className: "pill pill-star", text: `🎯 ${c.totalTargetLabel}：${c.totalItems} ${c.itemUnit}` }),
      el("span", { className: "pill pill-timer", text: `🐾 ${c.measureTargetLabel}：${c.totalMeasure}` }),
    ]);
    promptCard.append(storyLine, clueRow);

    const feedbackTextEl = el("p", { className: "tf-feedback-line" });
    const feedbackBox = el("div", { className: "feedback-box is-hidden" }, [feedbackTextEl]);
    const sumPreview = el("div", { className: "cr-guess-summary" });

    function updateGuessSummary() {
      const sumItems = guessA + guessB;
      const diff = sumItems - c.totalItems;
      const status =
        diff === 0
          ? `✅ 已选总数 ${sumItems} ${c.itemUnit}（与题目一致）`
          : diff > 0
            ? `已选总数 ${sumItems} ${c.itemUnit}（比 ${c.totalItems} 多 ${diff}）`
            : `已选总数 ${sumItems} ${c.itemUnit}（比 ${c.totalItems} 少 ${-diff}）`;
      ruby.bind(sumPreview, status);
    }

    function buildStepper(icon, name, legsCount, unitMeasure, getVal, setVal) {
      const numInput = el("input", {
        type: "number",
        min: "0",
        max: String(Math.max(50, c.totalItems + 10)),
        className: "cr-stepper-input",
        value: String(getVal()),
        "aria-label": `${name}数量`,
      });
      numInput.addEventListener("input", () => {
        const parsed = Number.parseInt(numInput.value, 10);
        setVal(Number.isFinite(parsed) && parsed >= 0 ? parsed : 0);
        updateGuessSummary();
      });

      const syncVal = (nextVal) => {
        const safe = Math.max(0, nextVal);
        setVal(safe);
        numInput.value = String(safe);
        updateGuessSummary();
        playToggleSound(true);
      };

      return el("div", { className: "cr-stepper-card" }, [
        el("div", { className: "cr-stepper-head" }, [
          el("span", { className: "cr-stepper-icon", text: icon }),
          el("div", { className: "cr-stepper-meta" }, [
            el("strong", { text: name }),
            el("span", { className: "cr-stepper-sub", text: `每${c.itemUnit} ${legsCount} ${unitMeasure}` }),
          ]),
        ]),
        el("div", { className: "cr-stepper-controls" }, [
          el("button", {
            type: "button",
            className: "cr-step-btn",
            text: "－",
            disabled: solvedChallenge,
            onclick: () => syncVal(getVal() - 1),
          }),
          numInput,
          el("button", {
            type: "button",
            className: "cr-step-btn",
            text: "＋",
            disabled: solvedChallenge,
            onclick: () => syncVal(getVal() + 1),
          }),
        ]),
      ]);
    }

    const steppersRow = el("div", { className: "cr-steppers-grid" }, [
      buildStepper(c.iconA, c.nameA, c.legsA, c.perUnitLabel, () => guessA, (v) => {
        guessA = v;
      }),
      buildStepper(c.iconB, c.nameB, c.legsB, c.perUnitLabel, () => guessB, (v) => {
        guessB = v;
      }),
    ]);
    updateGuessSummary();

    const stepsBox = el("div", { className: showSteps ? "tf-hint-box is-solution" : "tf-hint-box is-hidden" });
    if (showSteps) {
      const title = el("strong", { text: "📖 假设法解题步骤：" });
      stepsBox.appendChild(title);
      c.steps.forEach((st) => {
        const line = el("div", { className: "tf-solution-step" });
        ruby.bind(line, st);
        stepsBox.appendChild(line);
      });
    }

    const submitBtn = el("button", {
      type: "button",
      className: "btn btn-primary btn-lg",
      text: solvedChallenge ? "🎉 已破案！" : "🔍 提交破案！",
      disabled: solvedChallenge,
      onclick: () => {
        const diag = diagnoseChickenRabbitGuess(c, guessA, guessB);
        if (!diag.valid) {
          playWrongSound();
          feedbackBox.className = "feedback-box feedback-warn";
          ruby.bind(feedbackTextEl, diag.feedbackText);
          return;
        }
        if (diag.isCorrect) {
          solvedChallenge = true;
          stats = recordPlaygroundWin("chicken-rabbit");
          headerCtrl.setWinsText(`🏅 破案 ${stats.chickenRabbitWins} 起`);
          playCorrectSound();
          setTimeout(() => playFinishSound(), 220);
          launchCelebration();
          showFloatingStar("🎉 破案成功！", stageCard);
          feedbackBox.className = "feedback-box feedback-correct";
          ruby.bind(feedbackTextEl, `🎉 ${diag.feedbackText}`);
          showSteps = true;
          renderStage();
        } else {
          playWrongSound();
          feedbackBox.className = "feedback-box feedback-warn";
          ruby.bind(feedbackTextEl, `💡 ${diag.feedbackText}`);
        }
      },
    });

    const toggleStepsBtn = el("button", {
      type: "button",
      className: "btn btn-secondary",
      text: showSteps ? "🙈 收起思路" : "💡 看看假设法思路",
      onclick: () => {
        showSteps = !showSteps;
        playToggleSound(showSteps);
        renderStage();
      },
    });

    const nextCaseBtn = el("button", {
      type: "button",
      className: solvedChallenge ? "btn btn-primary" : "btn btn-ghost",
      text: solvedChallenge ? "🎲 挑战下一案 →" : "🎲 换一题",
      onclick: () => loadNewCase({ forMode: "challenge" }),
    });

    const actionRow = el("div", { className: "tf-actions-bar" }, [
      submitBtn,
      toggleStepsBtn,
      nextCaseBtn,
    ]);

    if (solvedChallenge) {
      feedbackBox.className = "feedback-box feedback-correct";
      ruby.bind(
        feedbackTextEl,
        `🎉 破案成功！${c.countA} ${c.itemUnit}${c.nameA} + ${c.countB} ${c.itemUnit}${c.nameB}，完全正确！`,
      );
    }

    stageCard.append(diffRow, promptCard, steppersRow, sumPreview, actionRow, feedbackBox, stepsBox);
  }

  function renderStage() {
    clearChildren(stageCard);
    if (mode === "demo") {
      renderDemoView();
    } else {
      renderChallengeView();
    }
  }

  function renderAll() {
    renderModeTabs();
    renderScenarioBar();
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
