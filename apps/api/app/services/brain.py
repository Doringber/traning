from __future__ import annotations

from typing import Any

from ..config import get_settings
from .demo_coach import demo_reply, opening_line
from .ollama import OllamaClient


class Brain:
    def __init__(self) -> None:
        self.settings = get_settings()
        self.ollama = OllamaClient()

    def resolve_mode(self) -> str:
        requested = (self.settings.coach_mode or "auto").lower()
        if requested == "demo":
            return "demo"
        if requested == "ollama":
            return "ollama" if self.ollama.available() else "demo"
        return "ollama" if self.ollama.available() else "demo"

    def status(self) -> dict[str, Any]:
        ollama_up = self.ollama.available()
        return {
            "coach_mode": self.resolve_mode(),
            "requested_mode": self.settings.coach_mode,
            "ollama": {
                "available": ollama_up,
                "base_url": self.settings.ollama_base_url,
                "model": self.settings.ollama_model,
                "models": self.ollama.list_models() if ollama_up else [],
            },
        }

    def open(self, mode: str, context: dict[str, Any]) -> str:
        if self.resolve_mode() == "ollama":
            try:
                prompt = (
                    "Open the session with a short greeting and the first question. "
                    "Do not wait for the candidate to speak first."
                )
                return self.ollama.chat(mode, context, [], prompt, None, None)
            except Exception:
                return opening_line(mode, context)
        return opening_line(mode, context)

    def reply(
        self,
        mode: str,
        context: dict[str, Any],
        history: list[dict[str, Any]],
        user_text: str,
        metrics: dict[str, Any] | None = None,
        webcam_jpeg_b64: str | None = None,
    ) -> tuple[str, str]:
        engine = self.resolve_mode()
        if engine == "ollama":
            try:
                text = self.ollama.chat(mode, context, history, user_text, metrics, webcam_jpeg_b64)
                return text, "ollama"
            except Exception:
                engine = "demo"
        return demo_reply(mode, context, history, user_text, metrics), engine
