from __future__ import annotations

from fastapi import APIRouter, HTTPException

from .. import db
from ..schemas import CreateSessionRequest, MetricsSampleRequest, TurnRequest
from ..services.brain import Brain
from ..services.context import normalize_context
from ..services.metrics import analyze_transcript_voice
from ..services.report import build_report
from ..services.tts import synthesize

router = APIRouter()
brain = Brain()


def _require(session_id: str):
    session = db.get_session(session_id)
    if not session:
        raise HTTPException(404, "Session not found")
    return session


@router.post("/api/sessions")
def create_session(req: CreateSessionRequest):
    context = normalize_context(req.mode, req.context.model_dump())
    title = req.title or (
        context.get("preset_title")
        or context.get("topic")
        or ("Interview practice" if req.mode == "interview" else "Study session")
    )
    session = db.create_session(req.mode, title, context)
    opening = brain.open(req.mode, context)
    db.add_message(session["id"], "assistant", opening, {"engine": brain.resolve_mode()})
    tts = synthesize(opening)
    session = db.get_session(session["id"])
    return {"session": session, "opening": opening, "tts": tts, "engine": brain.resolve_mode()}


@router.get("/api/sessions")
def list_sessions():
    return {"sessions": db.list_sessions()}


@router.get("/api/sessions/{session_id}")
def get_session(session_id: str):
    return {"session": _require(session_id)}


@router.post("/api/sessions/{session_id}/metrics")
def push_metrics(session_id: str, req: MetricsSampleRequest):
    _require(session_id)
    db.add_metrics(session_id, req.t_ms, req.metrics.model_dump())
    return {"ok": True}


@router.post("/api/sessions/{session_id}/turn")
def take_turn(session_id: str, req: TurnRequest):
    session = _require(session_id)
    if session.get("status") != "active":
        raise HTTPException(400, "Session is not active")
    text = (req.text or "").strip()
    if not text:
        raise HTTPException(400, "text is required")
    metrics = req.metrics.model_dump() if req.metrics else None
    voice_from_text = analyze_transcript_voice(text, (metrics or {}).get("voice", {}).get("duration_s") if metrics else None)
    if metrics is None:
        metrics = {"voice": voice_from_text, "body": {}}
    else:
        voice = metrics.get("voice") or {}
        for key, value in voice_from_text.items():
            if voice.get(key) in (None, [], 0) and value not in (None, []):
                voice[key] = value
        metrics["voice"] = voice
    db.add_message(session_id, "user", text, {"metrics": metrics})
    if req.metrics:
        db.add_metrics(session_id, req.metrics.t_ms or 0, metrics)
    history = db.get_session(session_id)["messages"]
    reply, engine = brain.reply(
        session["mode"],
        session.get("context") or {},
        history,
        text,
        metrics,
        req.webcam_jpeg_b64,
    )
    db.add_message(session_id, "assistant", reply, {"engine": engine})
    tts = synthesize(reply) if req.speak else None
    return {
        "reply": reply,
        "engine": engine,
        "tts": tts,
        "session": db.get_session(session_id),
    }


@router.post("/api/sessions/{session_id}/end")
def end_session(session_id: str):
    session = _require(session_id)
    samples = db.list_metrics(session_id)
    report = build_report(session, samples)
    saved = db.save_report(session_id, report)
    return {"report": report, "saved": saved, "session": db.get_session(session_id)}


@router.get("/api/sessions/{session_id}/report")
def get_report(session_id: str):
    _require(session_id)
    report = db.get_report(session_id)
    if not report:
        raise HTTPException(404, "Report not generated yet")
    return {"report": report}
