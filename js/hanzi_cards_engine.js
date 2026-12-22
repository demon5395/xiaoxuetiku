/**
 * Elementary Chinese Polyphones, Confusable Characters, Stroke Order & Graded Dictation Bank.
 */

export const HANZI_POLYPHONES = Object.freeze([
  {
    gradeGroup: "1-2",
    char: "长",
    readings: [
      { pinyin: "cháng", words: ["长短", "万里长城"], tip: "表示距离、时间长" },
      { pinyin: "zhǎng", words: ["长大", "班长"], tip: "表示生长、年长或负责人" },
    ],
  },
  {
    gradeGroup: "1-2",
    char: "乐",
    readings: [
      { pinyin: "lè", words: ["快乐", "乐于助人"], tip: "高兴、心情愉快" },
      { pinyin: "yuè", words: ["音乐", "乐器"], tip: "和声音、曲子有关" },
    ],
  },
  {
    gradeGroup: "1-2",
    char: "行",
    readings: [
      { pinyin: "xíng", words: ["行走", "人行横道"], tip: "走路、行动或可以" },
      { pinyin: "háng", words: ["银行", "一行树"], tip: "排成一排、行业或机构" },
    ],
  },
  {
    gradeGroup: "1-2",
    char: "只",
    readings: [
      { pinyin: "zhǐ", words: ["只要", "只有"], tip: "仅仅、只有" },
      { pinyin: "zhī", words: ["一只小鸡", "船只"], tip: "作量词或单独" },
    ],
  },
  {
    gradeGroup: "1-2",
    char: "少",
    readings: [
      { pinyin: "shǎo", words: ["多少", "减少"], tip: "数量不多" },
      { pinyin: "shào", words: ["少年", "少先队"], tip: "年纪轻" },
    ],
  },
  {
    gradeGroup: "3-4",
    char: "重",
    readings: [
      { pinyin: "zhòng", words: ["重量", "重要"], tip: "分量沉、重要" },
      { pinyin: "chóng", words: ["重新", "重复"], tip: "再一次、重叠" },
    ],
  },
  {
    gradeGroup: "3-4",
    char: "看",
    readings: [
      { pinyin: "kàn", words: ["看见", "看书"], tip: "用眼睛看、阅读" },
      { pinyin: "kān", words: ["看守", "看门"], tip: "照看、守护" },
    ],
  },
  {
    gradeGroup: "3-4",
    char: "好",
    readings: [
      { pinyin: "hǎo", words: ["好人", "美好"], tip: "优点多、令人满意" },
      { pinyin: "hào", words: ["好奇", "爱好"], tip: "喜爱、喜欢" },
    ],
  },
  {
    gradeGroup: "3-4",
    char: "觉",
    readings: [
      { pinyin: "jué", words: ["觉得", "自觉"], tip: "感受、意识" },
      { pinyin: "jiào", words: ["睡觉", "午觉"], tip: "睡眠休息" },
    ],
  },
  {
    gradeGroup: "3-4",
    char: "背",
    readings: [
      { pinyin: "bèi", words: ["背诵", "背面"], tip: "脊背或记熟念出" },
      { pinyin: "bēi", words: ["背包", "背书包"], tip: "用脊背驮着" },
    ],
  },
  {
    gradeGroup: "5-6",
    char: "鲜",
    readings: [
      { pinyin: "xiān", words: ["新鲜", "鲜艳"], tip: "刚采摘、色彩明亮" },
      { pinyin: "xiǎn", words: ["鲜为人知", "朝鲜"], tip: "很少、少见" },
    ],
  },
  {
    gradeGroup: "5-6",
    char: "省",
    readings: [
      { pinyin: "shěng", words: ["节省", "省会"], tip: "节约或行政区域" },
      { pinyin: "xǐng", words: ["反省", "醒省"], tip: "检查自己、醒悟" },
    ],
  },
  {
    gradeGroup: "5-6",
    char: "载",
    readings: [
      { pinyin: "zài", words: ["载重", "装载"], tip: "装运、承载" },
      { pinyin: "zǎi", words: ["记载", "一年半载"], tip: "记录或年岁" },
    ],
  },
  {
    gradeGroup: "5-6",
    char: "冠",
    readings: [
      { pinyin: "guān", words: ["树冠", "皇冠"], tip: "帽子或像帽子的顶部" },
      { pinyin: "guàn", words: ["冠军", "夺冠"], tip: "居第一位" },
    ],
  },
]);

export const HANZI_CONFUSABLES = Object.freeze([
  { pair: ["晴", "睛"], words: ["晴天（日字旁有太阳）", "眼睛（目字旁看东西）"], tip: "有日天放晴，有目是眼睛" },
  { pair: ["清", "请"], words: ["清水（三点水干净）", "请问（言字旁有礼貌）"], tip: "见水才清澈，说话要有礼" },
  { pair: ["己", "已"], words: ["自己（口全张开）", "已经（口半关）"], tip: "己不出头，已出半头，巳封顶" },
  { pair: ["买", "卖"], words: ["买东西（没有十）", "卖东西（头上顶个十）"], tip: "卖东西十块钱起，买东西不用十" },
  { pair: ["直", "真"], words: ["直线（下面一横平）", "认真（下面撇和点）"], tip: "真下面有八条腿站得稳" },
  { pair: ["具", "真"], words: ["玩具（里面只有二横）", "真正（里面有三横）"], tip: "真字里面藏三横，可别漏掉一横" },
  { pair: ["辩", "辨"], words: ["辩论（中间是言）", "分辨（中间一点一撇）"], tip: "用言语辩论，用眼力分辨" },
  { pair: ["拔", "拨"], words: ["拔萝卜（右边是友多一点）", "拨钟表（右边是发）"], tip: "友字头上加一点是拔，发字旁边才是拨" },
  { pair: ["坐", "座"], words: ["坐下（两个人坐在土上）", "座位（头顶有广字棚）"], tip: "动作是坐，有顶的地方叫座位" },
  { pair: ["像", "象"], words: ["好像（单人旁对比像）", "大象（长鼻动物）"], tip: "动物大象无单人，长得很像加单人" },
  { pair: ["喝", "渴"], words: ["喝水（要用嘴巴口字旁）", "口渴（想找水三点水）"], tip: "口渴要找三点水，喝水得张嘴巴喝" },
  { pair: ["带", "戴"], words: ["带领（随身带着走）", "戴帽（戴在头手腕）"], tip: "帽子眼镜戴身上，书包雨伞带手中" },
]);

export const HANZI_STROKE_CARDS = Object.freeze([
  {
    char: "火",
    pinyin: "huǒ",
    strokesCount: 4,
    order: "点 → 撇 → 撇 → 捺",
    mistake: "注意先写两边（点、短撇），再写中间的竖撇和捺！不要先写人字再点点。",
  },
  {
    char: "方",
    pinyin: "fāng",
    strokesCount: 4,
    order: "点 → 横 → 横折钩 → 撇",
    mistake: "先写横折钩，最后才写左下的撇！很多小朋友容易先撇后钩。",
  },
  {
    char: "万",
    pinyin: "wàn",
    strokesCount: 3,
    order: "横 → 横折钩 → 撇",
    mistake: "也是先写横折钩，再写撇！共有 3 画。",
  },
  {
    char: "凸",
    pinyin: "tū",
    strokesCount: 5,
    order: "竖 → 横 → 竖 → 横折折折 → 横",
    mistake: "共 5 画，最后底下一长横封口！",
  },
  {
    char: "凹",
    pinyin: "āo",
    strokesCount: 5,
    order: "竖 → 横折折 → 竖 → 横折 → 横",
    mistake: "也是 5 画，先左竖，再写中间转折，最后底横封口。",
  },
  {
    char: "水",
    pinyin: "shuǐ",
    strokesCount: 4,
    order: "竖钩 → 横撇 → 撇 → 捺",
    mistake: "先写中间竖钩，再写左边横撇（一笔连写！），最后右撇和捺。",
  },
  {
    char: "九",
    pinyin: "jiǔ",
    strokesCount: 2,
    order: "撇 → 横折弯钩",
    mistake: "一共只有 2 画，先撇后横折弯钩，不要写成先横再撇。",
  },
  {
    char: "里",
    pinyin: "lǐ",
    strokesCount: 7,
    order: "竖 → 横折 → 横 → 横 → 竖 → 横 → 横",
    mistake: "先写上面的田字四画后，再写中间竖，最后写底下两横！",
  },
  {
    char: "出",
    pinyin: "chū",
    strokesCount: 5,
    order: "竖折 → 竖 → 竖 → 竖折 → 竖",
    mistake: "共 5 画，第三笔是中间一长竖贯穿下来，不是两座山叠起来！",
  },
  {
    char: "比",
    pinyin: "bǐ",
    strokesCount: 4,
    order: "横 → 竖提 → 撇 → 竖弯钩",
    mistake: "右边第三笔是撇（不是横），共 4 画。",
  },
]);

export const DICTATION_WORDS = Object.freeze([
  // 1-2年级 语文
  { gradeGroup: "1-2", lang: "zh", word: "春天", pinyin: "chūn tiān", hint: "四季之首，万物复苏的季节" },
  { gradeGroup: "1-2", lang: "zh", word: "认真", pinyin: "rèn zhēn", hint: "做事仔细不马虎（注意“真”里有三横）" },
  { gradeGroup: "1-2", lang: "zh", word: "已经", pinyin: "yǐ jīng", hint: "表示事情完成或时间过去了（“已”半封口）" },
  { gradeGroup: "1-2", lang: "zh", word: "晴天", pinyin: "qíng tiān", hint: "太阳高高挂的好天气" },
  { gradeGroup: "1-2", lang: "zh", word: "眼睛", pinyin: "yǎn jīng", hint: "用来看世界的明亮器官（两个都是目字旁）" },
  { gradeGroup: "1-2", lang: "zh", word: "快乐", pinyin: "kuài lè", hint: "开开心心、心情愉快" },
  // 3-4年级 语文
  { gradeGroup: "3-4", lang: "zh", word: "观察", pinyin: "guān chá", hint: "仔细察看事物或现象" },
  { gradeGroup: "3-4", lang: "zh", word: "继续", pinyin: "jì xù", hint: "连下去、不间断地做" },
  { gradeGroup: "3-4", lang: "zh", word: "茂盛", pinyin: "mào shèng", hint: "形容植物长得又多又茁壮" },
  { gradeGroup: "3-4", lang: "zh", word: "骄傲", pinyin: "jiāo ào", hint: "自豪，或自以为了不起" },
  { gradeGroup: "3-4", lang: "zh", word: "安静", pinyin: "ān jìng", hint: "没有吵闹声，很静谧" },
  { gradeGroup: "3-4", lang: "zh", word: "温暖", pinyin: "wēn nuǎn", hint: "暖和让人觉得舒服" },
  // 5-6年级 语文
  { gradeGroup: "5-6", lang: "zh", word: "珍惜", pinyin: "zhēn xī", hint: "爱惜宝贵的时间或东西" },
  { gradeGroup: "5-6", lang: "zh", word: "鼓励", pinyin: "gǔ lì", hint: "激发别人鼓起勇气努力" },
  { gradeGroup: "5-6", lang: "zh", word: "谨慎", pinyin: "jǐn shèn", hint: "说话做事非常小心慎重" },
  { gradeGroup: "5-6", lang: "zh", word: "和谐", pinyin: "hé xié", hint: "配合得恰当融洽" },
  { gradeGroup: "5-6", lang: "zh", word: "谦虚", pinyin: "qiān xū", hint: "不自满、虚心向别人学习" },
  { gradeGroup: "5-6", lang: "zh", word: "智慧", pinyin: "zhì huì", hint: "聪明才智和思考能力" },
  // 1-2年级 英语
  { gradeGroup: "1-2", lang: "en", word: "apple", pinyin: "/ˈæpl/", hint: "红红脆脆的水果（苹果）" },
  { gradeGroup: "1-2", lang: "en", word: "rabbit", pinyin: "/ˈræbɪt/", hint: "长耳朵爱吃胡萝卜的小动物（兔子）" },
  { gradeGroup: "1-2", lang: "en", word: "pencil", pinyin: "/ˈpensl/", hint: "写作业常用的文具（铅笔）" },
  { gradeGroup: "1-2", lang: "en", word: "morning", pinyin: "/ˈmɔːrnɪŋ/", hint: "太阳升起的上午（早晨）" },
  // 3-4年级 英语
  { gradeGroup: "3-4", lang: "en", word: "school", pinyin: "/skuːl/", hint: "每天上课学习的地方（学校）" },
  { gradeGroup: "3-4", lang: "en", word: "friend", pinyin: "/frend/", hint: "一起玩耍学习的好伙伴（朋友）" },
  { gradeGroup: "3-4", lang: "en", word: "library", pinyin: "/ˈlaɪbrəri/", hint: "借阅很多图书的地方（图书馆）" },
  { gradeGroup: "3-4", lang: "en", word: "weather", pinyin: "/ˈweðər/", hint: "刮风下雨或晴朗（天气）" },
  // 5-6年级 英语
  { gradeGroup: "5-6", lang: "en", word: "science", pinyin: "/ˈsaɪəns/", hint: "研究自然规律的学科（科学）" },
  { gradeGroup: "5-6", lang: "en", word: "museum", pinyin: "/mjuːˈziːəm/", hint: "参观历史文物和恐龙化石的地方（博物馆）" },
  { gradeGroup: "5-6", lang: "en", word: "exercise", pinyin: "/ˈeksərsaɪz/", hint: "跑步跳绳做练习（锻炼/练习）" },
  { gradeGroup: "5-6", lang: "en", word: "important", pinyin: "/ɪmˈpɔːrtnt/", hint: "非常关键有分量的（重要的）" },
]);

const ENGLISH_EXTRA_LETTERS = ["e", "a", "r", "t", "i", "o", "n", "s", "l", "u", "d", "c", "m"];

function shuffleWithRng(list, rng = Math.random) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function buildEnglishTilePuzzle(word, rng = Math.random) {
  const target = String(word || "").trim().toLowerCase();
  const letters = target.split("");
  const targetSet = new Set(letters);
  const distractors = [];
  const rotated = shuffleWithRng(ENGLISH_EXTRA_LETTERS, rng);
  for (const ch of rotated) {
    if (!targetSet.has(ch) && !distractors.includes(ch)) {
      distractors.push(ch);
      if (distractors.length >= 2) break;
    }
  }
  while (distractors.length < 2) {
    const fallback = rotated[distractors.length % rotated.length] || "x";
    distractors.push(fallback);
  }
  const combined = shuffleWithRng([...letters, ...distractors], rng);
  return {
    target,
    length: letters.length,
    tiles: combined.map((ch, idx) => ({ id: idx, ch })),
  };
}

export const CONFUSABLE_CHAR_CHOICES = Object.freeze({
  春: ["看", "香", "青"],
  天: ["大", "夫", "太"],
  认: ["让", "人", "以"],
  真: ["直", "具", "值"],
  已: ["己", "巴", "以"],
  经: ["轻", "青", "净"],
  晴: ["睛", "情", "清"],
  眼: ["银", "很", "跟"],
  睛: ["晴", "精", "清"],
  快: ["块", "决", "欢"],
  乐: ["东", "牙", "车"],
  观: ["现", "欢", "见"],
  察: ["查", "茶", "家"],
  继: ["断", "记", "计"],
  续: ["读", "卖", "许"],
  茂: ["花", "草", "成"],
  盛: ["成", "胜", "城"],
  骄: ["桥", "高", "娇"],
  傲: ["奥", "好", "笑"],
  安: ["按", "字", "家"],
  静: ["净", "青", "清"],
  温: ["湿", "渴", "清"],
  暖: ["缓", "爱", "热"],
  珍: ["真", "诊", "珠"],
  惜: ["借", "错", "昔"],
  鼓: ["故", "喜", "苦"],
  励: ["历", "力", "丽"],
  谨: ["紧", "仅", "尽"],
  慎: ["真", "顺", "信"],
  和: ["合", "禾", "知"],
  谐: ["皆", "写", "协"],
  谦: ["歉", "廉", "兼"],
  虚: ["虑", "虎", "处"],
  智: ["知", "志", "至"],
  慧: ["惠", "会", "思"],
});

const FALLBACK_ZH_POOL = ["人", "大", "天", "心", "明", "和", "好", "见", "新", "清"];

export function buildChinesePickPuzzle(wordItem, rng = Math.random) {
  const target = String(wordItem?.word || "").trim();
  const chars = Array.from(target);
  const syllables = String(wordItem?.pinyin || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const slots = chars.map((ch, index) => {
    const candidates = [
      ...(CONFUSABLE_CHAR_CHOICES[ch] || []),
      ...FALLBACK_ZH_POOL,
    ];
    const distractors = [];
    for (const cand of candidates) {
      if (cand !== ch && !distractors.includes(cand)) {
        distractors.push(cand);
        if (distractors.length >= 3) break;
      }
    }
    return {
      index,
      answer: ch,
      pinyin: syllables[index] || "",
      choices: shuffleWithRng([ch, ...distractors], rng),
    };
  });

  return {
    target,
    slots,
  };
}
