import {
  launchCelebration,
  playCorrectSound,
  playToggleSound,
  playWrongSound,
  showFloatingStar,
} from "./feedback.js?v=4ebe904f70";
import { createMascotWidget } from "./mascot.js?v=4ebe904f70";
import {
  PET_SHOP_ITEMS,
  computeAvailableStars,
  purchaseShopItem,
  toggleEquipShopItem,
} from "./pet_shop_engine.js?v=4ebe904f70";
import {
  buildPlaygroundHeader,
  createRubyBinder,
  loadPlaygroundStats,
  updatePetShopState,
} from "./playground_shared.js?v=4ebe904f70";
import { clearChildren, el } from "./utils.js?v=4ebe904f70";

export function mountPetShopView(container, { totalStars = 0, onBackHome } = {}) {
  clearChildren(container);

  let stats = loadPlaygroundStats();
  let shopState = stats.petShop;

  const root = el("div", { className: "playground-layout shop-layout" });
  const ruby = createRubyBinder(root);
  const availStars = () => computeAvailableStars(totalStars, shopState);

  const headerCtrl = buildPlaygroundHeader({
    title: "🐾 星星小屋 · 小柴犬换装与喂养",
    winsBadgeText: `⭐ 可用 ${availStars()} 颗星`,
    onBackHome,
  });

  if (typeof document !== "undefined" && document.body?.classList) {
    document.body.classList.add("is-quiz-mode");
  }

  const heroBox = el("section", { className: "card shop-hero-card" });
  const mascot = createMascotWidget({
    initialState: "happy",
    initialText: "汪！用刷题赚来的星星给我买新装备和好吃的吧！",
  });
  const statsBar = el("div", { className: "shop-stats-pills" });
  heroBox.append(mascot.el, statsBar);

  const feedbackTextEl = el("p", { className: "tf-feedback-line" });
  const feedbackBox = el("div", { className: "feedback-box is-hidden" }, [feedbackTextEl]);
  const gridEl = el("section", { className: "shop-items-grid" });

  root.append(headerCtrl.header, heroBox, feedbackBox, gridEl);
  container.appendChild(root);

  function renderStatsBar() {
    clearChildren(statsBar);
    headerCtrl.setWinsText(`⭐ 可用 ${availStars()} 颗星`);
    statsBar.append(
      el("span", { className: "pill pill-star", text: `🌟 累计获得 ${totalStars} 颗星` }),
      el("span", { className: "pill pill-timer", text: `✨ 剩余可用 ${availStars()} 颗星` }),
      el("span", { className: "pill cr-rule-pill", text: `❤️ 亲密度 ${shopState.affection || 0}` }),
    );
  }

  function renderShopGrid() {
    clearChildren(gridEl);
    PET_SHOP_ITEMS.forEach((item) => {
      const isSnack = item.slot === "snack";
      const isUnlocked = !isSnack && shopState.unlockedItems.includes(item.id);
      const isEquipped =
        !isSnack &&
        (shopState.equipped.hat === item.id || shopState.equipped.acc === item.id);

      const actionBtn = el("button", {
        type: "button",
        className: isEquipped
          ? "btn btn-primary btn-sm"
          : isUnlocked
            ? "btn btn-secondary btn-sm"
            : "btn btn-ghost btn-sm",
        text: isEquipped
          ? "✅ 已穿戴（点我摘下）"
          : isUnlocked
            ? "👕 点我穿戴"
            : `${isSnack ? "🍽️ 喂食" : "🛒 兑换"} (${item.cost} ⭐)`,
        onclick: () => {
          if (isUnlocked) {
            shopState = toggleEquipShopItem(shopState, item.id);
            stats = updatePetShopState(shopState);
            playToggleSound(true);
            mascot.refreshGear?.();
            mascot.setState("happy", shopState.equipped[item.slot] === item.id ? `哇！戴上「${item.name}」好帅呀！` : "先脱下来透透气~");
            renderAll();
            return;
          }

          const res = purchaseShopItem(totalStars, shopState, item.id);
          if (!res.ok) {
            playWrongSound();
            feedbackBox.className = "feedback-box feedback-warn";
            ruby.bind(feedbackTextEl, `💡 ${res.error}`);
            return;
          }
          shopState = res.state;
          stats = updatePetShopState(shopState);
          playCorrectSound();
          launchCelebration();
          showFloatingStar(`${item.icon} 兑换成功！`, heroBox);
          mascot.refreshGear?.();
          mascot.setState(
            "crown",
            isSnack
              ? `太香啦！吃了${item.name}，亲密度 +${item.id === "snack_cake" ? 20 : 10}！`
              : `谢谢小主人！我超喜欢这件${item.name}！`,
          );
          feedbackBox.className = "feedback-box feedback-correct";
          ruby.bind(feedbackTextEl, `🎉 成功兑换「${item.name}」！小柴犬开心得摇起了尾巴！`);
          renderAll();
        },
      });

      const descEl = el("p", { className: "shop-item-desc" });
      ruby.bind(descEl, item.desc);

      gridEl.appendChild(
        el("article", { className: `card shop-item-card${isEquipped ? " is-equipped" : ""}` }, [
          el("div", { className: "shop-item-icon", text: item.icon }),
          el("strong", { className: "shop-item-name", text: item.name }),
          descEl,
          actionBtn,
        ]),
      );
    });
  }

  function renderAll() {
    renderStatsBar();
    renderShopGrid();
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
