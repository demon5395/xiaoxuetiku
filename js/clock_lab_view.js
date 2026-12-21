import {
  checkClockChallenge,
  describeClockFriendly,
  formatClockCn,
  formatClockDigital,
  generateClockChallenge,
  stepClockTime,
} from "./clock_lab_engine.js?v=ab4de8976b";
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
import { speakText } from "./tts_helper.js?v=ab4de8976b";
import { clearChildren, createClockFigure, el } from "./utils.js?v=ab4de8976b";

const CLOCK_MODES = [
  { key: "explore", label: "✋ 自由拨表" },
  { key: "set", label: "🎯 拨到指定时间" },
  { key: "elapsed", label: "⏩ 过了几分钟" },
  { key: "read", label: "👀 看表认时间" },
];

export function mountClockLabView(container, { onBackHome } = {}) {
  clearChildren(container);

  let mode = "explore";
  let stats = loadPlaygroundStats();
  let hour = 3;
  let minute = 0;
  let challenge = null;
  let readAnswerHour = 3;
  let readAnswerMin = 0;
  let solved = false;

  const root = el("div", { className: "playground-layout clock-layout" });
  const ruby = createRubyBinder(root);
  const headerCtrl = buildPlaygroundHeader({
    title: "🕒 认钟表 · 时间拨盘实验室",
    winsBadgeText: `🏆 掌握 ${stats.clockWins} 关`,
    onBackHome,
  });

  if (typeof document !== "undefined" && document.body?.classList) {
    document.body.classList.add("is-quiz-mode");
  }

  const modeBar = el("div", { className: "playground-pill-bar" });
  const stageCard = el("section", { className: "card cr-stage-card" });
  root.append(headerCtrl.header, modeBar, stageCard);
  container.appendChild(root);

  function switchMode(nextMode) {
    mode = nextMode;
    solved = false;
    if (mode === "explore") {
      challenge = null;
      hour = 3;
      minute = 30;
    } else {
      challenge = generateClockChallenge(mode);
      hour = challenge.displayHour;
      minute = challenge.displayMinute;
      readAnswerHour = 12;
      readAnswerMin = 0;
    }
    renderAll();
  }

  function adjustDial(deltaMin) {
    if (solved && mode !== "explore") return;
    if (mode === "read") {
      const stepped = stepClockTime(readAnswerHour, readAnswerMin, deltaMin);
      readAnswerHour = stepped.hour;
      readAnswerMin = stepped.minute;
    } else {
      const stepped = stepClockTime(hour, minute, deltaMin);
      hour = stepped.hour;
      minute = stepped.minute;
    }
    playToggleSound(true);
    renderStage();
  }

  function renderModeBar() {
    clearChildren(modeBar);
    CLOCK_MODES.forEach((m) => {
      modeBar.appendChild(
        el("button", {
          type: "button",
          className: mode === m.key ? "select-chip is-selected" : "select-chip",
          text: m.label,
          onclick: () => {
            playToggleSound(true);
            switchMode(m.key);
          },
        }),
      );
    });
  }

  function renderStage() {
    clearChildren(stageCard);

    if (challenge) {
      const promptP = el("p", { className: "cr-story-text" });
      ruby.bind(promptP, challenge.prompt);
      stageCard.appendChild(el("div", { className: "cr-story-prompt" }, [promptP]));
    } else {
      const tipP = el("p", { className: "tf-guide-text" });
      ruby.bind(
        tipP,
        "点点下面加减按钮转动时针和分针，听一听表盘现在报出的是几点几分！",
      );
      stageCard.appendChild(tipP);
    }

    const clockWrap = el("div", { className: "clock-lab-dial-wrap" });
    const fig = createClockFigure({ type: "clock", hour, minute }, 220, {
      caption: "橙色短针 = 时针 · 蓝色长针 = 分针",
    });
    if (fig) clockWrap.appendChild(fig);

    const readoutPill = el("div", { className: "clock-digital-readout" });
    if (mode === "explore" || solved) {
      readoutPill.append(
        el("span", { className: "clock-digital-main", text: formatClockDigital(hour, minute) }),
        el("span", {
          className: "clock-digital-sub",
          text: `${formatClockCn(hour, minute)}（${describeClockFriendly(hour, minute)}）`,
        }),
      );
    } else if (mode === "set" || mode === "elapsed") {
      readoutPill.append(
        el("span", { className: "clock-digital-main", text: formatClockDigital(hour, minute) }),
        el("span", { className: "clock-digital-sub", text: `当前表盘：${formatClockCn(hour, minute)}` }),
      );
    } else {
      readoutPill.append(
        el("span", {
          className: "clock-digital-main",
          text: formatClockDigital(readAnswerHour, readAnswerMin),
        }),
        el("span", {
          className: "clock-digital-sub",
          text: `你猜的时间：${formatClockCn(readAnswerHour, readAnswerMin)}`,
        }),
      );
    }

    const speakBtn = el("button", {
      type: "button",
      className: "btn btn-ghost btn-sm",
      text: "🔊 读出时间",
      onclick: () => {
        const h = mode === "read" && !solved ? readAnswerHour : hour;
        const m = mode === "read" && !solved ? readAnswerMin : minute;
        speakText(`现在是${formatClockCn(h, m)}`, { lang: "zh-CN" });
      },
    });
    readoutPill.appendChild(speakBtn);
    clockWrap.appendChild(readoutPill);
    stageCard.appendChild(clockWrap);

    const controlSteps = [
      { label: "-1小时", delta: -60 },
      { label: "+1小时", delta: 60 },
      { label: "-15分", delta: -15 },
      { label: "-5分", delta: -5 },
      { label: "+5分", delta: 5 },
      { label: "+15分", delta: 15 },
    ];
    const controlsGrid = el("div", { className: "clock-controls-grid" });
    controlSteps.forEach((btnDef) => {
      controlsGrid.appendChild(
        el("button", {
          type: "button",
          className: "btn btn-secondary clock-step-btn",
          text: btnDef.label,
          disabled: solved && mode !== "explore",
          onclick: () => adjustDial(btnDef.delta),
        }),
      );
    });
    stageCard.appendChild(controlsGrid);

    if (challenge) {
      const feedbackTextEl = el("p", { className: "tf-feedback-line" });
      const feedbackBox = el("div", { className: "feedback-box is-hidden" }, [feedbackTextEl]);

      const checkBtn = el("button", {
        type: "button",
        className: "btn btn-primary btn-lg",
        text: solved ? "🎉 已答对！" : "🔍 检查时间对不对",
        disabled: solved,
        onclick: () => {
          const uh = mode === "read" ? readAnswerHour : hour;
          const um = mode === "read" ? readAnswerMin : minute;
          const res = checkClockChallenge(challenge, uh, um);
          if (res.isCorrect) {
            solved = true;
            stats = recordPlaygroundWin("clock");
            headerCtrl.setWinsText(`🏆 掌握 ${stats.clockWins} 关`);
            playCorrectSound();
            setTimeout(() => playFinishSound(), 200);
            launchCelebration();
            showFloatingStar("🕒 拨准啦！", clockWrap);
            renderStage();
          } else {
            playWrongSound();
            feedbackBox.className = "feedback-box feedback-warn";
            ruby.bind(feedbackTextEl, `💡 ${res.feedbackText}`);
          }
        },
      });

      const nextBtn = el("button", {
        type: "button",
        className: solved ? "btn btn-primary" : "btn btn-ghost",
        text: solved ? "🎲 下一关 →" : "🎲 换一题",
        onclick: () => switchMode(mode),
      });

      stageCard.appendChild(el("div", { className: "tf-actions-bar" }, [checkBtn, nextBtn]));
      if (solved) {
        feedbackBox.className = "feedback-box feedback-correct";
        ruby.bind(feedbackTextEl, `🎉 拨得一点不差！${challenge.explanation}`);
      }
      stageCard.appendChild(feedbackBox);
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
