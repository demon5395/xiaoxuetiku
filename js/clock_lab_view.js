import {
  checkClockChallenge,
  describeClockFriendly,
  formatClockCn,
  formatClockDigital,
  generateClockChallenge,
  stepClockTime,
  updateClockFromPointer,
} from "./clock_lab_engine.js?v=f875a54271";
import {
  launchCelebration,
  playCorrectSound,
  playFinishSound,
  playToggleSound,
  playWrongSound,
  showFloatingStar,
} from "./feedback.js?v=f875a54271";
import {
  buildPlaygroundHeader,
  createRubyBinder,
  loadPlaygroundStats,
  recordPlaygroundWin,
} from "./playground_shared.js?v=f875a54271";
import { speakText } from "./tts_helper.js?v=f875a54271";
import { clearChildren, el, loadClockDialImage, renderClockCanvas } from "./utils.js?v=f875a54271";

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
  let dialImg = null;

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

  loadClockDialImage().then((img) => {
    dialImg = img;
    if (root.isConnected) renderStage();
  });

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
        "用手指按住表盘直接拖动时针/分针，或点下方加减按钮，听一听现在是几点几分！",
      );
      stageCard.appendChild(tipP);
    }

    const canDragDial = mode !== "read" && (!solved || mode === "explore");
    const canvas = el("canvas", {
      className: canDragDial ? "clock-canvas clock-interactive" : "clock-canvas",
      width: 220,
      height: 220,
      "aria-label": "可拖动交互时钟表盘",
    });
    renderClockCanvas(canvas, hour, minute, dialImg);

    const readoutMain = el("span", { className: "clock-digital-main" });
    const readoutSub = el("span", { className: "clock-digital-sub" });

    function updateReadoutText() {
      if (mode === "explore" || solved) {
        readoutMain.textContent = formatClockDigital(hour, minute);
        readoutSub.textContent = `${formatClockCn(hour, minute)}（${describeClockFriendly(hour, minute)}）`;
      } else if (mode === "set" || mode === "elapsed") {
        readoutMain.textContent = formatClockDigital(hour, minute);
        readoutSub.textContent = `当前表盘：${formatClockCn(hour, minute)}`;
      } else {
        readoutMain.textContent = formatClockDigital(readAnswerHour, readAnswerMin);
        readoutSub.textContent = `你猜的时间：${formatClockCn(readAnswerHour, readAnswerMin)}`;
      }
    }
    updateReadoutText();

    if (canDragDial) {
      let dragging = false;
      const applyPointer = (ev) => {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dx = ev.clientX - (rect.left + rect.width / 2);
        const dy = ev.clientY - (rect.top + rect.height / 2);
        const next = updateClockFromPointer(hour, minute, dx, dy, rect.width / 2);
        if (next.hour !== hour || next.minute !== minute) {
          hour = next.hour;
          minute = next.minute;
          renderClockCanvas(canvas, hour, minute, dialImg);
          updateReadoutText();
        }
      };
      canvas.addEventListener("pointerdown", (ev) => {
        dragging = true;
        canvas.setPointerCapture?.(ev.pointerId);
        applyPointer(ev);
        playToggleSound(true);
      });
      canvas.addEventListener("pointermove", (ev) => {
        if (dragging) applyPointer(ev);
      });
      const stopDrag = () => {
        dragging = false;
      };
      canvas.addEventListener("pointerup", stopDrag);
      canvas.addEventListener("pointercancel", stopDrag);
    }

    const clockWrap = el("div", { className: "clock-lab-dial-wrap" }, [
      el("div", { className: "clock-visual-wrap" }, [
        canvas,
        el("p", {
          className: "clock-caption",
          text: canDragDial
            ? "👆 按住表盘外圈拨分针、内圈拨时针（橙色短针=时针 · 蓝色长针=分针）"
            : "橙色短针 = 时针 · 蓝色长针 = 分针",
        }),
      ]),
    ]);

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
    const readoutPill = el("div", { className: "clock-digital-readout" }, [
      readoutMain,
      readoutSub,
      speakBtn,
    ]);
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
