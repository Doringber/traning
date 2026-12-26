from __future__ import annotations

import platform
import tempfile
from pathlib import Path
from typing import Any

from ..config import get_settings

_WHISPER = None
_ENGINE = "unloaded"
_ERROR: str | None = None


def _is_apple_silicon() -> bool:
    return platform.system() == "Darwin" and platform.machine() in {"arm64", "aarch64"}


def _load_engine():
    global _WHISPER, _ENGINE, _ERROR
    if _ENGINE != "unloaded":
        return _WHISPER
    settings = get_settings()
    if _is_apple_silicon():
        try:
            import mlx_whisper  # type: ignore

            _WHISPER = ("mlx", mlx_whisper)
            _ENGINE = "mlx-whisper"
            return _WHISPER
        except Exception as exc:
            _ERROR = f"mlx-whisper unavailable: {exc}"
    try:
        from faster_whisper import WhisperModel  # type: ignore

        _WHISPER = ("faster", WhisperModel(settings.whisper_model, device="cpu", compute_type="int8"))
        _ENGINE = "faster-whisper"
        return _WHISPER
    except Exception as exc:
        _ERROR = (_ERROR + "; " if _ERROR else "") + f"faster-whisper unavailable: {exc}"
        _ENGINE = "browser"
        _WHISPER = None
        return None


def transcribe_wav_bytes(data: bytes, language: str = "en") -> dict[str, Any]:
    engine = _load_engine()
    if engine is None:
        return {
            "engine": "browser",
            "fallback": True,
            "text": "",
            "reason": _ERROR or "No local STT engine installed",
        }
    kind, model = engine
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp.write(data)
        path = tmp.name
    try:
        if kind == "mlx":
            result = model.transcribe(path, language=language)
            text = (result.get("text") or "").strip()
            segments = result.get("segments") or []
            words = []
            for seg in segments:
                for w in seg.get("words") or []:
                    words.append(
                        {
                            "word": w.get("word"),
                            "start": w.get("start"),
                            "end": w.get("end"),
                        }
                    )
            return {"engine": "mlx-whisper", "fallback": False, "text": text, "words": words}
        segments, info = model.transcribe(path, language=language, word_timestamps=True)
        texts = []
        words = []
        for seg in segments:
            texts.append(seg.text)
            for w in seg.words or []:
                words.append({"word": w.word, "start": w.start, "end": w.end})
        return {
            "engine": "faster-whisper",
            "fallback": False,
            "text": " ".join(t.strip() for t in texts).strip(),
            "words": words,
            "language": getattr(info, "language", language),
        }
    finally:
        Path(path).unlink(missing_ok=True)


def stt_status() -> dict[str, Any]:
    _load_engine()
    return {
        "engine": _ENGINE if _ENGINE != "unloaded" else "browser",
        "apple_silicon": _is_apple_silicon(),
        "error": _ERROR,
        "fallback": _ENGINE in {"browser", "unloaded"},
    }
