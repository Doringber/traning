from __future__ import annotations

import io
import re
import wave
from pathlib import Path
from typing import Any

import numpy as np

from ..config import get_settings

_KOKORO = None
_KOKORO_ERROR: str | None = None


def kokoro_ready() -> bool:
    settings = get_settings()
    return Path(settings.kokoro_model_path).exists() and Path(settings.kokoro_voices_path).exists()


def _load_kokoro():
    global _KOKORO, _KOKORO_ERROR
    if _KOKORO is not None:
        return _KOKORO
    if _KOKORO_ERROR:
        return None
    if not kokoro_ready():
        _KOKORO_ERROR = "Kokoro weights not found"
        return None
    try:
        from kokoro_onnx import Kokoro  # type: ignore

        settings = get_settings()
        _KOKORO = Kokoro(settings.kokoro_model_path, settings.kokoro_voices_path)
        return _KOKORO
    except Exception as exc:  # pragma: no cover - optional dependency
        _KOKORO_ERROR = str(exc)
        return None


def estimate_word_timings(text: str, duration_s: float) -> list[dict[str, Any]]:
    tokens = re.findall(r"\S+", text or "")
    if not tokens:
        return []
    weights = [max(1, len(re.sub(r"[^A-Za-z]", "", t)) or 1) for t in tokens]
    total = sum(weights)
    t = 0.0
    out = []
    for tok, w in zip(tokens, weights):
        span = duration_s * (w / total)
        out.append({"word": tok, "start": round(t, 3), "end": round(t + span, 3)})
        t += span
    return out


def _wav_bytes(samples: np.ndarray, sample_rate: int) -> bytes:
    pcm = np.clip(samples, -1.0, 1.0)
    pcm16 = (pcm * 32767.0).astype(np.int16)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm16.tobytes())
    return buf.getvalue()


def synthesize(text: str, voice: str | None = None, speed: float = 1.0) -> dict[str, Any]:
    settings = get_settings()
    engine = _load_kokoro()
    if engine is None:
        words = estimate_word_timings(text, max(1.2, len(text.split()) * 0.38 / max(speed, 0.5)))
        return {
            "engine": "browser",
            "fallback": True,
            "reason": _KOKORO_ERROR or "Kokoro unavailable",
            "sample_rate": None,
            "audio_wav_b64": None,
            "words": words,
            "duration_s": words[-1]["end"] if words else 0,
        }

    chosen = voice or settings.kokoro_voice
    samples = None
    sample_rate = 24000
    words: list[dict[str, Any]] = []
    try:
        if hasattr(engine, "create_timed"):
            samples, sample_rate, timings = engine.create_timed(text, voice=chosen, speed=speed, lang="en-us")
            words = _group_phonemes(text, timings)
        else:
            samples, sample_rate = engine.create(text, voice=chosen, speed=speed, lang="en-us")
    except Exception as exc:  # pragma: no cover
        words = estimate_word_timings(text, max(1.2, len(text.split()) * 0.38))
        return {
            "engine": "browser",
            "fallback": True,
            "reason": str(exc),
            "sample_rate": None,
            "audio_wav_b64": None,
            "words": words,
            "duration_s": words[-1]["end"] if words else 0,
        }

    duration = float(len(samples) / sample_rate) if samples is not None else 0.0
    if not words:
        words = estimate_word_timings(text, duration)
    import base64

    wav = _wav_bytes(np.asarray(samples, dtype=np.float32), int(sample_rate))
    return {
        "engine": "kokoro",
        "fallback": False,
        "sample_rate": int(sample_rate),
        "audio_wav_b64": base64.b64encode(wav).decode("ascii"),
        "words": words,
        "duration_s": round(duration, 3),
        "voice": chosen,
    }


def _group_phonemes(text: str, timings: Any) -> list[dict[str, Any]]:
    if not timings:
        return []
    words: list[dict[str, Any]] = []
    current = ""
    start = None
    end = 0.0
    for item in list(timings) + [None]:
        phoneme = getattr(item, "phoneme", None) if item is not None else None
        if item is not None and phoneme != " ":
            if start is None:
                start = float(getattr(item, "start", 0.0))
            current += phoneme or ""
            end = float(getattr(item, "end", end))
            continue
        if current:
            words.append({"word": current, "start": round(start or 0.0, 3), "end": round(end, 3)})
        current = ""
        start = None
    if words:
        return words
    return estimate_word_timings(text, end or 1.0)


def tts_status() -> dict[str, Any]:
    loaded = _load_kokoro() is not None
    return {
        "kokoro_weights": kokoro_ready(),
        "kokoro_loaded": loaded,
        "engine": "kokoro" if loaded else "browser",
        "error": _KOKORO_ERROR,
    }
