"""Parameterized math core question generator for grades 1-6."""

from __future__ import annotations

from decimal import Decimal
from fractions import Fraction
import json
import math
import random
from typing import Callable

from backend.models import build_unique_options, make_question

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

_ITEM_UNITS: tuple[tuple[str, str], ...] = (
    ("个", "苹果"),
    ("支", "铅笔"),
    ("本", "故事书"),
    ("颗", "糖果"),
    ("张", "贴纸"),
    ("个", "气球"),
    ("块", "橡皮"),
    ("本", "练习本"),
)

_BOX_ITEM_UNITS: tuple[tuple[str, str], ...] = (
    ("支", "铅笔"),
    ("颗", "糖果"),
    ("块", "橡皮"),
    ("个", "苹果"),
    ("张", "贴纸"),
)

_BAG_ITEM_UNITS: tuple[tuple[str, str], ...] = (
    ("个", "苹果"),
    ("颗", "糖果"),
    ("块", "橡皮"),
    ("支", "铅笔"),
    ("张", "贴纸"),
)

_REWARD_ITEM_UNITS: tuple[tuple[str, str], ...] = (
    ("朵", "小红花"),
    ("颗", "星星"),
    ("枚", "徽章"),
    ("张", "贴纸"),
)

_COLORED_ITEM_UNITS: tuple[tuple[str, str], ...] = (
    ("个", "气球"),
    ("支", "铅笔"),
    ("颗", "糖果"),
    ("朵", "纸花"),
    ("张", "彩纸"),
)

_WEIGHT_ITEMS: tuple[str, ...] = ("大米", "面粉", "苹果", "黄豆", "白糖")

_MAX_GENERATE_COUNT = 60

_PRIMES_100: tuple[int, ...] = (
    2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47,
    53, 59, 61, 67, 71, 73, 79, 83, 89, 97,
)
_COMPOSITES_100: tuple[int, ...] = tuple(
    n for n in range(4, 100) if n not in _PRIMES_100
)
_TRICKY_COMPOSITES: tuple[int, ...] = (
    9, 15, 21, 25, 27, 33, 35, 39, 45, 49, 51, 55, 57, 63, 65, 69, 75, 77, 81, 85, 87, 91, 93, 95, 99,
)

_PI = Decimal("3.14")

_GeneratorFn = Callable[[random.Random, str], dict]


def _is_valid_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _fmt_dec(val: Decimal) -> str:
    """Format a Decimal cleanly without scientific notation or trailing zeros."""
    text = format(val, "f")
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return "0" if text in ("-0", "") else text


def _decimal_places(val: Decimal) -> int:
    """Return the number of decimal places in the canonical Decimal representation."""
    text = _fmt_dec(val)
    return len(text.split(".")[1]) if "." in text else 0


def _fmt_rmb_yj(total_jiao: int) -> str:
    """Format an integer amount in jiao as 'X元Y角', 'X元', or 'Y角'."""
    yuan, jiao = divmod(total_jiao, 10)
    if yuan == 0:
        return f"{jiao}角"
    if jiao == 0:
        return f"{yuan}元"
    return f"{yuan}元{jiao}角"


def _fmt_frac(val: Fraction) -> str:
    """Format a reduced Fraction as 'a/b' or integer string."""
    return str(val)


def _visual_key(visual: dict | None) -> str | None:
    if visual is None:
        return None
    return json.dumps(visual, sort_keys=True, ensure_ascii=False)


def _next_id(grade: int, rng: random.Random) -> str:
    return f"math-g{grade}-{rng.getrandbits(32):08x}"


def _int_distractors(
    ans: int,
    rng: random.Random,
    *,
    min_val: int = 0,
    offsets: tuple[int, ...] = (1, -1, 2, -2, 3, -3, 5, -5, 10, -10),
) -> list[str]:
    pool = [ans + d for d in offsets if ans + d >= min_val and ans + d != ans]
    rng.shuffle(pool)
    return [str(v) for v in pool]


def _dec_distractors(
    ans: Decimal,
    rng: random.Random,
    *,
    step: Decimal = Decimal("0.1"),
    min_val: Decimal = Decimal("0"),
) -> list[str]:
    candidates: list[Decimal] = [
        ans + step,
        ans - step,
        ans + step * 2,
        ans - step * 2,
        ans + Decimal("1"),
        ans - Decimal("1"),
        ans + Decimal("10"),
        ans - Decimal("10"),
    ]
    if ans != Decimal("0"):
        candidates.append(ans * Decimal("10"))
        if ans >= Decimal("1"):
            candidates.append(ans / Decimal("10"))
    valid = [v for v in candidates if v >= min_val and v != ans]
    rng.shuffle(valid)
    return [_fmt_dec(v) for v in valid]


def _frac_distractors(
    ans: Fraction, rng: random.Random, *, proper_only: bool = False
) -> list[str]:
    num, den = ans.numerator, ans.denominator
    candidates: list[Fraction] = []
    if not proper_only and num > 0 and den > 1:
        candidates.append(Fraction(den, num))
    for dn in (-2, -1, 1, 2, 3):
        if num + dn > 0:
            candidates.append(Fraction(num + dn, den))
    dd_offsets = (-2, -1, 1, 2, 3, 4) if proper_only else (-1, 1, 2)
    for dd in dd_offsets:
        if den + dd >= 2:
            candidates.append(Fraction(num, den + dd))

    if proper_only:
        filtered = [f for f in candidates if f != ans and Fraction(0) < f < Fraction(1)]
        if len(set(filtered)) < 6:
            for d in range(3, 12):
                for n in range(1, d):
                    cand = Fraction(n, d)
                    if cand != ans:
                        filtered.append(cand)
        candidates = list(dict.fromkeys(filtered))
    else:
        candidates = [f for f in candidates if f != ans]

    rng.shuffle(candidates)
    return [_fmt_frac(f) for f in candidates]


def _make_sc(
    rng: random.Random,
    grade: int,
    category: str,
    difficulty: str,
    prompt: str,
    correct: str,
    candidates: list[str],
    explanation: str,
    *,
    visual: dict | None = None,
) -> dict:
    options = build_unique_options(correct, candidates)
    rng.shuffle(options)
    return make_question(
        qid=_next_id(grade, rng),
        grade=grade,
        subject="math",
        category=category,
        difficulty=difficulty,
        question_type="single_choice",
        prompt=prompt,
        options=options,
        answer=correct,
        explanation=explanation,
        visual=visual,
    )


def _make_fb(
    rng: random.Random,
    grade: int,
    category: str,
    difficulty: str,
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
        difficulty=difficulty,
        question_type="fill_blank",
        prompt=prompt,
        options=[],
        answer=answer,
        acceptable_answers=acceptable_answers,
        explanation=explanation,
    )


def _make_tf(
    rng: random.Random,
    grade: int,
    category: str,
    difficulty: str,
    prompt: str,
    is_true: bool,
    explanation: str,
) -> dict:
    return make_question(
        qid=_next_id(grade, rng),
        grade=grade,
        subject="math",
        category=category,
        difficulty=difficulty,
        question_type="true_false",
        prompt=prompt,
        options=["对", "错"],
        answer="对" if is_true else "错",
        explanation=explanation,
    )


def _make_num_question(
    rng: random.Random,
    grade: int,
    category: str,
    difficulty: str,
    prompt: str,
    answer_str: str,
    distractors: list[str],
    explanation: str,
    *,
    acceptable_answers: list[str] | None = None,
) -> dict:
    if rng.random() < 0.6:
        return _make_sc(
            rng, grade, category, difficulty, prompt, answer_str, distractors, explanation
        )
    return _make_fb(
        rng,
        grade,
        category,
        difficulty,
        prompt,
        answer_str,
        explanation,
        acceptable_answers=acceptable_answers,
    )


def _smallest_factor(n: int) -> int:
    """Return the smallest factor >= 2 of integer `n` (where `n >= 2`)."""
    for f in range(2, math.isqrt(n) + 1):
        if n % f == 0:
            return f
    return n


def _pick_scene_unit(rng: random.Random) -> tuple[str, str, str]:
    unit, item = rng.choice(_ITEM_UNITS)
    return rng.choice(_NAMES), unit, item


# ---------------------------------------------------------------------------
# Grade 1 generators
# ---------------------------------------------------------------------------


def _g1_within_20(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        is_add = rng.random() < 0.55
        if is_add:
            a = rng.randint(5, 9)
            b = rng.randint(11 - a, 9)
            ans = a + b
            if rng.random() < 0.5:
                prompt = f"计算：{a} + {b} = （ ）"
            else:
                name, unit, item = _pick_scene_unit(rng)
                prompt = f"{name}原来有 {a} {unit}{item}，又拿来 {b} {unit}，现在一共有（ ）{unit}{item}。"
            expl = f"把 {b} 分成 {10 - a} 和 {b - (10 - a)}，{a} + {10 - a} = 10，10 + {b - (10 - a)} = {ans}。"
        else:
            total = rng.randint(11, 18)
            b = rng.randint(max(2, total - 9), 9)
            ans = total - b
            if rng.random() < 0.5:
                prompt = f"计算：{total} - {b} = （ ）"
            else:
                name, unit, item = _pick_scene_unit(rng)
                prompt = f"桌上有 {total} {unit}{item}，{name}拿走了 {b} {unit}，还剩（ ）{unit}{item}。"
            expl = f"用破十法：10 - {b} = {10 - b}，{10 - b} + {total - 10} = {ans}。"
        return _make_num_question(
            rng, 1, "20以内加减法", difficulty, prompt, str(ans), _int_distractors(ans, rng), expl
        )

    # advanced: 20以内连加连减混合或求未知加数
    mode = rng.choice(("mix", "unknown"))
    if mode == "mix":
        a = rng.randint(6, 12)
        b = rng.randint(4, 20 - a)
        mid = a + b
        c = rng.randint(2, min(9, mid))
        ans = mid - c
        prompt = f"计算：{a} + {b} - {c} = （ ）"
        expl = f"按从左到右的顺序计算：{a} + {b} = {mid}，{mid} - {c} = {ans}。"
    else:
        ans = rng.randint(4, 12)
        b = rng.randint(4, 20 - ans)
        total = ans + b
        prompt = f"填出括号里的数：（ ） + {b} = {total}"
        expl = f"想 {total} 减 {b}，{total} - {b} = {ans}。"
    return _make_num_question(
        rng, 1, "20以内加减法", difficulty, prompt, str(ans), _int_distractors(ans, rng), expl
    )


def _g1_within_100(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        if rng.random() < 0.5:
            t1, u1 = rng.randint(1, 7), rng.randint(1, 7)
            t2 = rng.randint(1, 9 - t1)
            u2 = rng.randint(0, 9 - u1)
            a, b = t1 * 10 + u1, t2 * 10 + u2
            ans = a + b
            prompt = f"计算：{a} + {b} = （ ）"
            expl = f"个位 {u1} + {u2} = {u1 + u2}，十位 {t1 * 10} + {t2 * 10} = {(t1 + t2) * 10}，合起来是 {ans}。"
        else:
            t1, u1 = rng.randint(3, 9), rng.randint(2, 9)
            t2, u2 = rng.randint(1, t1 - 1), rng.randint(1, u1)
            a, b = t1 * 10 + u1, t2 * 10 + u2
            ans = a - b
            prompt = f"计算：{a} - {b} = （ ）"
            expl = f"个位 {u1} - {u2} = {u1 - u2}，十位 {t1 * 10} - {t2 * 10} = {(t1 - t2) * 10}，结果是 {ans}。"
    else:
        if rng.random() < 0.5:
            t1, u1 = rng.randint(1, 6), rng.randint(4, 9)
            t2, u2 = rng.randint(1, 8 - t1), rng.randint(10 - u1, 9)
            a, b = t1 * 10 + u1, t2 * 10 + u2
            ans = a + b
            if rng.random() < 0.5:
                prompt = f"计算：{a} + {b} = （ ）"
            else:
                name = rng.choice(_NAMES)
                prompt = f"图书角有 {a} 本故事书，{name}又捐了 {b} 本，现在共有（ ）本。"
            expl = f"个位 {u1} + {u2} = {u1 + u2} 向十位进 1，十位 {t1} + {t2} + 1 = {t1 + t2 + 1}，得 {ans}。"
        else:
            t1, u1 = rng.randint(4, 9), rng.randint(1, 7)
            t2, u2 = rng.randint(1, t1 - 2), rng.randint(u1 + 1, 9)
            a, b = t1 * 10 + u1, t2 * 10 + u2
            ans = a - b
            if rng.random() < 0.5:
                prompt = f"计算：{a} - {b} = （ ）"
            else:
                name = rng.choice(_NAMES)
                prompt = f"{name}折了 {a} 颗纸星星，送出 {b} 颗，还剩（ ）颗。"
            expl = f"个位 {u1} 不够减 {u2}，从十位借 1 当 10，{10 + u1} - {u2} = {10 + u1 - u2}，十位剩 {t1 - 1 - t2}，得 {ans}。"
    return _make_num_question(
        rng, 1, "100以内加减法", difficulty, prompt, str(ans), _int_distractors(ans, rng), expl
    )


def _g1_rmb(rng: random.Random, difficulty: str) -> dict:
    name, unit, item = _pick_scene_unit(rng)
    if difficulty == "basic":
        mode = rng.choice(("yuan_jiao_to_jiao", "jiao_to_yuan", "jiao_to_fen"))
        if mode == "yuan_jiao_to_jiao":
            y = rng.randint(1, 9)
            j = rng.randint(1, 9)
            ans = y * 10 + j
            prompt = f"人民币换算：{y}元{j}角 = （ ）角。"
            expl = f"1元 = 10角，{y}元 = {y * 10}角，再加上 {j}角，一共是 {ans}角。"
        elif mode == "jiao_to_yuan":
            y = rng.randint(2, 9)
            prompt = f"人民币换算：{y * 10}角 = （ ）元。"
            ans = y
            expl = f"10角 = 1元，{y * 10}角里面有 {y} 个 10角，所以是 {y}元。"
        else:
            j = rng.randint(2, 9)
            ans = j * 10
            prompt = f"人民币换算：{j}角 = （ ）分。"
            expl = f"1角 = 10分，{j}角 = {ans}分。"
        return _make_num_question(
            rng, 1, "人民币换算", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl
        )

    # advanced: 购物找零或复合换算
    mode = rng.choice(("change", "sum_yj", "to_fen"))
    if mode == "change":
        yuan = rng.randint(2, 5)
        price_jiao = rng.randint(3, yuan * 10 - 2)
        ans = yuan * 10 - price_jiao
        price_str = _fmt_rmb_yj(price_jiao)
        prompt = f"{name}买一{unit}{item}花了 {price_str}，付了 {yuan}元，应找回（ ）角。"
        expl = f"{yuan}元 = {yuan * 10}角，{yuan * 10}角 - {price_jiao}角 = {ans}角。"
        return _make_num_question(
            rng, 1, "人民币换算", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl
        )
    if mode == "sum_yj":
        non_ten = [x for x in range(11, 49) if x % 10 != 0]
        j1 = rng.choice(non_ten)
        j2 = rng.choice(non_ten)
        total = j1 + j2
        s1 = _fmt_rmb_yj(j1)
        s2 = _fmt_rmb_yj(j2)
        ans_str = _fmt_rmb_yj(total)
        cand_totals = [
            total + 10,
            max(1, total - 10),
            total + 2,
            max(1, total - 2),
            total + 5,
            max(1, total - 5),
        ]
        cands = [_fmt_rmb_yj(t) for t in cand_totals if t != total]
        rng.shuffle(cands)
        prompt = f"一支水彩笔 {s1}，一{unit}{item} {s2}，一共需要（ ）。"
        expl = f"{s1} = {j1}角，{s2} = {j2}角，合计 {total}角，即 {ans_str}。"
        return _make_sc(rng, 1, "人民币换算", difficulty, prompt, ans_str, cands, expl)

    y = rng.randint(1, 5)
    j = rng.randint(1, 9)
    f = rng.randint(1, 9)
    ans = y * 100 + j * 10 + f
    prompt = f"人民币换算：{y}元{j}角{f}分 = （ ）分。"
    expl = f"{y}元 = {y * 100}分，{j}角 = {j * 10}分，合起来是 {ans}分。"
    return _make_num_question(
        rng, 1, "人民币换算", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl
    )


def _g1_compare(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        a = rng.randint(4, 9)
        b = rng.randint(3, 9)
        lhs = a + b
        delta = rng.choice((-3, -2, -1, 0, 1, 2, 3))
        rhs = lhs + delta
        if rng.random() < 0.5:
            shown_op = rng.choice(("＞", "＜", "＝"))
            actual_op = "＞" if lhs > rhs else ("＜" if lhs < rhs else "＝")
            prompt = f"判断大小关系是否正确：{a} + {b} {shown_op} {rhs}。"
            expl = f"先算左边：{a} + {b} = {lhs}，{lhs} {actual_op} {rhs}，所以原题{'正确' if shown_op == actual_op else '错误'}。"
            return _make_tf(rng, 1, "比大小", difficulty, prompt, shown_op == actual_op, expl)

        # single_choice: 选出得数最大的算式
        vals: list[tuple[str, int]] = []
        used_totals: set[int] = set()
        while len(vals) < 4:
            x = rng.randint(5, 18)
            y = rng.randint(2, 9)
            if rng.random() < 0.5:
                expr, total = f"{x} + {y}", x + y
            else:
                if x <= y:
                    continue
                expr, total = f"{x} - {y}", x - y
            if total not in used_totals:
                used_totals.add(total)
                vals.append((expr, total))
        best_expr, best_val = max(vals, key=lambda pair: pair[1])
        prompt = "下面哪道算式的得数最大？"
        expl = "、".join(f"{e}={v}" for e, v in vals) + f"，其中 {best_val} 最大，所以选 {best_expr}。"
        return _make_sc(
            rng, 1, "比大小", difficulty, prompt, best_expr, [e for e, _ in vals], expl
        )

    # advanced: 两边都是100以内算式比大小
    a1, a2 = rng.randint(18, 49), rng.randint(12, 39)
    b1 = rng.randint(55, 92)
    b2 = rng.randint(11, 35)
    lhs, rhs = a1 + a2, b1 - b2
    actual_op = "＞" if lhs > rhs else ("＜" if lhs < rhs else "＝")
    shown_op = rng.choice(("＞", "＜"))
    prompt = f"判断大小关系是否正确：{a1} + {a2} {shown_op} {b1} - {b2}。"
    expl = f"左边 {a1} + {a2} = {lhs}，右边 {b1} - {b2} = {rhs}，{lhs} {actual_op} {rhs}。"
    return _make_tf(rng, 1, "比大小", difficulty, prompt, shown_op == actual_op, expl)


def _g1_clock(rng: random.Random, difficulty: str) -> dict:
    name = rng.choice(_NAMES)
    h = rng.randint(1, 12)
    if difficulty == "basic":
        m = rng.choice((0, 0, 30))
    else:
        m = rng.choice((30, 30, 0))

    ans = f"{h}:{m:02d}"
    next_h = (h % 12) + 1
    prev_h = 12 if h == 1 else h - 1
    other_m = 30 if m == 0 else 0

    candidates = [
        f"{h}:{other_m:02d}",
        f"{next_h}:{m:02d}",
        f"{prev_h}:{m:02d}",
        f"{next_h}:{other_m:02d}",
        f"{(h + 5) % 12 + 1}:{m:02d}",
    ]
    rng.shuffle(candidates)
    prompts = (
        "请看钟面，现在是几时几分？",
        "观察图中的钟表，它表示的时刻是（ ）。",
        f"{name}看了一下墙上的钟，钟面显示的时刻是（ ）。",
        "下面哪个时间与图中的钟面时刻一致？",
    )
    prompt = rng.choice(prompts)
    if m == 0:
        expl = f"分针指向12，时针指向{h}，所以钟面上的时刻是 {ans}（{h}时）。"
    else:
        expl = f"分针指向6（表示30分），时针在{h}和{next_h}中间，所以钟面上的时刻是 {ans}（{h}时半）。"

    return _make_sc(
        rng,
        1,
        "认识钟表",
        difficulty,
        prompt,
        ans,
        candidates,
        expl,
        visual={"type": "clock", "hour": h, "minute": m},
    )


def _g1_place_value_position(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        mode = rng.choice(("compose", "decompose", "neighbor", "solid_shape"))
        if mode == "compose":
            tens = rng.randint(1, 9)
            ones = rng.randint(1, 9)
            ans = tens * 10 + ones
            prompt = f"一个两位数，由 {tens} 个十和 {ones} 个一组成，这个数是（ ）。"
            expl = f"{tens} 个十是 {tens * 10}，{ones} 个一是 {ones}，合起来是 {ans}。"
            return _make_num_question(
                rng, 1, "数的组成与位置", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=10), expl
            )
        if mode == "decompose":
            tens = rng.randint(2, 9)
            ones = rng.randint(1, 9)
            n = tens * 10 + ones
            prompt = f"数 {n} 里面有（ ）个十和 {ones} 个一。"
            expl = f"{n} 的十位上是 {tens}，表示 {tens} 个十；个位上是 {ones}，表示 {ones} 个一。"
            return _make_num_question(
                rng, 1, "数的组成与位置", difficulty, prompt, str(tens), _int_distractors(tens, rng, min_val=1), expl
            )
        if mode == "neighbor":
            n = rng.randint(12, 89)
            if rng.random() < 0.5:
                ans = n + 1
                prompt = f"与 {n} 相邻的两个数中，较大的一个数是（ ）。"
                expl = f"与 {n} 相邻的两个数是 {n - 1} 和 {n + 1}，较大的是 {ans}。"
            else:
                ans = n - 1
                prompt = f"与 {n} 相邻的两个数中，较小的一个数是（ ）。"
                expl = f"与 {n} 相邻的两个数是 {n - 1} 和 {n + 1}，较小的是 {ans}。"
            return _make_num_question(
                rng, 1, "数的组成与位置", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl
            )
        shape_item = rng.choice((
            ("六个面都是完全相同的正方形，这个立体图形是（ ）。", "正方体", ("长方体", "圆柱", "球"), "正方体的 6 个面都是大小相等的正方形。"),
            ("可以向各个方向自由滚动的立体图形是（ ）。", "球", ("正方体", "长方体", "圆柱"), "球没有平面，可以向任意方向滚动。"),
            ("上下两个底面是同样大小的圆，放倒后能滚动的立体图形是（ ）。", "圆柱", ("正方体", "长方体", "球"), "圆柱上下两个面是圆，侧面弯曲，放倒可以滚动。"),
            ("有 6 个面，每个面一般是长方形（特殊情况有两个面是正方形）的立体图形是（ ）。", "长方体", ("正方体", "圆柱", "球"), "长方体有 6 个平平的面。"),
        ))
        return _make_sc(rng, 1, "数的组成与位置", difficulty, shape_item[0], shape_item[1], list(shape_item[2]), shape_item[3])

    # advanced
    mode = rng.choice(("queue", "cards_diff", "digit_diff"))
    if mode == "queue":
        front = rng.randint(3, 14)
        back = rng.randint(3, 14)
        ans = front + back - 1
        name = rng.choice(_NAMES)
        prompt = f"同学们排成一队做早操，从前往后数{name}排第 {front}，从后往前数{name}排第 {back}，这一队一共有（ ）人。"
        expl = f"{name}被数了两次，所以总人数 = {front} + {back} - 1 = {ans}（人）。"
        return _make_num_question(
            rng, 1, "数的组成与位置", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl
        )
    if mode == "cards_diff":
        d1, d2 = sorted(rng.sample(range(1, 10), 2))
        big = d2 * 10 + d1
        small = d1 * 10 + d2
        ans = big - small
        prompt = f"用数字卡片 {d1} 和 {d2} 组成不同的两位数，其中最大数与最小数相差（ ）。"
        expl = f"最大两位数是 {big}，最小两位数是 {small}，相差 {big} - {small} = {ans}。"
        return _make_num_question(
            rng, 1, "数的组成与位置", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl
        )
    ones = rng.randint(1, 5)
    diff = rng.randint(1, 9 - ones)
    tens = ones + diff
    ans = tens * 10 + ones
    prompt = f"一个两位数，个位上的数字是 {ones}，十位上的数字比个位多 {diff}，这个两位数是（ ）。"
    expl = f"十位数字是 {ones} + {diff} = {tens}，个位是 {ones}，所以这个两位数是 {ans}。"
    return _make_num_question(
        rng, 1, "数的组成与位置", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=10), expl
    )


# ---------------------------------------------------------------------------
# Grade 2 generators
# ---------------------------------------------------------------------------


def _g2_table_mul_div(rng: random.Random, difficulty: str) -> dict:
    a = rng.randint(2, 9)
    b = rng.randint(2, 9)
    prod = a * b
    if difficulty == "basic":
        roll = rng.random()
        if roll < 0.38:
            ans = prod
            prompt = f"计算：{a} × {b} = （ ）"
            expl = f"根据乘法口诀，{a} × {b} = {prod}。"
        elif roll < 0.72:
            ans = b
            prompt = f"计算：{prod} ÷ {a} = （ ）"
            expl = f"想乘法口诀：{a} × {b} = {prod}，所以 {prod} ÷ {a} = {b}。"
        else:
            repeat_terms = " + ".join(str(a) for _ in range(b))
            ans = b
            prompt = f"把加法算式 {repeat_terms} 改写成乘法算式：{a} × （ ）。"
            expl = f"有 {b} 个 {a} 相加，改写成乘法算式是 {a} × {b}。"
        return _make_num_question(
            rng, 2, "表内乘除法", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl
        )

    # advanced: 乘加/乘减/倍数应用题
    roll = rng.random()
    if roll < 0.35:
        c = rng.randint(5, 28)
        ans = prod + c
        prompt = f"计算：{a} × {b} + {c} = （ ）"
        expl = f"先算乘法 {a} × {b} = {prod}，再算加法 {prod} + {c} = {ans}。"
    elif roll < 0.68:
        name = rng.choice(_NAMES)
        unit, item = rng.choice(_BOX_ITEM_UNITS)
        c = rng.randint(2, prod - 1)
        ans = prod - c
        prompt = f"{name}有 {a} 盒{item}，每盒 {b} {unit}，分出去 {c} {unit}后还剩（ ）{unit}。"
        expl = f"先算一共有 {a} × {b} = {prod} {unit}，再减去分出去的 {c} {unit}，还剩 {ans} {unit}。"
    else:
        n1, n2 = rng.sample(_NAMES, 2)
        unit, item = rng.choice(_REWARD_ITEM_UNITS)
        if rng.random() < 0.5:
            ans = prod
            prompt = f"{n1}收集了 {a} {unit}{item}，{n2}收集的数量是{n1}的 {b} 倍，{n2}收集了（ ）{unit}{item}。"
            expl = f"求 {a} 的 {b} 倍是多少，用乘法：{a} × {b} = {prod}（{unit}）。"
        else:
            ans = b
            prompt = f"{n1}有 {prod} {unit}{item}，{n2}有 {a} {unit}{item}，{n1}的数量是{n2}的（ ）倍。"
            expl = f"求一个数是另一个数的几倍，用除法：{prod} ÷ {a} = {b}。"
    return _make_num_question(
        rng, 2, "表内乘除法", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl
    )


def _g2_within_10000(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        a = rng.randint(12, 65) * 10
        b = rng.randint(10, 32) * 10
        if rng.random() < 0.5:
            ans = a + b
            prompt = f"计算：{a} + {b} = （ ）"
            expl = f"看作 {a // 10} 个十加 {b // 10} 个十，得 {ans // 10} 个十，即 {ans}。"
        else:
            big, small = max(a, b) + 100, min(a, b)
            ans = big - small
            prompt = f"计算：{big} - {small} = （ ）"
            expl = f"{big} - {small} = {ans}。"
    else:
        kind = rng.choice(("add", "sub", "two_step"))
        if kind == "add":
            a = rng.randint(1235, 5879)
            b = rng.randint(1148, 3986)
            ans = a + b
            prompt = f"计算：{a} + {b} = （ ）"
            expl = f"相同数位对齐相加，注意满十进一，{a} + {b} = {ans}。"
        elif kind == "sub":
            a = rng.randint(3200, 9500)
            b = rng.randint(1156, a - 150)
            ans = a - b
            prompt = f"计算：{a} - {b} = （ ）"
            expl = f"相同数位对齐相减，不够减时向前一位借一当十，{a} - {b} = {ans}。"
        else:
            name, unit, item = _pick_scene_unit(rng)
            a = rng.randint(18, 65)
            b = rng.randint(12, 45)
            c = rng.randint(5, a + b - 5)
            ans = a + b - c
            prompt = f"商店原有 {a} {unit}{item}，又运来 {b} {unit}，{name}买走了 {c} {unit}，现在还剩（ ）{unit}{item}。"
            expl = f"先算一共有 {a} + {b} = {a + b} {unit}，再减去买走的 {c} {unit}，还剩 {ans} {unit}。"
    return _make_num_question(
        rng,
        2,
        "万以内加减法",
        difficulty,
        prompt,
        str(ans),
        _int_distractors(ans, rng, min_val=1, offsets=(10, -10, 100, -100, 1, -1, 20, -20)),
        expl,
    )


def _g2_remainder_div(rng: random.Random, difficulty: str) -> dict:
    d = rng.randint(3, 9)
    q = rng.randint(2, 6 if difficulty == "basic" else 9)
    r = rng.randint(1, d - 1)
    n = d * q + r

    if difficulty == "basic":
        roll = rng.random()
        if roll < 0.35:
            prompt = f"在算式 {n} ÷ {d} 中，得到的商是（ ）。"
            ans = q
            expl = f"因为 {d} × {q} = {d * q}，{n} - {d * q} = {r}（余数 {r} ＜ {d}），所以商是 {q}。"
        elif roll < 0.7:
            prompt = f"在算式 {n} ÷ {d} 中，得到的余数是（ ）。"
            ans = r
            expl = f"因为 {d} × {q} = {d * q}，{n} - {d * q} = {r}，所以余数是 {r}。"
        else:
            prompt = f"在有余数的除法算式 □ ÷ {d} = {q} …… 余数 中，余数最大是（ ）。"
            ans = d - 1
            expl = f"在有余数的除法里，余数必须小于除数 {d}，所以余数最大是 {d} - 1 = {ans}。"
        return _make_num_question(
            rng, 2, "有余数除法", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=0), expl
        )

    # advanced: single_choice 问商和余数，或反求被除数，或应用题清晰问余数/商
    roll = rng.random()
    if roll < 0.4:
        name, unit, item = _pick_scene_unit(rng)
        correct = f"商 {q}，余 {r}"
        cands = [
            f"商 {max(1, q - 1)}，余 {r + d}",
            f"商 {q + 1}，余 {r}",
            f"商 {q}，余 {r + 1 if r + 1 < d else r - 1}",
            f"商 {max(1, q - 1)}，余 {r}",
        ]
        rng.shuffle(cands)
        prompt = f"{name}要把 {n} {unit}{item}平均分给 {d} 个小朋友，下面哪一项表示每人分到的数量和剩余数量？"
        expl = f"{n} ÷ {d} = {q}（{unit}）…… {r}（{unit}），即商 {q}，余 {r}。"
        return _make_sc(rng, 2, "有余数除法", difficulty, prompt, correct, cands, expl)
    if roll < 0.7:
        prompt = f"在有余数除法算式 □ ÷ {d} = {q} …… {r} 中，被除数 □ 是（ ）。"
        expl = f"被除数 = 除数 × 商 + 余数 = {d} × {q} + {r} = {n}。"
        return _make_num_question(
            rng, 2, "有余数除法", difficulty, prompt, str(n), _int_distractors(n, rng, min_val=1), expl
        )

    unit, item = rng.choice(_BAG_ITEM_UNITS)
    prompt = f"有 {n} {unit}{item}，每 {d} {unit}装一袋，装完所有整袋后还剩（ ）{unit}。"
    expl = f"{n} ÷ {d} = {q}（袋）…… {r}（{unit}），求装完整袋后剩余的数量即求余数，还剩 {r} {unit}。"
    return _make_num_question(
        rng, 2, "有余数除法", difficulty, prompt, str(r), _int_distractors(r, rng, min_val=0), expl
    )


def _g2_units(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        if rng.random() < 0.25:
            est = rng.choice((
                ("一袋食盐大约重 500（ ）。", "克", ("千克", "米", "厘米"), "一袋食盐通常重 500 克，合半千克。"),
                ("一个普通鸡蛋大约重 55（ ）。", "克", ("千克", "分米", "米"), "单个鸡蛋较轻，一般用“克”作单位，约 50～60 克。"),
                ("一名二年级小学生大约重 28（ ）。", "千克", ("克", "米", "厘米"), "人的体重一般用“千克”作单位，约 25～35 千克。"),
                ("一头成年黄牛大约重 400（ ）。", "千克", ("克", "厘米", "分米"), "较重物体的质量用“千克”作单位。"),
                ("一根新铅笔大约长 18（ ）。", "厘米", ("米", "千克", "克"), "文具长度通常用“厘米”作单位。"),
                ("教室的门大约高 2（ ）。", "米", ("厘米", "毫米", "千克"), "门高约 2 米。"),
            ))
            return _make_sc(rng, 2, "长度与质量换算", difficulty, est[0], est[1], list(est[2]), est[3])
        kind = rng.choice(("m_cm", "m_dm", "dm_cm", "cm_m", "kg_g", "g_kg"))
        if kind == "m_cm":
            m = rng.randint(2, 20)
            ans = m * 100
            template = rng.choice((
                "单位换算：{m}米 = （ ）厘米。",
                "一根绳子长 {m} 米，合（ ）厘米。",
                "一条彩带长 {m} 米，也就是（ ）厘米。",
            ))
            prompt = template.format(m=m)
            expl = f"1米 = 100厘米，{m}米 = {ans}厘米。"
        elif kind == "m_dm":
            m = rng.randint(2, 25)
            ans = m * 10
            template = rng.choice((
                "单位换算：{m}米 = （ ）分米。",
                "教室的走廊长 {m} 米，合（ ）分米。",
                "一段篱笆长 {m} 米，也就是（ ）分米。",
            ))
            prompt = template.format(m=m)
            expl = f"1米 = 10分米，{m}米 = {ans}分米。"
        elif kind == "dm_cm":
            dm = rng.randint(2, 30)
            ans = dm * 10
            template = rng.choice((
                "单位换算：{dm}分米 = （ ）厘米。",
                "一根木条长 {dm} 分米，合（ ）厘米。",
                "一条长凳长 {dm} 分米，也就是（ ）厘米。",
            ))
            prompt = template.format(dm=dm)
            expl = f"1分米 = 10厘米，{dm}分米 = {ans}厘米。"
        elif kind == "cm_m":
            m = rng.randint(2, 20)
            cm = m * 100
            ans = m
            template = rng.choice((
                "单位换算：{cm}厘米 = （ ）米。",
                "一条塑胶跑道段长 {cm} 厘米，合（ ）米。",
            ))
            prompt = template.format(cm=cm)
            expl = f"100厘米 = 1米，{cm}厘米 = {m}米。"
        elif kind == "kg_g":
            kg = rng.randint(2, 15)
            ans = kg * 1000
            item = rng.choice(_WEIGHT_ITEMS)
            template = rng.choice((
                "单位换算：{kg}千克 = （ ）克。",
                "一袋{item}重 {kg} 千克，合（ ）克。",
            ))
            prompt = template.format(kg=kg, item=item)
            expl = f"1千克 = 1000克，{kg}千克 = {ans}克。"
        else:
            kg = rng.randint(2, 15)
            g = kg * 1000
            ans = kg
            item = rng.choice(_WEIGHT_ITEMS)
            template = rng.choice((
                "单位换算：{g}克 = （ ）千克。",
                "一箱{item}重 {g} 克，合（ ）千克。",
            ))
            prompt = template.format(g=g, item=item)
            expl = f"1000克 = 1千克，{g}克 = {kg}千克。"
    else:
        kind = rng.choice(("m_dm_to_cm", "kg_sub_g", "cm_add_to_m"))
        if kind == "m_dm_to_cm":
            m = rng.randint(1, 6)
            dm = rng.randint(1, 9)
            ans = m * 100 + dm * 10
            prompt = f"单位换算：{m}米{dm}分米 = （ ）厘米。"
            expl = f"{m}米 = {m * 100}厘米，{dm}分米 = {dm * 10}厘米，合起来是 {ans}厘米。"
        elif kind == "kg_sub_g":
            kg = rng.randint(2, 5)
            g = rng.randint(15, 85) * 10
            ans = kg * 1000 - g
            prompt = f"计算：{kg}千克 - {g}克 = （ ）克。"
            expl = f"先统一单位：{kg}千克 = {kg * 1000}克，{kg * 1000} - {g} = {ans}克。"
        else:
            m = rng.randint(2, 6)
            part1 = rng.randint(2, m * 10 - 2) * 10
            part2 = m * 100 - part1
            ans = m
            prompt = f"计算：{part1}厘米 + {part2}厘米 = （ ）米。"
            expl = f"{part1}厘米 + {part2}厘米 = {m * 100}厘米 = {m}米。"
    return _make_num_question(
        rng,
        2,
        "长度与质量换算",
        difficulty,
        prompt,
        str(ans),
        _int_distractors(ans, rng, min_val=1, offsets=(10, -10, 100, -100, 1000, 1, -1)),
        expl,
    )


# ---------------------------------------------------------------------------
# Grade 3 generators
# ---------------------------------------------------------------------------


def _g3_multi_by_one(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        a = rng.randint(14, 96)
        b = rng.randint(2, 9)
        ans = a * b
        if rng.random() < 0.6:
            prompt = f"计算：{a} × {b} = （ ）"
        else:
            name, unit, item = _pick_scene_unit(rng)
            prompt = f"每箱有 {a} {unit}{item}，{name}搬来 {b} 箱，一共有（ ）{unit}{item}。"
    else:
        hundreds = rng.randint(1, 8)
        if rng.random() < 0.5:
            a = hundreds * 100 + rng.randint(1, 9)
        else:
            a = hundreds * 100 + rng.randint(1, 9) * 10
        b = rng.randint(3, 9)
        ans = a * b
        prompt = f"计算：{a} × {b} = （ ）"
    expl = f"用 {a} 依次乘 {b}：{a} × {b} = {ans}。"
    return _make_num_question(
        rng,
        3,
        "多位数乘一位数",
        difficulty,
        prompt,
        str(ans),
        _int_distractors(ans, rng, min_val=1, offsets=(10, -10, 100, -100, 1, -1, 20, -20)),
        expl,
    )


def _g3_two_by_two(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        a = rng.randint(12, 35)
        b = rng.choice((10, 20, 30)) if rng.random() < 0.75 else rng.randint(11, 24)
    else:
        a = rng.randint(23, 86)
        b = rng.randint(24, 78)
    ans = a * b
    if rng.random() < 0.5:
        prompt = f"计算：{a} × {b} = （ ）"
    else:
        name = rng.choice(_NAMES)
        prompt = f"礼堂每排有 {a} 个座位，共有 {b} 排，{name}所在的年级一共能坐（ ）人。"
    if b % 10 == 0:
        tens = b // 10
        expl = f"先算 {a} × {tens} = {a * tens}，再在积的末尾添上 1 个 0，得 {ans}。"
    else:
        expl = f"把 {b} 拆成 {b // 10 * 10} 和 {b % 10}：{a} × {b // 10 * 10} = {a * (b // 10 * 10)}，{a} × {b % 10} = {a * (b % 10)}，相加得 {ans}。"
    return _make_num_question(
        rng,
        3,
        "两位数乘两位数",
        difficulty,
        prompt,
        str(ans),
        _int_distractors(ans, rng, min_val=1, offsets=(10, -10, 100, -100, 20, -20, 1, -1)),
        expl,
    )


def _g3_div_by_one(rng: random.Random, difficulty: str) -> dict:
    d = rng.randint(2, 9)
    if difficulty == "basic":
        q = rng.randint(12, 48)
    else:
        if rng.random() < 0.5:
            q = rng.randint(1, 3) * 100 + rng.randint(1, 9)
        else:
            q = rng.randint(1, 4) * 100 + rng.randint(1, 9) * 10
    n = d * q
    prompt = f"计算：{n} ÷ {d} = （ ）"
    if "0" in str(q):
        expl = f"从高位除起，注意商中占位的 0，{n} ÷ {d} = {q}。"
    else:
        expl = f"从高位除起，依次用除数 {d} 试除被除数的各位数，{n} ÷ {d} = {q}。"
    return _make_num_question(
        rng, 3, "除数是一位数的除法", difficulty, prompt, str(q), _int_distractors(q, rng, min_val=1), expl
    )


def _g3_rect_square(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        if rng.random() < 0.5:
            length = rng.randint(8, 24)
            width = rng.randint(3, length - 1)
            if rng.random() < 0.5:
                ans = 2 * (length + width)
                prompt = f"一个长方形花坛长 {length} 米、宽 {width} 米，它的周长是（ ）米。"
                expl = f"长方形周长 = （长 + 宽）× 2 = （{length} + {width}）× 2 = {ans} 米。"
            else:
                ans = length * width
                prompt = f"一张长方形卡纸长 {length} 厘米、宽 {width} 厘米，它的面积是（ ）平方厘米。"
                expl = f"长方形面积 = 长 × 宽 = {length} × {width} = {ans} 平方厘米。"
        else:
            side = rng.randint(4, 18)
            if rng.random() < 0.5:
                ans = 4 * side
                prompt = f"一个正方形手帕的边长是 {side} 厘米，它的周长是（ ）厘米。"
                expl = f"正方形周长 = 边长 × 4 = {side} × 4 = {ans} 厘米。"
            else:
                ans = side * side
                prompt = f"一块正方形瓷砖的边长是 {side} 分米，它的面积是（ ）平方分米。"
                expl = f"正方形面积 = 边长 × 边长 = {side} × {side} = {ans} 平方分米。"
    else:
        if rng.random() < 0.5:
            side = rng.randint(4, 15)
            perim = 4 * side
            ans = side * side
            prompt = f"用一根长 {perim} 厘米的铁丝围成一个正方形，这个正方形的面积是（ ）平方厘米。"
            expl = f"先求边长：{perim} ÷ 4 = {side} 厘米，再求面积：{side} × {side} = {ans} 平方厘米。"
        else:
            length = rng.randint(8, 20)
            width = rng.randint(4, length - 1)
            area = length * width
            ans = 2 * (length + width)
            prompt = f"一个长方形菜园面积是 {area} 平方米，长是 {length} 米，它的周长是（ ）米。"
            expl = f"先求宽：{area} ÷ {length} = {width} 米，再求周长：（{length} + {width}）× 2 = {ans} 米。"
    return _make_num_question(
        rng, 3, "周长与面积", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl
    )


def _reduction_tail(raw_num: int, den: int, ans: Fraction) -> str:
    """Format the fraction result and append reduction steps only when reducible."""
    if math.gcd(raw_num, den) > 1:
        return f"{raw_num}/{den}，约分后得 {_fmt_frac(ans)}。"
    return f"{_fmt_frac(ans)}。"


def _g3_same_den_fraction(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        den = rng.randint(5, 11)
        if rng.random() < 0.5:
            a = rng.randint(1, den - 2)
            b = rng.randint(1, den - a - 1)
            raw_num = a + b
            res = Fraction(raw_num, den)
            prompt = f"计算（结果用最简分数表示）：{a}/{den} + {b}/{den} = （ ）"
            expl = f"同分母分数相加，分母不变、分子相加得 {_reduction_tail(raw_num, den, res)}"
        else:
            a = rng.randint(3, den - 1)
            b = rng.randint(1, a - 1)
            raw_num = a - b
            res = Fraction(raw_num, den)
            prompt = f"计算（结果用最简分数表示）：{a}/{den} - {b}/{den} = （ ）"
            expl = f"同分母分数相减，分母不变、分子相减得 {_reduction_tail(raw_num, den, res)}"
    else:
        if rng.random() < 0.45:
            den = rng.randint(4, 12)
            a = rng.randint(1, den - 1)
            raw_num = den - a
            res = Fraction(raw_num, den)
            prompt = f"计算（结果用最简分数表示）：1 - {a}/{den} = （ ）"
            expl = f"把 1 看作 {den}/{den}，{den}/{den} - {a}/{den} = {_reduction_tail(raw_num, den, res)}"
        else:
            den = rng.choice((6, 8, 9, 10, 12))
            pairs = [
                (a, b)
                for a in range(1, den)
                for b in range(1, den - a)
                if math.gcd(a + b, den) > 1
            ]
            a, b = rng.choice(pairs)
            res = Fraction(a + b, den)
            prompt = f"计算（结果用最简分数表示）：{a}/{den} + {b}/{den} = （ ）"
            expl = f"分子相加得 {a + b}/{den}，约去公因数 {math.gcd(a + b, den)} 得最简分数 {_fmt_frac(res)}。"

    ans_str = _fmt_frac(res)
    return _make_num_question(
        rng,
        3,
        "同分母分数加减",
        difficulty,
        prompt,
        ans_str,
        _frac_distractors(res, rng, proper_only=True),
        expl,
    )


def _g3_time_and_year(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        mode = rng.choice(("h_to_m", "m_to_s", "hm_to_m", "elapsed_same_hr", "leap_tf", "month_days"))
        if mode == "h_to_m":
            h = rng.randint(2, 9)
            ans = h * 60
            prompt = f"时间换算：{h} 时 = （ ）分。"
            expl = f"1 时 = 60 分，{h} 时 = {h} × 60 = {ans} 分。"
            return _make_num_question(rng, 3, "时分秒与年月日", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=10, offsets=(10, -10, 60, -60, 20, -20)), expl)
        if mode == "m_to_s":
            m = rng.randint(2, 9)
            ans = m * 60
            prompt = f"时间换算：{m} 分 = （ ）秒。"
            expl = f"1 分 = 60 秒，{m} 分 = {m} × 60 = {ans} 秒。"
            return _make_num_question(rng, 3, "时分秒与年月日", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=10, offsets=(10, -10, 60, -60, 20, -20)), expl)
        if mode == "hm_to_m":
            h = rng.randint(1, 5)
            m = rng.randint(10, 50)
            ans = h * 60 + m
            prompt = f"时间换算：{h} 时 {m} 分 = （ ）分。"
            expl = f"{h} 时 = {h * 60} 分，加上 {m} 分一共是 {ans} 分。"
            return _make_num_question(rng, 3, "时分秒与年月日", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=10), expl)
        if mode == "elapsed_same_hr":
            h = rng.randint(8, 16)
            m1 = rng.randint(5, 25)
            dur = rng.randint(15, 55 - m1)
            m2 = m1 + dur
            prompt = f"一节实践课从 {h}:{m1:02d} 开始，到 {h}:{m2:02d} 结束，一共经过了（ ）分钟。"
            expl = f"{m2} - {m1} = {dur}（分钟）。"
            return _make_num_question(rng, 3, "时分秒与年月日", difficulty, prompt, str(dur), _int_distractors(dur, rng, min_val=5), expl)
        if mode == "leap_tf":
            year = rng.choice((2016, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2028, 2100))
            is_leap = year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)
            prompt = f"判断对错：{year} 年是闰年。"
            if year % 100 == 0 and year % 400 != 0:
                expl = f"{year} 是整百年份，不能被 400 整除，所以是平年。"
            elif is_leap:
                expl = f"{year} ÷ 4 = {year // 4}，能整除，所以 {year} 年是闰年。"
            else:
                expl = f"{year} 不能被 4 整除，所以 {year} 年是平年。"
            return _make_tf(rng, 3, "时分秒与年月日", difficulty, prompt, is_leap, expl)
        m_pair = rng.choice(((1, 3), (3, 5), (4, 6), (7, 8), (9, 11), (10, 12)))
        days_map = {1: 31, 3: 31, 4: 30, 5: 31, 6: 30, 7: 31, 8: 31, 9: 30, 10: 31, 11: 30, 12: 31}
        ans = days_map[m_pair[0]] + days_map[m_pair[1]]
        prompt = f"一年中，{m_pair[0]} 月和 {m_pair[1]} 月这两个月一共有（ ）天。"
        expl = f"{m_pair[0]} 月有 {days_map[m_pair[0]]} 天，{m_pair[1]} 月有 {days_map[m_pair[1]]} 天，合起来 {ans} 天。"
        return _make_num_question(rng, 3, "时分秒与年月日", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=55), expl)

    # advanced
    mode = rng.choice(("cross_hr_end", "24h_convert", "elapsed_cross"))
    if mode == "cross_hr_end":
        h1 = rng.randint(8, 17)
        m1 = rng.choice((25, 30, 35, 40, 45, 50))
        dur = rng.choice((35, 40, 45, 50, 55))
        total_m = h1 * 60 + m1 + dur
        eh, em = divmod(total_m, 60)
        add_h, rem_m = divmod(m1 + dur, 60)
        ans = f"{eh}:{em:02d}"
        cands = [
            f"{eh}:{(em + 10) % 60:02d}",
            f"{eh - 1}:{em:02d}",
            f"{eh + 1}:{em:02d}",
            f"{eh}:{(em + 20) % 60:02d}",
        ]
        prompt = f"一场科普讲座 {h1}:{m1:02d} 开始，时长 {dur} 分钟，结束时间是（ ）。"
        expl = f"{m1} 分 + {dur} 分 = {m1 + dur} 分 = {add_h} 时 {rem_m} 分，{h1} 时 + {add_h} 时 {rem_m} 分 = {ans}。"
        return _make_sc(rng, 3, "时分秒与年月日", difficulty, prompt, ans, cands, expl)
    if mode == "24h_convert":
        pm_h = rng.randint(1, 5)
        m = rng.choice((0, 15, 20, 30, 45))
        h24 = pm_h + 12
        ans = f"下午 {pm_h}:{m:02d}"
        cands = [
            f"上午 {pm_h}:{m:02d}",
            f"下午 {pm_h + 1}:{m:02d}",
            f"晚上 {pm_h}:{m:02d}",
            f"下午 {pm_h + 2}:{m:02d}",
        ]
        prompt = f"用普通计时法表示 24 时计时法中的 {h24}:{m:02d}，正确的是（ ）。"
        expl = f"{h24} - 12 = {pm_h}，12 时之后为下午，所以是 {ans}。"
        return _make_sc(rng, 3, "时分秒与年月日", difficulty, prompt, ans, cands, expl)
    h1 = rng.randint(8, 15)
    m1 = rng.randint(25, 55)
    dur = rng.randint(max(35, 61 - m1), 85)
    total_m = h1 * 60 + m1 + dur
    h2, m2 = divmod(total_m, 60)
    prompt = f"小明从 {h1}:{m1:02d} 开始做手工，到 {h2}:{m2:02d} 完成，一共用了（ ）分钟。"
    expl = f"先算到 {h1 + 1}:00 经过了 {60 - m1} 分钟，再加后面的 {total_m - (h1 + 1) * 60} 分钟，共 {dur} 分钟。"
    return _make_num_question(rng, 3, "时分秒与年月日", difficulty, prompt, str(dur), _int_distractors(dur, rng, min_val=10), expl)


def _g3_decimal_prelim(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        mode = rng.choice(("add", "sub", "yuan_jiao"))
        if mode == "add":
            pool_1d = [x for x in range(11, 89) if x % 10 != 0]
            a = Decimal(rng.choice(pool_1d)) / Decimal(10)
            b = Decimal(rng.choice(pool_1d)) / Decimal(10)
            ans = a + b
            prompt = f"计算：{_fmt_dec(a)} + {_fmt_dec(b)} = （ ）"
            expl = f"小数点对齐相加：{_fmt_dec(a)} + {_fmt_dec(b)} = {_fmt_dec(ans)}。"
            return _make_num_question(rng, 3, "小数的初步认识", difficulty, prompt, _fmt_dec(ans), _dec_distractors(ans, rng, step=Decimal("0.1"), min_val=Decimal("0.1")), expl)
        if mode == "sub":
            a_int = rng.choice([x for x in range(25, 99) if x % 10 != 0])
            b_int = rng.choice([x for x in range(11, a_int) if x % 10 != 0])
            a, b = Decimal(a_int) / Decimal(10), Decimal(b_int) / Decimal(10)
            ans = a - b
            prompt = f"计算：{_fmt_dec(a)} - {_fmt_dec(b)} = （ ）"
            expl = f"小数点对齐相减：{_fmt_dec(a)} - {_fmt_dec(b)} = {_fmt_dec(ans)}。"
            return _make_num_question(rng, 3, "小数的初步认识", difficulty, prompt, _fmt_dec(ans), _dec_distractors(ans, rng, step=Decimal("0.1"), min_val=Decimal("0.1")), expl)
        y = rng.randint(1, 19)
        j = rng.randint(1, 9)
        ans = Decimal(y * 10 + j) / Decimal(10)
        prompt = f"把 {y} 元 {j} 角写成用“元”作单位的小数是（ ）元。"
        expl = f"1 角 = 0.1 元，{j} 角 = 0.{j} 元，合起来是 {_fmt_dec(ans)} 元。"
        return _make_num_question(rng, 3, "小数的初步认识", difficulty, prompt, _fmt_dec(ans), _dec_distractors(ans, rng, step=Decimal("0.1"), min_val=Decimal("0.1")), expl)

    # advanced
    if rng.random() < 0.55:
        name = rng.choice(_NAMES)
        total = rng.randint(12, 30)
        p1 = Decimal(rng.choice([x for x in range(15, 55) if x % 10 != 0])) / Decimal(10)
        p2 = Decimal(rng.choice([x for x in range(12, 48) if x % 10 != 0])) / Decimal(10)
        ans = Decimal(total) - p1 - p2
        prompt = f"{name}带了 {total} 元买文具，买练习本花了 {_fmt_dec(p1)} 元，买直尺花了 {_fmt_dec(p2)} 元，还剩（ ）元。"
        expl = f"共花了 {_fmt_dec(p1)} + {_fmt_dec(p2)} = {_fmt_dec(p1 + p2)} 元，还剩 {total} - {_fmt_dec(p1 + p2)} = {_fmt_dec(ans)} 元。"
        return _make_num_question(rng, 3, "小数的初步认识", difficulty, prompt, _fmt_dec(ans), _dec_distractors(ans, rng, step=Decimal("0.1"), min_val=Decimal("0.1")), expl)

    base = rng.randint(2, 9)
    offsets = rng.sample(range(1, 18), 4)
    vals = [Decimal(base * 10 + off) / Decimal(10) for off in offsets]
    ask_max = rng.random() < 0.5
    target = max(vals) if ask_max else min(vals)
    label = "最大" if ask_max else "最小"
    prompt = f"下面四个小数中，{label}的一个是（ ）。"
    expl = f"比较小数先比整数部分，再比十分位，其中{label}的是 {_fmt_dec(target)}。"
    return _make_sc(rng, 3, "小数的初步认识", difficulty, prompt, _fmt_dec(target), [_fmt_dec(v) for v in vals if v != target], expl)


# ---------------------------------------------------------------------------
# Grade 4 generators
# ---------------------------------------------------------------------------


def _g4_mixed_shortcut(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        mode = rng.choice(("mul_add", "paren_div", "paren_mul"))
        if mode == "mul_add":
            a = rng.randint(25, 160)
            b = rng.randint(12, 35)
            c = rng.randint(3, 9)
            ans = a + b * c
            prompt = f"计算：{a} + {b} × {c} = （ ）"
            expl = f"先算乘法：{b} × {c} = {b * c}，再算加法：{a} + {b * c} = {ans}。"
        elif mode == "paren_div":
            d = rng.randint(3, 9)
            q = rng.randint(6, 25)
            b = rng.randint(15, 60)
            a = b + d * q
            ans = q
            prompt = f"计算：（{a} - {b}）÷ {d} = （ ）"
            expl = f"先算括号里面的：{a} - {b} = {a - b}，再算除法：{a - b} ÷ {d} = {q}。"
        else:
            a = rng.randint(12, 45)
            b = rng.randint(8, 35)
            c = rng.randint(3, 9)
            ans = (a + b) * c
            prompt = f"计算：（{a} + {b}）× {c} = （ ）"
            expl = f"先算括号里的加法：{a} + {b} = {a + b}，再算乘法：{a + b} × {c} = {ans}。"
    else:
        mode = rng.choice(("dist_add", "dist_99", "assoc_25", "assoc_125"))
        if mode == "dist_add":
            k = rng.randint(14, 78)
            a = rng.randint(23, 77)
            b = 100 - a
            ans = k * 100
            prompt = f"用简便方法计算：{k} × {a} + {k} × {b} = （ ）"
            expl = f"运用乘法分配律：{k} × ({a} + {b}) = {k} × 100 = {ans}。"
        elif mode == "dist_99":
            k = rng.randint(18, 95)
            if rng.random() < 0.5:
                ans = k * 100
                prompt = f"用简便方法计算：{k} × 99 + {k} = （ ）"
                expl = f"把 {k} 看作 {k} × 1，原式 = {k} × (99 + 1) = {k} × 100 = {ans}。"
            else:
                ans = k * 100
                prompt = f"用简便方法计算：{k} × 101 - {k} = （ ）"
                expl = f"原式 = {k} × (101 - 1) = {k} × 100 = {ans}。"
        elif mode == "assoc_25":
            k = rng.randint(3, 24)
            ans = 100 * k
            prompt = f"用简便方法计算：25 × {4 * k} = （ ）"
            expl = f"把 {4 * k} 拆成 4 × {k}，(25 × 4) × {k} = 100 × {k} = {ans}。"
        else:
            k = rng.randint(2, 15)
            ans = 1000 * k
            prompt = f"用简便方法计算：125 × {8 * k} = （ ）"
            expl = f"把 {8 * k} 拆成 8 × {k}，(125 × 8) × {k} = 1000 × {k} = {ans}。"
    return _make_num_question(
        rng,
        4,
        "四则混合与简便运算",
        difficulty,
        prompt,
        str(ans),
        _int_distractors(ans, rng, min_val=1, offsets=(10, -10, 100, -100, 1, -1)),
        expl,
    )


def _g4_triangle(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        mode = rng.choice(("third_angle", "right_tri", "sides_tf"))
        if mode == "third_angle":
            a = rng.randint(25, 85)
            b = rng.randint(25, 145 - a)
            ans = 180 - a - b
            prompt = f"一个三角形的两个内角分别是 {a}° 和 {b}°，第三个内角是（ ）°。"
            expl = f"三角形内角和为 180°，第三个角 = 180° - {a}° - {b}° = {ans}°。"
            return _make_num_question(
                rng, 4, "三角形性质", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl
            )
        if mode == "right_tri":
            a = rng.randint(15, 75)
            ans = 90 - a
            prompt = f"一个直角三角形的一个锐角是 {a}°，另一个锐角是（ ）°。"
            expl = f"直角三角形两个锐角的和是 90°，90° - {a}° = {ans}°。"
            return _make_num_question(
                rng, 4, "三角形性质", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl
            )
        x = rng.randint(3, 9)
        y = rng.randint(3, 9)
        can_form = rng.random() < 0.5
        if can_form:
            z = rng.randint(abs(x - y) + 1, x + y - 1)
            expl = f"任意两边之和大于第三边（{min(x, y)} + {max(x, y) if z > max(x, y) else z} ＞ 第三边），可以围成三角形。"
        else:
            z = x + y + rng.randint(0, 4)
            expl = f"两条较短边之和 {x} + {y} = {x + y}，不大于第三边 {z}，不能围成三角形。"
        prompt = f"长度为 {x} 厘米、{y} 厘米、{z} 厘米的三根小棒可以围成一个三角形。"
        return _make_tf(rng, 4, "三角形性质", difficulty, prompt, can_form, expl)

    # advanced: 等腰三角形求角或求第三边最大整数值
    if rng.random() < 0.6:
        if rng.random() < 0.5:
            top = rng.randint(20, 70) * 2
            ans = (180 - top) // 2
            prompt = f"一个等腰三角形的顶角是 {top}°，它的一个底角是（ ）°。"
            expl = f"等腰三角形两底角相等：(180° - {top}°) ÷ 2 = {ans}°。"
        else:
            base = rng.randint(25, 78)
            ans = 180 - 2 * base
            prompt = f"一个等腰三角形的一个底角是 {base}°，它的顶角是（ ）°。"
            expl = f"顶角 = 180° - {base}° × 2 = {ans}°。"
        return _make_num_question(
            rng, 4, "三角形性质", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl
        )

    a = rng.randint(4, 15)
    b = rng.randint(4, 15)
    ans = a + b - 1
    prompt = f"已知三角形的两条边分别长 {a} 厘米和 {b} 厘米，第三条边最长是（ ）厘米（取整厘米数）。"
    expl = f"三角形第三边必须小于两边之和（{a} + {b} = {a + b} 厘米），所以取整数最长为 {ans} 厘米。"
    return _make_num_question(
        rng, 4, "三角形性质", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl
    )


def _g4_decimal_add_sub(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        if rng.random() < 0.5:
            one_dec_pool = [x for x in range(11, 99) if x % 10 != 0]
            a_int = rng.choice(one_dec_pool)
            b_int = rng.choice(one_dec_pool)
            a = Decimal(a_int) / Decimal(10)
            b = Decimal(b_int) / Decimal(10)
            ans = a + b
            prompt = f"计算：{_fmt_dec(a)} + {_fmt_dec(b)} = （ ）"
            expl = f"小数点对齐相加：{_fmt_dec(a)} + {_fmt_dec(b)} = {_fmt_dec(ans)}。"
        else:
            a_int = rng.choice([x for x in range(21, 99) if x % 10 != 0])
            b_int = rng.choice([x for x in range(11, a_int) if x % 10 != 0])
            a = Decimal(a_int) / Decimal(10)
            b = Decimal(b_int) / Decimal(10)
            ans = a - b
            prompt = f"计算：{_fmt_dec(a)} - {_fmt_dec(b)} = （ ）"
            expl = f"小数点对齐相减：{_fmt_dec(a)} - {_fmt_dec(b)} = {_fmt_dec(ans)}。"
        step = Decimal("0.1")
    else:
        if rng.random() < 0.5:
            a_int = rng.choice([x for x in range(21, 169) if x % 10 != 0])
            b_int = rng.choice([x for x in range(111, 899) if x % 10 != 0])
            a = Decimal(a_int) / Decimal(10)
            b = Decimal(b_int) / Decimal(100)
            ans = a + b
            prompt = f"计算：{_fmt_dec(a)} + {_fmt_dec(b)} = （ ）"
            expl = f"把 {_fmt_dec(a)} 看作 {a:.2f}，小数点对齐相加得 {_fmt_dec(ans)}。"
        else:
            whole = rng.randint(8, 25)
            b_int = rng.choice([x for x in range(111, (whole - 1) * 100 - 1) if x % 10 != 0])
            b = Decimal(b_int) / Decimal(100)
            a = Decimal(whole)
            ans = a - b
            prompt = f"计算：{_fmt_dec(a)} - {_fmt_dec(b)} = （ ）"
            expl = f"把 {whole} 写成 {a:.2f} 再对齐减 {_fmt_dec(b)}，得 {_fmt_dec(ans)}。"
        step = Decimal("0.01")

    ans_str = _fmt_dec(ans)
    return _make_num_question(
        rng,
        4,
        "小数加减法",
        difficulty,
        prompt,
        ans_str,
        _dec_distractors(ans, rng, step=step, min_val=Decimal("0.01")),
        expl,
    )


def _g4_average(rng: random.Random, difficulty: str) -> dict:
    distractors: list[str]
    if difficulty == "basic":
        name = rng.choice(_NAMES)
        unit, item = rng.choice(_REWARD_ITEM_UNITS)
        count = rng.choice((3, 4))
        avg = rng.randint(15, 92)
        offsets = [rng.randint(-8, 8) for _ in range(count - 1)]
        offsets.append(-sum(offsets))
        nums = [avg + off for off in offsets]
        if any(x <= 0 for x in nums):
            nums = [avg - 2, avg, avg + 2] if count == 3 else [avg - 3, avg - 1, avg + 1, avg + 3]
        nums_str = "、".join(str(x) for x in nums)
        prompt = f"{name}在{count}次测验中分别获得了 {nums_str} {unit}{item}，平均每次获得（ ）{unit}。"
        expl = f"先求总数：{' + '.join(str(x) for x in nums)} = {sum(nums)}，再除以 {count}，得平均数 {avg}。"
        ans = avg
        distractors = _int_distractors(ans, rng, min_val=1)
    else:
        if rng.random() < 0.5:
            name = rng.choice(_NAMES)
            n = 3
            avg = rng.randint(72, 92)
            k1 = rng.randint(max(60, avg - 8), min(100, avg + 8))
            low_k2 = max(60, avg * n - k1 - 100)
            high_k2 = min(100, avg * n - k1 - 60)
            k2 = rng.randint(low_k2, high_k2)
            ans = avg * n - k1 - k2
            prompt = f"{name}三次数学小测的平均分是 {avg} 分，前两次分别考了 {k1} 分和 {k2} 分，第三次考了（ ）分。"
            expl = f"三次总分 = {avg} × 3 = {avg * n} 分，第三次得分 = {avg * n} - {k1} - {k2} = {ans} 分。"
        else:
            diff_step = rng.randint(2, 6)
            prev_avg = rng.randint(68, 100 - 4 * diff_step)
            last_score = prev_avg + 4 * diff_step
            ans = prev_avg + diff_step
            prompt = f"前 3 次测验的平均分是 {prev_avg} 分，第 4 次考了 {last_score} 分，这 4 次测验的平均分是（ ）分。"
            expl = f"4 次总分 = {prev_avg} × 3 + {last_score} = {prev_avg * 3 + last_score} 分，除以 4 得 {ans} 分。"
        distractors = [d for d in _int_distractors(ans, rng, min_val=60) if int(d) <= 100]
    return _make_num_question(
        rng, 4, "平均数问题", difficulty, prompt, str(ans), distractors, expl
    )


def _g4_large_numbers_and_area(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        mode = rng.choice(("to_wan", "to_yi", "ha_to_m2", "m2_to_ha", "km2_to_ha"))
        if mode == "to_wan":
            n = rng.randint(12, 980)
            prompt = f"把 {n * 10000} 改写成用“万”作单位的数是（ ）万。"
            expl = f"去掉末尾 4 个 0，{n * 10000} = {n} 万。"
            return _make_num_question(rng, 4, "大数的认识与公顷平方千米", difficulty, prompt, str(n), _int_distractors(n, rng, min_val=1), expl, acceptable_answers=[f"{n}万"])
        if mode == "to_yi":
            n = rng.randint(2, 95)
            prompt = f"把 {n * 100000000} 改写成用“亿”作单位的数是（ ）亿。"
            expl = f"去掉末尾 8 个 0，{n * 100000000} = {n} 亿。"
            return _make_num_question(rng, 4, "大数的认识与公顷平方千米", difficulty, prompt, str(n), _int_distractors(n, rng, min_val=1), expl, acceptable_answers=[f"{n}亿"])
        if mode == "ha_to_m2":
            k = rng.randint(2, 25)
            ans = k * 10000
            prompt = f"面积换算：{k} 公顷 = （ ）平方米。"
            expl = f"1 公顷 = 10000 平方米，{k} 公顷 = {ans} 平方米。"
            return _make_num_question(rng, 4, "大数的认识与公顷平方千米", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1000, offsets=(1000, -1000, 10000, -10000, 90000)), expl)
        if mode == "m2_to_ha":
            k = rng.randint(2, 35)
            prompt = f"面积换算：{k * 10000} 平方米 = （ ）公顷。"
            expl = f"10000 平方米 = 1 公顷，{k * 10000} 平方米 = {k} 公顷。"
            return _make_num_question(rng, 4, "大数的认识与公顷平方千米", difficulty, prompt, str(k), _int_distractors(k, rng, min_val=1), expl)
        k = rng.randint(2, 30)
        ans = k * 100
        prompt = f"面积换算：{k} 平方千米 = （ ）公顷。"
        expl = f"1 平方千米 = 100 公顷，{k} 平方千米 = {ans} 公顷。"
        return _make_num_question(rng, 4, "大数的认识与公顷平方千米", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=10, offsets=(10, -10, 100, -100, 50)), expl)

    # advanced
    if rng.random() < 0.55:
        base = rng.randint(15, 89)
        rem = rng.randint(1200, 9800)
        num = base * 10000 + rem
        q_digit = rem // 1000
        ans = base + 1 if q_digit >= 5 else base
        action = f"千位上是 {q_digit}（≥5），向万位进 1" if q_digit >= 5 else f"千位上是 {q_digit}（＜5），舍去尾数"
        prompt = f"将 {num} 用“四舍五入”法省略万位后面的尾数，大约是（ ）万。"
        expl = f"{action}，所以约等于 {ans} 万。"
        return _make_num_question(rng, 4, "大数的认识与公顷平方千米", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl, acceptable_answers=[f"{ans}万"])

    k = rng.randint(2, 18)
    length = rng.choice((200, 250, 400, 500))
    width = k * 10000 // length
    prompt = f"一块长方形果园长 {length} 米、宽 {width} 米，它的面积是（ ）公顷。"
    expl = f"面积 = {length} × {width} = {k * 10000} 平方米 = {k} 公顷。"
    return _make_num_question(rng, 4, "大数的认识与公顷平方千米", difficulty, prompt, str(k), _int_distractors(k, rng, min_val=1), expl)


def _g4_angles_and_quads(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        if rng.random() < 0.55:
            kind_choice = rng.choice(("acute", "right", "obtuse", "straight"))
            if kind_choice == "acute":
                deg = rng.randint(15, 85)
                ans = "锐角"
                expl = f"大于 0° 且小于 90° 的角是锐角，{deg}° 是锐角。"
            elif kind_choice == "right":
                deg = 90
                ans = "直角"
                expl = "等于 90° 的角是直角。"
            elif kind_choice == "obtuse":
                deg = rng.randint(95, 175)
                ans = "钝角"
                expl = f"大于 90° 且小于 180° 的角是钝角，{deg}° 是钝角。"
            else:
                deg = 180
                ans = "平角"
                expl = "等于 180° 的角是平角。"
            prompt = f"一个 {deg}° 的角属于（ ）。"
            return _make_sc(rng, 4, "角的度量与平行四边形", difficulty, prompt, ans, [x for x in ("锐角", "直角", "钝角", "平角", "周角") if x != ans], expl)

        n = rng.randint(1, 5)
        if rng.random() < 0.5:
            ans = 2 * n
            prompt = f"{n} 个平角的度数等于（ ）个直角的度数。"
            expl = f"1 个平角 = 180° = 2 个直角，{n} 个平角 = {ans} 个直角。"
        else:
            ans = 4 * n
            prompt = f"{n} 个周角的度数等于（ ）个直角的度数。"
            expl = f"1 个周角 = 360° = 4 个直角，{n} 个周角 = {ans} 个直角。"
        return _make_num_question(rng, 4, "角的度量与平行四边形", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl)

    # advanced
    mode = rng.choice(("supp_angle", "clock_angle", "para_perim"))
    if mode == "supp_angle":
        a = rng.randint(25, 145)
        ans = 180 - a
        prompt = f"已知 ∠1 和 ∠2 拼成一个平角，其中 ∠1 = {a}°，那么 ∠2 = （ ）°。"
        expl = f"平角是 180°，∠2 = 180° - {a}° = {ans}°。"
        return _make_num_question(rng, 4, "角的度量与平行四边形", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl)
    if mode == "clock_angle":
        h = rng.choice((1, 2, 3, 4, 5, 6, 8, 9, 10, 11))
        steps = min(h, 12 - h)
        ans = steps * 30
        prompt = f"钟面上 {h} 时整，时针与分针所成的较小夹角是（ ）°。"
        expl = f"钟面一圈 360° 分 12 大格，每大格 30°。{h} 时整两针相差 {steps} 大格，夹角为 {steps} × 30° = {ans}°。"
        return _make_num_question(rng, 4, "角的度量与平行四边形", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=15, offsets=(30, -30, 15, -15, 60)), expl)

    a = rng.randint(8, 28)
    b = rng.randint(5, a - 1)
    ans = 2 * (a + b)
    prompt = f"一个平行四边形相邻两条边的长度分别是 {a} 厘米和 {b} 厘米，它的周长是（ ）厘米。"
    expl = f"平行四边形对边相等，周长 = ({a} + {b}) × 2 = {ans} 厘米。"
    return _make_num_question(rng, 4, "角的度量与平行四边形", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=4), expl)


# ---------------------------------------------------------------------------
# Grade 5 generators
# ---------------------------------------------------------------------------


def _g5_decimal_mul_div(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        if rng.random() < 0.5:
            a_int = rng.choice([x for x in range(11, 89) if x % 10 != 0])
            b = rng.randint(2, 9)
            a = Decimal(a_int) / Decimal(10)
            ans = a * Decimal(b)
            prompt = f"计算：{_fmt_dec(a)} × {b} = （ ）"
            expl = f"先按整数计算 {a_int} × {b} = {a_int * b}，再点上一位小数点，得 {_fmt_dec(ans)}。"
        else:
            pairs = [
                (q_int, d)
                for q_int in range(11, 69)
                for d in range(2, 10)
                if q_int % 10 != 0 and (q_int * d) % 10 != 0
            ]
            q_int, d = rng.choice(pairs)
            q = Decimal(q_int) / Decimal(10)
            dividend = q * Decimal(d)
            ans = q
            prompt = f"计算：{_fmt_dec(dividend)} ÷ {d} = （ ）"
            expl = f"按整数除法除完并使商的小数点与被除数对齐，{_fmt_dec(dividend)} ÷ {d} = {_fmt_dec(ans)}。"
        step = Decimal("0.1")
    else:
        if rng.random() < 0.5:
            a_int = rng.choice([x for x in range(11, 49) if x % 10 != 0])
            b_int = rng.choice((12, 14, 15, 16, 18, 24, 25, 32, 35, 45))
            a = Decimal(a_int) / Decimal(10)
            b = Decimal(b_int) / Decimal(100)
            ans = a * b
            dp_a = _decimal_places(a)
            dp_b = _decimal_places(b)
            total_dp = dp_a + dp_b
            prompt = f"计算：{_fmt_dec(a)} × {_fmt_dec(b)} = （ ）"
            expl = (
                f"两个因数分别有 {dp_a} 位和 {dp_b} 位小数，一共有 {total_dp} 位小数，"
                f"先按整数算出积 {a_int * b_int}，再从右向左数出 {total_dp} 位点上小数点，得 {_fmt_dec(ans)}。"
            )
        else:
            div_pairs = [
                (q_int, d_int)
                for q_int in range(12, 79)
                for d_int in range(12, 39)
                if q_int % 10 != 0 and d_int % 10 != 0 and (q_int * d_int) % 100 != 0
            ]
            q_int, d_int = rng.choice(div_pairs)
            q = Decimal(q_int) / Decimal(10)
            d = Decimal(d_int) / Decimal(10)
            dividend = q * d
            ans = q
            prompt = f"计算：{_fmt_dec(dividend)} ÷ {_fmt_dec(d)} = （ ）"
            expl = f"把除数和被除数同时扩大 10 倍变成 {_fmt_dec(dividend * 10)} ÷ {d_int}，商是 {_fmt_dec(ans)}。"
        step = Decimal("0.1")
    return _make_num_question(
        rng,
        5,
        "小数乘除法",
        difficulty,
        prompt,
        _fmt_dec(ans),
        _dec_distractors(ans, rng, step=step, min_val=Decimal("0.01")),
        expl,
    )


def _g5_linear_equation(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        x = rng.randint(3, 25)
        kind = rng.choice(("add", "sub", "mul"))
        if kind == "add":
            a = rng.randint(4, 35)
            b = x + a
            prompt = f"解方程：x + {a} = {b}，x = （ ）。"
            expl = f"方程两边同时减去 {a}，x = {b} - {a} = {x}。"
        elif kind == "sub":
            a = rng.randint(2, x - 1)
            b = x - a
            prompt = f"解方程：x - {a} = {b}，x = （ ）。"
            expl = f"方程两边同时加上 {a}，x = {b} + {a} = {x}。"
        else:
            a = rng.randint(2, 9)
            b = a * x
            prompt = f"解方程：{a}x = {b}，x = （ ）。"
            expl = f"方程两边同时除以 {a}，x = {b} ÷ {a} = {x}。"
        ans_str = str(x)
        cands = _int_distractors(x, rng, min_val=1)
    else:
        a = rng.randint(2, 8)
        x = Decimal(rng.randint(4, 30)) / Decimal(2)  # integer or .5
        kind = rng.choice(("ax_plus_b", "ax_minus_b", "combine"))
        if kind == "ax_plus_b":
            b = rng.randint(3, 25)
            c = a * x + Decimal(b)
            prompt = f"解方程：{a}x + {b} = {_fmt_dec(c)}，x = （ ）。"
            expl = f"先移项得 {a}x = {_fmt_dec(c - Decimal(b))}，两边再除以 {a}，解得 x = {_fmt_dec(x)}。"
        elif kind == "ax_minus_b":
            b = rng.randint(2, int(a * x) - 1)
            c = a * x - Decimal(b)
            prompt = f"解方程：{a}x - {b} = {_fmt_dec(c)}，x = （ ）。"
            expl = f"先两边同时加 {b} 得 {a}x = {_fmt_dec(c + Decimal(b))}，再除以 {a}，解得 x = {_fmt_dec(x)}。"
        else:
            b2 = rng.randint(1, 6)
            x_int = rng.randint(2, 18)
            x = Decimal(x_int)
            c = (a + b2) * x_int
            prompt = f"解方程：{a}x + {b2}x = {c}，x = （ ）。"
            expl = f"合并同类项得 {a + b2}x = {c}，两边除以 {a + b2}，解得 x = {x_int}。"
        ans_str = _fmt_dec(x)
        cands = _dec_distractors(x, rng, step=Decimal("0.5"), min_val=Decimal("0.5"))

    return _make_num_question(rng, 5, "简易方程", difficulty, prompt, ans_str, cands, expl)


def _g5_polygon_area(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        shape = rng.choice(("parallelogram", "triangle", "trapezoid"))
        if shape == "parallelogram":
            b = rng.randint(6, 22)
            h = rng.randint(4, 15)
            ans = Decimal(b * h)
            prompt = f"一个平行四边形的底是 {b} 厘米，高是 {h} 厘米，它的面积是（ ）平方厘米。"
            expl = f"平行四边形面积 = 底 × 高 = {b} × {h} = {_fmt_dec(ans)} 平方厘米。"
        elif shape == "triangle":
            b = rng.randint(5, 22)
            h = rng.randint(4, 16)
            ans = Decimal(b * h) / Decimal(2)
            prompt = f"一个三角形的底是 {b} 厘米，高是 {h} 厘米，它的面积是（ ）平方厘米。"
            expl = f"三角形面积 = 底 × 高 ÷ 2 = {b} × {h} ÷ 2 = {_fmt_dec(ans)} 平方厘米。"
        else:
            top = rng.randint(4, 14)
            bot = rng.randint(top + 2, 22)
            h = rng.randint(4, 14)
            ans = Decimal((top + bot) * h) / Decimal(2)
            prompt = f"一个梯形的上底是 {top} 米，下底是 {bot} 米，高是 {h} 米，它的面积是（ ）平方米。"
            expl = f"梯形面积 = (上底 + 下底) × 高 ÷ 2 = ({top} + {bot}) × {h} ÷ 2 = {_fmt_dec(ans)} 平方米。"
    else:
        if rng.random() < 0.5:
            b = rng.randint(6, 20)
            h = rng.randint(4, 18)
            area = Decimal(b * h) / Decimal(2)
            ans = Decimal(h)
            prompt = f"一个三角形的面积是 {_fmt_dec(area)} 平方厘米，底是 {b} 厘米，这条底边上的高是（ ）厘米。"
            expl = f"三角形的高 = 面积 × 2 ÷ 底 = {_fmt_dec(area)} × 2 ÷ {b} = {h} 厘米。"
        else:
            top = rng.randint(4, 12)
            bot = rng.randint(top + 2, 20)
            h = rng.randint(4, 12) * 2
            area = (top + bot) * h // 2
            ans = Decimal(bot)
            prompt = f"一个梯形的面积是 {area} 平方分米，高是 {h} 分米，上底是 {top} 分米，下底是（ ）分米。"
            expl = f"上下底之和 = 面积 × 2 ÷ 高 = {area} × 2 ÷ {h} = {top + bot} 分米，下底 = {top + bot} - {top} = {bot} 分米。"

    return _make_num_question(
        rng,
        5,
        "多边形面积",
        difficulty,
        prompt,
        _fmt_dec(ans),
        _dec_distractors(ans, rng, step=Decimal("1"), min_val=Decimal("1")),
        expl,
    )


def _g5_factors_gcd_lcm(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        if rng.random() < 0.5:
            a = rng.randint(2, 12) * rng.randint(2, 4)
            b = rng.randint(2, 12) * rng.randint(2, 4)
            if a == b:
                b += 4
            ans = math.gcd(a, b)
            prompt = f"{a} 和 {b} 的最大公因数是（ ）。"
            expl = f"分别列举或用短除法求 {a} 和 {b} 的公因数，最大公因数是 {ans}。"
        else:
            a = rng.randint(4, 16)
            b = rng.randint(4, 16)
            if a == b:
                b += 2
            ans = math.lcm(a, b)
            prompt = f"{a} 和 {b} 的最小公倍数是（ ）。"
            expl = f"{a} 和 {b} 的最小公倍数是 {ans}。"
    else:
        if rng.random() < 0.5:
            name = rng.choice(_NAMES)
            unit, item = rng.choice(_COLORED_ITEM_UNITS)
            g = rng.randint(3, 12)
            m1, m2 = rng.choice(((2, 3), (3, 4), (2, 5), (3, 5), (4, 5), (3, 7)))
            a, b = g * m1, g * m2
            ans = g
            prompt = f"{name}有 {a} {unit}红{item}和 {b} {unit}蓝{item}，要平均分给若干小组且正好分完，每组同色数量相同，最多可以分给（ ）个小组。"
            expl = f"最多分给的小组数就是 {a} 和 {b} 的最大公因数，即 {g}。"
        else:
            p1 = rng.randint(4, 12)
            p2 = rng.randint(5, 14)
            if p1 == p2:
                p2 += 1
            ans = math.lcm(p1, p2)
            prompt = f"甲每 {p1} 天去一次图书馆，乙每 {p2} 天去一次图书馆，今天两人同时去，至少再过（ ）天两人会再次同一天去。"
            expl = f"再次同一天经过的天数是 {p1} 和 {p2} 的最小公倍数，即 {ans} 天。"

    return _make_num_question(
        rng, 5, "因数与倍数", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl
    )


def _g5_prime_basic(rng: random.Random) -> dict:
    mode = rng.choice(("tf", "pick_prime", "pick_composite", "concept"))
    if mode == "tf":
        n = 1 if rng.random() < 0.08 else rng.randint(2, 50)
        ask_prime = rng.random() < 0.5
        is_prime = n in _PRIMES_100
        is_comp = n in _COMPOSITES_100
        if ask_prime:
            prompt = f"判断对错：{n} 是质数。"
            is_true = is_prime
        else:
            prompt = f"判断对错：{n} 是合数。"
            is_true = is_comp

        if n == 1:
            expl = "1 只有 1 个因数，既不是质数也不是合数。"
        elif is_prime:
            expl = f"{n} 只有 1 和它本身两个因数，所以 {n} 是质数（不是合数）。"
        else:
            factor = _smallest_factor(n)
            expl = f"{n} 除了 1 和它本身外还有因数 {factor}，所以 {n} 是合数（不是质数）。"
        return _make_tf(rng, 5, "质数与合数", "basic", prompt, is_true, expl)

    if mode == "pick_prime":
        ans = rng.choice(_PRIMES_100[:15])
        comps = rng.sample(_COMPOSITES_100[:30], 3)
        nums = [ans, *comps]
        rng.shuffle(nums)
        nums_str = "、".join(str(x) for x in nums)
        prompt = f"在 {nums_str} 这四个数中，质数是（ ）。"
        expl = f"{ans} 只有 1 和它本身两个因数，是质数；其余三个数都有其他因数，都是合数。"
        return _make_sc(rng, 5, "质数与合数", "basic", prompt, str(ans), [str(c) for c in comps], expl)

    if mode == "pick_composite":
        ans = rng.choice(_COMPOSITES_100[:30])
        primes = rng.sample(_PRIMES_100[:15], 3)
        nums = [ans, *primes]
        rng.shuffle(nums)
        nums_str = "、".join(str(x) for x in nums)
        factor = _smallest_factor(ans)
        prompt = f"在 {nums_str} 这四个数中，合数是（ ）。"
        expl = f"{ans} 除了 1 和它本身外还有因数 {factor}，是合数；其余三个数都是质数。"
        return _make_sc(rng, 5, "质数与合数", "basic", prompt, str(ans), [str(p) for p in primes], expl)

    sub_kind = rng.choice(("min_prime_add", "min_comp_mul", "even_prime", "min_prime", "min_comp"))
    if sub_kind == "min_prime_add":
        k = rng.randint(1, 18)
        ans = 2 + k
        prompt = f"最小的质数与 {k} 的和是（ ）。"
        expl = f"最小的质数是 2，2 + {k} = {ans}。"
    elif sub_kind == "min_comp_mul":
        k = rng.randint(1, 18)
        ans = 4 * k
        prompt = f"最小的合数与 {k} 的积是（ ）。"
        expl = f"最小的合数是 4，4 × {k} = {ans}。"
    elif sub_kind == "even_prime":
        ans = 2
        prompt = "在所有自然数中，既是偶数又是质数的数是（ ）。"
        expl = "2 只有因数 1 和 2，且能被 2 整除，是唯一既是偶数又是质数的数。"
    elif sub_kind == "min_prime":
        ans = 2
        prompt = "最小的质数是（ ）。"
        expl = "1 既不是质数也不是合数，最小的质数是 2。"
    else:
        ans = 4
        prompt = "最小的合数是（ ）。"
        expl = "1 既不是质数也不是合数，2 和 3 是质数，最小的合数是 4。"
    return _make_num_question(
        rng, 5, "质数与合数", "basic", prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl
    )


def _g5_prime_advanced(rng: random.Random) -> dict:
    mode = rng.choice(("sum_primes", "tricky_pick", "two_primes", "min_combo", "count_primes"))
    if mode == "sum_primes":
        chosen_primes = rng.sample(_PRIMES_100[:12], 2)
        chosen_comps = rng.sample(_TRICKY_COMPOSITES[:15], 3)
        nums = [*chosen_primes, *chosen_comps]
        rng.shuffle(nums)
        ans = sum(chosen_primes)
        nums_str = "、".join(str(x) for x in nums)
        primes_sorted = "、".join(str(x) for x in sorted(chosen_primes))
        prompt = f"在 {nums_str} 这五个数中，所有质数的和是（ ）。"
        expl = f"这五个数中的质数是 {primes_sorted}，它们的和是 {ans}。"
        return _make_num_question(
            rng, 5, "质数与合数", "advanced", prompt, str(ans), _int_distractors(ans, rng, min_val=2), expl
        )

    if mode == "tricky_pick":
        ans = rng.choice(_PRIMES_100[5:22])
        comps = rng.sample(_TRICKY_COMPOSITES, 3)
        nums = [ans, *comps]
        rng.shuffle(nums)
        nums_str = "、".join(str(x) for x in nums)
        comp_facts = "，".join(
            f"{c} = {f} × {c // f}"
            for c in comps
            for f in (_smallest_factor(c),)
        )
        prompt = f"在 {nums_str} 这四个数中，唯一的质数是（ ）。"
        expl = f"{comp_facts}，它们都是合数，只有 {ans} 是质数。"
        return _make_sc(rng, 5, "质数与合数", "advanced", prompt, str(ans), [str(c) for c in comps], expl)

    if mode == "two_primes":
        p1, p2 = sorted(rng.sample(_PRIMES_100[:10], 2))
        s = p1 + p2
        prod = p1 * p2
        ans = p2
        prompt = f"两个不同质数的和是 {s}，积是 {prod}，这两个质数中较大的一个是（ ）。"
        expl = f"把 {prod} 分解质因数为 {p1} × {p2}，且 {p1} + {p2} = {s}，所以较大的质数是 {ans}。"
        return _make_num_question(
            rng, 5, "质数与合数", "advanced", prompt, str(ans), _int_distractors(ans, rng, min_val=2), expl
        )

    if mode == "min_combo":
        k = rng.randint(3, 25)
        if rng.random() < 0.5:
            ans = (2 + 4) * k
            prompt = f"最小的质数与最小的合数的和再乘 {k}，结果是（ ）。"
            expl = f"最小的质数是 2，最小的合数是 4，（2 + 4）× {k} = {ans}。"
        else:
            ans = 3 * 4 + k
            prompt = f"最小的奇质数与最小的合数的积加上 {k}，结果是（ ）。"
            expl = f"最小的奇质数是 3，最小的合数是 4，3 × 4 + {k} = {ans}。"
        return _make_num_question(
            rng, 5, "质数与合数", "advanced", prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl
        )

    low = rng.randint(2, 20)
    high = low + rng.randint(10, 20)
    primes_in_range = [p for p in _PRIMES_100 if low <= p <= high]
    ans = len(primes_in_range)
    prompt = f"从 {low} 到 {high}（包含两端）的自然数中，一共有（ ）个质数。"
    expl = f"区间内的质数有 {'、'.join(str(x) for x in primes_in_range)}，共 {ans} 个。"
    return _make_num_question(
        rng, 5, "质数与合数", "advanced", prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl
    )


def _g5_prime_composite(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        return _g5_prime_basic(rng)
    return _g5_prime_advanced(rng)


def _g5_cuboid_cube(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        if rng.random() < 0.5:
            a = rng.randint(3, 12)
            if rng.random() < 0.5:
                ans = 6 * a * a
                prompt = f"一个正方体木块的棱长是 {a} 厘米，它的表面积是（ ）平方厘米。"
                expl = f"正方体表面积 = 棱长 × 棱长 × 6 = {a} × {a} × 6 = {ans} 平方厘米。"
            else:
                ans = a * a * a
                prompt = f"一个正方体礼盒的棱长是 {a} 分米，它的体积是（ ）立方分米。"
                expl = f"正方体体积 = 棱长 × 棱长 × 棱长 = {a} × {a} × {a} = {ans} 立方分米。"
        else:
            l = rng.randint(5, 14)
            w = rng.randint(3, 10)
            h = rng.randint(2, 9)
            ans = l * w * h
            prompt = f"一个长方体长 {l} 厘米、宽 {w} 厘米、高 {h} 厘米，它的体积是（ ）立方厘米。"
            expl = f"长方体体积 = 长 × 宽 × 高 = {l} × {w} × {h} = {ans} 立方厘米。"
    else:
        if rng.random() < 0.5:
            l = rng.randint(4, 12)
            w = rng.randint(3, 9)
            h = rng.randint(3, 8)
            ans = l * w + 2 * (l * h + w * h)
            prompt = f"做一个无盖的长方体玻璃鱼缸，长 {l} 分米、宽 {w} 分米、高 {h} 分米，至少需要玻璃（ ）平方分米。"
            expl = f"无盖鱼缸有 5 个面：{l}×{w} + 2×({l}×{h} + {w}×{h}) = {ans} 平方分米。"
        else:
            l = rng.randint(4, 12)
            w = rng.randint(3, 10)
            h = rng.randint(2, 9)
            vol = l * w * h
            ans = h
            prompt = f"一个长方体水箱容积是 {vol} 立方分米，底面长 {l} 分米、宽 {w} 分米，水箱的高是（ ）分米。"
            expl = f"底面积 = {l} × {w} = {l * w} 平方分米，高 = 体积 ÷ 底面积 = {vol} ÷ {l * w} = {h} 分米。"

    return _make_num_question(
        rng,
        5,
        "长方体与正方体",
        difficulty,
        prompt,
        str(ans),
        _int_distractors(ans, rng, min_val=1, offsets=(2, -2, 4, -4, 10, -10, 1, -1)),
        expl,
    )


def _g5_fraction_props(rng: random.Random, difficulty: str) -> dict:
    dec_frac_pairs = (
        ("0.5", "1/2"),
        ("0.25", "1/4"),
        ("0.75", "3/4"),
        ("0.2", "1/5"),
        ("0.4", "2/5"),
        ("0.6", "3/5"),
        ("0.8", "4/5"),
        ("0.125", "1/8"),
        ("0.375", "3/8"),
        ("0.625", "5/8"),
        ("0.875", "7/8"),
        ("0.1", "1/10"),
        ("0.3", "3/10"),
        ("0.7", "7/10"),
        ("0.9", "9/10"),
    )
    if difficulty == "basic":
        mode = rng.choice(("dec_to_frac", "frac_to_dec", "equiv_frac"))
        if mode == "dec_to_frac":
            dec_s, frac_s = rng.choice(dec_frac_pairs)
            ans_f = Fraction(frac_s)
            prompt = f"把小数 {dec_s} 化成分数（用最简分数表示）是（ ）。"
            expl = f"{dec_s} 化成分数并约分到最简形式是 {frac_s}。"
            return _make_num_question(rng, 5, "分数的意义与性质", difficulty, prompt, frac_s, _frac_distractors(ans_f, rng, proper_only=True), expl)
        if mode == "frac_to_dec":
            dec_s, frac_s = rng.choice(dec_frac_pairs)
            dec_val = Decimal(dec_s)
            prompt = f"把分数 {frac_s} 化成小数是（ ）。"
            expl = f"用分子除以分母：{frac_s.replace('/', ' ÷ ')} = {dec_s}。"
            return _make_num_question(rng, 5, "分数的意义与性质", difficulty, prompt, dec_s, _dec_distractors(dec_val, rng, step=Decimal("0.05"), min_val=Decimal("0.05")), expl)

        d = rng.randint(3, 9)
        n = rng.randint(1, d - 1)
        while math.gcd(n, d) != 1:
            n = rng.randint(1, d - 1)
        k = rng.randint(2, 8)
        ans = n * k
        prompt = f"根据分数的基本性质：{n}/{d} = （ ）/{d * k}。"
        expl = f"分母 {d} 乘 {k} 变成 {d * k}，分子 {n} 也要乘 {k}，得 {ans}。"
        return _make_num_question(rng, 5, "分数的意义与性质", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl)

    # advanced: 异分母分数加减或真假分数判断
    if rng.random() < 0.7:
        dens = (2, 3, 4, 5, 6, 8, 10, 12)
        d1, d2 = rng.sample(dens, 2)
        n1 = rng.randint(1, d1 - 1)
        n2 = rng.randint(1, d2 - 1)
        f1, f2 = Fraction(n1, d1), Fraction(n2, d2)
        if rng.random() < 0.5:
            res = f1 + f2
            prompt = f"计算（结果用最简分数或整数表示）：{f1} + {f2} = （ ）"
            expl = f"先通分再相加并约分：{f1} + {f2} = {_fmt_frac(res)}。"
        else:
            big, small = (f1, f2) if f1 >= f2 else (f2, f1)
            if big == small:
                big = Fraction(d1 - 1, d1)
                small = Fraction(1, d2)
                if big < small:
                    big, small = small, big
            res = big - small
            prompt = f"计算（结果用最简分数或整数表示）：{big} - {small} = （ ）"
            expl = f"先通分再相减并约分：{big} - {small} = {_fmt_frac(res)}。"
        return _make_num_question(rng, 5, "分数的意义与性质", difficulty, prompt, _fmt_frac(res), _frac_distractors(res, rng), expl)

    den = rng.randint(4, 11)
    is_proper = rng.random() < 0.5
    num = rng.randint(1, den - 1) if is_proper else rng.randint(den, den + 6)
    ask_proper = rng.random() < 0.5
    if ask_proper:
        prompt = f"判断对错：分数 {num}/{den} 是真分数。"
        is_true = num < den
        expl = f"分子小于分母的分数是真分数，{num} {'<' if num < den else '≥'} {den}。"
    else:
        prompt = f"判断对错：分数 {num}/{den} 是假分数。"
        is_true = num >= den
        expl = f"分子大于或等于分母的分数是假分数，{num} {'≥' if num >= den else '<'} {den}。"
    return _make_tf(rng, 5, "分数的意义与性质", difficulty, prompt, is_true, expl)


def _g5_probability_position(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        if rng.random() < 0.5:
            counts = rng.sample(range(2, 12), 3)
            colors = ["红", "蓝", "黄"]
            rng.shuffle(colors)
            pairs = list(zip(colors, counts))
            best_color = max(pairs, key=lambda item: item[1])[0]
            desc = "、".join(f"{cnt} 个{col}球" for col, cnt in pairs)
            prompt = f"盒子里有大小相同的 {desc}，任意摸出一个球，摸到（ ）球的可能性最大。"
            expl = f"数量越多摸到的可能性越大，其中{best_color}球最多，可能性最大。"
            return _make_sc(rng, 5, "可能性与数对位置", difficulty, prompt, best_color, [c for c in ("红", "蓝", "黄", "绿") if c != best_color], expl)

        name = rng.choice(_NAMES)
        col = rng.randint(2, 8)
        row = rng.randint(2, 8)
        if col == row:
            row += 1
        ans = f"({col}, {row})"
        cands = [f"({row}, {col})", f"({col + 1}, {row})", f"({col}, {row + 1})", f"({row + 1}, {col})"]
        prompt = f"{name}在教室里的位置是第 {col} 列第 {row} 行，用数对表示为（ ）。"
        expl = f"数对表示位置时先写列再写行，即 {ans}。"
        return _make_sc(rng, 5, "可能性与数对位置", difficulty, prompt, ans, cands, expl)

    # advanced
    if rng.random() < 0.6:
        col = rng.randint(1, 7)
        row = rng.randint(1, 7)
        dx = rng.randint(1, 4)
        dy = rng.randint(1, 4)
        nc, nr = col + dx, row + dy
        ans = f"({nc}, {nr})"
        cands = [
            f"({nr}, {nc})",
            f"({col + dy}, {row + dx})",
            f"({nc + 1}, {nr})",
            f"({nc}, {nr + 1})",
            f"({nc + 1}, {nr + 1})",
            f"({max(1, col - dx)}, {nr})",
        ]
        prompt = f"点 A 的位置用数对表示是 ({col}, {row})，将它向右平移 {dx} 格、再向上平移 {dy} 格后，新位置的数对是（ ）。"
        expl = f"向右平移列数加 {dx}（{col}+{dx}={nc}），向上平移行数加 {dy}（{row}+{dy}={nr}），得到 {ans}。"
        return _make_sc(rng, 5, "可能性与数对位置", difficulty, prompt, ans, cands, expl)

    k = rng.randint(4, 15)
    color = rng.choice(("红", "黄", "蓝"))
    other = "白" if color != "白" else "黑"
    if rng.random() < 0.5:
        prompt = f"判断对错：一个不透明袋子里全部放着 {k} 个{color}球，任意摸出 1 个，摸到{other}球是不可能的。"
        expl = f"袋子里只有{color}球没有{other}球，摸到{other}球是不可能事件，说法正确。"
        return _make_tf(rng, 5, "可能性与数对位置", difficulty, prompt, True, expl)
    prompt = f"判断对错：一个不透明袋子里全部放着 {k} 个{color}球，任意摸出 1 个，摸到{color}球只是“可能”，不一定每次都摸到。"
    expl = f"袋子里全是{color}球，每次必然摸到{color}球，属于“一定”事件，所以原说法错误。"
    return _make_tf(rng, 5, "可能性与数对位置", difficulty, prompt, False, expl)


# ---------------------------------------------------------------------------
# Grade 6 generators
# ---------------------------------------------------------------------------


def _g6_fraction_mul_div(rng: random.Random, difficulty: str) -> dict:
    d1 = rng.randint(3, 9)
    n1 = rng.randint(1, d1 - 1)
    f1 = Fraction(n1, d1)

    if difficulty == "basic":
        mode = rng.choice(("mul_int", "mul_frac", "div_int"))
        if mode == "mul_int":
            k = rng.randint(2, 12)
            res = f1 * k
            prompt = f"计算（结果用最简分数或整数表示）：{f1} × {k} = （ ）"
            expl = f"分子与整数相乘再约分：{f1.numerator} × {k} / {f1.denominator} = {_fmt_frac(res)}。"
        elif mode == "mul_frac":
            d2 = rng.randint(3, 9)
            n2 = rng.randint(1, d2 - 1)
            f2 = Fraction(n2, d2)
            res = f1 * f2
            prompt = f"计算（结果用最简分数或整数表示）：{f1} × {f2} = （ ）"
            expl = f"分子相乘作分子、分母相乘作分母并约分，得 {_fmt_frac(res)}。"
        else:
            k = rng.randint(2, 6)
            res = f1 / k
            prompt = f"计算（结果用最简分数或整数表示）：{f1} ÷ {k} = （ ）"
            expl = f"除以 {k} 等于乘 1/{k}，{f1} × 1/{k} = {_fmt_frac(res)}。"
    else:
        if rng.random() < 0.6:
            d2 = rng.randint(3, 9)
            n2 = rng.randint(1, d2 - 1)
            f2 = Fraction(n2, d2)
            res = f1 / f2
            prompt = f"计算（结果用最简分数或整数表示）：{f1} ÷ {f2} = （ ）"
            expl = f"除以一个分数等于乘它的倒数：{f1} × {f2.denominator}/{f2.numerator} = {_fmt_frac(res)}。"
        else:
            name = rng.choice(_NAMES)
            item = rng.choice(_WEIGHT_ITEMS)
            total = rng.randint(2, 6) * f1.denominator
            res = Fraction(total) * (1 - f1)
            prompt = f"{name}有一袋 {total} 千克的{item}，分出其中的 {f1} 后，还剩（ ）千克（结果用最简分数或整数表示）。"
            expl = f"剩下的分率是 1 - {f1} = {1 - f1}，{total} × {1 - f1} = {_fmt_frac(res)} 千克。"

    ans_str = _fmt_frac(res)
    return _make_num_question(
        rng, 6, "分数乘除法", difficulty, prompt, ans_str, _frac_distractors(res, rng), expl
    )


def _g6_ratio(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        a, b = rng.choice(((2, 3), (3, 4), (3, 5), (4, 5), (5, 6), (2, 5), (4, 7)))
        if rng.random() < 0.5:
            k = rng.randint(2, 9)
            ans = f"{a}:{b}"
            raw_pairs = [
                (b, a),
                (a + 1, b),
                (a, b + 1),
                (a + 2, b + 1),
                (a + 1, b + 2),
                (a - 1, b),
                (a, b - 1),
                (b + 1, a),
                (b, a + 1),
                (2, 3),
                (3, 4),
                (3, 5),
                (4, 5),
                (5, 6),
                (2, 5),
                (4, 7),
            ]
            seen_ratios: set[Fraction] = {Fraction(a, b), Fraction(1, 1)}
            cands: list[str] = []
            for x, y in raw_pairs:
                if x < 1 or y < 1 or math.gcd(x, y) != 1:
                    continue
                ratio = Fraction(x, y)
                if ratio in seen_ratios:
                    continue
                seen_ratios.add(ratio)
                cands.append(f"{x}:{y}")
            rng.shuffle(cands)
            prompt = f"把 {a * k} : {b * k} 化成最简整数比是（ ）。"
            expl = f"前项和后项同时除以最大公因数 {k}，得到 {a}:{b}。"
            return _make_sc(rng, 6, "比与按比例分配", difficulty, prompt, ans, cands, expl)

        k = rng.randint(4, 25)
        total = (a + b) * k
        ans_num = b * k
        prompt = f"把 {total} 本书按 {a} : {b} 分给甲、乙两班，乙班分得（ ）本。"
        expl = f"总份数 = {a} + {b} = {a + b} 份，每份 {total} ÷ {a + b} = {k} 本，乙班占 {b} 份，得 {ans_num} 本。"
        return _make_num_question(
            rng, 6, "比与按比例分配", difficulty, prompt, str(ans_num), _int_distractors(ans_num, rng, min_val=1), expl
        )

    # advanced
    mode = rng.choice(("rect_area", "triangle_angle", "diff_alloc"))
    if mode == "rect_area":
        a, b = rng.choice(((3, 2), (4, 3), (5, 2), (5, 3), (4, 1), (5, 4), (7, 3), (7, 5)))
        k = rng.randint(2, 12)
        perim = 2 * k * (a + b)
        length, width = k * a, k * b
        ans = length * width
        prompt = f"一个长方形的周长是 {perim} 厘米，长与宽的比是 {a} : {b}，它的面积是（ ）平方厘米。"
        expl = f"长 + 宽 = {perim} ÷ 2 = {perim // 2} 厘米，每份 {k} 厘米，所以长 {length} 厘米、宽 {width} 厘米，面积为 {ans} 平方厘米。"
    elif mode == "triangle_angle":
        ratios = rng.choice((
            (1, 2, 3),
            (1, 1, 2),
            (2, 3, 4),
            (1, 3, 5),
            (3, 4, 5),
            (1, 3, 6),
            (1, 2, 2),
            (2, 2, 5),
            (1, 4, 5),
            (2, 3, 5),
            (1, 4, 7),
            (2, 5, 5),
            (3, 5, 7),
            (4, 5, 6),
        ))
        total_parts = sum(ratios)
        unit = 180 // total_parts
        r_str = " : ".join(str(x) for x in ratios)
        if rng.random() < 0.5:
            target_part = max(ratios)
            angle_label = "最大"
        else:
            target_part = min(ratios)
            angle_label = "最小"
        ans = target_part * unit
        prompt = f"一个三角形三个内角的度数比是 {r_str}，其中{angle_label}的一个内角是（ ）°。"
        expl = f"三角形内角和 180°，共 {total_parts} 份，每份 {unit}°，{angle_label}角占 {target_part} 份，即 {ans}°。"
    else:
        a, b = rng.choice(((5, 3), (7, 4), (5, 2), (4, 3), (7, 5), (8, 5), (9, 4)))
        k = rng.randint(3, 18)
        diff = (a - b) * k
        ans = (a + b) * k
        template = rng.choice((
            "甲、乙两班图书的数量比是 {a} : {b}，甲班比乙班多 {diff} 本，两班一共有图书（ ）本。",
            "学校科技组和合唱队的人数比是 {a} : {b}，科技组比合唱队多 {diff} 人，两个社团共有（ ）人。",
            "果园里苹果树和梨树的棵数比是 {a} : {b}，苹果树比梨树多 {diff} 棵，果园里共有果树（ ）棵。",
        ))
        prompt = template.format(a=a, b=b, diff=diff)
        expl = f"相差份数 = {a} - {b} = {a - b} 份，每份 {diff} ÷ {a - b} = {k}，总数占 {a + b} 份，共 {ans}。"
    return _make_num_question(
        rng, 6, "比与按比例分配", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl
    )


def _g6_percent_discount(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        if rng.random() < 0.5:
            orig = rng.randint(4, 30) * 20
            zhe = rng.choice((6, 7, 8, 9))
            rate = Decimal(zhe) / Decimal(10)
            ans = Decimal(orig) * rate
            prompt = f"一件运动服原价 {orig} 元，现在打{zhe}折出售，现价是（ ）元。"
            expl = f"打{zhe}折即按原价的 {zhe * 10}% 出售：{orig} × {_fmt_dec(rate)} = {_fmt_dec(ans)} 元。"
            return _make_num_question(
                rng,
                6,
                "百分数与折扣",
                difficulty,
                prompt,
                _fmt_dec(ans),
                _dec_distractors(ans, rng, step=Decimal("10"), min_val=Decimal("1")),
                expl,
            )

        total = rng.choice((20, 25, 40, 50, 100, 200))
        step_pct = 100 // math.gcd(100, total)
        pct = rng.randrange(step_pct * 3, 96, step_pct)
        good = total * pct // 100
        prompt = f"六年级某班共种植了 {total} 棵树苗，成活了 {good} 棵，这批树苗的成活率是（ ）%。"
        expl = f"成活率 = {good} ÷ {total} × 100% = {pct}%。"
        return _make_num_question(
            rng,
            6,
            "百分数与折扣",
            difficulty,
            prompt,
            str(pct),
            [d for d in _int_distractors(pct, rng, min_val=1) if int(d) <= 100],
            expl,
            acceptable_answers=[f"{pct}%"],
        )

    # advanced: 已知折后价求原价，或涨跌百分之几
    if rng.random() < 0.5:
        orig = rng.randint(5, 35) * 20
        zhe = rng.choice((7, 8, 9))
        sale = orig * zhe // 10
        ans = orig
        prompt = f"一套图书打{zhe}折后售价为 {sale} 元，这套图书的原价是（ ）元。"
        expl = f"原价 = 现价 ÷ 折扣 = {sale} ÷ 0.{zhe} = {orig} 元。"
    else:
        orig = rng.randint(4, 25) * 20
        pct = rng.choice((10, 15, 20, 25))
        if rng.random() < 0.5:
            ans = orig * (100 - pct) // 100
            prompt = f"某品牌书包原价 {orig} 元，活动期间降价 {pct}%，现价是（ ）元。"
            expl = f"现价 = {orig} × (1 - {pct}%) = {ans} 元。"
        else:
            ans = orig * (100 + pct) // 100
            prompt = f"某小区去年绿化面积 {orig} 平方米，今年比去年增加了 {pct}%，今年绿化面积是（ ）平方米。"
            expl = f"今年面积 = {orig} × (1 + {pct}%) = {ans} 平方米。"
    return _make_num_question(
        rng,
        6,
        "百分数与折扣",
        difficulty,
        prompt,
        str(ans),
        _int_distractors(ans, rng, min_val=1, offsets=(10, -10, 20, -20, 50, -50)),
        expl,
    )


def _g6_circle(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        r = rng.randint(2, 24)
        mode = rng.choice(("circ_r", "circ_d", "area_r", "area_d"))
        if mode == "circ_r":
            obj, unit = rng.choice((("圆", "厘米"), ("圆形铁环", "厘米"), ("圆形草坪", "米")))
            ans = Decimal(2) * _PI * Decimal(r)
            prompt = f"一个{obj}的半径是 {r} {unit}，它的周长是（ ）{unit}。（π取3.14）"
            expl = f"圆的周长 C = 2πr = 2 × 3.14 × {r} = {_fmt_dec(ans)} {unit}。"
        elif mode == "circ_d":
            d = 2 * r
            obj, unit = rng.choice((("圆形钟面", "厘米"), ("圆形盘子", "厘米"), ("圆形水池", "米")))
            ans = _PI * Decimal(d)
            prompt = f"一个{obj}的直径是 {d} {unit}，它的周长是（ ）{unit}。（π取3.14）"
            expl = f"圆的周长 C = πd = 3.14 × {d} = {_fmt_dec(ans)} {unit}。"
        elif mode == "area_r":
            obj, unit = rng.choice((("圆形花坛", "米"), ("圆形广场", "米"), ("圆形桌面", "分米")))
            ans = _PI * Decimal(r * r)
            prompt = f"一个{obj}的半径是 {r} {unit}，它的面积是（ ）平方{unit}。（π取3.14）"
            expl = f"圆的面积 S = πr² = 3.14 × {r}² = 3.14 × {r * r} = {_fmt_dec(ans)} 平方{unit}。"
        else:
            d = 2 * r
            obj, unit = rng.choice((("圆形镜面", "厘米"), ("圆形井盖", "分米"), ("圆形花圃", "米")))
            ans = _PI * Decimal(r * r)
            prompt = f"一个{obj}的直径是 {d} {unit}，它的面积是（ ）平方{unit}。（π取3.14）"
            expl = f"半径 r = {d} ÷ 2 = {r} {unit}，圆的面积 S = πr² = 3.14 × {r}² = {_fmt_dec(ans)} 平方{unit}。"
    else:
        mode = rng.choice(("c_to_area", "ring", "semi_perim"))
        if mode == "c_to_area":
            r = rng.randint(2, 16)
            c = Decimal(2) * _PI * Decimal(r)
            ans = _PI * Decimal(r * r)
            prompt = f"一个圆的周长是 {_fmt_dec(c)} 厘米，这个圆的面积是（ ）平方厘米。（π取3.14）"
            expl = f"先求半径：r = {_fmt_dec(c)} ÷ 3.14 ÷ 2 = {r} 厘米，再求面积：3.14 × {r}² = {_fmt_dec(ans)} 平方厘米。"
        elif mode == "ring":
            r_in = rng.randint(2, 9)
            r_out = rng.randint(r_in + 2, 15)
            ans = _PI * Decimal(r_out * r_out - r_in * r_in)
            prompt = f"一个圆环的外圆半径是 {r_out} 厘米，内圆半径是 {r_in} 厘米，这个圆环的面积是（ ）平方厘米。（π取3.14）"
            expl = f"圆环面积 = π(R² - r²) = 3.14 × ({r_out * r_out} - {r_in * r_in}) = {_fmt_dec(ans)} 平方厘米。"
        else:
            r = rng.randint(2, 18)
            ans = _PI * Decimal(r) + Decimal(2 * r)
            prompt = f"一个半圆形花坛的半径是 {r} 米，它的周长是（ ）米。（π取3.14）"
            expl = f"半圆周长 = πr + 2r = 3.14 × {r} + {2 * r} = {_fmt_dec(ans)} 米。"

    return _make_num_question(
        rng,
        6,
        "圆的周长与面积",
        difficulty,
        prompt,
        _fmt_dec(ans),
        _dec_distractors(ans, rng, step=Decimal("3.14"), min_val=Decimal("1")),
        expl,
    )


def _g6_cylinder_cone(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        r = rng.randint(2, 8)
        if rng.random() < 0.5:
            h = rng.randint(3, 14)
            ans = _PI * Decimal(r * r * h)
            prompt = f"一个圆柱形水杯的底面半径是 {r} 厘米，高是 {h} 厘米，它的体积是（ ）立方厘米。（π取3.14）"
            expl = f"圆柱体积 = πr²h = 3.14 × {r}² × {h} = 3.14 × {r * r * h} = {_fmt_dec(ans)} 立方厘米。"
        else:
            h = rng.randint(1, 5) * 3
            ans = _PI * Decimal(r * r * (h // 3))
            prompt = f"一个圆锥形沙堆的底面半径是 {r} 米，高是 {h} 米，它的体积是（ ）立方米。（π取3.14）"
            expl = f"圆锥体积 = (1/3)πr²h = (1/3) × 3.14 × {r}² × {h} = {_fmt_dec(ans)} 立方米。"
    else:
        mode = rng.choice(("diam_cyl", "diff_vol", "rev_height"))
        if mode == "diam_cyl":
            r = rng.randint(2, 7)
            d = 2 * r
            h = rng.randint(4, 12)
            ans = _PI * Decimal(r * r * h)
            prompt = f"一个圆柱形铁桶底面直径是 {d} 分米，高是 {h} 分米，它的容积是（ ）立方分米。（π取3.14）"
            expl = f"半径 r = {d} ÷ 2 = {r} 分米，体积 = 3.14 × {r}² × {h} = {_fmt_dec(ans)} 立方分米。"
        elif mode == "diff_vol":
            r = rng.randint(2, 7)
            h = rng.randint(1, 4) * 3
            v_cone = _PI * Decimal(r * r * (h // 3))
            v_cyl = v_cone * Decimal(3)
            ans = v_cyl - v_cone
            prompt = f"一个圆柱和一个圆锥等底等高，它们的底面半径都是 {r} 厘米，高都是 {h} 厘米，圆柱比圆锥体积大（ ）立方厘米。（π取3.14）"
            expl = f"等底等高时圆柱体积是圆锥的 3 倍，圆锥体积为 {_fmt_dec(v_cone)} 立方厘米，相差 2 × {_fmt_dec(v_cone)} = {_fmt_dec(ans)} 立方厘米。"
        else:
            r = rng.randint(2, 6)
            h = rng.randint(3, 12)
            vol = _PI * Decimal(r * r * h)
            ans = Decimal(h)
            prompt = f"一个圆柱的体积是 {_fmt_dec(vol)} 立方厘米，底面半径是 {r} 厘米，它的高是（ ）厘米。（π取3.14）"
            expl = f"底面积 S = 3.14 × {r}² = {_fmt_dec(_PI * Decimal(r * r))} 平方厘米，高 = 体积 ÷ 底面积 = {h} 厘米。"

    return _make_num_question(
        rng,
        6,
        "圆柱与圆锥体积",
        difficulty,
        prompt,
        _fmt_dec(ans),
        _dec_distractors(ans, rng, step=Decimal("3.14"), min_val=Decimal("1")),
        expl,
    )


def _g6_proportion_scale(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        if rng.random() < 0.55:
            a = rng.randint(2, 9)
            b = rng.randint(2, 9)
            if a == b:
                b += 1
            k = rng.randint(2, 8)
            c = a * k
            ans = b * k
            prompt = f"解比例：{a} : {b} = {c} : x，x = （ ）。"
            expl = f"根据比例的基本性质，{a}x = {b} × {c} = {b * c}，解得 x = {ans}。"
            return _make_num_question(rng, 6, "比例与比例尺", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl)

        rel = rng.choice((
            ("汽车行驶的速度一定时，行驶的路程与时间成（ ）。", "正比例", ("反比例", "不成比例", "无法确定"), "路程 ÷ 时间 = 速度（一定），商一定，成正比例。"),
            ("一本书的总页数一定时，每天看的页数与看完所需的天数成（ ）。", "反比例", ("正比例", "不成比例", "无法确定"), "每天看的页数 × 天数 = 总页数（一定），乘积一定，成反比例。"),
            ("单价一定时，购买同一款笔记本的数量与总价成（ ）。", "正比例", ("反比例", "不成比例", "无法确定"), "总价 ÷ 数量 = 单价（一定），成正比例。"),
            ("从甲地到乙地的总路程一定时，行车速度与所用时间成（ ）。", "反比例", ("正比例", "不成比例", "无法确定"), "速度 × 时间 = 总路程（一定），乘积一定，成反比例。"),
            ("正方形的周长与它的边长成（ ）。", "正比例", ("反比例", "不成比例", "无法确定"), "正方形周长 ÷ 边长 = 4（一定），比值一定，成正比例。"),
        ))
        return _make_sc(rng, 6, "比例与比例尺", difficulty, rel[0], rel[1], list(rel[2]), rel[3])

    # advanced: 比例尺计算
    scale_km_per_cm = rng.choice((Decimal("0.5"), Decimal("1"), Decimal("2"), Decimal("5"), Decimal("10")))
    scale_den = int(scale_km_per_cm * Decimal("100000"))
    if rng.random() < 0.55:
        cm = rng.randint(2, 14)
        ans = Decimal(cm) * scale_km_per_cm
        prompt = f"在比例尺是 1 : {scale_den} 的地图上，量得甲、乙两地相距 {cm} 厘米，两地的实际距离是（ ）千米。"
        expl = f"图上 1 厘米代表实际 {_fmt_dec(scale_km_per_cm)} 千米，{cm} 厘米代表 {cm} × {_fmt_dec(scale_km_per_cm)} = {_fmt_dec(ans)} 千米。"
        return _make_num_question(rng, 6, "比例与比例尺", difficulty, prompt, _fmt_dec(ans), _dec_distractors(ans, rng, step=Decimal("1"), min_val=Decimal("0.5")), expl)

    km = rng.choice((10, 20, 30, 40, 50, 60, 80))
    if scale_km_per_cm == Decimal("0.5"):
        ans_cm = km * 2
    else:
        ans_cm = km // int(scale_km_per_cm)
        km = ans_cm * int(scale_km_per_cm)
    prompt = f"甲、乙两城实际距离是 {km} 千米，画在比例尺为 1 : {scale_den} 的地图上，应画（ ）厘米。"
    expl = f"实际 {_fmt_dec(scale_km_per_cm)} 千米在图上画 1 厘米，{km} ÷ {_fmt_dec(scale_km_per_cm)} = {ans_cm} 厘米。"
    return _make_num_question(rng, 6, "比例与比例尺", difficulty, prompt, str(ans_cm), _int_distractors(ans_cm, rng, min_val=1), expl)


def _g6_negative_numbers(rng: random.Random, difficulty: str) -> dict:
    if difficulty == "basic":
        if rng.random() < 0.5:
            a, b = sorted(rng.sample(range(2, 18), 2))
            c = rng.randint(1, 10)
            ans = f"-{b}"
            cands = [f"-{a}", "0", str(c)]
            prompt = f"在 -{a}、-{b}、0、{c} 这四个数中，最小的一个数是（ ）。"
            expl = f"负数都小于 0 和正数，两个负数比较大小时绝对值越大反而越小，所以 -{b} 最小。"
            return _make_sc(rng, 6, "负数的认识", difficulty, prompt, ans, cands, expl)

        t_up = rng.randint(3, 22)
        t_down = rng.randint(2, 18)
        if t_up == t_down:
            t_up += 1
        ans = f"-{t_down}"
        cands = [f"+{t_down}", f"-{t_down + 2}", f"+{t_up}", f"-{max(1, t_down - 1)}"]
        prompt = f"如果零上 {t_up}℃ 记作 +{t_up}℃，那么零下 {t_down}℃ 可以记作（ ）℃。"
        expl = f"正数和负数表示具有相反意义的量，零下温度用负号表示，记作 -{t_down}℃。"
        return _make_sc(rng, 6, "负数的认识", difficulty, prompt, ans, cands, expl)

    # advanced: 温差与海拔高度差
    if rng.random() < 0.55:
        hi = rng.randint(2, 18)
        lo = rng.randint(2, 16)
        ans = hi + lo
        prompt = f"某市冬季某天的最高气温是 +{hi}℃，最低气温是 -{lo}℃，这一天的温差是（ ）℃。"
        expl = f"从 -{lo}℃ 到 0℃ 相差 {lo}℃，再到 +{hi}℃ 相差 {hi}℃，温差 = {hi} + {lo} = {ans}℃。"
        return _make_num_question(rng, 6, "负数的认识", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=1), expl)

    depth = rng.randint(15, 160)
    peak = rng.randint(120, 880)
    ans = depth + peak
    prompt = f"以海平面为 0 米基准，某海沟底部海拔记作 -{depth} 米，附近岛峰海拔记作 +{peak} 米，两者高度相差（ ）米。"
    expl = f"高度差 = {peak} + {depth} = {ans} 米。"
    return _make_num_question(rng, 6, "负数的认识", difficulty, prompt, str(ans), _int_distractors(ans, rng, min_val=10), expl)


_GRADE_GENERATORS: dict[int, tuple[_GeneratorFn, ...]] = {
    1: (_g1_within_20, _g1_within_100, _g1_rmb, _g1_compare, _g1_clock, _g1_place_value_position),
    2: (_g2_table_mul_div, _g2_within_10000, _g2_remainder_div, _g2_units),
    3: (_g3_multi_by_one, _g3_two_by_two, _g3_div_by_one, _g3_rect_square, _g3_same_den_fraction, _g3_time_and_year, _g3_decimal_prelim),
    4: (_g4_mixed_shortcut, _g4_triangle, _g4_decimal_add_sub, _g4_average, _g4_large_numbers_and_area, _g4_angles_and_quads),
    5: (
        _g5_decimal_mul_div,
        _g5_linear_equation,
        _g5_polygon_area,
        _g5_factors_gcd_lcm,
        _g5_prime_composite,
        _g5_cuboid_cube,
        _g5_fraction_props,
        _g5_probability_position,
    ),
    6: (
        _g6_fraction_mul_div,
        _g6_ratio,
        _g6_percent_discount,
        _g6_circle,
        _g6_cylinder_cone,
        _g6_proportion_scale,
        _g6_negative_numbers,
    ),
}


def generate_math_core(
    grade: int,
    difficulty: str = "basic",
    count: int = 10,
    rng: random.Random | None = None,
) -> list[dict]:
    """Generate `count` unique parameterized core math questions for `grade` (1..6)."""
    if not _is_valid_int(grade) or not (1 <= grade <= 6):
        raise ValueError(f"Invalid grade: {grade!r}. Expected an int between 1 and 6.")
    if difficulty not in ("basic", "advanced"):
        raise ValueError(
            f"Invalid difficulty: {difficulty!r}. Expected 'basic' or 'advanced'."
        )
    if not _is_valid_int(count) or not (1 <= count <= _MAX_GENERATE_COUNT):
        raise ValueError(
            f"Invalid count: {count!r}. Expected an int between 1 and {_MAX_GENERATE_COUNT}."
        )

    local_rng = rng if rng is not None else random.Random()
    generators = list(_GRADE_GENERATORS[grade])

    round_gens: list[_GeneratorFn] = []
    questions: list[dict] = []
    seen_keys: set[tuple[str, str | None]] = set()

    for _ in range(count):
        if not round_gens:
            round_gens = list(generators)
            local_rng.shuffle(round_gens)
        primary_gen = round_gens.pop()
        created: dict | None = None
        for attempt in range(40):
            gen = primary_gen if attempt < 20 else local_rng.choice(generators)
            candidate = gen(local_rng, difficulty)
            key = (candidate["prompt"], _visual_key(candidate["visual"]))
            if key not in seen_keys:
                seen_keys.add(key)
                created = candidate
                break
        if created is None:
            raise RuntimeError(
                f"Failed to generate unique math question for grade={grade}, difficulty={difficulty}"
            )
        questions.append(created)

    return questions
