"""学科题库共享校验、题型构造与均衡抽样辅助模块。"""

from __future__ import annotations

from functools import partial
import json
import random
from typing import Callable, Iterable

from backend.models import build_unique_options, make_question

MAX_GENERATE_COUNT = 60


def is_valid_int(value: object) -> bool:
    """Return True if `value` is an int and not a bool."""
    return isinstance(value, int) and not isinstance(value, bool)


def next_id(prefix: str, grade: int, rng: random.Random) -> str:
    """Generate a pseudo-random question ID with the given subject prefix."""
    return f"{prefix}-g{grade}-{rng.getrandbits(32):08x}"


def validate_generator_args(
    grade: int,
    difficulty: str,
    count: int,
    *,
    valid_difficulties: tuple[str, ...] = ("basic", "advanced"),
    max_count: int = MAX_GENERATE_COUNT,
) -> None:
    """Validate common generator arguments (grade, difficulty, count)."""
    if not is_valid_int(grade) or not (1 <= grade <= 6):
        raise ValueError(f"Invalid grade: {grade!r}. Expected an int between 1 and 6.")
    if difficulty not in valid_difficulties:
        expected = " or ".join(repr(d) for d in valid_difficulties)
        raise ValueError(f"Invalid difficulty: {difficulty!r}. Expected {expected}.")
    if not is_valid_int(count) or not (1 <= count <= max_count):
        raise ValueError(
            f"Invalid count: {count!r}. Expected an int between 1 and {max_count}."
        )


def make_choice(
    subject: str,
    id_prefix: str,
    grade: int,
    category: str,
    difficulty: str,
    prompt: str,
    answer: str,
    distractors: Iterable[str],
    explanation: str,
    rng: random.Random,
    *,
    visual: dict | None = None,
) -> dict:
    """Build a single-choice question with 4 shuffled unique options."""
    pool = [d for d in distractors if d != answer]
    rng.shuffle(pool)
    options = build_unique_options(answer, pool)
    rng.shuffle(options)
    return make_question(
        qid=next_id(id_prefix, grade, rng),
        grade=grade,
        subject=subject,
        category=category,
        difficulty=difficulty,
        question_type="single_choice",
        prompt=prompt,
        options=options,
        answer=answer,
        explanation=explanation,
        visual=visual,
    )


def make_tf(
    subject: str,
    id_prefix: str,
    grade: int,
    category: str,
    difficulty: str,
    prompt: str,
    is_true: bool,
    explanation: str,
    rng: random.Random,
    *,
    visual: dict | None = None,
) -> dict:
    """Build a true/false question."""
    return make_question(
        qid=next_id(id_prefix, grade, rng),
        grade=grade,
        subject=subject,
        category=category,
        difficulty=difficulty,
        question_type="true_false",
        prompt=prompt,
        options=["对", "错"],
        answer="对" if is_true else "错",
        explanation=explanation,
        visual=visual,
    )


def make_blank(
    subject: str,
    id_prefix: str,
    grade: int,
    category: str,
    difficulty: str,
    prompt: str,
    answer: str,
    explanation: str,
    rng: random.Random,
    acceptable_answers: Iterable[str] | None = None,
    *,
    visual: dict | None = None,
) -> dict:
    """Build a fill-in-the-blank question."""
    return make_question(
        qid=next_id(id_prefix, grade, rng),
        grade=grade,
        subject=subject,
        category=category,
        difficulty=difficulty,
        question_type="fill_blank",
        prompt=prompt,
        options=[],
        answer=answer,
        acceptable_answers=list(acceptable_answers) if acceptable_answers else [],
        explanation=explanation,
        visual=visual,
    )


def make_question_builders(
    subject: str,
    id_prefix: str,
) -> tuple[Callable[..., dict], Callable[..., dict], Callable[..., dict]]:
    """Return `(make_choice, make_tf, make_blank)` bound to `subject` and `id_prefix`."""
    return (
        partial(make_choice, subject, id_prefix),
        partial(make_tf, subject, id_prefix),
        partial(make_blank, subject, id_prefix),
    )


def _derive_id_prefix(question: dict, fallback_prefix: str | None) -> str:
    if fallback_prefix:
        return fallback_prefix
    qid = question.get("id", "")
    if isinstance(qid, str) and "-g" in qid:
        return qid.split("-g", 1)[0]
    return str(question.get("subject", "q"))[:3]


def sample_balanced(
    pool: list[dict],
    count: int,
    rng: random.Random,
    *,
    subject_label: str = "questions",
    id_prefix: str | None = None,
) -> list[dict]:
    """Sample `count` unique-prompt, unique-id questions via balanced category rotation."""
    if not is_valid_int(count) or count < 1:
        raise ValueError(f"Invalid count: {count!r}. Expected a positive int.")

    by_cat: dict[str, list[dict]] = {}
    for q in pool:
        by_cat.setdefault(q["category"], []).append(q)

    cats = list(by_cat.keys())
    if not cats:
        raise RuntimeError(
            f"Not enough unique {subject_label}: requested {count}, got 0"
        )

    rng.shuffle(cats)
    for cat in cats:
        rng.shuffle(by_cat[cat])

    selected: list[dict] = []
    seen_keys: set[tuple[str, str]] = set()
    seen_ids: set[str] = set()
    cat_idx = 0
    empty_streak = 0

    while len(selected) < count and empty_streak < len(cats):
        cat = cats[cat_idx % len(cats)]
        cat_idx += 1
        bucket = by_cat[cat]
        picked = False
        while bucket:
            cand = bucket.pop()
            dedup_key = (
                cand["prompt"],
                json.dumps(cand.get("visual"), sort_keys=True, ensure_ascii=False),
            )
            if dedup_key in seen_keys:
                continue
            if cand["id"] in seen_ids:
                prefix = _derive_id_prefix(cand, id_prefix)
                new_id = next_id(prefix, cand["grade"], rng)
                while new_id in seen_ids:
                    new_id = next_id(prefix, cand["grade"], rng)
                cand = {**cand, "id": new_id}
            seen_keys.add(dedup_key)
            seen_ids.add(cand["id"])
            selected.append(cand)
            picked = True
            break
        if picked:
            empty_streak = 0
        else:
            empty_streak += 1

    if len(selected) < count:
        raise RuntimeError(
            f"Not enough unique {subject_label}: requested {count}, got {len(selected)}"
        )

    rng.shuffle(selected)
    return selected
