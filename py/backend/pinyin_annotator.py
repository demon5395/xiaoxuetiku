"""离线中文分词拼音标注与防泄题豁免判定引擎。"""

from __future__ import annotations

import re
from typing import Any

from backend.pinyin_dict import HAN_CHAR_PINYIN, POLYPHONE_WORDS

EXEMPT_CATEGORIES: frozenset[str] = frozenset({"看拼音写词语", "字词拼音", "多音字"})
EXEMPT_PROMPT_RE: re.Pattern[str] = re.compile(
    r"读音|读作|注音|声调|声母|韵母|音节|拼音|读法|轻声|儿化|平舌|翘舌|音序|读成"
)

_POLYPHONE_MAX_LEN: int = max((len(word) for word in POLYPHONE_WORDS), default=0)


def is_pinyin_exempt_question(category: object, prompt: object) -> bool:
    """Return True if the question tests pronunciation/pinyin and must skip ruby annotations."""
    if isinstance(category, str) and category in EXEMPT_CATEGORIES:
        return True
    if isinstance(prompt, str) and EXEMPT_PROMPT_RE.search(prompt) is not None:
        return True
    return False


def annotate_text_segments(text: str) -> list[list[str | None]]:
    """Split `text` into `[[segment, pinyin_or_None], ...]` using longest-match word lookup."""
    if not isinstance(text, str):
        raise ValueError("待注音文本必须是字符串")
    if text == "":
        return []

    segments: list[list[str | None]] = []
    plain_buf: list[str] = []
    n = len(text)
    i = 0

    def _flush_plain() -> None:
        if plain_buf:
            segments.append(["".join(plain_buf), None])
            plain_buf.clear()

    while i < n:
        matched_word = ""
        matched_pinyins: tuple[str, ...] | None = None
        max_len = min(_POLYPHONE_MAX_LEN, n - i)
        if max_len >= 2:
            for length in range(max_len, 1, -1):
                cand = text[i : i + length]
                syls = POLYPHONE_WORDS.get(cand)
                if syls is not None:
                    matched_word = cand
                    matched_pinyins = syls
                    break

        if matched_pinyins is not None:
            _flush_plain()
            for ch, syl in zip(matched_word, matched_pinyins):
                segments.append([ch, syl])
            i += len(matched_word)
            continue

        ch = text[i]
        py = HAN_CHAR_PINYIN.get(ch)
        if py is not None:
            _flush_plain()
            segments.append([ch, py])
        else:
            plain_buf.append(ch)
        i += 1

    _flush_plain()
    return segments


def _annotate_field(text: str, *, exempt: bool) -> list[list[str | None]]:
    if text == "":
        return []
    if exempt:
        return [[text, None]]
    return annotate_text_segments(text)


def annotate_question(item: dict[str, Any]) -> dict[str, Any]:
    """Validate and annotate a question dict with exemption-aware ruby segments."""
    if not isinstance(item, dict):
        raise ValueError("待注音题目必须是字典对象")

    prompt = item.get("prompt")
    if not isinstance(prompt, str) or prompt.strip() == "":
        raise ValueError("题目字段 prompt 必须是非空字符串")

    category = item.get("category", "")
    if category is not None and not isinstance(category, str):
        raise ValueError("题目字段 category 必须是字符串或 null")

    raw_options = item.get("options", [])
    if raw_options is None:
        raw_options = []
    if not isinstance(raw_options, list) or not all(isinstance(opt, str) for opt in raw_options):
        raise ValueError("题目字段 options 必须是字符串列表")

    answer = item.get("answer")
    if answer is not None and not isinstance(answer, str):
        raise ValueError("题目字段 answer 必须是字符串或 null")

    explanation = item.get("explanation")
    if explanation is not None and not isinstance(explanation, str):
        raise ValueError("题目字段 explanation 必须是字符串或 null")

    exempt = is_pinyin_exempt_question(category, prompt)
    return {
        "exempt": exempt,
        "prompt_segments": _annotate_field(prompt, exempt=exempt),
        "options_segments": [_annotate_field(opt, exempt=exempt) for opt in raw_options],
        "answer_segments": (
            None if answer is None else _annotate_field(answer, exempt=exempt)
        ),
        "explanation_segments": (
            None if explanation is None else _annotate_field(explanation, exempt=exempt)
        ),
    }
