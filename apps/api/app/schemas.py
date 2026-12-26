from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


Mode = Literal["interview", "study"]


class ContextPayload(BaseModel):
    cv_text: str = ""
    job_description: str = ""
    study_text: str = ""
    topic: str = ""
    preset_id: str | None = None
    notes: str = ""


class CreateSessionRequest(BaseModel):
    mode: Mode
    title: str | None = None
    context: ContextPayload = Field(default_factory=ContextPayload)


class VoiceMetrics(BaseModel):
    wpm: float | None = None
    pause_ratio: float | None = None
    long_pauses: int | None = None
    filler_count: int | None = None
    filler_words: list[str] = Field(default_factory=list)
    energy_consistency: float | None = None
    duration_s: float | None = None
    word_count: int | None = None


class BodyMetrics(BaseModel):
    eye_contact_pct: float | None = None
    posture_score: float | None = None
    head_stability: float | None = None
    nod_count: int | None = None
    expression: str | None = None
    smile_score: float | None = None
    tension_score: float | None = None
    gesture_activity: float | None = None
    source: str | None = None


class LiveMetrics(BaseModel):
    voice: VoiceMetrics = Field(default_factory=VoiceMetrics)
    body: BodyMetrics = Field(default_factory=BodyMetrics)
    t_ms: int | None = None


class TurnRequest(BaseModel):
    text: str
    metrics: LiveMetrics | None = None
    webcam_jpeg_b64: str | None = None
    speak: bool = True


class MetricsSampleRequest(BaseModel):
    t_ms: int = 0
    metrics: LiveMetrics


class TtsRequest(BaseModel):
    text: str
    voice: str | None = None
    speed: float = 1.0


class ParseContextRequest(BaseModel):
    text: str = ""
    filename: str | None = None
