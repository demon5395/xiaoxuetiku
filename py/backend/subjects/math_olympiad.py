"""Parameterized math olympiad question generator for grades 1-6."""

from __future__ import annotations

from decimal import Decimal
import math
import random
from typing import Callable

from backend.models import build_unique_options, make_question

_MAX_GENERATE_COUNT = 60

OLYMPIAD_TOPICS: dict[int, list[str]] = {
    1: ["找规律填数", "排队问题", "移多补少"],
    2: ["图形等量代换", "倒推还原问题", "锯木头与敲钟间隔问题"],
    3: ["和差问题", "和倍与差倍问题", "植树问题", "周期余数问题"],
    4: ["鸡兔同笼", "盈亏问题", "等差数列", "容斥原理"],
    5: ["相遇与追及问题", "火车过桥与流水行船", "整除特征判断", "牛吃草基础问题"],
    6: ["工程问题", "浓度与利润率问题", "抽屉原理", "比例行程综合"],
}

_NAMES: tuple[str, ...] = (
    "小明",
    "小红",
    "小刚",
    "小芳",
    "小华",
    "小亮",
    "小丽",
    "乐乐",
    "朵朵",
    "天天",
)

_ITEMS: tuple[tuple[str, str], ...] = (
    ("个", "苹果"),
    ("颗", "糖果"),
    ("张", "贴纸"),
    ("本", "故事书"),
    ("支", "铅笔"),
    ("朵", "小红花"),
    ("块", "积木"),
)

_BOXED_FOOD_ITEMS: tuple[tuple[str, str], ...] = (
    ("颗", "糖果"),
    ("块", "饼干"),
    ("块", "巧克力"),
    ("个", "小面包"),
)

_COPRIME_PAIRS: tuple[tuple[int, int], ...] = (
    (3, 2),
    (4, 3),
    (5, 2),
    (5, 3),
    (5, 4),
    (6, 5),
    (7, 4),
    (7, 5),
)

_GeneratorFn = Callable[[random.Random], dict]


def _is_valid_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _next_id(grade: int, rng: random.Random) -> str:
    return f"math-g{grade}-oly-{rng.getrandbits(32):08x}"


def _fmt_dec(val: Decimal) -> str:
    """Format a Decimal cleanly without scientific notation or trailing zeros."""
    text = format(val, "f")
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return "0" if text in ("-0", "") else text


def _pick_two_names(rng: random.Random) -> tuple[str, str]:
    n1, n2 = rng.sample(_NAMES, 2)
    return n1, n2


def _int_distractors(
    ans: int,
    rng: random.Random,
    *,
    min_val: int = 1,
    max_distractor: int | None = None,
    offsets: tuple[int, ...] = (1, -1, 2, -2, 3, -3, 4, 5, 6, 8, 10, -5, -10),
) -> list[str]:
    def _in_bounds(val: int) -> bool:
        if val < min_val:
            return False
        if max_distractor is not None and val > max_distractor:
            return False
        return True

    pool = [ans + d for d in offsets if _in_bounds(ans + d) and ans + d != ans]
    if len(pool) < 6:
        step = 1
        while len(pool) < 8:
            for cand in (ans + step, ans - step):
                if _in_bounds(cand) and cand != ans and cand not in pool:
                    pool.append(cand)
                    if len(pool) >= 8:
                        break
            step += 1
            if (
                max_distractor is not None
                and ans + step > max_distractor
                and ans - step < min_val
            ):
                break
    rng.shuffle(pool)
    return [str(v) for v in pool]


def _make_sc(
    rng: random.Random,
    grade: int,
    category: str,
    prompt: str,
    correct: str,
    candidates: list[str],
    explanation: str,
) -> dict:
    options = build_unique_options(correct, candidates)
    rng.shuffle(options)
    return make_question(
        qid=_next_id(grade, rng),
        grade=grade,
        subject="math",
        category=category,
        difficulty="olympiad",
        question_type="single_choice",
        prompt=prompt,
        options=options,
        answer=correct,
        explanation=explanation,
    )


def _make_fb(
    rng: random.Random,
    grade: int,
    category: str,
    prompt: str,
    answer: str,
    explanation: str,
    *,
    acceptable_answers: list[str] | None = None,
) -> dict:
    return make_question(
        qid=_next_id(grade, rng),
        grade=grade,
        subject="math",
        category=category,
        difficulty="olympiad",
        question_type="fill_blank",
        prompt=prompt,
        options=[],
        answer=answer,
        acceptable_answers=acceptable_answers,
        explanation=explanation,
    )


def _make_num_question(
    rng: random.Random,
    grade: int,
    category: str,
    prompt: str,
    ans: int,
    explanation: str,
    *,
    min_distractor: int = 1,
    max_distractor: int | None = None,
    offsets: tuple[int, ...] = (1, -1, 2, -2, 3, -3, 4, 5, 6, 8, 10, -5, -10),
    acceptable_answers: list[str] | None = None,
) -> dict:
    ans_str = str(ans)
    if rng.random() < 0.6:
        distractors = _int_distractors(
            ans,
            rng,
            min_val=min_distractor,
            max_distractor=max_distractor,
            offsets=offsets,
        )
        return _make_sc(rng, grade, category, prompt, ans_str, distractors, explanation)
    return _make_fb(
        rng,
        grade,
        category,
        prompt,
        ans_str,
        explanation,
        acceptable_answers=acceptable_answers,
    )


# ---------------------------------------------------------------------------
# Grade 1 olympiad generators
# ---------------------------------------------------------------------------


def _g1_pattern(rng: random.Random) -> dict:
    mode = rng.choice(("arith", "inc_diff", "skip", "fib"))
    if mode == "arith":
        a0 = rng.randint(2, 24)
        d = rng.randint(2, 9)
        is_desc = rng.random() < 0.35 and a0 + 5 * d <= 90
        if is_desc:
            seq = [a0 + (5 - i) * d for i in range(6)]
            ans = seq[-1]
            shown = "，".join(str(x) for x in seq[:-1])
            prompt = f"找规律填数：{shown}，（ ）。"
            expl = f"观察相邻两数：前一个数减 {d} 得到后一个数，{seq[-2]} - {d} = {ans}。"
        else:
            seq = [a0 + i * d for i in range(6)]
            ans = seq[-1]
            shown = "，".join(str(x) for x in seq[:-1])
            prompt = f"找规律填数：{shown}，（ ）。"
            expl = f"观察相邻两数：后一个数比前一个数多 {d}，所以 {seq[-2]} + {d} = {ans}。"
    elif mode == "inc_diff":
        a0 = rng.randint(1, 15)
        step_base = rng.randint(1, 3)
        seq = [a0]
        diffs = [step_base * i for i in range(1, 6)]
        for diff in diffs:
            seq.append(seq[-1] + diff)
        ans = seq[-1]
        shown = "，".join(str(x) for x in seq[:-1])
        prompt = f"找规律填数：{shown}，（ ）。"
        expl = (
            f"相邻两数的差依次是 {'、'.join(str(x) for x in diffs[:-1])}，"
            f"每次增加 {step_base}，下一个差是 {diffs[-1]}，{seq[-2]} + {diffs[-1]} = {ans}。"
        )
    elif mode == "skip":
        a0, b0 = rng.randint(2, 16), rng.randint(3, 18)
        da, db = rng.randint(2, 7), rng.randint(2, 7)
        if da == db:
            db += 1
        seq = [a0, b0, a0 + da, b0 + db, a0 + 2 * da, b0 + 2 * db]
        ans = a0 + 3 * da
        shown = "，".join(str(x) for x in seq)
        prompt = f"找规律填数：{shown}，（ ）。"
        expl = f"隔着看规律：第 1、3、5、7 项依次加 {da}，所以第 7 项是 {seq[4]} + {da} = {ans}。"
    else:
        a, b = rng.randint(1, 7), rng.randint(2, 9)
        seq = [a, b, a + b, a + 2 * b, 2 * a + 3 * b, 3 * a + 5 * b]
        ans = seq[-1]
        shown = "，".join(str(x) for x in seq[:-1])
        prompt = f"找规律填数：{shown}，（ ）。"
        expl = (
            f"从第 3 个数起，每个数等于前两个数的和：{a} + {b} = {seq[2]}，"
            f"{b} + {seq[2]} = {seq[3]}，{seq[2]} + {seq[3]} = {seq[4]}，"
            f"所以括号里是 {seq[3]} + {seq[4]} = {ans}。"
        )

    return _make_num_question(rng, 1, "找规律填数", prompt, ans, expl)


def _g1_queue(rng: random.Random) -> dict:
    mode = rng.choice(("front_back", "before_after", "between", "reverse_rank"))
    n1, n2 = _pick_two_names(rng)
    scene = rng.choice(("排队买电影票", "排队做早操", "排队领图书", "排队坐滑梯"))

    if mode == "front_back":
        a, b = rng.randint(3, 18), rng.randint(3, 18)
        ans = a + b - 1
        prompt = f"小朋友们{scene}，从前往后数{n1}排第 {a}，从后往前数{n1}排第 {b}，这一排一共有（ ）人。"
        expl = f"{n1}被前后各数了一次，要减去重复的 1 次：{a} + {b} - 1 = {ans}（人）。"
    elif mode == "before_after":
        a, b = rng.randint(3, 19), rng.randint(3, 19)
        ans = a + b + 1
        prompt = f"小朋友们{scene}，{n1}前面有 {a} 人，后面有 {b} 人，这一排一共有（ ）人。"
        expl = f"总人数等于前面的人数加上后面的人数，再加上{n1}自己：{a} + {b} + 1 = {ans}（人）。"
    elif mode == "between":
        a = rng.randint(2, 12)
        gap = rng.randint(2, 12)
        b = a + gap
        ans = gap - 1
        prompt = (
            f"同学们{scene}，从前往后数，{n1}排第 {a}，{n2}排第 {b}，"
            f"{n1}和{n2}之间有（ ）人。"
        )
        expl = f"第 {a} 到第 {b} 之间的人数不包含两人本身，所以有 {b} - {a} - 1 = {ans}（人）。"
    else:
        total = rng.randint(14, 36)
        a = rng.randint(3, total - 3)
        ans = total - a + 1
        prompt = (
            f"一共有 {total} 个小朋友{scene}，从前往后数{n1}排第 {a}，"
            f"从后往前数{n1}排第（ ）。"
        )
        expl = f"总人数 {total} 减去{n1}前面的 {a - 1} 人（或用 {total} - {a} + 1），排第 {ans}。"

    return _make_num_question(rng, 1, "排队问题", prompt, ans, expl)


def _g1_balance(rng: random.Random) -> dict:
    n1, n2 = _pick_two_names(rng)
    unit, item = rng.choice(_ITEMS)
    mode = rng.choice(("give_equal", "orig_diff", "find_less", "after_give"))

    if mode == "give_equal":
        k = rng.randint(2, 14)
        b = rng.randint(3, 24)
        a = b + 2 * k
        ans = k
        prompt = (
            f"{n1}有 {a} {unit}{item}，{n2}有 {b} {unit}{item}，"
            f"{n1}给{n2}（ ）{unit}后，两人的{item}就同样多了。"
        )
        expl = f"{n1}比{n2}多 {a} - {b} = {2 * k} {unit}，把多出的部分平分一半给{n2}：{2 * k} ÷ 2 = {k}（{unit}）。"
    elif mode == "orig_diff":
        k = rng.randint(2, 14)
        rem = rng.randint(0, 7)
        ans = 2 * k + rem
        if rem == 0:
            prompt = f"{n1}给了{n2} {k} {unit}{item}后，两人的{item}就同样多了，原来{n1}比{n2}多（ ）{unit}。"
            expl = f"{n1}减少 {k} {unit}、{n2}增加 {k} {unit}后才相等，说明原来相差 {k} × 2 = {ans}（{unit}）。"
        else:
            prompt = (
                f"{n1}给了{n2} {k} {unit}{item}后，还比{n2}多 {rem} {unit}，"
                f"原来{n1}比{n2}多（ ）{unit}。"
            )
            expl = f"移动 {k} {unit}缩小了 {2 * k} {unit}的差距，还多 {rem} {unit}，所以原来多 {k} × 2 + {rem} = {ans}（{unit}）。"
    elif mode == "find_less":
        k = rng.randint(2, 12)
        b = rng.randint(3, 22)
        a = b + 2 * k
        ans = b
        prompt = (
            f"{n1}有 {a} {unit}{item}，如果{n1}给{n2} {k} {unit}，两人的{item}就一样多，"
            f"原来{n2}有（ ）{unit}{item}。"
        )
        expl = f"两人一样多时各有 {a} - {k} = {a - k} {unit}，减去{n1}给的 {k} {unit}，{n2}原有 {a - k} - {k} = {ans}（{unit}）。"
    else:
        k = rng.randint(2, 9)
        rem = rng.randint(1, 10)
        b = rng.randint(4, 20)
        a = b + 2 * k + rem
        ans = rem
        prompt = (
            f"{n1}有 {a} {unit}{item}，{n2}有 {b} {unit}{item}，"
            f"{n1}给{n2} {k} {unit}后，{n1}比{n2}还多（ ）{unit}。"
        )
        expl = f"{n1}剩下 {a - k} {unit}，{n2}变成 {b + k} {unit}，相差 ({a - k}) - ({b + k}) = {ans}（{unit}）。"

    return _make_num_question(rng, 1, "移多补少", prompt, ans, expl)


# ---------------------------------------------------------------------------
# Grade 2 olympiad generators
# ---------------------------------------------------------------------------


def _g2_shape_sub(rng: random.Random) -> dict:
    mode = rng.choice(("sum_diff", "double_add", "mult_sub", "chain"))
    if mode == "sum_diff":
        b = rng.randint(3, 18)
        diff = rng.randint(2, 16)
        a = b + diff
        total = a + b
        ask_a = rng.random() < 0.5
        ans = a if ask_a else b
        target = "△" if ask_a else "○"
        prompt = f"已知 △ + ○ = {total}，△ - ○ = {diff}，那么 {target} = （ ）。"
        expl = (
            f"两式相加得 2 × △ = {total + diff}，所以 △ = {a}；"
            f"再由 △ + ○ = {total} 得 ○ = {total} - {a} = {b}。"
        )
    elif mode == "double_add":
        a = rng.randint(3, 18)
        b = rng.randint(3, 18)
        if a == b:
            b += 2
        s1 = a + b
        s2 = 2 * a + b
        ask_a = rng.random() < 0.5
        ans = a if ask_a else b
        target = "△" if ask_a else "□"
        prompt = f"已知 △ + □ = {s1}，△ + △ + □ = {s2}，那么 {target} = （ ）。"
        expl = f"把 △ + □ = {s1} 代入第二式，得 △ + {s1} = {s2}，所以 △ = {a}，□ = {s1} - {a} = {b}。"
    elif mode == "mult_sub":
        b = rng.randint(3, 15)
        k = rng.randint(2, 4)
        a = k * b
        total = a + b
        ask_a = rng.random() < 0.5
        ans = a if ask_a else b
        target = "☆" if ask_a else "○"
        rhs = " + ".join(["○"] * k)
        prompt = f"已知 ☆ = {rhs}，且 ☆ + ○ = {total}，那么 {target} = （ ）。"
        expl = f"把 ☆ 换成 {k} 个 ○，共 {k + 1} 个 ○ 相加等于 {total}，所以 ○ = {b}，☆ = {k} × {b} = {a}。"
    else:
        a = rng.randint(2, 5)
        b = rng.randint(2, 6)
        c = rng.randint(2, 4)
        ans = c * a * b
        prompt = f"如果 1 个 △ 等于 {a} 个 ○，1 个 ○ 等于 {b} 个 □，那么 {c} 个 △ 等于（ ）个 □。"
        expl = f"1 个 △ = {a} 个 ○ = {a} × {b} = {a * b} 个 □，所以 {c} 个 △ = {c} × {a * b} = {ans} 个 □。"

    return _make_num_question(rng, 2, "图形等量代换", prompt, ans, expl)


def _g2_reverse(rng: random.Random) -> dict:
    mode = rng.choice(("ops_chain", "half_more", "half_less", "two_halves", "exchange"))
    name = rng.choice(_NAMES)
    unit, item = rng.choice(_ITEMS)

    if mode == "ops_chain":
        start = rng.randint(4, 24)
        m = rng.randint(2, 5)
        a = rng.randint(3, 18)
        b = rng.randint(2, start * m + a - 3)
        if a == b:
            b += 1
        end = start * m + a - b
        ans = start
        prompt = (
            f"一个数先乘 {m}，再加 {a}，最后减去 {b}，得到 {end}，这个数原来是（ ）。"
        )
        expl = (
            f"从结果倒推：先加回 {b} 得 {end + b}，再减去 {a} 得 {start * m}，"
            f"最后除以 {m} 得 {start}。"
        )
    elif mode == "half_more":
        rem = rng.randint(3, 18)
        k = rng.randint(1, 9)
        ans = 2 * (rem + k)
        prompt = (
            f"{name}有一批{item}，先送出一半又多 {k} {unit}，还剩 {rem} {unit}，"
            f"原来一共有（ ）{unit}{item}。"
        )
        expl = f"剩下 {rem} {unit}加上多送出的 {k} {unit}就是原来的一半：{rem} + {k} = {rem + k}（{unit}），原来有 {rem + k} × 2 = {ans}（{unit}）。"
    elif mode == "half_less":
        k = rng.randint(1, 7)
        half = rng.randint(k + 2, 20)
        rem = half + k
        ans = 2 * half
        prompt = (
            f"一捆彩带先用去总长的一半少 {k} 米，还剩下 {rem} 米，"
            f"这捆彩带原来长（ ）米。"
        )
        expl = f"因为少用去 {k} 米，剩下的 {rem} 米比一半多 {k} 米，一半是 {rem} - {k} = {half}（米），全长 {half} × 2 = {ans}（米）。"
    elif mode == "two_halves":
        food_unit, food_item = rng.choice(_BOXED_FOOD_ITEMS)
        rem = rng.randint(2, 16)
        ans = 4 * rem
        prompt = (
            f"妈妈买来一盒{food_item}，第一天吃了一半，第二天吃了剩下的一半，还剩 {rem} {food_unit}，"
            f"这盒{food_item}原来有（ ）{food_unit}。"
        )
        expl = (
            f"第二天吃之前有 {rem} × 2 = {2 * rem}（{food_unit}），"
            f"第一天吃之前原有 {2 * rem} × 2 = {ans}（{food_unit}）。"
        )
    else:
        n1, n2 = _pick_two_names(rng)
        c = rng.randint(12, 32)
        a = rng.randint(2, 10)
        b = rng.randint(2, 10)
        if a == b:
            b += 1
        ans = c - b + a
        prompt = (
            f"{n1}和{n2}各有若干{unit}{item}。{n1}先给{n2} {a} {unit}，{n2}再给{n1} {b} {unit}后，"
            f"两人各有 {c} {unit}。{n1}原来有（ ）{unit}{item}。"
        )
        expl = f"倒推回去：{n1}先把收到的 {b} {unit}还给{n2}，剩 {c - b} {unit}；再拿回给出的 {a} {unit}，原有 {c - b} + {a} = {ans}（{unit}）。"

    return _make_num_question(rng, 2, "倒推还原问题", prompt, ans, expl)


def _g2_intervals(rng: random.Random) -> dict:
    mode = rng.choice(("saw", "chime", "stairs", "rope"))
    name = rng.choice(_NAMES)

    if mode == "saw":
        n1 = rng.randint(3, 7)
        n2 = rng.randint(n1 + 2, 12)
        t = rng.randint(2, 8)
        if rng.random() < 0.45:
            ans = (n1 - 1) * t
            prompt = f"把一根木头锯成 {n1} 段，每锯一次需要 {t} 分钟，一共需要（ ）分钟。"
            expl = f"锯成 {n1} 段只需要锯 {n1} - 1 = {n1 - 1} 次，共 {n1 - 1} × {t} = {ans}（分钟）。"
        else:
            t1 = (n1 - 1) * t
            ans = (n2 - 1) * t
            prompt = (
                f"把一根木头锯成 {n1} 段需要 {t1} 分钟，照这样计算，锯成 {n2} 段需要（ ）分钟。"
            )
            expl = (
                f"锯成 {n1} 段要锯 {n1 - 1} 次，每次 {t1} ÷ {n1 - 1} = {t} 分钟；"
                f"锯成 {n2} 段要锯 {n2 - 1} 次，需要 {n2 - 1} × {t} = {ans}（分钟）。"
            )
    elif mode == "chime":
        h1 = rng.randint(3, 6)
        h2 = rng.randint(h1 + 2, 12)
        t = rng.randint(2, 5)
        t1 = (h1 - 1) * t
        ans = (h2 - 1) * t
        prompt = f"挂钟 {h1} 时敲 {h1} 下，共用去 {t1} 秒；那么 {h2} 时敲 {h2} 下，需要（ ）秒。"
        expl = (
            f"{h1} 下之间有 {h1 - 1} 个间隔，每个间隔 {t1} ÷ {h1 - 1} = {t} 秒；"
            f"{h2} 下之间有 {h2 - 1} 个间隔，用时 {h2 - 1} × {t} = {ans}（秒）。"
        )
    elif mode == "stairs":
        f1 = rng.randint(3, 5)
        f2 = rng.randint(f1 + 2, 10)
        t = rng.randint(8, 24)
        t1 = (f1 - 1) * t
        ans = (f2 - 1) * t
        prompt = (
            f"{name}从 1 楼走到 {f1} 楼用了 {t1} 秒，以同样的速度从 1 楼走到 {f2} 楼需要（ ）秒。"
        )
        expl = (
            f"1 楼到 {f1} 楼要爬 {f1 - 1} 层楼梯，每层用时 {t1} ÷ {f1 - 1} = {t} 秒；"
            f"1 楼到 {f2} 楼要爬 {f2 - 1} 层，需要 {f2 - 1} × {t} = {ans}（秒）。"
        )
    else:
        cuts = rng.randint(3, 12)
        seg = rng.randint(2, 9)
        ans = (cuts + 1) * seg
        prompt = f"一根长绳剪了 {cuts} 刀后，变成同样长的小段，每段长 {seg} 米，这根绳子原来长（ ）米。"
        expl = f"剪 {cuts} 刀会分成 {cuts} + 1 = {cuts + 1} 段，原长 {cuts + 1} × {seg} = {ans}（米）。"

    return _make_num_question(rng, 2, "锯木头与敲钟间隔问题", prompt, ans, expl)


# ---------------------------------------------------------------------------
# Grade 3 olympiad generators
# ---------------------------------------------------------------------------


def _g3_sum_diff(rng: random.Random) -> dict:
    mode = rng.choice(("direct", "give_diff", "age", "basket"))
    n1, n2 = _pick_two_names(rng)

    if mode == "direct":
        small = rng.randint(8, 55)
        diff = rng.randint(4, 38)
        big = small + diff
        total = big + small
        ask_big = rng.random() < 0.5
        ans = big if ask_big else small
        which = "大" if ask_big else "小"
        prompt = f"已知两个数的和是 {total}，差是 {diff}，其中较{which}的数是（ ）。"
        expl = (
            f"和差公式：大数 = (和 + 差) ÷ 2 = ({total} + {diff}) ÷ 2 = {big}，"
            f"小数 = (和 - 差) ÷ 2 = ({total} - {diff}) ÷ 2 = {small}。"
        )
    elif mode == "give_diff":
        k = rng.randint(3, 15)
        rem = rng.randint(0, 10)
        diff = 2 * k + rem
        small = rng.randint(8, 45)
        big = small + diff
        total = big + small
        unit, item = rng.choice(_ITEMS)
        ask_big = rng.random() < 0.5
        ans = big if ask_big else small
        target = n1 if ask_big else n2
        if rem == 0:
            cond = f"如果{n1}给{n2} {k} {unit}，两人的{item}就同样多"
            diff_expl = f"说明原来{n1}比{n2}多 2 × {k} = {diff} {unit}"
        else:
            cond = f"如果{n1}给{n2} {k} {unit}，{n1}还比{n2}多 {rem} {unit}"
            diff_expl = f"说明原来{n1}比{n2}多 2 × {k} + {rem} = {diff} {unit}"
        prompt = f"{n1}和{n2}一共有 {total} {unit}{item}，{cond}，{target}原来有（ ）{unit}。"
        expl = (
            f"{diff_expl}。由和差公式：{n1}有 ({total} + {diff}) ÷ 2 = {big} {unit}，"
            f"{n2}有 ({total} - {diff}) ÷ 2 = {small} {unit}。"
        )
    elif mode == "age":
        child = rng.randint(6, 16)
        diff = rng.randint(23, 33)
        parent = child + diff
        total = parent + child
        years = rng.randint(2, 6)
        ask_parent = rng.random() < 0.5
        ans = parent if ask_parent else child
        who = "爸爸" if ask_parent else n1
        prompt = f"今年爸爸和{n1}的年龄和是 {total} 岁，{years} 年前爸爸比{n1}大 {diff} 岁，今年{who}（ ）岁。"
        expl = (
            f"两人的年龄差永远不变，仍是 {diff} 岁。"
            f"爸爸今年 ({total} + {diff}) ÷ 2 = {parent} 岁，{n1}今年 ({total} - {diff}) ÷ 2 = {child} 岁。"
        )
    else:
        small = rng.randint(15, 65)
        diff = rng.randint(6, 34)
        big = small + diff
        total = big + small
        ask_big = rng.random() < 0.5
        ans = big if ask_big else small
        which = "甲" if ask_big else "乙"
        prompt = f"甲、乙两个书架共有图书 {total} 本，甲书架比乙书架多 {diff} 本，{which}书架有（ ）本。"
        expl = (
            f"甲书架 = ({total} + {diff}) ÷ 2 = {big}（本），"
            f"乙书架 = ({total} - {diff}) ÷ 2 = {small}（本）。"
        )

    return _make_num_question(rng, 3, "和差问题", prompt, ans, expl)


def _g3_sum_diff_mult(rng: random.Random) -> dict:
    mode = rng.choice(("sum_mult", "diff_mult", "sum_offset", "diff_offset"))
    n1, n2 = _pick_two_names(rng)
    unit, item = rng.choice(_ITEMS)

    if mode == "sum_mult":
        small = rng.randint(6, 42)
        k = rng.randint(2, 6)
        big = k * small
        total = big + small
        ask_big = rng.random() < 0.5
        ans = big if ask_big else small
        who = n1 if ask_big else n2
        prompt = f"{n1}和{n2}共有 {total} {unit}{item}，{n1}的数量是{n2}的 {k} 倍，{who}有（ ）{unit}。"
        expl = f"把{n2}看作 1 份，{n1}是 {k} 份，共 {k + 1} 份。1 份是 {total} ÷ ({k} + 1) = {small} {unit}，{n1}有 {small} × {k} = {big} {unit}。"
    elif mode == "diff_mult":
        small = rng.randint(6, 40)
        k = rng.randint(2, 6)
        big = k * small
        diff = big - small
        ask_big = rng.random() < 0.5
        ans = big if ask_big else small
        who = n1 if ask_big else n2
        prompt = f"{n1}的{item}数量是{n2}的 {k} 倍，{n1}比{n2}多 {diff} {unit}，{who}有（ ）{unit}。"
        expl = f"{n1}比{n2}多 {k} - 1 = {k - 1} 份，1 份（{n2}）= {diff} ÷ ({k} - 1) = {small} {unit}，{n1} = {small} × {k} = {big} {unit}。"
    elif mode == "sum_offset":
        small = rng.randint(7, 36)
        k = rng.randint(2, 5)
        r = rng.randint(2, 14)
        big = k * small + r
        total = big + small
        ask_big = rng.random() < 0.5
        ans = big if ask_big else small
        prompt = (
            f"学校买来足球和篮球共 {total} 个，其中足球的个数比篮球的 {k} 倍还多 {r} 个，"
            f"{'足球' if ask_big else '篮球'}有（ ）个。"
        )
        expl = (
            f"先从总数里去掉多出的 {r} 个：{total} - {r} = {total - r}（个），"
            f"这正好是篮球的 {k} + 1 = {k + 1} 倍，所以篮球有 {total - r} ÷ {k + 1} = {small} 个，足球有 {big} 个。"
        )
    else:
        small = rng.randint(7, 35)
        k = rng.randint(2, 5)
        r = rng.randint(2, 12)
        big = k * small + r
        diff = big - small
        ask_big = rng.random() < 0.5
        ans = big if ask_big else small
        prompt = (
            f"果园里桃树比梨树多 {diff} 棵，桃树的棵数比梨树的 {k} 倍多 {r} 棵，"
            f"{'桃树' if ask_big else '梨树'}有（ ）棵。"
        )
        expl = (
            f"去掉多出的 {r} 棵，桃树比梨树多 {diff} - {r} = {diff - r} 棵，对应 {k} - 1 = {k - 1} 份。"
            f"梨树 = {diff - r} ÷ {k - 1} = {small}（棵），桃树 = {small} × {k} + {r} = {big}（棵）。"
        )

    return _make_num_question(rng, 3, "和倍与差倍问题", prompt, ans, expl)


def _g3_tree_planting(rng: random.Random) -> dict:
    mode = rng.choice(("both_ends", "neither_end", "closed_ring", "reverse_len"))
    interval = rng.randint(4, 15)
    segments = rng.randint(6, 28)
    length = interval * segments

    if mode == "both_ends":
        two_sides = rng.random() < 0.4
        if two_sides:
            ans = 2 * (segments + 1)
            prompt = f"在一条长 {length} 米的公路两旁栽树，每隔 {interval} 米栽一棵（两端都栽），一共要栽（ ）棵。"
            expl = f"每旁间隔数 = {length} ÷ {interval} = {segments}，一旁栽 {segments} + 1 = {segments + 1} 棵，两旁共 {ans} 棵。"
        else:
            ans = segments + 1
            prompt = f"一条长 {length} 米的小路一旁每隔 {interval} 米栽一棵树（两端都栽），一共栽了（ ）棵树。"
            expl = f"间隔数 = {length} ÷ {interval} = {segments}，两端都栽时棵数 = 间隔数 + 1 = {ans}（棵）。"
    elif mode == "neither_end":
        ans = segments - 1
        prompt = f"两座教学楼相距 {length} 米，在两楼之间的一侧每隔 {interval} 米栽一棵树（两端都不栽），一共栽（ ）棵。"
        expl = f"间隔数 = {length} ÷ {interval} = {segments}，两端都不栽时棵数 = 间隔数 - 1 = {ans}（棵）。"
    elif mode == "closed_ring":
        ans = segments
        prompt = f"在一个周长为 {length} 米的圆形花坛周围每隔 {interval} 米摆一盆花，一共要摆（ ）盆花。"
        expl = f"封闭环形植树，棵数等于间隔数：{length} ÷ {interval} = {ans}（盆）。"
    else:
        trees = segments + 1
        ans = length
        prompt = f"在道路一旁插彩旗（两端都插），一共插了 {trees} 面，每相邻两面相距 {interval} 米，这段路长（ ）米。"
        expl = f"间隔数 = {trees} - 1 = {segments}，总路长 = {segments} × {interval} = {ans}（米）。"

    return _make_num_question(rng, 3, "植树问题", prompt, ans, expl)


def _g3_cycle_remainder(rng: random.Random) -> dict:
    mode = rng.choice(("color_sc", "count_in_n", "weekday_sc", "cycle_sum"))
    if mode == "color_sc":
        colors = ["红", "黄", "蓝", "绿"]
        rng.shuffle(colors)
        p = rng.choice((4, 5))
        pattern = colors[:p] if p == 4 else colors + [colors[0]]
        n = rng.randint(25, 130)
        rem = n % p
        ans = pattern[(rem - 1) % p]
        pat_str = "、".join(pattern)
        prompt = f"元宵节挂彩灯，按“{pat_str}”的顺序依次重复排列，第 {n} 盏彩灯是（ ）色。"
        expl = (
            f"周期长度是 {p}，{n} ÷ {p} = {n // p}（组）…… {rem}（盏）。"
            + (f"余数是 {rem}，对应周期里的第 {rem} 个，是{ans}色。" if rem else f"正好整除，是周期的最后一个，即{ans}色。")
        )
        return _make_sc(rng, 3, "周期余数问题", prompt, ans, colors, expl)

    if mode == "count_in_n":
        cycle_spec = rng.choice((("红、红、黄、蓝", 4, "红", 2), ("红、黄、蓝、红、绿", 5, "红", 2), ("△、○、△、□、△", 5, "△", 3)))
        pat_str, p, target, per_cycle = cycle_spec
        items = pat_str.split("、")
        n = rng.randint(23, 98)
        q, r = divmod(n, p)
        extra = sum(1 for item in items[:r] if item == target)
        ans = q * per_cycle + extra
        kind = "图形" if target in ("△", "○", "□") else "彩旗"
        prompt = f"一排{kind}按“{pat_str}”的顺序循环排列，前 {n} 个中一共有（ ）个“{target}”。"
        expl = (
            f"每 {p} 个为一组，每组有 {per_cycle} 个“{target}”。"
            f"{n} ÷ {p} = {q}（组）…… {r}（个），前 {r} 个中还有 {extra} 个“{target}”，共 {q} × {per_cycle} + {extra} = {ans}（个）。"
        )
        return _make_num_question(rng, 3, "周期余数问题", prompt, ans, expl)

    if mode == "weekday_sc":
        weekdays = ["星期一", "星期二", "星期三", "星期四", "星期五", "星期六", "星期日"]
        w0 = rng.randint(0, 6)
        days = rng.randint(16, 120)
        w1 = (w0 + days) % 7
        ans = weekdays[w1]
        cands = [weekdays[(w1 + k) % 7] for k in (1, 2, 3, 5, 6)]
        rng.shuffle(cands)
        prompt = f"今天是{weekdays[w0]}，再过 {days} 天是（ ）。"
        expl = f"一星期有 7 天，{days} ÷ 7 = {days // 7}（周）…… {days % 7}（天），从{weekdays[w0]}往后推 {days % 7} 天是{ans}。"
        return _make_sc(rng, 3, "周期余数问题", prompt, ans, cands, expl)

    # cycle_sum
    base = rng.sample(range(1, 9), 4)
    p = len(base)
    n = rng.randint(17, 65)
    q, r = divmod(n, p)
    ans = q * sum(base) + sum(base[:r])
    pat_str = "，".join(str(x) for x in (base * 2))
    prompt = f"有一串数按规律排列：{pat_str}，……，这串数前 {n} 个数的和是（ ）。"
    expl = (
        f"每 {p} 个数循环一次，每组和为 {' + '.join(str(x) for x in base)} = {sum(base)}。"
        f"{n} ÷ {p} = {q}（组）…… {r}（个），总和 = {q} × {sum(base)} + {sum(base[:r])} = {ans}。"
    )
    return _make_num_question(rng, 3, "周期余数问题", prompt, ans, expl)


# ---------------------------------------------------------------------------
# Grade 4 olympiad generators
# ---------------------------------------------------------------------------


def _g4_chicken_rabbit(rng: random.Random) -> dict:
    mode = rng.choice(("classic", "vehicles", "boats", "quiz_score"))
    if mode == "classic":
        chickens = rng.randint(4, 32)
        rabbits = rng.randint(4, 28)
        heads = chickens + rabbits
        legs = 2 * chickens + 4 * rabbits
        ask_rabbit = rng.random() < 0.5
        ans = rabbits if ask_rabbit else chickens
        target = "兔" if ask_rabbit else "鸡"
        prompt = f"鸡兔同笼，一共有 {heads} 个头，{legs} 条腿，笼子里有（ ）只{target}。"
        expl = (
            f"假设全是鸡，共有 {heads} × 2 = {2 * heads} 条腿，比实际少 {legs - 2 * heads} 条腿。"
            f"每把 1 只鸡换成 1 只兔多 2 条腿，所以兔有 ({legs} - {2 * heads}) ÷ 2 = {rabbits} 只，鸡有 {heads} - {rabbits} = {chickens} 只。"
        )
    elif mode == "vehicles":
        bikes = rng.randint(4, 26)
        trikes = rng.randint(4, 24)
        total = bikes + trikes
        wheels = 2 * bikes + 3 * trikes
        ask_trike = rng.random() < 0.5
        ans = trikes if ask_trike else bikes
        target = "三轮车" if ask_trike else "自行车"
        prompt = f"车棚里有自行车和三轮车共 {total} 辆，数一数共有 {wheels} 个轮子，其中{target}有（ ）辆。"
        expl = (
            f"假设全是自行车，共有 {total} × 2 = {2 * total} 个轮子，相差 {wheels - 2 * total} 个轮子。"
            f"三轮车有 {wheels - 2 * total} ÷ (3 - 2) = {trikes} 辆，自行车有 {bikes} 辆。"
        )
    elif mode == "boats":
        big = rng.randint(3, 16)
        small = rng.randint(3, 18)
        total_boats = big + small
        people = 6 * big + 4 * small
        ask_big = rng.random() < 0.5
        ans = big if ask_big else small
        target = "大船" if ask_big else "小船"
        prompt = (
            f"同学们去划船，一共租了 {total_boats} 条船，刚好坐满 {people} 人。"
            f"已知每条大船坐 6 人，每条小船坐 4 人，共租了（ ）条{target}。"
        )
        expl = (
            f"假设全是小船，能坐 {total_boats} × 4 = {4 * total_boats} 人，还差 {people - 4 * total_boats} 人。"
            f"每条大船比小船多坐 2 人，所以大船有 {people - 4 * total_boats} ÷ 2 = {big} 条，小船有 {small} 条。"
        )
    else:
        right = rng.randint(10, 22)
        wrong = rng.randint(2, 9)
        total_q = right + wrong
        score = 5 * right - 2 * wrong
        ask_right = rng.random() < 0.5
        ans = right if ask_right else wrong
        target = "答对" if ask_right else "答错"
        prompt = (
            f"一次知识竞赛共 {total_q} 道题，规定答对一题得 5 分，答错一题倒扣 2 分（不答题按答错算）。"
            f"乐乐全部作答共得 {score} 分，他{target}了（ ）道题。"
        )
        expl = (
            f"假设全答对，可得 {total_q} × 5 = {5 * total_q} 分，比实际多 {5 * total_q - score} 分。"
            f"每答错 1 题少得 5 + 2 = 7 分，所以答错 {5 * total_q - score} ÷ 7 = {wrong} 题，答对 {right} 题。"
        )

    return _make_num_question(rng, 4, "鸡兔同笼", prompt, ans, expl)


def _g4_surplus_deficit(rng: random.Random) -> dict:
    mode = rng.choice(("profit_loss", "two_profits", "two_losses"))
    people = rng.randint(5, 22)
    per_small = rng.randint(3, 7)
    step = rng.randint(2, 5)
    per_big = per_small + step
    total_diff = people * step

    if mode == "profit_loss":
        surplus = rng.randint(2, total_diff - 2)
        deficit = total_diff - surplus
        items = people * per_small + surplus
        ask_people = rng.random() < 0.5
        ans = people if ask_people else items
        target = "有多少个小朋友" if ask_people else "一共有多少颗糖果"
        prompt = (
            f"老师给小朋友分糖果，如果每人分 {per_small} 颗，还多 {surplus} 颗；"
            f"如果每人分 {per_big} 颗，则少 {deficit} 颗。请问{target}？（ ）"
        )
        expl = (
            f"一盈一亏：总差额 = {surplus} + {deficit} = {total_diff}（颗），"
            f"每人相差 {per_big} - {per_small} = {step}（颗），"
            f"人数 = {total_diff} ÷ {step} = {people}（人），糖果总数 = {people} × {per_small} + {surplus} = {items}（颗）。"
        )
    elif mode == "two_profits":
        s2 = rng.randint(2, 14)
        s1 = s2 + total_diff
        items = people * per_big + s2
        ask_people = rng.random() < 0.5
        ans = people if ask_people else items
        target = "有多少个组" if ask_people else "一共有多少本练习本"
        prompt = (
            f"给若干个学习小组发练习本，如果每组分 {per_small} 本，多出 {s1} 本；"
            f"如果每组分 {per_big} 本，还多出 {s2} 本。请问{target}？（ ）"
        )
        expl = (
            f"两盈问题：总差额 = {s1} - {s2} = {total_diff}（本），"
            f"组数 = {total_diff} ÷ ({per_big} - {per_small}) = {people}（组），"
            f"练习本总数 = {people} × {per_big} + {s2} = {items}（本）。"
        )
    else:
        l1 = rng.randint(2, max(3, people * per_small - 10))
        l2 = l1 + total_diff
        items = people * per_small - l1
        ask_people = rng.random() < 0.5
        ans = people if ask_people else items
        target = "有多少名同学" if ask_people else "一共有多少块饼干"
        prompt = (
            f"给同学分饼干，如果每人分 {per_small} 块，少 {l1} 块；"
            f"如果每人分 {per_big} 块，少 {l2} 块。请问{target}？（ ）"
        )
        expl = (
            f"两亏问题：总差额 = {l2} - {l1} = {total_diff}（块），"
            f"人数 = {total_diff} ÷ ({per_big} - {per_small}) = {people}（人），"
            f"饼干总数 = {people} × {per_small} - {l1} = {items}（块）。"
        )

    return _make_num_question(rng, 4, "盈亏问题", prompt, ans, expl)


def _g4_arith_seq(rng: random.Random) -> dict:
    mode = rng.choice(("nth_term", "count_terms", "sum_seq", "mid_term"))
    a1 = rng.randint(2, 18)
    d = rng.randint(2, 9)

    if mode == "nth_term":
        n = rng.randint(12, 42)
        ans = a1 + (n - 1) * d
        preview = "，".join(str(a1 + i * d) for i in range(4))
        prompt = f"等差数列 {preview}，…… 的第 {n} 项是（ ）。"
        expl = f"首项为 {a1}，公差为 {d}，第 {n} 项 = {a1} + ({n} - 1) × {d} = {ans}。"
    elif mode == "count_terms":
        n = rng.randint(10, 35)
        an = a1 + (n - 1) * d
        ans = n
        preview = "，".join(str(a1 + i * d) for i in range(3))
        prompt = f"在等差数列 {preview}，……，{an} 中，一共有（ ）个数。"
        expl = f"项数 = (末项 - 首项) ÷ 公差 + 1 = ({an} - {a1}) ÷ {d} + 1 = {ans}。"
    elif mode == "sum_seq":
        n = rng.randint(7, 25)
        an = a1 + (n - 1) * d
        ans = (a1 + an) * n // 2
        preview = " + ".join(str(a1 + i * d) for i in range(3))
        prompt = f"计算等差数列的和：{preview} + …… + {an} = （ ）。"
        expl = (
            f"先求项数：({an} - {a1}) ÷ {d} + 1 = {n}（项）；"
            f"再求和：({a1} + {an}) × {n} ÷ 2 = {ans}。"
        )
    else:
        n = rng.choice((5, 7, 9, 11, 13))
        mid = a1 + ((n - 1) // 2) * d
        total = n * mid
        ans = mid
        prompt = f"{n} 个连续的数构成等差数列（相邻两数相差 {d}），它们的和是 {total}，正中间的数是（ ）。"
        expl = f"奇数项等差数列的和等于中间项乘以项数，所以中间项 = {total} ÷ {n} = {ans}。"

    return _make_num_question(rng, 4, "等差数列", prompt, ans, expl)


def _g4_inclusion_exclusion(rng: random.Random) -> dict:
    mode = rng.choice(("find_total", "find_both", "stick_overlap", "multiples"))
    if mode == "find_total":
        only_a = rng.randint(6, 26)
        only_b = rng.randint(6, 26)
        both = rng.randint(3, 15)
        neither = rng.randint(0, 8)
        na = only_a + both
        nb = only_b + both
        ans = only_a + only_b + both + neither
        extra_str = "每人至少参加了一个兴趣班" if neither == 0 else f"还有 {neither} 人两个班都没参加"
        prompt = (
            f"四年级一班有 {na} 人参加奥数班，{nb} 人参加作文班，其中两项都参加的有 {both} 人，"
            f"{extra_str}，全班一共有（ ）人。"
        )
        expl = (
            f"至少参加一项的人数 = {na} + {nb} - {both} = {na + nb - both}（人）"
            + (f"，加上都没参加的 {neither} 人，全班共 {ans} 人。" if neither else f"，所以全班共 {ans} 人。")
        )
    elif mode == "find_both":
        only_a = rng.randint(6, 24)
        only_b = rng.randint(6, 24)
        both = rng.randint(3, 16)
        neither = rng.randint(0, 6)
        na = only_a + both
        nb = only_b + both
        total = only_a + only_b + both + neither
        ans = both
        extra_str = "每人至少订阅了一种杂志" if neither == 0 else f"有 {neither} 人两种都没订"
        prompt = (
            f"某班共 {total} 名同学，{extra_str}。其中订《数学报》的有 {na} 人，订《科学画报》的有 {nb} 人，"
            f"两种都订的有（ ）人。"
        )
        union = total - neither
        expl = (
            f"至少订一种的有 {total} - {neither} = {union}（人），"
            f"两种都订的有 {na} + {nb} - {union} = {ans}（人）。"
        )
    elif mode == "stick_overlap":
        len_a = rng.randint(25, 65)
        len_b = rng.randint(25, 65)
        overlap = rng.randint(4, min(len_a, len_b) - 8)
        total_len = len_a + len_b - overlap
        if rng.random() < 0.5:
            ans = overlap
            prompt = (
                f"把两根长分别是 {len_a} 厘米和 {len_b} 厘米的木条接成一根长木条，"
                f"接好后总长 {total_len} 厘米，中间重叠部分长（ ）厘米。"
            )
            expl = f"重叠部分长度 = {len_a} + {len_b} - {total_len} = {ans}（厘米）。"
        else:
            ans = total_len
            prompt = (
                f"把两根长分别是 {len_a} 厘米和 {len_b} 厘米的木条绑在一起，重叠部分长 {overlap} 厘米，"
                f"绑好后的总长是（ ）厘米。"
            )
            expl = f"总长 = {len_a} + {len_b} - {overlap} = {ans}（厘米）。"
    else:
        p, q = rng.choice(((2, 3), (2, 5), (3, 4), (3, 5), (4, 5)))
        n = rng.randint(35, 120)
        ans = n // p + n // q - n // (p * q)
        prompt = f"在 1 到 {n} 的自然数中，能被 {p} 或 {q} 整除的数一共有（ ）个。"
        expl = (
            f"能被 {p} 整除的有 {n // p} 个，能被 {q} 整除的有 {n // q} 个，"
            f"同时能被 {p * q} 整除的有 {n // (p * q)} 个，由容斥原理得 {n // p} + {n // q} - {n // (p * q)} = {ans}（个）。"
        )

    return _make_num_question(rng, 4, "容斥原理", prompt, ans, expl)


# ---------------------------------------------------------------------------
# Grade 5 olympiad generators
# ---------------------------------------------------------------------------


def _g5_meet_chase(rng: random.Random) -> dict:
    mode = rng.choice(("meet_time", "meet_dist", "meet_speed", "chase_time", "chase_dist"))
    if mode == "meet_time":
        v1 = rng.randint(42, 85)
        v2 = rng.randint(45, 92)
        t = rng.randint(3, 12)
        dist = (v1 + v2) * t
        ans = t
        prompt = (
            f"甲、乙两车同时从相距 {dist} 千米的两地相对开出，甲车每小时行 {v1} 千米，"
            f"乙车每小时行 {v2} 千米，经过（ ）小时两车相遇。"
        )
        expl = f"两车速度和为 {v1} + {v2} = {v1 + v2} 千米/时，相遇时间 = {dist} ÷ {v1 + v2} = {ans}（小时）。"
    elif mode == "meet_dist":
        v1 = rng.randint(45, 88)
        v2 = rng.randint(50, 95)
        t = rng.randint(3, 11)
        ans = (v1 + v2) * t
        prompt = (
            f"小明和小刚同时从家出发相向而行，小明每分钟走 {v1} 米，小刚每分钟走 {v2} 米，"
            f"经过 {t} 分钟两人相遇，两家相距（ ）米。"
        )
        expl = f"总路程 = 速度和 × 相遇时间 = ({v1} + {v2}) × {t} = {ans}（米）。"
    elif mode == "meet_speed":
        v1 = rng.randint(40, 80)
        v2 = rng.randint(45, 85)
        t = rng.randint(3, 9)
        dist = (v1 + v2) * t
        ans = v2
        prompt = (
            f"A、B 两地相距 {dist} 千米，客车和货车同时从两地相向开出，{t} 小时后相遇。"
            f"已知客车每小时行 {v1} 千米，货车每小时行（ ）千米。"
        )
        expl = f"两车速度和 = {dist} ÷ {t} = {v1 + v2} 千米/时，货车速度 = {v1 + v2} - {v1} = {ans}（千米/时）。"
    elif mode == "chase_time":
        v_slow = rng.randint(35, 70)
        diff = rng.randint(8, 28)
        v_fast = v_slow + diff
        t = rng.randint(3, 14)
        gap = diff * t
        ans = t
        prompt = (
            f"乙车在甲车前面 {gap} 千米处，两车同时同向行驶。乙车每小时行 {v_slow} 千米，"
            f"甲车每小时行 {v_fast} 千米，甲车经过（ ）小时能追上乙车。"
        )
        expl = f"速度差为 {v_fast} - {v_slow} = {diff} 千米/时，追及时间 = {gap} ÷ {diff} = {ans}（小时）。"
    else:
        v_slow = rng.randint(55, 85)
        diff = rng.randint(10, 35)
        v_fast = v_slow + diff
        t = rng.randint(4, 15)
        ans = diff * t
        prompt = (
            f"哥哥每分钟走 {v_fast} 米，弟弟每分钟走 {v_slow} 米。弟弟先出发，"
            f"哥哥从后面出发 {t} 分钟后恰好追上弟弟，哥哥出发时两人相距（ ）米。"
        )
        expl = f"追及路程 = 速度差 × 追及时间 = ({v_fast} - {v_slow}) × {t} = {ans}（米）。"

    return _make_num_question(rng, 5, "相遇与追及问题", prompt, ans, expl)


def _g5_train_boat(rng: random.Random) -> dict:
    mode = rng.choice(("train_time", "train_bridge_len", "boat_round", "boat_diff"))
    if mode == "train_time":
        v = rng.randint(15, 32)
        t = rng.randint(17, 48)
        total_dist = v * t
        train_len = rng.randint(10, min(26, total_dist // 10 - 15)) * 10
        bridge_len = total_dist - train_len
        ans = t
        prompt = (
            f"一列长 {train_len} 米的火车以每秒 {v} 米的速度匀速通过一座长 {bridge_len} 米的大桥，"
            f"从车头上桥到车尾离开桥一共需要（ ）秒。"
        )
        expl = f"火车走过的总路程 = 车长 + 桥长 = {train_len} + {bridge_len} = {total_dist}（米），时间 = {total_dist} ÷ {v} = {ans}（秒）。"
    elif mode == "train_bridge_len":
        v = rng.randint(16, 30)
        t = rng.randint(18, 45)
        total_dist = v * t
        train_len = rng.randint(10, min(25, total_dist // 10 - 16)) * 10
        bridge_len = total_dist - train_len
        ans = bridge_len
        prompt = (
            f"一列长 {train_len} 米的火车以每秒 {v} 米的速度通过一条隧道，从车头进入隧道到车尾离开隧道共用了 {t} 秒，"
            f"这条隧道长（ ）米。"
        )
        expl = f"总路程 = {v} × {t} = {total_dist}（米），隧道长 = 总路程 - 车长 = {total_dist} - {train_len} = {ans}（米）。"
    elif mode == "boat_round":
        t_down = rng.randint(2, 6)
        t_up = rng.randint(t_down + 1, 9)
        k = rng.randint(1, 3)
        v_water = k * (t_up - t_down)
        v_boat = k * (t_up + t_down)
        dist = 2 * k * t_up * t_down
        if rng.random() < 0.5:
            ans = t_down + t_up
            prompt = (
                f"一艘轮船在静水中的速度是每小时 {v_boat} 千米，水流速度是每小时 {v_water} 千米。"
                f"A、B 两港相距 {dist} 千米，这艘船往返 A、B 两港一次需要（ ）小时。"
            )
            expl = (
                f"顺水速度 = {v_boat} + {v_water} = {v_boat + v_water} 千米/时，顺水用时 {dist} ÷ {v_boat + v_water} = {t_down} 小时；"
                f"逆水速度 = {v_boat} - {v_water} = {v_boat - v_water} 千米/时，逆水用时 {dist} ÷ {v_boat - v_water} = {t_up} 小时；共 {ans} 小时。"
            )
        else:
            ans = dist
            total_time = t_down + t_up
            v_down = v_boat + v_water
            v_up = v_boat - v_water
            prompt = (
                f"一艘船在静水中每小时行 {v_boat} 千米，水流速度是每小时 {v_water} 千米。"
                f"这艘船在甲、乙两港之间往返一次共用去 {total_time} 小时，甲、乙两港相距（ ）千米。"
            )
            expl = (
                f"顺水速度 = {v_boat} + {v_water} = {v_down} 千米/时，逆水速度 = {v_boat} - {v_water} = {v_up} 千米/时。"
                f"往返路程相等，时间与速度成反比，按速度比 {v_down}:{v_up} 分配总时间："
                f"顺水用时 = {total_time} × {v_up} ÷ ({v_down} + {v_up}) = {t_down} 小时，"
                f"两港距离 = {v_down} × {t_down} = {ans} 千米。"
            )
    else:
        v_boat = rng.randint(15, 32)
        v_water = rng.randint(2, 7)
        t = rng.randint(3, 9)
        ask_down = rng.random() < 0.5
        if ask_down:
            ans = (v_boat + v_water) * t
            prompt = (
                f"一条小船在静水中的速度是 {v_boat} 千米/时，水流速度是 {v_water} 千米/时，"
                f"它顺水航行 {t} 小时可以行（ ）千米。"
            )
            expl = f"顺水速度 = 船速 + 水速 = {v_boat} + {v_water} = {v_boat + v_water} 千米/时，路程 = {v_boat + v_water} × {t} = {ans} 千米。"
        else:
            dist = (v_boat - v_water) * t
            ans = t
            prompt = (
                f"一艘摩托艇在静水中的速度是 {v_boat} 千米/时，水流速度是 {v_water} 千米/时，"
                f"它逆水航行 {dist} 千米需要（ ）小时。"
            )
            expl = f"逆水速度 = 船速 - 水速 = {v_boat} - {v_water} = {v_boat - v_water} 千米/时，时间 = {dist} ÷ {v_boat - v_water} = {ans} 小时。"

    return _make_num_question(rng, 5, "火车过桥与流水行船", prompt, ans, expl)


_DIGIT_OFFSETS: tuple[int, ...] = (-1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6, -7, 7, -8, 8)


def _g5_divisibility(rng: random.Random) -> dict:
    mode = rng.choice(("div9_unique", "div3_max", "div4_max", "div25_max", "choice_both"))
    if mode == "div9_unique":
        d1 = rng.randint(1, 9)
        d2 = rng.randint(0, 9)
        d3 = rng.randint(1, 9)
        while (d1 + d2 + d3) % 9 == 0:
            d3 = rng.randint(1, 9)
        s = d1 + d2 + d3
        ans = 9 - (s % 9)
        prompt = f"四位数 {d1}□{d2}{d3} 能被 9 整除，方框 □ 里应填的数字是（ ）。"
        expl = f"能被 9 整除的数各位数字之和是 9 的倍数。已知数字和为 {d1} + {d2} + {d3} = {s}，因为 {s} + {ans} = {s + ans} 是 9 的倍数，所以 □ = {ans}。"
        return _make_num_question(
            rng,
            5,
            "整除特征判断",
            prompt,
            ans,
            expl,
            min_distractor=1,
            max_distractor=9,
            offsets=_DIGIT_OFFSETS,
        )

    if mode == "div3_max":
        d1 = rng.randint(1, 9)
        d2 = rng.randint(0, 9)
        d3 = rng.randint(0, 9)
        s = d1 + d2 + d3
        valid = [d for d in range(10) if (s + d) % 3 == 0]
        ans = max(valid)
        prompt = f"四位数 {d1}{d2}□{d3} 能被 3 整除，方框 □ 里最大能填数字（ ）。"
        expl = (
            f"各位数字之和 {s} + □ 必须是 3 的倍数，满足条件的数字有 {'、'.join(str(x) for x in valid)}，"
            f"其中最大的是 {ans}。"
        )
        return _make_num_question(
            rng,
            5,
            "整除特征判断",
            prompt,
            ans,
            expl,
            min_distractor=0,
            max_distractor=9,
            offsets=_DIGIT_OFFSETS,
        )

    if mode == "div4_max":
        d1 = rng.randint(1, 9)
        d2 = rng.randint(0, 9)
        tens = rng.randint(1, 9)
        valid = [u for u in range(10) if (tens * 10 + u) % 4 == 0]
        ans = max(valid)
        prompt = f"四位数 {d1}{d2}{tens}□ 能被 4 整除，方框 □ 里最大能填数字（ ）。"
        expl = (
            f"判断能否被 4 整除只需看末两位组成的两位数 {tens}□ 能否被 4 整除。"
            f"末位可填 {'、'.join(str(x) for x in valid)}，最大是 {ans}。"
        )
        return _make_num_question(
            rng,
            5,
            "整除特征判断",
            prompt,
            ans,
            expl,
            min_distractor=0,
            max_distractor=9,
            offsets=_DIGIT_OFFSETS,
        )

    if mode == "div25_max":
        d1 = rng.randint(1, 9)
        d2 = rng.randint(0, 9)
        if rng.random() < 0.5:
            ans = 7
            prompt = f"四位数 {d1}{d2}□5 能被 25 整除，方框 □ 里最大能填数字（ ）。"
            expl = "能被 25 整除的数末两位只能是 00、25、50 或 75。末位是 5，所以十位只能是 2 或 7，最大填 7。"
        else:
            ans = 5
            prompt = f"四位数 {d1}{d2}□0 能被 25 整除，方框 □ 里最大能填数字（ ）。"
            expl = "能被 25 整除的数末两位只能是 00、25、50 或 75。末位是 0，所以十位只能是 0 或 5，最大填 5。"
        return _make_num_question(
            rng,
            5,
            "整除特征判断",
            prompt,
            ans,
            expl,
            min_distractor=0,
            max_distractor=9,
            offsets=_DIGIT_OFFSETS,
        )

    # choice_both: 同时被 3/9 和 4/25 整除
    div_a, div_b = rng.choice(((3, 4), (9, 4), (3, 25), (9, 25)))
    lcm_ab = math.lcm(div_a, div_b)
    k_min = (1000 + lcm_ab - 1) // lcm_ab
    k_max = 9999 // lcm_ab
    k = rng.randint(k_min, k_max)
    ans_num = k * lcm_ab
    cands: list[str] = []
    for delta in (div_a, div_b, div_a * 2, div_b + 1, 1, 2, 5, 10):
        cand = ans_num + delta
        if 1000 <= cand <= 9999 and (cand % div_a != 0 or cand % div_b != 0):
            cands.append(str(cand))
    rng.shuffle(cands)
    prompt = f"下面四个四位数中，能同时被 {div_a} 和 {div_b} 整除的是（ ）。"
    expl = (
        f"同时被 {div_a} 和 {div_b} 整除，即既满足末两位被 {div_b} 整除，又满足各位数字之和被 {div_a} 整除，"
        f"只有 {ans_num} 同时满足（{ans_num} ÷ {lcm_ab} = {k}）。"
    )
    return _make_sc(rng, 5, "整除特征判断", prompt, str(ans_num), cands, expl)


def _g5_cow_grass(rng: random.Random) -> dict:
    rate = rng.randint(2, 7)
    x1, x2, x3 = sorted(rng.sample(range(2, 15), 3), reverse=True)
    lcm_x = math.lcm(x1, x2, x3)
    m = 1
    while (lcm_x * m) // x1 < 4:
        m += 1
    while (lcm_x * m) // x3 > 45 and m > 1:
        m -= 1
    # Fallback cleanly if d3 > 45 with m=1: pick smaller friendly triples
    if (lcm_x * m) // x3 > 48:
        x1, x2, x3 = rng.choice(((12, 6, 4), (10, 5, 2), (12, 8, 4), (9, 6, 3), (8, 4, 2)))
        lcm_x = math.lcm(x1, x2, x3)
        m = 1
        while (lcm_x * m) // x1 < 4:
            m += 1

    grass_init = lcm_x * m
    c1, c2, c3 = rate + x1, rate + x2, rate + x3
    d1, d2, d3 = grass_init // x1, grass_init // x2, grass_init // x3

    mode = rng.choice(("find_days", "find_cows", "find_rate"))
    if mode == "find_days":
        ans = d3
        prompt = (
            f"一片牧草每天均匀生长。这片草可供 {c1} 头牛吃 {d1} 天，或者供 {c2} 头牛吃 {d2} 天。"
            f"如果放 {c3} 头牛，可以吃（ ）天。"
        )
        expl = (
            f"设每头牛每天吃 1 份草。{c1} 头牛 {d1} 天共吃 {c1 * d1} 份，{c2} 头牛 {d2} 天共吃 {c2 * d2} 份；"
            f"每天长草 ({c2 * d2} - {c1 * d1}) ÷ ({d2} - {d1}) = {rate} 份，"
            f"原有草 {c1 * d1} - {rate} × {d1} = {grass_init} 份。"
            f"放 {c3} 头牛时每天消耗原有草 {c3} - {rate} = {x3} 份，可吃 {grass_init} ÷ {x3} = {ans} 天。"
        )
    elif mode == "find_cows":
        ans = c3
        prompt = (
            f"牧场上的草每天匀速生长。{c1} 头牛 {d1} 天吃完，{c2} 头牛 {d2} 天吃完。"
            f"如果要求正好 {d3} 天吃完，需要（ ）头牛。"
        )
        expl = (
            f"每天长草 ({c2 * d2} - {c1 * d1}) ÷ ({d2} - {d1}) = {rate} 份，"
            f"原有草 {c1 * d1} - {rate} × {d1} = {grass_init} 份。"
            f"{d3} 天共需吃 {grass_init} + {rate} × {d3} = {grass_init + rate * d3} 份，"
            f"需要 {grass_init + rate * d3} ÷ {d3} = {ans} 头牛。"
        )
    else:
        ans = rate
        prompt = (
            f"一片草地每天匀速长出新草。如果放 {c1} 头牛，{d1} 天吃完；如果放 {c2} 头牛，{d2} 天吃完。"
            f"每天新长出的草够（ ）头牛吃 1 天。"
        )
        expl = (
            f"设 1 头牛 1 天吃 1 份，{c1 * d1} 份与 {c2 * d2} 份之差是 ({d2} - {d1}) 天新长的草，"
            f"所以每天长草 ({c2 * d2} - {c1 * d1}) ÷ ({d2} - {d1}) = {ans} 份，够 {ans} 头牛吃 1 天。"
        )

    return _make_num_question(rng, 5, "牛吃草基础问题", prompt, ans, expl)


# ---------------------------------------------------------------------------
# Grade 6 olympiad generators
# ---------------------------------------------------------------------------


def _g6_engineering(rng: random.Random) -> dict:
    a, b = rng.choice(((1, 2), (1, 3), (2, 3), (1, 4), (3, 4), (2, 5), (3, 5)))
    k = rng.randint(2, 6)
    t_both = k * a * b
    t1 = k * a * (a + b)
    t2 = k * b * (a + b)

    mode = rng.choice(("coop_both", "find_alone", "seq_coop", "seq_other"))
    if mode == "coop_both":
        ans = t_both
        prompt = (
            f"一项工程，甲队单独做需要 {t1} 天完成，乙队单独做需要 {t2} 天完成。"
            f"两队合作完成这项工程需要（ ）天。"
        )
        expl = (
            f"把总工程量看作 1，甲效率 1/{t1}，乙效率 1/{t2}，"
            f"合作效率为 1/{t1} + 1/{t2} = 1/{t_both}，所以合作需要 {ans} 天。"
        )
    elif mode == "find_alone":
        ans = t2
        prompt = (
            f"一项工程，甲、乙两队合作 {t_both} 天可以完成，已知甲队单独做需要 {t1} 天，"
            f"乙队单独做需要（ ）天。"
        )
        expl = f"乙的工作效率 = 1/{t_both} - 1/{t1} = 1/{t2}，所以乙单独做需要 {ans} 天。"
    elif mode == "seq_coop":
        m = rng.randint(1, max(1, k * a - 1))
        d1 = t1 - m * (a + b)
        d2 = m * b
        ans = d2
        prompt = (
            f"修一条公路，甲队独修要 {t1} 天，乙队独修要 {t2} 天。"
            f"甲队先单独修了 {d1} 天，剩下的由甲、乙两队合修，还需要（ ）天修完。"
        )
        expl = (
            f"甲先修 {d1} 天完成 {d1}/{t1}，剩余 {t1 - d1}/{t1}；"
            f"两队合修效率为 1/{t_both}，还需 ({t1 - d1}/{t1}) ÷ (1/{t_both}) = {ans} 天。"
        )
    else:
        m = rng.randint(1, max(1, k * (a + b) - 1))
        d1 = t1 - m * a
        d2 = m * b
        ans = d2
        prompt = (
            f"加工一批零件，师傅单独做要 {t1} 天，徒弟单独做要 {t2} 天。"
            f"师傅先做 {d1} 天后离开，剩下的由徒弟单独做，徒弟还需要（ ）天完成。"
        )
        expl = (
            f"师傅完成 {d1}/{t1}，还剩 {t1 - d1}/{t1}；"
            f"徒弟效率为 1/{t2}，还需 ({t1 - d1}/{t1}) × {t2} = {ans} 天。"
        )

    return _make_num_question(rng, 6, "工程问题", prompt, ans, expl)


def _g6_concentration_profit(rng: random.Random) -> dict:
    mode = rng.choice(("dilute_evap", "mix_two", "profit_yuan", "profit_rate"))
    if mode == "dilute_evap":
        p1, p2 = rng.choice(((20, 10), (25, 15), (30, 20), (40, 25), (15, 25), (10, 20), (20, 25), (12, 20)))
        lcm_p = math.lcm(p1, p2)
        # Ensure solute * 100 is divisible by lcm_p -> pick solute = (lcm_p // math.gcd(lcm_p, 100)) * m
        step_s = lcm_p // math.gcd(lcm_p, 100)
        m = rng.randint(2, max(3, 60 // step_s))
        solute = step_s * m
        w1 = solute * 100 // p1
        w2 = solute * 100 // p2
        if w2 > w1:
            ans = w2 - w1
            prompt = f"有浓度为 {p1}% 的盐水 {w1} 克，要使盐水浓度降为 {p2}%，需要加水（ ）克。"
            expl = f"盐的质量不变，是 {w1} × {p1}% = {solute} 克。稀释后盐水总重 = {solute} ÷ {p2}% = {w2} 克，需加水 {w2} - {w1} = {ans} 克。"
        else:
            ans = w1 - w2
            prompt = f"有浓度为 {p1}% 的糖水 {w1} 克，要使糖水浓度提高到 {p2}%，需要蒸发掉水（ ）克。"
            expl = f"糖的质量不变，是 {w1} × {p1}% = {solute} 克。浓缩后糖水总重 = {solute} ÷ {p2}% = {w2} 克，需蒸发水 {w1} - {w2} = {ans} 克。"
        return _make_num_question(rng, 6, "浓度与利润率问题", prompt, ans, expl)

    if mode == "mix_two":
        p1 = rng.randint(8, 22)
        p_mix = rng.randint(p1 + 3, 32)
        p2 = rng.randint(p_mix + 3, 45)
        k = rng.randint(2, 12)
        w1 = k * (p2 - p_mix) * 5
        w2 = k * (p_mix - p1) * 5
        ans = p_mix
        prompt = (
            f"把浓度为 {p1}% 的盐水 {w1} 克和浓度为 {p2}% 的盐水 {w2} 克混合在一起，"
            f"混合后盐水的浓度是（ ）%。"
        )
        s1 = _fmt_dec(Decimal(w1 * p1) / Decimal(100))
        s2 = _fmt_dec(Decimal(w2 * p2) / Decimal(100))
        s_tot = _fmt_dec(Decimal(w1 * p1 + w2 * p2) / Decimal(100))
        expl = f"总含盐量 = {s1} + {s2} = {s_tot}（克），总盐水重 {w1 + w2} 克，混合浓度 = {s_tot} ÷ {w1 + w2} = {ans}%。"
        return _make_num_question(
            rng, 6, "浓度与利润率问题", prompt, ans, expl, acceptable_answers=[f"{ans}%"]
        )

    if mode == "profit_yuan":
        cost = rng.randint(2, 10) * 100
        markup, discount = rng.choice(
            ((30, 8), (40, 8), (50, 8), (60, 8), (20, 9), (30, 9), (40, 9), (50, 9), (60, 9))
        )
        sell = cost * (100 + markup) * discount // 1000
        ans = sell - cost
        prompt = (
            f"一件商品成本价为 {cost} 元，按 {markup}% 的期望利润率定价，后来打 {discount} 折出售，"
            f"卖出这件商品实际获利（ ）元。"
        )
        price = cost * (100 + markup) // 100
        expl = f"定价 = {cost} × (1 + {markup}%) = {price} 元，折后售价 = {price} × {discount}0% = {sell} 元，实际获利 {sell} - {cost} = {ans} 元。"
        return _make_num_question(rng, 6, "浓度与利润率问题", prompt, ans, expl)

    # profit_rate
    markup, discount = rng.choice(
        ((30, 8), (40, 8), (50, 8), (60, 8), (80, 8), (20, 9), (30, 9), (40, 9), (50, 9), (60, 9))
    )
    actual_pct = (100 + markup) * discount // 10 - 100
    ans = actual_pct
    cost = rng.randint(1, 5) * 100
    prompt = (
        f"某商店把成本 {cost} 元的书包按 {markup}% 的利润率标价，节日期间打 {discount} 折促销，"
        f"这时实际利润率是（ ）%。"
    )
    sell_ratio = _fmt_dec(Decimal(100 + actual_pct) / Decimal(100))
    expl = f"设成本为 1，折后售价是 (1 + {markup}%) × 0.{discount} = {sell_ratio}，所以实际利润率是 {ans}%。"
    return _make_num_question(
        rng, 6, "浓度与利润率问题", prompt, ans, expl, acceptable_answers=[f"{ans}%"]
    )


def _g6_pigeonhole(rng: random.Random) -> dict:
    mode = rng.choice(("same_m", "diff_2", "asym_same", "drawers"))
    if mode == "same_m":
        k = rng.randint(3, 6)
        m = rng.randint(2, 5)
        per = rng.randint(m + 2, m + 10)
        ans = k * (m - 1) + 1
        item, unit = rng.choice(
            (("小球", "个"), ("弹珠", "颗"), ("手套（不区分左右）", "只"), ("袜子", "只"))
        )
        noun = item.split("（")[0]
        prompt = (
            f"盒子里有 {k} 种不同颜色的{item}，每种颜色各有 {per} {unit}。"
            f"闭着眼睛一次摸出，至少要摸出（ ）{unit}才能保证其中有 {m} {unit}颜色相同的{noun}。"
        )
        expl = (
            f"考虑最不利情况：每种颜色都先摸出 {m - 1} {unit}，共摸出 {k} × {m - 1} = {k * (m - 1)} {unit}；"
            f"再多摸 1 {unit}就必定凑齐，所以至少摸出 {ans} {unit}。"
        )
    elif mode == "diff_2":
        c1, c2, c3 = sorted(rng.sample(range(5, 22), 3))
        ans = c3 + 1
        prompt = (
            f"袋子里装有红球 {c1} 个、黄球 {c2} 个、蓝球 {c3} 个，闭着眼睛一次摸出，"
            f"至少要摸出（ ）个才能保证有 2 种不同颜色的球。"
        )
        expl = (
            f"最不利的情况是把数量最多的蓝球 {c3} 个全部摸完，再摸 1 个必定是红球或黄球，"
            f"所以至少要摸出 {c3} + 1 = {ans} 个。"
        )
    elif mode == "asym_same":
        m = rng.randint(3, 5)
        small_c = rng.randint(1, m - 1)
        r = rng.randint(m + 2, m + 12)
        y = rng.randint(m + 2, m + 12)
        ans = (m - 1) + (m - 1) + small_c + 1
        prompt = (
            f"抽屉里有红铅笔 {r} 支、黄铅笔 {y} 支、蓝铅笔 {small_c} 支。"
            f"要想保证一次性拿出 {m} 支同色的铅笔，至少要拿（ ）支。"
        )
        expl = (
            f"最不利情况：蓝铅笔不够 {m} 支全部拿走（{small_c} 支），红、黄铅笔各拿 {m - 1} 支，"
            f"再拿 1 支即可保证凑齐 {m} 支同色，共 {small_c} + {m - 1} + {m - 1} + 1 = {ans} 支。"
        )
    else:
        boxes = rng.randint(4, 12)
        q = rng.randint(2, 7)
        rem = rng.randint(1, boxes - 1)
        items = q * boxes + rem
        ans = q + 1
        prompt = f"把 {items} 本绘本放进 {boxes} 个书箱里，不管怎么放，总有一个书箱里至少放了（ ）本绘本。"
        expl = f"平均分放：{items} ÷ {boxes} = {q}（本）…… {rem}（本），余下的 {rem} 本再放入任意书箱，至少有 {q} + 1 = {ans} 本。"

    return _make_num_question(rng, 6, "抽屉原理", prompt, ans, expl)


def _g6_ratio_motion(rng: random.Random) -> dict:
    mode = rng.choice(("meet_mid", "same_dist", "speed_up", "meet_ratio"))
    if mode == "meet_mid":
        a, b = rng.choice(_COPRIME_PAIRS)
        k = rng.randint(4, 24)
        d = k * (a - b)
        total = 2 * k * (a + b)
        ans = total
        prompt = (
            f"甲、乙两车同时从两地相对开出，甲、乙两车的速度比是 {a}:{b}，两车在距离中点 {d} 千米处相遇。"
            f"两地相距（ ）千米。"
        )
        expl = (
            f"时间相同，路程比等于速度比 {a}:{b}。相遇时甲比乙多行 {2 * d} 千米，"
            f"对应 {a} - {b} = {a - b} 份，每份 {2 * d // (a - b)} 千米，总路程 = {2 * d // (a - b)} × ({a} + {b}) = {ans} 千米。"
        )
    elif mode == "same_dist":
        a, b = rng.choice(_COPRIME_PAIRS)
        k = rng.randint(4, 18)
        t_a = b * k
        t_b = a * k
        if rng.random() < 0.5:
            ans = t_b
            prompt = (
                f"走完同一段路程，小亮和小华的速度比是 {a}:{b}，小亮走完全程用了 {t_a} 分钟，"
                f"小华走完全程需要（ ）分钟。"
            )
            expl = f"路程一定，时间与速度成反比，时间比是 {b}:{a}，每份 {k} 分钟，小华用时 {a} × {k} = {ans} 分钟。"
        else:
            diff_t = abs(t_b - t_a)
            ans = t_a
            prompt = (
                f"从甲村到乙村，客车和货车的速度比是 {a}:{b}，客车比货车少用 {diff_t} 分钟到达，"
                f"客车走完全程用了（ ）分钟。"
            )
            expl = f"时间比是 {b}:{a}，相差 {a - b} 份对应 {diff_t} 分钟，每份 {k} 分钟，客车用时 {b} × {k} = {ans} 分钟。"
    elif mode == "speed_up":
        n = rng.randint(3, 7)
        k = rng.randint(2, 14)
        ans = (n + 1) * k
        prompt = (
            f"爸爸开车从家去公司，如果把车速提高 1/{n}，可以比原计划提前 {k} 分钟到达。"
            f"爸爸原计划从家到公司需要（ ）分钟。"
        )
        expl = (
            f"提速 1/{n} 后，原速与现速之比是 {n}:{n + 1}，走相同路程时间比为 {n + 1}:{n}。"
            f"少用的 1 份时间是 {k} 分钟，所以原计划需要 ({n} + 1) × {k} = {ans} 分钟。"
        )
    else:
        a, b = rng.choice(_COPRIME_PAIRS)
        t = rng.randint(2, 7)
        k = rng.randint(6, 18)
        dist = (a + b) * k * t
        ask_fast = rng.random() < 0.5
        ans = a * k if ask_fast else b * k
        who = "甲车" if ask_fast else "乙车"
        prompt = (
            f"甲、乙两车同时从相距 {dist} 千米的两地相向而行，经过 {t} 小时相遇，"
            f"相遇时甲、乙两车所行路程之比是 {a}:{b}，{who}每小时行（ ）千米。"
        )
        expl = (
            f"两车速度和 = {dist} ÷ {t} = {(a + b) * k} 千米/时，按 {a}:{b} 分配，"
            f"甲速 = {a * k} 千米/时，乙速 = {b * k} 千米/时。"
        )

    return _make_num_question(rng, 6, "比例行程综合", prompt, ans, expl)


_GRADE_GENERATORS: dict[int, tuple[_GeneratorFn, ...]] = {
    1: (_g1_pattern, _g1_queue, _g1_balance),
    2: (_g2_shape_sub, _g2_reverse, _g2_intervals),
    3: (_g3_sum_diff, _g3_sum_diff_mult, _g3_tree_planting, _g3_cycle_remainder),
    4: (_g4_chicken_rabbit, _g4_surplus_deficit, _g4_arith_seq, _g4_inclusion_exclusion),
    5: (_g5_meet_chase, _g5_train_boat, _g5_divisibility, _g5_cow_grass),
    6: (_g6_engineering, _g6_concentration_profit, _g6_pigeonhole, _g6_ratio_motion),
}


def generate_math_olympiad(
    grade: int,
    count: int = 10,
    rng: random.Random | None = None,
) -> list[dict]:
    """Generate `count` unique parameterized olympiad math questions for `grade` (1..6)."""
    if not _is_valid_int(grade) or not (1 <= grade <= 6):
        raise ValueError(f"Invalid grade: {grade!r}. Expected an int between 1 and 6.")
    if not _is_valid_int(count) or not (1 <= count <= _MAX_GENERATE_COUNT):
        raise ValueError(
            f"Invalid count: {count!r}. Expected an int between 1 and {_MAX_GENERATE_COUNT}."
        )

    local_rng = rng if rng is not None else random.Random()
    generators = list(_GRADE_GENERATORS[grade])

    round_gens: list[_GeneratorFn] = []
    questions: list[dict] = []
    seen_prompts: set[str] = set()
    seen_ids: set[str] = set()

    for _ in range(count):
        if not round_gens:
            round_gens = list(generators)
            local_rng.shuffle(round_gens)
        primary_gen = round_gens.pop()
        created: dict | None = None
        for attempt in range(50):
            gen = primary_gen if attempt < 25 else local_rng.choice(generators)
            candidate = gen(local_rng)
            if candidate["prompt"] not in seen_prompts and candidate["id"] not in seen_ids:
                seen_prompts.add(candidate["prompt"])
                seen_ids.add(candidate["id"])
                created = candidate
                break
        if created is None:
            raise RuntimeError(
                f"Failed to generate unique olympiad question for grade={grade}"
            )
        questions.append(created)

    return questions
