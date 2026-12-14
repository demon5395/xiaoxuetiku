"""1-6 年级英语（1-2启蒙与3-6人教版PEP同步）扩充题库（反义词、固定搭配、自然拼读、词形变换、日常情景对话）。"""

from __future__ import annotations

import random
from typing import Callable

from backend.subjects._common import make_question_builders

_make_choice, _make_tf, _make_blank = make_question_builders("english", "eng")

_SYNONYM_GROUPS: tuple[frozenset[str], ...] = (
    frozenset({"big", "large"}),
    frozenset({"fast", "quick"}),
    frozenset({"happy", "glad"}),
    frozenset({"small", "little"}),
    frozenset({"tall", "high"}),
    frozenset({"begin", "start"}),
    frozenset({"end", "finish"}),
    frozenset({"vacation", "holiday"}),
    frozenset({"大的", "巨大的"}),
    frozenset({"快的", "迅速的"}),
    frozenset({"开心的", "高兴的", "快乐的"}),
    frozenset({"小的", "年幼的"}),
    frozenset({"开始", "着手"}),
    frozenset({"结束", "完成"}),
)


def _conflict_set(val: str) -> set[str]:
    out = {val}
    for grp in _SYNONYM_GROUPS:
        if val in grp:
            out.update(grp)
    return out


# ---------------------------------------------------------------------------
# 1. 核心词汇与反义词 (每年级 12 组 × 6 年级 = 72 组)
#    (grade, word, zh, ant, ant_zh, mask_ant)
# ---------------------------------------------------------------------------

_ANTONYM_ITEMS: tuple[tuple[int, str, str, str, str, str], ...] = (
    # 1 年级
    (1, "big", "大的", "small", "小的", "sm_ll"),
    (1, "tall", "高的", "short", "矮的", "sh_rt"),
    (1, "black", "黑色的", "white", "白色的", "wh_t_"),
    (1, "hot", "热的", "cold", "冷的", "c_ld"),
    (1, "yes", "是", "no", "不是", "n_"),
    (1, "up", "向上", "down", "向下", "d_wn"),
    (1, "open", "打开", "close", "关上", "cl_s_"),
    (1, "day", "白天", "night", "夜晚", "n_ght"),
    (1, "boy", "男孩", "girl", "女孩", "g_rl"),
    (1, "good", "好的", "bad", "坏的", "b_d"),
    (1, "new", "新的", "old", "旧的", "o_d"),
    (1, "happy", "开心的", "sad", "难过的", "s_d"),

    # 2 年级
    (2, "fat", "胖的", "thin", "瘦的", "th_n"),
    (2, "warm", "温暖的", "cool", "凉爽的", "c_ _l"),
    (2, "young", "年轻的", "aged", "年老的", "ag_d"),
    (2, "clean", "干净的", "dirty", "脏的", "d_rty"),
    (2, "left", "左边", "right", "右边", "r_ght"),
    (2, "fast", "快的", "slow", "慢的", "sl_w"),
    (2, "come", "来", "go", "去", "g_"),
    (2, "sit", "坐", "stand", "站", "st_nd"),
    (2, "smile", "微笑", "cry", "哭泣", "cr_"),
    (2, "front", "前面", "back", "后面", "b_ck"),
    (2, "dark", "黑暗的", "bright", "明亮的", "br_ght"),
    (2, "soft", "柔软的", "hard", "坚硬的", "h_rd"),

    # 3 年级 (PEP 三上下)
    (3, "heavy", "重的", "light", "轻的", "l_ght"),
    (3, "strong", "强壮的", "weak", "虚弱的", "w_ak"),
    (3, "cheap", "便宜的", "dear", "昂贵的", "d_ar"),
    (3, "near", "近的", "far", "远的", "f_r"),
    (3, "early", "早的", "late", "迟的", "l_te"),
    (3, "wet", "湿的", "dry", "干的", "dr_"),
    (3, "full", "满的", "empty", "空的", "e_pty"),
    (3, "easy", "容易的", "difficult", "困难的", "d_ff_c_lt"),
    (3, "noisy", "吵闹的", "quiet", "安静的", "qu_et"),
    (3, "same", "相同的", "different", "不同的", "d_ff_r_nt"),
    (3, "always", "总是", "never", "从不", "n_v_r"),
    (3, "borrow", "借入", "lend", "借出", "l_nd"),

    # 4 年级 (PEP 四上下)
    (4, "busy", "忙碌的", "free", "空闲的", "fr_e"),
    (4, "interesting", "有趣的", "boring", "无聊的", "b_r_ng"),
    (4, "sweet", "甜的", "sour", "酸的", "s_ur"),
    (4, "push", "推", "pull", "拉", "p_ll"),
    (4, "above", "在……上方", "below", "在……下方", "b_l_w"),
    (4, "inside", "在里面", "outside", "在外面", "o_ts_d_"),
    (4, "safe", "安全的", "dangerous", "危险的", "d_ng_r_us"),
    (4, "polite", "有礼貌的", "rude", "粗鲁的", "r_d_"),
    (4, "turn on", "打开（电器）", "turn off", "关掉（电器）", "t_rn _ff"),
    (4, "put on", "穿上", "take off", "脱下", "t_k_ _ff"),
    (4, "better", "更好的", "worse", "更糟的", "w_rs_"),
    (4, "win", "赢", "lose", "输", "l_s_"),

    # 5 年级 (PEP 五上下)
    (5, "active", "积极活跃的", "shy", "害羞文静的", "sh_"),
    (5, "fresh", "新鲜的", "stale", "不新鲜的", "st_l_"),
    (5, "strict", "严格的", "gentle", "温和宽容的", "g_ntl_"),
    (5, "helpful", "乐于助人的", "selfish", "自私的", "s_lf_sh"),
    (5, "clever", "聪明的", "foolish", "愚蠢的", "f_ _l_sh"),
    (5, "begin", "开始", "finish", "结束", "f_n_sh"),
    (5, "remember", "记得", "forget", "忘记", "f_rg_t"),
    (5, "first", "第一/首先", "last", "最后", "l_st"),
    (5, "often", "经常", "seldom", "很少", "s_ld_m"),
    (5, "true", "真的", "false", "假的", "f_ls_"),
    (5, "love", "喜爱", "hate", "讨厌", "h_t_"),
    (5, "rich", "富裕的", "poor", "贫穷的", "p_ _r"),

    # 6 年级 (PEP 六上下)
    (6, "wide", "宽的", "narrow", "窄的", "n_rr_w"),
    (6, "deep", "深的", "shallow", "浅的", "sh_ll_w"),
    (6, "excited", "兴奋的", "bored", "无聊的", "b_r_d"),
    (6, "brave", "勇敢的", "afraid", "害怕的", "afr_id"),
    (6, "healthy", "健康的", "ill", "生病的", "i_l"),
    (6, "straight", "直的", "curved", "弯曲的", "c_rv_d"),
    (6, "modern", "现代的", "ancient", "古代的", "anc_ _nt"),
    (6, "loudly", "大声地", "silently", "安静地", "s_l_ntly"),
    (6, "careful", "仔细的", "careless", "粗心的", "c_r_l_ss"),
    (6, "appear", "出现", "disappear", "消失", "d_s_pp_ar"),
    (6, "agree", "同意", "refuse", "拒绝", "r_f_s_"),
    (6, "success", "成功", "failure", "失败", "f_il_r_"),
)

# ---------------------------------------------------------------------------
# 2. 固定搭配与常用短语 (每年级 12 条 × 6 年级 = 72 条)
#    (grade, phrase, zh, sent_tmpl, missing_word, distractors_3, wrong_zh, expl)
# ---------------------------------------------------------------------------

_COLLOCATION_ITEMS: tuple[tuple, ...] = (
    # 1 年级
    (1, "stand up", "起立", "Class begins! Please stand ____.", "up", ("down", "in", "on"), "坐下", "“stand up”意为“起立”。"),
    (1, "sit down", "坐下", "Please sit ____ and open your book.", "down", ("up", "out", "at"), "起立", "“sit down”意为“坐下”。"),
    (1, "look at", "看……", "Look ____ the cute panda!", "at", ("to", "in", "on"), "听……", "“look at + 事物”表示“看某物”。"),
    (1, "point to", "指向……", "Point ____ the red apple.", "to", ("on", "by", "of"), "拿走……", "“point to ...”表示“指向……”。"),
    (1, "open your book", "打开你的书", "Please ____ your book to page 5.", "open", ("close", "eat", "run"), "合上你的书", "“open your book”意为“打开你的书”。"),
    (1, "close your eyes", "闭上你的眼睛", "Let's play a game. Close your ____.", "eyes", ("books", "bags", "pens"), "睁开你的眼睛", "“close your eyes”意为“闭上你的眼睛”。"),
    (1, "clap your hands", "拍拍你的手", "If you are happy, clap your ____.", "hands", ("feet", "ears", "noses"), "跺跺你的脚", "“clap your hands”意为“拍拍你的手”。"),
    (1, "touch your nose", "摸摸你的鼻子", "Follow me: ____ your nose!", "touch", ("drink", "eat", "sing"), "看看你的手", "“touch your nose”意为“摸摸你的鼻子”。"),
    (1, "good morning", "早上好", "____ morning, Miss Li!", "Good", ("Bad", "Fine", "Nice"), "晚上好", "“Good morning”用于早晨问好。"),
    (1, "thank you", "谢谢你", "____ you for your help!", "Thank", ("Look", "Give", "Meet"), "对不起", "“Thank you”用于向别人表示感谢。"),
    (1, "colour it green", "把它涂成绿色", "Draw a tree and ____ it green.", "colour", ("read", "walk", "jump"), "把它擦掉", "“colour it + 颜色”表示“把它涂成某种颜色”。"),
    (1, "my name", "我的名字", "Hello, ____ name is Tim.", "my", ("I", "me", "you"), "你的书包", "“my name”意为“我的名字”。"),

    # 2 年级
    (2, "go to school", "去上学", "I go ____ school at seven thirty.", "to", ("at", "on", "for"), "放学回家", "“go to school”固定搭配表示“去上学”。"),
    (2, "go home", "回家", "School is over. Let's ____ home.", "go", ("come", "do", "see"), "去学校", "“go home”中间不加 to，意为“回家”。"),
    (2, "wash your hands", "洗手", "Please wash your ____ before dinner.", "hands", ("legs", "ears", "shoes"), "洗脸", "“wash your hands”表示“洗手”。"),
    (2, "brush your teeth", "刷牙", "We should ____ our teeth every morning.", "brush", ("wash", "eat", "draw"), "梳头", "“brush your teeth”表示“刷牙”。"),
    (2, "drink water", "喝水", "It's hot. Remember to ____ water.", "drink", ("eat", "read", "play"), "吃饭", "“drink water”意为“喝水”。"),
    (2, "fly a kite", "放风筝", "On windy days, we often ____ a kite.", "fly", ("ride", "swim", "cook"), "骑自行车", "“fly a kite”意为“放风筝”。"),
    (2, "ride a bike", "骑自行车", "Can you ____ a bike in the park?", "ride", ("fly", "drive", "walk"), "开小汽车", "“ride a bike”意为“骑自行车”。"),
    (2, "play football", "踢足球", "Boys like to ____ football after class.", "play", ("make", "take", "do"), "打篮球", "球类运动前不加 the，“play football”表示“踢足球”。"),
    (2, "sing a song", "唱一首歌", "Let's ____ a happy song together.", "sing", ("dance", "draw", "write"), "跳一支舞", "“sing a song”意为“唱一首歌”。"),
    (2, "draw a picture", "画一幅画", "I want to ____ a picture of a panda.", "draw", ("sing", "eat", "swim"), "读一本书", "“draw a picture”意为“画一幅画”。"),
    (2, "in the zoo", "在动物园里", "We can see tigers and monkeys ____ the zoo.", "in", ("on", "to", "under"), "在教室里", "“in the zoo”表示“在动物园里”。"),
    (2, "have fun", "玩得开心", "Have ____ at the birthday party!", "fun", ("sad", "work", "book"), "做作业", "“have fun”意为“玩得开心”。"),

    # 3 年级
    (3, "have breakfast", "吃早饭", "I usually ____ breakfast at 7:00 a.m.", "have", ("drink", "go", "play"), "吃晚饭", "“have breakfast”表示“吃早饭”，三餐前不加冠词。"),
    (3, "go to bed", "去睡觉", "It's nine o'clock. Time to go to ____.", "bed", ("desk", "chair", "table"), "起床", "“go to bed”意为“上床睡觉”。"),
    (3, "get up", "起床", "I get ____ at six thirty every morning.", "up", ("down", "in", "on"), "睡觉", "“get up”意为“起床”。"),
    (3, "read a book", "看书/读书", "It's quiet in the library. Let's ____ a book.", "read", ("watch", "look", "listen"), "看电视", "看书用动词 read，“read a book”。"),
    (3, "watch TV", "看电视", "Don't ____ TV for too long.", "watch", ("read", "see", "look"), "听音乐", "看电视、看比赛习惯用 watch。"),
    (3, "do homework", "做家庭作业", "First, I must ____ my homework.", "do", ("make", "take", "play"), "打扫房间", "“do homework”固定搭配表示“做作业”。"),
    (3, "play basketball", "打篮球", "Yao Ming can ____ basketball very well.", "play", ("do", "go", "make"), "踢足球", "“play basketball”意为“打篮球”。"),
    (3, "make a cake", "做一个蛋糕", "Mum will ____ a birthday cake for me.", "make", ("do", "play", "read"), "买一本书", "“make a cake”意为“制作蛋糕”。"),
    (3, "listen to music", "听音乐", "I like to listen ____ music before sleeping.", "to", ("at", "for", "with"), "唱歌", "listen 是不及物动词，后面接宾语要加 to。"),
    (3, "how many", "多少（可数名词）", "____ many crayons do you have?", "How", ("What", "Who", "Where"), "多少钱", "询问可数名词的数量用“how many”。"),
    (3, "a piece of bread", "一片面包", "I'd like a ____ of bread and some milk.", "piece", ("cup", "pair", "bottle"), "一杯牛奶", "bread 不可数，“一片面包”用“a piece of bread”。"),
    (3, "welcome to", "欢迎来到……", "Welcome ____ our new school!", "to", ("in", "on", "at"), "再见", "“welcome to + 地点”表示“欢迎来到……”。"),

    # 4 年级
    (4, "clean the classroom", "打扫教室", "Let's ____ the classroom together!", "clean", ("wash", "open", "read"), "装饰黑板", "“clean the classroom”表示“打扫教室”。"),
    (4, "turn on the light", "打开灯", "It's dark here. Please turn ____ the light.", "on", ("off", "up", "in"), "关上灯", "“turn on”表示打开（电器/灯），“turn off”表示关掉。"),
    (4, "water the flowers", "浇花", "Grandma likes to ____ the flowers every morning.", "water", ("wash", "drink", "clean"), "摘花", "water 作动词意为“浇水”，“water the flowers”指浇花。"),
    (4, "put away", "把……收好", "Please put ____ your toys after playing.", "away", ("on", "up", "out"), "拿出来", "“put away”表示“收拾好、放回原处”。"),
    (4, "try on", "试穿", "These shoes are nice. Can I ____ them on?", "try", ("take", "put", "wear"), "脱下", "“try on”固定搭配意为“试穿”。"),
    (4, "on the second floor", "在二楼", "The art room is ____ the second floor.", "on", ("in", "at", "under"), "在一楼", "表示在“第几层楼”时用介词 on。"),
    (4, "hurry up", "快点儿", "Hurry ____! We are going to be late.", "up", ("down", "on", "in"), "慢慢来", "“Hurry up!”用于催促别人“快点儿！”。"),
    (4, "be careful", "小心/当心", "The soup is very hot. Be ____!", "careful", ("happy", "tall", "quiet"), "别担心", "“Be careful!”意为“小心！”。"),
    (4, "make a snowman", "堆雪人", "In winter, children love to ____ a snowman.", "make", ("do", "take", "play"), "打雪仗", "“make a snowman”意为“堆雪人”。"),
    (4, "a pair of shoes", "一双鞋", "I want to buy a ____ of sports shoes.", "pair", ("piece", "bottle", "glass"), "一件外套", "成双成对的物品（鞋、袜子、裤子）用“a pair of”。"),
    (4, "go to the library", "去图书馆", "Let's go to the ____ to borrow some books.", "library", ("kitchen", "bathroom", "garden"), "去操场", "去图书馆借书是“go to the library”。"),
    (4, "just a minute", "稍等一会儿", "Just a ____, please. I'm coming.", "minute", ("hour", "day", "week"), "马上去", "“Just a minute”常用来表示“请稍等一下”。"),

    # 5 年级
    (5, "take pictures", "拍照", "We can ____ pictures of the mountains.", "take", ("make", "draw", "do"), "画画", "“take pictures / photos”意为“拍照”。"),
    (5, "go hiking", "去远足", "My family will go ____ this Sunday.", "hiking", ("hike", "hikes", "hiked"), "去游泳", "“go + doing”表示从事某项户外活动，“go hiking”指去远足。"),
    (5, "have a picnic", "去野餐", "Let's ____ a picnic in the nature park.", "have", ("make", "go", "do"), "去露营", "“have a picnic”固定搭配意为“举行野餐”。"),
    (5, "do morning exercises", "做早操", "Students ____ morning exercises at 8:00.", "do", ("play", "make", "take"), "上体育课", "“do morning exercises”意为“做早操”。"),
    (5, "play the pipa", "弹琵琶", "Amy can ____ the pipa at the party.", "play", ("sing", "blow", "hit"), "拉二胡", "演奏乐器时，乐器名词前通常加定冠词 the：“play the pipa”。"),
    (5, "clean my room", "打扫我的房间", "I often ____ my room on Saturdays.", "clean", ("wash", "sweep", "cook"), "整理书包", "“clean my room”表示“打扫我的房间”。"),
    (5, "in front of", "在……前面", "There is a river in ____ of the village.", "front", ("back", "behind", "beside"), "在……后面", "“in front of”固定短语表示“在……前面”。"),
    (5, "pick apples", "摘苹果", "In autumn, farmers ____ apples on the farm.", "pick", ("take", "plant", "buy"), "种苹果树", "“pick apples”意为“摘苹果”。"),
    (5, "keep quiet", "保持安静", "Please ____ quiet in the reading room.", "keep", ("make", "do", "have"), "大声说话", "“keep quiet”意为“保持安静”。"),
    (5, "take turns", "按顺序轮流", "Please ____ turns to play on the swing.", "take", ("make", "give", "get"), "一起抢", "“take turns”固定搭配意为“轮流”。"),
    (5, "be good at", "擅长……", "Mike is good ____ playing ping-pong.", "at", ("in", "on", "to"), "害怕……", "“be good at + 名词/动名词”意为“擅长……”。"),
    (5, "look for", "寻找", "What are you looking ____? — My keys.", "for", ("at", "after", "up"), "照顾", "“look for”意为“寻找”。"),

    # 6 年级
    (6, "see a doctor", "看医生", "You have a fever. You should ____ a doctor.", "see", ("look", "watch", "read"), "看电影", "“看医生/看病”固定表达是“see a doctor”。"),
    (6, "take a deep breath", "深呼吸", "If you feel angry, take a deep ____.", "breath", ("look", "walk", "rest"), "散步", "“take a deep breath”意为“深吸一口气/深呼吸”。"),
    (6, "pay attention to", "注意……", "We must pay ____ to the traffic lights.", "attention", ("care", "mind", "look"), "忘记……", "“pay attention to”固定搭配意为“注意……”。"),
    (6, "turn left", "向左转", "Go straight and ____ left at the bookstore.", "turn", ("walk", "go", "take"), "向右转", "“turn left”意为“向左转”。"),
    (6, "take a trip", "去旅行", "We are going to ____ a trip to Hainan.", "take", ("make", "do", "walk"), "去上学", "“take a trip”意为“去旅行”。"),
    (6, "by subway", "乘地铁", "My father goes to work ____ subway.", "by", ("on", "in", "with"), "步行", "“by + 交通工具（无冠词）”表示出行方式，“by subway”乘地铁。"),
    (6, "on foot", "步行", "My school is near, so I go ____ foot.", "on", ("by", "in", "with"), "骑车", "“步行”固定搭配是“on foot”（不用 by）。"),
    (6, "wait for", "等待……", "I am waiting ____ the school bus at the stop.", "for", ("to", "at", "on"), "离开……", "“wait for”意为“等待某人或某物”。"),
    (6, "be worried about", "为……担心", "Don't be ____ about your maths test.", "worried", ("happy", "excited", "angry"), "对……感到兴奋", "“be worried about”意为“为……而担心”。"),
    (6, "stay at home", "待在家里", "It rained heavily, so we stayed ____ home.", "at", ("on", "to", "for"), "去外面玩", "“stay at home”表示“待在家里”。"),
    (6, "have a cold", "感冒", "Put on your coat, or you will ____ a cold.", "have", ("make", "do", "take"), "发烧", "“have a cold”固定搭配意为“患感冒”。"),
    (6, "be interested in", "对……感兴趣", "Sarah is interested ____ space travel.", "in", ("at", "on", "for"), "对……厌烦", "“be interested in”意为“对……感兴趣”。"),
)

# ---------------------------------------------------------------------------
# 3. 自然拼读与字母发音 (每年级 10 组 × 6 年级 = 60 组)
#    (grade, pattern, sample_words_3, odd_words_3, expl)
#    All sample_words & odd_words strictly contain `pattern`!
# ---------------------------------------------------------------------------

_PHONICS_ITEMS: tuple[tuple, ...] = (
    # 1 年级
    (1, "a", ("cat", "bag", "map"), ("cake", "name", "make"), "cat, bag, map 中的 a 发短元音 /æ/；cake, name, make 中的 a 发 /eɪ/。"),
    (1, "e", ("bed", "pen", "red"), ("he", "she", "we"), "bed, pen, red 中的 e 发短元音 /e/；he, she, we 中的 e 发 /iː/。"),
    (1, "i", ("pig", "big", "sit"), ("kite", "bike", "nine"), "pig, big, sit 中的 i 发短元音 /ɪ/；kite, bike, nine 中的 i 发 /aɪ/。"),
    (1, "o", ("dog", "box", "hot"), ("nose", "home", "go"), "dog, box, hot 中的 o 发短元音 /ɒ/；nose, home, go 中的 o 发 /əʊ/。"),
    (1, "u", ("bus", "duck", "sun"), ("cute", "use", "tube"), "bus, duck, sun 中的 u 发 /ʌ/；cute, use, tube 中的 u 发 /juː/。"),
    (1, "c", ("cat", "cap", "cup"), ("city", "rice", "face"), "cat, cap, cup 中的 c 发 /k/；city, rice, face 中的 c 在 e/i 前发 /s/。"),
    (1, "g", ("good", "girl", "bag"), ("orange", "page", "giraffe"), "good, girl, bag 中的 g 发 /g/；orange, page, giraffe 中的 g 发 /dʒ/。"),
    (1, "s", ("six", "sun", "sad"), ("is", "his", "nose"), "six, sun, sad 中的 s 发清辅音 /s/；is, his, nose 中的 s 发浊辅音 /z/。"),
    (1, "y", ("yes", "yellow", "you"), ("my", "fly", "sky"), "yes, yellow, you 中的 y 发半元音 /j/；my, fly, sky 中的 y 发 /aɪ/。"),
    (1, "oo", ("book", "look", "good"), ("food", "moon", "zoo"), "book, look, good 中的 oo 发短音 /ʊ/；food, moon, zoo 中的 oo 发长音 /uː/。"),

    # 2 年级
    (2, "a", ("hat", "dad", "fat"), ("lake", "gate", "face"), "hat, dad, fat 中的 a 发 /æ/；lake, gate, face 中的 a 发 /eɪ/。"),
    (2, "i", ("fish", "milk", "swim"), ("like", "rice", "five"), "fish, milk, swim 中的 i 发 /ɪ/；like, rice, five 中的 i 发 /aɪ/。"),
    (2, "o", ("frog", "stop", "clock"), ("open", "close", "rose"), "frog, stop, clock 中的 o 发 /ɒ/；open, close, rose 中的 o 发 /əʊ/。"),
    (2, "u", ("run", "fun", "mum"), ("ruler", "blue", "June"), "run, fun, mum 中的 u 发 /ʌ/；ruler, blue, June 中的 u 发 /uː/。"),
    (2, "th", ("this", "that", "father"), ("three", "thin", "mouth"), "this, that, father 中的 th 发浊辅音 /ð/；three, thin, mouth 中的 th 发清辅音 /θ/。"),
    (2, "ch", ("chair", "teacher", "peach"), ("school", "Christmas", "headache"), "chair, teacher, peach 中的 ch 发 /tʃ/；school, Christmas, headache 中的 ch 发 /k/。"),
    (2, "ea", ("eat", "tea", "read"), ("bread", "head", "sweater"), "eat, tea, read(原形) 中的 ea 发 /iː/；bread, head, sweater 中的 ea 发 /e/。"),
    (2, "ow", ("cow", "now", "how"), ("snow", "yellow", "window"), "cow, now, how 中的 ow 发 /aʊ/；snow, yellow, window 中的 ow 发 /əʊ/。"),
    (2, "y", ("happy", "sunny", "windy"), ("shy", "why", "try"), "happy, sunny, windy 词尾的 y 发 /i/；shy, why, try 中的 y 发 /aɪ/。"),
    (2, "wh", ("what", "where", "white"), ("who", "whose", "whole"), "what, where, white 中的 wh 发 /w/；who, whose, whole 中的 wh 发 /h/。"),

    # 3 年级
    (3, "a", ("apple", "black", "hand"), ("grape", "table", "plane"), "apple, black, hand 中的 a 发 /æ/；grape, table, plane 中的 a 发 /eɪ/。"),
    (3, "e", ("desk", "leg", "seven"), ("me", "green", "tree"), "desk, leg, seven 中的 e 发 /e/；me, green, tree 中的 e/ee 发 /iː/。"),
    (3, "i", ("six", "thin", "gift"), ("ice", "white", "tiger"), "six, thin, gift 中的 i 发 /ɪ/；ice, white, tiger 中的 i 发 /aɪ/。"),
    (3, "o", ("body", "orange", "long"), ("coke", "note", "sofa"), "body, orange, long 中的 o 发 /ɒ/；coke, note, sofa 中的 o 发 /əʊ/。"),
    (3, "u", ("under", "duck", "jump"), ("pupil", "music", "computer"), "under, duck, jump 中的 u 发 /ʌ/；pupil, music, computer 中的 u 发 /juː/。"),
    (3, "ar", ("car", "park", "arm"), ("warm", "war", "quarter"), "car, park, arm 中的 ar 发 /ɑː/；warm, war, quarter 中的 ar 在 w/qu 后发 /ɔː/。"),
    (3, "er", ("water", "tiger", "sister"), ("her", "person", "term"), "water, tiger, sister 词尾的 er 发弱读 /ə/；her, person, term 中的 er 发重读 /ɜː/。"),
    (3, "oo", ("foot", "wood", "cook"), ("cool", "noon", "spoon"), "foot, wood, cook 中的 oo 发短音 /ʊ/；cool, noon, spoon 中的 oo 发长音 /uː/。"),
    (3, "ea", ("meat", "clean", "jeans"), ("breakfast", "weather", "heavy"), "meat, clean, jeans 中的 ea 发 /iː/；breakfast, weather, heavy 中的 ea 发 /e/。"),
    (3, "ow", ("brown", "flower", "down"), ("slow", "grow", "bowl"), "brown, flower, down 中的 ow 发 /aʊ/；slow, grow, bowl 中的 ow 发 /əʊ/。"),

    # 4 年级
    (4, "ir", ("bird", "girl", "shirt"), ("tired", "fire", "wire"), "bird, girl, shirt 中的 ir 发 /ɜː/；tired, fire, wire 中的 ire 发 /aɪə/。"),
    (4, "or", ("horse", "fork", "short"), ("work", "world", "homework"), "horse, fork, short 中的 or 发 /ɔː/；work, world, homework 中的 or 在 w 后发 /ɜː/。"),
    (4, "al", ("ball", "wall", "tall"), ("half", "calm", "palm"), "ball, wall, tall 中的 al 发 /ɔːl/；half, calm, palm 中的 al 发 /ɑː/（l不发音）。"),
    (4, "ou", ("house", "mouse", "cloud"), ("young", "touch", "country"), "house, mouse, cloud 中的 ou 发 /aʊ/；young, touch, country 中的 ou 发 /ʌ/。"),
    (4, "ear", ("ear", "near", "hear"), ("bear", "pear", "wear"), "ear, near, hear 中的 ear 发 /ɪə/；bear, pear, wear 中的 ear 发 /eə/。"),
    (4, "c", ("class", "clock", "cold"), ("pencil", "cinema", "ice"), "class, clock, cold 中的 c 发 /k/；pencil, cinema, ice 中的 c 发 /s/。"),
    (4, "th", ("thank", "maths", "thin"), ("they", "them", "brother"), "thank, maths, thin 中的 th 发清音 /θ/；they, them, brother 中的 th 发浊音 /ð/。"),
    (4, "ng", ("sing", "song", "long"), ("hungry", "angry", "finger"), "sing, song, long 词尾 ng 发单纯鼻音 /ŋ/；hungry, angry, finger 中的 ng 发 /ŋg/。"),
    (4, "ai", ("rain", "train", "wait"), ("said", "mountain", "fountain"), "rain, train, wait 中的 ai 发 /eɪ/；said(/e/), mountain(/ɪ/), fountain(/ɪ/) 发音不同。"),
    (4, "oo", ("room", "school", "balloon"), ("book", "foot", "good"), "room, school, balloon 中的 oo 发长音 /uː/；book, foot, good 中的 oo 发短音 /ʊ/。"),

    # 5 年级
    (5, "i", ("strict", "bridge", "river"), ("kind", "polite", "behind"), "strict, bridge, river 中的 i 发短元音 /ɪ/；kind, polite, behind 中的 i 发双元音 /aɪ/。"),
    (5, "u", ("funny", "lunch", "summer"), ("music", "use", "cute"), "funny, lunch, summer 中的 u 发 /ʌ/；music, use, cute 中的 u 发 /juː/。"),
    (5, "ow", ("wow", "crowd", "towel"), ("know", "follow", "borrow"), "wow, crowd, towel 中的 ow 发 /aʊ/；know, follow, borrow 中的 ow 发 /əʊ/。"),
    (5, "oo", ("noodles", "zoo", "bamboo"), ("cook", "football", "good"), "noodles, zoo, bamboo 中的 oo 发 /uː/；cook, football, good 中的 oo 发 /ʊ/。"),
    (5, "ea", ("season", "leaf", "beach"), ("healthy", "bread", "ready"), "season, leaf, beach 中的 ea 发 /iː/；healthy, bread, ready 中的 ea 发 /e/。"),
    (5, "ou", ("sound", "count", "mountain"), ("soup", "group", "you"), "sound, count, mountain 中的 ou 发 /aʊ/；soup, group, you 中的 ou 发 /uː/。"),
    (5, "th", ("healthy", "birthday", "Thursday"), ("these", "those", "weather"), "healthy, birthday, Thursday 中的 th 发 /θ/；these, those, weather 中的 th 发 /ð/。"),
    (5, "ed", ("worked", "helped", "watched"), ("played", "cleaned", "stayed"), "worked, helped, watched 清辅音后 ed 发 /t/；played, cleaned, stayed 元音/浊辅音后 ed 发 /d/。"),
    (5, "ch", ("chicken", "sandwich", "children"), ("machine", "chef", "mustache"), "chicken, sandwich, children 中的 ch 发 /tʃ/；machine, chef 中的 ch 发 /ʃ/。"),
    (5, "n", ("nice", "sunny", "dinner"), ("pink", "drink", "think"), "nice, sunny, dinner 中的 n 发前鼻音 /n/；pink, drink, think 中在 k 前的 n 发后鼻音 /ŋ/。"),

    # 6 年级
    (6, "ed", ("visited", "wanted", "needed"), ("washed", "cooked", "fixed"), "visited, wanted, needed 在 t/d 后 ed 发 /ɪd/；washed, cooked, fixed 清辅音后 ed 发 /t/。"),
    (6, "ou", ("loud", "ground", "south"), ("bought", "brought", "thought"), "loud, ground, south 中的 ou 发 /aʊ/；bought, brought, thought 中的 ough 发 /ɔː/。"),
    (6, "ear", ("early", "learn", "earth"), ("clear", "dear", "year"), "early, learn, earth 中的 ear 发 /ɜː/；clear, dear, year 中的 ear 发 /ɪə/。"),
    (6, "ai", ("wait", "paint", "tail"), ("captain", "mountain", "curtain"), "wait, paint, tail 中的 ai 发重读 /eɪ/；captain, mountain, curtain 非重读音节中的 ai 发 /ɪ/。"),
    (6, "ie", ("piece", "field", "believe"), ("pie", "tie", "lie"), "piece, field, believe 中的 ie 发 /iː/；pie, tie, lie 中的 ie 发 /aɪ/。"),
    (6, "g", ("gift", "grass", "ago"), ("gym", "magic", "village"), "gift, grass, ago 中的 g 发 /g/；gym, magic, village 中的 g 发 /dʒ/。"),
    (6, "gh", ("right", "night", "light"), ("laugh", "cough", "enough"), "right, night, light 中的 gh 不发音；laugh, cough, enough 中的 gh 发 /f/。"),
    (6, "kn", ("know", "knife", "knee"), ("darkness", "weakness", "sickness"), "know, knife, knee 词首 kn 中的 k 不发音只发 /n/；darkness, weakness, sickness 中 kn 分属不同音节发 /kn/。"),
    (6, "a", ("plane", "space", "same"), ("travel", "camp", "traffic"), "plane, space, same 中的 a 发 /eɪ/；travel, camp, traffic 中的 a 发 /æ/。"),
    (6, "o", ("hobby", "hospital", "crossing"), ("hotel", "post", "both"), "hobby, hospital, crossing 中的 o 发 /ɒ/；hotel, post, both 中的 o 发 /əʊ/。"),
)

# ---------------------------------------------------------------------------
# 4. 词形变换 (每年级 12 条 × 6 年级 = 72 条)
#    (grade, form_type, base, target, dists_3, sent_tmpl, expl)
# ---------------------------------------------------------------------------

_WORD_FORM_ITEMS: tuple[tuple, ...] = (
    # 1 年级
    (1, "名词复数形式", "apple", "apples", ("apple", "applies", "appls"), "There are three ____ on the table.", "apple 变复数直接加 -s：apples。"),
    (1, "名词复数形式", "cat", "cats", ("cat", "cates", "cat's"), "Two cute ____ are sleeping here.", "cat 变复数直接加 -s：cats。"),
    (1, "名词复数形式", "duck", "ducks", ("duck", "duckes", "ducks'"), "Five yellow ____ swim in the pond.", "duck 变复数直接加 -s：ducks。"),
    (1, "名词复数形式", "egg", "eggs", ("egg", "egges", "egg's"), "Mum buys six ____ for breakfast.", "egg 变复数直接加 -s：eggs。"),
    (1, "形容词性物主代词", "I", "my", ("me", "mine", "I'm"), "This is ____ red schoolbag.", "“我的（书包）”用形容词性物主代词 my。"),
    (1, "形容词性物主代词", "you", "your", ("you're", "yours", "we"), "Open ____ book, please.", "“你的（书）”用形容词性物主代词 your。"),
    (1, "小写字母对应的大写形式", "b", "B", ("D", "P", "Q"), "Look at the big letter ____.", "小写字母 b 对应的大写字母是 B。"),
    (1, "小写字母对应的大写形式", "q", "Q", ("P", "G", "D"), "Write the capital letter ____ here.", "小写字母 q 对应的大写字母是 Q。"),
    (1, "反义词", "big", "small", ("tall", "long", "fat"), "An elephant is big, and an ant is ____.", "big（大的）的反义词是 small（小的）。"),
    (1, "反义词", "hot", "cold", ("warm", "cool", "red"), "Summer is hot, and winter is ____.", "hot（热的）的反义词是 cold（冷的）。"),
    (1, "与主语搭配的 be 动词", "I", "am", ("is", "are", "be"), "Hello, I ____ seven years old.", "主语 I 搭配 be 动词 am。"),
    (1, "与主语搭配的 be 动词", "they", "are", ("is", "am", "be"), "Look! They ____ my good friends.", "复数主语 they 搭配 be 动词 are。"),

    # 2 年级
    (2, "名词复数形式", "banana", "bananas", ("banana", "bananaes", "bananas'"), "Monkeys like eating yellow ____.", "banana 变复数直接加 -s：bananas。"),
    (2, "名词复数形式", "eye", "eyes", ("eye", "eyees", "eye's"), "A rabbit has two red ____.", "eye 变复数直接加 -s：eyes。"),
    (2, "名词复数形式", "ear", "ears", ("ear", "eares", "ear's"), "Elephants have two big ____.", "ear 变复数直接加 -s：ears。"),
    (2, "名词复数形式", "foot", "feet", ("foots", "footes", "feets"), "Wash your ____ before going to bed.", "foot 的复数是不规则变化 feet。"),
    (2, "形容词性物主代词", "he", "his", ("him", "he's", "her"), "Look at Tom. ____ jacket is blue.", "男生的“他的”用形容词性物主代词 his。"),
    (2, "形容词性物主代词", "she", "her", ("she's", "hers", "his"), "This is Lucy. ____ hair is long.", "女生的“她的”用形容词性物主代词 her。"),
    (2, "现在分词（-ing形式）", "sing", "singing", ("sing", "sings", "singging"), "Listen! The bird is ____ in the tree.", "sing 直接加 -ing 变为 singing。"),
    (2, "现在分词（-ing形式）", "jump", "jumping", ("jump", "jumps", "jumpping"), "Look! The frog is ____ on the grass.", "jump 直接加 -ing 变为 jumping。"),
    (2, "反义词", "fat", "thin", ("tall", "short", "big"), "That pig is fat, and this monkey is ____.", "fat（胖的）的反义词是 thin（瘦的）。"),
    (2, "反义词", "fast", "slow", ("high", "new", "old"), "A plane is fast, and a snail is ____.", "fast（快的）的反义词是 slow（慢的）。"),
    (2, "第三人称单数形式", "like", "likes", ("like", "liking", "liks"), "My little sister ____ strawberries very much.", "主语 My little sister 为三单，like 加 -s 变为 likes。"),
    (2, "缩略形式（完全形式合写）", "is not", "isn't", ("is'nt", "isnt", "aren't"), "No, it ____ a tiger. It's a cat.", "is not 缩写为 isn't。"),

    # 3 年级
    (3, "名词复数形式", "peach", "peaches", ("peachs", "peach", "peachies"), "There are five sweet ____ in the basket.", "以 ch 结尾的名词变复数加 -es：peaches。"),
    (3, "名词复数形式", "strawberry", "strawberries", ("strawberrys", "strawberryes", "strawberris"), "I would like some fresh ____.", "辅音字母加 y 结尾，变 y 为 i 加 -es：strawberries。"),
    (3, "名词复数形式", "man", "men", ("mans", "manes", "mens"), "Two tall ____ are talking under the tree.", "man 的复数是不规则变化 men。"),
    (3, "第三人称单数形式", "have", "has", ("haves", "having", "had"), "The panda ____ two black eyes.", "have 的第三人称单数形式是 has。"),
    (3, "第三人称单数形式", "do", "does", ("dos", "doing", "do's"), "____ your friend go to school by bus?", "do 的第三人称单数形式是 does。"),
    (3, "现在分词（-ing形式）", "dance", "dancing", ("danceing", "dancs", "danced"), "Look! The girl is ____ happily.", "以不发音 e 结尾的动词去 e 加 -ing：dancing。"),
    (3, "现在分词（-ing形式）", "shop", "shopping", ("shoping", "shops", "shopped"), "Mum is ____ in the supermarket now.", "重读闭音节结尾，双写 p 加 -ing：shopping。"),
    (3, "序数词", "one", "first", ("oneth", "once", "onest"), "January is the ____ month of a year.", "one 对应的序数词是 first。"),
    (3, "序数词", "two", "second", ("twoth", "twice", "twost"), "Tuesday is the ____ school day in a week.", "two 对应的序数词是 second。"),
    (3, "序数词", "three", "third", ("threeth", "threerd", "threet"), "Our classroom is on the ____ floor.", "three 对应的序数词是 third。"),
    (3, "动词原形（去掉三单 -s）", "watches", "watch", ("watching", "watched", "watchs"), "Does Tom ____ cartoons on Sunday?", "助动词 Does 后面接动词原形 watch。"),
    (3, "人称代词宾格", "we", "us", ("our", "ours", "we're"), "Miss White often helps ____ with English.", "动词 helps 后面接宾格 us。"),

    # 4 年级
    (4, "名词复数形式", "glass", "glasses", ("glasss", "glassies", "glass"), "Please put two ____ of milk on the table.", "以 s 结尾的 glass 变复数加 -es：glasses。"),
    (4, "名词复数形式", "dress", "dresses", ("dresss", "dressies", "dress"), "Sarah has three pretty ____.", "以 s 结尾加 -es：dresses。"),
    (4, "名词复数形式", "carrot", "carrots", ("carrotes", "carrot", "carrots'"), "Rabbits love eating fresh ____.", "carrot 变复数直接加 -s：carrots。"),
    (4, "第三人称单数形式", "fly", "flies", ("flys", "flying", "flyes"), "A bird ____ across the blue sky.", "辅音字母加 y 结尾，变 y 为 i 加 -es：flies。"),
    (4, "第三人称单数形式", "wash", "washes", ("washs", "washing", "wash"), "Jack ____ his clothes every weekend.", "以 sh 结尾的动词变三单加 -es：washes。"),
    (4, "现在分词（-ing形式）", "make", "making", ("makeing", "makes", "made"), "Look! Dad is ____ dinner in the kitchen.", "去不发音的 e 加 -ing：making。"),
    (4, "现在分词（-ing形式）", "skip", "skipping", ("skiping", "skips", "skipped"), "The children are ____ rope on the playground.", "重读闭音节结尾，双写 p 加 -ing：skipping。"),
    (4, "序数词", "five", "fifth", ("fiveth", "fivet", "fift"), "May is the ____ month of the year.", "five 变序数词改 ve 为 f 再加 th：fifth。"),
    (4, "序数词", "nine", "ninth", ("nineth", "nint", "ninest"), "Today is his ____ birthday.", "nine 变序数词去 e 加 th：ninth。"),
    (4, "形容词性物主代词", "they", "their", ("them", "theirs", "they're"), "The students are cleaning ____ desks.", "修饰名词 desks 用形容词性物主代词 their。"),
    (4, "名词所有格", "Mike", "Mike's", ("Mikes", "Mike", "Mikes'"), "Whose cap is this? — It is ____.", "单数人名后面加 's 表示“某人的”：Mike's。"),
    (4, "动词不定式（to + 原形）", "play", "to play", ("playing", "plays", "played"), "It's time ____ football outside.", "“It's time to + 动词原形”表示“该做某事了”。"),

    # 5 年级
    (5, "序数词", "twelve", "twelfth", ("twelveth", "twelth", "twelft"), "December is the ____ month of the year.", "twelve 变序数词改 ve 为 f 加 th：twelfth。"),
    (5, "序数词", "twenty", "twentieth", ("twentyth", "twentith", "twenteth"), "My cousin lives on the ____ floor.", "整十数变序数词改 y 为 ie 加 th：twentieth。"),
    (5, "名词性物主代词", "you", "yours", ("your", "you're", "yourself"), "Is this yellow umbrella ____?", "空后无名词，“你的（伞）”用名词性物主代词 yours。"),
    (5, "名词性物主代词", "they", "theirs", ("their", "them", "they're"), "Our classroom is bright, and ____ is clean too.", "空后无名词，“他们的（教室）”用 theirs。"),
    (5, "现在分词（-ing形式）", "sit", "sitting", ("siting", "sits", "sat"), "Look! Grandpa is ____ in the garden.", "重读闭音节 sit 双写 t 加 -ing：sitting。"),
    (5, "现在分词（-ing形式）", "take", "taking", ("takeing", "takes", "took"), "The girls are ____ photos near the lake.", "以不发音 e 结尾，去 e 加 -ing：taking。"),
    (5, "过去式", "see", "saw", ("seed", "sees", "seeing"), "I ____ a funny film last Saturday.", "see 的过去式是不规则变化 saw。"),
    (5, "过去式", "have", "had", ("haved", "has", "having"), "We ____ a great party yesterday.", "have 的过去式是不规则变化 had。"),
    (5, "过去式", "do", "did", ("doed", "does", "doing"), "What ____ you do last weekend?", "do 的过去式是 did。"),
    (5, "形容词比较级", "tall", "taller", ("tallest", "more tall", "taler"), "Tom is ____ than his younger brother.", "单音节形容词 tall 变比较级直接加 -er：taller。"),
    (5, "动名词（-ing形式）", "collect", "collecting", ("collect", "collects", "collected"), "John likes ____ stamps in his free time.", "like 后接动词 -ing 形式表示爱好：collecting。"),
    (5, "副词形式", "quiet", "quietly", ("quieter", "quietest", "quietness"), "Please talk ____ in the hospital.", "修饰动词 talk 需用副词形式 quietly。"),

    # 6 年级
    (6, "形容词比较级", "thin", "thinner", ("thiner", "more thin", "thinnest"), "This panda is ____ than that bear.", "重读闭音节 thin 双写 n 加 -er：thinner。"),
    (6, "形容词比较级", "heavy", "heavier", ("heavyer", "more heavy", "heaviest"), "My schoolbag is ____ than yours.", "辅音字母加 y 结尾，改 y 为 i 加 -er：heavier。"),
    (6, "形容词比较级", "good", "better", ("gooder", "more good", "best"), "Today I feel much ____ than yesterday.", "good 的比较级是不规则变化 better。"),
    (6, "形容词比较级", "big", "bigger", ("biger", "more big", "biggest"), "An elephant's ears are ____ than a cat's.", "重读闭音节 big 双写 g 加 -er：bigger。"),
    (6, "过去式", "write", "wrote", ("writed", "writes", "written"), "Wu Binbin ____ an email to his pen pal last night.", "write 的过去式是不规则变化 wrote。"),
    (6, "过去式", "sing", "sang", ("singed", "sings", "sung"), "We ____ and danced at the farewell party.", "sing 的过去式是不规则变化 sang。"),
    (6, "过去式", "drink", "drank", ("drinked", "drinks", "drunk"), "Dad ____ two cups of green tea this morning.", "drink 的过去式是不规则变化 drank。"),
    (6, "过去式", "sleep", "slept", ("sleeped", "sleeps", "sleeping"), "Last night I ____ for nine hours.", "sleep 的过去式是不规则变化 slept。"),
    (6, "过去式", "hurt", "hurt", ("hurted", "hurts", "hurting"), "Sam fell off his bike and ____ his foot yesterday.", "hurt 的过去式与原形同形：hurt。"),
    (6, "过去式", "read", "read", ("readed", "reads", "reading"), "Lily ____ a storybook last Sunday.", "read 的过去式拼写仍为 read（读作 /red/）。"),
    (6, "名词（表示职业的名词）", "science", "scientist", ("scienceer", "scientific", "sciences"), "Zhang Heng was a famous ancient ____.", "由 science 派生表示“科学家”的名词是 scientist。"),
    (6, "动词原形", "went", "go", ("goes", "going", "gone"), "Did your family ____ to Sanya last winter?", "助动词 Did 后接动词原形，went 的原形是 go。"),
)

# ---------------------------------------------------------------------------
# 5. 日常情景对话 (每年级 12 组 × 6 年级 = 72 组)
#    (grade, scene_q, ans, dists_3, tf_true, tf_false, adv_dialogue, adv_ans, adv_dists, expl)
#    NOTE: Avoid "可以问", "？（ ）", "可以回答" in ALL true_false prompts!
# ---------------------------------------------------------------------------

_DIALOGUE_ITEMS: tuple[tuple, ...] = (
    # 1 年级
    (1, "你想向大家介绍自己的名字叫 Sarah，应该说：（ ）", "I'm Sarah.", ("You are Sarah.", "What's your name?", "Goodbye, Sarah."),
     "向大家介绍自己叫 Sarah 时，可以说“I'm Sarah.”。", "向大家介绍自己叫 Sarah 时，应该说“What's your name?”。",
     "A: Hello! I'm Mike.\nB: ____", "Hi, Mike! I'm Sarah.", ("Good night, Mike.", "I'm five.", "It's blue."),
     "自我介绍打招呼应使用“I'm ...”或“Hi, ... I'm ...”。"),
    (1, "你想让同学摸摸他的耳朵，应该说：（ ）", "Touch your ear.", ("Touch your nose.", "Open your book.", "Stand up."),
     "让人摸耳朵的英语指令是“Touch your ear.”。", "让人摸耳朵的英语指令是“Open your book.”。",
     "A: Let's play! Touch your ear.\nB: ____", "OK! This is my ear.", ("I'm fine, thank you.", "Goodbye!", "It's a ruler."),
     "“Touch your ear.”意思是“摸摸你的耳朵”。"),
    (1, "你指着桌上的铅笔告诉朋友“我有一支铅笔”，应该说：（ ）", "I have a pencil.", ("I am a pencil.", "Look at my bag.", "Give me a book."),
     "表达“我有一支铅笔”的英文是“I have a pencil.”。", "表达“我有一支铅笔”的英文是“I am a pencil.”。",
     "A: Look at my pencil box!\nB: ____", "Me too! I have a pencil.", ("My name is Lily.", "Good morning.", "Sit down, please."),
     "“I have a ...”表示“我有一个……”。"),
    (1, "别人指着远处问“What's this?”，你看到是一只小鸭子，应回答：（ ）", "It's a duck.", ("It's red.", "I'm a duck.", "Here you are."),
     "回答“What's this?”且物品是鸭子时，可以说“It's a duck.”。", "回答“What's this?”且物品是鸭子时，可以说“It's red.”。",
     "A: What's this?\nB: ____", "It's a duck.", ("Thank you.", "I'm six.", "Good afternoon."),
     "用“It's a/an ...”回答“What's this?”。"),
    (1, "爸爸送给你一个红苹果，你接过来时应礼貌地说：（ ）", "Thank you, Dad!", ("I'm sorry, Dad.", "Goodbye, Dad.", "You're welcome."),
     "收到别人递来的礼物时，要礼貌地道谢“Thank you!”。", "收到别人递来的礼物时，要说“You're welcome.”。",
     "A: Here's a red apple for you.\nB: ____", "Thank you!", ("How are you?", "What's your name?", "Nice to meet you."),
     "别人给你东西时，回答“Thank you!”。"),
    (1, "你想邀请朋友把蜡笔拿出来涂颜色，可以说：（ ）", "Show me your crayons.", ("Close your eyes.", "Touch your head.", "Clap your hands."),
     "“Show me your crayons.”的意思是“把你的蜡笔给我看看。”", "“Show me your crayons.”的意思是“把你的书合上。”",
     "A: Show me your red crayon.\nB: ____", "Here it is!", ("I'm fine.", "Good night!", "Sit down."),
     "“Show me ...”用于请对方展示某物品。"),
    (1, "你数了数桌上有 5 块橡皮，想告诉大家数量，应该说：（ ）", "Five erasers.", ("Five rulers.", "Four erasers.", "Five bags."),
     "“Five erasers.”表示“五块橡皮”。", "“Five erasers.”表示“五把尺子”。",
     "A: How many erasers?\nB: ____", "Five erasers.", ("It's yellow.", "I'm nine.", "Hello!"),
     "“eraser”意为橡皮，five 是 5。"),
    (1, "晚上睡觉前，你想祝爸爸好梦道晚安，应该说：（ ）", "Good night, Dad!", ("Good morning, Dad!", "Good afternoon, Dad!", "See you tomorrow morning!"),
     "睡前向家人道晚安用“Good night!”。", "睡前向家人道晚安用“Good afternoon!”。",
     "A: Time for bed, dear.\nB: ____", "Good night, Mum!", ("Good morning, Mum!", "Nice to meet you.", "You're welcome."),
     "“Good night”专门用于晚上睡前道晚安。"),
    (1, "你想夸奖朋友新买的风筝真好看，可以说：（ ）", "How nice!", ("I'm sorry.", "Goodbye.", "Open it."),
     "“How nice!”用来赞美事物“真漂亮/真不错！”。", "“How nice!”用来向别人道歉“对不起”。",
     "A: Look at my new kite!\nB: ____", "Wow, how nice!", ("Sit down.", "Good night.", "I'm seven."),
     "“How nice!”常用来赞叹漂亮的新物品。"),
    (1, "你把尺子借给同桌，递给他时应该说：（ ）", "Here you are.", ("Thank you.", "I'm sorry.", "How are you?"),
     "把东西递给对方时，常用的礼貌用语是“Here you are.”。", "把东西递给对方时，应该说“I'm sorry.”。",
     "A: Can I use your ruler?\nB: ____", "Sure. Here you are.", ("You're welcome.", "Goodbye.", "Good morning."),
     "“Here you are.”意为“给你。”"),
    (1, "你想让小伙伴们都坐下准备听故事，可以说：（ ）", "Sit down, please.", ("Stand up, please.", "Run away, please.", "Touch your nose."),
     "“Sit down, please.”的意思是“请坐下。”", "“Sit down, please.”的意思是“请起立。”",
     "A: Good morning, boys and girls.\nB: Good morning, Miss White!\nA: ____", "Sit down, please.", ("Happy birthday!", "What's your name?", "I'm fine."),
     "上课问好之后老师请同学们坐下说“Sit down, please.”。"),
    (1, "好朋友过生日时，你应该送上的祝福语是：（ ）", "Happy birthday!", ("Happy New Year!", "Good afternoon!", "You're welcome."),
     "祝贺别人生日快乐用“Happy birthday!”。", "祝贺别人生日快乐用“Happy New Year!”。",
     "A: Today is my birthday!\nB: ____", "Happy birthday to you!", ("Goodbye!", "I'm sorry.", "Thank you."),
     "“Happy birthday (to you)!”意思是“祝你生日快乐！”。"),

    # 2 年级
    (2, "你想问妈妈现在几点了，应该怎么用英文问？（ ）", "What time is it?", ("What colour is it?", "How old are you?", "Where is my cap?"),
     "询问时间用“What time is it?”。", "询问时间用“What colour is it?”。",
     "A: ____\nB: It's eight o'clock.", "What time is it?", ("How many books?", "Who is he?", "What's your name?"),
     "回答是几点钟，对应提问“What time is it?”。"),
    (2, "同学递给你一块蛋糕，你不想再吃了想礼貌拒绝，可以说：（ ）", "No, thanks.", ("Yes, I am.", "Give me more.", "Here you are."),
     "礼貌拒绝别人的好意时，可以说“No, thanks.”。", "礼貌拒绝别人的好意时，应该说“Here you are.”。",
     "A: Would you like some cake?\nB: ____ I'm full.", "No, thanks.", ("Yes, it is.", "Good morning.", "You're welcome."),
     "“No, thanks.”意思是“不了，谢谢。”"),
    (2, "你想把好朋友 Amy 介绍给妈妈认识，可以说：（ ）", "Mum, this is Amy.", ("Mum, she is my teacher.", "Amy, who is Mum?", "Mum, how are you?"),
     "向家人或朋友介绍第三方时，用“This is ...”。", "向家人介绍新朋友 Amy 时，最地道的是说“I am Amy.”。",
     "A: Mum, this is my friend Amy.\nB: ____", "Nice to meet you, Amy!", ("Goodbye, Amy!", "I'm eight.", "It's a cat."),
     "介绍别人用“This is ...”，初次见面回应“Nice to meet you!”。"),
    (2, "你想知道好朋友是不是喜欢吃香蕉，应该问：（ ）", "Do you like bananas?", ("Are you a banana?", "What's this?", "Where is the banana?"),
     "询问别人是否喜欢某物用“Do you like ...?”。", "询问别人是否喜欢香蕉应该说“Are you a banana?”。",
     "A: Do you like bananas?\nB: ____", "Yes, I do.", ("No, I'm not.", "It's yellow.", "I'm fine."),
     "“Do you like ...?”的肯定简略回答是“Yes, I do.”。"),
    (2, "看到动物园里的长颈鹿脖子特别长，你可以感叹：（ ）", "It's so tall!", ("It's so short!", "It's too small!", "It has short legs!"),
     "形容动物或人很高，英文可以说“It's so tall!”。", "形容长颈鹿很高大时，可以说“It's so short!”。",
     "A: Look at the giraffe!\nB: ____", "Wow! It's so tall!", ("It's a tiny ant.", "Open the door.", "I'm sorry."),
     "“tall”表示高的，形容长颈鹿很贴切。"),
    (2, "你想问桌上有多少个橘子，应该说：（ ）", "How many oranges are there?", ("How much is the orange?", "What colour are they?", "Where are the oranges?"),
     "询问可数名词数量用“How many ...?”。", "询问桌上有几个橘子用“What colour are they?”。",
     "A: How many oranges do you see?\nB: ____", "I see twelve.", ("They are orange.", "It's under the desk.", "I like pears."),
     "“How many ...?”用具体数字回答。"),
    (2, "你想在书包里找自己的铅笔，但没找到，可以问同桌：（ ）", "Where is my pencil?", ("Who is my pencil?", "What is my pencil?", "How old is my pencil?"),
     "询问物品在哪里用“Where is ...?”。", "询问物品在哪里应该用“Who is ...?”。",
     "A: Where is my pencil?\nB: ____", "Look! It's under your book.", ("It's five yuan.", "I'm nine.", "My name is Jack."),
     "用方位介词短语回答“Where is ...?”。"),
    (2, "朋友说“Let's go to the park!”，你想愉快地答应，可以说：（ ）", "Great! Let's go!", ("I'm sorry.", "You're welcome.", "No, I don't."),
     "赞同别人的提议时，常说“Great!”或“Good idea!”。", "赞同去公园的提议时，应该回答“I'm sorry.”。",
     "A: Let's play football together!\nB: ____", "Great! Let's go!", ("Thank you!", "Good night!", "It's a ball."),
     "“Great!”用来愉快回应“Let's ...”的邀请。"),
    (2, "爸爸问你“Can you swim?”，如果你会游泳，应该回答：（ ）", "Yes, I can.", ("Yes, I do.", "Yes, I am.", "No, I can."),
     "用“Can you ...?”提问时，肯定回答是“Yes, I can.”。", "用“Can you ...?”提问时，肯定回答是“Yes, I do.”。",
     "A: Can you ride a bike?\nB: ____", "Yes, I can.", ("Yes, I am.", "I'm ten.", "It's blue."),
     "情态动词 Can 开头的一般疑问句用 can/can't 回答。"),
    (2, "你想向同学展示你的新家庭照片，可以说：（ ）", "Look at my family photo.", ("Look at my eyes.", "Listen to the music.", "Close your book."),
     "“Look at my family photo.”意为“看我的全家福照片。”", "“Look at my family photo.”意为“听一听我的全家福。”",
     "A: Who is that man?\nB: ____", "He is my father.", ("She is my sister.", "It's a dog.", "I'm fine."),
     "询问男士是谁用“He is ...”回答。"),
    (2, "夏天太阳很大，你想说“今天好热啊！”，应该说：（ ）", "It's so hot today!", ("It's very cold today!", "It's snowy today!", "Put on your coat!"),
     "“It's so hot today!”用来表示“今天真热！”。", "“It's so hot today!”用来表示“今天下雪了！”。",
     "A: It's so hot today!\nB: ____", "Let's eat some watermelon!", ("Put on your thick sweater.", "Let's make a snowman.", "Good night."),
     "天气炎热吃西瓜解暑符合语境。"),
    (2, "你想在商店买东西前礼貌地请店员给你看一下那顶帽子，可以说：（ ）", "Can I see that hat, please?", ("Goodbye, hat.", "You're welcome.", "How old is it?"),
     "请求别人允许自己看某物时，可以用“Can I see ..., please?”。", "请求看某物时，礼貌的说法是“How old is it?”。",
     "A: Can I have some juice, please?\nB: ____", "Sure. Here you are.", ("Thank you.", "I'm sorry.", "Goodbye."),
     "答应别人请求“Can I have ...?”时说“Sure. Here you are.”。"),

    # 3 年级
    (3, "开学第一天在教室见到老师和同学，想说“很高兴再次见到大家”，应说：（ ）", "Nice to see you again!", ("Nice to meet you first.", "Goodbye, everyone!", "How old are you?"),
     "熟人再次见面打招呼用“Nice to see you again!”。", "初次见面必须说“Nice to see you again!”。",
     "A: Nice to see you again, Sarah!\nB: ____", "Nice to see you too!", ("I'm ten.", "It's Monday.", "Here you are."),
     "“Nice to see you again!”的回应是“Nice to see you too!”。"),
    (3, "你想问同学“你来自哪里？”，应该说：（ ）", "Where are you from?", ("Where are you going?", "Who are you?", "What do you like?"),
     "询问别人来自哪个国家或城市，用“Where are you from?”。", "询问别人来自哪里用“Who are you?”。",
     "A: Where are you from?\nB: ____", "I'm from China.", ("I'm fine.", "I'm eleven.", "It's red."),
     "用“I'm from + 地点”回答“Where are you from?”。"),
    (3, "在餐桌上你想请同学多吃点鱼肉，可以说：（ ）", "Have some fish, please.", ("Look at the fish.", "Count the fish.", "Drink some fish."),
     "招待别人吃某种食物常用“Have some ..., please.”。", "招待别人吃鱼时应该说“Drink some fish.”。",
     "A: Have some bread, John.\nB: ____", "Thank you. I like bread.", ("You're welcome.", "It's on the desk.", "Yes, I am."),
     "别人招待食物时礼貌道谢“Thank you.”。"),
    (3, "你想告诉老师今天自己身体不舒服，不能跑步，可以说：（ ）", "I'm not feeling well today.", ("I'm very tall today.", "Let's run fast!", "It's sunny today."),
     "表达身体不舒服可以说“I'm not feeling well.”。", "“I'm not feeling well.”表示“我今天心情开心极了。”",
     "A: Are you OK, Sam?\nB: ____", "No, I'm not feeling well.", ("Yes, it is a dog.", "I'm from the UK.", "Here you are."),
     "回应关心“Are you OK?”，不舒服答“No, I'm not feeling well.”。"),
    (3, "你想知道今天你们班有什么课，可以问同桌：（ ）", "What classes do we have today?", ("What colour is our classroom?", "Where is our teacher?", "How many desks are there?"),
     "询问课程安排用“What classes do we have ...?”。", "询问今天上什么课用“How many desks are there?”。",
     "A: What classes do we have this morning?\nB: ____", "We have Chinese, maths and English.", ("We are in Class 2.", "It's ten o'clock.", "I like summer."),
     "回答课程表具体科目名称。"),
    (3, "在图书馆看到同学大声喧哗，你应该提醒他：（ ）", "Keep quiet, please!", ("Speak loudly, please!", "Run fast, please!", "Sing a song!"),
     "在公共场所提醒保持安静说“Keep quiet, please!”。", "在图书馆提醒别人保持安静应说“Speak loudly!”。",
     "A: Look at the sign in the library!\nB: Oh, sorry. ____", "I will keep quiet.", ("I will jump here.", "I will eat snacks.", "Thank you!"),
     "看到“保持安静”标识应致歉并遵守规则。"),
    (3, "朋友问你“What's your favourite season?”，你最喜欢秋天，应回答：（ ）", "I like autumn best.", ("I like apples best.", "It's Sunday today.", "I'm nine years old."),
     "回答最喜欢的季节用“I like + 季节 + best.”或直接说季节名称。", "“I like autumn best.”表示“我最喜欢春天。”",
     "A: Which season do you like best?\nB: ____", "Spring. It's warm and green.", ("Tuesday. I have PE.", "Bread and milk.", "By bike."),
     "回答最喜欢春天并简述原因。"),
    (3, "你想问爸爸现在能不能去动物园，应该问：（ ）", "Can we go to the zoo now?", ("Do we have a zoo?", "Are we in the zoo?", "What is a zoo?"),
     "请求允许“我们可以现在去……吗？”用“Can we go to ... now?”。", "请求去动物园用“What is a zoo?”。",
     "A: Can we go to the zoo this afternoon?\nB: ____", "Yes, let's go at two o'clock.", ("No, it's a tiger.", "I'm fine, thank you.", "See you yesterday."),
     "用“Yes, let's ...”同意提议。"),
    (3, "同学借给你橡皮用完后，你还给他时应该说：（ ）", "Thank you very much. Here is your eraser.", ("I don't know.", "What's your name?", "Happy birthday!"),
     "归还借来的物品时，应表示感谢并递还物品。", "归还借来的物品时，不需要感谢直接放下就行。",
     "A: Thank you for lending me your ruler.\nB: ____", "You're welcome!", ("Here it is.", "I'm sorry.", "How old are you?"),
     "回应感谢说“You're welcome!”。"),
    (3, "你想问这个书包是谁的，应该说：（ ）", "Whose schoolbag is this?", ("Who is this schoolbag?", "Where is this schoolbag?", "What colour is this schoolbag?"),
     "询问物品归属“这是谁的……”用“Whose ... is this?”。", "询问物品归属用“Who is this schoolbag?”。",
     "A: Whose pencil box is this?\nB: ____", "It's Lily's.", ("It's in my bag.", "It's blue.", "It's ten yuan."),
     "回答 Whose 提问用名词所有格（Lily's）。"),
    (3, "看到天空乌云密布刮起大风，你想提醒妹妹把窗户关上，应说：（ ）", "Please close the window.", ("Please open the window.", "Please clean the blackboard.", "Turn on the TV."),
     "“Please close the window.”意为“请把窗户关上。”", "“Please close the window.”意为“请把门打开。”",
     "A: It's windy outside. Please close the window.\nB: ____", "OK, I'll close it right now.", ("Yes, it's sunny.", "No, I'm hungry.", "See you!"),
     "接受别人关窗请求回应“OK, ...”。"),
    (3, "别人问你“What do you have for lunch?”，你可以回答：（ ）", "I have rice, fish and vegetables.", ("I have Chinese and maths.", "I have two pencils.", "I'm ten."),
     "“What do you have for lunch?”问的是午饭吃什么。", "“What do you have for lunch?”问的是下午上什么课。",
     "A: What would you like for lunch?\nB: ____", "I'd like some noodles and beef.", ("I like playing chess.", "It's twelve o'clock.", "She is my aunt."),
     "点餐或回答想吃什么用“I'd like ...”。"),

    # 4 年级
    (4, "打电话时想介绍自己是 Chen Jie，英文习惯的表达是：（ ）", "This is Chen Jie speaking.", ("I am Chen Jie speaking.", "My name is Chen Jie.", "Who are you?"),
     "英语打电话自我介绍不能用 I am...，习惯说“This is ... speaking.”。", "英语打电话时最地道的自我介绍是“I am Tom speaking.”。",
     "A: Hello! May I speak to John?\nB: ____", "This is John speaking.", ("I'm John.", "Yes, I am John.", "He is in the park."),
     "打电话接听确认本人用“This is ... speaking.”。"),
    (4, "在服装店想试穿一条绿色的连衣裙，可以对店员说：（ ）", "Can I try this green dress on?", ("How many dresses do you have?", "What's the weather like?", "Where is the kitchen?"),
     "在商店礼貌请求试穿用“Can I try ... on?”。", "在服装店要求试穿衣服可以说“How old is this dress?”。",
     "A: Can I help you?\nB: ____", "Yes. This scarf is pretty. Can I try it on?", ("No, I'm a student.", "It's on the first floor.", "I'm fine, thanks."),
     "购物时回应店员“Can I help you?”说明需求。"),
    (4, "你想知道今天纽约的天气暖和吗，应该怎么问？（ ）", "Is it warm in New York today?", ("What time is it in New York?", "Where is New York?", "How many people are in New York?"),
     "一般疑问句询问某地天气是否暖和用“Is it warm in ...?”。", "“Is it warm in New York?”是在问纽约现在几点了。",
     "A: Is it snowy in Beijing today?\nB: ____", "No, it isn't. It's sunny and cool.", ("Yes, I do.", "It's nine o'clock.", "I like winter."),
     "“Is it ...?”的否定回答用“No, it isn't.”。"),
    (4, "老师想提醒同学们现在 9 点了，该上音乐课了，会说：（ ）", "It's 9:00. It's time for music class.", ("It's 9:00. It's time for bed.", "It's 9:00. Let's have dinner.", "It's 9:00. Go home now."),
     "“It's time for + 名词短语”表示“该做某事/上某课了”。", "“It's time for music class.”表示“该去吃午饭了。”",
     "A: Hurry up! It's 8:30.\nB: Oh, ____", "it's time for English class!", ("it's time to breakfast!", "let's go to bed!", "I'm ten years old."),
     "“It's time for + 名词”、“It's time to + 动词”。"),
    (4, "你想知道这双运动鞋多少钱，应该问店员：（ ）", "How much are these sports shoes?", ("How much is these sports shoes?", "How many are these sports shoes?", "Whose shoes are these?"),
     "shoes 是复数名词，询问价格要用“How much are ...?”。", "shoes 是复数名词，询问价格应该说“How much is these shoes?”。",
     "A: How much are these gloves?\nB: ____", "They are twenty yuan.", ("It is twenty yuan.", "There are two.", "They are blue."),
     "复数物品回答价格用“They are ... yuan.”。"),
    (4, "在餐厅吃饭时，你想要一副刀叉，应该礼貌地说：（ ）", "Would you pass me a knife and fork?", ("Give me a bed, please.", "Pass me the blackboard.", "Let's clean the window."),
     "在餐桌请求递餐具礼貌用语为“Would you pass me ...?”。", "“a knife and fork”的意思是一张桌子和一把椅子。",
     "A: Would you like a knife and fork?\nB: ____", "No, thanks. I can use chopsticks.", ("Yes, I am.", "It's in the bedroom.", "I'm eight."),
     "中西餐具差异：chopsticks 筷子，knife and fork 刀叉。"),
    (4, "你想向同学打听图书馆在哪里，可以问：（ ）", "Excuse me, where is the library?", ("Excuse me, what is the library?", "Sorry, who is in the library?", "Look! This is a library."),
     "打扰别人问路先说“Excuse me”，然后用“where is ...?”。", "问路时先说“You're welcome”，再问地点。",
     "A: Excuse me, where is the teachers' office?\nB: ____", "It's on the second floor.", ("It's fifty yuan.", "They are tomatoes.", "It's cloudy today."),
     "回答楼层位置用“It's on the ... floor.”。"),
    (4, "朋友问你“What's your father's job?”，如果爸爸是医生，应回答：（ ）", "He is a doctor.", ("He is tall and strong.", "He likes rice.", "He is in the study."),
     "询问职业用“What's ...'s job?”，回答用“He/She is a/an + 职业”。", "“What's your father's job?”问的是你爸爸长得什么样子。",
     "A: What's your uncle's job?\nB: ____", "He is a basketball player.", ("He is my uncle.", "He is forty.", "He is very friendly."),
     "回答职业名称如 a basketball player / a doctor。"),
    (4, "你想了解农场里那些是什么动物，应该指着它们问：（ ）", "What are those?", ("What is this?", "Who are they?", "How many are those?"),
     "指着远处多个事物询问是什么，用“What are those?”。", "指着远处多个动物询问是什么，应该说“What is this?”。",
     "A: Are those hens?\nB: ____", "No, they aren't. They are ducks.", ("Yes, it is.", "No, I'm not.", "They are twenty."),
     "“Are those ...?”回答时用人称代词 they，不用 those。"),
    (4, "你找不到钥匙了，想问妈妈钥匙是不是在桌子上，应问：（ ）", "Are the keys on the table?", ("Is the keys on the table?", "Do the keys on the table?", "Where is the table?"),
     "keys 是复数，询问位置的一般疑问句用“Are the keys ...?”。", "keys 是复数，一般疑问句开头应该用“Is the keys ...?”。",
     "A: Are my glasses in the study?\nB: ____", "Yes, they are. They're near the phone.", ("Yes, it is.", "No, I don't.", "It's red."),
     "glasses/keys 为复数，简略回答用 they。"),
    (4, "天气很冷，妈妈提醒你戴上手套穿上大衣，她会说：（ ）", "It's cold outside. Put on your coat and gloves.", ("It's hot. Take off your coat.", "It's sunny. Put on your sunglasses.", "It's warm. Open the door."),
     "天冷出门提醒穿大衣戴手套用“Put on your coat and gloves.”。", "天冷出门妈妈会提醒你“Take off your coat.”。",
     "A: Can I go outside now, Mum?\nB: ____", "No, it's rainy outside. Take an umbrella.", ("Yes, it's a tomato.", "They are shoes.", "I'm fine."),
     "结合天气提示能否出门及需要带的物品。"),
    (4, "教室需要大家一起大扫除，班长发出号召可以说：（ ）", "Let's clean the classroom!", ("Let me watch TV!", "Let's go to sleep!", "Let's eat ice cream!"),
     "“Let's + 动词原形”表示提议大家一起做某事。", "“Let's clean the classroom!”意思是“让我自己一个人打扫吧！”",
     "A: Let's clean the desks and chairs!\nB: ____", "OK! Let me clean the teacher's desk.", ("Excuse me.", "You're welcome.", "It's sunny."),
     "回应“Let's ...”可以用“OK! Let me ...”主动分担任务。"),

    # 5 年级
    (5, "你想问新来的科学老师严厉吗，可以问同学：（ ）", "Is our new science teacher strict?", ("Does our new science teacher strict?", "What does he like?", "Where is the science lab?"),
     "询问性格或外貌特征“……严厉吗？”用“Is ... strict?”。", "询问老师是否严厉应该用“Does our teacher strict?”。",
     "A: What's your maths teacher like?\nB: ____", "He is young and funny.", ("He likes maths.", "He is in the office.", "He is from Shanghai."),
     "“What's ... like?”问性格外貌，答“He is young and funny.”；“What does he like?”才问喜好。"),
    (5, "你想知道朋友周四上什么课，应该问：（ ）", "What do you have on Thursdays?", ("When do you get up?", "What would you like to drink?", "Where do you play sports?"),
     "询问星期几有什么课程用“What do you have on + 星期复数?”。", "“What do you have on Thursdays?”问的是你周四喜欢吃什么。",
     "A: What do you have on Fridays?\nB: ____", "We have art, PE and music.", ("It's Friday today.", "I often wash clothes.", "At eight o'clock."),
     "回答星期五的课程安排。"),
    (5, "服务员在餐厅问你“What would you like to eat?”，你想要一个三明治，应答：（ ）", "I'd like a sandwich, please.", ("I'd like some juice, please.", "Yes, I do.", "It's delicious."),
     "“What would you like to eat?”问想吃什么食物，三明治是食物，果汁是饮品。", "问“What would you like to eat?”时，回答“I'd like some tea.”最匹配。",
     "A: What would you like to drink?\nB: ____", "Some apple juice, please.", ("A hamburger, please.", "Some noodles, please.", "A salad, please."),
     "区分“to eat”（食物）和“to drink”（饮品）。"),
    (5, "联欢会前老师问你会做什么才艺，你想说我会弹钢琴和唱英文歌，应说：（ ）", "I can play the piano and sing English songs.", ("I can do homework and sleep.", "I like eating cakes.", "I am singing now."),
     "表达拥有某种能力用情态动词“can + 动词原形”。", "回答“What can you do?”时，可以说“I am ten years old.”。",
     "A: What can you do for the party?\nB: ____", "I can do some kung fu.", ("I have PE on Mondays.", "It's next to the door.", "I like autumn."),
     "回答联欢会才艺展示内容。"),
    (5, "你想告诉新朋友你房间里有一张床、一张书桌和一把椅子，应该说：（ ）", "There is a bed, a desk and a chair in my room.", ("There are a bed, a desk and a chair in my room.", "My room have a bed.", "It is a bed in my room."),
     "There be 句型遵循就近原则，离 be 动词最近的是 a bed（单数），所以用 There is。", "“There is a bed, a desk and a chair”因为一共三件物品，必须改成 There are。",
     "A: What's in your bedroom?\nB: ____", "There is a big bed and a nice photo.", ("There are a big bed.", "It's behind the door.", "I clean it on Sundays."),
     "There be 就近原则：靠近 be 的主语是单数用 is，复数用 are。"),
    (5, "你想知道这个自然公园里有高山和湖泊吗，应该问：（ ）", "Are there any mountains and lakes in the nature park?", ("Is there any mountains and lakes in the park?", "Do there have mountains in the park?", "There are lakes in the park?"),
     "询问复数事物是否存在，一般疑问句用“Are there any ...?”。", "疑问句中通常用 some 而不用 any，所以说“Are there some lakes?”。",
     "A: Are there any tall buildings in the village?\nB: ____", "No, there aren't. Only small houses.", ("No, there isn't.", "Yes, they are.", "There is a river."),
     "“Are there ...?”否定回答用“No, there aren't.”。"),
    (5, "你想问同学你们学校什么时候开运动会，应该问：（ ）", "When is the school sports meet?", ("Where is the school sports meet?", "What is the school sports meet?", "Who is in the sports meet?"),
     "询问某项活动在什么时候举行用“When is ...?”。", "询问运动会什么时候举行用“Where is ...?”。",
     "A: When is Teachers' Day?\nB: ____", "It's on September 10th.", ("It's in the classroom.", "We buy flowers.", "On Mondays."),
     "具体到某一天用介词 on + 日期。"),
    (5, "你想问同桌“你为什么最喜欢夏天？”，应该问：（ ）", "Why do you like summer best?", ("When do you like summer?", "Which season is summer?", "How do you go to summer?"),
     "询问原因用疑问词 Why。", "询问“为什么最喜欢夏天”应该用“When do you like summer?”。",
     "A: Why do you like winter?\nB: ____", "Because I can play in the snow.", ("It's in December.", "Yes, I do.", "I wear a T-shirt."),
     "Why 提问通常用 Because 回答原因。"),
    (5, "看到图书馆地面被擦得一尘不染，你提醒大家保持桌面整洁，可以说：（ ）", "Keep your desk clean!", ("Talk quietly!", "Work quietly!", "Keep to the right!"),
     "“Keep your desk clean!”意为“保持桌面整洁！”。", "“Keep to the right!”的意思是“保持桌面整洁！”。",
     "A: Look at those kids walking on the stairs.\nB: They should ____", "keep to the right.", ("keep their desks clean.", "eat loudly.", "run quickly."),
     "上下楼梯靠右行：“keep to the right”。"),
    (5, "你想问好朋友“那只小狗现在正在干什么？”，应该问：（ ）", "What is the little dog doing now?", ("What does the little dog do now?", "What did the little dog do?", "Where is the little dog?"),
     "询问此时此刻正在进行的动作，用现在进行时“What is ... doing?”。", "询问现在正在干什么应该用“What did ... do?”。",
     "A: What are the pandas doing?\nB: ____", "They are eating bamboo.", ("They eat bamboo yesterday.", "They will sleep.", "Yes, they are."),
     "现在进行时问答均使用 be + doing。"),
    (5, "你想确认桌子上的书是不是 Mike 的，问同桌：（ ）", "Is this Mike's book?", ("Are these Mike's book?", "Whose Mike's book is this?", "Do you Mike's book?"),
     "单数物品用“Is this + 某人的 + 名词?”。", "询问单本书是不是 Mike 的应该说“Are these Mike's book?”。",
     "A: Are these rabbits yours?\nB: ____", "Yes, they are mine.", ("Yes, it is mine.", "No, they are my.", "They are eating."),
     "复数提问用 they 回答，空后无名词用名词性物主代词 mine。"),
    (5, "你想知道母亲节在几月，可以问老师：（ ）", "When is Mother's Day?", ("What is Mother's Day?", "Who is Mother's Day?", "How is Mother's Day?"),
     "询问节日在何时用“When is ...?”。", "询问母亲节在几月应该用“Who is Mother's Day?”。",
     "A: When is China's National Day?\nB: ____", "It's in October.", ("It's in January.", "It's in May.", "It's in June."),
     "国庆节在十月（October 1st），月份前用介词 in。"),

    # 6 年级
    (6, "外国朋友向你打听怎么去科学博物馆，你问路起点时对方可能先说：（ ）", "Excuse me. How can I get to the science museum?", ("Where are you from?", "When does the museum close?", "Do you like science?"),
     "问路去某地常用“How can I get to ...?”。", "问路“怎么去博物馆”应该说“What can I get to the museum?”。",
     "A: How can we get to the hospital?\nB: ____", "Turn right at the post office, then go straight.", ("I went there by taxi.", "It's very big and clean.", "I have a headache."),
     "指路使用祈使句给出具体转弯和直行指示。"),
    (6, "你想知道同桌的叔叔平时怎么去上班，应该问：（ ）", "How does your uncle go to work?", ("How do your uncle go to work?", "Where does your uncle work?", "What does your uncle do?"),
     "主语 your uncle 为第三人称单数，询问出行方式用“How does ... go to work?”。", "主语 your uncle 是三单，疑问句助动词也要用 do。",
     "A: How does your mother go to work?\nB: ____", "She goes by car.", ("She go by car.", "She is a teacher.", "She went yesterday."),
     "第三人称单数肯定回答动词 go 变为 goes。"),
    (6, "爸爸问你明天周末打算干什么，你计划去书店买词典，应答：（ ）", "I'm going to buy a dictionary at the bookstore.", ("I bought a dictionary yesterday.", "I often buy dictionaries.", "It's next to the cinema."),
     "表达将来的计划用“be going to + 动词原形”。", "回答“明天打算干什么”应该用一般过去时“I bought ... yesterday.”。",
     "A: When are you going to visit your grandparents?\nB: ____", "Tomorrow afternoon.", ("By train.", "With my parents.", "To buy some fruit."),
     "When 提问时间，回答具体将来时间如 Tomorrow afternoon。"),
    (6, "你想了解笔友 Peter 的业余爱好是什么，应该问：（ ）", "What are Peter's hobbies?", ("What is Peter's job?", "Where does Peter live?", "How heavy is Peter?"),
     "询问某人的爱好常用“What are ...'s hobbies?”。", "“What are Peter's hobbies?”问的是 Peter 的职业是什么。",
     "A: What are your hobbies?\nB: ____", "I like singing and doing word puzzles.", ("I'm 45 kilograms.", "I want to be a pilot.", "I live in Canberra."),
     "回答爱好用“I like + doing”。"),
    (6, "好朋友看起来很生气，你想劝他冷静下来数到十，可以说：（ ）", "Don't be angry. Count to ten and take a deep breath.", ("Wear warm clothes!", "See a doctor right now!", "You should do more exercise!"),
     "安慰生气的同学常用“take a deep breath”和“count to ten”。", "看到同学感冒发烧时，应该劝他“Count to ten!”。",
     "A: Mum, I feel ill today.\nB: ____", "You should see a doctor.", ("You should count to ten.", "Don't be angry.", "Let's go hiking."),
     "根据不同情绪或身体状况给出合理建议。"),
    (6, "你想知道好朋友上周六过得怎么样，应该问：（ ）", "How was your weekend?", ("How is your weekend?", "What are you going to do?", "Where did you go tomorrow?"),
     "询问过去的周末过得怎么样用一般过去时“How was your weekend?”。", "询问上周末过得怎么样，动词 be 要用将来时 will be。",
     "A: How was your winter holiday?\nB: ____", "It was great! I visited Harbin.", ("I am going to Harbin.", "It's cold and snowy.", "I go by plane."),
     "过去时提问用 was 回答。"),
    (6, "你想问同桌“你有多重？”，应该用英文问：（ ）", "How heavy are you?", ("How tall are you?", "How old are you?", "How long is it?"),
     "询问体重用“How heavy are you?”，回答用 kilograms。", "询问身高用“How heavy are you?”。",
     "A: How heavy are you?\nB: ____", "I'm 48 kilograms.", ("I'm 1.56 metres.", "I'm twelve years old.", "Size 37."),
     "区分身高 metres、体重 kilograms、鞋码 size。"),
    (6, "同学脚受伤没法去郊游，你表示遗憾并关心他，可以说：（ ）", "I'm sorry to hear that. Are you all right?", ("Sounds great! Have fun!", "That's really good news!", "Congratulations!"),
     "听到坏消息或别人生病受伤时表达关心用“I'm sorry to hear that.”。", "听说朋友摔伤了脚，应该开心地说“Sounds great!”。",
     "A: I fell off my bike and hurt my leg yesterday.\nB: ____", "Oh, I'm sorry to hear that. Are you OK now?", ("Happy birthday!", "That's wonderful!", "Me too!"),
     "对他人受伤表示关切慰问。"),
    (6, "你想问同学“上个暑假你和家人去哪里了？”，应问：（ ）", "Where did you go over the summer holiday?", ("Where do you go next summer?", "How did you went there?", "What did you did there?"),
     "一般过去时特殊疑问句：Where + did + 主语 + 动词原形 go。", "在一般过去时疑问句中，助动词 did 后面的动词也要变成过去式 went。",
     "A: Where did you go last Sunday?\nB: ____", "I went to a forest park.", ("I go to a forest park.", "I'm going to the park.", "I stayed at school tomorrow."),
     "回答过去去过哪里用 went to...。"),
    (6, "你想表达“五年前我们学校没有体育馆，现在有了一个很大的体育馆”，可以说：（ ）", "There was no gym in our school five years ago, but now there is a big one.", ("There were no gym five years ago.", "There is no gym five years ago.", "We didn't had a gym five years ago."),
     "five years ago 表示过去，gym 是单数用 There was no gym；现在用 there is。", "“five years ago”表示五年以后，所以要用一般将来时。",
     "A: Tell us about your old school, Grandpa.\nB: ____", "There were no computers or Internet in my time.", ("There are many smart classrooms then.", "We will have a big library yesterday.", "It's next to the subway station."),
     "谈论过去学校的变化用 There was / There were。"),
    (6, "你想了解同学长大后理想的工作是什么，可以问：（ ）", "What do you want to be when you grow up?", ("Where do you work now?", "How did you go to work?", "What does your father do?"),
     "询问未来理想职业用“What do you want to be...?”。", "“What do you want to be?”问的是你现在住在哪个城市。",
     "A: What do you want to be in the future?\nB: ____", "I want to be a scientist like Yuan Longping.", ("I went to a museum.", "I like swimming.", "I'm taller than John."),
     "回答理想职业用“I want to be a/an ...”。"),
    (6, "看到朋友在过马路时边走边低头看手机，你应该提醒他：（ ）", "Don't look at your phone! Look left and right before crossing the street.", ("Go at a red light!", "Run fast across the street!", "Look at your phone carefully!"),
     "交通安全常识：过马路不能看手机、不能闯红灯，要左右观察。", "过马路遇到红灯时应该“Go at a red light!”。",
     "A: Look! The traffic light is red now.\nB: ____", "We must stop and wait.", ("Let's run quickly.", "We can go straight.", "Don't wait."),
     "红灯停、绿灯行、黄灯等一等。"),
)


def _build_antonym_questions(grade: int, difficulty: str, rng: random.Random) -> list[dict]:
    pool: list[dict] = []
    items = [x for x in _ANTONYM_ITEMS if x[0] == grade]
    all_words = [x[1] for x in items] + [x[3] for x in items]
    all_zh = [x[2] for x in items] + [x[4] for x in items]

    for idx, (_, word, zh, ant, ant_zh, mask_ant) in enumerate(items):
        ex_words = _conflict_set(word) | _conflict_set(ant)
        ex_zh = _conflict_set(zh) | _conflict_set(ant_zh)

        if difficulty == "basic":
            d_zh = [z for z in all_zh if z not in ex_zh]
            pool.append(
                _make_choice(
                    grade,
                    "词汇与反义词",
                    difficulty,
                    f"单元词汇：英文单词 “{word}” 的中文意思是（ ）。",
                    zh,
                    d_zh,
                    f"“{word}”的意思是“{zh}”，它的反义词是 “{ant}”（{ant_zh}）。",
                    rng,
                )
            )
            d_ant = [w for w in all_words if w not in ex_words]
            pool.append(
                _make_choice(
                    grade,
                    "词汇与反义词",
                    difficulty,
                    f"反义词配对：单词 “{word}”（{zh}）的反义词是（ ）。",
                    ant,
                    d_ant,
                    f"“{word}”（{zh}）和 “{ant}”（{ant_zh}）是一组反义词。",
                    rng,
                )
            )
        else:
            pool.append(
                _make_blank(
                    grade,
                    "词汇与反义词",
                    difficulty,
                    f"反义词拼写：请写出 “{word}”（{zh}）的反义词，字母提示（{mask_ant}）：____",
                    ant,
                    f"“{word}”的反义词是 “{ant}”（{ant_zh}）。",
                    rng,
                )
            )
            is_true = idx % 2 == 0
            if is_true:
                tested_ant = ant
                expl = f"正确。“{word}”（{zh}）与 “{ant}”（{ant_zh}）互为反义词。"
            else:
                wrong_ant = rng.choice([w for w in all_words if w not in ex_words])
                tested_ant = wrong_ant
                expl = f"错误。“{word}”（{zh}）的反义词是 “{ant}”，不是 “{wrong_ant}”。"
            pool.append(
                _make_tf(
                    grade,
                    "词汇与反义词",
                    difficulty,
                    f"判断正误：“{word}” 和 “{tested_ant}” 是一组英文反义词。",
                    is_true,
                    expl,
                    rng,
                )
            )
    return pool


def _build_collocation_questions(grade: int, difficulty: str, rng: random.Random) -> list[dict]:
    pool: list[dict] = []
    items = [x for x in _COLLOCATION_ITEMS if x[0] == grade]
    all_zh = [x[2] for x in items]
    for idx, (_, phrase, zh, sent_tmpl, miss_w, dists, wrong_zh, expl) in enumerate(items):
        if difficulty == "basic":
            d_zh = [z for z in all_zh if z != zh]
            pool.append(
                _make_choice(
                    grade,
                    "固定搭配",
                    difficulty,
                    f"常用短语：英文固定搭配 “{phrase}” 的中文意思是（ ）。",
                    zh,
                    d_zh,
                    expl,
                    rng,
                )
            )
            pool.append(
                _make_choice(
                    grade,
                    "固定搭配",
                    difficulty,
                    f"选择正确的词补全固定搭配：{sent_tmpl}",
                    miss_w,
                    dists,
                    expl,
                    rng,
                )
            )
        else:
            pool.append(
                _make_blank(
                    grade,
                    "固定搭配",
                    difficulty,
                    f"固定搭配填空（提示中文“{zh}”）：{sent_tmpl}",
                    miss_w,
                    expl,
                    rng,
                )
            )
            is_true = idx % 2 == 0
            shown_zh = zh if is_true else wrong_zh
            tf_expl = f"正确。{expl}" if is_true else f"错误。{expl}"
            pool.append(
                _make_tf(
                    grade,
                    "固定搭配",
                    difficulty,
                    f"判断正误：固定搭配 “{phrase}” 的中文意思是“{shown_zh}”。",
                    is_true,
                    tf_expl,
                    rng,
                )
            )
    return pool


def _build_phonics_questions(grade: int, difficulty: str, rng: random.Random) -> list[dict]:
    pool: list[dict] = []
    items = [x for x in _PHONICS_ITEMS if x[0] == grade]
    for idx, (_, pat, samples, odds, expl) in enumerate(items):
        if difficulty == "basic":
            pool.append(
                _make_choice(
                    grade,
                    "自然拼读",
                    difficulty,
                    f"自然拼读：找出下列单词中字母（组合）“{pat}” 发音不同的一项（ ）。（参考词：{samples[0]}）",
                    odds[0],
                    samples,
                    expl,
                    rng,
                )
            )
            is_true = idx % 2 == 0
            w_pair = (samples[0], samples[1]) if is_true else (samples[0], odds[0])
            pool.append(
                _make_tf(
                    grade,
                    "自然拼读",
                    difficulty,
                    f"判断正误（自然拼读）：单词 “{w_pair[0]}” 和 “{w_pair[1]}” 中的 “{pat}” 发音相同。",
                    is_true,
                    f"{'正确' if is_true else '错误'}。{expl}",
                    rng,
                )
            )
        else:
            pool.append(
                _make_choice(
                    grade,
                    "自然拼读",
                    difficulty,
                    f"拼读辨析：下面哪个单词中 “{pat}” 的发音与 “{samples[0]}” 相同？（ ）",
                    samples[1],
                    odds,
                    expl,
                    rng,
                )
            )
            is_true = idx % 2 == 1
            w_pair = (samples[0], odds[0]) if is_true else (samples[0], samples[1])
            pool.append(
                _make_tf(
                    grade,
                    "自然拼读",
                    difficulty,
                    f"判断正误（拼读进阶）：单词 “{w_pair[0]}” 中的 “{pat}” 与 “{w_pair[1]}” 中的发音不同。",
                    is_true,
                    f"{'正确' if is_true else '错误'}。{expl}",
                    rng,
                )
            )
    return pool


def _build_word_form_questions(grade: int, difficulty: str, rng: random.Random) -> list[dict]:
    pool: list[dict] = []
    items = [x for x in _WORD_FORM_ITEMS if x[0] == grade]
    for idx, (_, f_type, base, target, dists, sent_tmpl, expl) in enumerate(items):
        if difficulty == "basic":
            pool.append(
                _make_choice(
                    grade,
                    "词形变换",
                    difficulty,
                    f"词形变化：“{base}” 的{f_type}是（ ）。",
                    target,
                    dists,
                    expl,
                    rng,
                )
            )
            is_true = idx % 2 == 0
            shown = target if is_true else dists[0]
            pool.append(
                _make_tf(
                    grade,
                    "词形变换",
                    difficulty,
                    f"判断正误（词形变换）：单词 “{base}” 的{f_type}是 “{shown}”。",
                    is_true,
                    f"{'正确' if is_true else '错误'}。{expl}",
                    rng,
                )
            )
        else:
            pool.append(
                _make_blank(
                    grade,
                    "词形变换",
                    difficulty,
                    f"用所给词的适当形式填空：{sent_tmpl}（提示词：{base}，{f_type}）",
                    target,
                    expl,
                    rng,
                )
            )
            pool.append(
                _make_choice(
                    grade,
                    "词形变换",
                    difficulty,
                    f"选择正确的词形补全句子：{sent_tmpl}（原词：{base}）",
                    target,
                    dists,
                    expl,
                    rng,
                )
            )
    return pool


def _build_extra_dialogue_questions(grade: int, difficulty: str, rng: random.Random) -> list[dict]:
    pool: list[dict] = []
    items = [x for x in _DIALOGUE_ITEMS if x[0] == grade]
    for idx, (_, scene_q, ans, dists, tf_t, tf_f, adv_dlg, adv_ans, adv_dists, expl) in enumerate(items):
        if difficulty == "basic":
            pool.append(
                _make_choice(
                    grade,
                    "日常情景对话",
                    difficulty,
                    f"日常情景对话：{scene_q}",
                    ans,
                    dists,
                    expl,
                    rng,
                )
            )
            is_true = idx % 2 == 0
            stmt = tf_t if is_true else tf_f
            pool.append(
                _make_tf(
                    grade,
                    "日常情景对话",
                    difficulty,
                    f"情景判断：{stmt}",
                    is_true,
                    f"{'正确' if is_true else '错误'}。{expl}",
                    rng,
                )
            )
        else:
            pool.append(
                _make_choice(
                    grade,
                    "日常情景对话",
                    difficulty,
                    f"情景对话补全：根据上下文选择最合适的句子：\n{adv_dlg}",
                    adv_ans,
                    adv_dists,
                    expl,
                    rng,
                )
            )
            is_true = idx % 2 == 1
            stmt = tf_t if is_true else tf_f
            pool.append(
                _make_tf(
                    grade,
                    "日常情景对话",
                    difficulty,
                    f"对话正误判断：{stmt}",
                    is_true,
                    f"{'正确' if is_true else '错误'}。{expl}",
                    rng,
                )
            )
    return pool


def build_english_extra_generators() -> dict[str, Callable[[int, str, random.Random], list[dict]]]:
    """Return modular extra English section builders aligned with PEP primary units."""
    return {
        "词汇与反义词": _build_antonym_questions,
        "固定搭配": _build_collocation_questions,
        "自然拼读": _build_phonics_questions,
        "词形变换": _build_word_form_questions,
        "日常情景对话": _build_extra_dialogue_questions,
    }
