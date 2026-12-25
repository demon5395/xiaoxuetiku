import {
  launchCelebration,
  playCorrectSound,
  playTapSound,
  playToggleSound,
  playWrongSound,
  showFloatingStar,
} from "./feedback.js?v=2faded3e36";
import {
  buildPlaygroundHeader,
  createRubyBinder,
  loadPlaygroundStats,
  recordPlaygroundWin,
} from "./playground_shared.js?v=2faded3e36";
import { speakText } from "./tts_helper.js?v=2faded3e36";
import { clearChildren, el, triggerPopAnimation } from "./utils.js?v=2faded3e36";
import {
  WORD_PROBLEM_TOPICS,
  checkWordProblemAnswer,
  computeWordProblemVisualState,
  generateWordProblemCase,
} from "./word_problems_engine.js?v=2faded3e36";

const TOPIC_LIST = Object.values(WORD_PROBLEM_TOPICS);

const VIEW_TABS = [
  { key: "demo", label: "🎬 动画演示" },
  { key: "quiz", label: "🎯 随堂闯关" },
];

export function mountWordProblemsView(container, { onBackHome } = {}) {
  clearChildren(container);

  let stats = loadPlaygroundStats();
  let activeTopicKey = "train_bridge";
  let activeTab = "demo";
  let caseData = generateWordProblemCase(activeTopicKey);
  let currentStep = 0;
  let playTimer = null;
  let quizChosen = null;
  let quizResult = null;
  let quizAwarded = false;
  let showFormulaHint = false;

  const root = el("div", { className: "playground-layout wp-layout" });
  const ruby = createRubyBinder(root);
  const headerCtrl = buildPlaygroundHeader({
    title: "🎪 十大母题动画实验室",
    winsBadgeText: `🏆 答对 ${stats.wordProblemWins || 0} 题`,
    onBackHome,
  });

  if (typeof document !== "undefined" && document.body?.classList) {
    document.body.classList.add("is-quiz-mode");
  }

  const companionNote = el("p", {
    className: "wp-companion-note",
    text: "✨ 加上游乐场里的「🐔 鸡兔同笼」和「🌳 植树问题」，刚好凑齐小学十大经典应用题！",
  });
  const topicBar = el("div", { className: "playground-pill-bar wp-topic-bar" });
  const tabBar = el("div", { className: "playground-pill-bar" });
  const stageCard = el("section", { className: "card cr-stage-card wp-stage-card" });

  root.append(headerCtrl.header, companionNote, topicBar, tabBar, stageCard);
  container.appendChild(root);

  function stopPlayback() {
    if (playTimer !== null) {
      clearInterval(playTimer);
      playTimer = null;
    }
  }

  function loadNewCase(topicKey = activeTopicKey) {
    stopPlayback();
    activeTopicKey = topicKey;
    caseData = generateWordProblemCase(activeTopicKey);
    currentStep = 0;
    quizChosen = null;
    quizResult = null;
    quizAwarded = false;
    showFormulaHint = false;
    renderAll();
  }

  function togglePlayback() {
    if (playTimer !== null) {
      stopPlayback();
      renderStage();
      return;
    }
    if (currentStep >= caseData.totalSteps) {
      currentStep = 0;
    }
    playToggleSound(true);
    const intervalMs = caseData.totalSteps >= 8 ? 650 : 900;
    playTimer = setInterval(() => {
      if (!root.isConnected) {
        stopPlayback();
        return;
      }
      if (currentStep < caseData.totalSteps) {
        currentStep += 1;
        renderStage();
      } else {
        stopPlayback();
        renderStage();
      }
    }, intervalMs);
    renderStage();
  }

  function renderTopicBar() {
    clearChildren(topicBar);
    TOPIC_LIST.forEach((topic) => {
      topicBar.appendChild(
        el("button", {
          type: "button",
          className: activeTopicKey === topic.key ? "select-chip is-selected wp-topic-chip" : "select-chip wp-topic-chip",
          text: `${topic.icon} ${topic.shortName}`,
          onclick: () => {
            if (activeTopicKey !== topic.key) {
              playTapSound();
              loadNewCase(topic.key);
            }
          },
        }),
      );
    });
  }

  function renderTabBar() {
    clearChildren(tabBar);
    VIEW_TABS.forEach((tab) => {
      tabBar.appendChild(
        el("button", {
          type: "button",
          className: activeTab === tab.key ? "select-chip is-selected" : "select-chip",
          text: tab.label,
          onclick: () => {
            if (activeTab !== tab.key) {
              stopPlayback();
              activeTab = tab.key;
              playToggleSound(true);
              renderAll();
            }
          },
        }),
      );
    });
  }

  function buildVisualDiagram(vis) {
    const p = caseData.params;

    if (caseData.topicKey === "surplus_deficit") {
      const maxVal = Math.max(p.total + p.deficit, 1);
      const planAPct = Math.round((p.count * p.a / maxVal) * 100);
      const surplusPct = Math.round((p.surplus / maxVal) * 100);
      const deficitPct = Math.round((p.deficit / maxVal) * 100);
      return el("div", { className: "wp-diagram wp-sd-diagram" }, [
        el("div", { className: "wp-bar-group" }, [
          el("span", { className: "wp-bar-label", text: `方案一（每人 ${p.a} 颗）：分掉 ${p.count * p.a} 颗，剩 ${p.surplus} 颗` }),
          el("div", { className: "wp-stack-track" }, [
            el("div", { className: "wp-stack-seg is-mint", style: { width: `${planAPct}%` }, text: `${p.count}人 × ${p.a}` }),
            el("div", { className: "wp-stack-seg is-gold", style: { width: `${Math.max(surplusPct, 10)}%` }, text: `盈+${p.surplus}` }),
          ]),
        ]),
        el("div", { className: vis.showPlanB ? "wp-bar-group" : "wp-bar-group is-dim" }, [
          el("span", { className: "wp-bar-label", text: `方案二（每人 ${p.b} 颗）：需 ${p.total + p.deficit} 颗，差 ${p.deficit} 颗` }),
          el("div", { className: "wp-stack-track" }, [
            el("div", { className: "wp-stack-seg is-sky", style: { width: `${planAPct + surplusPct}%` }, text: `现有 ${p.total}` }),
            el("div", { className: "wp-stack-seg is-coral is-dashed", style: { width: `${Math.max(deficitPct, 10)}%` }, text: `亏-${p.deficit}` }),
          ]),
        ]),
        vis.showDiffBridge
          ? el("div", { className: "wp-diff-bridge" }, [
              el("span", { className: "pill pill-star", text: `总差额：${p.surplus} + ${p.deficit} = ${p.totalDiff} 颗` }),
              el("span", { className: "pill pill-timer", text: `每份差：${p.b} - ${p.a} = ${p.diff} 颗` }),
            ])
          : null,
        vis.showAnswer
          ? el("div", { className: "wp-answer-banner", text: `🎯 人数 = ${p.totalDiff} ÷ ${p.diff} = ${p.count} 人` })
          : null,
      ]);
    }

    if (caseData.topicKey === "buy_get_free") {
      const baskets = [];
      for (let g = 0; g < p.groups; g += 1) {
        const active = g < vis.packedGroups;
        const icons = [];
        for (let i = 0; i < p.buy; i += 1) icons.push(el("span", { className: "wp-bottle is-paid", text: "🥛" }));
        for (let i = 0; i < p.free; i += 1) icons.push(el("span", { className: "wp-bottle is-free", text: "🎁" }));
        baskets.push(
          el("div", { className: active ? "wp-basket is-active" : "wp-basket" }, [
            el("span", { className: "wp-basket-title", text: `第 ${g + 1} 组（付${p.buy}送${p.free}）` }),
            el("div", { className: "wp-basket-icons" }, icons),
            el("span", { className: "wp-basket-price", text: `${p.buy * p.price} 元` }),
          ]),
        );
      }
      if (p.extra > 0) {
        const extraIcons = Array.from({ length: p.extra }, () =>
          el("span", { className: "wp-bottle is-paid", text: "🥛" }),
        );
        baskets.push(
          el("div", { className: vis.showExtra ? "wp-basket is-extra is-active" : "wp-basket is-extra" }, [
            el("span", { className: "wp-basket-title", text: `零头（${p.extra} 瓶）` }),
            el("div", { className: "wp-basket-icons" }, extraIcons),
            el("span", { className: "wp-basket-price", text: `${p.extra * p.price} 元` }),
          ]),
        );
      }
      return el("div", { className: "wp-diagram" }, [
        el("div", { className: "wp-baskets-grid" }, baskets),
        el("div", { className: "wp-diff-bridge" }, [
          el("span", { className: "pill", text: `已领：${vis.gotSoFar} / ${p.need} 瓶` }),
          el("span", { className: "pill pill-star", text: `当前总价：${vis.costSoFar} 元` }),
        ]),
      ]);
    }

    if (caseData.topicKey === "engineering") {
      return el("div", { className: "wp-diagram wp-sd-diagram" }, [
        buildProgressRow(`甲队（单修 ${p.daysA} 天，每天 1/${p.daysA}）`, vis.pctA, "is-sky"),
        buildProgressRow(`乙队（单修 ${p.daysB} 天，每天 1/${p.daysB}）`, vis.pctB, "is-mint"),
        buildProgressRow(
          `两队合修进度（第 ${vis.step} / ${p.totalDays} 天）`,
          vis.pctTotal,
          vis.pctTotal >= 100 ? "is-gold" : "is-coral",
        ),
      ]);
    }

    if (caseData.topicKey === "tea_making") {
      const total = p.totalTime;
      const pctNum = (val) => Math.max(0, Math.round((val / total) * 100));
      const pct = (val) => `${pctNum(val)}%`;
      const blockLabel = (name, val) => {
        const w = pctNum(val);
        if (w >= 26) return `${name} ${val}分`;
        if (w >= 14) return `${val}分`;
        return "";
      };
      const playheadPct = `${Math.min(100, Math.round((vis.currentTime / total) * 100))}%`;
      return el("div", { className: "wp-diagram wp-gantt-wrap" }, [
        el("div", { className: "wp-gantt-meta" }, [
          el("span", { className: "pill pill-timer", text: `顺着干需 ${p.naiveTime} 分钟` }),
          el("span", { className: "pill pill-star", text: `合理安排仅需 ${p.totalTime} 分钟（省 ${p.savedTime} 分钟）` }),
        ]),
        el("div", { className: "wp-gantt-canvas" }, [
          el("div", { className: "wp-gantt-row" }, [
            el("span", { className: "wp-gantt-name", text: "主线" }),
            el("div", { className: "wp-gantt-lane" }, [
              el("div", { className: "wp-gantt-block is-sky", style: { left: "0%", width: pct(p.washKettle) }, title: `洗壶 ${p.washKettle}分`, text: blockLabel("洗壶", p.washKettle) }),
              el("div", { className: "wp-gantt-block is-mint", style: { left: pct(p.washKettle), width: pct(p.fillWater) }, title: `接水 ${p.fillWater}分`, text: blockLabel("接水", p.fillWater) }),
              el("div", { className: "wp-gantt-block is-coral", style: { left: pct(vis.boilStart), width: pct(p.boil) }, title: `烧水 ${p.boil}分`, text: blockLabel("烧水", p.boil) }),
              el("div", { className: "wp-gantt-block is-gold", style: { left: pct(vis.boilStart + p.midTime), width: pct(p.pourTea) }, title: `沏茶 ${p.pourTea}分`, text: blockLabel("沏茶", p.pourTea) }),
              el("div", { className: "wp-playhead", style: { left: playheadPct } }),
            ]),
          ]),
          el("div", { className: "wp-gantt-row" }, [
            el("span", { className: "wp-gantt-name", text: "并行" }),
            el("div", { className: "wp-gantt-lane" }, [
              el("div", { className: "wp-gantt-block is-purple", style: { left: pct(vis.boilStart), width: pct(p.washCup) }, title: `洗杯 ${p.washCup}分`, text: blockLabel("洗杯", p.washCup) }),
              el("div", { className: "wp-gantt-block is-purple-soft", style: { left: pct(vis.boilStart + p.washCup), width: pct(p.getTea) }, title: `找茶 ${p.getTea}分`, text: blockLabel("找茶", p.getTea) }),
              el("div", { className: "wp-playhead", style: { left: playheadPct } }),
            ]),
          ]),
        ]),
        el("div", { className: "wp-gantt-legend" }, [
          el("span", { className: "wp-legend-item" }, [el("i", { className: "wp-legend-dot is-sky" }), `洗壶 ${p.washKettle}分`]),
          el("span", { className: "wp-legend-item" }, [el("i", { className: "wp-legend-dot is-mint" }), `接水 ${p.fillWater}分`]),
          el("span", { className: "wp-legend-item" }, [el("i", { className: "wp-legend-dot is-coral" }), `烧水 ${p.boil}分`]),
          el("span", { className: "wp-legend-item" }, [el("i", { className: "wp-legend-dot is-purple" }), `洗杯 ${p.washCup}分`]),
          el("span", { className: "wp-legend-item" }, [el("i", { className: "wp-legend-dot is-purple-soft" }), `找茶 ${p.getTea}分`]),
          el("span", { className: "wp-legend-item" }, [el("i", { className: "wp-legend-dot is-gold" }), `沏茶 ${p.pourTea}分`]),
        ]),
      ]);
    }

    if (caseData.topicKey === "climb_hill") {
      const clampedBottom = Math.min(92, Math.max(4, Math.round((vis.heightPct / 100) * 86)));
      const escaped = vis.step >= p.ans;
      return el("div", { className: "wp-diagram wp-well-wrap" }, [
        el("div", { className: "wp-well-shaft" }, [
          el("div", { className: "wp-well-rim", text: `🌿 井口（${p.height} 米）` }),
          el("div", { className: "wp-well-fill", style: { height: `${Math.min(100, vis.heightPct)}%` } }),
          el("div", { className: escaped ? "wp-snail-marker is-escaped" : "wp-snail-marker", style: { bottom: `${clampedBottom}%` }, text: escaped ? "🎉🐌" : "🐌" }),
        ]),
        el("div", { className: "wp-well-info" }, [
          el("span", { className: "pill pill-star", text: `白天 +${p.up} 米` }),
          el("span", { className: "pill", text: `晚上 -${p.down} 米` }),
          el("span", { className: "pill pill-timer", text: `净爬 +${p.net} 米/天` }),
          el("div", { className: "wp-well-height-big", text: escaped ? `已爬出井口！` : `当前：${vis.currentHeight} / ${p.height} 米` }),
        ]),
      ]);
    }

    if (caseData.topicKey === "chase") {
      const gapWidth = Math.max(0, vis.slowPct - vis.fastPct);
      return el("div", { className: "wp-diagram wp-chase-wrap" }, [
        el("div", { className: "wp-road-track" }, [
          el("div", { className: "wp-gap-band", style: { left: `${vis.fastPct}%`, width: `${gapWidth}%` } }),
          el("div", { className: "wp-car is-fast", style: { left: `${Math.min(92, vis.fastPct)}%` } }, [
            el("span", { className: "wp-car-tag", text: `红 ${p.vFast}` }),
            el("span", { className: "wp-car-emoji", text: "🚗" }),
          ]),
          el("div", { className: "wp-car is-slow", style: { left: `${Math.min(92, vis.slowPct)}%` } }, [
            el("span", { className: "wp-car-tag", text: `蓝 ${p.vSlow}` }),
            el("span", { className: "wp-car-emoji", text: "🚙" }),
          ]),
        ]),
        el("div", { className: "wp-diff-bridge" }, [
          el("span", { className: "pill", text: `速度差：${p.diffV} 千米/时` }),
          el("span", { className: "pill pill-star", text: `当前距离差：${vis.remainingGap} 千米` }),
        ]),
      ]);
    }

    if (caseData.topicKey === "cow_grass") {
      const cowsShown = Math.min(8, Math.max(3, Math.round(p.cowsAsk / 4)));
      return el("div", { className: "wp-diagram wp-sd-diagram" }, [
        el("div", { className: "wp-diff-bridge" }, [
          el("span", { className: "pill pill-timer", text: `每日新长：+${p.growRate} 份` }),
          el("span", { className: "pill", text: `放牧牛群：${p.cowsAsk} 头` }),
          el("span", { className: "pill pill-star", text: `吃老草主力：${p.cowsAsk - p.growRate} 头` }),
        ]),
        el("div", { className: "wp-meadow-bar" }, [
          el("div", { className: "wp-meadow-grass", style: { width: `${vis.grassPct}%` } }),
          el("span", { className: "wp-meadow-label", text: `原有老草剩余：${vis.grassLeft} / ${p.initGrass} 份` }),
        ]),
        el(
          "div",
          { className: "wp-cow-row" },
          Array.from({ length: cowsShown }, () => el("span", { className: "wp-cow-icon", text: "🐄" })),
        ),
      ]);
    }

    // train_bridge: CSS left anchors train head (translateX(-100%))
    const totalTrack = p.bridgeLen + 2 * p.trainLen;
    const bridgeLeftPct = (p.trainLen / totalTrack) * 100;
    const bridgeWidthPct = (p.bridgeLen / totalTrack) * 100;
    const trainWidthPct = (p.trainLen / totalTrack) * 100;
    const trainLeftPct = ((p.trainLen + vis.frontPos) / totalTrack) * 100;
    return el("div", { className: "wp-diagram wp-train-wrap" }, [
      el("div", { className: "wp-train-scene" }, [
        el("div", { className: "wp-bridge-span", style: { left: `${bridgeLeftPct}%`, width: `${bridgeWidthPct}%` }, text: `大桥 ${p.bridgeLen} 米` }),
        el("div", { className: "wp-rail-line" }),
        el("div", { className: "wp-train-body", style: { left: `${trainLeftPct}%`, width: `${trainWidthPct}%` }, text: `🚂 ${p.trainLen}m` }),
      ]),
      el("div", { className: "wp-diff-bridge" }, [
        el("span", { className: "pill", text: `桥长 ${p.bridgeLen} + 车长 ${p.trainLen} = ${p.totalDist} 米` }),
        el("span", { className: "pill pill-star", text: `车头已走：${vis.frontPos} 米` }),
      ]),
    ]);
  }

  function buildProgressRow(label, pct, toneClass) {
    return el("div", { className: "wp-bar-group" }, [
      el("div", { className: "wp-bar-head" }, [
        el("span", { className: "wp-bar-label", text: label }),
        el("strong", { className: "wp-bar-pct", text: `${pct}%` }),
      ]),
      el("div", { className: "wp-stack-track" }, [
        el("div", { className: `wp-stack-seg ${toneClass}`, style: { width: `${Math.max(0, Math.min(100, pct))}%` } }),
      ]),
    ]);
  }

  function renderDemoView() {
    const vis = computeWordProblemVisualState(caseData, currentStep);
    const metaRow = el("div", { className: "wp-head-row" }, [
      el("span", { className: "pill pill-grade", text: `${caseData.icon} ${caseData.topicName} · ${caseData.gradeHint}` }),
      el("div", { className: "wp-head-actions" }, [
        el("button", {
          type: "button",
          className: "btn btn-ghost btn-sm",
          text: "🔊 读题",
          onclick: () => speakText(caseData.prompt, { lang: "zh-CN", rate: 0.9 }),
        }),
        el("button", {
          type: "button",
          className: "btn btn-ghost btn-sm",
          text: "🔄 换一题",
          onclick: () => {
            playTapSound();
            loadNewCase(activeTopicKey);
          },
        }),
      ]),
    ]);

    const promptNode = el("p", { className: "cr-story-text wp-prompt-text" });
    ruby.bind(promptNode, caseData.prompt);

    const formulaChip = el("div", { className: "wp-formula-pill", text: `📐 核心公式：${caseData.formula}` });
    const diagram = buildVisualDiagram(vis);

    const captionNode = el("p", { className: "wp-caption-box" });
    ruby.bind(captionNode, vis.caption);

    const slider = el("input", {
      type: "range",
      className: "wp-step-slider",
      min: "0",
      max: String(caseData.totalSteps),
      step: "1",
      value: String(currentStep),
      "aria-label": "动画步骤",
    });
    slider.addEventListener("input", () => {
      stopPlayback();
      currentStep = Number(slider.value);
      renderStage();
    });

    const controls = el("div", { className: "wp-controls-row" }, [
      el("button", {
        type: "button",
        className: "btn btn-primary btn-sm",
        text: playTimer !== null ? "⏸ 暂停" : currentStep >= caseData.totalSteps ? "🔁 重播" : "▶ 播放",
        onclick: togglePlayback,
      }),
      el("button", {
        type: "button",
        className: "btn btn-ghost btn-sm",
        disabled: currentStep <= 0,
        text: "上一步",
        onclick: () => {
          stopPlayback();
          currentStep = Math.max(0, currentStep - 1);
          playTapSound();
          renderStage();
        },
      }),
      el("button", {
        type: "button",
        className: "btn btn-ghost btn-sm",
        disabled: currentStep >= caseData.totalSteps,
        text: "下一步",
        onclick: () => {
          stopPlayback();
          currentStep = Math.min(caseData.totalSteps, currentStep + 1);
          playTapSound();
          renderStage();
        },
      }),
      el("button", {
        type: "button",
        className: "btn btn-secondary btn-sm",
        text: "去闯关 →",
        onclick: () => {
          stopPlayback();
          activeTab = "quiz";
          playToggleSound(true);
          renderAll();
        },
      }),
    ]);

    const tipNode = el("p", { className: "wp-tip-line" });
    ruby.bind(tipNode, `💡 小窍门：${caseData.tip}`);

    stageCard.append(metaRow, promptNode, formulaChip, diagram, captionNode, slider, controls, tipNode);
  }

  function renderQuizView() {
    const metaRow = el("div", { className: "wp-head-row" }, [
      el("span", { className: "pill pill-grade", text: `${caseData.icon} ${caseData.topicName} · 随堂闯关` }),
      el("div", { className: "wp-head-actions" }, [
        el("button", {
          type: "button",
          className: "btn btn-ghost btn-sm",
          text: "🔊 读题",
          onclick: () => speakText(caseData.prompt, { lang: "zh-CN", rate: 0.9 }),
        }),
        el("button", {
          type: "button",
          className: "btn btn-ghost btn-sm",
          text: showFormulaHint ? "隐藏提示" : "💡 看公式",
          onclick: () => {
            showFormulaHint = !showFormulaHint;
            playToggleSound(showFormulaHint);
            renderStage();
          },
        }),
      ]),
    ]);

    const promptNode = el("p", { className: "cr-story-text wp-prompt-text" });
    ruby.bind(promptNode, caseData.prompt);

    stageCard.append(metaRow, promptNode);

    if (showFormulaHint) {
      stageCard.append(el("div", { className: "wp-formula-pill", text: `📐 ${caseData.formula}` }));
    }

    const optsGrid = el(
      "div",
      { className: "options-grid wp-options-grid" },
      caseData.options.map((opt) => {
        let cls = "select-chip md-choice-btn wp-choice-btn";
        if (quizResult) {
          if (opt === caseData.answer) cls += " is-correct";
          else if (opt === quizChosen) cls += " is-wrong";
        }
        const btn = el("button", {
          type: "button",
          className: cls,
          text: `${opt} ${caseData.unit}`,
          disabled: Boolean(quizResult),
          onclick: (e) => {
            if (quizResult) return;
            quizChosen = opt;
            quizResult = checkWordProblemAnswer(caseData, opt);
            if (quizResult.isCorrect) {
              playCorrectSound();
              if (!quizAwarded) {
                quizAwarded = true;
                stats = recordPlaygroundWin("word-problems");
                headerCtrl.setWinsText(`🏆 答对 ${stats.wordProblemWins || 0} 题`);
              }
              showFloatingStar("⭐ +1 颗星星！", stageCard);
              launchCelebration(root);
            } else {
              playWrongSound();
            }
            renderStage();
            if (quizResult.isCorrect) triggerPopAnimation(stageCard);
          },
        });
        return btn;
      }),
    );

    stageCard.appendChild(optsGrid);

    if (quizResult) {
      const fbTitle = el("strong", { text: quizResult.message });
      const fbExpl = el("p", { className: "wp-expl-text" });
      ruby.bind(fbExpl, quizResult.explanation);
      stageCard.appendChild(
        el(
          "div",
          { className: quizResult.isCorrect ? "feedback-box feedback-good" : "feedback-box feedback-warn" },
          [
            fbTitle,
            fbExpl,
            el("div", { className: "wp-quiz-next-row" }, [
              el("button", {
                type: "button",
                className: "btn btn-ghost btn-sm",
                text: "🎬 看动画讲解",
                onclick: () => {
                  activeTab = "demo";
                  currentStep = caseData.totalSteps;
                  playToggleSound(true);
                  renderAll();
                },
              }),
              el("button", {
                type: "button",
                className: "btn btn-primary btn-sm",
                text: "下一题 →",
                onclick: () => {
                  playTapSound();
                  loadNewCase(activeTopicKey);
                },
              }),
            ]),
          ],
        ),
      );
    }
  }

  function renderStage() {
    clearChildren(stageCard);
    if (activeTab === "demo") renderDemoView();
    else renderQuizView();
  }

  function renderAll() {
    renderTopicBar();
    renderTabBar();
    renderStage();
  }

  renderAll();

  return () => {
    stopPlayback();
    ruby.destroy();
    headerCtrl.destroy();
    if (typeof document !== "undefined" && document.body?.classList) {
      document.body.classList.remove("is-quiz-mode");
    }
  };
}
