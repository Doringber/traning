from __future__ import annotations

from fastapi import APIRouter, File, HTTPException, UploadFile

from ..schemas import TtsRequest
from ..services.stt import transcribe_wav_bytes
from ..services.tts import synthesize

router = APIRouter()


@router.post("/api/tts")
def tts(req: TtsRequest):
    text = (req.text or "").strip()
    if not text:
        raise HTTPException(400, "text is required")
    return synthesize(text, voice=req.voice, speed=req.speed)


@router.post("/api/stt")
async def stt(file: UploadFile = File(...)):
    data = await file.read()
    if not data:
        raise HTTPException(400, "Empty audio")
    return transcribe_wav_bytes(data)
