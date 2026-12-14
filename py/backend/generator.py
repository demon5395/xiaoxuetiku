"""统一组卷调度器：按年级、学科、难度与奥数比例组卷、去重并温和兜底。"""

from __future__ import annotations

import json
import math
import random

from backend.models import SUBJECTS, validate_question
from backend.subjects._common import is_valid_int
from backend.subjects.chinese import generate_chinese
from backend.subjects.english import generate_english
from backend.subjects.math_core import generate_math_core
from backend.subjects.math_olympiad import generate_math_olympiad
from backend.subjects.morality import generate_morality
from backend.subjects.science import generate_science

_MAX_QUIZ_COUNT = 30
_MAX_PAPER_COUNT = 60
_VALID_DIFFICULTIES: tuple[str, ...] = ("basic", "advanced", "mixed")
_ID_PREFIXES: dict[str, str] = {
    "chinese": "chi",
    "math": "mth",
    "english": "eng",
    "science": "sci",
    "morality": "mor",
}


def _validate_quiz_args(
    grade: int,
    subject: str,
    difficulty: str,
    count: int,
    olympiad_ratio: float,
    *,
    max_count: int = _MAX_QUIZ_COUNT,
) -> float:
    """Validate unified quiz/paper parameters and return normalized `olympiad_ratio`."""
    if not is_valid_int(grade) or not (1 <= grade <= 6):
        raise ValueError(f"Invalid grade: {grade!r}. Expected an int between 1 and 6.")
    if not isinstance(subject, str) or (subject != "all" and subject not in SUBJECTS):
        raise ValueError(
            f"Invalid subject: {subject!r}. Expected 'all' or one of {SUBJECTS!r}."
        )
    if not isinstance(difficulty, str) or difficulty not in _VALID_DIFFICULTIES:
        raise ValueError(
            f"Invalid difficulty: {difficulty!r}. Expected one of {_VALID_DIFFICULTIES!r}."
        )
    if not is_valid_int(count) or not (1 <= count <= max_count):
        raise ValueError(
            f"Invalid count: {count!r}. Expected an int between 1 and {max_count}."
        )
    if isinstance(olympiad_ratio, bool) or not isinstance(olympiad_ratio, (int, float)):
        raise ValueError(
            f"Invalid olympiad_ratio: {olympiad_ratio!r}. Expected a float between 0.0 and 1.0."
        )
    ratio = float(olympiad_ratio)
    if not math.isfinite(ratio) or not (0.0 <= ratio <= 1.0):
        raise ValueError(
            f"Invalid olympiad_ratio: {olympiad_ratio!r}. Expected a finite float between 0.0 and 1.0."
        )
    return ratio


def _compute_subject_quotas(
    subject: str,
    count: int,
    rng: random.Random,
) -> dict[str, int]:
    """Allocate question counts across target subjects."""
    if subject != "all":
        return {subject: count}
    base, remainder = divmod(count, len(SUBJECTS))
    extra_subjects = set(rng.sample(SUBJECTS, remainder)) if remainder else set()
    return {
        subj: base + (1 if subj in extra_subjects else 0)
        for subj in SUBJECTS
        if base > 0 or subj in extra_subjects
    }


def _compute_math_split(math_count: int, ratio: float) -> tuple[int, int]:
    """Split `math_count` into `(core_math_count, olympiad_count)`."""
    if math_count <= 0:
        return (0, 0)
    olympiad_count = round(math_count * ratio)
    if ratio > 0.0 and math_count >= 2:
        olympiad_count = max(1, olympiad_count)
    olympiad_count = max(0, min(math_count, olympiad_count))
    return (math_count - olympiad_count, olympiad_count)


def _split_difficulty_quota(
    difficulty: str,
    total: int,
    rng: random.Random,
) -> list[tuple[str, int]]:
    """Split a non-olympiad quota into `(difficulty, count)` slices."""
    if total <= 0:
        return []
    if difficulty in ("basic", "advanced"):
        return [(difficulty, total)]
    half, rem = divmod(total, 2)
    basic_count = half
    adv_count = half
    if rem:
        if rng.choice(("basic", "advanced")) == "basic":
            basic_count += 1
        else:
            adv_count += 1
    return [
        (diff_name, part)
        for diff_name, part in (("basic", basic_count), ("advanced", adv_count))
        if part > 0
    ]


def _grade_fallback_order(grade: int) -> list[int]:
    """Return grade fallback sequence prioritizing `grade - 1` (or `2` when `grade == 1`)."""
    order = [grade]
    for offset in range(1, 6):
        low = grade - offset
        high = grade + offset
        if 1 <= low <= 6:
            order.append(low)
        if 1 <= high <= 6:
            order.append(high)
    return order


def _candidate_targets(
    slot: str,
    grade: int,
    difficulty: str,
) -> list[tuple[int, str]]:
    """Build ordered fallback targets `(grade, difficulty)` for a generator slot."""
    grades = _grade_fallback_order(grade)
    if slot == "math_olympiad":
        return [(g, "olympiad") for g in grades]
    other_diff = "advanced" if difficulty == "basic" else "basic"
    targets: list[tuple[int, str]] = []
    for g in grades:
        targets.append((g, difficulty))
        targets.append((g, other_diff))
    return targets


def _invoke_slot(
    slot: str,
    grade: int,
    difficulty: str,
    count: int,
    rng: random.Random,
) -> list[dict]:
    """Call the corresponding subject generator by slot name."""
    if slot == "chinese":
        return generate_chinese(grade, difficulty, count, rng)
    if slot == "english":
        return generate_english(grade, difficulty, count, rng)
    if slot == "science":
        return generate_science(grade, difficulty, count, rng)
    if slot == "morality":
        return generate_morality(grade, difficulty, count, rng)
    if slot == "math_core":
        return generate_math_core(grade, difficulty, count, rng)
    if slot == "math_olympiad":
        return generate_math_olympiad(grade, count, rng)
    raise ValueError(f"Unsupported generator slot: {slot!r}")


def _dedup_key(question: dict) -> tuple[str, str]:
    """Build canonical deduplication key `(prompt, serialized_visual)`."""
    return (
        question["prompt"],
        json.dumps(question.get("visual"), sort_keys=True, ensure_ascii=False),
    )


def _derive_id_prefix(question: dict) -> str:
    qid = question.get("id", "")
    if isinstance(qid, str) and "-g" in qid:
        return qid.split("-g", 1)[0]
    return _ID_PREFIXES.get(str(question.get("subject", "")), "q")


def _prepare_question(
    raw_q: dict,
    seen_ids: set[str],
    rng: random.Random,
) -> dict:
    """Copy, deduplicate ID, shuffle choice options preserving answer, and validate."""
    q = dict(raw_q)
    if isinstance(q.get("options"), list):
        q["options"] = list(q["options"])
    if isinstance(q.get("acceptable_answers"), list):
        q["acceptable_answers"] = list(q["acceptable_answers"])
    if isinstance(q.get("visual"), dict):
        q["visual"] = dict(q["visual"])

    if q.get("id") in seen_ids:
        prefix = _derive_id_prefix(q)
        grade = q.get("grade", 1)
        new_id = f"{prefix}-g{grade}-{rng.getrandbits(32):08x}"
        while new_id in seen_ids:
            new_id = f"{prefix}-g{grade}-{rng.getrandbits(32):08x}"
        q["id"] = new_id

    if q.get("question_type") == "single_choice":
        answer = q["answer"]
        opts = list(q["options"])
        rng.shuffle(opts)
        if answer not in opts:
            raise ValueError(f"single_choice answer {answer!r} missing from options {opts!r}")
        q["options"] = opts

    return validate_question(q)


def _fetch_slot_batch(
    slot: str,
    grade: int,
    difficulty: str,
    remaining: int,
    rng: random.Random,
) -> list[dict] | None:
    """Invoke slot generator, halving `ask` down to 1 on RuntimeError/ValueError."""
    ask = remaining
    while ask >= 1:
        try:
            return _invoke_slot(slot, grade, difficulty, ask, rng)
        except (RuntimeError, ValueError):
            if ask == 1:
                return None
            ask //= 2
    return None


def _collect_slot_questions(
    slot: str,
    grade: int,
    difficulty: str,
    needed: int,
    seen_keys: set[tuple[str, str]],
    seen_ids: set[str],
    rng: random.Random,
) -> list[dict]:
    """Collect up to `needed` unique validated questions with gentle fallback."""
    collected: list[dict] = []
    targets = _candidate_targets(slot, grade, difficulty)

    for cand_grade, cand_diff in targets:
        if len(collected) >= needed:
            break

        max_attempts = 5
        for _ in range(max_attempts):
            remaining = needed - len(collected)
            if remaining <= 0:
                break
            batch = _fetch_slot_batch(slot, cand_grade, cand_diff, remaining, rng)
            if not batch:
                break

            for item in batch:
                key = _dedup_key(item)
                if key in seen_keys:
                    continue
                prepared = _prepare_question(item, seen_ids, rng)
                seen_keys.add(key)
                seen_ids.add(prepared["id"])
                collected.append(prepared)
                if len(collected) >= needed:
                    break

    return collected


def _generate_questions(
    grade: int,
    subject: str,
    difficulty: str,
    count: int,
    olympiad_ratio: float,
    rng: random.Random | None,
    *,
    max_count: int,
) -> list[dict]:
    """Shared implementation for quiz and paper generation up to `max_count`."""
    ratio = _validate_quiz_args(
        grade, subject, difficulty, count, olympiad_ratio, max_count=max_count
    )
    local_rng = rng if rng is not None else random.Random()

    quotas = _compute_subject_quotas(subject, count, local_rng)
    seen_keys: set[tuple[str, str]] = set()
    seen_ids: set[str] = set()
    questions: list[dict] = []

    for subj, subj_count in quotas.items():
        if subj == "math":
            core_count, olympiad_count = _compute_math_split(subj_count, ratio)
            for diff_name, part in _split_difficulty_quota(difficulty, core_count, local_rng):
                questions.extend(
                    _collect_slot_questions(
                        "math_core",
                        grade,
                        diff_name,
                        part,
                        seen_keys,
                        seen_ids,
                        local_rng,
                    )
                )
            if olympiad_count > 0:
                questions.extend(
                    _collect_slot_questions(
                        "math_olympiad",
                        grade,
                        "olympiad",
                        olympiad_count,
                        seen_keys,
                        seen_ids,
                        local_rng,
                    )
                )
        else:
            for diff_name, part in _split_difficulty_quota(difficulty, subj_count, local_rng):
                questions.extend(
                    _collect_slot_questions(
                        subj,
                        grade,
                        diff_name,
                        part,
                        seen_keys,
                        seen_ids,
                        local_rng,
                    )
                )

    local_rng.shuffle(questions)
    return questions


def generate_quiz(
    grade: int,
    subject: str = "all",
    difficulty: str = "mixed",
    count: int = 10,
    olympiad_ratio: float = 0.2,
    rng: random.Random | None = None,
) -> list[dict]:
    """Generate a deduplicated, shuffled quiz across subjects, grades, and difficulties."""
    return _generate_questions(
        grade,
        subject,
        difficulty,
        count,
        olympiad_ratio,
        rng,
        max_count=_MAX_QUIZ_COUNT,
    )


def generate_paper_questions(
    grade: int,
    subject: str = "all",
    difficulty: str = "mixed",
    count: int = 20,
    olympiad_ratio: float = 0.0,
    rng: random.Random | None = None,
) -> list[dict]:
    """Generate up to 60 deduplicated questions for A4 paper assembly."""
    return _generate_questions(
        grade,
        subject,
        difficulty,
        count,
        olympiad_ratio,
        rng,
        max_count=_MAX_PAPER_COUNT,
    )
