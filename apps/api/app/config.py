from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT = Path(__file__).resolve().parents[3]


def data_dir() -> Path:
    return Path(os.environ.get("COACH_DATA_DIR", ROOT / "data"))


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    coach_mode: str = "auto"  # auto | demo | ollama
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "qwen2.5vl:7b"
    ollama_timeout_s: float = 90.0
    kokoro_voice: str = "af_sarah"
    whisper_model: str = "base.en"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173"
    max_context_chars: int = 24_000
    rag_chunk_size: int = 700
    rag_chunk_overlap: int = 80
    rag_top_k: int = 6

    @property
    def db_path(self) -> str:
        override = os.environ.get("COACH_DB_PATH")
        if override:
            return override
        return str(data_dir() / "coach.db")

    @property
    def kokoro_model_path(self) -> str:
        return os.environ.get("KOKORO_MODEL_PATH", str(data_dir() / "models" / "kokoro-v1.0.onnx"))

    @property
    def kokoro_voices_path(self) -> str:
        return os.environ.get("KOKORO_VOICES_PATH", str(data_dir() / "models" / "voices-v1.0.bin"))


@lru_cache
def get_settings() -> Settings:
    d = data_dir()
    d.mkdir(parents=True, exist_ok=True)
    (d / "models").mkdir(parents=True, exist_ok=True)
    (d / "uploads").mkdir(parents=True, exist_ok=True)
    return Settings()
