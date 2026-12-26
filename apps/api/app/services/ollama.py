from __future__ import annotations

import base64
from typing import Any

import httpx

from ..config import get_settings
from ..prompts.interview import INTERVIEW_SYSTEM
from ..prompts.study import STUDY_SYSTEM
from .rag import build_corpus, retrieve


class OllamaClient:
    def __init__(self) -> None:
        self.settings = get_settings()

    def available(self) -> bool:
        try:
            with httpx.Client(timeout=1.5) as client:
                r = client.get(f"{self.settings.ollama_base_url.rstrip('/')}/api/tags")
                return r.status_code == 200
        except Exception:
            return False

    def list_models(self) -> list[str]:
        try:
            with httpx.Client(timeout=2.0) as client:
                r = client.get(f"{self.settings.ollama_base_url.rstrip('/')}/api/tags")
                r.raise_for_status()
                models = r.json().get("models") or []
                return [m.get("name") for m in models if m.get("name")]
        except Exception:
            return []

    def chat(
        self,
        mode: str,
        context: dict[str, Any],
        history: list[dict[str, Any]],
        user_text: str,
        metrics: dict[str, Any] | None = None,
        webcam_jpeg_b64: str | None = None,
    ) -> str:
        system = INTERVIEW_SYSTEM if mode == "interview" else STUDY_SYSTEM
        corpus = build_corpus(mode, context)
        chunks = retrieve(user_text, corpus)
        metric_block = _format_metrics(metrics)
        context_block = "\n\n".join(chunks) if chunks else "(no extra context provided)"
        messages: list[dict[str, Any]] = [
            {"role": "system", "content": system},
            {
                "role": "system",
                "content": f"Relevant context chunks:\n{context_block}\n\nLive metrics:\n{metric_block}",
            },
        ]
        for msg in history[-16:]:
            role = "assistant" if msg.get("role") == "assistant" else "user"
            messages.append({"role": role, "content": msg.get("content") or ""})
        user_msg: dict[str, Any] = {"role": "user", "content": user_text}
        if webcam_jpeg_b64:
            raw = webcam_jpeg_b64.split(",", 1)[-1]
            try:
                base64.b64decode(raw, validate=False)
                user_msg["images"] = [raw]
            except Exception:
                pass
        messages.append(user_msg)

        payload = {
            "model": self.settings.ollama_model,
            "messages": messages,
            "stream": False,
            "options": {"temperature": 0.6, "num_predict": 220},
        }
        with httpx.Client(timeout=self.settings.ollama_timeout_s) as client:
            r = client.post(f"{self.settings.ollama_base_url.rstrip('/')}/api/chat", json=payload)
            r.raise_for_status()
            data = r.json()
        content = ((data.get("message") or {}).get("content") or "").strip()
        if not content:
            raise RuntimeError("Ollama returned an empty response")
        return content


def _format_metrics(metrics: dict[str, Any] | None) -> str:
    if not metrics:
        return "No live metrics this turn."
    voice = metrics.get("voice") or {}
    body = metrics.get("body") or {}
    return (
        f"Voice: WPM={voice.get('wpm')}, pause_ratio={voice.get('pause_ratio')}, "
        f"fillers={voice.get('filler_count')} {voice.get('filler_words')}, "
        f"energy_consistency={voice.get('energy_consistency')}. "
        f"Body: eye_contact={body.get('eye_contact_pct')}%, posture={body.get('posture_score')}, "
        f"head_stability={body.get('head_stability')}, nods={body.get('nod_count')}, "
        f"expression={body.get('expression')}, smile={body.get('smile_score')}, "
        f"tension={body.get('tension_score')}, gestures={body.get('gesture_activity')}."
    )
