import {
  launchCelebration,
  playCorrectSound,
  playFinishSound,
  playToggleSound,
  playWrongSound,
  showFloatingStar,
} from "./feedback.js?v=ab4de8976b";
import {
  buildPlaygroundHeader,
  createRubyBinder,
  loadPlaygroundStats,
  recordPlaygroundWin,
} from "./playground_shared.js?v=ab4de8976b";
import {
  TREE_MODES,
  diagnoseTreeLineGuess,
  generateTreeLineCase,
} from "./tree_line_engine.js?v=ab4de8976b";
import { clearChildren, el, triggerPopAnimation } from "./utils.js?v=ab4de8976b";

export function mountTreeLineView(container, { onBackHome } = {}) {
  clearChildren(container);

  let modeKey = "both_ends";
  let currentCase = generateTreeLineCase(modeKey);
  let plantedSlots = 0; // animated planting counter in visual helper
  let guessCount = currentCase.intervals;
  let solved = false;
  let showSteps = false;
  let stats = loadPlaygroundStats();

  const root = el("div", { className: "playground-layout tree-layout" });
  const ruby = createRubyBinder(root);
  const headerCtrl = buildPlaygroundHeader({
    title: "🌳 植树与间隔小剧场",
    winsBadgeText: `🏅 过关 ${stats.treeWins} 题`,
    onBackHome,
  });

  if (typeof document !== "undefined" && document.body?.classList) {
    document.body.classList.add("is-quiz-mode");
  }

  const modeBar = el("div", { className: "playground-pill-bar" });
  const stageCard = el("section", { className: "card cr-stage-card" });
  root.append(headerCtrl.header, modeBar, stageCard);
  container.appendChild(root);

  function loadNewCase(nextMode = modeKey) {
    modeKey = nextMode;
    currentCase = generateTreeLineCase(modeKey);
    plantedSlots = 0;
    guessCount = currentCase.intervals;
    solved = false;
    showSteps = false;
    renderAll();
  }

  function renderModeBar() {
    clearChildren(modeBar);
    Object.values(TREE_MODES).forEach((m) => {
      modeBar.appendChild(
        el("button", {
          type: "button",
          className: modeKey === m.key ? "select-chip is-selected" : "select-chip",
          text: `${m.icon} ${m.label}`,
          onclick: () => {
            if (modeKey !== m.key) {
              playToggleSound(true);
              loadNewCase(m.key);
            }
          },
        }),
      );
    });
  }

  function buildRoadDiagram() {
    const c = currentCase;
    const roadWrap = el("div", { className: "tree-road-stage" });
    const formulaTag = el("div", { className: "cr-clue-row" }, [
      el("span", { className: "pill pill-star", text: `📏 总长：${c.roadLen} 米` }),
      el("span", { className: "pill pill-timer", text: `📐 每隔：${c.stepLen} 米` }),
      el("span", { className: "pill cr-rule-pill", text: `💡 ${c.formulaHint}` }),
    ]);

    const slotsRow = el("div", {
      className: c.modeKey === "circle" ? "tree-slots-track is-circle" : "tree-slots-track",
    });

    // Show interactive visual markers for intervals & planted trees up to plantedSlots
    const totalPositions = c.intervals + 1;
    for (let pos = 0; pos < totalPositions; pos += 1) {
      let hasSpot = false;
      if (c.modeKey === "both_ends") hasSpot = true;
      else if (c.modeKey === "one_end") hasSpot = pos > 0;
      else if (c.modeKey === "circle") hasSpot = pos < c.intervals;
      else hasSpot = pos > 0 && pos < c.intervals;

      const isPlanted = hasSpot && plantedSlots > pos;
      const pointEl = el(
        "span",
        {
          className: `tree-node-marker${hasSpot ? (isPlanted ? " is-planted" : " is-slot") : " is-blocked"}`,
        },
        [
          el("span", {
            className: "tree-node-emoji",
            text: !hasSpot ? "🚧" : isPlanted ? c.icon : "🕳️",
          }),
        ],
      );
      if (isPlanted) triggerPopAnimation(pointEl);
      slotsRow.appendChild(pointEl);

      if (pos < c.intervals) {
        slotsRow.appendChild(
          el("span", { className: "tree-gap-seg", text: `${c.stepLen}m` }),
        );
      }
    }

    const animBtn = el("button", {
      type: "button",
      className: "btn btn-secondary btn-sm",
      text:
        plantedSlots >= totalPositions
          ? "🔄 收起小树重看"
          : `🌱 动画摆摆看（共有 ${c.intervals} 个间隔）`,
      onclick: () => {
        plantedSlots = plantedSlots >= totalPositions ? 0 : totalPositions;
        playToggleSound(true);
        renderStage();
      },
    });

    roadWrap.append(formulaTag, slotsRow, animBtn);
    return roadWrap;
  }

  function renderStage() {
    clearChildren(stageCard);
    const c = currentCase;

    const promptP = el("p", { className: "cr-story-text" });
    ruby.bind(promptP, c.prompt);
    stageCard.appendChild(el("div", { className: "cr-story-prompt" }, [promptP]));
    stageCard.appendChild(buildRoadDiagram());

    const numInput = el("input", {
      type: "number",
      min: "0",
      max: "60",
      className: "cr-stepper-input",
      value: String(guessCount),
      "aria-label": "输入棵数答案",
    });
    numInput.addEventListener("input", () => {
      const p = Number.parseInt(numInput.value, 10);
      guessCount = Number.isFinite(p) && p >= 0 ? p : 0;
    });

    const stepperRow = el("div", { className: "cr-stepper-card tree-answer-stepper" }, [
      el("strong", { text: `${c.icon} 你的答案（${c.modeKey === "circle" ? "盆" : c.modeKey === "neither_end" ? "个" : "棵"}）：` }),
      el("div", { className: "cr-stepper-controls" }, [
        el("button", {
          type: "button",
          className: "cr-step-btn",
          text: "－",
          disabled: solved,
          onclick: () => {
            guessCount = Math.max(0, guessCount - 1);
            numInput.value = String(guessCount);
            playToggleSound(true);
          },
        }),
        numInput,
        el("button", {
          type: "button",
          className: "cr-step-btn",
          text: "＋",
          disabled: solved,
          onclick: () => {
            guessCount += 1;
            numInput.value = String(guessCount);
            playToggleSound(true);
          },
        }),
      ]),
    ]);
    stageCard.appendChild(stepperRow);

    const feedbackTextEl = el("p", { className: "tf-feedback-line" });
    const feedbackBox = el("div", { className: "feedback-box is-hidden" }, [feedbackTextEl]);

    const submitBtn = el("button", {
      type: "button",
      className: "btn btn-primary btn-lg",
      text: solved ? "🎉 答对啦！" : "🔍 提交答案",
      disabled: solved,
      onclick: () => {
        const res = diagnoseTreeLineGuess(c, guessCount);
        if (res.isCorrect) {
          solved = true;
          plantedSlots = c.intervals + 1;
          showSteps = true;
          stats = recordPlaygroundWin("tree");
          headerCtrl.setWinsText(`🏅 过关 ${stats.treeWins} 题`);
          playCorrectSound();
          setTimeout(() => playFinishSound(), 200);
          launchCelebration();
          showFloatingStar("🌳 种对啦！", stageCard);
          renderStage();
        } else {
          playWrongSound();
          feedbackBox.className = "feedback-box feedback-warn";
          ruby.bind(feedbackTextEl, `💡 ${res.feedbackText}`);
        }
      },
    });

    const toggleStepsBtn = el("button", {
      type: "button",
      className: "btn btn-secondary",
      text: showSteps ? "🙈 收起口诀" : "💡 看解题口诀",
      onclick: () => {
        showSteps = !showSteps;
        playToggleSound(showSteps);
        renderStage();
      },
    });

    const nextBtn = el("button", {
      type: "button",
      className: solved ? "btn btn-primary" : "btn btn-ghost",
      text: solved ? "🎲 下一题 →" : "🎲 换一题",
      onclick: () => loadNewCase(modeKey),
    });

    stageCard.appendChild(el("div", { className: "tf-actions-bar" }, [submitBtn, toggleStepsBtn, nextBtn]));

    if (solved) {
      feedbackBox.className = "feedback-box feedback-correct";
      ruby.bind(
        feedbackTextEl,
        `🎉 太棒了！${c.roadLen} ÷ ${c.stepLen} = ${c.intervals} 个间隔，答案是 ${c.expectedTrees}！`,
      );
    }
    stageCard.appendChild(feedbackBox);

    if (showSteps) {
      const box = el("div", { className: "tf-hint-box is-solution" }, [
        el("strong", { text: `📖 ${c.label}秘诀（${c.formulaHint}）：` }),
      ]);
      c.steps.forEach((st) => {
        const line = el("div", { className: "tf-solution-step" });
        ruby.bind(line, st);
        box.appendChild(line);
      });
      stageCard.appendChild(box);
    }
  }

  function renderAll() {
    renderModeBar();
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
