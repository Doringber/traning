from __future__ import annotations

import json
import sqlite3
import threading
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

from .config import get_settings

_LOCK = threading.Lock()


def utcnow() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_id() -> str:
    return uuid.uuid4().hex


def _connect() -> sqlite3.Connection:
    settings = get_settings()
    Path(settings.db_path).parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(settings.db_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


@contextmanager
def db() -> Iterator[sqlite3.Connection]:
    with _LOCK:
        conn = _connect()
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()


SCHEMA = """
CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    mode TEXT NOT NULL,
    title TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    ended_at TEXT,
    context_json TEXT NOT NULL DEFAULT '{}',
    scores_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL,
    meta_json TEXT NOT NULL DEFAULT '{}',
    FOREIGN KEY(session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS metric_samples (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    t_ms INTEGER NOT NULL,
    payload_json TEXT NOT NULL,
    FOREIGN KEY(session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    FOREIGN KEY(session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id, created_at);
CREATE INDEX IF NOT EXISTS idx_metrics_session ON metric_samples(session_id, t_ms);
"""


def init_db() -> None:
    with db() as conn:
        conn.executescript(SCHEMA)


def row_to_dict(row: sqlite3.Row | None) -> dict[str, Any] | None:
    if row is None:
        return None
    data = dict(row)
    for key in ("context_json", "scores_json", "meta_json", "payload_json"):
        if key in data and isinstance(data[key], str):
            try:
                data[key.replace("_json", "")] = json.loads(data[key] or "{}")
            except json.JSONDecodeError:
                data[key.replace("_json", "")] = {}
            del data[key]
    return data


def create_session(mode: str, title: str, context: dict[str, Any]) -> dict[str, Any]:
    sid = new_id()
    with db() as conn:
        conn.execute(
            "INSERT INTO sessions (id, mode, title, status, created_at, context_json) VALUES (?,?,?,?,?,?)",
            (sid, mode, title, "active", utcnow(), json.dumps(context)),
        )
    return get_session(sid)  # type: ignore[return-value]


def get_session(session_id: str) -> dict[str, Any] | None:
    with db() as conn:
        row = conn.execute("SELECT * FROM sessions WHERE id=?", (session_id,)).fetchone()
        session = row_to_dict(row)
        if not session:
            return None
        messages = [
            row_to_dict(r)
            for r in conn.execute(
                "SELECT * FROM messages WHERE session_id=? ORDER BY created_at ASC",
                (session_id,),
            ).fetchall()
        ]
        session["messages"] = messages
        report_row = conn.execute(
            "SELECT * FROM reports WHERE session_id=?", (session_id,)
        ).fetchone()
        session["report"] = row_to_dict(report_row)
        return session


def list_sessions(limit: int = 50) -> list[dict[str, Any]]:
    with db() as conn:
        rows = conn.execute(
            "SELECT * FROM sessions ORDER BY created_at DESC LIMIT ?", (limit,)
        ).fetchall()
        out = []
        for row in rows:
            item = row_to_dict(row)
            if item:
                report = conn.execute(
                    "SELECT payload_json FROM reports WHERE session_id=?", (item["id"],)
                ).fetchone()
                if report:
                    try:
                        payload = json.loads(report["payload_json"])
                        item["overall_score"] = payload.get("overall_score")
                    except json.JSONDecodeError:
                        item["overall_score"] = None
                out.append(item)
        return out


def add_message(session_id: str, role: str, content: str, meta: dict[str, Any] | None = None) -> dict[str, Any]:
    mid = new_id()
    created = utcnow()
    with db() as conn:
        conn.execute(
            "INSERT INTO messages (id, session_id, role, content, created_at, meta_json) VALUES (?,?,?,?,?,?)",
            (mid, session_id, role, content, created, json.dumps(meta or {})),
        )
    return {"id": mid, "session_id": session_id, "role": role, "content": content, "created_at": created, "meta": meta or {}}


def add_metrics(session_id: str, t_ms: int, payload: dict[str, Any]) -> None:
    with db() as conn:
        conn.execute(
            "INSERT INTO metric_samples (id, session_id, t_ms, payload_json) VALUES (?,?,?,?)",
            (new_id(), session_id, t_ms, json.dumps(payload)),
        )


def list_metrics(session_id: str) -> list[dict[str, Any]]:
    with db() as conn:
        rows = conn.execute(
            "SELECT t_ms, payload_json FROM metric_samples WHERE session_id=? ORDER BY t_ms ASC",
            (session_id,),
        ).fetchall()
    samples = []
    for row in rows:
        try:
            payload = json.loads(row["payload_json"])
        except json.JSONDecodeError:
            payload = {}
        samples.append({"t_ms": row["t_ms"], **payload})
    return samples


def save_report(session_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    rid = new_id()
    created = utcnow()
    with db() as conn:
        conn.execute(
            """INSERT INTO reports (id, session_id, created_at, payload_json)
               VALUES (?,?,?,?)
               ON CONFLICT(session_id) DO UPDATE SET payload_json=excluded.payload_json, created_at=excluded.created_at""",
            (rid, session_id, created, json.dumps(payload)),
        )
        conn.execute(
            "UPDATE sessions SET status=?, ended_at=?, scores_json=? WHERE id=?",
            ("completed", created, json.dumps({
                "overall": payload.get("overall_score"),
                "content": payload.get("content", {}).get("score"),
                "voice": payload.get("voice", {}).get("score"),
                "presence": payload.get("presence", {}).get("score"),
            }), session_id),
        )
    return {"id": rid, "session_id": session_id, "created_at": created, "payload": payload}


def get_report(session_id: str) -> dict[str, Any] | None:
    with db() as conn:
        row = conn.execute("SELECT * FROM reports WHERE session_id=?", (session_id,)).fetchone()
    data = row_to_dict(row)
    if not data:
        return None
    return data.get("payload") or data
