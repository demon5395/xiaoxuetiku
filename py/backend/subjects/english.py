"""1-6 年级英语（1-2启蒙，3-6课标同步）结构化题库与模板生成引擎。"""

from __future__ import annotations

from dataclasses import dataclass
import random
from typing import Callable, Iterable

from backend.subjects._common import (
    MAX_GENERATE_COUNT as _MAX_GENERATE_COUNT,
    make_question_builders,
    sample_balanced as _common_sample_balanced,
    validate_generator_args,
)
from backend.subjects.english_extra import build_english_extra_generators

_SUBJECT = "english"
_ID_PREFIX = "eng"

# ---------------------------------------------------------------------------
# 1. 通用校验与构造辅助
# ---------------------------------------------------------------------------

_make_choice, _make_tf, _make_blank = make_question_builders(_SUBJECT, _ID_PREFIX)


# ---------------------------------------------------------------------------
# 2. 1-2 年级启蒙英语知识库（字母、七大主题词汇、日常问候交际）
# ---------------------------------------------------------------------------

_CONFUSABLE_LETTER_GROUPS: dict[str, tuple[str, ...]] = {
    "b": ("d", "p", "q"),
    "d": ("b", "p", "q"),
    "p": ("q", "b", "d"),
    "q": ("p", "b", "d"),
    "m": ("n", "w", "u"),
    "n": ("m", "u", "h"),
    "u": ("v", "n", "w"),
    "v": ("u", "w", "y"),
    "i": ("l", "j", "t"),
    "l": ("i", "t", "j"),
    "g": ("q", "j", "y"),
    "c": ("e", "o", "s"),
}

_ALPHABET: tuple[str, ...] = tuple("ABCDEFGHIJKLMNOPQRSTUVWXYZ")

# 同义词与同义译名互斥组，避免选择题干扰项或正误题误译碰撞
_SYNONYM_WORD_GROUPS: tuple[frozenset[str], ...] = (
    frozenset({"vacation", "holiday"}),
    frozenset({"big", "large"}),
    frozenset({"fast", "quick"}),
    frozenset({"happy", "glad"}),
)

_SYNONYM_ZH_GROUPS: tuple[frozenset[str], ...] = (
    frozenset({"假期", "假日"}),
    frozenset({"大的", "巨大的"}),
    frozenset({"快的", "迅速的"}),
    frozenset({"开心的", "高兴的", "快乐的"}),
)


def _excluded_synonyms(item: str, groups: tuple[frozenset[str], ...]) -> set[str]:
    """Return `item` together with all items sharing a synonym conflict group with it."""
    excluded = {item}
    for group in groups:
        if item in group:
            excluded.update(group)
    return excluded

# (grade, theme, word, chinese, mask_hint)
_EARLY_VOCAB: tuple[tuple[int, str, str, str, str], ...] = (
    # 颜色
    (1, "颜色", "red", "红色", "r_d"),
    (1, "颜色", "blue", "蓝色", "bl_e"),
    (1, "颜色", "yellow", "黄色", "y_ll_w"),
    (1, "颜色", "green", "绿色", "gr_ _n"),
    (1, "颜色", "black", "黑色", "bl_ck"),
    (1, "颜色", "white", "白色", "wh_t_"),
    (2, "颜色", "orange", "橙色", "or_ng_"),
    (2, "颜色", "pink", "粉色", "p_nk"),
    (2, "颜色", "purple", "紫色", "p_rpl_"),
    (2, "颜色", "brown", "棕色", "br_wn"),
    # 数字 1-20
    (1, "数字", "one", "数字1", "o_e"),
    (1, "数字", "two", "数字2", "t_o"),
    (1, "数字", "three", "数字3", "thr_ _"),
    (1, "数字", "four", "数字4", "f_ur"),
    (1, "数字", "five", "数字5", "f_ve"),
    (1, "数字", "six", "数字6", "s_x"),
    (1, "数字", "seven", "数字7", "s_v_n"),
    (1, "数字", "eight", "数字8", "e_ght"),
    (1, "数字", "nine", "数字9", "n_ne"),
    (1, "数字", "ten", "数字10", "t_n"),
    (2, "数字", "eleven", "数字11", "el_v_n"),
    (2, "数字", "twelve", "数字12", "tw_lv_"),
    (2, "数字", "thirteen", "数字13", "th_rt_ _n"),
    (2, "数字", "fourteen", "数字14", "f_urt_ _n"),
    (2, "数字", "fifteen", "数字15", "f_ft_ _n"),
    (2, "数字", "sixteen", "数字16", "s_xt_ _n"),
    (2, "数字", "seventeen", "数字17", "s_v_nt_ _n"),
    (2, "数字", "eighteen", "数字18", "e_ght_ _n"),
    (2, "数字", "nineteen", "数字19", "n_n_t_ _n"),
    (2, "数字", "twenty", "数字20", "tw_nty"),
    # 动物
    (1, "动物", "cat", "猫", "c_t"),
    (1, "动物", "dog", "狗", "d_g"),
    (1, "动物", "bird", "鸟", "b_rd"),
    (1, "动物", "duck", "鸭子", "d_ck"),
    (1, "动物", "pig", "猪", "p_g"),
    (1, "动物", "fish", "鱼", "f_sh"),
    (2, "动物", "rabbit", "兔子", "r_bb_t"),
    (2, "动物", "panda", "熊猫", "p_nd_"),
    (2, "动物", "tiger", "老虎", "t_g_r"),
    (2, "动物", "monkey", "猴子", "m_nk_y"),
    (2, "动物", "bear", "熊", "b_ar"),
    (2, "动物", "elephant", "大象", "el_ph_nt"),
    # 水果
    (1, "水果", "apple", "苹果", "a_pl_"),
    (1, "水果", "banana", "香蕉", "b_n_n_"),
    (1, "水果", "pear", "梨", "p_ar"),
    (2, "水果", "peach", "桃子", "p_ach"),
    (2, "水果", "grape", "葡萄", "gr_p_"),
    (2, "水果", "watermelon", "西瓜", "w_t_rm_l_n"),
    (2, "水果", "strawberry", "草莓", "str_wb_rry"),
    # 文具
    (1, "文具", "book", "书", "b_ _k"),
    (1, "文具", "pen", "钢笔", "p_n"),
    (1, "文具", "pencil", "铅笔", "p_nc_l"),
    (1, "文具", "bag", "书包", "b_g"),
    (2, "文具", "ruler", "尺子", "r_l_r"),
    (2, "文具", "eraser", "橡皮", "er_s_r"),
    # 身体部位
    (1, "身体", "eye", "眼睛", "e_e"),
    (1, "身体", "ear", "耳朵", "e_r"),
    (1, "身体", "nose", "鼻子", "n_s_"),
    (1, "身体", "mouth", "嘴巴", "m_uth"),
    (1, "身体", "hand", "手", "h_nd"),
    (2, "身体", "head", "头", "h_ad"),
    (2, "身体", "face", "脸", "f_c_"),
    (2, "身体", "foot", "脚", "f_ _t"),
    (2, "身体", "arm", "手臂", "a_m"),
    (2, "身体", "leg", "腿", "l_g"),
    # 家庭成员
    (1, "家庭", "mother", "妈妈", "m_th_r"),
    (1, "家庭", "father", "爸爸", "f_th_r"),
    (2, "家庭", "sister", "姐妹", "s_st_r"),
    (2, "家庭", "brother", "兄弟", "br_th_r"),
    (2, "家庭", "grandma", "奶奶/外婆", "gr_ndm_"),
    (2, "家庭", "grandpa", "爷爷/外公", "gr_ndp_"),
)

# 1-2 年级日常交际: (grade, prompt, answer, distractors, explanation, tf_true, tf_false)
_EARLY_DIALOGUES: tuple[tuple, ...] = (
    (1, "早上在学校见到老师时，你应该礼貌地说：（ ）", "Good morning!", ("Good night!", "Goodbye!", "Thank you!"), "“Good morning!”的意思是“早上好！”。", "早上在学校见到老师时，用英文礼貌问好可以说“Good morning!”。", "早上在学校见到老师时，用英文礼貌问好可以说“Good night!”。"),
    (1, "别人对你说“Hello!”，你可以怎么回答？（ ）", "Hi! / Hello!", ("I'm sorry.", "Good night!", "See you."), "听到别人打招呼“Hello!”，可以亲切地回应“Hi!”或“Hello!”。", "别人对你说“Hello!”时，可以用“Hi!”或“Hello!”来回应。", "别人对你说“Hello!”时，应该回应“I'm sorry.”。"),
    (1, "放学和同学道别时，应该说：（ ）", "Goodbye!", ("Good morning!", "Nice to meet you.", "Thank you!"), "“Goodbye!”表示“再见！”。", "放学和同学道别时，用英文说再见可以说“Goodbye!”。", "放学和同学道别时，用英文说再见可以说“Good morning!”。"),
    (1, "别人帮你捡起铅笔时，你应该说：（ ）", "Thank you!", ("Goodbye!", "I'm fine.", "Good morning!"), "别人帮助自己后，应礼貌道谢“Thank you!”。", "当别人帮你捡起铅笔时，用英文表达感谢可以说“Thank you!”。", "当别人帮你捡起铅笔时，用英文表达感谢可以说“Goodbye!”。"),
    (1, "当别人对你说“Thank you!”时，你可以回答：（ ）", "You're welcome.", ("How are you?", "Good afternoon!", "My name is Tom."), "“You're welcome.”意思是“不客气。”", "当别人对你说“Thank you!”时，礼貌的回应是“You're welcome.”。", "当别人对你说“Thank you!”时，礼貌的回应是“How are you?”。"),
    (1, "别人问你“What's your name?”，你应该回答：（ ）", "My name is Amy.", ("I'm fine, thank you.", "It's red.", "I'm seven."), "“What's your name?”问的是名字，用“My name is ...”回答。", "当别人问“What's your name?”时，可以用“My name is ...”来介绍自己的名字。", "当别人问“What's your name?”时，应该用“It's red.”来回应。"),
    (1, "朋友问你“How are you?”，最常见的礼貌回答是：（ ）", "I'm fine, thank you.", ("My name is Lily.", "Goodbye!", "It's a cat."), "“How are you?”询问你好吗，标准回答是“I'm fine, thank you.”。", "朋友问“How are you?”时，最常见的礼貌回答是“I'm fine, thank you.”。", "朋友问“How are you?”时，最常见的礼貌回答是“Goodbye!”。"),
    (1, "想让同学把书打开，老师会说：（ ）", "Open your book.", ("Close your eyes.", "Touch your nose.", "Stand up."), "“Open your book.”的意思是“打开你的书。”", "想请同学把书打开，英文可以说“Open your book.”。", "想请同学把书打开，英文可以说“Close your eyes.”。"),
    (2, "第一次见到新朋友，想表达“很高兴认识你”，应该说：（ ）", "Nice to meet you.", ("How old are you?", "Good night!", "Look at me!"), "“Nice to meet you.”表示“很高兴认识你。”", "第一次见到新朋友时，用英文表达“很高兴认识你”可以说“Nice to meet you.”。", "第一次见到新朋友时，用英文表达“很高兴认识你”可以说“Good night!”。"),
    (2, "下午在校园里遇到王老师，礼貌的问候是：（ ）", "Good afternoon, Miss Wang!", ("Good morning, Miss Wang!", "Good night, Miss Wang!", "Thank you, Miss Wang!"), "下午见面问好用“Good afternoon!”。", "下午在校园里遇到老师时，礼貌的英文问候是“Good afternoon!”。", "下午在校园里遇到老师时，礼貌的英文问候是“Good morning!”。"),
    (2, "别人问你“How old are you?”，你今年八岁，应该回答：（ ）", "I'm eight.", ("I'm fine.", "It's an apple.", "My name is Bob."), "“How old are you?”问的是年龄，用“I'm eight.”回答。", "别人问“How old are you?”且你今年八岁时，英文回答是“I'm eight.”。", "别人问“How old are you?”且你今年八岁时，英文回答是“I'm fine.”。"),
    (2, "你想知道桌上的书包是什么颜色，可以问：（ ）", "What colour is it?", ("What's your name?", "How many bags?", "Who is she?"), "询问颜色用“What colour is it?”。", "想知道物品是什么颜色，英文可以用“What colour is it?”来询问。", "想知道物品是什么颜色，英文可以用“Who is she?”来询问。"),
    (2, "晚上准备睡觉前，向爸爸妈妈道晚安应该说：（ ）", "Good night!", ("Good afternoon!", "Good morning!", "Nice to meet you."), "临睡前道晚安说“Good night!”。", "晚上睡觉前向爸爸妈妈道晚安，英文应该说“Good night!”。", "晚上睡觉前向爸爸妈妈道晚安，英文应该说“Good morning!”。"),
    (2, "不小心踩到同学的脚，你应该马上说：（ ）", "I'm sorry.", ("You're welcome.", "Here you are.", "Thank you."), "不小心做错事向别人道歉说“I'm sorry.”。", "不小心踩到同学的脚时，用英文道歉应该说“I'm sorry.”。", "不小心踩到同学的脚时，用英文道歉应该说“Thank you.”。"),
)

# ---------------------------------------------------------------------------
# 3. 3-6 年级课标英语知识库
# ---------------------------------------------------------------------------

# 核心词汇: (grade, theme, word, chinese, mask_hint)
_UPPER_VOCAB: tuple[tuple[int, str, str, str, str], ...] = (
    # 3 年级
    (3, "学校", "classroom", "教室", "cl_ssr_ _m"),
    (3, "学校", "teacher", "老师", "t_ach_r"),
    (3, "学校", "student", "学生", "st_d_nt"),
    (3, "学校", "library", "图书馆", "l_br_ry"),
    (3, "时间", "morning", "早晨", "m_rn_ng"),
    (3, "时间", "afternoon", "下午", "aft_rn_ _n"),
    (3, "饮食", "bread", "面包", "br_ad"),
    (3, "饮食", "milk", "牛奶", "m_lk"),
    (3, "饮食", "juice", "果汁", "j_ic_"),
    (3, "饮食", "rice", "米饭", "r_c_"),
    (3, "季节", "spring", "春天", "spr_ng"),
    (3, "季节", "summer", "夏天", "s_mm_r"),
    (3, "季节", "autumn", "秋天", "aut_mn"),
    (3, "季节", "winter", "冬天", "w_nt_r"),
    (3, "爱好", "sing", "唱歌", "s_ng"),
    (3, "爱好", "dance", "跳舞", "d_nc_"),
    (3, "节假日", "birthday", "生日", "b_rthd_y"),
    (3, "节假日", "holiday", "假日", "h_l_d_y"),

    # 4 年级
    (4, "天气", "sunny", "晴朗的", "s_nny"),
    (4, "天气", "rainy", "下雨的", "r_iny"),
    (4, "天气", "windy", "有风的", "w_ndy"),
    (4, "天气", "cloudy", "多云的", "cl_udy"),
    (4, "天气", "snowy", "下雪的", "sn_wy"),
    (4, "学科", "maths", "数学", "m_ths"),
    (4, "学科", "music", "音乐", "m_s_c"),
    (4, "学科", "science", "科学", "sc_ _nc_"),
    (4, "服装", "shirt", "衬衫", "sh_rt"),
    (4, "服装", "dress", "连衣裙", "dr_ss"),
    (4, "服装", "jacket", "夹克衫", "j_ck_t"),
    (4, "服装", "shoes", "鞋子", "sh_es"),
    (4, "地点", "kitchen", "厨房", "k_tch_n"),
    (4, "地点", "bedroom", "卧室", "b_dr_ _m"),
    (4, "爱好", "swim", "游泳", "sw_m"),
    (4, "爱好", "skate", "滑冰", "sk_t_"),
    (4, "节假日", "weekend", "周末", "w_ _k_nd"),
    (4, "节假日", "festival", "节日", "f_st_v_l"),

    # 5 年级
    (5, "星期", "Monday", "星期一", "M_nd_y"),
    (5, "星期", "Tuesday", "星期二", "T_esd_y"),
    (5, "星期", "Wednesday", "星期三", "W_dn_sd_y"),
    (5, "星期", "Thursday", "星期四", "Th_rsd_y"),
    (5, "星期", "Friday", "星期五", "Fr_d_y"),
    (5, "月份", "January", "一月", "J_nu_ry"),
    (5, "月份", "August", "八月", "Aug_st"),
    (5, "月份", "October", "十月", "Oct_b_r"),
    (5, "自然", "mountain", "高山", "m_unt_in"),
    (5, "自然", "forest", "森林", "f_r_st"),
    (5, "自然", "river", "河流", "r_v_r"),
    (5, "自然", "bridge", "桥", "br_dg_"),
    (5, "性格", "polite", "有礼貌的", "p_l_t_"),
    (5, "性格", "clever", "聪明的", "cl_v_r"),
    (5, "爱好", "hiking", "远足", "h_k_ng"),
    (5, "爱好", "camping", "露营", "c_mp_ng"),
    (5, "节假日", "vacation", "假期", "v_c_t_ _n"),
    (5, "节假日", "picnic", "野餐", "p_cn_c"),

    # 6 年级
    (6, "交通", "subway", "地铁", "s_bw_y"),
    (6, "交通", "train", "火车", "tr_in"),
    (6, "交通", "plane", "飞机", "pl_n_"),
    (6, "交通", "bicycle", "自行车", "b_cycl_"),
    (6, "场所", "hospital", "医院", "h_sp_t_l"),
    (6, "场所", "museum", "博物馆", "m_s_um"),
    (6, "场所", "bookstore", "书店", "b_ _kst_r_"),
    (6, "场所", "cinema", "电影院", "c_n_m_"),
    (6, "职业", "scientist", "科学家", "sc_ _nt_st"),
    (6, "职业", "pilot", "飞行员", "p_l_t"),
    (6, "职业", "coach", "教练", "c_ach"),
    (6, "职业", "doctor", "医生", "d_ct_r"),
    (6, "情绪", "excited", "兴奋的", "exc_t_d"),
    (6, "情绪", "worried", "担心的", "w_rr_ed"),
    (6, "爱好", "hobby", "爱好", "h_bby"),
    (6, "爱好", "cycling", "骑行", "c_cl_ng"),
    (6, "节假日", "gift", "礼物", "g_ft"),
    (6, "节假日", "celebrate", "庆祝", "c_l_br_t_"),
)

# 冠词 a/an: (min_grade, noun_phrase, article, sentence_template, explanation)
_ARTICLE_ITEMS: tuple[tuple[int, str, str, str, str], ...] = (
    (3, "apple", "an", "I eat ____ apple every day.", "apple 以元音音素 /æ/ 开头，前面用不定冠词 an。"),
    (3, "egg", "an", "There is ____ egg on the plate.", "egg 以元音音素 /e/ 开头，前面用不定冠词 an。"),
    (3, "orange", "an", "She has ____ orange in her bag.", "orange 以元音音素 /ɒ/ 开头，前面用不定冠词 an。"),
    (3, "elephant", "an", "Look! That is ____ elephant.", "elephant 以元音音素 /e/ 开头，前面用不定冠词 an。"),
    (3, "eraser", "an", "I have ____ eraser in my pencil box.", "eraser 以元音音素 /ɪ/ 开头，前面用不定冠词 an。"),
    (3, "book", "a", "This is ____ book about animals.", "book 以辅音音素 /b/ 开头，前面用不定冠词 a。"),
    (3, "desk", "a", "There is ____ desk near the window.", "desk 以辅音音素 /d/ 开头，前面用不定冠词 a。"),
    (3, "ruler", "a", "Can I borrow ____ ruler, please?", "ruler 以辅音音素 /r/ 开头，前面用不定冠词 a。"),
    (3, "pencil", "a", "I need ____ pencil to draw a picture.", "pencil 以辅音音素 /p/ 开头，前面用不定冠词 a。"),
    (3, "umbrella", "an", "Take ____ umbrella with you on a rainy day.", "umbrella 以元音音素 /ʌ/ 开头，前面用不定冠词 an。"),
    (4, "ice cream", "an", "He wants to buy ____ ice cream.", "ice cream 以元音音素 /aɪ/ 开头，前面用不定冠词 an。"),
    (4, "interesting story", "an", "Grandpa told us ____ interesting story.", "interesting 以元音音素 /ɪ/ 开头，前面用不定冠词 an。"),
    (5, "hour", "an", "Wait for ____ hour, and we will start.", "hour 中的 h 不发音，以元音音素 /aʊ/ 开头，所以用 an。"),
    (5, "useful book", "a", "This is ____ useful book for learning English.", "useful 虽然以 u 开头，但发音为辅音音素 /juː/，所以用 a。"),
    (6, "university", "a", "My sister studies at ____ university in Beijing.", "university 读音以辅音音素 /j/ 开头，前面用 a。"),
    (6, "honest boy", "an", "He is ____ honest boy, so everyone trusts him.", "honest 中的 h 不发音，以元音音素 /ɒ/ 开头，前面用 an。"),
)

# 名词单复数: (min_grade, singular, plural, wrong_plurals, explanation)
_PLURAL_ITEMS: tuple[tuple, ...] = (
    (3, "book", "books", ("bookes", "book", "book's"), "一般名词变复数直接在词尾加 -s。"),
    (3, "box", "boxes", ("boxs", "box", "boxies"), "以 x 结尾的名词变复数加 -es：boxes。"),
    (3, "bus", "buses", ("buss", "busies", "bus"), "以 s 结尾的名词变复数加 -es：buses。"),
    (3, "watch", "watches", ("watchs", "watchies", "watch"), "以 ch 结尾的名词变复数加 -es：watches。"),
    (3, "baby", "babies", ("babys", "babyes", "baby"), "辅音字母加 y 结尾，变 y 为 i 再加 -es：babies。"),
    (4, "tomato", "tomatoes", ("tomatos", "tomato", "tomatoies"), "tomato 变复数需要加 -es：tomatoes。"),
    (4, "potato", "potatoes", ("potatos", "potato", "potatoies"), "potato 变复数需要加 -es：potatoes。"),
    (4, "child", "children", ("childs", "childes", "childrens"), "child 的复数是不规则变化 children。"),
    (4, "sheep", "sheep", ("sheeps", "sheepes", "sheep's"), "sheep 单复数同形，复数依然是 sheep。"),
    (5, "foot", "feet", ("foots", "footes", "feets"), "foot 的复数是不规则变化 feet。"),
    (5, "tooth", "teeth", ("tooths", "toothes", "teeths"), "tooth 的复数是不规则变化 teeth。"),
    (5, "leaf", "leaves", ("leafs", "leafes", "leavs"), "以 f 结尾的 leaf 变 f 为 v 再加 -es：leaves。"),
    (6, "knife", "knives", ("knifes", "knifees", "knifs"), "以 fe 结尾的 knife 变 fe 为 v 再加 -es：knives。"),
    (6, "mouse（老鼠）", "mice", ("mouses", "mices", "mouse"), "表示“老鼠”时，mouse 的复数是不规则变化 mice。"),
    (6, "woman", "women", ("womans", "womanes", "womens"), "woman 的复数是不规则变化 women。"),
)

# 代词用法: (min_grade, sentence, answer, distractors, explanation)
_PRONOUN_ITEMS: tuple[tuple, ...] = (
    (3, "___ am a primary school student.", "I", ("Me", "My", "Mine"), "在句中作主语，使用人称代词主格 I。"),
    (3, "Look at ___! She is dancing.", "her", ("she", "hers", "he"), "介词 at 后面接人称代词宾格 her。"),
    (3, "This is ___ new schoolbag.", "my", ("I", "me", "mine"), "修饰名词 schoolbag 要用形容词性物主代词 my。"),
    (4, "Mr Li teaches ___ English every Tuesday.", "us", ("we", "our", "ours"), "动词 teaches 后接人称代词宾格 us。"),
    (4, "___ name is Jack. He is from Canada.", "His", ("He", "Him", "Her"), "男生的“他的名字”用形容词性物主代词 His。"),
    (4, "The students are cleaning ___ classroom.", "their", ("they", "them", "theirs"), "修饰名词 classroom 用形容词性物主代词 their。"),
    (5, "This ruler isn't yours. It is ___.", "mine", ("my", "I", "me"), "空后没有名词，表示“我的（尺子）”用名词性物主代词 mine。"),
    (5, "Whose jacket is this? — It's ___.", "hers", ("her", "she", "him"), "空后无名词，“她的（夹克）”用名词性物主代词 hers。"),
    (6, "My bike is red, and ___ is blue.", "yours", ("your", "you", "you're"), "相当于 your bike，空后无名词，用名词性物主代词 yours。"),
    (6, "Please give the book to ___.", "them", ("they", "their", "theirs"), "介词 to 后面接人称代词宾格 them。"),
)

# be 动词: (min_grade, max_grade, sentence, answer, distractors, explanation)
_BE_VERB_ITEMS: tuple[tuple, ...] = (
    (3, 4, "I ___ very happy today.", "am", ("is", "are", "be"), "主语是第一人称单数 I，现在时用 am。"),
    (3, 4, "She ___ a kind English teacher.", "is", ("am", "are", "be"), "主语 She 是第三人称单数，be 动词用 is。"),
    (3, 4, "They ___ good friends.", "are", ("am", "is", "be"), "主语 They 是复数，be 动词用 are。"),
    (3, 4, "There ___ some apples on the table.", "are", ("is", "am", "be"), "There be 句型遵循就近原则，apples 是复数，用 are。"),
    (3, 4, "There ___ a bottle of milk in the fridge.", "is", ("are", "am", "be"), "a bottle of milk 为单数概念，There be 句型用 is。"),
    (4, 6, "You and I ___ in the same class this term.", "are", ("am", "is", "was"), "“You and I”合起来是两个人（复数主语），this term 表示现在，用 are。"),
    (5, 6, "Yesterday Tom ___ late for school.", "was", ("were", "is", "are"), "时间状语 Yesterday 表示过去，单数主语 Tom 用过去式 was。"),
    (5, 6, "We ___ in Beijing last summer holiday.", "were", ("was", "are", "is"), "last summer holiday 表示过去，复数主语 We 用 were。"),
    (5, 6, "There ___ no tall buildings here ten years ago.", "were", ("was", "are", "is"), "ten years ago 表示过去，buildings 为复数，用 were。"),
)

# 核心时态: (min_grade, max_grade, tense_label, sentence, answer, distractors, explanation)
_TENSE_ITEMS: tuple[tuple, ...] = (
    # 3-4 年级：一般现在时 + 现在进行时
    (3, 4, "一般现在时", "He often ___ to school by bike.", "goes", ("go", "going", "to go"), "often 表示经常性动作，主语 He 为三单，动词 go 变为 goes。"),
    (3, 4, "一般现在时", "My sister ___ reading storybooks.", "likes", ("like", "liking", "to like"), "主语 My sister 为第三人称单数，动词 like 加 s 变为 likes。"),
    (3, 4, "一般现在时", "___ your brother like playing football?", "Does", ("Do", "Is", "Are"), "主语 your brother 是三单，实义动词一般疑问句助动词用 Does。"),
    (3, 4, "一般现在时", "We ___ homework at seven every evening.", "do", ("does", "doing", "to do"), "every evening 表示习惯，主语 We 为复数，用动词原形 do。"),
    (3, 4, "现在进行时", "Listen! The girl ___ an English song.", "is singing", ("sings", "sing", "sang"), "Listen! 提示动作正在发生，用现在进行时 is singing。"),
    (3, 4, "现在进行时", "Look! The boys ___ basketball on the playground.", "are playing", ("play", "plays", "is playing"), "Look! 提示正在进行，复数主语 The boys 用 are playing。"),
    (3, 4, "现在进行时", "I ___ a letter to my pen pal now.", "am writing", ("write", "writes", "writing"), "now 提示正在进行，主语 I 搭配 am writing。"),
    (4, 5, "一般现在时", "She usually ___ TV after dinner.", "watches", ("watch", "watching", "watched"), "usually 表示习惯，主语 She 为三单，以 ch 结尾加 -es：watches。"),
    (4, 5, "现在进行时", "Look! The little dog ___ fast.", "is running", ("runs", "run", "running"), "Look! 提示现在进行时，run 双写 n 加 ing：is running。"),

    # 5-6 年级：一般过去时 + 一般将来时
    (5, 6, "一般过去时", "I ___ to the science museum last Sunday.", "went", ("go", "goes", "will go"), "last Sunday 表示过去时间，go 的过去式是 went。"),
    (5, 6, "一般过去时", "My mother ___ a new coat for me yesterday.", "bought", ("buy", "buys", "will buy"), "yesterday 表示一般过去时，buy 的过去式是不规则变化 bought。"),
    (5, 6, "一般过去时", "Did you ___ your room last weekend?", "clean", ("cleaned", "cleans", "cleaning"), "助动词 Did 提前后，后面的实义动词要用原形 clean。"),
    (5, 6, "一般过去时", "They ___ many beautiful photos during the trip last weekend.", "took", ("take", "takes", "will take"), "last weekend 表示过去时间，take 的过去式是 took。"),
    (5, 6, "一般过去时", "She ___ an interesting film two days ago.", "saw", ("see", "sees", "will see"), "two days ago 提示一般过去时，see 的过去式是 saw。"),
    (5, 6, "一般将来时", "We ___ a picnic in the park tomorrow.", "will have", ("had", "have", "having"), "tomorrow 表示将来，用一般将来时 will have。"),
    (5, 6, "一般将来时", "He is going to ___ his grandparents next week.", "visit", ("visits", "visited", "visiting"), "be going to 后面接动词原形 visit。"),
    (5, 6, "一般将来时", "What ___ you do this coming Saturday?", "will", ("did", "do", "are"), "this coming Saturday 表示将来，特殊疑问句用助动词 will + 动词原形。"),
    (6, 6, "一般过去时", "He ___ his homework before dinner last night.", "finished", ("finish", "finishes", "will finish"), "last night 表示过去，规则动词 finish 加 -ed 变为 finished。"),
)

# 动词变形填空（过去式 / 现在分词，无歧义）: (min_grade, form_desc, base, target, explanation)
_VERB_FORM_BLANKS: tuple[tuple[int, str, str, str, str], ...] = (
    (3, "现在分词（-ing形式）", "run", "running", "run 重读闭音节结尾且末尾只有一个辅音字母，双写 n 再加 ing：running。"),
    (3, "现在分词（-ing形式）", "swim", "swimming", "swim 双写 m 再加 ing：swimming。"),
    (4, "现在分词（-ing形式）", "write", "writing", "以不发音的 e 结尾，去 e 加 ing：writing。"),
    (4, "第三人称单数形式", "study", "studies", "辅音字母加 y 结尾，变 y 为 i 加 es：studies。"),
    (5, "过去式", "go", "went", "go 的过去式是不规则变化 went。"),
    (5, "过去式", "eat", "ate", "eat 的过去式是不规则变化 ate。"),
    (5, "过去式", "buy", "bought", "buy 的过去式是不规则变化 bought。"),
    (6, "过去式", "fly", "flew", "fly 的过去式是不规则变化 flew。"),
    (6, "过去式", "make", "made", "make 的过去式是不规则变化 made。"),
    (6, "过去式", "take", "took", "take 的过去式是不规则变化 took。"),
)

# 介词与疑问词: (min_grade, max_grade, kind, sentence, answer, distractors, explanation)
_PREP_QWORD_ITEMS: tuple[tuple, ...] = (
    (3, 5, "介词", "I usually get up ___ seven o'clock.", "at", ("in", "on", "to"), "具体时刻前用介词 at。"),
    (3, 5, "介词", "We have English class ___ Monday morning.", "on", ("in", "at", "for"), "具体某一天的上午/下午/晚上前用介词 on。"),
    (3, 6, "介词", "My birthday is ___ May.", "in", ("on", "at", "of"), "月份、季节、年份前用介词 in。"),
    (4, 6, "介词", "Look! The cat is sleeping ___ the chair（在椅子下面）.", "under", ("on", "at", "between"), "表示“在椅子下面”用介词 under。"),
    (5, 6, "介词", "The library is ___ the bank and the post office.", "between", ("under", "on", "at"), "“between A and B”表示“在 A 和 B 之间”。"),
    (3, 5, "疑问词", "___ many books are there on the desk?", "How", ("What", "Where", "Who"), "询问可数名词数量用 How many。"),
    (3, 5, "疑问词", "___ is my pencil box? — It's in your schoolbag.", "Where", ("What", "When", "Who"), "询问地点位置用疑问词 Where。"),
    (4, 6, "疑问词", "___ is that tall man? — He is my uncle.", "Who", ("Whose", "Where", "When"), "询问人物身份“是谁”用 Who。"),
    (4, 6, "疑问词", "___ do you go to bed? — At nine thirty.", "When", ("Where", "Who", "What"), "询问时间“什么时候”用 When。"),
    (5, 6, "疑问词", "___ T-shirt is this? — It's Mike's.", "Whose", ("Who", "Which", "What"), "询问物品归属“谁的”用 Whose。"),
    (5, 6, "疑问词", "___ is this pair of shoes? — Eighty yuan.", "How much", ("How many", "How old", "How long"), "询问价格多少钱用 How much。"),
    (6, 6, "疑问词", "___ are you going to do tomorrow? — I'm going to read books.", "What", ("Where", "When", "Who"), "询问“打算做什么”用 What。"),
)

# 3-6 年级情景交际: (grade, prompt, answer, distractors, explanation)
_UPPER_DIALOGUES: tuple[tuple, ...] = (
    (3, "你想问同学今天星期几，应该说：（ ）", "What day is it today?", ("What time is it?", "What's the weather like?", "How old are you?"), "询问星期几用“What day is it today?”。"),
    (3, "在餐厅你想喝点水，礼貌的表达是：（ ）", "Can I have some water, please?", ("Here you are.", "Thank you very much.", "What's your name?"), "请求得到水可以礼貌地说“Can I have some water, please?”。"),
    (3, "把东西递给别人时，通常说：（ ）", "Here you are.", ("You're welcome.", "I'm sorry.", "Excuse me."), "“Here you are.”意思是“给你。”"),
    (4, "打电话时想询问对方今天的天气怎么样，可以说：（ ）", "What's the weather like today?", ("What's the time?", "Where are you?", "How do you do?"), "询问天气常用“What's the weather like today?”。"),
    (4, "在商店买衣服想问多少钱，应该说：（ ）", "How much is it?", ("How many are there?", "What colour is it?", "Whose coat is this?"), "询问单件物品价格说“How much is it?”。"),
    (4, "向路人问路前，先礼貌地引起对方注意应说：（ ）", "Excuse me.", ("I'm sorry.", "That's OK.", "Goodbye."), "打扰别人或问路前礼貌说“Excuse me.”。"),
    (5, "朋友问你“What do you often do on the weekend?”，恰当的回答是：（ ）", "I often read books and play sports.", ("It's sunny and warm.", "It's next to the park.", "She is very kind."), "提问周末经常做什么，应回答周末活动。"),
    (5, "你想知道别人最喜欢哪个季节，可以问：（ ）", "Which season do you like best?", ("What's your favourite food?", "When is your birthday?", "Where is the library?"), "询问最喜欢哪个季节用“Which season do you like best?”。"),
    (5, "看到别人房间非常整洁漂亮，你可以赞叹说：（ ）", "Your room is really nice!", ("Don't worry.", "Turn left at the crossing.", "Take it easy."), "赞美房间整洁美观可以说“Your room is really nice!”。"),
    (6, "别人问你“How did you go to Shanghai?”，你回答坐火车去的，应说：（ ）", "I went there by train.", ("I'm going by plane.", "It's far from here.", "I stayed at home."), "问题用 did 问过去式，回答坐火车用“I went there by train.”。"),
    (6, "在街上别人问你去博物馆怎么走，你可以指路说：（ ）", "Go straight and turn right at the hospital.", ("I like visiting the museum.", "It opened at nine o'clock.", "You can buy a book there."), "回答问路应给出明确的方向指引。"),
    (6, "同学感冒生病了，你关心地安慰他可以说：（ ）", "I'm sorry to hear that. Take care!", ("Congratulations!", "Sounds great!", "Happy birthday!"), "得知别人生病或不开心时说“I'm sorry to hear that.”表达关心。"),
)

# 3-6 年级短篇阅读理解:
# (grade, difficulty, passage, questions)
# Each question in tuple:
#   ("choice", prompt, answer, distractors, explanation)
#   or ("tf", prompt, is_true, explanation)
_READING_PASSAGES: tuple[tuple, ...] = (
    # --- 3 年级 ---
    (
        3, "basic",
        "Hello! My name is Lucy. I am nine years old. I have a cute cat. Its name is Mimi. Mimi is white and it likes fish very much.",
        (
            ("choice", "How old is Lucy?", "Nine.", ("Seven.", "Eight.", "Ten."), "文中第二句明确说“I am nine years old.”。"),
            ("choice", "What colour is Mimi?", "White.", ("Black.", "Yellow.", "Brown."), "文中说“Mimi is white”。"),
            ("tf", "根据短文判断：Lucy has a dog and it likes fish.", False, "短文里 Mimi 是一只猫（cat），不是狗（dog）。"),
        ),
    ),
    (
        3, "basic",
        "Today is Sunday. Tom and his sister Lily go to the zoo. They see three pandas and five monkeys. The pandas are fat and cute.",
        (
            ("choice", "What day is it today?", "Sunday.", ("Monday.", "Friday.", "Saturday."), "短文第一句指出“Today is Sunday.”。"),
            ("choice", "How many pandas do they see?", "Three.", ("Two.", "Four.", "Five."), "短文提到“They see three pandas”。"),
            ("tf", "根据短文判断：Tom goes to the zoo with his sister Lily.", True, "短文第二句为“Tom and his sister Lily go to the zoo.”。"),
        ),
    ),
    (
        3, "basic",
        "Look at Mike's desk. There is a blue pencil box, two English books and a red ruler on it. Where is his eraser? It is in the pencil box.",
        (
            ("choice", "What colour is Mike's ruler?", "Red.", ("Blue.", "Green.", "Yellow."), "文中提到“a red ruler”。"),
            ("choice", "Where is Mike's eraser?", "In the pencil box.", ("On the chair.", "Under the desk.", "In his bag."), "最后一句明确说明“It is in the pencil box.”。"),
            ("tf", "根据短文判断：There are two English books on Mike's desk.", True, "文中提到桌上有“two English books”。"),
        ),
    ),
    (
        3, "advanced",
        "Spring is warm and green. Birds sing in the trees. My family often goes to the park on Sundays. My brother flies a kite, and I draw pictures there.",
        (
            ("choice", "What's the weather like in spring according to the passage?", "Warm.", ("Cold.", "Hot.", "Snowy."), "短文第一句说“Spring is warm and green.”。"),
            ("choice", "What does the writer's brother do in the park?", "He flies a kite.", ("He draws pictures.", "He plays football.", "He reads a book."), "文中提到“My brother flies a kite”。"),
            ("tf", "根据短文判断：The writer draws pictures in the park on Sundays.", True, "短文提到一家人周日去公园，“I draw pictures there”。"),
        ),
    ),
    (
        3, "advanced",
        "I am Sam. For breakfast, I like bread and milk. For lunch, I have rice, chicken and vegetables. My favourite fruit is pears because they are sweet.",
        (
            ("choice", "What does Sam have for breakfast?", "Bread and milk.", ("Rice and chicken.", "Noodles and eggs.", "Juice and cake."), "文中写明“For breakfast, I like bread and milk.”。"),
            ("choice", "Why does Sam like pears best?", "Because they are sweet.", ("Because they are green.", "Because they are big.", "Because they are cheap."), "最后一句指出“because they are sweet”。"),
            ("tf", "根据短文判断：Sam has rice, chicken and vegetables for lunch.", True, "短文第二句明确说“For lunch, I have rice, chicken and vegetables.”。"),
        ),
    ),
    (
        3, "advanced",
        "Miss Green is our new English teacher. She is from the UK. She is tall and friendly. Her classes are very interesting, so we all like her.",
        (
            ("choice", "Where is Miss Green from?", "The UK.", ("The USA.", "Canada.", "Australia."), "文中说“She is from the UK.”。"),
            ("choice", "What is Miss Green like?", "Tall and friendly.", ("Short and quiet.", "Strict and shy.", "Old and thin."), "文中描写“She is tall and friendly.”。"),
            ("tf", "根据短文判断：Miss Green teaches maths.", False, "Miss Green 是英语老师（English teacher），不是数学老师。"),
        ),
    ),

    # --- 4 年级 ---
    (
        4, "basic",
        "It is sunny and warm in Kunming today. Amy wears a yellow dress and a white hat. She goes to a farm with her parents and sees many sheep.",
        (
            ("choice", "What's the weather like in Kunming today?", "Sunny and warm.", ("Rainy and cold.", "Windy and cool.", "Cloudy and snowy."), "第一句写明了“It is sunny and warm in Kunming today.”。"),
            ("choice", "What colour is Amy's dress?", "Yellow.", ("White.", "Red.", "Pink."), "文中说“Amy wears a yellow dress”。"),
            ("tf", "根据短文判断：Amy sees many sheep on the farm.", True, "最后一句提到“sees many sheep”。"),
        ),
    ),
    (
        4, "basic",
        "Ben's school has a big library on the second floor. There are thousands of storybooks and science books in it. Ben often reads there after school.",
        (
            ("choice", "Where is the library?", "On the second floor.", ("On the first floor.", "On the third floor.", "Near the playground."), "第一句明确写着“on the second floor”。"),
            ("choice", "When does Ben often read in the library?", "After school.", ("Before breakfast.", "At noon.", "On Sunday night."), "最后一句说“Ben often reads there after school.”。"),
            ("tf", "根据短文判断：There are only maths books in the library.", False, "图书馆里有故事书（storybooks）和科学书（science books）。"),
        ),
    ),
    (
        4, "basic",
        "John gets up at 6:30 every morning. He goes to school at 7:30. At 4:15 in the afternoon, he plays football with his classmates. He goes to bed at 9:00.",
        (
            ("choice", "What time does John go to school?", "At 7:30.", ("At 6:30.", "At 4:15.", "At 9:00."), "第二句指出“He goes to school at 7:30.”。"),
            ("choice", "What does John do at 4:15 p.m.?", "He plays football.", ("He does homework.", "He watches TV.", "He goes to bed."), "文中说“At 4:15 in the afternoon, he plays football”。"),
            ("tf", "根据短文判断：John gets up at 7:00 every morning.", False, "John 每天早上 6:30 起床，不是 7:00。"),
        ),
    ),
    (
        4, "advanced",
        "Welcome to Uncle Wang's farm! The tomatoes are red and juicy. The carrots are orange. Look at those cows—they are black and white. How many horses? Twelve!",
        (
            ("choice", "What colour are the cows?", "Black and white.", ("Brown and white.", "Yellow and black.", "All white."), "文中提到“they are black and white”。"),
            ("choice", "How many horses are there on the farm?", "Twelve.", ("Ten.", "Eleven.", "Twenty."), "最后一句回答“Twelve!”。"),
            ("tf", "根据短文判断：The tomatoes on the farm are green.", False, "文中描述西红柿是红润多汁的（red and juicy）。"),
        ),
    ),
    (
        4, "advanced",
        "In our class, we have six lessons every day. My favourite subject is science because we can do fun experiments. Our science teacher, Mr Zhang, is very humorous.",
        (
            ("choice", "How many lessons do they have every day?", "Six.", ("Four.", "Five.", "Seven."), "第一句说“we have six lessons every day”。"),
            ("choice", "Why does the writer like science best?", "Because they can do fun experiments.", ("Because there is no homework.", "Because it is easy.", "Because it is in the morning."), "文中提到“because we can do fun experiments”。"),
            ("tf", "根据短文判断：Mr Zhang is the writer's science teacher.", True, "最后一句提到“Our science teacher, Mr Zhang”。"),
        ),
    ),
    (
        4, "advanced",
        "Today is cold and snowy in Harbin. People wear thick coats, gloves and scarves. Children are very happy because they can make snowmen outside.",
        (
            ("choice", "How is the weather in Harbin today?", "Cold and snowy.", ("Warm and rainy.", "Hot and sunny.", "Cool and windy."), "第一句指出“Today is cold and snowy in Harbin.”。"),
            ("choice", "Why are children very happy?", "Because they can make snowmen outside.", ("Because they stay in bed.", "Because they eat ice cream.", "Because they go swimming."), "最后一句说“because they can make snowmen outside”。"),
            ("tf", "根据短文判断：People wear thin T-shirts in Harbin today.", False, "天冷下雪，人们穿厚外套（thick coats）、戴手套和围巾。"),
        ),
    ),

    # --- 5 年级 ---
    (
        5, "basic",
        "My favourite festival is the Mid-Autumn Festival. It is usually in September or October. My family gets together, eats mooncakes and watches the bright full moon.",
        (
            ("choice", "When is the Mid-Autumn Festival usually?", "In September or October.", ("In January or February.", "In May or June.", "In December."), "文中提到“usually in September or October”。"),
            ("choice", "What special food do people eat at this festival?", "Mooncakes.", ("Dumplings.", "Zongzi.", "Noodles."), "文中明确说“eats mooncakes”。"),
            ("tf", "根据短文判断：The family gets together at the Mid-Autumn Festival.", True, "文中提到“My family gets together”。"),
        ),
    ),
    (
        5, "basic",
        "Oliver has a robot named Robin. Robin is short but strong. He is very helpful at home. He can speak Chinese and English, and he can cook delicious food.",
        (
            ("choice", "What is Robin like?", "Short but strong.", ("Tall and thin.", "Quiet and shy.", "Old and slow."), "文中描写“Robin is short but strong.”。"),
            ("choice", "What languages can Robin speak?", "Chinese and English.", ("French and English.", "Chinese only.", "Japanese and Chinese."), "文中说“He can speak Chinese and English”。"),
            ("tf", "根据短文判断：Robin cannot cook food.", False, "文中最后说“he can cook delicious food”。"),
        ),
    ),
    (
        5, "basic",
        "There is a small village near the green mountains. In front of the village, there is a clean river with a wooden bridge over it. Many ducks swim in the river.",
        (
            ("choice", "Where is the village?", "Near the green mountains.", ("In a big city.", "Beside the sea.", "On the top of a hill."), "第一句说明“near the green mountains”。"),
            ("choice", "What is over the river?", "A wooden bridge.", ("A tall building.", "A busy road.", "A big boat."), "文中说“with a wooden bridge over it”。"),
            ("tf", "根据短文判断：The river in front of the village is dirty.", False, "文中形容河水是清澈的（a clean river）。"),
        ),
    ),
    (
        5, "advanced",
        "Sarah's birthday is on August 12th. Last Saturday she had a party at home. Her friends sang the birthday song and gave her a storybook. Everyone had a great time.",
        (
            ("choice", "When is Sarah's birthday?", "On August 12th.", ("On October 12th.", "On August 20th.", "On July 12th."), "第一句明确写明“on August 12th”。"),
            ("choice", "What gift did Sarah's friends give her?", "A storybook.", ("A schoolbag.", "A pet cat.", "A birthday cake."), "文中提到“gave her a storybook”。"),
            ("tf", "根据短文判断：Sarah's friends sang the birthday song at her party.", True, "短文第三句写明“Her friends sang the birthday song”。"),
        ),
    ),
    (
        5, "advanced",
        "In our school, students have art class on Wednesdays and PE class on Fridays. Tim likes Fridays best because he loves running and playing basketball with his team.",
        (
            ("choice", "When do students have art class?", "On Wednesdays.", ("On Mondays.", "On Tuesdays.", "On Fridays."), "第一句说“have art class on Wednesdays”。"),
            ("choice", "Why does Tim like Fridays best?", "Because he has PE class and loves sports.", ("Because there is no school.", "Because he likes painting.", "Because he likes music."), "周五有体育课，Tim 热爱跑步和打篮球。"),
            ("tf", "根据短文判断：Students have art class on Wednesdays.", True, "短文第一句写明“students have art class on Wednesdays”。"),
        ),
    ),
    (
        5, "advanced",
        "It is 10:00 a.m. in the nature park. Some children are taking photos of flowers. Two girls are feeding the fish by the lake, and an old man is doing kung fu under a tree.",
        (
            ("choice", "What are the two girls doing?", "Feeding the fish.", ("Taking photos.", "Doing kung fu.", "Flying kites."), "文中指出“Two girls are feeding the fish by the lake”。"),
            ("choice", "Where is the old man doing kung fu?", "Under a tree.", ("By the river.", "On the bridge.", "In a boat."), "最后提到“doing kung fu under a tree”。"),
            ("tf", "根据短文判断：The children are sleeping in the park.", False, "孩子们正在给花拍照（taking photos of flowers）。"),
        ),
    ),

    # --- 6 年级 ---
    (
        6, "basic",
        "Last summer holiday, Jack went to Hangzhou with his parents by high-speed train. They visited the West Lake, took many photos and bought some green tea for Grandpa.",
        (
            ("choice", "How did Jack go to Hangzhou?", "By high-speed train.", ("By plane.", "By car.", "By ship."), "第一句说“by high-speed train”。"),
            ("choice", "What did they buy for Grandpa?", "Green tea.", ("Silk scarves.", "Postcards.", "Books."), "第二句说“bought some green tea for Grandpa”。"),
            ("tf", "根据短文判断：Jack's family visited the West Lake in Hangzhou.", True, "短文第二句提到“They visited the West Lake”。"),
        ),
    ),
    (
        6, "basic",
        "Peter wants to be a pilot when he grows up. He exercises every day to stay strong and studies science hard. Next weekend, he is going to visit an aviation museum.",
        (
            ("choice", "What does Peter want to be in the future?", "A pilot.", ("A doctor.", "A coach.", "A writer."), "第一句写着“Peter wants to be a pilot”。"),
            ("choice", "What is Peter going to do next weekend?", "Visit an aviation museum.", ("Go fishing.", "Have a picnic.", "Play computer games."), "最后一句说“he is going to visit an aviation museum”。"),
            ("tf", "根据短文判断：Peter never does exercise.", False, "文中说他每天锻炼（exercises every day）。"),
        ),
    ),
    (
        6, "basic",
        "To go to the city bookstore from our school, walk straight along Zhongshan Road for five minutes, then turn left at the crossing. You will see it on your right, next to the cinema.",
        (
            ("choice", "How long should you walk straight along Zhongshan Road?", "Five minutes.", ("Two minutes.", "Ten minutes.", "Fifteen minutes."), "文中指示“for five minutes”。"),
            ("choice", "What is next to the city bookstore?", "The cinema.", ("The hospital.", "The post office.", "The park."), "最后说“next to the cinema”。"),
            ("tf", "根据短文判断：It takes five minutes to walk straight along Zhongshan Road.", True, "短文写明“walk straight along Zhongshan Road for five minutes”。"),
        ),
    ),
    (
        6, "advanced",
        "Five years ago, our town had only narrow roads and small houses. Now there are wide streets, green parks and a modern subway line. People's life is much more convenient than before.",
        (
            ("choice", "What was the town like five years ago?", "It had narrow roads and small houses.", ("It had a modern subway.", "It had wide streets.", "It had many tall malls."), "第一句说明五年前只有窄路和小房子。"),
            ("choice", "What makes people's life more convenient now?", "Wide streets and a modern subway line.", ("Small houses.", "Narrow roads.", "Fewer buses."), "第二句提到现在有宽阔街道、公园和现代地铁。"),
            ("tf", "根据短文判断：The town has not changed at all in five years.", False, "小镇五年来发生了巨大的积极变化。"),
        ),
    ),
    (
        6, "advanced",
        "Last Sunday it rained heavily, so Lily stayed at home. She cleaned her bedroom in the morning, helped her mother cook lunch, and read a book about space in the afternoon.",
        (
            ("choice", "Why did Lily stay at home last Sunday?", "Because it rained heavily.", ("Because she was ill.", "Because she had a test.", "Because she felt tired."), "第一句指出“Last Sunday it rained heavily, so Lily stayed at home.”。"),
            ("choice", "What was Lily's book about?", "Space.", ("Animals.", "History.", "Music."), "最后提到“a book about space”。"),
            ("tf", "根据短文判断：Lily helped her mother cook lunch.", True, "文中提到“helped her mother cook lunch”。"),
        ),
    ),
    (
        6, "advanced",
        "Going to school by bike is good exercise and helps keep the air clean. Remember to wear a helmet, obey the traffic lights, and never ride too fast on busy streets.",
        (
            ("choice", "Which is an advantage of riding a bike to school?", "It is good exercise and keeps the air clean.", ("It is faster than a plane.", "You don't need traffic lights.", "It makes the air dirty."), "第一句说骑车既是锻炼又环保。"),
            ("choice", "What safety rule is mentioned in the passage?", "Wear a helmet and obey traffic lights.", ("Ride as fast as you can.", "Ride without hands.", "Ignore red lights."), "第二句提醒戴头盔、遵守红绿灯、不要骑太快。"),
            ("tf", "根据短文判断：It is safe to ride very fast on busy streets.", False, "文中明确提醒“never ride too fast on busy streets”。"),
        ),
    ),
)


# ---------------------------------------------------------------------------
# 4. 题池构建（按 grade × difficulty 保证 ≥ 65 道互异题目）
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class _VocabSpec:
    choice_category: str
    blank_category: str = "词汇拼写"
    blank_prompt_tmpl: str = "根据中文“{zh}”与字母线索（{mask}），拼写出完整的英文单词：____"
    basic_en_expl_tmpl: str = "“{word}”意思是“{zh}”（{theme}类词汇）。"
    blank_expl_tmpl: str = "“{zh}”（{theme}类词汇）的英文单词拼写是 {word}。"
    basic_filter: Callable[[int, str], bool] | None = None
    adv_tf_filter: Callable[[int], bool] | None = None


def _build_vocab_questions(
    grade: int,
    difficulty: str,
    vocab_items: list[tuple[int, str, str, str, str]],
    all_words: list[str],
    all_zh: list[str],
    spec: _VocabSpec,
    rng: random.Random,
) -> list[dict]:
    """Build vocabulary single-choice, spelling blank, and true/false questions."""
    pool: list[dict] = []
    tf_idx = 0
    for item_g, theme, word, zh, mask in vocab_items:
        excluded_zh = _excluded_synonyms(zh, _SYNONYM_ZH_GROUPS)
        excluded_en = _excluded_synonyms(word, _SYNONYM_WORD_GROUPS)

        if difficulty == "basic":
            if spec.basic_filter is not None and not spec.basic_filter(item_g, theme):
                continue
            d_zh = [z for z in all_zh if z not in excluded_zh]
            pool.append(
                _make_choice(
                    grade,
                    spec.choice_category,
                    difficulty,
                    f"英文单词 “{word}” 的中文意思是（ ）。",
                    zh,
                    d_zh,
                    spec.basic_en_expl_tmpl.format(theme=theme, word=word, zh=zh),
                    rng,
                )
            )
            d_en = [w for w in all_words if w not in excluded_en]
            pool.append(
                _make_choice(
                    grade,
                    spec.choice_category,
                    difficulty,
                    f"中文“{zh}”对应的英文单词是（ ）。",
                    word,
                    d_en,
                    f"“{zh}”（{theme}类词汇）对应的英文是 “{word}”。",
                    rng,
                )
            )
            continue

        pool.append(
            _make_blank(
                grade,
                spec.blank_category,
                difficulty,
                spec.blank_prompt_tmpl.format(zh=zh, mask=mask),
                word,
                spec.blank_expl_tmpl.format(theme=theme, word=word, zh=zh),
                rng,
            )
        )
        if spec.adv_tf_filter is None or spec.adv_tf_filter(item_g):
            is_true = tf_idx % 2 == 0
            tf_idx += 1
            if is_true:
                pool.append(
                    _make_tf(
                        grade,
                        spec.choice_category,
                        difficulty,
                        f"判断正误：英文单词 “{word}” 的中文意思是“{zh}”。",
                        True,
                        f"正确。“{word}”（{theme}类词汇）的意思正是“{zh}”。",
                        rng,
                    )
                )
            else:
                wrong_zh = rng.choice([z for z in all_zh if z not in excluded_zh])
                pool.append(
                    _make_tf(
                        grade,
                        spec.choice_category,
                        difficulty,
                        f"判断正误：英文单词 “{word}” 的中文意思是“{wrong_zh}”。",
                        False,
                        f"错误。“{word}”（{theme}类词汇）的意思是“{zh}”，不是“{wrong_zh}”。",
                        rng,
                    )
                )
    return pool


def _build_leveled_choices(
    grade: int,
    difficulty: str,
    rows: Iterable[tuple[str, str, str, str, Iterable[str], str]],
    rng: random.Random,
) -> list[dict]:
    """Build single-choice questions whose prompt varies by difficulty."""
    return [
        _make_choice(
            grade,
            category,
            difficulty,
            basic_prompt if difficulty == "basic" else adv_prompt,
            answer,
            distractors,
            explanation,
            rng,
        )
        for category, basic_prompt, adv_prompt, answer, distractors, explanation in rows
    ]


def _build_alphabet_questions(grade: int, difficulty: str, rng: random.Random) -> list[dict]:
    pool: list[dict] = []
    for idx, upper in enumerate(_ALPHABET):
        lower = upper.lower()
        conf_lowers = _CONFUSABLE_LETTER_GROUPS.get(lower)
        dist_lower = (
            list(conf_lowers)
            if conf_lowers
            else [c.lower() for c in _ALPHABET if c != upper]
        )

        if difficulty == "basic":
            pool.append(
                _make_choice(
                    grade,
                    "字母大小写",
                    difficulty,
                    f"大写字母 “{upper}” 对应的小写字母是（ ）。",
                    lower,
                    dist_lower,
                    f"字母 “{upper}” 的小写形式是 “{lower}”。",
                    rng,
                )
            )
            pool.append(
                _make_choice(
                    grade,
                    "字母大小写",
                    difficulty,
                    f"小写字母 “{lower}” 对应的大写字母是（ ）。",
                    upper,
                    [c.upper() for c in dist_lower],
                    f"字母 “{lower}” 的大写形式是 “{upper}”。",
                    rng,
                )
            )
            continue

        pos = _ALPHABET.index(upper)
        if pos < len(_ALPHABET) - 1:
            nxt = _ALPHABET[pos + 1]
            pool.append(
                _make_choice(
                    grade,
                    "字母大小写",
                    difficulty,
                    f"按 26 个英文字母表顺序，排在字母 {upper} 后面的字母是（ ）。",
                    nxt,
                    [c for c in _ALPHABET if c != nxt],
                    f"字母表顺序为 … {upper}, {nxt} …。",
                    rng,
                )
            )
        pool.append(
            _make_choice(
                grade,
                "字母大小写",
                difficulty,
                f"下列字母“{upper}”的大小写配对完全正确的一项是（ ）。",
                f"{upper}{lower}",
                [f"{upper}{d_low}" for d_low in dist_lower[:3]],
                f"大写 “{upper}” 对应小写 “{lower}”，配对为 “{upper}{lower}”。",
                rng,
            )
        )
        is_true = idx % 2 == 0
        tested_low = lower if is_true else dist_lower[0]
        tf_expl = (
            f"正确。大写字母 “{upper}” 对应的小写字母是 “{lower}”。"
            if is_true
            else f"错误。大写字母 “{upper}” 对应的小写字母是 “{lower}”，不是 “{tested_low}”。"
        )
        pool.append(
            _make_tf(
                grade,
                "字母大小写",
                difficulty,
                f"判断正误：大写字母 “{upper}” 对应的小写字母是 “{tested_low}”。",
                is_true,
                tf_expl,
                rng,
            )
        )
    return pool


def _build_early_vocab_questions(grade: int, difficulty: str, rng: random.Random) -> list[dict]:
    vocab_items = [v for v in _EARLY_VOCAB if v[0] <= grade]
    all_words = [v[2] for v in _EARLY_VOCAB]
    all_zh = [v[3] for v in _EARLY_VOCAB]

    spec = _VocabSpec(
        choice_category="基础词汇",
        blank_category="词汇拼写",
        blank_prompt_tmpl="根据中文“{zh}”和拼写提示（{mask}），写出完整的英文单词：____",
        basic_en_expl_tmpl="“{word}”属于“{theme}”类单词，意思是“{zh}”。",
        blank_expl_tmpl="“{zh}”（{theme}类词汇）的英文单词拼写为 {word}。",
        basic_filter=lambda item_g, theme: item_g == grade or theme in ("颜色", "动物", "数字"),
        adv_tf_filter=lambda item_g: item_g == grade,
    )
    pool = _build_vocab_questions(
        grade, difficulty, vocab_items, all_words, all_zh, spec, rng
    )

    if difficulty == "advanced":
        by_theme: dict[str, list[tuple[int, str, str, str, str]]] = {}
        for item in vocab_items:
            by_theme.setdefault(item[1], []).append(item)
        theme_names = list(by_theme.keys())
        for theme_name, items in by_theme.items():
            if len(items) < 3:
                continue
            other_themes = [t for t in theme_names if t != theme_name]
            same_words = [x[2] for x in items[:3]]
            for other_t in other_themes[:2]:
                odd = by_theme[other_t][0][2]
                four_words = [odd, *same_words]
                rng.shuffle(four_words)
                pool.append(
                    _make_choice(
                        grade,
                        "基础词汇",
                        difficulty,
                        f"下列四个英文单词中，与其他三个不同类的是哪一项？（{' / '.join(four_words)}）",
                        odd,
                        same_words,
                        f"{', '.join(same_words)} 都属于“{theme_name}”类，而 “{odd}” 属于“{other_t}”类。",
                        rng,
                    )
                )
    return pool


def _build_early_dialogue_questions(grade: int, difficulty: str, rng: random.Random) -> list[dict]:
    dlg_items = [d for d in _EARLY_DIALOGUES if d[0] <= grade]
    rows = [
        ("日常交际", p_dlg, f"情景交际：{p_dlg}", ans_dlg, dist_dlg, expl_dlg)
        for _, p_dlg, ans_dlg, dist_dlg, expl_dlg, _, _ in dlg_items
    ]
    pool = _build_leveled_choices(grade, difficulty, rows, rng)
    if difficulty == "advanced":
        for idx, (_, _, _, _, expl_dlg, tf_true, tf_false) in enumerate(dlg_items):
            is_true = idx % 2 == 0
            stmt = tf_true if is_true else tf_false
            prefix = "正确。" if is_true else "错误。"
            pool.append(
                _make_tf(
                    grade,
                    "日常交际",
                    difficulty,
                    f"判断正误：{stmt}",
                    is_true,
                    f"{prefix}{expl_dlg}",
                    rng,
                )
            )
    return pool


_EXTRA_ENGLISH_GENERATORS = tuple(build_english_extra_generators().values())


def _build_grade_1_2_pool(grade: int, difficulty: str, rng: random.Random) -> list[dict]:
    pool: list[dict] = []
    pool.extend(_build_alphabet_questions(grade, difficulty, rng))
    pool.extend(_build_early_vocab_questions(grade, difficulty, rng))
    pool.extend(_build_early_dialogue_questions(grade, difficulty, rng))
    for builder in _EXTRA_ENGLISH_GENERATORS:
        pool.extend(builder(grade, difficulty, rng))
    return pool


def _build_upper_vocab_questions(grade: int, difficulty: str, rng: random.Random) -> list[dict]:
    vocab_items = [v for v in _UPPER_VOCAB if v[0] == grade]
    all_words = [v[2] for v in _UPPER_VOCAB if v[0] <= grade]
    all_zh = [v[3] for v in _UPPER_VOCAB if v[0] <= grade]
    return _build_vocab_questions(
        grade,
        difficulty,
        vocab_items,
        all_words,
        all_zh,
        _VocabSpec(choice_category="核心词汇"),
        rng,
    )


def _build_article_questions(grade: int, difficulty: str, rng: random.Random) -> list[dict]:
    pool: list[dict] = []
    for _, phrase, art, sent_tmpl, expl in (a for a in _ARTICLE_ITEMS if a[0] <= grade):
        if difficulty == "basic":
            pool.append(
                _make_blank(
                    grade,
                    "冠词用法",
                    difficulty,
                    f"请用不定冠词 a 或 an 填空：{sent_tmpl}",
                    art,
                    expl,
                    rng,
                )
            )
        else:
            wrong_art = "a" if art == "an" else "an"
            blank_sent = sent_tmpl.replace(f"____ {phrase}", "____")
            pool.append(
                _make_choice(
                    grade,
                    "冠词用法",
                    difficulty,
                    f"选择恰当的词组补全句子：{blank_sent}",
                    f"{art} {phrase}",
                    [f"{wrong_art} {phrase}", f"these {phrase}", f"those {phrase}"],
                    expl,
                    rng,
                )
            )
    return pool


def _build_plural_questions(grade: int, difficulty: str, rng: random.Random) -> list[dict]:
    pool: list[dict] = []
    tf_idx = 0
    for item_g, sing, plur, wrong_pls, expl in (p for p in _PLURAL_ITEMS if p[0] <= grade):
        if difficulty == "basic":
            pool.append(
                _make_choice(
                    grade,
                    "名词单复数",
                    difficulty,
                    f"名词 “{sing}” 的复数形式是（ ）。",
                    plur,
                    wrong_pls,
                    expl,
                    rng,
                )
            )
        else:
            pool.append(
                _make_blank(
                    grade,
                    "名词单复数",
                    difficulty,
                    f"请写出英文名词 “{sing}” 的复数形式：____",
                    plur,
                    expl,
                    rng,
                )
            )
            if item_g >= grade - 1:
                is_true = tf_idx % 2 == 0
                tf_idx += 1
                tested_pl = plur if is_true else wrong_pls[0]
                tf_expl = f"正确。{expl}" if is_true else f"错误。{expl}"
                pool.append(
                    _make_tf(
                        grade,
                        "名词单复数",
                        difficulty,
                        f"判断正误：名词 “{sing}” 的复数形式是 “{tested_pl}”。",
                        is_true,
                        tf_expl,
                        rng,
                    )
                )
    return pool


def _build_grammar_and_dialogue_questions(
    grade: int, difficulty: str, rng: random.Random
) -> list[dict]:
    rows: list[tuple[str, str, str, str, Iterable[str], str]] = []
    rows.extend(
        ("代词用法", f"选择正确的代词填空：{sent}", f"语法选择：{sent}", ans, dists, expl)
        for _, sent, ans, dists, expl in (p for p in _PRONOUN_ITEMS if p[0] <= grade)
    )
    rows.extend(
        ("be动词", f"用适当的 be 动词填空：{sent}", f"选出最合适的 be 动词完成句子：{sent}", ans, dists, expl)
        for _, _, sent, ans, dists, expl in (b for b in _BE_VERB_ITEMS if b[0] <= grade <= b[1])
    )
    rows.extend(
        (
            "时态专项",
            f"选择正确的动词形式填空：{sent}",
            f"根据时间状语或语境提示选择正确答案：{sent}",
            ans,
            dists,
            f"【{t_label}】{expl}",
        )
        for _, _, t_label, sent, ans, dists, expl in (t for t in _TENSE_ITEMS if t[0] <= grade <= t[1])
    )
    rows.extend(
        ("介词与疑问词", f"选择正确的{kind}填空：{sent}", f"根据句意选择最恰当的{kind}：{sent}", ans, dists, expl)
        for _, _, kind, sent, ans, dists, expl in (x for x in _PREP_QWORD_ITEMS if x[0] <= grade <= x[1])
    )
    rows.extend(
        ("情景交际", p_dlg, f"口语交际：{p_dlg}", ans, dists, expl)
        for _, p_dlg, ans, dists, expl in (d for d in _UPPER_DIALOGUES if d[0] <= grade)
    )

    pool = _build_leveled_choices(grade, difficulty, rows, rng)
    if difficulty == "advanced":
        for min_g, f_desc, base, target, expl_vf in _VERB_FORM_BLANKS:
            if min_g <= grade:
                pool.append(
                    _make_blank(
                        grade,
                        "时态专项",
                        difficulty,
                        f"请写出动词 “{base}” 的{f_desc}：____",
                        target,
                        expl_vf,
                        rng,
                    )
                )
    return pool


def _build_reading_questions(grade: int, difficulty: str, rng: random.Random) -> list[dict]:
    pool: list[dict] = []
    passages = [r for r in _READING_PASSAGES if r[0] == grade and r[1] == difficulty]
    for _, _, passage, sub_qs in passages:
        for sub_q in sub_qs:
            if sub_q[0] == "choice":
                _, q_text, ans_r, dist_r, expl_r = sub_q
                pool.append(
                    _make_choice(
                        grade,
                        "阅读理解",
                        difficulty,
                        f"阅读短文回答问题：\n“{passage}”\n问题：{q_text}",
                        ans_r,
                        dist_r,
                        expl_r,
                        rng,
                    )
                )
            else:
                _, q_text, is_t_r, expl_r = sub_q
                pool.append(
                    _make_tf(
                        grade,
                        "阅读理解",
                        difficulty,
                        f"阅读短文判断正误：\n“{passage}”\n{q_text}",
                        is_t_r,
                        expl_r,
                        rng,
                    )
                )
    return pool


def _build_grade_3_6_pool(grade: int, difficulty: str, rng: random.Random) -> list[dict]:
    pool: list[dict] = []
    pool.extend(_build_upper_vocab_questions(grade, difficulty, rng))
    pool.extend(_build_article_questions(grade, difficulty, rng))
    pool.extend(_build_plural_questions(grade, difficulty, rng))
    pool.extend(_build_grammar_and_dialogue_questions(grade, difficulty, rng))
    pool.extend(_build_reading_questions(grade, difficulty, rng))
    for builder in _EXTRA_ENGLISH_GENERATORS:
        pool.extend(builder(grade, difficulty, rng))
    return pool


def generate_english(
    grade: int,
    difficulty: str = "basic",
    count: int = 10,
    rng: random.Random | None = None,
) -> list[dict]:
    """Generate `count` unique English questions for `grade` (1..6)."""
    validate_generator_args(grade, difficulty, count, max_count=_MAX_GENERATE_COUNT)
    local_rng = rng if rng is not None else random.Random()
    pool = (
        _build_grade_1_2_pool(grade, difficulty, local_rng)
        if grade <= 2
        else _build_grade_3_6_pool(grade, difficulty, local_rng)
    )
    return _common_sample_balanced(
        pool,
        count,
        local_rng,
        subject_label="English questions",
        id_prefix=_ID_PREFIX,
    )
