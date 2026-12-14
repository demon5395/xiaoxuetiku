"""In-browser Pyodide static API dispatcher mirroring backend.server routes."""

from __future__ import annotations

import json
import math
import re
from typing import Any, Callable
from urllib.parse import parse_qs

from backend.models import SUBJECTS

try:
    from scripts.pages_runtime.db_static import QuizRepository
except ImportError:
    from backend.db import QuizRepository  # type: ignore[no-redef]


MAX_QUIZ_COUNT = 30
_MAX_PINYIN_ITEMS = 100
_MAX_INT = (1 << 63) - 1
_MAX_RETRY_LIMIT = 100
_MAX_WRONG_IDS_LEN = 100
_VALID_GENERATE_SUBJECTS: tuple[str, ...] = ("all", *SUBJECTS)
_VALID_GENERATE_DIFFICULTIES: tuple[str, ...] = ("basic", "advanced", "mixed")

_HIDDEN_QUESTION_FIELDS: frozenset[str] = frozenset(
    {"answer", "acceptable_answers", "explanation"}
)

_CLIENT_QUESTION_FIELDS: tuple[str, ...] = (
    "id",
    "grade",
    "subject",
    "category",
    "difficulty",
    "question_type",
    "prompt",
    "options",
    "stars_reward",
    "visual",
)

_VALUE_ERROR_TRANSLATIONS: tuple[tuple[str, str], ...] = (
    ("Session not found", "练习会话不存在"),
    ("has type ", "练习会话类型不匹配"),
    ("not found in session", "当前会话中不存在该题目"),
    ("already answered in session", "该题目已经作答，不能重复提交"),
    ("No unmastered wrong questions found for retry", "暂无可重练的未掌握错题"),
    ("session_id must be a non-empty string", "字段 session_id 必须是非空字符串"),
    ("question_id must be a non-empty string", "字段 question_id 必须是非空字符串"),
    ("user_answer must be a string", "字段 user_answer 必须是字符串"),
    ("wrong_ids must be a non-empty list", "wrong_ids 必须是非空整数列表"),
    ("Invalid wrong_id", "wrong_id 参数必须是正整数"),
    ("Invalid limit", "重练题数 limit 必须是正整数"),
    ("Invalid grade", "年级参数必须是 1 到 6 的整数"),
    ("Invalid subject", "不支持的学科参数"),
    ("Invalid difficulty", "难度参数不合法"),
    ("Invalid olympiad_ratio", "奥数比例必须是 0.0 到 1.0 之间的有限数字"),
    ("Invalid number_range", "数值范围参数不合法"),
    ("Invalid carry_borrow_mode", "进退位模式参数不合法"),
    ("Invalid presentation", "排版方式参数不合法"),
    ("Invalid with_remainder", "余数开关参数必须是布尔值"),
    ("Invalid operation", "运算类型参数不合法"),
    ("operations must be a non-empty list", "运算类型列表不能为空"),
    ("wrong_ids 必须是错题 ID 列表", "wrong_ids 必须是正整数列表"),
    ("Invalid mastered filter", "查询参数 mastered 只能是 0 或 1"),
    ("Invalid session_type", "会话类型不合法"),
    ("Duplicate question id", "会话中存在重复题目"),
    ("questions must be a non-empty list", "题目列表不能为空"),
)


class _BadRequestError(ValueError):
    """Raised when incoming request parameters or payload fail validation."""


_repo = QuizRepository()
_repo.init_db()


def init_app(state_json: str = "") -> str:
    """Initialize repository from serialized JSON state and return canonical JSON."""
    _repo.init_db()
    _repo.load_state(state_json or "")
    return _repo.export_state()


def warm_modules() -> bool:
    """Pre-import heavier quiz generator modules in background after boot."""
    import backend.generator  # noqa: F401
    return True


def export_backup_json() -> str:
    """Return formatted JSON string for user backup download."""
    return json.dumps(
        json.loads(_repo.export_state()),
        ensure_ascii=False,
        indent=2,
    )


def import_backup_json(raw_json: str) -> str:
    """Validate and atomically load user backup JSON into active repository."""
    if not isinstance(raw_json, str) or raw_json.strip() == "":
        raise ValueError("备份文件内容为空")
    candidate = QuizRepository()
    candidate.init_db()
    candidate.load_state(raw_json)
    normalized = candidate.export_state()
    _repo.load_state(normalized)
    return normalized


def _sanitize_question_for_client(question: dict) -> dict:
    sanitized: dict[str, Any] = {}
    for key in _CLIENT_QUESTION_FIELDS:
        if key not in question:
            continue
        value = question[key]
        if key == "options" and isinstance(value, list):
            sanitized[key] = list(value)
        elif key == "visual" and isinstance(value, dict):
            sanitized[key] = dict(value)
        else:
            sanitized[key] = value
    for key, value in question.items():
        if key in _HIDDEN_QUESTION_FIELDS or key in sanitized:
            continue
        sanitized[key] = value
    return sanitized


def _is_non_bool_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _require_fields(payload: dict[str, Any], fields: tuple[str, ...]) -> None:
    missing = [field for field in fields if field not in payload]
    if missing:
        raise _BadRequestError(f"缺少必填字段：{', '.join(missing)}")


def _require_non_empty_str(payload: dict[str, Any], field: str) -> str:
    value = payload.get(field)
    if not isinstance(value, str) or value.strip() == "":
        raise _BadRequestError(f"字段 {field} 必须是非空字符串")
    return value


def _require_str(payload: dict[str, Any], field: str) -> str:
    value = payload.get(field)
    if not isinstance(value, str):
        raise _BadRequestError(f"字段 {field} 必须是字符串")
    return value


def _require_positive_int(payload: dict[str, Any], field: str) -> int:
    value = payload.get(field)
    if not _is_non_bool_int(value) or value <= 0:
        raise _BadRequestError(f"字段 {field} 必须是正整数")
    if value > _MAX_INT:
        raise _BadRequestError(f"字段 {field} 超出允许的整数范围")
    return value


def _validate_grade(value: object, *, allow_none: bool = False) -> int | None:
    if value is None and allow_none:
        return None
    if not _is_non_bool_int(value) or not (1 <= value <= 6):
        raise _BadRequestError("年级参数必须是 1 到 6 的整数")
    return value


def _validate_subject(
    value: object, *, allow_all: bool, allow_none: bool = False
) -> str | None:
    if value is None and allow_none:
        return None
    allowed = _VALID_GENERATE_SUBJECTS if allow_all else SUBJECTS
    if not isinstance(value, str) or value not in allowed:
        raise _BadRequestError(f"不支持的学科参数：{value!r}")
    return value


def _validate_difficulty(value: object) -> str:
    if not isinstance(value, str) or value not in _VALID_GENERATE_DIFFICULTIES:
        raise _BadRequestError("难度参数必须是 basic、advanced 或 mixed")
    return value


def _validate_count(value: object) -> int:
    if not _is_non_bool_int(value) or not (1 <= value <= MAX_QUIZ_COUNT):
        raise _BadRequestError(f"题量参数必须是 1 到 {MAX_QUIZ_COUNT} 的整数")
    return value


def _validate_olympiad_ratio(value: object) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise _BadRequestError("奥数比例必须是 0.0 到 1.0 之间的数字")
    ratio = float(value)
    if not math.isfinite(ratio) or not (0.0 <= ratio <= 1.0):
        raise _BadRequestError("奥数比例必须是 0.0 到 1.0 之间的有限数字")
    return ratio


def _validate_limit(value: object) -> int:
    if not _is_non_bool_int(value) or value <= 0:
        raise _BadRequestError("重练题数 limit 必须是正整数")
    if value > _MAX_RETRY_LIMIT:
        raise _BadRequestError(f"重练题数 limit 不能超过 {_MAX_RETRY_LIMIT}")
    return value


def _validate_wrong_ids(value: object) -> list[int] | None:
    if value is None:
        return None
    if not isinstance(value, list) or len(value) == 0:
        raise _BadRequestError("wrong_ids 必须是非空整数列表")
    if len(value) > _MAX_WRONG_IDS_LEN:
        raise _BadRequestError(f"wrong_ids 一次最多包含 {_MAX_WRONG_IDS_LEN} 项")
    for wid in value:
        if not _is_non_bool_int(wid) or wid <= 0:
            raise _BadRequestError("wrong_ids 中的每一项都必须是正整数")
        if wid > _MAX_INT:
            raise _BadRequestError("wrong_ids 中的编号超出允许的整数范围")
    return value


def _parse_single_query_param(params: dict[str, list[str]], key: str) -> str | None:
    values = params.get(key)
    if not values:
        return None
    if len(values) > 1:
        raise _BadRequestError(f"查询参数 {key} 不能重复传递")
    raw = values[0].strip()
    return raw if raw != "" else None


def _parse_wrong_book_filters(query: str) -> tuple[int | None, str | None, int | None]:
    params = parse_qs(query, keep_blank_values=True)

    grade_raw = _parse_single_query_param(params, "grade")
    grade_val: int | None = None
    if grade_raw is not None:
        if not re.fullmatch(r"-?\d+", grade_raw):
            raise _BadRequestError("查询参数 grade 必须是 1 到 6 的整数")
        grade_val = int(grade_raw)
    grade = _validate_grade(grade_val, allow_none=True)

    subject_raw = _parse_single_query_param(params, "subject")
    subject = _validate_subject(subject_raw, allow_all=False, allow_none=True)

    mastered_raw = _parse_single_query_param(params, "mastered")
    mastered: int | None = None
    if mastered_raw is not None:
        if mastered_raw not in ("0", "1"):
            raise _BadRequestError("查询参数 mastered 只能是 0 或 1")
        mastered = int(mastered_raw)

    return grade, subject, mastered


def _translate_value_error(exc: ValueError) -> str:
    if isinstance(exc, _BadRequestError):
        return str(exc)
    msg = str(exc)
    if "Invalid count" in msg:
        match = re.search(r"between 1 and (\d+)", msg)
        max_count = match.group(1) if match else str(MAX_QUIZ_COUNT)
        return f"题量参数必须是 1 到 {max_count} 的整数"
    for pattern, translated in _VALUE_ERROR_TRANSLATIONS:
        if pattern in msg:
            return translated
    if any("\u4e00" <= ch <= "\u9fff" for ch in msg) and not re.match(r"^[A-Za-z]", msg):
        return msg
    return "请求参数不合法，请检查后重试"


def _post_quiz_generate(repo: QuizRepository, payload: dict[str, Any]) -> tuple[dict[str, Any], bool]:
    _require_fields(payload, ("grade", "subject", "difficulty", "count", "olympiad_ratio"))
    grade = _validate_grade(payload["grade"])
    subject = _validate_subject(payload["subject"], allow_all=True)
    difficulty = _validate_difficulty(payload["difficulty"])
    count = _validate_count(payload["count"])
    olympiad_ratio = _validate_olympiad_ratio(payload["olympiad_ratio"])
    assert grade is not None and subject is not None
    from backend.generator import generate_quiz

    questions = generate_quiz(
        grade=grade,
        subject=subject,
        difficulty=difficulty,
        count=count,
        olympiad_ratio=olympiad_ratio,
    )
    if not questions:
        raise _BadRequestError("未能生成可用题目，请调整条件后重试")

    session = repo.create_session(
        grade=grade,
        subject=subject,
        difficulty=difficulty,
        olympiad_ratio=olympiad_ratio,
        questions=questions,
        session_type="normal",
    )
    return (
        {
            "session_id": session["session_id"],
            "questions": [_sanitize_question_for_client(q) for q in questions],
        },
        True,
    )


def _handle_answer(repo: QuizRepository, payload: dict[str, Any], *, retry: bool) -> tuple[dict[str, Any], bool]:
    _require_fields(payload, ("session_id", "question_id", "user_answer"))
    session_id = _require_non_empty_str(payload, "session_id")
    question_id = _require_non_empty_str(payload, "question_id")
    user_answer = _require_str(payload, "user_answer")
    data = (
        repo.record_retry_answer(session_id, question_id, user_answer)
        if retry
        else repo.record_quiz_answer(session_id, question_id, user_answer)
    )
    return data, True


def _post_quiz_answer(repo: QuizRepository, payload: dict[str, Any]) -> tuple[dict[str, Any], bool]:
    return _handle_answer(repo, payload, retry=False)


def _post_quiz_finish(repo: QuizRepository, payload: dict[str, Any]) -> tuple[dict[str, Any], bool]:
    _require_fields(payload, ("session_id",))
    session_id = _require_non_empty_str(payload, "session_id")
    return repo.finish_session(session_id), True


def _post_wrong_book_retry(repo: QuizRepository, payload: dict[str, Any]) -> tuple[dict[str, Any], bool]:
    wrong_ids = _validate_wrong_ids(payload.get("wrong_ids"))
    grade = _validate_grade(payload.get("grade"), allow_none=True)
    subject = _validate_subject(payload.get("subject"), allow_all=False, allow_none=True)
    limit = _validate_limit(payload["limit"] if "limit" in payload else 10)

    result = repo.create_retry_session(
        wrong_ids=wrong_ids,
        grade=grade,
        subject=subject,
        limit=limit,
    )
    return (
        {
            "session_id": result["session_id"],
            "session_type": result["session_type"],
            "questions": [_sanitize_question_for_client(q) for q in result["questions"]],
        },
        True,
    )


def _post_wrong_book_answer(repo: QuizRepository, payload: dict[str, Any]) -> tuple[dict[str, Any], bool]:
    return _handle_answer(repo, payload, retry=True)


def _post_wrong_book_delete(repo: QuizRepository, payload: dict[str, Any]) -> tuple[dict[str, Any], bool]:
    _require_fields(payload, ("wrong_id",))
    wrong_id = _require_positive_int(payload, "wrong_id")
    deleted = repo.delete_wrong_question(wrong_id)
    return {"deleted": deleted}, bool(deleted)


def _post_paper_generate(repo: QuizRepository, payload: dict[str, Any]) -> tuple[dict[str, Any], bool]:
    from backend.paper import (
        build_paper_document,
        render_paper_html,
        validate_paper_document,
    )

    if "paper" in payload:
        raw_paper = payload["paper"]
        if not isinstance(raw_paper, dict):
            raise _BadRequestError("字段 paper 必须是试卷对象")
        paper = validate_paper_document(raw_paper)
    else:
        paper = build_paper_document(payload, repo=repo)

    preview_html = render_paper_html(paper)
    question_count = sum(len(section["questions"]) for section in paper["sections"])
    return (
        {
            "paper": paper,
            "preview_html": preview_html,
            "pdf_available": False,
            "question_count": question_count,
        },
        False,
    )


def _post_pinyin_annotate(_repo: QuizRepository, payload: dict[str, Any]) -> tuple[dict[str, Any], bool]:
    from backend.pinyin_annotator import annotate_question

    _require_fields(payload, ("items",))
    raw_items = payload.get("items")
    if not isinstance(raw_items, list) or len(raw_items) == 0:
        raise _BadRequestError("字段 items 必须是非空列表")
    if len(raw_items) > _MAX_PINYIN_ITEMS:
        raise _BadRequestError(f"单次注音请求最多包含 {_MAX_PINYIN_ITEMS} 道题目")
    results = [annotate_question(item) for item in raw_items]
    return {"results": results}, False


def _get_meta(repo: QuizRepository, _query: str) -> tuple[dict[str, Any], bool]:
    return repo.get_meta(), False


def _get_wrong_book(repo: QuizRepository, query: str) -> tuple[dict[str, Any], bool]:
    grade, subject, mastered = _parse_wrong_book_filters(query)
    items = repo.get_wrong_book(grade=grade, subject=subject, mastered=mastered)
    return {"items": items}, False


def _get_stats(repo: QuizRepository, _query: str) -> tuple[dict[str, Any], bool]:
    return repo.get_stats(), False


_GET_ROUTES: dict[str, Callable[[QuizRepository, str], tuple[dict[str, Any], bool]]] = {
    "/api/meta": _get_meta,
    "/api/wrong-book": _get_wrong_book,
    "/api/stats": _get_stats,
}

_POST_ROUTES: dict[str, Callable[[QuizRepository, dict[str, Any]], tuple[dict[str, Any], bool]]] = {
    "/api/quiz/generate": _post_quiz_generate,
    "/api/quiz/answer": _post_quiz_answer,
    "/api/quiz/finish": _post_quiz_finish,
    "/api/wrong-book/retry": _post_wrong_book_retry,
    "/api/wrong-book/answer": _post_wrong_book_answer,
    "/api/wrong-book/delete": _post_wrong_book_delete,
    "/api/paper/generate": _post_paper_generate,
    "/api/pinyin/annotate": _post_pinyin_annotate,
}


def handle_request(
    method: str,
    path: str,
    body_json: str = "",
    query_str: str = "",
) -> dict[str, Any]:
    """Dispatch an emulated HTTP API request against the in-memory repository."""
    upper_method = str(method).upper()
    clean_path = str(path).split("?", 1)[0]
    try:
        if upper_method == "GET":
            handler = _GET_ROUTES.get(clean_path)
            if handler is None:
                return {
                    "ok": False,
                    "status": 404,
                    "error": "接口不存在",
                    "state_dirty": False,
                    "state_json": None,
                }
            data, dirty = handler(_repo, query_str or "")
        elif upper_method == "POST":
            handler = _POST_ROUTES.get(clean_path)
            if handler is None:
                return {
                    "ok": False,
                    "status": 404,
                    "error": "接口不存在",
                    "state_dirty": False,
                    "state_json": None,
                }
            try:
                parsed = json.loads(body_json) if body_json else {}
            except json.JSONDecodeError as exc:
                raise _BadRequestError("请求体不是合法的 JSON 格式") from exc
            if not isinstance(parsed, dict):
                raise _BadRequestError("请求体必须是 JSON 对象")
            data, dirty = handler(_repo, parsed)
        else:
            return {
                "ok": False,
                "status": 405,
                "error": "不支持的请求方法",
                "state_dirty": False,
                "state_json": None,
            }

        return {
            "ok": True,
            "status": 200,
            "data": data,
            "error": None,
            "state_dirty": dirty,
            "state_json": _repo.export_state() if dirty else None,
        }
    except ValueError as exc:
        return {
            "ok": False,
            "status": 400,
            "data": None,
            "error": _translate_value_error(exc),
            "state_dirty": False,
            "state_json": None,
        }
    except Exception:
        return {
            "ok": False,
            "status": 500,
            "data": None,
            "error": "离线引擎处理请求失败，请稍后重试",
            "state_dirty": False,
            "state_json": None,
        }


def handle_request_json(
    method: str,
    path: str,
    body_json: str = "",
    query_str: str = "",
) -> str:
    """JSON-string convenience wrapper used by Pyodide Worker."""
    return json.dumps(handle_request(method, path, body_json, query_str), ensure_ascii=False)
