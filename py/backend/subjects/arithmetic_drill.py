"""可定制规则的算法口算与计算专练生成引擎。"""

from __future__ import annotations

from decimal import Decimal
from fractions import Fraction
import random
from typing import Callable

from backend.models import make_question
from backend.subjects._common import is_valid_int, next_id

MAX_ARITHMETIC_COUNT = 100

VALID_OPERATIONS: tuple[str, ...] = (
    "add",
    "sub",
    "mul",
    "div",
    "mixed",
    "compare",
    "missing_term",
    "decimal",
    "fraction",
    "unit_convert",
)

VALID_NUMBER_RANGES: tuple[int, ...] = (10, 20, 50, 100, 1000, 10000)
VALID_CARRY_MODES: tuple[str, ...] = ("any", "force", "none")
VALID_PRESENTATIONS: tuple[str, ...] = ("horizontal", "vertical", "step_by_step")

_GRADE_PRESETS: dict[int, dict] = {
    1: {
        "operations": ["add", "sub", "compare", "missing_term"],
        "number_range": 20,
        "presentation": "horizontal",
        "with_remainder": False,
    },
    2: {
        "operations": ["add", "sub", "mul", "div"],
        "number_range": 100,
        "presentation": "horizontal",
        "with_remainder": False,
    },
    3: {
        "operations": ["add", "sub", "mul", "div", "unit_convert"],
        "number_range": 1000,
        "presentation": "horizontal",
        "with_remainder": False,
    },
    4: {
        "operations": ["add", "sub", "mul", "div", "mixed", "decimal"],
        "number_range": 1000,
        "presentation": "step_by_step",
        "with_remainder": False,
    },
    5: {
        "operations": ["decimal", "mul", "div", "mixed", "fraction"],
        "number_range": 1000,
        "presentation": "step_by_step",
        "with_remainder": False,
    },
    6: {
        "operations": ["fraction", "decimal", "mixed", "compare", "unit_convert"],
        "number_range": 1000,
        "presentation": "horizontal",
        "with_remainder": False,
    },
}

_DrillTuple = tuple[str, str, str, str, str, list[str]]

_COMPARE_ZH: dict[str, str] = {
    ">": "大于",
    "<": "小于",
    "=": "等于",
}

# (min_grade, factor, big_unit, small_unit, category_label)
_UNIT_RULES: tuple[tuple[int, int, str, str, str], ...] = (
    (1, 10, "元", "角", "人民币换算"),
    (1, 10, "角", "分", "人民币换算"),
    (1, 10, "米", "分米", "长度换算"),
    (1, 10, "分米", "厘米", "长度换算"),
    (2, 100, "元", "分", "人民币换算"),
    (2, 10, "厘米", "毫米", "长度换算"),
    (2, 100, "米", "厘米", "长度换算"),
    (2, 1000, "千克", "克", "质量换算"),
    (3, 1000, "千米", "米", "长度换算"),
    (3, 1000, "吨", "千克", "质量换算"),
    (3, 60, "小时", "分钟", "时间换算"),
    (3, 60, "分钟", "秒", "时间换算"),
    (4, 100, "平方米", "平方分米", "面积换算"),
    (4, 100, "平方分米", "平方厘米", "面积换算"),
    (4, 100, "平方千米", "公顷", "面积换算"),
    (5, 1000, "立方米", "立方分米", "体积换算"),
    (5, 1000, "立方分米", "立方厘米", "体积换算"),
)


def _has_addition_carry(a: int, b: int) -> bool:
    """Return True if base-10 addition `a + b` produces at least one digit carry."""
    while a > 0 or b > 0:
        if (a % 10) + (b % 10) >= 10:
            return True
        a //= 10
        b //= 10
    return False


def _has_subtraction_borrow(a: int, b: int) -> bool:
    """Return True if base-10 subtraction `a - b` (a >= b) requires at least one borrow."""
    while a > 0 or b > 0:
        if (a % 10) < (b % 10):
            return True
        a //= 10
        b //= 10
    return False


def _fmt_dec(value: Decimal) -> str:
    """Format a Decimal cleanly without trailing zeros or scientific notation."""
    text = format(value, "f")
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return "0" if text in ("-0", "") else text


def _matches_carry_mode(has_event: bool, mode: str) -> bool:
    if mode == "force":
        return has_event
    if mode == "none":
        return not has_event
    return True


def get_grade_arithmetic_preset(grade: int) -> dict:
    """Return the textbook-aligned default arithmetic configuration for `grade` (1..6)."""
    if not is_valid_int(grade) or not (1 <= grade <= 6):
        raise ValueError(f"Invalid grade: {grade!r}. Expected an int between 1 and 6.")
    preset = _GRADE_PRESETS[grade]
    return {
        "operations": list(preset["operations"]),
        "number_range": preset["number_range"],
        "presentation": preset["presentation"],
        "with_remainder": preset["with_remainder"],
    }


def _validate_inputs(
    grade: int,
    count: int,
    operations: list[str] | tuple[str, ...] | None,
    number_range: int,
    carry_borrow_mode: str,
    presentation: str,
    with_remainder: bool,
) -> list[str]:
    if not is_valid_int(grade) or not (1 <= grade <= 6):
        raise ValueError(f"Invalid grade: {grade!r}. Expected an int between 1 and 6.")
    if not is_valid_int(count) or not (1 <= count <= MAX_ARITHMETIC_COUNT):
        raise ValueError(
            f"Invalid count: {count!r}. Expected an int between 1 and {MAX_ARITHMETIC_COUNT}."
        )
    if not is_valid_int(number_range) or number_range not in VALID_NUMBER_RANGES:
        raise ValueError(
            f"Invalid number_range: {number_range!r}. Expected one of {VALID_NUMBER_RANGES}."
        )
    if not isinstance(carry_borrow_mode, str) or carry_borrow_mode not in VALID_CARRY_MODES:
        raise ValueError(
            f"Invalid carry_borrow_mode: {carry_borrow_mode!r}. Expected one of {VALID_CARRY_MODES}."
        )
    if not isinstance(presentation, str) or presentation not in VALID_PRESENTATIONS:
        raise ValueError(
            f"Invalid presentation: {presentation!r}. Expected one of {VALID_PRESENTATIONS}."
        )
    if not isinstance(with_remainder, bool):
        raise ValueError(f"Invalid with_remainder: {with_remainder!r}. Expected a bool.")

    if operations is None:
        return list(_GRADE_PRESETS[grade]["operations"])

    if not isinstance(operations, (list, tuple)) or len(operations) == 0:
        raise ValueError("operations must be a non-empty list or tuple of operation names.")

    deduped: list[str] = []
    seen: set[str] = set()
    for op in operations:
        if not isinstance(op, str) or op not in VALID_OPERATIONS:
            raise ValueError(
                f"Invalid operation: {op!r}. Expected one of {VALID_OPERATIONS}."
            )
        if op not in seen:
            seen.add(op)
            deduped.append(op)
    return deduped


def _unique_id(grade: int, rng: random.Random, seen_ids: set[str]) -> str:
    qid = next_id("ari", grade, rng)
    while qid in seen_ids:
        qid = next_id("ari", grade, rng)
    seen_ids.add(qid)
    return qid


def _make_drill_question(
    grade: int,
    category: str,
    prompt: str,
    answer: str,
    explanation: str,
    rng: random.Random,
    seen_ids: set[str],
    *,
    acceptable_answers: list[str] | None = None,
) -> dict:
    return make_question(
        qid=_unique_id(grade, rng, seen_ids),
        grade=grade,
        subject="math",
        category=category,
        difficulty="basic",
        question_type="fill_blank",
        prompt=prompt,
        options=[],
        answer=answer,
        acceptable_answers=acceptable_answers or [],
        explanation=explanation,
    )


def _format_add_item(a: int, b: int) -> _DrillTuple:
    ans = a + b
    has_carry = _has_addition_carry(a, b)
    note = "（计算时注意满十向前一位进 1）" if has_carry else ""
    return (
        f"add:{a}+{b}",
        "加法计算",
        f"{a} + {b} = （ ）",
        str(ans),
        f"{a} + {b} = {ans}{note}。",
        [],
    )


def _format_sub_item(a: int, b: int) -> tuple[str, str, str, str, str, list[str]]:
    ans = a - b
    has_borrow = _has_subtraction_borrow(a, b)
    note = "（某一位不够减时，向高一位借 1 当 10 再减）" if has_borrow else ""
    return (
        f"sub:{a}-{b}",
        "减法计算",
        f"{a} - {b} = （ ）",
        str(ans),
        f"{a} - {b} = {ans}{note}。",
        [],
    )


def _format_mul_item(a: int, b: int) -> tuple[str, str, str, str, str, list[str]]:
    ans = a * b
    return (
        f"mul:{a}*{b}",
        "乘法计算",
        f"{a} × {b} = （ ）",
        str(ans),
        f"{a} × {b} = {ans}。",
        [],
    )


def _format_div_item(
    a: int, b: int, with_remainder: bool
) -> tuple[str, str, str, str, str, list[str]]:
    q, r = divmod(a, b)
    if with_remainder:
        ans = f"{q}……{r}"
        alts = [f"{q}……{r}", f"{q}...{r}", f"{q}余{r}", f"商{q}余{r}", f"{q} …… {r}", f"{q} ... {r}"]
        expl = f"因为 {b} × {q} = {b * q}，{a} - {b * q} = {r}（余数 {r} < {b}），所以 {a} ÷ {b} = {q}……{r}。"
        return (
            f"div:{a}/{b}:rem",
            "带余除法",
            f"{a} ÷ {b} = （ ）……（ ）",
            ans,
            expl,
            alts,
        )
    return (
        f"div:{a}/{b}",
        "除法计算",
        f"{a} ÷ {b} = （ ）",
        str(q),
        f"因为 {b} × {q} = {a}，所以 {a} ÷ {b} = {q}。",
        [],
    )


def _build_small_domain_pool(
    op: str,
    grade: int,
    number_range: int,
    carry_borrow_mode: str,
    with_remainder: bool,
) -> list[tuple[str, str, str, str, str, list[str]]]:
    """Enumerate all valid items for small integer domains (`number_range <= 50`)."""
    items: list[tuple[str, str, str, str, str, list[str]]] = []
    if op == "add":
        for a in range(1, number_range):
            for b in range(1, number_range - a + 1):
                if _matches_carry_mode(_has_addition_carry(a, b), carry_borrow_mode):
                    items.append(_format_add_item(a, b))
    elif op == "sub":
        for a in range(2, number_range + 1):
            for b in range(1, a):
                if _matches_carry_mode(_has_subtraction_borrow(a, b), carry_borrow_mode):
                    items.append(_format_sub_item(a, b))
    elif op == "mul":
        max_factor = 9 if (grade <= 2 and number_range <= 50) else min(number_range, 25)
        for a in range(1, max_factor + 1):
            for b in range(1, max_factor + 1):
                if a * b <= number_range:
                    if number_range > 10 and (a == 1 or b == 1):
                        continue
                    items.append(_format_mul_item(a, b))
        if not items or (number_range == 20 and len(items) < 40):
            seen_sig = {item[0] for item in items}
            for a in range(1, max_factor + 1):
                for b in range(1, max_factor + 1):
                    if a * b <= number_range:
                        item = _format_mul_item(a, b)
                        if item[0] not in seen_sig:
                            items.append(item)
                            seen_sig.add(item[0])
    elif op == "div":
        for b in range(2, number_range + 1):
            for q in range(1, (number_range // b) + 1):
                if with_remainder:
                    for r in range(1, b):
                        a = b * q + r
                        if a <= number_range:
                            items.append(_format_div_item(a, b, True))
                else:
                    a = b * q
                    items.append(_format_div_item(a, b, False))
        if not with_remainder and len(items) < 25 and number_range <= 20:
            seen_sig = {item[0] for item in items}
            for q in range(1, number_range + 1):
                item = _format_div_item(q, 1, False)
                if item[0] not in seen_sig:
                    items.append(item)
                    seen_sig.add(item[0])
    elif op == "missing_term":
        for a in range(1, number_range):
            for b in range(1, number_range - a + 1):
                if _matches_carry_mode(_has_addition_carry(a, b), carry_borrow_mode):
                    items.append(_format_missing_term_item("() + b = c", a, b))
                    items.append(_format_missing_term_item("a + () = c", a, b))
        for a in range(2, number_range + 1):
            for b in range(1, a):
                if _matches_carry_mode(_has_subtraction_borrow(a, b), carry_borrow_mode):
                    items.append(_format_missing_term_item("() - b = c", a, b))
                    items.append(_format_missing_term_item("a - () = c", a, b))
        if carry_borrow_mode == "any" and grade >= 2:
            max_f = min(9 if number_range <= 100 else 25, max(2, number_range // 2))
            for a in range(2, max_f + 1):
                for b in range(1, min(max_f, number_range // a) + 1):
                    items.append(_format_missing_term_item("() * b = c", a, b))
                    items.append(_format_missing_term_item("a * () = c", a, b))
            for b in range(2, min(9, max(2, number_range // 2)) + 1):
                for c in range(1, min(20, number_range // b) + 1):
                    items.append(_format_missing_term_item("() / b = c", b * c, b))
                    items.append(_format_missing_term_item("a / () = c", b * c, b))
    return items


def _sample_add(
    number_range: int,
    carry_borrow_mode: str,
    rng: random.Random,
) -> tuple[str, str, str, str, str, list[str]]:
    min_op = 10 if number_range >= 100 else 1
    if carry_borrow_mode == "none" and number_range >= 100:
        digits = len(str(number_range - 1))
        for _ in range(120):
            a_val = 0
            b_val = 0
            place = 1
            for _ in range(digits):
                da = rng.randint(0, 9)
                db = rng.randint(0, 9 - da)
                a_val += da * place
                b_val += db * place
                place *= 10
            if a_val >= min_op and b_val >= min_op and a_val + b_val <= number_range:
                return _format_add_item(a_val, b_val)

    for attempt in range(200):
        lo = min_op if attempt < 150 else 1
        a = rng.randint(lo, number_range - lo)
        b = rng.randint(lo, number_range - a)
        if _matches_carry_mode(_has_addition_carry(a, b), carry_borrow_mode):
            return _format_add_item(a, b)

    if carry_borrow_mode == "none":
        a = rng.randint(11, max(12, number_range // 2 - 1))
        b = 1
        while _has_addition_carry(a, b) or a + b > number_range:
            a = (a // 10) * 10 + rng.randint(1, 5)
            b = rng.randint(1, 4)
        return _format_add_item(a, b)

    # Deterministic fallback for forced carry / any when random misses
    a = rng.randint(10, number_range - 10)
    ones_a = max(1, a % 10)
    a = (a // 10) * 10 + ones_a
    ones_b = rng.randint(10 - ones_a, 9)
    b = max(1, min(number_range - a, ones_b))
    return _format_add_item(a, b)


def _sample_sub(
    number_range: int,
    carry_borrow_mode: str,
    rng: random.Random,
) -> _DrillTuple:
    min_op = 10 if number_range >= 100 else 1
    if carry_borrow_mode == "none" and number_range >= 100:
        digits = len(str(number_range - 1))
        for _ in range(120):
            a_val = 0
            b_val = 0
            place = 1
            for _ in range(digits):
                da = rng.randint(0, 9)
                db = rng.randint(0, da)
                a_val += da * place
                b_val += db * place
                place *= 10
            if a_val > b_val >= min_op and a_val <= number_range:
                return _format_sub_item(a_val, b_val)

    for attempt in range(200):
        lo = min_op if attempt < 150 else 1
        a = rng.randint(lo + 1, number_range)
        b = rng.randint(lo, a - 1)
        if _matches_carry_mode(_has_subtraction_borrow(a, b), carry_borrow_mode):
            return _format_sub_item(a, b)

    if carry_borrow_mode == "none":
        if number_range >= 100:
            digits = len(str(number_range - 1))
            a_val = 0
            b_val = 0
            place = 1
            for idx in range(digits):
                if idx == 1:
                    da = rng.randint(2, 9)
                    db = rng.randint(1, da - 1)
                else:
                    da = rng.randint(1, 9)
                    db = rng.randint(0, da)
                a_val += da * place
                b_val += db * place
                place *= 10
            return _format_sub_item(a_val, b_val)

        a = rng.randint(2, number_range)
        if a >= 10:
            ones = a % 10
            if ones == 0:
                a -= 1
                ones = a % 10
            b = rng.randint(1, ones) if a >= 10 else rng.randint(1, a - 1)
        else:
            b = rng.randint(1, a - 1)
        return _format_sub_item(a, b)

    # Deterministic fallback for forced borrow
    tens = rng.randint(2, (number_range // 10) - 1)
    a = tens * 10 + rng.randint(0, 8)
    b = rng.randint(1, tens - 1) * 10 + rng.randint((a % 10) + 1, 9)
    return _format_sub_item(a, b)


def _sample_mul(
    grade: int,
    number_range: int,
    rng: random.Random,
) -> tuple[str, str, str, str, str, list[str]]:
    if number_range == 100:
        if grade <= 2 and rng.random() < 0.7:
            a = rng.randint(2, 9)
            b = rng.randint(2, 9)
        else:
            a = rng.randint(2, 49)
            b = rng.randint(2, min(9, number_range // a))
    elif number_range == 1000:
        max_b = 9 if grade <= 3 else 45
        a = rng.randint(10, 99)
        b = rng.randint(2, min(max_b, number_range // a))
    else:  # 10000
        a = rng.randint(12, 499)
        b = rng.randint(2, min(99, number_range // a))
    if rng.random() < 0.5:
        a, b = b, a
    return _format_mul_item(a, b)


def _sample_div(
    grade: int,
    number_range: int,
    with_remainder: bool,
    rng: random.Random,
) -> tuple[str, str, str, str, str, list[str]]:
    max_div = 9 if (grade <= 3 or number_range <= 100) else min(45, number_range // 4)
    for _ in range(100):
        b = rng.randint(2, max(2, max_div))
        max_q = max(1, (number_range - (1 if with_remainder else 0)) // b)
        if grade <= 2 and number_range == 100:
            max_q = min(max_q, 9)
        q = rng.randint(1, max(1, max_q))
        if with_remainder:
            max_r = min(b - 1, number_range - b * q)
            if max_r >= 1:
                r = rng.randint(1, max_r)
                return _format_div_item(b * q + r, b, True)
        else:
            return _format_div_item(b * q, b, False)

    # Fallback guarantee
    b = 2
    q = rng.randint(1, max(1, (number_range - 1) // 2))
    a = b * q + 1 if with_remainder else b * q
    return _format_div_item(a, b, with_remainder)


def _sample_mixed(
    grade: int,
    number_range: int,
    rng: random.Random,
) -> tuple[str, str, str, str, str, list[str]]:
    if grade == 1:
        mode = rng.choice(("add_add", "add_sub", "sub_add", "sub_paren"))
        for _ in range(100):
            if mode == "add_add":
                a = rng.randint(1, max(1, number_range - 2))
                b = rng.randint(1, max(1, number_range - a - 1))
                c = rng.randint(1, max(1, number_range - a - b))
                if a + b + c <= number_range:
                    ans = a + b + c
                    return (
                        f"mix:{a}+{b}+{c}",
                        "连加混合运算",
                        f"{a} + {b} + {c} = （ ）",
                        str(ans),
                        f"从左到右计算：先算 {a} + {b} = {a + b}，再算 {a + b} + {c} = {ans}。",
                        [],
                    )
            elif mode == "add_sub":
                a = rng.randint(1, max(1, number_range - 1))
                b = rng.randint(1, max(1, number_range - a))
                if a + b >= 2:
                    c = rng.randint(1, a + b - 1)
                    ans = a + b - c
                    return (
                        f"mix:{a}+{b}-{c}",
                        "加减混合运算",
                        f"{a} + {b} - {c} = （ ）",
                        str(ans),
                        f"从左到右计算：先算 {a} + {b} = {a + b}，再算 {a + b} - {c} = {ans}。",
                        [],
                    )
            elif mode == "sub_add":
                a = rng.randint(2, number_range)
                b = rng.randint(1, a - 1)
                rem = a - b
                c = rng.randint(1, max(1, number_range - rem))
                if rem + c <= number_range:
                    ans = rem + c
                    return (
                        f"mix:{a}-{b}+{c}",
                        "加减混合运算",
                        f"{a} - {b} + {c} = （ ）",
                        str(ans),
                        f"从左到右计算：先算 {a} - {b} = {rem}，再算 {rem} + {c} = {ans}。",
                        [],
                    )
            else:
                b = rng.randint(1, max(1, number_range // 2))
                c = rng.randint(1, max(1, number_range - b - 1))
                if b + c < number_range:
                    a = rng.randint(b + c + 1, number_range)
                    ans = a - (b + c)
                    return (
                        f"mix:{a}-({b}+{c})",
                        "带括号混合运算",
                        f"{a} - ({b} + {c}) = （ ）",
                        str(ans),
                        f"先算括号内 {b} + {c} = {b + c}，再算 {a} - {b + c} = {ans}。",
                        [],
                    )

    patterns = (
        "a+b*c",
        "a-b*c",
        "a+b/c",
        "a-b/c",
        "(a+b)*c",
        "(a-b)*c",
        "(a+b)/c",
        "(a-b)/c",
    )
    max_fac = min(9 if number_range <= 100 else 25, max(2, number_range // 2))
    for _ in range(150):
        pat = rng.choice(patterns)
        if pat == "a+b*c":
            b = rng.randint(2, max_fac)
            c = rng.randint(2, max(2, min(max_fac, (number_range - 1) // b)))
            prod = b * c
            if prod < number_range:
                a = rng.randint(1, number_range - prod)
                ans = a + prod
                return (
                    f"mix:{a}+{b}*{c}",
                    "四则混合运算",
                    f"{a} + {b} × {c} = （ ）",
                    str(ans),
                    f"先算乘法 {b} × {c} = {prod}，再算 {a} + {prod} = {ans}。",
                    [],
                )
        elif pat == "a-b*c":
            b = rng.randint(2, max_fac)
            c = rng.randint(2, max(2, min(max_fac, (number_range - 1) // b)))
            prod = b * c
            if prod < number_range:
                a = rng.randint(prod + 1, number_range)
                ans = a - prod
                return (
                    f"mix:{a}-{b}*{c}",
                    "四则混合运算",
                    f"{a} - {b} × {c} = （ ）",
                    str(ans),
                    f"先算乘法 {b} × {c} = {prod}，再算 {a} - {prod} = {ans}。",
                    [],
                )
        elif pat == "a+b/c":
            c = rng.randint(2, min(9, max(2, number_range // 2)))
            q = rng.randint(1, max(1, min(15, number_range // c)))
            b = c * q
            if b <= number_range and q < number_range:
                a = rng.randint(1, number_range - q)
                ans = a + q
                return (
                    f"mix:{a}+{b}/{c}",
                    "四则混合运算",
                    f"{a} + {b} ÷ {c} = （ ）",
                    str(ans),
                    f"先算除法 {b} ÷ {c} = {q}，再算 {a} + {q} = {ans}。",
                    [],
                )
        elif pat == "a-b/c":
            c = rng.randint(2, min(9, max(2, number_range // 2)))
            q = rng.randint(1, max(1, min(15, number_range // c)))
            b = c * q
            if b <= number_range and q < number_range:
                a = rng.randint(q + 1, number_range)
                ans = a - q
                return (
                    f"mix:{a}-{b}/{c}",
                    "四则混合运算",
                    f"{a} - {b} ÷ {c} = （ ）",
                    str(ans),
                    f"先算除法 {b} ÷ {c} = {q}，再算 {a} - {q} = {ans}。",
                    [],
                )
        elif pat == "(a+b)*c":
            c = rng.randint(2, min(9, max(2, number_range // 3)))
            max_sum = number_range // c
            if max_sum >= 2:
                a = rng.randint(1, max_sum - 1)
                b = rng.randint(1, max_sum - a)
                s = a + b
                ans = s * c
                return (
                    f"mix:({a}+{b})*{c}",
                    "带括号混合运算",
                    f"({a} + {b}) × {c} = （ ）",
                    str(ans),
                    f"先算括号内 {a} + {b} = {s}，再算 {s} × {c} = {ans}。",
                    [],
                )
        elif pat == "(a-b)*c":
            c = rng.randint(2, min(9, max(2, number_range // 2)))
            max_diff = number_range // c
            if max_diff >= 1:
                diff = rng.randint(1, max_diff)
                b = rng.randint(1, max(1, number_range - diff))
                a = b + diff
                if a <= number_range:
                    ans = diff * c
                    return (
                        f"mix:({a}-{b})*{c}",
                        "带括号混合运算",
                        f"({a} - {b}) × {c} = （ ）",
                        str(ans),
                        f"先算括号内 {a} - {b} = {diff}，再算 {diff} × {c} = {ans}。",
                        [],
                    )
        elif pat == "(a+b)/c":
            c = rng.randint(2, min(9, max(2, number_range // 2)))
            q = rng.randint(1, max(1, min(15, number_range // c)))
            s = c * q
            if 2 <= s <= number_range:
                a = rng.randint(1, s - 1)
                b = s - a
                return (
                    f"mix:({a}+{b})/{c}",
                    "带括号混合运算",
                    f"({a} + {b}) ÷ {c} = （ ）",
                    str(q),
                    f"先算括号内 {a} + {b} = {s}，再算 {s} ÷ {c} = {q}。",
                    [],
                )
        else:  # (a-b)/c
            c = rng.randint(2, min(9, max(2, number_range // 2)))
            q = rng.randint(1, max(1, min(15, (number_range - 1) // c)))
            diff = c * q
            if diff < number_range:
                b = rng.randint(1, number_range - diff)
                a = b + diff
                return (
                    f"mix:({a}-{b})/{c}",
                    "带括号混合运算",
                    f"({a} - {b}) ÷ {c} = （ ）",
                    str(q),
                    f"先算括号内 {a} - {b} = {diff}，再算 {diff} ÷ {c} = {q}。",
                    [],
                )

    # Safe fallback for tiny ranges
    a = rng.randint(1, max(1, number_range - 2))
    b = rng.randint(1, max(1, number_range - a - 1))
    c = rng.randint(1, max(1, number_range - a - b))
    ans = a + b + c
    return (
        f"mix:{a}+{b}+{c}",
        "四则混合运算",
        f"{a} + {b} + {c} = （ ）",
        str(ans),
        f"先算 {a} + {b} = {a + b}，再算 {a + b} + {c} = {ans}。",
        [],
    )


def _make_expr(grade: int, number_range: int, rng: random.Random) -> tuple[str, int]:
    kinds = ["add", "sub"]
    if grade >= 2 and number_range >= 10:
        kinds.extend(["mul", "div"])
    kind = rng.choice(kinds)
    if kind == "add":
        a = rng.randint(1, max(1, number_range - 1))
        b = rng.randint(1, max(1, number_range - a))
        return (f"{a} + {b}", a + b)
    if kind == "sub":
        a = rng.randint(2, number_range)
        b = rng.randint(1, a - 1)
        return (f"{a} - {b}", a - b)
    if kind == "mul":
        max_f = 9 if number_range <= 100 else 25
        a = rng.randint(2, min(max_f, max(2, number_range // 2)))
        b = rng.randint(1, max(1, min(max_f, number_range // a)))
        return (f"{a} × {b}", a * b)
    b = rng.randint(2, min(9, max(2, number_range // 2)))
    q = rng.randint(1, max(1, min(20, number_range // b)))
    a = b * q
    return (f"{a} ÷ {b}", q)


def _sample_compare(
    grade: int,
    number_range: int,
    rng: random.Random,
) -> tuple[str, str, str, str, str, list[str]]:
    lhs_expr, lhs_val = _make_expr(grade, number_range, rng)
    target_rel = rng.choices((">", "<", "="), weights=(4, 4, 2))[0]

    if rng.random() < 0.5:
        if target_rel == "=":
            rhs_val = lhs_val
        elif target_rel == ">":
            delta = rng.randint(1, max(1, min(10, lhs_val)))
            rhs_val = max(0, lhs_val - delta)
        else:
            delta = rng.randint(1, max(1, min(10, max(1, number_range - lhs_val))))
            rhs_val = lhs_val + delta
        rhs_expr = str(rhs_val)
        rhs_expl = f"右边是 {rhs_val}"
    else:
        rhs_expr, rhs_val = _make_expr(grade, number_range, rng)
        if target_rel == "=":
            for _ in range(15):
                cand_expr, cand_val = _make_expr(grade, number_range, rng)
                if cand_expr != lhs_expr and cand_val == lhs_val:
                    rhs_expr, rhs_val = cand_expr, cand_val
                    break
        rhs_expl = f"右边 {rhs_expr} = {rhs_val}"

    if lhs_expr == rhs_expr:
        rhs_val = lhs_val + 1
        rhs_expr = str(rhs_val)
        rhs_expl = f"右边是 {rhs_val}"

    sym = ">" if lhs_val > rhs_val else ("<" if lhs_val < rhs_val else "=")
    return (
        f"cmp:{lhs_expr}?{rhs_expr}",
        "算式比大小",
        f"{lhs_expr} （ ） {rhs_expr}",
        sym,
        f"左边 {lhs_expr} = {lhs_val}，{rhs_expl}，因为 {lhs_val} {sym} {rhs_val}，所以填 {sym}。",
        [_COMPARE_ZH[sym]],
    )


def _format_missing_term_item(form: str, a: int, b: int) -> _DrillTuple:
    if form in ("() + b = c", "a + () = c"):
        c = a + b
        if form == "() + b = c":
            return (
                f"miss:?+{b}={c}",
                "求未知数",
                f"（ ） + {b} = {c}",
                str(a),
                f"一个加数 = 和 - 另一个加数，{c} - {b} = {a}。",
                [],
            )
        return (
            f"miss:{a}+?={c}",
            "求未知数",
            f"{a} + （ ） = {c}",
            str(b),
            f"一个加数 = 和 - 另一个加数，{c} - {a} = {b}。",
            [],
        )
    if form in ("() - b = c", "a - () = c"):
        c = a - b
        if form == "() - b = c":
            return (
                f"miss:?-{b}={c}",
                "求未知数",
                f"（ ） - {b} = {c}",
                str(a),
                f"被减数 = 减数 + 差，{b} + {c} = {a}。",
                [],
            )
        return (
            f"miss:{a}-?={c}",
            "求未知数",
            f"{a} - （ ） = {c}",
            str(b),
            f"减数 = 被减数 - 差，{a} - {c} = {b}。",
            [],
        )
    if form in ("() * b = c", "a * () = c"):
        c = a * b
        if form == "() * b = c":
            return (
                f"miss:?*{b}={c}",
                "求未知数",
                f"（ ） × {b} = {c}",
                str(a),
                f"一个因数 = 积 ÷ 另一个因数，{c} ÷ {b} = {a}。",
                [],
            )
        return (
            f"miss:{a}*?={c}",
            "求未知数",
            f"{a} × （ ） = {c}",
            str(b),
            f"一个因数 = 积 ÷ 另一个因数，{c} ÷ {a} = {b}。",
            [],
        )
    c = a // b
    if form == "() / b = c":
        return (
            f"miss:?/{b}={c}",
            "求未知数",
            f"（ ） ÷ {b} = {c}",
            str(a),
            f"被除数 = 除数 × 商，{b} × {c} = {a}。",
            [],
        )
    return (
        f"miss:{a}/?={c}",
        "求未知数",
        f"{a} ÷ （ ） = {c}",
        str(b),
        f"除数 = 被除数 ÷ 商，{a} ÷ {c} = {b}。",
        [],
    )


def _sample_missing_term(
    grade: int,
    number_range: int,
    carry_borrow_mode: str,
    rng: random.Random,
) -> _DrillTuple | None:
    if carry_borrow_mode != "any" or grade == 1:
        forms = ["() + b = c", "a + () = c", "() - b = c", "a - () = c"]
    else:
        forms = [
            "() + b = c",
            "a + () = c",
            "() - b = c",
            "a - () = c",
            "() * b = c",
            "a * () = c",
            "() / b = c",
            "a / () = c",
        ]

    for _ in range(150):
        form = rng.choice(forms)
        if form in ("() + b = c", "a + () = c"):
            a = rng.randint(1, max(1, number_range - 1))
            b = rng.randint(1, max(1, number_range - a))
            if not _matches_carry_mode(_has_addition_carry(a, b), carry_borrow_mode):
                continue
            return _format_missing_term_item(form, a, b)
        if form in ("() - b = c", "a - () = c"):
            a = rng.randint(2, number_range)
            b = rng.randint(1, a - 1)
            if not _matches_carry_mode(_has_subtraction_borrow(a, b), carry_borrow_mode):
                continue
            return _format_missing_term_item(form, a, b)
        if form in ("() * b = c", "a * () = c"):
            max_f = 9 if number_range <= 100 else 25
            a = rng.randint(2, min(max_f, max(2, number_range // 2)))
            b = rng.randint(1, max(1, min(max_f, number_range // a)))
            return _format_missing_term_item(form, a, b)
        b = rng.randint(2, min(9, max(2, number_range // 2)))
        c = rng.randint(1, max(1, min(20, number_range // b)))
        return _format_missing_term_item(form, b * c, b)

    # Carry/borrow-safe deterministic fallback
    if carry_borrow_mode == "any":
        a = rng.randint(1, max(1, number_range - 1))
        b = rng.randint(1, max(1, number_range - a))
        return _format_missing_term_item(rng.choice(("() + b = c", "a + () = c")), a, b)

    if carry_borrow_mode == "none":
        if number_range >= 100:
            digits = len(str(number_range - 1))
            a_val = 0
            b_val = 0
            place = 1
            for idx in range(digits):
                if idx == 1:
                    da = rng.randint(1, 8)
                    db = rng.randint(1, 9 - da)
                else:
                    da = rng.randint(1, 8)
                    db = rng.randint(0, 9 - da)
                a_val += da * place
                b_val += db * place
                place *= 10
            if a_val + b_val <= number_range and _matches_carry_mode(_has_addition_carry(a_val, b_val), "none"):
                return _format_missing_term_item(rng.choice(("() + b = c", "a + () = c")), a_val, b_val)
        for a in range(1, min(number_range, 51)):
            for b in range(1, min(number_range - a + 1, 51)):
                if _matches_carry_mode(_has_addition_carry(a, b), "none"):
                    return _format_missing_term_item("() + b = c", a, b)
        return None

    # carry_borrow_mode == "force"
    if number_range >= 20:
        tens = rng.randint(0, max(0, (number_range - 19) // 10))
        ones_a = rng.randint(1, 9)
        a = tens * 10 + ones_a
        max_ones_b = min(9, number_range - a)
        min_ones_b = 10 - ones_a
        if min_ones_b <= max_ones_b:
            b = rng.randint(min_ones_b, max_ones_b)
            if _matches_carry_mode(_has_addition_carry(a, b), "force"):
                return _format_missing_term_item(rng.choice(("() + b = c", "a + () = c")), a, b)

    for a in range(1, min(number_range, 51)):
        for b in range(1, min(number_range - a + 1, 51)):
            if _matches_carry_mode(_has_addition_carry(a, b), "force"):
                return _format_missing_term_item("() + b = c", a, b)
    for a in range(2, min(number_range + 1, 51)):
        for b in range(1, a):
            if _matches_carry_mode(_has_subtraction_borrow(a, b), "force"):
                return _format_missing_term_item("() - b = c", a, b)
    return None


def _sample_decimal(
    grade: int,
    number_range: int,
    rng: random.Random,
) -> tuple[str, str, str, str, str, list[str]]:
    ops = ["add", "sub"] if grade <= 4 else ["add", "sub", "mul", "div"]
    op = rng.choice(ops)
    scale = 10 if (number_range <= 20 or rng.random() < 0.65) else 100
    max_units = min(number_range * scale, 100000)

    if op == "add":
        a_u = rng.randint(1, max(1, max_units - 2))
        b_u = rng.randint(1, max(1, max_units - a_u))
        for _ in range(20):
            if a_u % scale != 0 or b_u % scale != 0:
                break
            a_u = rng.randint(1, max(1, max_units - 2))
            b_u = rng.randint(1, max(1, max_units - a_u))
        if a_u % scale == 0 and b_u % scale == 0:
            if a_u + b_u < max_units:
                a_u += 1
            elif a_u > 1:
                a_u -= 1
            elif b_u > 1:
                b_u -= 1
        a_d = Decimal(a_u) / Decimal(scale)
        b_d = Decimal(b_u) / Decimal(scale)
        ans = a_d + b_d
        sa, sb, sans = _fmt_dec(a_d), _fmt_dec(b_d), _fmt_dec(ans)
        return (
            f"dec:{sa}+{sb}",
            "小数计算",
            f"{sa} + {sb} = （ ）",
            sans,
            f"小数点对齐相加：{sa} + {sb} = {sans}。",
            [],
        )

    if op == "sub":
        a_u = rng.randint(2, max(2, max_units))
        b_u = rng.randint(1, a_u - 1)
        for _ in range(20):
            if a_u % scale != 0 or b_u % scale != 0:
                break
            a_u = rng.randint(2, max(2, max_units))
            b_u = rng.randint(1, a_u - 1)
        if a_u % scale == 0 and b_u % scale == 0:
            if b_u > 1:
                b_u -= 1
            elif a_u < max_units:
                a_u += 1
        a_d = Decimal(a_u) / Decimal(scale)
        b_d = Decimal(b_u) / Decimal(scale)
        ans = a_d - b_d
        sa, sb, sans = _fmt_dec(a_d), _fmt_dec(b_d), _fmt_dec(ans)
        return (
            f"dec:{sa}-{sb}",
            "小数计算",
            f"{sa} - {sb} = （ ）",
            sans,
            f"小数点对齐相减：{sa} - {sb} = {sans}。",
            [],
        )

    if op == "mul":
        for _ in range(50):
            a_d = Decimal(rng.randint(2, min(95, number_range * 10 - 1))) / Decimal(10)
            if "." not in _fmt_dec(a_d):
                a_d += Decimal("0.1")
            if rng.random() < 0.5:
                b_d = Decimal(rng.randint(2, 9))
            else:
                b_d = Decimal(rng.randint(2, 45)) / Decimal(10)
                if "." not in _fmt_dec(b_d):
                    b_d += Decimal("0.2")
            ans = a_d * b_d
            if ans <= Decimal(number_range):
                sa, sb, sans = _fmt_dec(a_d), _fmt_dec(b_d), _fmt_dec(ans)
                return (
                    f"dec:{sa}*{sb}",
                    "小数计算",
                    f"{sa} × {sb} = （ ）",
                    sans,
                    f"按整数乘法算出积后再点小数点：{sa} × {sb} = {sans}。",
                    [],
                )

    # Exact terminating decimal division
    for _ in range(50):
        q_d = Decimal(rng.randint(2, min(95, number_range * 10 - 1))) / Decimal(10)
        if rng.random() < 0.6:
            b_d = Decimal(rng.randint(2, 9))
        else:
            b_d = Decimal(rng.randint(2, 25)) / Decimal(10)
        a_d = q_d * b_d
        if a_d <= Decimal(number_range) and ("." in _fmt_dec(a_d) or "." in _fmt_dec(b_d)):
            sa, sb, sans = _fmt_dec(a_d), _fmt_dec(b_d), _fmt_dec(q_d)
            return (
                f"dec:{sa}/{sb}",
                "小数计算",
                f"{sa} ÷ {sb} = （ ）",
                sans,
                f"因为 {sb} × {sans} = {sa}，所以 {sa} ÷ {sb} = {sans}。",
                [],
            )

    a_d = Decimal("3.6")
    b_d = Decimal("1.4")
    ans = a_d + b_d
    return (
        f"dec:3.6+1.4",
        "小数计算",
        "3.6 + 1.4 = （ ）",
        _fmt_dec(ans),
        f"小数点对齐相加：3.6 + 1.4 = {_fmt_dec(ans)}。",
        [],
    )


def _sample_fraction(
    grade: int,
    number_range: int,
    rng: random.Random,
) -> tuple[str, str, str, str, str, list[str]]:
    max_den = min(12, max(6, number_range))
    if grade <= 4:
        op = rng.choice(("same_add", "same_sub"))
    elif grade == 5:
        op = rng.choice(("same_add", "same_sub", "diff_add", "diff_sub"))
    else:
        op = rng.choice(("same_add", "same_sub", "diff_add", "diff_sub", "mul", "div"))

    if op in ("same_add", "same_sub"):
        den = rng.randint(3, max_den)
        if op == "same_add":
            n1 = rng.randint(1, den - 1)
            n2 = rng.randint(1, den - 1)
            f1 = Fraction(n1, den)
            f2 = Fraction(n2, den)
            ans = f1 + f2
            return (
                f"frac:{n1}/{den}+{n2}/{den}",
                "分数计算",
                f"{n1}/{den} + {n2}/{den} = （ ）",
                str(ans),
                f"同分母分数相加，分母不变分子相加，约分后得 {ans}。",
                [],
            )
        n1 = rng.randint(2, den - 1)
        n2 = rng.randint(1, n1 - 1)
        ans = Fraction(n1, den) - Fraction(n2, den)
        return (
            f"frac:{n1}/{den}-{n2}/{den}",
            "分数计算",
            f"{n1}/{den} - {n2}/{den} = （ ）",
            str(ans),
            f"同分母分数相减，分母不变分子相减，约分后得 {ans}。",
            [],
        )

    # Different denominators or mul/div
    d1 = rng.randint(2, max_den)
    d2 = rng.randint(2, max_den)
    f1 = Fraction(rng.randint(1, d1 - 1), d1)
    f2 = Fraction(rng.randint(1, d2 - 1), d2)

    if op == "diff_add":
        ans = f1 + f2
        return (
            f"frac:{f1}+{f2}",
            "分数计算",
            f"{f1} + {f2} = （ ）",
            str(ans),
            f"先通分再相加，结果约分为最简分数 {ans}。",
            [],
        )
    if op == "diff_sub":
        if f1 < f2:
            f1, f2 = f2, f1
        elif f1 == f2:
            f1 = Fraction(d1 - 1, d1)
            f2 = Fraction(1, d2)
            if f1 < f2:
                f1, f2 = f2, f1
        ans = f1 - f2
        return (
            f"frac:{f1}-{f2}",
            "分数计算",
            f"{f1} - {f2} = （ ）",
            str(ans),
            f"先通分再相减，结果约分为最简分数 {ans}。",
            [],
        )
    if op == "mul":
        ans = f1 * f2
        return (
            f"frac:{f1}*{f2}",
            "分数计算",
            f"{f1} × {f2} = （ ）",
            str(ans),
            f"分子相乘作分子，分母相乘作分母，约分后得 {ans}。",
            [],
        )
    ans = f1 / f2
    return (
        f"frac:{f1}/{f2}",
        "分数计算",
        f"{f1} ÷ {f2} = （ ）",
        str(ans),
        f"除以一个分数等于乘它的倒数：{f1} × {f2.denominator}/{f2.numerator} = {ans}。",
        [],
    )


def _sample_unit_convert(
    grade: int,
    number_range: int,
    rng: random.Random,
) -> tuple[str, str, str, str, str, list[str]]:
    eligible = [
        rule
        for rule in _UNIT_RULES
        if rule[0] <= grade and (number_range >= 100 or rule[1] <= 100)
    ]
    if not eligible:
        eligible = [rule for rule in _UNIT_RULES if rule[1] <= 100]

    _, factor, big_u, small_u, cat_label = rng.choice(eligible)
    max_n = min(30, max(5, number_range if number_range >= 100 else min(number_range, 20)))
    n = rng.randint(1, max_n)
    if rng.random() < 0.6:
        ans = n * factor
        prompt = f"{n} {big_u} = （ ）{small_u}"
        expl = f"1 {big_u} = {factor} {small_u}，所以 {n} {big_u} = {n} × {factor} = {ans} {small_u}。"
        target_unit = small_u
        sig = f"unit:{n}{big_u}->{small_u}"
    else:
        small_val = n * factor
        ans = n
        prompt = f"{small_val} {small_u} = （ ）{big_u}"
        expl = f"{factor} {small_u} = 1 {big_u}，所以 {small_val} {small_u} = {small_val} ÷ {factor} = {ans} {big_u}。"
        target_unit = big_u
        sig = f"unit:{small_val}{small_u}->{big_u}"

    return (
        sig,
        cat_label,
        prompt,
        str(ans),
        expl,
        [f"{ans}{target_unit}"],
    )


_SAMPLER_MAP: dict[str, Callable[..., tuple[str, str, str, str, str, list[str]]]] = {
    "mixed": lambda g, nr, _cb, _rem, rng: _sample_mixed(g, nr, rng),
    "compare": lambda g, nr, _cb, _rem, rng: _sample_compare(g, nr, rng),
    "missing_term": lambda g, nr, cb, _rem, rng: _sample_missing_term(g, nr, cb, rng),
    "decimal": lambda g, nr, _cb, _rem, rng: _sample_decimal(g, nr, rng),
    "fraction": lambda g, nr, _cb, _rem, rng: _sample_fraction(g, nr, rng),
    "unit_convert": lambda g, nr, _cb, _rem, rng: _sample_unit_convert(g, nr, rng),
}


def generate_arithmetic_drills(
    grade: int = 3,
    count: int = 30,
    operations: list[str] | tuple[str, ...] | None = None,
    number_range: int = 100,
    carry_borrow_mode: str = "any",
    presentation: str = "horizontal",
    with_remainder: bool = False,
    rng: random.Random | None = None,
) -> dict:
    """Generate customizable, deduplicated, validated arithmetic drill questions."""
    ops = _validate_inputs(
        grade,
        count,
        operations,
        number_range,
        carry_borrow_mode,
        presentation,
        with_remainder,
    )
    if rng is None:
        rng = random.Random()

    small_pools: dict[str, list[tuple[str, str, str, str, str, list[str]]]] = {}
    if number_range <= 50:
        for op in ops:
            if op in ("add", "sub", "mul", "div", "missing_term"):
                pool = _build_small_domain_pool(
                    op, grade, number_range, carry_borrow_mode, with_remainder
                )
                rng.shuffle(pool)
                small_pools[op] = pool

    questions: list[dict] = []
    warnings: list[str] = []
    seen_sigs: set[str] = set()
    seen_prompts: set[str] = set()
    seen_ids: set[str] = set()
    exhausted_ops: set[str] = set()

    op_idx = 0
    max_global_attempts = max(count * 35, 600)
    attempts = 0
    consecutive_misses: dict[str, int] = {op: 0 for op in ops}

    while len(questions) < count and len(exhausted_ops) < len(ops) and attempts < max_global_attempts:
        op = ops[op_idx % len(ops)]
        op_idx += 1
        if op in exhausted_ops:
            continue

        attempts += 1
        item: tuple[str, str, str, str, str, list[str]] | None = None

        if op in small_pools:
            pool = small_pools[op]
            while pool:
                cand = pool.pop()
                if cand[0] not in seen_sigs and cand[2] not in seen_prompts:
                    item = cand
                    break
            if item is None:
                exhausted_ops.add(op)
                continue
        elif op == "add":
            item = _sample_add(number_range, carry_borrow_mode, rng)
        elif op == "sub":
            item = _sample_sub(number_range, carry_borrow_mode, rng)
        elif op == "mul":
            item = _sample_mul(grade, number_range, rng)
        elif op == "div":
            item = _sample_div(grade, number_range, with_remainder, rng)
        else:
            item = _SAMPLER_MAP[op](grade, number_range, carry_borrow_mode, with_remainder, rng)
            if item is None:
                exhausted_ops.add(op)
                continue

        sig, category, prompt, answer, explanation, alts = item
        if sig in seen_sigs or prompt in seen_prompts:
            consecutive_misses[op] += 1
            if consecutive_misses[op] >= 120:
                exhausted_ops.add(op)
            continue

        consecutive_misses[op] = 0
        seen_sigs.add(sig)
        seen_prompts.add(prompt)
        questions.append(
            _make_drill_question(
                grade,
                category,
                prompt,
                answer,
                explanation,
                rng,
                seen_ids,
                acceptable_answers=alts,
            )
        )

    if len(questions) < count:
        warnings.append(
            f"当前筛选条件下的不重复算式唯一值域上限为 {len(questions)} 题（请求 {count} 题），已返回全部可用题目。"
        )

    if len(ops) > 1 and len(questions) > 1:
        rng.shuffle(questions)

    return {
        "questions": questions,
        "warnings": warnings,
        "config": {
            "grade": grade,
            "count": len(questions),
            "requested_count": count,
            "operations": list(ops),
            "number_range": number_range,
            "carry_borrow_mode": carry_borrow_mode,
            "presentation": presentation,
            "with_remainder": with_remainder,
        },
    }
