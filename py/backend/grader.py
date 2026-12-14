"""Answer normalization and tolerant grading engine."""

from __future__ import annotations

from decimal import Decimal, InvalidOperation
from fractions import Fraction
import re

_FULLWIDTH_SPACE = "\u3000"
_NBSP = "\u00a0"
_UNICODE_MINUS = "\u2212"

_NUMBER_RE = re.compile(r"^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$")
_FRACTION_RE = re.compile(r"^[+-]?\d+/\d+$")
_CJK_RE = re.compile(r"[\u4e00-\u9fff]")

_UNIT_SUFFIXES: tuple[str, ...] = tuple(
    sorted(
        (
            "平方厘米",
            "立方厘米",
            "平方分米",
            "立方分米",
            "平方米",
            "立方米",
            "厘米",
            "分米",
            "毫米",
            "千米",
            "千克",
            "小时",
            "分钟",
            "cm",
            "dm",
            "mm",
            "km",
            "kg",
            "米",
            "克",
            "吨",
            "秒",
            "元",
            "角",
            "分",
            "个",
            "只",
            "条",
            "天",
            "m",
            "g",
        ),
        key=len,
        reverse=True,
    )
)

_CANONICAL_UNITS: dict[str, str] = {
    "千米": "km",
    "km": "km",
    "米": "m",
    "m": "m",
    "分米": "dm",
    "dm": "dm",
    "厘米": "cm",
    "cm": "cm",
    "毫米": "mm",
    "mm": "mm",
    "平方米": "m2",
    "平方分米": "dm2",
    "平方厘米": "cm2",
    "立方米": "m3",
    "立方分米": "dm3",
    "立方厘米": "cm3",
    "吨": "t",
    "千克": "kg",
    "kg": "kg",
    "克": "g",
    "g": "g",
    "天": "day",
    "小时": "hour",
    "分钟": "min",
    "秒": "sec",
    "元": "yuan",
    "角": "jiao",
    "个": "个",
    "只": "只",
    "条": "条",
}

_NON_MEASURE_UNITS: frozenset[str] = frozenset({"个", "只", "条", "天"})
_MEASURE_UNIT_SUFFIXES: tuple[str, ...] = tuple(
    unit for unit in _UNIT_SUFFIXES if unit not in _NON_MEASURE_UNITS
)

_UNIT_PATTERN = "|".join(re.escape(unit) for unit in _UNIT_SUFFIXES)
_MEASURE_UNIT_PATTERN = "|".join(re.escape(unit) for unit in _MEASURE_UNIT_SUFFIXES)
_BLANK_UNIT_RE = re.compile(
    rf"(?:[（(]\s*[)）]|_+)\s*({_UNIT_PATTERN})(?![a-z]|之)"
)
_FALLBACK_UNIT_RE = re.compile(
    rf"(?:(?:多少|换算成|化成)\s*({_UNIT_PATTERN})|几\s*({_MEASURE_UNIT_PATTERN}))(?![a-z]|之)"
)
_CURRENCY_CONTEXT_RE = re.compile(
    r"人民币|硬币|\d+\s*[元角]|(?:多少|几|[（(]\s*[)）])\s*[元角]"
)


def _to_halfwidth(text: str) -> str:
    """Convert full-width ASCII characters, spaces, and Unicode minus to half-width."""
    chars: list[str] = []
    for ch in text:
        if ch in (_FULLWIDTH_SPACE, _NBSP):
            chars.append(" ")
        elif ch == _UNICODE_MINUS:
            chars.append("-")
        elif 0xFF01 <= ord(ch) <= 0xFF5E:
            chars.append(chr(ord(ch) - 0xFEE0))
        else:
            chars.append(ch)
    return "".join(chars)


def _collapse_halfwidth(text: str) -> str:
    """Convert full-width characters to half-width, collapse spaces, and strip."""
    return re.sub(r"\s+", " ", _to_halfwidth(text)).strip()


def normalize_text(text: str) -> str:
    """Convert full-width characters to half-width, collapse spaces, and lowercase."""
    if not isinstance(text, str):
        return ""
    return _collapse_halfwidth(text).lower()


def _parse_numeric(text: str) -> Fraction | None:
    """Parse an integer, finite decimal, or simple fraction into an exact Fraction."""
    if not isinstance(text, str):
        return None
    raw = text.strip()
    if not raw or len(raw) > 128:
        return None

    cleaned = re.sub(r"\s*/\s*", "/", raw)
    if not cleaned or len(cleaned) > 64:
        return None

    if _NUMBER_RE.fullmatch(cleaned):
        try:
            return Fraction(Decimal(cleaned))
        except (InvalidOperation, ValueError):
            return None

    if _FRACTION_RE.fullmatch(cleaned):
        try:
            return Fraction(cleaned)
        except (ValueError, ZeroDivisionError):
            return None

    return None


def _parse_numeric_with_optional_unit(
    text: str,
) -> tuple[Fraction, str | None] | None:
    """Parse a pure numeric value or one followed by a single known unit suffix."""
    direct = _parse_numeric(text)
    if direct is not None:
        return (direct, None)

    for unit in _UNIT_SUFFIXES:
        if text.endswith(unit):
            prefix = text[: -len(unit)].strip()
            parsed = _parse_numeric(prefix)
            if parsed is not None:
                return (parsed, unit)
            return None

    return None


def _extract_expected_unit(norm_prompt: str) -> str | None:
    """Extract the unit explicitly expected at the answer blank from normalized prompt."""
    blank_matches = _BLANK_UNIT_RE.findall(norm_prompt)
    if blank_matches:
        return blank_matches[-1]
    fallback_matches = [
        g1 or g2 for g1, g2 in _FALLBACK_UNIT_RE.findall(norm_prompt)
    ]
    return fallback_matches[-1] if fallback_matches else None


def _is_currency_context(prompt: str) -> bool:
    """Return True if the prompt text indicates a RMB currency context."""
    return bool(_CURRENCY_CONTEXT_RE.search(prompt))


def _units_compatible(
    expected_unit: str | None,
    user_unit: str | None,
    *,
    allow_minute_alias: bool = True,
) -> bool:
    if expected_unit is None or user_unit is None:
        return True
    if allow_minute_alias and (
        (expected_unit == "分钟" and user_unit == "分")
        or (expected_unit == "分" and user_unit == "分钟")
    ):
        return True
    return _CANONICAL_UNITS.get(expected_unit, expected_unit) == _CANONICAL_UNITS.get(
        user_unit, user_unit
    )


def grade_answer(question: dict, user_answer: str) -> bool:
    """Grade a user's answer against a validated question dict."""
    if not isinstance(question, dict):
        return False
    if not isinstance(user_answer, str) or user_answer.strip() == "":
        return False

    qtype = question.get("question_type")
    answer = question.get("answer")
    if not isinstance(answer, str) or answer.strip() == "":
        return False

    if qtype == "single_choice":
        return _grade_single_choice(question, user_answer, answer)

    if qtype == "true_false":
        return normalize_text(user_answer) == normalize_text(answer)

    if qtype == "fill_blank":
        return _grade_fill_blank(question, user_answer, answer)

    return False


def _grade_single_choice(question: dict, user_answer: str, answer: str) -> bool:
    stripped = _collapse_halfwidth(user_answer)
    if not stripped:
        return False

    options = question.get("options")
    if not isinstance(options, list) or not all(isinstance(opt, str) for opt in options):
        return False

    norm_answer = _collapse_halfwidth(answer)
    if stripped == norm_answer:
        return True

    has_single_letter_opt = any(
        len(s) == 1 and s.isascii() and s.isalpha()
        for s in (_collapse_halfwidth(opt) for opt in options)
    )
    upper = stripped.upper()
    if not has_single_letter_opt and upper in ("A", "B", "C", "D"):
        idx = ord(upper) - ord("A")
        if 0 <= idx < len(options):
            return _collapse_halfwidth(options[idx]) == norm_answer

    return False


def _grade_fill_blank(question: dict, user_answer: str, answer: str) -> bool:
    norm_user = normalize_text(user_answer)
    if not norm_user:
        return False

    raw_acceptable = question.get("acceptable_answers")
    if raw_acceptable is not None and (
        not isinstance(raw_acceptable, list)
        or not all(isinstance(item, str) for item in raw_acceptable)
    ):
        return False

    targets = [answer]
    if raw_acceptable:
        targets.extend(raw_acceptable)

    prompt = question.get("prompt")
    norm_prompt = normalize_text(prompt) if isinstance(prompt, str) else ""
    expected_unit = _extract_expected_unit(norm_prompt) if norm_prompt else None
    allow_minute_alias = not _is_currency_context(norm_prompt)

    for raw_target in targets:
        norm_target = normalize_text(raw_target)
        if not norm_target:
            continue

        if norm_user == norm_target:
            return True

        if _CJK_RE.search(norm_target) and norm_user.replace(" ", "") == norm_target.replace(" ", ""):
            return True

        target_num = _parse_numeric(norm_target)
        if target_num is not None:
            parsed_user = _parse_numeric_with_optional_unit(norm_user)
            if parsed_user is not None:
                user_num, user_unit = parsed_user
                if user_num == target_num and _units_compatible(
                    expected_unit, user_unit, allow_minute_alias=allow_minute_alias
                ):
                    return True

    return False
