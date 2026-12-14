"""In-memory + JSON-serializable persistence repository mirroring backend.db."""

from __future__ import annotations

from copy import deepcopy
from datetime import datetime
import hashlib
import json
import math
from pathlib import Path
from typing import Any
import uuid

from backend.models import SUBJECTS, validate_question

SCHEMA_VERSION = 1
_MAX_RECENT_SESSIONS = 50
_MAX_ACTIVE_SESSIONS = 10
_MAX_DAILY_BUCKETS = 30

_OLYMPIAD_TOPICS: dict[int, list[str]] = {
    1: ["找规律填数", "排队问题", "移多补少"],
    2: ["图形等量代换", "倒推还原问题", "锯木头与敲钟间隔问题"],
    3: ["和差问题", "和倍与差倍问题", "植树问题", "周期余数问题"],
    4: ["鸡兔同笼", "盈亏问题", "等差数列", "容斥原理"],
    5: ["相遇与追及问题", "火车过桥与流水行船", "整除特征判断", "牛吃草基础问题"],
    6: ["工程问题", "浓度与利润率问题", "抽屉原理", "比例行程综合"],
}

BADGE_DEFINITIONS: tuple[dict, ...] = (
    {
        "badge_key": "first_step",
        "name": "初出茅庐",
        "description": "完成第 1 次常规刷题",
        "icon": "🌱",
    },
    {
        "badge_key": "star_10",
        "name": "小试牛刀",
        "description": "累计获得 10 颗星星",
        "icon": "⭐",
    },
    {
        "badge_key": "star_50",
        "name": "摘星达人",
        "description": "累计获得 50 颗星星",
        "icon": "🌟",
    },
    {
        "badge_key": "star_100",
        "name": "百星荣耀",
        "description": "累计获得 100 颗星星",
        "icon": "👑",
    },
    {
        "badge_key": "combo_5",
        "name": "五连绝世",
        "description": "单次常规练习连续答对 5 题",
        "icon": "🔥",
    },
    {
        "badge_key": "olympiad_hero",
        "name": "奥数小英雄",
        "description": "累计答对 5 道奥数题",
        "icon": "🧠",
    },
    {
        "badge_key": "all_rounder",
        "name": "全科小能手",
        "description": "五大学科均至少答对过 1 题",
        "icon": "🌈",
    },
    {
        "badge_key": "mistake_killer",
        "name": "错题克星",
        "description": "在错题本重练中消灭 3 道错题",
        "icon": "🛡️",
    },
)

_BADGE_MAP: dict[str, dict] = {b["badge_key"]: b for b in BADGE_DEFINITIONS}
_VALID_SESSION_TYPES: tuple[str, ...] = ("normal", "retry")
_VALID_NORMAL_DIFFICULTIES: tuple[str, ...] = ("basic", "advanced", "mixed")


def _is_valid_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _now_local() -> datetime:
    return datetime.now()


def _compute_duration_seconds(created_at: str | None, finished_at: str | None) -> int | None:
    """Compute non-negative elapsed seconds between two ISO timestamps."""
    if not created_at or not finished_at:
        return None
    try:
        start_dt = datetime.fromisoformat(created_at)
        end_dt = datetime.fromisoformat(finished_at)
    except ValueError:
        return None
    return max(0, int(round((end_dt - start_dt).total_seconds())))


def _compute_question_hash(question: dict) -> str:
    """Compute a stable SHA-256 fingerprint over subject, grade, prompt, and visual."""
    visual_json = json.dumps(
        question.get("visual"),
        sort_keys=True,
        ensure_ascii=False,
        separators=(",", ":"),
    )
    payload = "|".join(
        (
            str(question.get("subject", "")),
            str(question.get("grade", "")),
            str(question.get("prompt", "")),
            visual_json,
        )
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _empty_state() -> dict[str, Any]:
    return {
        "schema_version": SCHEMA_VERSION,
        "next_wrong_id": 1,
        "wrong_questions": [],
        "active_sessions": {},
        "recent_sessions": [],
        "badges": {b["badge_key"]: None for b in BADGE_DEFINITIONS},
        "summary": {
            "normal_total_stars": 0,
            "retry_total_stars": 0,
            "normal_finished_count": 0,
            "max_streak_ever": 0,
            "olympiad_correct_count": 0,
            "subjects_correct": [],
            "subject_stats": {
                subj: {"total": 0, "correct": 0}
                for subj in SUBJECTS
            },
            "daily_normal": {},
        },
    }


class QuizRepository:
    """JSON-serializable persistence layer compatible with backend.db.QuizRepository."""

    def __init__(self, db_path: str | Path | None = ":memory:") -> None:
        self._db_path = db_path
        self._state: dict[str, Any] = _empty_state()

    def close(self) -> None:
        """No-op for interface compatibility with backend.db.QuizRepository."""
        return None

    def init_db(self) -> None:
        """Ensure in-memory state contains all default schema fields."""
        if not isinstance(self._state, dict):
            self._state = _empty_state()
        for b in BADGE_DEFINITIONS:
            self._state["badges"].setdefault(b["badge_key"], None)
        for subj in SUBJECTS:
            self._state["summary"]["subject_stats"].setdefault(subj, {"total": 0, "correct": 0})

    def export_state(self) -> str:
        """Serialize current repository state to compact UTF-8 JSON."""
        return json.dumps(self._state, ensure_ascii=False, separators=(",", ":"))

    def load_state(self, raw_state: str | dict[str, Any]) -> None:
        """Validate and load a serialized state snapshot atomically."""
        if isinstance(raw_state, str):
            text = raw_state.strip()
            if not text:
                self._state = _empty_state()
                return
            try:
                parsed = json.loads(text)
            except json.JSONDecodeError as exc:
                raise ValueError("备份数据不是合法的 JSON 格式") from exc
        elif isinstance(raw_state, dict):
            parsed = deepcopy(raw_state)
        else:
            raise ValueError("备份数据必须是 JSON 对象")

        if not isinstance(parsed, dict) or parsed.get("schema_version") != SCHEMA_VERSION:
            raise ValueError("不支持的备份版本或缺少 schema_version 字段")
        if not isinstance(parsed.get("wrong_questions"), list):
            raise ValueError("备份数据缺少合法的 wrong_questions 列表")
        if not isinstance(parsed.get("recent_sessions"), list):
            raise ValueError("备份数据缺少合法的 recent_sessions 列表")
        if not isinstance(parsed.get("badges"), dict):
            raise ValueError("备份数据缺少合法的 badges 对象")
        if not isinstance(parsed.get("summary"), dict):
            raise ValueError("备份数据缺少合法的 summary 对象")
        active = parsed.get("active_sessions", {})
        if not isinstance(active, dict):
            raise ValueError("备份数据中的 active_sessions 格式不合法")

        normalized = _empty_state()
        normalized["next_wrong_id"] = max(1, int(parsed.get("next_wrong_id", 1)))
        normalized["wrong_questions"] = deepcopy(parsed["wrong_questions"])
        normalized["active_sessions"] = deepcopy(active)
        normalized["recent_sessions"] = deepcopy(parsed["recent_sessions"])[:_MAX_RECENT_SESSIONS]

        for b in BADGE_DEFINITIONS:
            key = b["badge_key"]
            val = parsed["badges"].get(key)
            normalized["badges"][key] = val if isinstance(val, str) and val else None

        src_sum = parsed["summary"]
        dst_sum = normalized["summary"]
        for int_key in (
            "normal_total_stars",
            "retry_total_stars",
            "normal_finished_count",
            "max_streak_ever",
            "olympiad_correct_count",
        ):
            dst_sum[int_key] = max(0, int(src_sum.get(int_key, 0)))

        raw_subs = src_sum.get("subjects_correct", [])
        if isinstance(raw_subs, list):
            dst_sum["subjects_correct"] = [s for s in raw_subs if s in SUBJECTS]

        raw_subj_stats = src_sum.get("subject_stats", {})
        if isinstance(raw_subj_stats, dict):
            for subj in SUBJECTS:
                entry = raw_subj_stats.get(subj)
                if isinstance(entry, dict):
                    dst_sum["subject_stats"][subj] = {
                        "total": max(0, int(entry.get("total", 0))),
                        "correct": max(0, int(entry.get("correct", 0))),
                    }

        raw_daily = src_sum.get("daily_normal", {})
        if isinstance(raw_daily, dict):
            cleaned_daily: dict[str, list[int]] = {}
            for day_key in sorted(raw_daily.keys())[-_MAX_DAILY_BUCKETS:]:
                counts = raw_daily[day_key]
                if isinstance(day_key, str) and isinstance(counts, list) and len(counts) == 2:
                    cleaned_daily[day_key] = [max(0, int(counts[0])), max(0, int(counts[1]))]
            dst_sum["daily_normal"] = cleaned_daily

        self._state = normalized

    def create_session(
        self,
        grade: int,
        subject: str,
        difficulty: str,
        olympiad_ratio: float,
        questions: list[dict],
        session_type: str = "normal",
    ) -> dict:
        """Create a normal or retry practice session."""
        if session_type not in _VALID_SESSION_TYPES:
            raise ValueError(f"Invalid session_type: {session_type!r}")
        if not isinstance(questions, list) or len(questions) == 0:
            raise ValueError("questions must be a non-empty list")
        if not _is_valid_int(grade):
            raise ValueError(f"Invalid grade: {grade!r}")
        if session_type == "normal" and not (1 <= grade <= 6):
            raise ValueError(f"Invalid grade for normal session: {grade!r}")
        if session_type == "retry" and not (0 <= grade <= 6):
            raise ValueError(f"Invalid grade for retry session: {grade!r}")
        if not isinstance(subject, str) or subject.strip() == "":
            raise ValueError(f"Invalid subject: {subject!r}")
        if subject != "all" and subject not in SUBJECTS:
            raise ValueError(f"Invalid subject for {session_type} session: {subject!r}")
        if not isinstance(difficulty, str) or difficulty.strip() == "":
            raise ValueError(f"Invalid difficulty: {difficulty!r}")
        if session_type == "normal" and difficulty not in _VALID_NORMAL_DIFFICULTIES:
            raise ValueError(f"Invalid difficulty for normal session: {difficulty!r}")
        if session_type == "retry" and difficulty not in (*_VALID_NORMAL_DIFFICULTIES, "retry"):
            raise ValueError(f"Invalid difficulty for retry session: {difficulty!r}")
        if isinstance(olympiad_ratio, bool) or not isinstance(olympiad_ratio, (int, float)):
            raise ValueError(f"Invalid olympiad_ratio: {olympiad_ratio!r}")
        ratio = float(olympiad_ratio)
        if not math.isfinite(ratio) or not (0.0 <= ratio <= 1.0):
            raise ValueError(f"Invalid olympiad_ratio: {olympiad_ratio!r}")

        seen_qids: set[str] = set()
        for q in questions:
            validate_question(q)
            qid = q["id"]
            if qid in seen_qids:
                raise ValueError(f"Duplicate question id in session: {qid!r}")
            seen_qids.add(qid)

        session_id = uuid.uuid4().hex
        now_str = _now_local().isoformat()
        session_obj = {
            "id": session_id,
            "session_type": session_type,
            "grade": grade,
            "subject": str(subject),
            "difficulty": str(difficulty),
            "olympiad_ratio": ratio,
            "total_count": len(questions),
            "answered_count": 0,
            "correct_count": 0,
            "stars_earned": 0,
            "streak": 0,
            "max_streak": 0,
            "created_at": now_str,
            "finished_at": None,
            "questions": deepcopy(questions),
            "answered_qids": [],
        }

        active = self._state["active_sessions"]
        active[session_id] = session_obj
        self._prune_active_sessions()

        if session_type == "normal":
            self._upsert_recent_session(session_obj)

        return {
            "session_id": session_id,
            "session_type": session_type,
            "total_count": len(questions),
        }

    def record_quiz_answer(self, session_id: str, question_id: str, user_answer: str) -> dict:
        """Grade and persist an answer for a normal practice session."""
        if not isinstance(user_answer, str):
            raise ValueError("user_answer must be a string")

        now_dt = _now_local()
        now_str = now_dt.isoformat()
        session_obj, question = self._load_pending_question(
            session_id, question_id, expected_type="normal"
        )
        from backend.grader import grade_answer

        is_correct = grade_answer(question, user_answer)

        if is_correct:
            base_stars = 2 if question.get("difficulty") == "olympiad" else 1
            new_streak = int(session_obj["streak"]) + 1
            bonus_stars = 1 if new_streak % 3 == 0 else 0
            stars_earned = base_stars + bonus_stars
            session_obj["correct_count"] += 1
            session_obj["stars_earned"] += stars_earned
            session_obj["max_streak"] = max(int(session_obj["max_streak"]), new_streak)
        else:
            base_stars = 0
            bonus_stars = 0
            stars_earned = 0
            new_streak = 0
            self._upsert_wrong_question(question, now_str)

        session_obj["streak"] = new_streak
        session_obj["answered_count"] += 1
        session_obj["answered_qids"].append(question_id)

        summary = self._state["summary"]
        summary["normal_total_stars"] += stars_earned
        summary["max_streak_ever"] = max(summary["max_streak_ever"], int(session_obj["max_streak"]))

        subj = str(question["subject"])
        if subj in summary["subject_stats"]:
            summary["subject_stats"][subj]["total"] += 1
            if is_correct:
                summary["subject_stats"][subj]["correct"] += 1
        if is_correct and subj in SUBJECTS and subj not in summary["subjects_correct"]:
            summary["subjects_correct"].append(subj)
        if is_correct and question.get("difficulty") == "olympiad":
            summary["olympiad_correct_count"] += 1

        day_key = now_dt.date().isoformat()
        day_bucket = summary["daily_normal"].setdefault(day_key, [0, 0])
        day_bucket[0] += 1
        if is_correct:
            day_bucket[1] += 1
        self._prune_daily_buckets()
        self._upsert_recent_session(session_obj)

        new_badges = self._check_and_unlock_badges(now_str)
        total_stars = self._get_total_stars()

        return {
            "is_correct": is_correct,
            "correct_answer": question["answer"],
            "explanation": question["explanation"],
            "base_stars": base_stars,
            "bonus_stars": bonus_stars,
            "stars_earned": stars_earned,
            "streak": new_streak,
            "new_badges": new_badges,
            "total_stars": total_stars,
        }

    def finish_session(self, session_id: str) -> dict:
        """Mark a session as finished (idempotent), prune active payload, and return summary."""
        if not isinstance(session_id, str) or session_id.strip() == "":
            raise ValueError("session_id must be a non-empty string")

        session_obj = self._find_session(session_id)
        if session_obj is None:
            raise ValueError(f"Session not found: {session_id!r}")

        now_str = _now_local().isoformat()
        already_finished = session_obj.get("finished_at") is not None
        if not already_finished:
            session_obj["finished_at"] = now_str
            session_obj.pop("questions", None)
            session_obj.pop("answered_qids", None)
            if session_obj["session_type"] == "normal":
                self._state["summary"]["normal_finished_count"] += 1
                self._upsert_recent_session(session_obj)
            new_badges = self._check_and_unlock_badges(now_str)
        else:
            new_badges = []

        total_count = int(session_obj["total_count"])
        answered_count = int(session_obj["answered_count"])
        correct_count = int(session_obj["correct_count"])
        accuracy = round(correct_count / answered_count, 4) if answered_count > 0 else 0.0
        duration_seconds = _compute_duration_seconds(
            session_obj.get("created_at"), session_obj.get("finished_at")
        )

        # Keep finished retry sessions only out of active list
        if session_obj["session_type"] == "retry":
            self._state["active_sessions"].pop(session_id, None)

        return {
            "session_id": session_id,
            "session_type": session_obj["session_type"],
            "total_count": total_count,
            "answered_count": answered_count,
            "correct_count": correct_count,
            "accuracy": accuracy,
            "stars_earned": int(session_obj["stars_earned"]),
            "max_streak": int(session_obj["max_streak"]),
            "duration_seconds": duration_seconds,
            "new_badges": new_badges,
            "total_stars": self._get_total_stars(),
        }

    def get_wrong_book(
        self,
        grade: int | None = None,
        subject: str | None = None,
        mastered: int | None = None,
    ) -> list[dict]:
        """List wrong questions filtered by optional grade, subject, and mastered flag."""
        if grade is not None and (not _is_valid_int(grade) or not (1 <= grade <= 6)):
            raise ValueError(f"Invalid grade filter: {grade!r}")
        if subject is not None and subject not in SUBJECTS:
            raise ValueError(f"Invalid subject filter: {subject!r}")
        if mastered is not None and (not _is_valid_int(mastered) or mastered not in (0, 1)):
            raise ValueError(f"Invalid mastered filter: {mastered!r}")

        items: list[dict] = []
        for entry in self._state["wrong_questions"]:
            if grade is not None and int(entry["grade"]) != grade:
                continue
            if subject is not None and entry["subject"] != subject:
                continue
            if mastered is not None and int(entry["mastered"]) != mastered:
                continue
            items.append(
                {
                    "id": int(entry["id"]),
                    "grade": int(entry["grade"]),
                    "subject": entry["subject"],
                    "category": entry["category"],
                    "difficulty": entry["difficulty"],
                    "wrong_count": int(entry["wrong_count"]),
                    "consecutive_correct": int(entry["consecutive_correct"]),
                    "mastered": int(entry["mastered"]),
                    "last_wrong_at": entry["last_wrong_at"],
                    "question": deepcopy(entry["question"]),
                }
            )

        items.sort(
            key=lambda row: (-int(row["mastered"]), row["last_wrong_at"], int(row["id"])),
            reverse=True,
        )
        return items

    def create_retry_session(
        self,
        wrong_ids: list[int] | None = None,
        grade: int | None = None,
        subject: str | None = None,
        limit: int = 10,
    ) -> dict:
        """Create a retry practice session from unmastered wrong questions."""
        if not _is_valid_int(limit) or limit <= 0:
            raise ValueError(f"Invalid limit: {limit!r}")
        if grade is not None and (not _is_valid_int(grade) or not (1 <= grade <= 6)):
            raise ValueError(f"Invalid grade: {grade!r}")
        if subject is not None and subject not in SUBJECTS:
            raise ValueError(f"Invalid subject: {subject!r}")

        allowed_ids: set[int] | None = None
        if wrong_ids is not None:
            if not isinstance(wrong_ids, list) or len(wrong_ids) == 0:
                raise ValueError("wrong_ids must be a non-empty list when provided")
            allowed_ids = set()
            for wid in wrong_ids:
                if not _is_valid_int(wid) or wid <= 0:
                    raise ValueError(f"Invalid wrong_id: {wid!r}")
                allowed_ids.add(wid)

        candidates = [
            entry
            for entry in self._state["wrong_questions"]
            if int(entry["mastered"]) == 0
            and (allowed_ids is None or int(entry["id"]) in allowed_ids)
            and (grade is None or int(entry["grade"]) == grade)
            and (subject is None or entry["subject"] == subject)
        ]
        candidates.sort(
            key=lambda row: (row["last_wrong_at"], int(row["id"])),
            reverse=True,
        )
        selected = candidates[:limit]
        if not selected:
            raise ValueError("No unmastered wrong questions found for retry")

        questions: list[dict] = []
        seen_qids: set[str] = set()
        for entry in selected:
            q = deepcopy(entry["question"])
            q.pop("wrong_id", None)
            qid = str(q.get("id") or f"retry-{entry['id']}")
            while qid in seen_qids:
                qid = f"{qid}-r{entry['id']}"
            seen_qids.add(qid)
            q["id"] = qid
            questions.append(q)

        grades_in_rows = {int(r["grade"]) for r in selected}
        subjects_in_rows = {str(r["subject"]) for r in selected}
        sess_grade = next(iter(grades_in_rows)) if len(grades_in_rows) == 1 else 0
        sess_subject = next(iter(subjects_in_rows)) if len(subjects_in_rows) == 1 else "all"

        created = self.create_session(
            grade=sess_grade,
            subject=sess_subject,
            difficulty="retry",
            olympiad_ratio=0.0,
            questions=questions,
            session_type="retry",
        )
        return {
            "session_id": created["session_id"],
            "session_type": "retry",
            "questions": questions,
        }

    def record_retry_answer(self, session_id: str, question_id: str, user_answer: str) -> dict:
        """Grade and persist an answer for a wrong-book retry session."""
        if not isinstance(user_answer, str):
            raise ValueError("user_answer must be a string")

        now_str = _now_local().isoformat()
        session_obj, question = self._load_pending_question(
            session_id, question_id, expected_type="retry"
        )
        from backend.grader import grade_answer

        is_correct = grade_answer(question, user_answer)
        clean_q = deepcopy(question)
        clean_q.pop("wrong_id", None)
        q_hash = _compute_question_hash(clean_q)

        matched = next(
            (w for w in self._state["wrong_questions"] if w.get("question_hash") == q_hash),
            None,
        )

        if is_correct:
            stars_earned = 1
            mastered = True
            if matched is not None:
                matched["consecutive_correct"] = int(matched["consecutive_correct"]) + 1
                matched["mastered"] = 1
            session_obj["correct_count"] += 1
            session_obj["stars_earned"] += 1
            self._state["summary"]["retry_total_stars"] += 1
        else:
            stars_earned = 0
            mastered = False
            if matched is not None:
                matched["mastered"] = 0
                matched["consecutive_correct"] = 0
                matched["wrong_count"] = int(matched["wrong_count"]) + 1
                matched["last_wrong_at"] = now_str
            else:
                self._upsert_wrong_question(clean_q, now_str)

        session_obj["answered_count"] += 1
        session_obj["answered_qids"].append(question_id)

        new_badges = self._check_and_unlock_badges(now_str)
        return {
            "is_correct": is_correct,
            "correct_answer": question["answer"],
            "explanation": question["explanation"],
            "mastered": mastered,
            "stars_earned": stars_earned,
            "new_badges": new_badges,
            "total_stars": self._get_total_stars(),
        }

    def delete_wrong_question(self, wrong_id: int) -> bool:
        """Delete a wrong question entry by ID; return True if deleted."""
        if not _is_valid_int(wrong_id):
            raise ValueError(f"Invalid wrong_id: {wrong_id!r}")
        if wrong_id <= 0:
            return False

        items = self._state["wrong_questions"]
        for idx, entry in enumerate(items):
            if int(entry["id"]) == wrong_id:
                del items[idx]
                return True
        return False

    def get_meta(self) -> dict:
        """Return static curriculum metadata plus total stars and today's overview."""
        today_key = _now_local().date().isoformat()
        day_counts = self._state["summary"]["daily_normal"].get(today_key, [0, 0])
        unmastered_cnt = sum(
            1 for w in self._state["wrong_questions"] if int(w["mastered"]) == 0
        )

        return {
            "grades": [1, 2, 3, 4, 5, 6],
            "subjects": list(SUBJECTS),
            "olympiad_topics": {g: list(topics) for g, topics in _OLYMPIAD_TOPICS.items()},
            "total_stars": self._get_total_stars(),
            "today_count": int(day_counts[0]),
            "today_correct": int(day_counts[1]),
            "unmastered_wrong_count": unmastered_cnt,
        }

    def get_stats(self) -> dict:
        """Return normal-practice stats, wrong-book counts, total stars, and all 8 badges."""
        summary = self._state["summary"]
        subject_stats: dict[str, dict[str, int | float]] = {}
        total_questions = 0
        total_correct = 0

        for subj in SUBJECTS:
            raw = summary["subject_stats"].get(subj, {"total": 0, "correct": 0})
            tot = int(raw["total"])
            cor = int(raw["correct"])
            total_questions += tot
            total_correct += cor
            subject_stats[subj] = {
                "total": tot,
                "correct": cor,
                "accuracy": round(cor / tot, 4) if tot > 0 else 0.0,
            }

        accuracy = round(total_correct / total_questions, 4) if total_questions > 0 else 0.0
        mastered_cnt = sum(
            1 for w in self._state["wrong_questions"] if int(w["mastered"]) == 1
        )
        unmastered_cnt = sum(
            1 for w in self._state["wrong_questions"] if int(w["mastered"]) == 0
        )

        recent_sessions = []
        for s in self._state["recent_sessions"][:10]:
            ans_cnt = int(s["answered_count"])
            cor_cnt = int(s["correct_count"])
            recent_sessions.append(
                {
                    "session_id": s["session_id"],
                    "session_type": "normal",
                    "grade": int(s["grade"]),
                    "subject": s["subject"],
                    "difficulty": s["difficulty"],
                    "olympiad_ratio": float(s["olympiad_ratio"]),
                    "total_count": int(s["total_count"]),
                    "answered_count": ans_cnt,
                    "correct_count": cor_cnt,
                    "accuracy": round(cor_cnt / ans_cnt, 4) if ans_cnt > 0 else 0.0,
                    "stars_earned": int(s["stars_earned"]),
                    "max_streak": int(s["max_streak"]),
                    "duration_seconds": _compute_duration_seconds(
                        s.get("created_at"), s.get("finished_at")
                    ),
                    "created_at": s["created_at"],
                    "finished_at": s.get("finished_at"),
                }
            )

        badges = [
            {
                "badge_key": b["badge_key"],
                "name": b["name"],
                "description": b["description"],
                "icon": b["icon"],
                "unlocked": self._state["badges"].get(b["badge_key"]) is not None,
                "unlocked_at": self._state["badges"].get(b["badge_key"]),
            }
            for b in BADGE_DEFINITIONS
        ]

        return {
            "total_questions": total_questions,
            "total_correct": total_correct,
            "accuracy": accuracy,
            "subject_stats": subject_stats,
            "recent_sessions": recent_sessions,
            "total_stars": self._get_total_stars(),
            "mastered_wrong_count": mastered_cnt,
            "unmastered_wrong_count": unmastered_cnt,
            "badges": badges,
        }

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    def _find_session(self, session_id: str) -> dict[str, Any] | None:
        active = self._state["active_sessions"].get(session_id)
        if active is not None:
            return active
        for rec in self._state["recent_sessions"]:
            if rec.get("session_id") == session_id:
                return {
                    "id": rec["session_id"],
                    "session_type": "normal",
                    **rec,
                }
        return None

    def _load_pending_question(
        self, session_id: str, question_id: str, *, expected_type: str
    ) -> tuple[dict[str, Any], dict]:
        if not isinstance(session_id, str) or session_id.strip() == "":
            raise ValueError("session_id must be a non-empty string")
        if not isinstance(question_id, str) or question_id.strip() == "":
            raise ValueError("question_id must be a non-empty string")

        session_obj = self._state["active_sessions"].get(session_id)
        if session_obj is None:
            for rec in self._state["recent_sessions"]:
                if rec.get("session_id") == session_id:
                    if rec.get("finished_at") is not None:
                        raise ValueError("会话已结束，不能继续作答")
                    break
            raise ValueError(f"Session not found: {session_id!r}")
        if session_obj["session_type"] != expected_type:
            raise ValueError(
                f"Session {session_id!r} has type {session_obj['session_type']!r}, expected {expected_type!r}"
            )
        if session_obj.get("finished_at") is not None:
            raise ValueError("会话已结束，不能继续作答")

        target_question = next(
            (q for q in session_obj.get("questions", []) if q.get("id") == question_id),
            None,
        )
        if target_question is None:
            raise ValueError(f"Question {question_id!r} not found in session {session_id!r}")
        if question_id in session_obj.get("answered_qids", []):
            raise ValueError(f"Question {question_id!r} already answered in session {session_id!r}")
        return session_obj, target_question

    def _upsert_wrong_question(self, question: dict, now_str: str) -> None:
        q_hash = _compute_question_hash(question)
        for entry in self._state["wrong_questions"]:
            if entry.get("question_hash") == q_hash:
                entry["grade"] = int(question["grade"])
                entry["subject"] = str(question["subject"])
                entry["category"] = str(question["category"])
                entry["difficulty"] = str(question["difficulty"])
                entry["question"] = deepcopy(question)
                entry["wrong_count"] = int(entry["wrong_count"]) + 1
                entry["consecutive_correct"] = 0
                entry["mastered"] = 0
                entry["last_wrong_at"] = now_str
                return

        wid = int(self._state["next_wrong_id"])
        self._state["next_wrong_id"] = wid + 1
        self._state["wrong_questions"].append(
            {
                "id": wid,
                "question_hash": q_hash,
                "grade": int(question["grade"]),
                "subject": str(question["subject"]),
                "category": str(question["category"]),
                "difficulty": str(question["difficulty"]),
                "question": deepcopy(question),
                "wrong_count": 1,
                "consecutive_correct": 0,
                "mastered": 0,
                "last_wrong_at": now_str,
            }
        )

    def _upsert_recent_session(self, session_obj: dict[str, Any]) -> None:
        summary_entry = {
            "session_id": session_obj["id"],
            "session_type": "normal",
            "grade": int(session_obj["grade"]),
            "subject": session_obj["subject"],
            "difficulty": session_obj["difficulty"],
            "olympiad_ratio": float(session_obj["olympiad_ratio"]),
            "total_count": int(session_obj["total_count"]),
            "answered_count": int(session_obj["answered_count"]),
            "correct_count": int(session_obj["correct_count"]),
            "stars_earned": int(session_obj["stars_earned"]),
            "max_streak": int(session_obj["max_streak"]),
            "created_at": session_obj["created_at"],
            "finished_at": session_obj.get("finished_at"),
        }
        recent = self._state["recent_sessions"]
        for idx, existing in enumerate(recent):
            if existing.get("session_id") == summary_entry["session_id"]:
                recent[idx] = summary_entry
                return
        recent.insert(0, summary_entry)
        if len(recent) > _MAX_RECENT_SESSIONS:
            del recent[_MAX_RECENT_SESSIONS:]

    def _prune_active_sessions(self) -> None:
        active = self._state["active_sessions"]
        if len(active) <= _MAX_ACTIVE_SESSIONS:
            return
        ordered = sorted(
            active.items(),
            key=lambda kv: kv[1].get("created_at", ""),
        )
        excess = len(active) - _MAX_ACTIVE_SESSIONS
        for sid, _ in ordered[:excess]:
            active.pop(sid, None)

    def _prune_daily_buckets(self) -> None:
        daily = self._state["summary"]["daily_normal"]
        if len(daily) <= _MAX_DAILY_BUCKETS:
            return
        for old_key in sorted(daily.keys())[:-_MAX_DAILY_BUCKETS]:
            daily.pop(old_key, None)

    def _get_total_stars(self) -> int:
        summary = self._state["summary"]
        return int(summary["normal_total_stars"]) + int(summary["retry_total_stars"])

    def _check_and_unlock_badges(self, now_str: str) -> list[dict]:
        badges = self._state["badges"]
        locked = {k for k, unlocked_at in badges.items() if unlocked_at is None}
        if not locked:
            return []

        summary = self._state["summary"]
        to_unlock: set[str] = set()

        if "first_step" in locked and int(summary["normal_finished_count"]) >= 1:
            to_unlock.add("first_step")

        total_stars = self._get_total_stars()
        for key, threshold in (("star_10", 10), ("star_50", 50), ("star_100", 100)):
            if key in locked and total_stars >= threshold:
                to_unlock.add(key)

        if "combo_5" in locked and int(summary["max_streak_ever"]) >= 5:
            to_unlock.add("combo_5")

        if "olympiad_hero" in locked and int(summary["olympiad_correct_count"]) >= 5:
            to_unlock.add("olympiad_hero")

        if "all_rounder" in locked and len(set(summary["subjects_correct"])) >= len(SUBJECTS):
            to_unlock.add("all_rounder")

        if "mistake_killer" in locked:
            mastered_cnt = sum(
                1 for w in self._state["wrong_questions"] if int(w["mastered"]) == 1
            )
            if mastered_cnt >= 3:
                to_unlock.add("mistake_killer")

        new_badges: list[dict] = []
        for badge_def in BADGE_DEFINITIONS:
            key = badge_def["badge_key"]
            if key in to_unlock and badges.get(key) is None:
                badges[key] = now_str
                new_badges.append({**badge_def, "unlocked_at": now_str})
        return new_badges
