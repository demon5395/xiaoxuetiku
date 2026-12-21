import {
  launchCelebration,
  playCorrectSound,
  playFinishSound,
  playToggleSound,
  playWrongSound,
  showFloatingStar,
} from "./feedback.js?v=c2e31204e0";
import { generatePkRounds } from "./pk_battle_engine.js?v=c2e31204e0";
import {
  buildPlaygroundHeader,
  loadPlaygroundStats,
  recordPlaygroundWin,
} from "./playground_shared.js?v=c2e31204e0";
import { clearChildren, el } from "./utils.js?v=c2e31204e0";

export function mountPkBattleView(container, { onBackHome } = {}) {
  clearChildren(container);

  let mode = "arithmetic"; // "arithmetic" | "twenty_four"
  let roundTotal = 6;
  let flipTop = true;
  let rounds = [];
  let idx = 0;
  let p1Score = 0;
  let p2Score = 0;
  let p1Locked = false;
  let p2Locked = false;
  let roundWinnerMsg = "";
  let inMatch = false;
  let stats = loadPlaygroundStats();
  let nextTimer = null;

  const root = el("div", { className: "playground-layout pk-layout" });
  const headerCtrl = buildPlaygroundHeader({
    title: "⚔️ 双人同屏大比拼",
    winsBadgeText: `🏆 对战 ${stats.pkMatches} 场`,
    onBackHome,
  });

  if (typeof document !== "undefined" && document.body?.classList) {
    document.body.classList.add("is-quiz-mode");
  }

  const stageCard = el("section", { className: "card cr-stage-card pk-stage-card" });
  root.append(headerCtrl.header, stageCard);
  container.appendChild(root);

  function cancelTimers() {
    if (nextTimer !== null) {
      clearTimeout(nextTimer);
      nextTimer = null;
    }
  }

  function startMatch() {
    cancelTimers();
    rounds = generatePkRounds(mode, roundTotal);
    idx = 0;
    p1Score = 0;
    p2Score = 0;
    p1Locked = false;
    p2Locked = false;
    roundWinnerMsg = "";
    inMatch = true;
    playToggleSound(true);
    render();
  }

  function advanceRound() {
    idx += 1;
    p1Locked = false;
    p2Locked = false;
    roundWinnerMsg = "";
    if (idx >= rounds.length) {
      inMatch = false;
      stats = recordPlaygroundWin("pk");
      headerCtrl.setWinsText(`🏆 对战 ${stats.pkMatches} 场`);
      playFinishSound(true);
      launchCelebration({ intense: true });
    }
    render();
  }

  function renderLobbyOrResult() {
    const isFinished = !inMatch && rounds.length > 0;
    if (isFinished) {
      const winner =
        p1Score > p2Score
          ? "🔵 蓝方获得冠军！🎉"
          : p2Score > p1Score
            ? "🔴 红方获得冠军！🎉"
            : "🤝 势均力敌，平局握手！🎉";
      stageCard.appendChild(
        el("div", { className: "pk-result-banner" }, [
          el("h3", { className: "pk-result-title", text: winner }),
          el("p", {
            className: "pk-result-score",
            text: `最终比分：🔵 蓝方 ${p1Score}  :  ${p2Score} 🔴 红方`,
          }),
        ]),
      );
    }

    stageCard.appendChild(
      el("p", {
        className: "tf-guide-text",
        text: "一台手机/平板两个人一起玩！谁先抢答对就得 1 分，最适合孩子和爸爸妈妈同屏 PK！",
      }),
    );

    const modeBar = el("div", { className: "playground-pill-bar" }, [
      el("button", {
        type: "button",
        className: mode === "arithmetic" ? "select-chip is-selected" : "select-chip",
        text: "⚡ 口算抢答赛",
        onclick: () => {
          mode = "arithmetic";
          render();
        },
      }),
      el("button", {
        type: "button",
        className: mode === "twenty_four" ? "select-chip is-selected" : "select-chip",
        text: "🃏 同题算24抢答",
        onclick: () => {
          mode = "twenty_four";
          render();
        },
      }),
    ]);

    const roundsBar = el("div", { className: "playground-pill-bar" }, [
      ...[5, 6, 8].map((n) =>
        el("button", {
          type: "button",
          className: roundTotal === n ? "select-chip is-selected" : "select-chip",
          text: `${n} 局赛`,
          onclick: () => {
            roundTotal = n;
            render();
          },
        }),
      ),
      el("button", {
        type: "button",
        className: flipTop ? "select-chip is-selected" : "select-chip",
        text: flipTop ? "🔄 对面对坐翻转：开" : "📱 同向并排：关",
        onclick: () => {
          flipTop = !flipTop;
          render();
        },
      }),
    ]);

    stageCard.append(
      modeBar,
      roundsBar,
      el("button", {
        type: "button",
        className: "btn btn-primary btn-xl",
        text: isFinished ? "⚔️ 再来一局 PK！" : "🚀 开始双人 PK！",
        onclick: startMatch,
      }),
    );
  }

  function buildPlayerPanel(playerNum, round) {
    const isBlue = playerNum === 1;
    const locked = isBlue ? p1Locked : p2Locked;
    const score = isBlue ? p1Score : p2Score;
    const label = isBlue ? "🔵 蓝方" : "🔴 红方";
    const panelCls = [
      "pk-player-panel",
      isBlue ? "is-blue" : "is-red",
      isBlue && flipTop ? "is-rotated" : "",
      locked ? "is-locked" : "",
    ]
      .filter(Boolean)
      .join(" ");

    const headRow = el("div", { className: "pk-panel-head" }, [
      el("span", { className: "pk-player-tag", text: label }),
      el("span", { className: "pk-player-score", text: `${score} 分` }),
    ]);

    if (round.type === "twenty_four") {
      const claimBtn = el("button", {
        type: "button",
        className: "btn btn-primary btn-lg",
        text: "🙋 我算出来啦（抢答+1分）",
        disabled: Boolean(roundWinnerMsg),
        onclick: () => {
          if (roundWinnerMsg) return;
          if (isBlue) p1Score += 1;
          else p2Score += 1;
          roundWinnerMsg = `${label} 抢答成功！参考式：${round.expression} = 24`;
          playCorrectSound();
          showFloatingStar(`${label} +1分！`, stageCard);
          render();
        },
      });
      return el("div", { className: panelCls }, [
        headRow,
        el("div", { className: "pk-tf-nums" }, round.numbers.map((n) => el("span", { className: "pk-num-chip", text: String(n) }))),
        claimBtn,
      ]);
    }

    const optsGrid = el("div", { className: "pk-options-grid" });
    round.options.forEach((opt) => {
      optsGrid.appendChild(
        el("button", {
          type: "button",
          className: "pk-opt-btn",
          text: opt,
          disabled: locked || Boolean(roundWinnerMsg),
          onclick: () => {
            if (locked || roundWinnerMsg) return;
            if (opt === round.answer) {
              if (isBlue) p1Score += 1;
              else p2Score += 1;
              roundWinnerMsg = `${label} 抢答成功！${round.prompt.replace("?", round.answer)}`;
              playCorrectSound();
              showFloatingStar(`${label} +1分！`, stageCard);
              render();
              nextTimer = setTimeout(advanceRound, 850);
            } else {
              if (isBlue) p1Locked = true;
              else p2Locked = true;
              playWrongSound();
              render();
              setTimeout(() => {
                if (!root.isConnected || roundWinnerMsg) return;
                if (isBlue) p1Locked = false;
                else p2Locked = false;
                render();
              }, 850);
            }
          },
        }),
      );
    });

    return el("div", { className: panelCls }, [
      headRow,
      el("div", { className: "pk-question-text", text: round.prompt }),
      optsGrid,
    ]);
  }

  function renderMatch() {
    const round = rounds[idx];
    const centerBar = el("div", { className: "pk-center-divider" }, [
      el("span", { className: "pill pill-star", text: `第 ${idx + 1} / ${rounds.length} 局` }),
      el("span", { className: "pk-vs-score", text: `🔵 ${p1Score} : ${p2Score} 🔴` }),
      roundWinnerMsg
        ? el("span", { className: "pk-round-msg", text: roundWinnerMsg })
        : round.type === "twenty_four"
          ? el("button", {
              type: "button",
              className: "btn btn-ghost btn-sm",
              text: "📖 看参考答案并下一题",
              onclick: () => {
                roundWinnerMsg = `参考巧算：${round.expression} = 24`;
                render();
              },
            })
          : el("button", {
              type: "button",
              className: "btn btn-ghost btn-sm",
              text: "结束本场",
              onclick: () => {
                cancelTimers();
                inMatch = false;
                render();
              },
            }),
    ]);

    if (round.type === "twenty_four" && roundWinnerMsg) {
      centerBar.appendChild(
        el("button", {
          type: "button",
          className: "btn btn-primary btn-sm",
          text: idx + 1 < rounds.length ? "➡️ 下一题" : "🏆 查看冠军",
          onclick: advanceRound,
        }),
      );
    }

    stageCard.append(
      buildPlayerPanel(1, round),
      centerBar,
      buildPlayerPanel(2, round),
    );
  }

  function render() {
    clearChildren(stageCard);
    if (!inMatch) renderLobbyOrResult();
    else renderMatch();
  }

  render();

  return () => {
    cancelTimers();
    if (typeof document !== "undefined" && document.body?.classList) {
      document.body.classList.remove("is-quiz-mode");
    }
    headerCtrl.destroy();
  };
}
