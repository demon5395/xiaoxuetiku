"""Question data structures, constructors, and validation helpers."""

from __future__ import annotations

from decimal import Decimal, InvalidOperation
from fractions import Fraction
import re

SUBJECTS: tuple[str, ...] = ("chinese", "math", "english", "science", "morality")
DIFFICULTIES: tuple[str, ...] = ("basic", "advanced", "olympiad")
QUESTION_TYPES: tuple[str, ...] = ("single_choice", "true_false", "fill_blank")

_REQUIRED_FIELDS: tuple[str, ...] = (
    "id",
    "grade",
    "subject",
    "category",
    "difficulty",
    "question_type",
    "prompt",
    "options",
    "answer",
    "acceptable_answers",
    "explanation",
    "stars_reward",
    "visual",
)


def _is_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _is_non_empty_str(value: object) -> bool:
    return isinstance(value, str) and value.strip() != ""


def _normalize_option(opt: str) -> str:
    return re.sub(r"\s+", " ", opt.strip())


def _parse_option_fraction(opt: str) -> Fraction | None:
    stripped = _normalize_option(opt)
    if re.fullmatch(r"-?(?:\d+(?:\.\d+)?|\.\d+)", stripped):
        try:
            return Fraction(Decimal(stripped))
        except (InvalidOperation, ValueError):
            return None
    if re.fullmatch(r"-?\d+/\d+", stripped):
        try:
            return Fraction(stripped)
        except (ValueError, ZeroDivisionError):
            return None
    return None


def make_question(
    qid: str,
    grade: int,
    subject: str,
    category: str,
    difficulty: str,
    question_type: str,
    prompt: str,
    options: list[str],
    answer: str,
    explanation: str,
    acceptable_answers: list[str] | None = None,
    visual: dict | None = None,
) -> dict:
    """Create and validate a unified question dictionary."""
    question = {
        "id": qid,
        "grade": grade,
        "subject": subject,
        "category": category,
        "difficulty": difficulty,
        "question_type": question_type,
        "prompt": prompt,
        "options": list(options) if isinstance(options, list) else options,
        "answer": answer,
        "acceptable_answers": (
            list(acceptable_answers)
            if isinstance(acceptable_answers, list)
            else ([] if acceptable_answers is None else acceptable_answers)
        ),
        "explanation": explanation,
        "stars_reward": 2 if difficulty == "olympiad" else 1,
        "visual": dict(visual) if isinstance(visual, dict) else visual,
    }
    return validate_question(question)


def validate_question(q: dict) -> dict:
    """Validate a question dictionary against the unified schema."""
    if not isinstance(q, dict):
        raise ValueError("Question must be a dict")

    missing = [key for key in _REQUIRED_FIELDS if key not in q]
    if missing:
        raise ValueError(f"Question missing required fields: {', '.join(missing)}")

    for field in ("id", "category", "prompt", "explanation"):
        if not _is_non_empty_str(q[field]):
            raise ValueError(f"Field '{field}' must be a non-empty string")

    grade = q["grade"]
    if not _is_int(grade) or not (1 <= grade <= 6):
        raise ValueError("Field 'grade' must be an int between 1 and 6")

    if q["subject"] not in SUBJECTS:
        raise ValueError(f"Invalid subject: {q['subject']!r}")

    difficulty = q["difficulty"]
    if difficulty not in DIFFICULTIES:
        raise ValueError(f"Invalid difficulty: {difficulty!r}")

    qtype = q["question_type"]
    if qtype not in QUESTION_TYPES:
        raise ValueError(f"Invalid question_type: {qtype!r}")

    expected_stars = 2 if difficulty == "olympiad" else 1
    if not _is_int(q["stars_reward"]) or q["stars_reward"] != expected_stars:
        raise ValueError(
            f"Field 'stars_reward' must be {expected_stars} for difficulty {difficulty!r}"
        )

    options = q["options"]
    answer = q["answer"]
    if not isinstance(options, list):
        raise ValueError("Field 'options' must be a list")

    if qtype == "single_choice":
        if len(options) != 4 or not all(_is_non_empty_str(opt) for opt in options):
            raise ValueError(
                "single_choice must have exactly 4 non-empty string options"
            )
        normalized_options = [_normalize_option(opt) for opt in options]
        if len(set(normalized_options)) != 4:
            raise ValueError("single_choice options must be distinct")
        if not isinstance(answer, str) or answer not in options:
            raise ValueError("single_choice answer must be one of the options")
    elif qtype == "true_false":
        if options != ["对", "错"]:
            raise ValueError("true_false options must be ['对', '错']")
        if answer not in ("对", "错"):
            raise ValueError("true_false answer must be '对' or '错'")
    elif qtype == "fill_blank":
        if options != []:
            raise ValueError("fill_blank options must be []")
        if not _is_non_empty_str(answer):
            raise ValueError("fill_blank answer must be a non-empty string")

    acceptable = q["acceptable_answers"]
    if not isinstance(acceptable, list) or not all(
        _is_non_empty_str(item) for item in acceptable
    ):
        raise ValueError(
            "Field 'acceptable_answers' must be a list of non-empty strings"
        )

    _validate_visual(q["visual"])
    return q


def _validate_visual(visual: object) -> None:
    if visual is None:
        return
    if not isinstance(visual, dict):
        raise ValueError("Field 'visual' must be None or a dict")
    if visual.get("type") != "clock":
        raise ValueError(f"Unsupported visual type: {visual.get('type')!r}")
    hour = visual.get("hour")
    minute = visual.get("minute")
    if not _is_int(hour) or not (1 <= hour <= 12):
        raise ValueError("Clock visual 'hour' must be an int between 1 and 12")
    if not _is_int(minute) or minute not in (0, 30):
        raise ValueError("Clock visual 'minute' must be 0 or 30")


def build_unique_options(
    correct: str, candidates: list[str] | tuple[str, ...]
) -> list[str]:
    """Return 4 distinct option strings guaranteed to include `correct`."""
    if not _is_non_empty_str(correct):
        raise ValueError("Correct option must be a non-empty string")
    if not isinstance(candidates, (list, tuple)):
        raise ValueError("Candidates must be a list or tuple")

    result: list[str] = [correct]
    seen_norm: set[str] = {_normalize_option(correct)}
    seen_fracs: set[Fraction] = set()
    correct_frac = _parse_option_fraction(correct)
    if correct_frac is not None:
        seen_fracs.add(correct_frac)

    def _try_add(opt: str) -> bool:
        norm = _normalize_option(opt)
        if norm in seen_norm:
            return False
        frac = _parse_option_fraction(opt)
        if frac is not None and frac in seen_fracs:
            return False
        seen_norm.add(norm)
        if frac is not None:
            seen_fracs.add(frac)
        result.append(opt)
        return len(result) == 4

    for cand in candidates:
        if _is_non_empty_str(cand) and _try_add(cand):
            return result

    for fallback in _numeric_fallbacks(correct):
        if _try_add(fallback):
            return result

    raise ValueError(
        f"Cannot build 4 unique options for {correct!r} from {candidates!r}"
    )


def _numeric_fallbacks(correct: str) -> list[str]:
    stripped = correct.strip()
    if re.fullmatch(r"-?\d+", stripped):
        val = int(stripped)
        deltas = (1, -1, 2, -2, 3, 4, 5, 6)
        out = []
        for delta in deltas:
            cand = val + delta
            if val >= 0 and cand < 0:
                continue
            out.append(str(cand))
        return out

    dec_match = re.fullmatch(r"(-?\d+)\.(\d+)", stripped)
    if dec_match:
        places = len(dec_match.group(2))
        step = Decimal(10) ** (-places)
        val = Decimal(stripped)
        out = []
        for k in (1, -1, 2, -2, 3, 4, 5):
            cand = val + k * step
            if val >= 0 and cand < 0:
                continue
            out.append(f"{cand:.{places}f}")
        return out

    frac_match = re.fullmatch(r"(-?\d+)/(\d+)", stripped)
    if frac_match:
        num = int(frac_match.group(1))
        den = int(frac_match.group(2))
        if den > 0:
            out = []
            for k in (1, -1, 2, -2, 3, -3, 4, 5, 6, 7, 8):
                cand_num = num + k
                if (num >= 0 and cand_num <= 0) or cand_num == 0:
                    continue
                out.append(str(Fraction(cand_num, den)))
            return out

    return []
