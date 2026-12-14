"""A4 paper document builder, validator, inline clock SVG, and HTML/CSS renderer."""

from __future__ import annotations

import html
import math
import random
import re
from typing import Any

from backend.db import QuizRepository
from backend.generator import generate_paper_questions
from backend.models import DIFFICULTIES, SUBJECTS, validate_question
from backend.pinyin_annotator import annotate_text_segments, is_pinyin_exempt_question
from backend.subjects._common import is_valid_int
from backend.subjects.arithmetic_drill import (
    VALID_PRESENTATIONS,
    generate_arithmetic_drills,
    get_grade_arithmetic_preset,
)

VALID_PAPER_MODES: tuple[str, ...] = ("subject", "textbook", "arithmetic", "wrong_book")
VALID_SECTION_LAYOUTS: tuple[str, ...] = ("standard", "arithmetic_grid")
MAX_WRONG_BOOK_EXPORT = 100

SUBJECT_LABELS: dict[str, str] = {
    "all": "全科综合",
    "chinese": "语文",
    "math": "数学",
    "english": "英语",
    "science": "科学",
    "morality": "道德与法治",
}

DIFFICULTY_LABELS: dict[str, str] = {
    "basic": "基础巩固",
    "advanced": "能力提升",
    "mixed": "混合挑战",
    "olympiad": "奥数思维",
    "retry": "错题重练",
}

QUESTION_TYPE_LABELS: dict[str, str] = {
    "single_choice": "选择题",
    "true_false": "判断题",
    "fill_blank": "填空题",
}

GRADE_LABELS: dict[int, str] = {
    1: "一年级",
    2: "二年级",
    3: "三年级",
    4: "四年级",
    5: "五年级",
    6: "六年级",
}

_CN_SECTION_NUMS: tuple[str, ...] = ("一", "二", "三", "四", "五", "六", "七", "八", "九", "十")
_BLANK_PLACEHOLDER_RE = re.compile(r"（\s*）|\(\s*\)|_{3,}")
_TRAILING_ARITH_BLANK_RE = re.compile(r"\s*=\s*(?:（\s*）|\(\s*\))(?:\s*……\s*(?:（\s*）|\(\s*\)))?\s*$")


def _esc(value: object) -> str:
    """Escape any dynamic text for safe HTML attribute and body interpolation."""
    return html.escape(str(value), quote=True)


def _cn_section_prefix(index: int) -> str:
    if 0 <= index < len(_CN_SECTION_NUMS):
        return _CN_SECTION_NUMS[index]
    return str(index + 1)


def _copy_question(q: object) -> dict:
    if not isinstance(q, dict):
        raise ValueError("题目数据必须是字典对象")
    copied = dict(q)
    if isinstance(copied.get("options"), list):
        copied["options"] = list(copied["options"])
    if isinstance(copied.get("acceptable_answers"), list):
        copied["acceptable_answers"] = list(copied["acceptable_answers"])
    if isinstance(copied.get("visual"), dict):
        copied["visual"] = dict(copied["visual"])
    return copied


def render_clock_svg(hour: int, minute: int, size: int = 128) -> str:
    """Render a crisp inline SVG vector clock matching frontend/js/utils.js angles."""
    if not is_valid_int(hour) or not (1 <= hour <= 12):
        raise ValueError("时钟小时必须是 1 到 12 的整数")
    if not is_valid_int(minute) or not (0 <= minute <= 59):
        raise ValueError("时钟分钟必须是 0 到 59 的整数")
    if not is_valid_int(size) or size <= 0:
        raise ValueError("时钟尺寸必须是正整数")

    # Identical formula to calculateClockAngles in frontend/js/utils.js
    norm_hour = ((hour % 12) + 12) % 12
    norm_min = ((minute % 60) + 60) % 60
    hour_deg = (norm_hour * 30 + norm_min * 0.5) % 360
    minute_deg = (norm_min * 6) % 360

    cx = 64.0
    cy = 64.0

    ticks: list[str] = []
    for n in range(12):
        deg = n * 30
        rad = math.radians(deg - 90)
        is_major = n % 3 == 0
        r_inner = 46.5 if is_major else 49.5
        r_outer = 53.5
        x1 = cx + math.cos(rad) * r_inner
        y1 = cy + math.sin(rad) * r_inner
        x2 = cx + math.cos(rad) * r_outer
        y2 = cy + math.sin(rad) * r_outer
        stroke_w = "2.2" if is_major else "1.2"
        stroke_col = "#334155" if is_major else "#94A3B8"
        ticks.append(
            f'<line x1="{x1:.2f}" y1="{y1:.2f}" x2="{x2:.2f}" y2="{y2:.2f}" '
            f'stroke="{stroke_col}" stroke-width="{stroke_w}" stroke-linecap="round"/>'
        )

    labels: list[str] = []
    for numeral, deg in ((12, 0), (3, 90), (6, 180), (9, 270)):
        rad = math.radians(deg - 90)
        tx = cx + math.cos(rad) * 37.0
        ty = cy + math.sin(rad) * 37.0
        labels.append(
            f'<text x="{tx:.2f}" y="{ty:.2f}" text-anchor="middle" '
            f'dominant-baseline="central" font-size="12" font-weight="700" '
            f'fill="#1E293B">{numeral}</text>'
        )

    min_rad = math.radians(minute_deg - 90)
    min_x1 = cx - math.cos(min_rad) * 6.5
    min_y1 = cy - math.sin(min_rad) * 6.5
    min_x2 = cx + math.cos(min_rad) * 37.0
    min_y2 = cy + math.sin(min_rad) * 37.0

    hr_rad = math.radians(hour_deg - 90)
    hr_x1 = cx - math.cos(hr_rad) * 5.0
    hr_y1 = cy - math.sin(hr_rad) * 5.0
    hr_x2 = cx + math.cos(hr_rad) * 25.0
    hr_y2 = cy + math.sin(hr_rad) * 25.0

    aria = _esc(f"钟表 {hour}时{minute:02d}分")
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" '
        f'viewBox="0 0 128 128" class="clock-svg" role="img" aria-label="{aria}">'
        '<circle cx="64" cy="64" r="57" fill="#FFFDF7" stroke="#334155" stroke-width="2.6"/>'
        '<circle cx="64" cy="64" r="53.5" fill="none" stroke="#E2E8F0" stroke-width="0.8"/>'
        f'{"".join(ticks)}'
        f'{"".join(labels)}'
        f'<line data-hand="minute" x1="{min_x1:.2f}" y1="{min_y1:.2f}" '
        f'x2="{min_x2:.2f}" y2="{min_y2:.2f}" stroke="#2E86DE" '
        'stroke-width="3.2" stroke-linecap="round"/>'
        f'<line data-hand="hour" x1="{hr_x1:.2f}" y1="{hr_y1:.2f}" '
        f'x2="{hr_x2:.2f}" y2="{hr_y2:.2f}" stroke="#FF6B57" '
        'stroke-width="4.8" stroke-linecap="round"/>'
        '<circle cx="64" cy="64" r="4.2" fill="#FFD166" stroke="#2F3E5C" stroke-width="1.6"/>'
        "</svg>"
    )


def _group_standard_sections(
    questions: list[dict],
    *,
    columns: int,
    presentation: str,
) -> list[dict]:
    buckets: dict[str, list[dict]] = {
        "single_choice": [],
        "true_false": [],
        "fill_blank": [],
    }
    for q in questions:
        buckets[q["question_type"]].append(q)

    sections: list[dict] = []
    sec_idx = 0
    for qtype in ("single_choice", "true_false", "fill_blank"):
        items = buckets[qtype]
        if not items:
            continue
        label = QUESTION_TYPE_LABELS[qtype]
        sections.append(
            {
                "title": f"{_cn_section_prefix(sec_idx)}、{label}",
                "layout": "standard",
                "columns": columns,
                "presentation": presentation,
                "questions": items,
            }
        )
        sec_idx += 1
    return sections


def _resolve_bool_option(config: dict, key: str, default: bool) -> bool:
    if key not in config or config[key] is None:
        return default
    val = config[key]
    if not isinstance(val, bool):
        raise ValueError(f"字段 {key} 必须是布尔值")
    return val


def _resolve_columns(raw_cols: object, default: int) -> int:
    if raw_cols is None:
        return default
    if not is_valid_int(raw_cols) or not (1 <= raw_cols <= 4):
        raise ValueError(f"分栏数 columns 必须是 1 到 4 的整数，收到：{raw_cols!r}")
    return raw_cols


def _resolve_presentation(raw_pres: object, default: str) -> str:
    if raw_pres is None:
        return default
    if not isinstance(raw_pres, str) or raw_pres not in VALID_PRESENTATIONS:
        raise ValueError(
            f"排版方式 presentation 必须是 {VALID_PRESENTATIONS} 之一，收到：{raw_pres!r}"
        )
    return raw_pres


def _resolve_optional_text(config: dict, key: str, fallback: str) -> str:
    if key not in config or config[key] is None:
        return fallback
    val = config[key]
    if not isinstance(val, str):
        raise ValueError(f"字段 {key} 必须是字符串")
    stripped = val.strip()
    return stripped if stripped else fallback


def build_paper_document(
    config: dict,
    *,
    repo: QuizRepository | None = None,
    rng: random.Random | None = None,
) -> dict:
    """Build a structured, validated A4 PaperDocument dictionary from generation config."""
    if not isinstance(config, dict):
        raise ValueError("组卷配置 config 必须是字典对象")

    mode = config.get("mode", "subject")
    if not isinstance(mode, str) or mode not in VALID_PAPER_MODES:
        raise ValueError(
            f"组卷模式 mode 必须是 {VALID_PAPER_MODES} 之一，收到：{mode!r}"
        )

    include_answers = _resolve_bool_option(config, "include_answers", True)
    include_explanations = _resolve_bool_option(config, "include_explanations", True)
    show_student_header = _resolve_bool_option(config, "show_student_header", True)
    show_pinyin = _resolve_bool_option(config, "show_pinyin", False)

    local_rng = rng if rng is not None else random.Random()
    warnings: list[str] = []

    if mode in ("subject", "textbook"):
        grade = config.get("grade", 3)
        subject = config.get("subject", "all")
        default_diff = "basic" if mode == "textbook" else "mixed"
        difficulty = config.get("difficulty") if config.get("difficulty") is not None else default_diff
        olympiad_ratio = (
            config.get("olympiad_ratio")
            if config.get("olympiad_ratio") is not None
            else 0.0
        )
        count = config.get("count", 20)

        questions = generate_paper_questions(
            grade=grade,
            subject=subject,
            difficulty=difficulty,
            count=count,
            olympiad_ratio=olympiad_ratio,
            rng=local_rng,
        )
        columns = _resolve_columns(config.get("columns"), 1)
        presentation = _resolve_presentation(config.get("presentation"), "horizontal")
        sections = _group_standard_sections(
            questions, columns=columns, presentation=presentation
        )

        grade_label = GRADE_LABELS[grade]
        subj_label = SUBJECT_LABELS.get(subject, subject)
        diff_label = DIFFICULTY_LABELS.get(difficulty, difficulty)
        if mode == "textbook":
            default_title = f"{grade_label}{subj_label}人教版课本巩固练习卷"
            default_subtitle = f"人教版同步核心知识巩固 · {diff_label} · 共 {len(questions)} 题"
        else:
            default_title = (
                f"{grade_label}全科综合练习卷"
                if subject == "all"
                else f"{grade_label}{subj_label}综合练习卷"
            )
            default_subtitle = f"难度：{diff_label} · 共 {len(questions)} 题"

        doc = {
            "title": _resolve_optional_text(config, "title", default_title),
            "subtitle": _resolve_optional_text(config, "subtitle", default_subtitle),
            "mode": mode,
            "grade": grade,
            "subject": subject,
            "columns": columns,
            "presentation": presentation,
            "include_answers": include_answers,
            "include_explanations": include_explanations,
            "show_student_header": show_student_header,
            "show_pinyin": show_pinyin,
            "warnings": warnings,
            "sections": sections,
        }
        return validate_paper_document(doc)

    if mode == "arithmetic":
        grade = config.get("grade", 3)
        if not is_valid_int(grade) or not (1 <= grade <= 6):
            raise ValueError(f"年级 grade 必须是 1 到 6 的整数，收到：{grade!r}")
        preset = get_grade_arithmetic_preset(grade)
        count = config.get("count", 30)
        operations = (
            config.get("operations")
            if config.get("operations") is not None
            else preset["operations"]
        )
        number_range = (
            config.get("number_range")
            if config.get("number_range") is not None
            else preset["number_range"]
        )
        carry_borrow_mode = (
            config.get("carry_borrow_mode")
            if config.get("carry_borrow_mode") is not None
            else "any"
        )
        presentation = _resolve_presentation(
            config.get("presentation"), preset["presentation"]
        )
        with_remainder = (
            config.get("with_remainder")
            if config.get("with_remainder") is not None
            else preset["with_remainder"]
        )

        drill_res = generate_arithmetic_drills(
            grade=grade,
            count=count,
            operations=operations,
            number_range=number_range,
            carry_borrow_mode=carry_borrow_mode,
            presentation=presentation,
            with_remainder=with_remainder,
            rng=local_rng,
        )
        questions = drill_res["questions"]
        warnings = list(drill_res["warnings"])

        default_cols = 3 if presentation == "horizontal" else 2
        columns = _resolve_columns(config.get("columns"), default_cols)
        sec_title_map = {
            "horizontal": "一、口算与计算专练",
            "vertical": "一、竖式计算专练",
            "step_by_step": "一、脱式计算专练",
        }
        pres_label_map = {
            "horizontal": "横式口算",
            "vertical": "竖式计算",
            "step_by_step": "脱式分步",
        }
        grade_label = GRADE_LABELS[grade]
        default_title = f"{grade_label}数学口算与计算专练卷"
        default_subtitle = (
            f"{number_range} 以内 · {pres_label_map[presentation]} · 共 {len(questions)} 题"
        )

        doc = {
            "title": _resolve_optional_text(config, "title", default_title),
            "subtitle": _resolve_optional_text(config, "subtitle", default_subtitle),
            "mode": "arithmetic",
            "grade": grade,
            "subject": "math",
            "columns": columns,
            "presentation": presentation,
            "include_answers": include_answers,
            "include_explanations": include_explanations,
            "show_student_header": show_student_header,
            "show_pinyin": show_pinyin,
            "warnings": warnings,
            "sections": [
                {
                    "title": sec_title_map[presentation],
                    "layout": "arithmetic_grid",
                    "columns": columns,
                    "presentation": presentation,
                    "questions": questions,
                }
            ],
        }
        return validate_paper_document(doc)

    # mode == "wrong_book"
    if repo is None:
        raise ValueError("错题本组卷需要提供数据仓库实例")

    raw_grade = config.get("grade")
    if not isinstance(raw_grade, bool) and raw_grade in (None, "all", 0):
        wb_grade: int | None = None
    else:
        if not is_valid_int(raw_grade) or not (1 <= raw_grade <= 6):
            raise ValueError(f"年级 grade 必须是 1 到 6 的整数，收到：{raw_grade!r}")
        wb_grade = raw_grade

    raw_subject = config.get("subject")
    if raw_subject in (None, "all", ""):
        wb_subject: str | None = None
    else:
        if not isinstance(raw_subject, str) or raw_subject not in SUBJECTS:
            raise ValueError(f"学科 subject 无效：{raw_subject!r}")
        wb_subject = raw_subject

    raw_wrong_ids = config.get("wrong_ids")
    target_ids: set[int] | None = None
    if raw_wrong_ids is not None:
        if not isinstance(raw_wrong_ids, list):
            raise ValueError("wrong_ids 必须是错题 ID 列表")
        if len(raw_wrong_ids) > MAX_WRONG_BOOK_EXPORT:
            raise ValueError(f"单次最多导出 {MAX_WRONG_BOOK_EXPORT} 道错题")
        if len(raw_wrong_ids) == 0:
            raise ValueError("暂无可导出的未掌握错题")
        target_ids = set()
        for wid in raw_wrong_ids:
            if not is_valid_int(wid) or wid <= 0:
                raise ValueError(f"无效的错题 ID：{wid!r}")
            target_ids.add(wid)

    raw_limit = config.get("count", config.get("limit", MAX_WRONG_BOOK_EXPORT))
    if raw_limit is None:
        limit = MAX_WRONG_BOOK_EXPORT
    elif not is_valid_int(raw_limit) or not (1 <= raw_limit <= MAX_WRONG_BOOK_EXPORT):
        raise ValueError(f"错题导出数量必须是 1 到 {MAX_WRONG_BOOK_EXPORT} 的整数")
    else:
        limit = raw_limit

    entries = repo.get_wrong_book(grade=wb_grade, subject=wb_subject, mastered=0)
    if target_ids is not None:
        entries = [entry for entry in entries if entry["id"] in target_ids]
    entries = entries[:limit]

    if not entries:
        raise ValueError("暂无可导出的未掌握错题")

    questions: list[dict] = []
    seen_qids: set[str] = set()
    for entry in entries:
        q = validate_question(_copy_question(entry["question"]))
        qid = q["id"]
        if qid in seen_qids:
            qid = f"{qid}-wb-{entry['id']}"
            while qid in seen_qids:
                qid = f"{qid}-x"
            q["id"] = qid
        seen_qids.add(qid)
        questions.append(q)

    columns = _resolve_columns(config.get("columns"), 1)
    presentation = _resolve_presentation(config.get("presentation"), "horizontal")
    sections = _group_standard_sections(
        questions, columns=columns, presentation=presentation
    )

    grade_text = GRADE_LABELS[wb_grade] if wb_grade is not None else "全部年级"
    subj_text = SUBJECT_LABELS[wb_subject] if wb_subject is not None else "全部学科"
    default_title = f"错题本专项重练卷（{grade_text} · {subj_text}）"
    default_subtitle = f"未掌握错题精选 · 共 {len(questions)} 题"

    doc = {
        "title": _resolve_optional_text(config, "title", default_title),
        "subtitle": _resolve_optional_text(config, "subtitle", default_subtitle),
        "mode": "wrong_book",
        "grade": wb_grade if wb_grade is not None else 0,
        "subject": wb_subject if wb_subject is not None else "all",
        "columns": columns,
        "presentation": presentation,
        "include_answers": include_answers,
        "include_explanations": include_explanations,
        "show_student_header": show_student_header,
        "show_pinyin": show_pinyin,
        "warnings": warnings,
        "sections": sections,
    }
    return validate_paper_document(doc)


def validate_paper_document(paper: object) -> dict:
    """Validate and normalize an untrusted PaperDocument JSON dictionary."""
    if not isinstance(paper, dict):
        raise ValueError("试卷文档必须是字典对象")

    title = paper.get("title")
    if not isinstance(title, str) or title.strip() == "":
        raise ValueError("试卷标题 title 必须是非空字符串")

    raw_subtitle = paper.get("subtitle", "")
    if raw_subtitle is None:
        subtitle = ""
    elif isinstance(raw_subtitle, str):
        subtitle = raw_subtitle.strip()
    else:
        raise ValueError("试卷副标题 subtitle 必须是字符串")

    raw_mode = paper.get("mode", "subject")
    if raw_mode is None:
        mode = "subject"
    elif isinstance(raw_mode, str) and raw_mode in VALID_PAPER_MODES:
        mode = raw_mode
    else:
        raise ValueError(f"试卷模式 mode 无效：{raw_mode!r}")

    raw_grade = paper.get("grade")
    if raw_grade is None:
        grade: int | None = None
    elif is_valid_int(raw_grade) and 0 <= raw_grade <= 6:
        grade = raw_grade
    else:
        raise ValueError(f"年级 grade 无效：{raw_grade!r}")

    raw_subject = paper.get("subject", "all")
    if raw_subject is None:
        subject = "all"
    elif isinstance(raw_subject, str) and (raw_subject == "all" or raw_subject in SUBJECTS):
        subject = raw_subject
    else:
        raise ValueError(f"学科 subject 无效：{raw_subject!r}")

    doc_columns = _resolve_columns(paper.get("columns"), 1)
    doc_presentation = _resolve_presentation(paper.get("presentation"), "horizontal")

    include_answers = _resolve_bool_option(paper, "include_answers", True)
    include_explanations = _resolve_bool_option(paper, "include_explanations", True)
    show_student_header = _resolve_bool_option(paper, "show_student_header", True)
    show_pinyin = _resolve_bool_option(paper, "show_pinyin", False)

    raw_warnings = paper.get("warnings", [])
    if raw_warnings is None:
        warnings: list[str] = []
    elif isinstance(raw_warnings, list) and all(isinstance(w, str) for w in raw_warnings):
        warnings = list(raw_warnings)
    else:
        raise ValueError("字段 warnings 必须是字符串列表")

    raw_sections = paper.get("sections")
    if not isinstance(raw_sections, list) or len(raw_sections) == 0:
        raise ValueError("试卷 sections 必须是非空列表")

    normalized_sections: list[dict] = []
    for idx, raw_sec in enumerate(raw_sections, start=1):
        if not isinstance(raw_sec, dict):
            raise ValueError(f"第 {idx} 个分区必须是字典对象")
        sec_title = raw_sec.get("title")
        if not isinstance(sec_title, str) or sec_title.strip() == "":
            raise ValueError(f"第 {idx} 个分区标题不能为空")

        raw_layout = raw_sec.get("layout", "standard")
        if raw_layout is None:
            layout = "standard"
        elif isinstance(raw_layout, str) and raw_layout in VALID_SECTION_LAYOUTS:
            layout = raw_layout
        else:
            raise ValueError(f"第 {idx} 个分区的 layout 无效：{raw_layout!r}")

        sec_columns = _resolve_columns(raw_sec.get("columns"), doc_columns)
        sec_presentation = _resolve_presentation(
            raw_sec.get("presentation"), doc_presentation
        )

        raw_questions = raw_sec.get("questions")
        if not isinstance(raw_questions, list) or len(raw_questions) == 0:
            raise ValueError(f"第 {idx} 个分区的题目列表不能为空")

        validated_questions = [
            validate_question(_copy_question(q)) for q in raw_questions
        ]
        normalized_sections.append(
            {
                "title": sec_title.strip(),
                "layout": layout,
                "columns": sec_columns,
                "presentation": sec_presentation,
                "questions": validated_questions,
            }
        )

    return {
        "title": title.strip(),
        "subtitle": subtitle,
        "mode": mode,
        "grade": grade,
        "subject": subject,
        "columns": doc_columns,
        "presentation": doc_presentation,
        "include_answers": include_answers,
        "include_explanations": include_explanations,
        "show_student_header": show_student_header,
        "show_pinyin": show_pinyin,
        "warnings": warnings,
        "sections": normalized_sections,
    }


def _render_ruby_html(text: str, *, show_pinyin: bool, exempt: bool) -> str:
    """Escape `text` and wrap annotated Hanzi in `<ruby><rb>…</rb><rt>…</rt></ruby>`."""
    if not show_pinyin or exempt or text == "":
        return _esc(text)
    pieces: list[str] = []
    for seg_text, pinyin in annotate_text_segments(text):
        escaped_seg = _esc(seg_text)
        if pinyin is not None:
            pieces.append(f"<ruby><rb>{escaped_seg}</rb><rt>{_esc(pinyin)}</rt></ruby>")
        else:
            pieces.append(escaped_seg)
    return "".join(pieces)


def _render_fill_prompt_html(
    prompt: str, *, show_pinyin: bool = False, exempt: bool = False
) -> str:
    """Safely escape/annotate prompt and replace blank markers with wide print underlines."""
    parts = _BLANK_PLACEHOLDER_RE.split(prompt)
    if len(parts) == 1:
        return (
            f'{_render_ruby_html(prompt, show_pinyin=show_pinyin, exempt=exempt)} '
            '<span class="fill-blank-line"></span>'
        )
    pieces: list[str] = []
    for idx, part in enumerate(parts):
        pieces.append(_render_ruby_html(part, show_pinyin=show_pinyin, exempt=exempt))
        if idx < len(parts) - 1:
            pieces.append('<span class="fill-blank-line"></span>')
    return "".join(pieces)


def _render_arith_prompt_html(
    prompt: str,
    presentation: str,
    *,
    show_pinyin: bool = False,
    exempt: bool = False,
) -> str:
    """Render an arithmetic equation cleanly for horizontal, vertical, or step_by_step."""
    if presentation == "horizontal":
        parts = _BLANK_PLACEHOLDER_RE.split(prompt)
        if len(parts) == 1:
            return _render_ruby_html(prompt, show_pinyin=show_pinyin, exempt=exempt)
        pieces: list[str] = []
        for idx, part in enumerate(parts):
            pieces.append(_render_ruby_html(part, show_pinyin=show_pinyin, exempt=exempt))
            if idx < len(parts) - 1:
                pieces.append('<span class="arith-blank">（　　）</span>')
        return "".join(pieces)

    cleaned = _TRAILING_ARITH_BLANK_RE.sub(" =", prompt)
    return _render_ruby_html(cleaned, show_pinyin=show_pinyin, exempt=exempt)


def _format_answer_key_entry(
    q: dict, *, show_pinyin: bool = False, exempt: bool = False
) -> str:
    qtype = q["question_type"]
    ans = q["answer"]
    ans_html = _render_ruby_html(ans, show_pinyin=show_pinyin, exempt=exempt)
    if qtype == "single_choice":
        try:
            idx = q["options"].index(ans)
            letter = chr(ord("A") + idx)
        except ValueError:
            return ans_html
        if len(ans) <= 14:
            return f"{letter}（{ans_html}）"
        return letter
    return ans_html


def _format_full_answer(
    q: dict, *, show_pinyin: bool = False, exempt: bool = False
) -> str:
    qtype = q["question_type"]
    ans = q["answer"]
    ans_html = _render_ruby_html(ans, show_pinyin=show_pinyin, exempt=exempt)
    if qtype == "single_choice":
        try:
            idx = q["options"].index(ans)
            letter = chr(ord("A") + idx)
            return f"{letter}. {ans_html}"
        except ValueError:
            return ans_html
    return ans_html


def _render_standard_question(num: int, q: dict, *, show_pinyin: bool = False) -> str:
    qtype = q["question_type"]
    exempt = is_pinyin_exempt_question(q.get("category"), q["prompt"])
    visual = q.get("visual")
    visual_html = ""
    if isinstance(visual, dict) and visual.get("type") == "clock":
        visual_html = (
            '<div class="question-visual">'
            f'{render_clock_svg(visual["hour"], visual["minute"], size=112)}'
            "</div>"
        )

    diff_tag = (
        '<span class="q-badge-olympiad">奥数</span>'
        if q.get("difficulty") == "olympiad"
        else ""
    )

    if qtype == "fill_blank":
        prompt_html = _render_fill_prompt_html(
            q["prompt"], show_pinyin=show_pinyin, exempt=exempt
        )
        body_html = ""
    elif qtype == "true_false":
        prompt_html = (
            '<span class="tf-box">（　　）</span>'
            f'{_render_ruby_html(q["prompt"], show_pinyin=show_pinyin, exempt=exempt)}'
        )
        body_html = ""
    else:
        prompt_html = _render_ruby_html(q["prompt"], show_pinyin=show_pinyin, exempt=exempt)
        options = q["options"]
        max_len = max((len(opt) for opt in options), default=0)
        opt_cls = "options-grid cols-2" if max_len <= 18 else "options-grid cols-1"
        opt_items = [
            f'<div class="option-item"><span class="option-key">{chr(ord("A") + idx)}.</span> '
            f'<span class="option-text">{_render_ruby_html(opt, show_pinyin=show_pinyin, exempt=exempt)}</span></div>'
            for idx, opt in enumerate(options)
        ]
        body_html = f'<div class="{opt_cls}">{"".join(opt_items)}</div>'

    return (
        '<article class="question-item">'
        f'<div class="question-prompt"><span class="q-num">{num}.</span> '
        f"{diff_tag}{prompt_html}</div>"
        f"{visual_html}"
        f"{body_html}"
        "</article>"
    )


def _render_arithmetic_question(
    num: int, q: dict, presentation: str, *, show_pinyin: bool = False
) -> str:
    exempt = is_pinyin_exempt_question(q.get("category"), q["prompt"])
    expr_html = _render_arith_prompt_html(
        q["prompt"], presentation, show_pinyin=show_pinyin, exempt=exempt
    )
    if presentation == "vertical":
        return (
            '<article class="arith-cell arith-cell-vertical">'
            f'<div class="arith-expr"><span class="q-num">{num}.</span> {expr_html}</div>'
            '<div class="vertical-calc-box" aria-hidden="true"></div>'
            "</article>"
        )
    if presentation == "step_by_step":
        return (
            '<article class="arith-cell arith-cell-step">'
            f'<div class="arith-expr"><span class="q-num">{num}.</span> {expr_html}</div>'
            '<div class="step-guide-wrap" aria-hidden="true">'
            '<div class="step-guide-line"></div>'
            '<div class="step-guide-line"></div>'
            '<div class="step-guide-line"></div>'
            "</div>"
            "</article>"
        )
    return (
        '<article class="arith-cell arith-cell-horizontal">'
        f'<div class="arith-expr"><span class="q-num">{num}.</span> {expr_html}</div>'
        "</article>"
    )


def _render_answer_section(doc: dict, numbered_questions: list[tuple[int, dict]]) -> str:
    show_pinyin = doc["show_pinyin"]
    heading = "参考答案与解析" if doc["include_explanations"] else "参考答案"
    key_items: list[str] = []
    for num, q in numbered_questions:
        exempt = is_pinyin_exempt_question(q.get("category"), q["prompt"])
        key_val = _format_answer_key_entry(q, show_pinyin=show_pinyin, exempt=exempt)
        key_items.append(
            f'<div class="answer-key-item"><span class="ans-num">{num}.</span> '
            f'<span class="ans-val">{key_val}</span></div>'
        )
    key_grid = f'<div class="answer-key-grid">{"".join(key_items)}</div>'

    expl_html = ""
    if doc["include_explanations"]:
        expl_items: list[str] = []
        for num, q in numbered_questions:
            exempt = is_pinyin_exempt_question(q.get("category"), q["prompt"])
            full_ans = _format_full_answer(q, show_pinyin=show_pinyin, exempt=exempt)
            expl_body = _render_ruby_html(
                q["explanation"], show_pinyin=show_pinyin, exempt=exempt
            )
            expl_items.append(
                '<div class="explanation-item">'
                f'<div class="expl-head"><span class="ans-num">{num}.</span> '
                f'<span class="expl-ans">答案：{full_ans}</span></div>'
                f'<div class="expl-body">{expl_body}</div>'
                "</div>"
            )
        expl_html = (
            '<h3 class="answer-subhead">逐题解析</h3>'
            f'<div class="explanation-list">{"".join(expl_items)}</div>'
        )

    return (
        '<section class="answer-section">'
        '<header class="answer-header">'
        f'<h2 class="answer-title">{_esc(doc["title"])} · {heading}</h2>'
        "</header>"
        f"{key_grid}"
        f"{expl_html}"
        "</section>"
    )


_PAPER_CSS = """
@page {
  size: A4 portrait;
  margin: 13mm 14mm 15mm 14mm;
  @bottom-center {
    content: "第 " counter(page) " 页 / 共 " counter(pages) " 页";
    font-size: 9pt;
    color: #64748b;
  }
}

* {
  box-sizing: border-box;
}

html, body {
  margin: 0;
  padding: 0;
  color: #1e293b;
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "SimSun", sans-serif;
  font-size: 10.5pt;
  line-height: 1.55;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

@media screen {
  body {
    background: #eef2f7;
    padding: 18px 12px;
  }
  .paper-sheet {
    width: 210mm;
    min-height: 297mm;
    margin: 0 auto;
    padding: 13mm 14mm 15mm 14mm;
    background: #ffffff;
    box-shadow: 0 8px 28px rgba(15, 23, 42, 0.12);
    border-radius: 4px;
  }
}

@media print {
  body {
    background: #ffffff;
  }
  .paper-sheet {
    width: auto;
    margin: 0;
    padding: 0;
    box-shadow: none;
  }
}

.paper-header {
  text-align: center;
  margin-bottom: 10px;
}

.paper-title {
  margin: 0 0 4px 0;
  font-size: 17pt;
  font-weight: 700;
  letter-spacing: 0.5px;
  color: #0f172a;
}

.paper-subtitle {
  margin: 0;
  font-size: 9.5pt;
  color: #475569;
}

.student-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px 14px;
  padding: 7px 10px;
  margin: 10px 0 14px 0;
  border-top: 1.5px solid #334155;
  border-bottom: 1.5px solid #334155;
  font-size: 9.5pt;
  color: #1e293b;
}

.student-field {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
}

.student-blank {
  display: inline-block;
  width: 22mm;
  border-bottom: 1px solid #475569;
}

.student-blank.is-short {
  width: 14mm;
}

.paper-section {
  margin-bottom: 14px;
}

.section-title {
  margin: 0 0 8px 0;
  padding-bottom: 3px;
  border-bottom: 1px solid #cbd5e1;
  font-size: 11.5pt;
  font-weight: 700;
  color: #0f172a;
  break-after: avoid;
  page-break-after: avoid;
}

.section-grid {
  display: grid;
  gap: 8px 14px;
}

.section-grid.cols-1 {
  grid-template-columns: minmax(0, 1fr);
}

.section-grid.cols-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.section-grid.cols-3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.section-grid.cols-4 {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.question-item,
.arith-cell,
.explanation-item {
  break-inside: avoid;
  page-break-inside: avoid;
}

.question-item {
  padding: 4px 2px;
}

.question-prompt {
  word-break: break-word;
}

.q-num {
  font-weight: 700;
  color: #0f172a;
  font-variant-numeric: tabular-nums;
}

.q-badge-olympiad {
  display: inline-block;
  margin-right: 5px;
  padding: 0 4px;
  border: 1px solid #d97706;
  border-radius: 3px;
  font-size: 8pt;
  line-height: 1.35;
  color: #b45309;
  background: #fffbeb;
  vertical-align: baseline;
}

.question-visual {
  margin: 6px 0 4px 18px;
}

.clock-svg {
  display: inline-block;
  vertical-align: middle;
}

.options-grid {
  display: grid;
  gap: 4px 12px;
  margin: 5px 0 0 18px;
}

.options-grid.cols-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.options-grid.cols-1 {
  grid-template-columns: minmax(0, 1fr);
}

.option-item {
  display: flex;
  align-items: baseline;
  gap: 4px;
  word-break: break-word;
}

.option-key {
  font-weight: 600;
  flex-shrink: 0;
}

.tf-box {
  font-weight: 600;
  letter-spacing: 1px;
}

.fill-blank-line {
  display: inline-block;
  min-width: 24mm;
  border-bottom: 1px solid #334155;
  vertical-align: baseline;
  margin: 0 3px;
  height: 1.05em;
}

.arith-cell {
  padding: 4px 6px;
  font-variant-numeric: tabular-nums;
}

.arith-cell-horizontal {
  padding: 5px 4px;
}

.arith-expr {
  font-size: 10.5pt;
  word-break: break-word;
}

.arith-blank {
  display: inline-block;
  min-width: 14mm;
}

.arith-cell-vertical {
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  padding: 6px 8px;
}

.vertical-calc-box {
  margin-top: 5px;
  min-height: 32mm;
  border: 1px dashed #94a3b8;
  border-radius: 4px;
  background: #ffffff;
}

.arith-cell-step {
  padding: 5px 6px;
}

.step-guide-wrap {
  margin-top: 3px;
  padding-left: 16px;
}

.step-guide-line {
  height: 8mm;
  border-bottom: 1px solid #cbd5e1;
}

.answer-section {
  page-break-before: always;
  break-before: page;
  padding-top: 2mm;
}

.answer-header {
  text-align: center;
  padding-bottom: 6px;
  margin-bottom: 10px;
  border-bottom: 1.5px solid #334155;
}

.answer-title {
  margin: 0;
  font-size: 14pt;
  font-weight: 700;
  color: #0f172a;
}

.answer-key-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 5px 10px;
  padding: 8px 10px;
  background: #f8fafc;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  margin-bottom: 12px;
  font-size: 9.5pt;
  font-variant-numeric: tabular-nums;
}

.answer-key-item {
  word-break: break-word;
}

.ans-num {
  font-weight: 700;
  color: #0f172a;
}

.answer-subhead {
  margin: 8px 0 6px 0;
  font-size: 11pt;
  font-weight: 700;
  color: #0f172a;
  break-after: avoid;
  page-break-after: avoid;
}

.explanation-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.explanation-item {
  padding: 5px 8px;
  border-left: 2.5px solid #64748b;
  background: #f8fafc;
  font-size: 9.5pt;
}

.expl-head {
  font-weight: 600;
  margin-bottom: 2px;
}

.expl-body {
  color: #334155;
  word-break: break-word;
}

ruby {
  ruby-position: over;
  ruby-align: center;
}

rt {
  font-size: 0.54em;
  line-height: 1.1;
  padding: 0 0.08em;
  color: #475569;
  font-weight: 500;
  user-select: none;
}

.paper-sheet.has-pinyin .section-grid {
  gap: 12px 14px;
}

.paper-sheet.has-pinyin .question-item {
  padding: 7px 2px;
}

.paper-sheet.has-pinyin .question-prompt,
.paper-sheet.has-pinyin .option-text,
.paper-sheet.has-pinyin .expl-head,
.paper-sheet.has-pinyin .expl-body,
.paper-sheet.has-pinyin .answer-key-item,
.paper-sheet.has-pinyin .arith-expr {
  line-height: 2.3;
}
""".strip()


def render_paper_html(paper: dict) -> str:
    """Validate `paper` and render self-contained UTF-8 A4 printable HTML."""
    doc = validate_paper_document(paper)
    show_pinyin = doc["show_pinyin"]

    subtitle_html = (
        f'<p class="paper-subtitle">{_esc(doc["subtitle"])}</p>'
        if doc["subtitle"]
        else ""
    )

    student_bar_html = ""
    if doc["show_student_header"]:
        student_bar_html = (
            '<div class="student-bar">'
            '<span class="student-field">姓名：<span class="student-blank"></span></span>'
            '<span class="student-field">班级：<span class="student-blank"></span></span>'
            '<span class="student-field">日期：<span class="student-blank"></span></span>'
            '<span class="student-field">用时：<span class="student-blank is-short"></span></span>'
            '<span class="student-field">得分：<span class="student-blank is-short"></span></span>'
            "</div>"
        )

    sections_html: list[str] = []
    numbered_questions: list[tuple[int, dict]] = []
    q_counter = 1

    for sec in doc["sections"]:
        sec_title = _esc(sec["title"])
        cols_cls = f"cols-{sec['columns']}"
        layout = sec["layout"]
        presentation = sec["presentation"]

        items_html: list[str] = []
        for q in sec["questions"]:
            numbered_questions.append((q_counter, q))
            if layout == "arithmetic_grid":
                items_html.append(
                    _render_arithmetic_question(
                        q_counter, q, presentation, show_pinyin=show_pinyin
                    )
                )
            else:
                items_html.append(
                    _render_standard_question(q_counter, q, show_pinyin=show_pinyin)
                )
            q_counter += 1

        sections_html.append(
            '<section class="paper-section">'
            f'<h2 class="section-title">{sec_title}</h2>'
            f'<div class="section-grid {cols_cls}">{"".join(items_html)}</div>'
            "</section>"
        )

    answer_html = (
        _render_answer_section(doc, numbered_questions)
        if doc["include_answers"]
        else ""
    )

    sheet_cls = "paper-sheet has-pinyin" if show_pinyin else "paper-sheet"
    return (
        "<!DOCTYPE html>\n"
        '<html lang="zh-CN">\n'
        "<head>\n"
        '<meta charset="utf-8">\n'
        f"<title>{_esc(doc['title'])}</title>\n"
        f"<style>\n{_PAPER_CSS}\n</style>\n"
        "</head>\n"
        "<body>\n"
        f'<main class="{sheet_cls}">\n'
        '<header class="paper-header">\n'
        f'<h1 class="paper-title">{_esc(doc["title"])}</h1>\n'
        f"{subtitle_html}\n"
        "</header>\n"
        f"{student_bar_html}\n"
        f'{"".join(sections_html)}\n'
        f"{answer_html}\n"
        "</main>\n"
        "</body>\n"
        "</html>\n"
    )
