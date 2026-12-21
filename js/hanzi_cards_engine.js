/**
 * Elementary Chinese Polyphones, Confusable Characters, Stroke Order & Dictation Cards.
 */

export const HANZI_POLYPHONES = Object.freeze([
  {
    char: "长",
    readings: [
      { pinyin: "cháng", words: ["长短", "万里长城"], tip: "表示距离、时间长" },
      { pinyin: "zhǎng", words: ["长大", "班长"], tip: "表示生长、年长或负责人" },
    ],
  },
  {
    char: "乐",
    readings: [
      { pinyin: "lè", words: ["快乐", "乐于助人"], tip: "高兴、心情愉快" },
      { pinyin: "yuè", words: ["音乐", "乐器"], tip: "和声音、曲子有关" },
    ],
  },
  {
    char: "行",
    readings: [
      { pinyin: "xíng", words: ["行走", "人行横道"], tip: "走路、行动或可以" },
      { pinyin: "háng", words: ["银行", "一行树"], tip: "排成一排、行业或机构" },
    ],
  },
  {
    char: "重",
    readings: [
      { pinyin: "zhòng", words: ["重量", "重要"], tip: "分量沉、重要" },
      { pinyin: "chóng", words: ["重新", "重复"], tip: "再一次、重叠" },
    ],
  },
  {
    char: "只",
    readings: [
      { pinyin: "zhǐ", words: ["只要", "只有"], tip: "仅仅、只有" },
      { pinyin: "zhī", words: ["一只小鸡", "船只"], tip: "作量词或单独" },
    ],
  },
  {
    char: "看",
    readings: [
      { pinyin: "kàn", words: ["看见", "看书"], tip: "用眼睛看、阅读" },
      { pinyin: "kān", words: ["看守", "看门"], tip: "照看、守护" },
    ],
  },
  {
    char: "好",
    readings: [
      { pinyin: "hǎo", words: ["好人", "美好"], tip: "优点多、令人满意" },
      { pinyin: "hào", words: ["好奇", "爱好"], tip: "喜爱、喜欢" },
    ],
  },
  {
    char: "少",
    readings: [
      { pinyin: "shǎo", words: ["多少", "减少"], tip: "数量不多" },
      { pinyin: "shào", words: ["少年", "少先队"], tip: "年纪轻" },
    ],
  },
]);

export const HANZI_CONFUSABLES = Object.freeze([
  { pair: ["晴", "睛"], words: ["晴天（日字旁有太阳）", "眼睛（目字旁看东西）"], tip: "有日天放晴，有目是眼睛" },
  { pair: ["清", "请"], words: ["清水（三点水干净）", "请问（言字旁有礼貌）"], tip: "见水才清澈，说话要有礼" },
  { pair: ["己", "已"], words: ["自己（口全张开）", "已经（口半关）"], tip: "己不出头，已出半头，巳封顶" },
  { pair: "买 / 卖".split(" / "), words: ["买东西（没有十）", "卖东西（头上顶个十）"], tip: "卖东西十块钱起，买东西不用十" },
  { pair: ["直", "真"], words: ["直线（下面一横平）", "认真（下面撇和点）"], tip: "真下面有八条腿站得稳" },
  { pair: ["具", "真"], words: ["玩具（里面只有二横）", "真正（里面有三横）"], tip: "真字里面藏三横，可别漏掉一横" },
  { pair: ["辩", "辨"], words: ["辩论（中间是言）", "分辨（中间一点一撇）"], tip: "用言语辩论，用眼力分辨" },
  { pair: ["拔", "拨"], words: ["拔萝卜（右边是友多一点）", "拨钟表（右边是发）"], tip: "友字头上加一点是拔，发字旁边才是拨" },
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
]);

export const DICTATION_WORDS = Object.freeze([
  { lang: "zh", word: "春天", pinyin: "chūn tiān", hint: "四季之首，万物复苏的季节" },
  { lang: "zh", word: "认真", pinyin: "rèn zhēn", hint: "做事仔细不马虎（注意“真”里有三横）" },
  { lang: "zh", word: "已经", pinyin: "yǐ jīng", hint: "表示事情完成或时间过去了（“已”半封口）" },
  { lang: "zh", word: "晴天", pinyin: "qíng tiān", hint: "太阳高高挂的好天气" },
  { lang: "zh", word: "眼睛", pinyin: "yǎn jīng", hint: "用来看世界的明亮器官（两个都是目字旁）" },
  { lang: "zh", word: "快乐", pinyin: "kuài lè", hint: "开开心心、心情愉快" },
  { lang: "en", word: "apple", pinyin: "/ˈæpl/", hint: "一种红红脆脆的水果（苹果）" },
  { lang: "en", word: "school", pinyin: "/skuːl/", hint: "每天上课学习的地方（学校）" },
  { lang: "en", word: "friend", pinyin: "/frend/", hint: "一起玩耍学习的好伙伴（朋友）" },
  { lang: "en", word: "morning", pinyin: "/ˈmɔːrnɪŋ/", hint: "太阳升起的上午（早晨）" },
  { lang: "en", word: "pencil", pinyin: "/ˈpensl/", hint: "用来写字画画的文具（铅笔）" },
  { lang: "en", word: "rabbit", pinyin: "/ˈræbɪt/", hint: "长耳朵爱吃胡萝卜的小动物（兔子）" },
]);
