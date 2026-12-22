import {
  launchCelebration,
  playCorrectSound,
  playFinishSound,
  playToggleSound,
  playWrongSound,
  showFloatingStar,
} from "./feedback.js?v=cf07de11a5";
import {
  checkGeometryAnswer,
  generateGeometryCase,
} from "./geometry_puzzle_engine.js?v=cf07de11a5";
import {
  buildPlaygroundHeader,
  createRubyBinder,
  loadPlaygroundStats,
  recordPlaygroundWin,
} from "./playground_shared.js?v=cf07de11a5";
import { clearChildren, el } from "./utils.js?v=cf07de11a5";

const GEO_KINDS = [
  { key: "staircase", label: "🪜 楼梯巧算周长" },
  { key: "l_cut", label: "✂️ 缺角图形周长" },
  { key: "rect_combine", label: "🟦 拼长方形周长" },
];

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  return node;
}

function buildGeometrySvg(puzzle, translated) {
  const svg = svgEl("svg", {
    viewBox: "0 0 280 170",
    class: "geo-diagram-svg",
    role: "img",
    "aria-label": puzzle.title,
  });

  if (puzzle.kind === "staircase") {
    const scale = Math.min(18, Math.floor(180 / puzzle.cols), Math.floor(110 / puzzle.rows));
    const x0 = 46;
    const y0 = 24;
    const W = puzzle.cols * scale;
    const H = puzzle.rows * scale;
    const s1w = puzzle.w1 * scale;
    const s2w = puzzle.w2 * scale;
    const s1h = puzzle.h1 * scale;
    const s2h = puzzle.h2 * scale;

    const pts = [
      `${x0},${y0}`,
      `${x0 + s1w},${y0}`,
      `${x0 + s1w},${y0 + s1h}`,
      `${x0 + s1w + s2w},${y0 + s1h}`,
      `${x0 + s1w + s2w},${y0 + s1h + s2h}`,
      `${x0 + W},${y0 + s1h + s2h}`,
      `${x0 + W},${y0 + H}`,
      `${x0},${y0 + H}`,
    ].join(" ");

    svg.appendChild(svgEl("polygon", { points: pts, fill: "#dff4ff", stroke: "#2b7de9", "stroke-width": 2.6 }));

    // Highlighted top step edges + right step edges that slide smoothly outward onto the outer box
    const hSteps = [
      { x1: x0 + s1w, y1: y0 + s1h, x2: x0 + s1w + s2w, y2: y0 + s1h, dy: -s1h },
      { x1: x0 + s1w + s2w, y1: y0 + s1h + s2h, x2: x0 + W, y2: y0 + s1h + s2h, dy: -(s1h + s2h) },
    ];
    const vSteps = [
      { x1: x0 + s1w, y1: y0, x2: x0 + s1w, y2: y0 + s1h, dx: W - s1w },
      { x1: x0 + s1w + s2w, y1: y0 + s1h, x2: x0 + s1w + s2w, y2: y0 + s1h + s2h, dx: W - (s1w + s2w) },
    ];

    if (translated) {
      svg.appendChild(
        svgEl("rect", {
          x: x0,
          y: y0,
          width: W,
          height: H,
          fill: "none",
          stroke: "#cbd5e1",
          "stroke-width": 2,
          "stroke-dasharray": "6 4",
        }),
      );
    }

    hSteps.forEach((seg) => {
      const line = svgEl("line", {
        x1: seg.x1,
        y1: seg.y1,
        x2: seg.x2,
        y2: seg.y2,
        class: translated ? "geo-slide-edge is-translated" : "geo-slide-edge",
        stroke: "#ff6b57",
        "stroke-width": 4,
        "stroke-linecap": "round",
      });
      line.style.transform = translated ? `translateY(${seg.dy}px)` : "translateY(0px)";
      svg.appendChild(line);
    });

    vSteps.forEach((seg) => {
      const line = svgEl("line", {
        x1: seg.x1,
        y1: seg.y1,
        x2: seg.x2,
        y2: seg.y2,
        class: translated ? "geo-slide-edge is-translated" : "geo-slide-edge",
        stroke: "#10b981",
        "stroke-width": 4,
        "stroke-linecap": "round",
      });
      line.style.transform = translated ? `translateX(${seg.dx}px)` : "translateX(0px)";
      svg.appendChild(line);
    });

    const bottomLbl = svgEl("text", { x: x0 + W / 2, y: y0 + H + 18, "text-anchor": "middle", "font-size": 12, "font-weight": 700, fill: "#1e293b" });
    bottomLbl.textContent = `底边 ${puzzle.cols} cm`;
    const leftLbl = svgEl("text", { x: x0 - 8, y: y0 + H / 2, "text-anchor": "end", "font-size": 12, "font-weight": 700, fill: "#1e293b" });
    leftLbl.textContent = `高 ${puzzle.rows}`;
    svg.append(bottomLbl, leftLbl);
  } else if (puzzle.kind === "l_cut") {
    const scale = Math.min(18, Math.floor(190 / puzzle.cols), Math.floor(110 / puzzle.rows));
    const x0 = 46;
    const y0 = 24;
    const W = puzzle.cols * scale;
    const H = puzzle.rows * scale;
    const cw = puzzle.cutCols * scale;
    const ch = puzzle.cutRows * scale;

    const pts = [
      `${x0},${y0}`,
      `${x0 + W - cw},${y0}`,
      `${x0 + W - cw},${y0 + ch}`,
      `${x0 + W},${y0 + ch}`,
      `${x0 + W},${y0 + H}`,
      `${x0},${y0 + H}`,
    ].join(" ");
    svg.appendChild(svgEl("polygon", { points: pts, fill: "#e8fbf3", stroke: "#1aa375", "stroke-width": 2.6 }));

    if (translated) {
      svg.appendChild(
        svgEl("rect", {
          x: x0 + W - cw,
          y: y0,
          width: cw,
          height: ch,
          fill: "rgba(255, 107, 87, 0.12)",
          stroke: "#cbd5e1",
          "stroke-width": 2,
          "stroke-dasharray": "5 4",
        }),
      );
    }

    const hCut = svgEl("line", {
      x1: x0 + W - cw,
      y1: y0 + ch,
      x2: x0 + W,
      y2: y0 + ch,
      class: "geo-slide-edge",
      stroke: "#ff6b57",
      "stroke-width": 4,
      "stroke-linecap": "round",
    });
    hCut.style.transform = translated ? `translateY(${-ch}px)` : "translateY(0px)";

    const vCut = svgEl("line", {
      x1: x0 + W - cw,
      y1: y0,
      x2: x0 + W - cw,
      y2: y0 + ch,
      class: "geo-slide-edge",
      stroke: "#2563eb",
      "stroke-width": 4,
      "stroke-linecap": "round",
    });
    vCut.style.transform = translated ? `translateX(${cw}px)` : "translateX(0px)";
    svg.append(hCut, vCut);

    const bottomLbl = svgEl("text", { x: x0 + W / 2, y: y0 + H + 18, "text-anchor": "middle", "font-size": 12, "font-weight": 700, fill: "#1e293b" });
    bottomLbl.textContent = `长 ${puzzle.cols} cm`;
    const leftLbl = svgEl("text", { x: x0 - 8, y: y0 + H / 2, "text-anchor": "end", "font-size": 12, "font-weight": 700, fill: "#1e293b" });
    leftLbl.textContent = `宽 ${puzzle.rows}`;
    svg.append(bottomLbl, leftLbl);
  } else {
    const unit = 44;
    const totalW = puzzle.count * unit;
    const x0 = Math.max(20, (280 - totalW) / 2);
    const y0 = 56;
    for (let i = 0; i < puzzle.count; i += 1) {
      svg.appendChild(
        svgEl("rect", {
          x: x0 + i * unit,
          y: y0,
          width: unit,
          height: unit,
          fill: i % 2 === 0 ? "#fff4d9" : "#ffe6c7",
          stroke: "#e07b24",
          "stroke-width": 2.4,
        }),
      );
      if (translated && i > 0) {
        svg.appendChild(
          svgEl("line", {
            x1: x0 + i * unit,
            y1: y0 + 4,
            x2: x0 + i * unit,
            y2: y0 + unit - 4,
            stroke: "#cbd5e1",
            "stroke-width": 3,
            "stroke-dasharray": "4 3",
          }),
        );
      }
    }
    const lbl = svgEl("text", { x: 140, y: y0 + unit + 24, "text-anchor": "middle", "font-size": 12, "font-weight": 700, fill: "#1e293b" });
    lbl.textContent = `共 ${puzzle.count} 个小正方形，每个边长 ${puzzle.side} cm`;
    svg.appendChild(lbl);
  }

  return svg;
}

export function mountGeometryPuzzleView(container, { onBackHome } = {}) {
  clearChildren(container);

  let kind = "staircase";
  let puzzle = generateGeometryCase(kind);
  let translated = false;
  let guessVal = "";
  let solved = false;
  let showSteps = false;
  let stats = loadPlaygroundStats();

  const root = el("div", { className: "playground-layout geo-layout" });
  const ruby = createRubyBinder(root);
  const headerCtrl = buildPlaygroundHeader({
    title: "🧩 巧算周长 · 图形平移拼拼乐",
    winsBadgeText: `🏅 解题 ${stats.geoWins} 道`,
    onBackHome,
  });

  if (typeof document !== "undefined" && document.body?.classList) {
    document.body.classList.add("is-quiz-mode");
  }

  const kindBar = el("div", { className: "playground-pill-bar" });
  const stageCard = el("section", { className: "card cr-stage-card" });
  root.append(headerCtrl.header, kindBar, stageCard);
  container.appendChild(root);

  function loadNewPuzzle(nextKind = kind) {
    kind = nextKind;
    puzzle = generateGeometryCase(kind);
    translated = false;
    guessVal = "";
    solved = false;
    showSteps = false;
    renderAll();
  }

  function renderKindBar() {
    clearChildren(kindBar);
    GEO_KINDS.forEach((k) => {
      kindBar.appendChild(
        el("button", {
          type: "button",
          className: kind === k.key ? "select-chip is-selected" : "select-chip",
          text: k.label,
          onclick: () => {
            if (kind !== k.key) {
              playToggleSound(true);
              loadNewPuzzle(k.key);
            }
          },
        }),
      );
    });
  }

  function renderStage() {
    clearChildren(stageCard);

    const promptP = el("p", { className: "cr-story-text" });
    ruby.bind(promptP, puzzle.prompt);
    stageCard.appendChild(el("div", { className: "cr-story-prompt" }, [promptP]));

    const svgBox = el("div", { className: "geo-svg-box" }, [
      buildGeometrySvg(puzzle, translated),
      el("button", {
        type: "button",
        className: translated ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm",
        text: translated ? "🙈 还原虚线" : "✨ 点我看看「平移拉直」魔法！",
        onclick: () => {
          translated = !translated;
          playToggleSound(translated);
          renderStage();
        },
      }),
    ]);
    if (translated) {
      const tipP = el("p", { className: "geo-translate-tip" });
      ruby.bind(tipP, `🪄 ${puzzle.translationTip}`);
      svgBox.appendChild(tipP);
    }
    stageCard.appendChild(svgBox);

    const inputEl = el("input", {
      type: "number",
      min: "1",
      max: "999",
      className: "fill-input geo-input",
      placeholder: "输入周长（厘米）",
      value: guessVal,
      disabled: solved,
    });
    inputEl.addEventListener("input", () => {
      guessVal = inputEl.value;
    });

    const feedbackTextEl = el("p", { className: "tf-feedback-line" });
    const feedbackBox = el("div", { className: "feedback-box is-hidden" }, [feedbackTextEl]);

    const submitBtn = el("button", {
      type: "button",
      className: "btn btn-primary",
      text: solved ? "🎉 答对啦" : "🔍 验证答案",
      disabled: solved,
      onclick: () => {
        const res = checkGeometryAnswer(puzzle, guessVal);
        if (res.isCorrect) {
          solved = true;
          translated = true;
          showSteps = true;
          stats = recordPlaygroundWin("geo");
          headerCtrl.setWinsText(`🏅 解题 ${stats.geoWins} 道`);
          playCorrectSound();
          setTimeout(() => playFinishSound(), 200);
          launchCelebration();
          showFloatingStar("🧩 巧算通关！", svgBox);
          renderStage();
        } else {
          playWrongSound();
          feedbackBox.className = "feedback-box feedback-warn";
          ruby.bind(feedbackTextEl, `💡 ${res.feedbackText}`);
        }
      },
    });

    const stepsBtn = el("button", {
      type: "button",
      className: "btn btn-secondary",
      text: showSteps ? "🙈 收起解析" : "💡 看解题步骤",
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
      onclick: () => loadNewPuzzle(kind),
    });

    stageCard.appendChild(el("div", { className: "fill-row" }, [inputEl, submitBtn]));
    stageCard.appendChild(el("div", { className: "tf-actions-bar" }, [stepsBtn, nextBtn]));

    if (solved) {
      feedbackBox.className = "feedback-box feedback-correct";
      ruby.bind(feedbackTextEl, `🎉 太厉害了！周长 = ${puzzle.answer} 厘米！`);
    }
    stageCard.appendChild(feedbackBox);

    if (showSteps) {
      const box = el("div", { className: "tf-hint-box is-solution" }, [
        el("strong", { text: "📖 图形平移解析：" }),
      ]);
      puzzle.steps.forEach((st) => {
        const line = el("div", { className: "tf-solution-step" });
        ruby.bind(line, st);
        box.appendChild(line);
      });
      stageCard.appendChild(box);
    }
  }

  function renderAll() {
    renderKindBar();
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
