/**
 * Pure-JS Shiba Inu Star Shop (星星小屋换装/喂养) & Daily Check-in Streak Engine.
 */

export const PET_SHOP_ITEMS = Object.freeze([
  { id: "hat_cap", slot: "hat", icon: "🧢", name: "活力棒球帽", cost: 5, desc: "阳光少年风，刷题元气满满" },
  { id: "hat_grad", slot: "hat", icon: "🎓", name: "小小博士帽", cost: 12, desc: "戴上它就是全科知识小博士" },
  { id: "hat_crown", slot: "hat", icon: "👑", name: "金色冠军冠", cost: 20, desc: "闪闪发光的学霸专属皇冠" },
  { id: "acc_bag", slot: "acc", icon: "🎒", name: "元气小书包", cost: 6, desc: "背上书包去知识乐园探险" },
  { id: "acc_glasses", slot: "acc", icon: "🕶️", name: "炫酷小墨镜", cost: 10, desc: "算24大侦探出门必备装备" },
  { id: "acc_ribbon", slot: "acc", icon: "🎀", name: "幸运蝴蝶结", cost: 8, desc: "带来连对好手气的可爱蝴蝶结" },
  { id: "snack_bone", slot: "snack", icon: "🦴", name: "香香小骨头", cost: 3, desc: "喂给小柴犬吃，亲密度 +10 ❤️" },
  { id: "snack_cake", slot: "snack", icon: "🧁", name: "星星纸杯蛋糕", cost: 5, desc: "甜蜜美味零食，亲密度 +20 ❤️" },
]);

export function computeAvailableStars(totalStars, shopState) {
  const total = Math.max(0, Number(totalStars || 0));
  const spent = Math.max(0, Number(shopState?.spentStars || 0));
  return Math.max(0, total - spent);
}

export function purchaseShopItem(totalStars, shopState, itemId) {
  const item = PET_SHOP_ITEMS.find((it) => it.id === itemId);
  if (!item) return { ok: false, error: "商品不存在" };

  const current = {
    spentStars: Number(shopState?.spentStars || 0),
    unlockedItems: Array.isArray(shopState?.unlockedItems) ? shopState.unlockedItems.slice() : [],
    equipped: {
      hat: shopState?.equipped?.hat || null,
      acc: shopState?.equipped?.acc || null,
    },
    affection: Number(shopState?.affection || 0),
  };

  if (item.slot !== "snack" && current.unlockedItems.includes(item.id)) {
    return { ok: false, error: "这件装扮已经解锁啦，直接点击佩戴即可！" };
  }

  const avail = computeAvailableStars(totalStars, current);
  if (avail < item.cost) {
    return {
      ok: false,
      error: `可用星星还差 ${item.cost - avail} 颗，再去刷几题赚星星吧！`,
    };
  }

  current.spentStars += item.cost;
  if (item.slot === "snack") {
    current.affection += item.id === "snack_cake" ? 20 : 10;
  } else {
    current.unlockedItems.push(item.id);
    current.equipped[item.slot] = item.id;
  }
  return { ok: true, item, state: current };
}

export function toggleEquipShopItem(shopState, itemId) {
  const item = PET_SHOP_ITEMS.find((it) => it.id === itemId);
  if (!item || item.slot === "snack") return shopState;
  const unlocked = Array.isArray(shopState?.unlockedItems) ? shopState.unlockedItems : [];
  if (!unlocked.includes(itemId)) return shopState;

  const equipped = {
    hat: shopState?.equipped?.hat || null,
    acc: shopState?.equipped?.acc || null,
  };
  equipped[item.slot] = equipped[item.slot] === itemId ? null : itemId;
  return {
    ...shopState,
    equipped,
  };
}

function prevDateStr(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - 1));
  return dt.toISOString().slice(0, 10);
}

export function computeCheckinStreak(datesList, todayKey) {
  const set = new Set(Array.isArray(datesList) ? datesList : []);
  if (!todayKey || !set.has(todayKey)) {
    // Check if yesterday was checked in so streak displays live before today's session.
    const yest = todayKey ? prevDateStr(todayKey) : "";
    if (!yest || !set.has(yest)) return 0;
    let streak = 0;
    let cursor = yest;
    while (set.has(cursor)) {
      streak += 1;
      cursor = prevDateStr(cursor);
    }
    return streak;
  }
  let streak = 0;
  let cursor = todayKey;
  while (set.has(cursor)) {
    streak += 1;
    cursor = prevDateStr(cursor);
  }
  return streak;
}
