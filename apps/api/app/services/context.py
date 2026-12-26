from __future__ import annotations

import io
from typing import Any

from pypdf import PdfReader

from ..config import get_settings
from .presets import PRESETS


def extract_pdf_text(data: bytes) -> str:
    reader = PdfReader(io.BytesIO(data))
    pages = []
    for page in reader.pages:
        pages.append(page.extract_text() or "")
    return "\n".join(pages).strip()


def clip(text: str) -> str:
    limit = get_settings().max_context_chars
    text = (text or "").strip()
    if len(text) <= limit:
        return text
    return text[:limit] + "\n…[truncated]"


def normalize_context(mode: str, raw: dict[str, Any]) -> dict[str, Any]:
    preset_id = raw.get("preset_id")
    preset = next((p for p in PRESETS if p["id"] == preset_id), None)
    ctx = {
        "cv_text": clip(raw.get("cv_text") or (preset or {}).get("cv_text", "")),
        "job_description": clip(raw.get("job_description") or (preset or {}).get("job_description", "")),
        "study_text": clip(raw.get("study_text") or (preset or {}).get("study_text", "")),
        "topic": (raw.get("topic") or (preset or {}).get("topic") or "").strip(),
        "preset_id": preset_id,
        "notes": clip(raw.get("notes") or ""),
        "preset_title": (preset or {}).get("title"),
    }
    if mode == "interview" and not ctx["job_description"] and preset:
        ctx["job_description"] = clip(preset.get("job_description", ""))
    if mode == "study" and not ctx["study_text"] and not ctx["topic"] and preset:
        ctx["study_text"] = clip(preset.get("study_text", ""))
        ctx["topic"] = preset.get("topic", "")
    return ctx
