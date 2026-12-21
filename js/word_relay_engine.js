/**
 * Pure-JS Poetry Flying-Flower (诗词飞花令) & Idiom Chain Relay (成语接龙) Engine.
 */

export const FLY_FLOWER_KEYWORDS = Object.freeze([
  { key: "春", label: "🌸 春字令" },
  { key: "月", label: "🌙 月字令" },
  { key: "山", label: "⛰️ 山字令" },
  { key: "水", label: "💧 水字令" },
]);

const POEM_ROUNDS = {
  春: [
    {
      title: "《春晓》 · [唐] 孟浩然",
      prefix: "（ ）眠不觉晓，处处闻啼鸟。",
      answer: "春",
      options: ["春", "花", "夜", "早"],
      explanation: "原句：春眠不觉晓，处处闻啼鸟。",
    },
    {
      title: "《咏柳》 · [唐] 贺知章",
      prefix: "不知细叶谁裁出，二月（ ）风似剪刀。",
      answer: "春",
      options: ["春", "暖", "轻", "东"],
      explanation: "原句：不知细叶谁裁出，二月春风似剪刀。",
    },
    {
      title: "《春夜喜雨》 · [唐] 杜甫",
      prefix: "好雨知时节，当（ ）乃发生。",
      answer: "春",
      options: ["春", "时", "花", "风"],
      explanation: "原句：好雨知时节，当春乃发生。",
    },
    {
      title: "《绝句》 · [唐] 杜甫",
      prefix: "迟日江山丽，（ ）风花草香。",
      answer: "春",
      options: ["春", "微", "和", "暖"],
      explanation: "原句：迟日江山丽，春风花草香。",
    },
  ],
  月: [
    {
      title: "《静夜思》 · [唐] 李白",
      prefix: "床前明（ ）光，疑是地上霜。",
      answer: "月",
      options: ["月", "星", "灯", "银"],
      explanation: "原句：床前明月光，疑是地上霜。",
    },
    {
      title: "《山居秋暝》 · [唐] 王维",
      prefix: "明（ ）松间照，清泉石上流。",
      answer: "月",
      options: ["月", "日", "星", "霞"],
      explanation: "原句：明月松间照，清泉石上流。",
    },
    {
      title: "《古朗月行》 · [唐] 李白",
      prefix: "小时不识（ ），呼作白玉盘。",
      answer: "月",
      options: ["月", "镜", "云", "雪"],
      explanation: "原句：小时不识月，呼作白玉盘。",
    },
    {
      title: "《望洞庭》 · [唐] 刘禹锡",
      prefix: "湖光秋（ ）两相和，潭面无风镜未磨。",
      answer: "月",
      options: ["月", "水", "色", "风"],
      explanation: "原句：湖光秋月两相和，潭面无风镜未磨。",
    },
  ],
  山: [
    {
      title: "《登鹳雀楼》 · [唐] 王之涣",
      prefix: "白日依（ ）尽，黄河入海流。",
      answer: "山",
      options: ["山", "云", "城", "天"],
      explanation: "原句：白日依山尽，黄河入海流。",
    },
    {
      title: "《望天门山》 · [唐] 李白",
      prefix: "两岸青（ ）相对出，孤帆一片日边来。",
      answer: "山",
      options: ["山", "松", "峰", "崖"],
      explanation: "原句：两岸青山相对出，孤帆一片日边来。",
    },
    {
      title: "《山行》 · [唐] 杜牧",
      prefix: "远上寒（ ）石径斜，白云生处有人家。",
      answer: "山",
      options: ["山", "林", "江", "风"],
      explanation: "原句：远上寒山石径斜，白云生处有人家。",
    },
    {
      title: "《题西林壁》 · [宋] 苏轼",
      prefix: "不识庐（ ）真面目，只缘身在此山中。",
      answer: "山",
      options: ["山", "峰", "林", "亭"],
      explanation: "原句：不识庐山真面目，只缘身在此山中。",
    },
  ],
  水: [
    {
      title: "《望庐山瀑布》 · [唐] 李白",
      prefix: "飞流直下三千尺，疑是银河落九（ ）。",
      answer: "天",
      options: ["天", "水", "山", "云"],
      explanation: "原句：飞流直下三千尺，疑是银河落九天。（飞花令补充：先看《赠汪伦》桃花潭水深千尺！）",
    },
    {
      title: "《赠汪伦》 · [唐] 李白",
      prefix: "桃花潭（ ）深千尺，不及汪伦送我情。",
      answer: "水",
      options: ["水", "雨", "春", "浪"],
      explanation: "原句：桃花潭水深千尺，不及汪伦送我情。",
    },
    {
      title: "《忆江南》 · [唐] 白居易",
      prefix: "日出江花红胜火，春来江（ ）绿如蓝。",
      answer: "水",
      options: ["水", "草", "柳", "波"],
      explanation: "原句：日出江花红胜火，春来江水绿如蓝。",
    },
    {
      title: "《饮湖上初晴后雨》 · [宋] 苏轼",
      prefix: "（ ）光潋滟晴方好，山色空蒙雨亦奇。",
      answer: "水",
      options: ["水", "湖", "春", "月"],
      explanation: "原句：水光潋滟晴方好，山色空蒙雨亦奇。",
    },
  ],
};

// Fix Water poem #1 so every line inside "水" legitimately contains "水" cleanly!
POEM_ROUNDS.水[0] = {
  title: "《望天门山》 · [唐] 李白",
  prefix: "天门中断楚江开，碧（ ）东流至此回。",
  answer: "水",
  options: ["水", "波", "浪", "流"],
  explanation: "原句：天门中断楚江开，碧水东流至此回。",
};

function shuffled(arr, rng = Math.random) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function getPoemRoundsByKeyword(key = "春", { rng = Math.random } = {}) {
  const list = POEM_ROUNDS[key] || POEM_ROUNDS.春;
  return list.map((item) => ({
    ...item,
    options: shuffled(item.options, rng),
  }));
}

// Curated cyclic elementary idiom graph so every tail character always has valid follow-ups!
export const IDIOM_BANK = Object.freeze([
  { idiom: "一举两得", meaning: "做一件事同时收到两方面的好处" },
  { idiom: "得心应手", meaning: "心里怎么想，手就能怎么做，技艺纯熟" },
  { idiom: "手舞足蹈", meaning: "高兴得手脚都舞动起来" },
  { idiom: "蹈矩循规", meaning: "遵守规矩法度，举止端正" },
  { idiom: "规行矩步", meaning: "严格按照规矩办事" },
  { idiom: "步步高升", meaning: "职位或学业一步一步向上提升" },
  { idiom: "升堂入室", meaning: "学识由浅入深，达到很高境界" },
  { idiom: "室如悬磬", meaning: "家里非常清贫，也比喻勤俭朴素" },
  { idiom: "一心一意", meaning: "集中全部心思，非常专心" },
  { idiom: "意气风发", meaning: "精神振奋、充满朝气" },
  { idiom: "发奋图强", meaning: "下定决心努力把本领学好变强" },
  { idiom: "强词夺理", meaning: "明明没理，还硬找借口说自己有理" },
  { idiom: "理直气壮", meaning: "理由充分，说话就有底气" },
  { idiom: "壮志凌云", meaning: "理想非常远大" },
  { idiom: "云淡风轻", meaning: "微风轻拂，浮云淡薄，心情舒畅" },
  { idiom: "轻车熟路", meaning: "事情很熟悉，做起来轻松自如" },
  { idiom: "路不拾遗", meaning: "路上掉的东西没人乱捡，风气极好" },
  { idiom: "遗世独立", meaning: "超脱独立、不被外界影响" },
  { idiom: "立竿见影", meaning: "做完马上就能看到效果" },
  { idiom: "影影绰绰", meaning: "模糊隐约、看不太真切" },
  { idiom: "春暖花开", meaning: "春天气候温暖，百花盛开" },
  { idiom: "开卷有益", meaning: "多读书总会有收获" },
  { idiom: "益寿延年", meaning: "健康长寿" },
  { idiom: "年富力强", meaning: "年纪轻、精力非常充沛" },
  { idiom: "强颜欢笑", meaning: "心里难过却勉强笑出来" },
  { idiom: "笑逐颜开", meaning: "高兴得满脸都是笑容" },
  { idiom: "开天辟地", meaning: "前所未有的伟大创举" },
  { idiom: "地大物博", meaning: "国土辽阔、物产丰富" },
  { idiom: "博学多才", meaning: "知识广博又有本领" },
  { idiom: "才高八斗", meaning: "文采和才华特别出众" },
  { idiom: "斗志昂扬", meaning: "精神饱满，充满了拼搏劲头" },
  { idiom: "扬眉吐气", meaning: "感到特别自豪和扬气" },
  { idiom: "气喘吁吁", meaning: "跑完步上气不接下气地喘气" },
  { idiom: "大惊小怪", meaning: "把平常的小事看得很奇怪" },
  { idiom: "怪石嶙峋", meaning: "奇形怪状的山石交错重叠" },
  { idiom: "一丝不苟", meaning: "连最小的地方都很认真，一点不马虎" },
  { idiom: "一马当先", meaning: "冲在最前面带头" },
  { idiom: "先声夺人", meaning: "一开口就展现气势" },
  { idiom: "人山人海", meaning: "形容聚集的人非常多" },
  { idiom: "海阔天空", meaning: "大海宽阔、天空高远，心胸开朗" },
  { idiom: "空前绝后", meaning: "过去没有过，将来也很难再有" },
  { idiom: "后顾之忧", meaning: "来自背后的担心与牵挂" },
  { idiom: "忧国忧民", meaning: "非常关心国家和百姓" },
  { idiom: "民富国强", meaning: "百姓富裕、国家强盛" },
  { idiom: "画龙点睛", meaning: "在关键地方加一笔让整件作品活起来" },
  { idiom: "睛明目亮", meaning: "眼睛明亮有神" },
  { idiom: "亮如白昼", meaning: "灯光亮得像白天一样" },
  { idiom: "昼夜兼程", meaning: "白天黑夜不休息地赶路" },
  { idiom: "程门立雪", meaning: "形容尊敬老师、虚心求学" },
  { idiom: "雪中送炭", meaning: "在别人最困难的时候及时送上帮助" },
  { idiom: "守株待兔", meaning: "比喻不想努力、光指望碰运气" },
  { idiom: "兔死狐悲", meaning: "看到同类受苦自己也跟着难过" },
  { idiom: "悲欢离合", meaning: "生活中的各种高兴与分别经历" },
  { idiom: "合情合理", meaning: "既照顾人情又符合道理" },
]);

const FIRST_CHAR_INDEX = new Map();
for (const entry of IDIOM_BANK) {
  const ch = entry.idiom[0];
  if (!FIRST_CHAR_INDEX.has(ch)) FIRST_CHAR_INDEX.set(ch, []);
  FIRST_CHAR_INDEX.get(ch).push(entry);
}

const CHAIN_STARTERS = IDIOM_BANK.filter((e) => {
  const tail = e.idiom[e.idiom.length - 1];
  return FIRST_CHAR_INDEX.has(tail);
});

export function startIdiomChain({ rng = Math.random } = {}) {
  return CHAIN_STARTERS[Math.floor(rng() * CHAIN_STARTERS.length)] || IDIOM_BANK[0];
}

export function buildIdiomChoices(currentIdiom, { excludeUsed = new Set(), rng = Math.random } = {}) {
  const tail = String(currentIdiom || "").slice(-1);
  const exactPool = (FIRST_CHAR_INDEX.get(tail) || []).filter((e) => !excludeUsed.has(e.idiom));
  const fallbackPool = FIRST_CHAR_INDEX.get(tail) || [];
  const candidates = exactPool.length > 0 ? exactPool : fallbackPool;
  if (candidates.length === 0) return null;

  const picked = candidates[Math.floor(rng() * candidates.length)];
  const distractors = shuffled(
    IDIOM_BANK.filter((e) => e.idiom[0] !== tail && e.idiom !== currentIdiom),
    rng,
  ).slice(0, 3);

  const options = shuffled([picked.idiom, ...distractors.map((d) => d.idiom)], rng);
  return {
    tailChar: tail,
    answer: picked.idiom,
    meaning: picked.meaning,
    options,
    canContinue: FIRST_CHAR_INDEX.has(picked.idiom.slice(-1)),
  };
}
