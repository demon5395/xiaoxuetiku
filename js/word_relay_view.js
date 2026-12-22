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
import { speakText } from "./tts_helper.js?v=cf07de11a5";
import { clearChildren, el } from "./utils.js?v=cf07de11a5";
import {
  FLY_FLOWER_KEYWORDS,
  buildIdiomChoices,
  getPoemRoundsByKeyword,
  startIdiomChain,
} from "./word_relay_engine.js?v=cf07de11a5";

export function mountWordRelayView(container, { onBackHome } = {}) {
  clearChildren(container);

  let mode = "poem"; // "poem" | "idiom"
  let kwKey = "春";
  let poemRounds = getPoemRoundsByKeyword(kwKey);
  let poemIdx = 0;
  let poemGraded = false;
  let poemPicked = "";

  let currentIdiom = startIdiomChain();
  let idiomChainHistory = [currentIdiom.idiom];
  let idiomChoices = buildIdiomChoices(currentIdiom.idiom, { excludeUsed: new Set(idiomChainHistory) });
  let idiomGraded = false;
  let idiomPicked = "";
  let stats = loadPlaygroundStats();

  const root = el("div", { className: "playground-layout relay-layout" });
  const ruby = createRubyBinder(root);
  const headerCtrl = buildPlaygroundHeader({
    title: "🏮 诗词飞花令 · 成语接龙赛",
    winsBadgeText: `🏆 闯关 ${stats.relayWins} 轮`,
    onBackHome,
  });

  if (typeof document !== "undefined" && document.body?.classList) {
    document.body.classList.add("is-quiz-mode");
  }

  const modeBar = el("div", { className: "playground-pill-bar" });
  const stageCard = el("section", { className: "card cr-stage-card" });
  root.append(headerCtrl.header, modeBar, stageCard);
  container.appendChild(root);

  function renderModeBar() {
    clearChildren(modeBar);
    [
      { key: "poem", label: "🌸 诗词飞花令" },
      { key: "idiom", label: "🐉 成语接龙赛" },
    ].forEach((m) => {
      modeBar.appendChild(
        el("button", {
          type: "button",
          className: mode === m.key ? "select-chip is-selected" : "select-chip",
          text: m.label,
          onclick: () => {
            if (mode !== m.key) {
              mode = m.key;
              playToggleSound(true);
              renderAll();
            }
          },
        }),
      );
    });
  }

  function renderPoemStage() {
    const kwBar = el("div", { className: "playground-pill-bar" });
    FLY_FLOWER_KEYWORDS.forEach((kw) => {
      kwBar.appendChild(
        el("button", {
          type: "button",
          className: kwKey === kw.key ? "select-chip is-selected" : "select-chip",
          text: kw.label,
          onclick: () => {
            kwKey = kw.key;
            poemRounds = getPoemRoundsByKeyword(kwKey);
            poemIdx = 0;
            poemGraded = false;
            poemPicked = "";
            playToggleSound(true);
            renderStage();
          },
        }),
      );
    });
    stageCard.appendChild(kwBar);

    const item = poemRounds[poemIdx % poemRounds.length];
    const promptBox = el("div", { className: "cr-story-prompt" });
    const titleEl = el("span", { className: "pill cr-rule-pill" });
    ruby.bind(titleEl, `${item.title} · 第 ${poemIdx + 1}/${poemRounds.length} 首`);
    const lineEl = el("p", { className: "cr-story-text relay-poem-line" });
    ruby.bind(lineEl, item.prefix);
    const speakBtn = el("button", {
      type: "button",
      className: "btn btn-ghost btn-sm",
      text: "🔊 朗读古诗",
      onclick: () => speakText(item.explanation.replace("原句：", ""), { lang: "zh-CN", rate: 0.85 }),
    });
    promptBox.append(el("div", { className: "cr-clue-row" }, [titleEl, speakBtn]), lineEl);
    stageCard.appendChild(promptBox);

    const feedbackTextEl = el("p", { className: "tf-feedback-line" });
    const feedbackBox = el("div", { className: "feedback-box is-hidden" }, [feedbackTextEl]);

    const optsGrid = el("div", { className: "relay-options-grid" });
    item.options.forEach((opt) => {
      let cls = "option-card relay-opt-btn";
      if (poemGraded) {
        if (opt === item.answer) cls += " is-correct";
        else if (opt === poemPicked) cls += " is-gentle-wrong";
      }
      const optSpan = el("span", { className: "option-text" });
      ruby.bind(optSpan, opt);
      optsGrid.appendChild(
        el(
          "button",
          {
            type: "button",
            className: cls,
            disabled: poemGraded,
            onclick: () => {
              poemGraded = true;
              poemPicked = opt;
              if (opt === item.answer) {
                stats = recordPlaygroundWin("relay");
                headerCtrl.setWinsText(`🏆 闯关 ${stats.relayWins} 轮`);
                playCorrectSound();
                launchCelebration();
                showFloatingStar("🌸 诗韵大王！", stageCard);
              } else {
                playWrongSound();
              }
              renderStage();
            },
          },
          [optSpan],
        ),
      );
    });
    stageCard.appendChild(optsGrid);

    if (poemGraded) {
      const ok = poemPicked === item.answer;
      feedbackBox.className = ok ? "feedback-box feedback-correct" : "feedback-box feedback-warn";
      ruby.bind(feedbackTextEl, `${ok ? "🎉 对啦！" : "💡 再记一记："}${item.explanation}`);
      stageCard.appendChild(feedbackBox);
      stageCard.appendChild(
        el("div", { className: "tf-actions-bar" }, [
          el("button", {
            type: "button",
            className: "btn btn-primary",
            text: poemIdx + 1 < poemRounds.length ? "🌸 下一首诗 →" : "🔄 再飞一轮",
            onclick: () => {
              poemIdx = (poemIdx + 1) % poemRounds.length;
              poemGraded = false;
              poemPicked = "";
              renderStage();
            },
          }),
        ]),
      );
    }
  }

  function resetIdiomGame() {
    currentIdiom = startIdiomChain();
    idiomChainHistory = [currentIdiom.idiom];
    idiomChoices = buildIdiomChoices(currentIdiom.idiom, { excludeUsed: new Set(idiomChainHistory) });
    idiomGraded = false;
    idiomPicked = "";
    renderStage();
  }

  function renderIdiomStage() {
    const dragonRow = el("div", { className: "relay-dragon-track" }, [
      el("span", { className: "pill pill-star", text: `🐉 已接龙 ${idiomChainHistory.length} 节` }),
      el("span", { className: "pill pill-timer", text: `🎯 接「${currentIdiom.idiom.slice(-1)}」开头的成语` }),
    ]);
    stageCard.appendChild(dragonRow);

    const cardBox = el("div", { className: "cr-story-prompt" });
    const headWord = el("p", { className: "cr-story-text relay-idiom-word" });
    ruby.bind(headWord, `${currentIdiom.idiom}（释义：${currentIdiom.meaning}）`);
    const speakBtn = el("button", {
      type: "button",
      className: "btn btn-ghost btn-sm",
      text: "🔊 读成语",
      onclick: () => speakText(currentIdiom.idiom, { lang: "zh-CN" }),
    });
    cardBox.append(headWord, speakBtn);
    stageCard.appendChild(cardBox);

    if (!idiomChoices) {
      stageCard.appendChild(
        el("button", {
          type: "button",
          className: "btn btn-primary",
          text: "🐉 开启新一轮接龙！",
          onclick: resetIdiomGame,
        }),
      );
      return;
    }

    const optsGrid = el("div", { className: "relay-options-grid is-idioms" });
    idiomChoices.options.forEach((opt) => {
      let cls = "option-card relay-opt-btn";
      if (idiomGraded) {
        if (opt === idiomChoices.answer) cls += " is-correct";
        else if (opt === idiomPicked) cls += " is-gentle-wrong";
      }
      const spanEl = el("span", { className: "option-text" });
      ruby.bind(spanEl, opt);
      optsGrid.appendChild(
        el(
          "button",
          {
            type: "button",
            className: cls,
            disabled: idiomGraded,
            onclick: () => {
              idiomGraded = true;
              idiomPicked = opt;
              if (opt === idiomChoices.answer) {
                stats = recordPlaygroundWin("relay");
                headerCtrl.setWinsText(`🏆 闯关 ${stats.relayWins} 轮`);
                playCorrectSound();
                if (idiomChainHistory.length >= 4) playFinishSound();
                launchCelebration();
                showFloatingStar("🐉 接上啦！", stageCard);
              } else {
                playWrongSound();
              }
              renderStage();
            },
          },
          [spanEl],
        ),
      );
    });
    stageCard.appendChild(optsGrid);

    const feedbackTextEl = el("p", { className: "tf-feedback-line" });
    const feedbackBox = el("div", { className: "feedback-box is-hidden" }, [feedbackTextEl]);

    if (idiomGraded) {
      const ok = idiomPicked === idiomChoices.answer;
      feedbackBox.className = ok ? "feedback-box feedback-correct" : "feedback-box feedback-warn";
      ruby.bind(
        feedbackTextEl,
        ok
          ? `🎉 接龙成功！「${idiomChoices.answer}」：${idiomChoices.meaning}`
          : `💡 应该用「${idiomChoices.tailChar}」开头的「${idiomChoices.answer}」（${idiomChoices.meaning}）`,
      );
      stageCard.appendChild(feedbackBox);
      stageCard.appendChild(
        el("div", { className: "tf-actions-bar" }, [
          el("button", {
            type: "button",
            className: "btn btn-primary",
            text: "🐉 继续往下接！",
            onclick: () => {
              currentIdiom = { idiom: idiomChoices.answer, meaning: idiomChoices.meaning };
              idiomChainHistory.push(currentIdiom.idiom);
              idiomChoices = buildIdiomChoices(currentIdiom.idiom, {
                excludeUsed: new Set(idiomChainHistory),
              });
              idiomGraded = false;
              idiomPicked = "";
              if (!idiomChoices) resetIdiomGame();
              else renderStage();
            },
          }),
          el("button", {
            type: "button",
            className: "btn btn-ghost",
            text: "🔄 换新龙头",
            onclick: resetIdiomGame,
          }),
        ]),
      );
    }
  }

  function renderStage() {
    clearChildren(stageCard);
    if (mode === "poem") renderPoemStage();
    else renderIdiomStage();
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
