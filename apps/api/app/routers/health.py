from __future__ import annotations

from fastapi import APIRouter

from ..services.brain import Brain
from ..services.stt import stt_status
from ..services.tts import tts_status

router = APIRouter()
brain = Brain()


@router.get("/api/health")
def health():
    status = brain.status()
    return {
        "ok": True,
        "app": "Emma Local Coach",
        **status,
        "tts": tts_status(),
        "stt": stt_status(),
    }
