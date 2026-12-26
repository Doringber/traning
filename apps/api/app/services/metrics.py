from __future__ import annotations

import re
from statistics import mean
from typing import Any

FILLERS = ("um", "uh", "erm", "ah", "like", "you know", "basically", "actually", "literally", "sort of", "kind of")
FILLER_RE = re.compile(
    r"\b(" + "|".join(re.escape(f) for f in FILLERS) + r")\b",
    re.I,
)


def count_fillers(text: str) -> tuple[int, list[str]]:
    found = [m.group(0).lower() for m in FILLER_RE.finditer(text or "")]
    return len(found), found


def words(text: str) -> list[str]:
    return re.findall(r"[A-Za-z0-9']+", text or "")


def estimate_wpm(text: str, duration_s: float | None) -> float | None:
    wc = len(words(text))
    if not duration_s or duration_s <= 0.4:
        return None
    return round(wc / duration_s * 60.0, 1)


def analyze_transcript_voice(text: str, duration_s: float | None = None) -> dict[str, Any]:
    filler_count, filler_words = count_fillers(text)
    wc = len(words(text))
    wpm = estimate_wpm(text, duration_s)
    return {
        "word_count": wc,
        "filler_count": filler_count,
        "filler_words": filler_words,
        "wpm": wpm,
        "duration_s": duration_s,
    }


def _avg(values: list[float]) -> float | None:
    nums = [v for v in values if v is not None]
    if not nums:
        return None
    return round(float(mean(nums)), 2)


def aggregate_metrics(samples: list[dict[str, Any]], transcripts: list[str]) -> dict[str, Any]:
    voice_wpm: list[float] = []
    pause_ratio: list[float] = []
    energy: list[float] = []
    long_pauses = 0
    filler_count = 0
    filler_words: list[str] = []
    eye: list[float] = []
    posture: list[float] = []
    stability: list[float] = []
    smile: list[float] = []
    tension: list[float] = []
    gesture: list[float] = []
    nods = 0
    expressions: dict[str, int] = {}
    gaze_drops: list[dict[str, Any]] = []

    for sample in samples:
        voice = sample.get("voice") or {}
        body = sample.get("body") or {}
        if voice.get("wpm") is not None:
            voice_wpm.append(float(voice["wpm"]))
        if voice.get("pause_ratio") is not None:
            pause_ratio.append(float(voice["pause_ratio"]))
        if voice.get("energy_consistency") is not None:
            energy.append(float(voice["energy_consistency"]))
        long_pauses += int(voice.get("long_pauses") or 0)
        filler_count += int(voice.get("filler_count") or 0)
        filler_words.extend(voice.get("filler_words") or [])
        if body.get("eye_contact_pct") is not None:
            eye_val = float(body["eye_contact_pct"])
            eye.append(eye_val)
            if eye_val < 45:
                gaze_drops.append({"t_ms": sample.get("t_ms"), "eye_contact_pct": eye_val})
        if body.get("posture_score") is not None:
            posture.append(float(body["posture_score"]))
        if body.get("head_stability") is not None:
            stability.append(float(body["head_stability"]))
        if body.get("smile_score") is not None:
            smile.append(float(body["smile_score"]))
        if body.get("tension_score") is not None:
            tension.append(float(body["tension_score"]))
        if body.get("gesture_activity") is not None:
            gesture.append(float(body["gesture_activity"]))
        nods += int(body.get("nod_count") or 0)
        expr = body.get("expression")
        if expr:
            expressions[expr] = expressions.get(expr, 0) + 1

    joined = " ".join(transcripts)
    text_voice = analyze_transcript_voice(joined)
    if text_voice["filler_count"] > filler_count:
        filler_count = text_voice["filler_count"]
        filler_words = text_voice["filler_words"]

    dominant_expression = max(expressions, key=expressions.get) if expressions else "neutral"

    return {
        "sample_count": len(samples),
        "voice": {
            "wpm": _avg(voice_wpm) or text_voice.get("wpm"),
            "pause_ratio": _avg(pause_ratio),
            "long_pauses": long_pauses,
            "filler_count": filler_count,
            "filler_words": filler_words[:40],
            "energy_consistency": _avg(energy),
            "word_count": text_voice["word_count"],
        },
        "body": {
            "eye_contact_pct": _avg(eye),
            "posture_score": _avg(posture),
            "head_stability": _avg(stability),
            "nod_count": nods,
            "smile_score": _avg(smile),
            "tension_score": _avg(tension),
            "gesture_activity": _avg(gesture),
            "expression": dominant_expression,
        },
        "gaze_drops": gaze_drops[:12],
        "filler_highlights": filler_words[:20],
    }


def score_voice(voice: dict[str, Any]) -> float:
    score = 78.0
    wpm = voice.get("wpm")
    if wpm is not None:
        if 120 <= wpm <= 160:
            score += 10
        elif 100 <= wpm < 120 or 160 < wpm <= 180:
            score += 3
        else:
            score -= 10
    fillers = voice.get("filler_count") or 0
    words_n = max(voice.get("word_count") or 1, 1)
    filler_rate = fillers / words_n
    score -= min(22, filler_rate * 180)
    pause = voice.get("pause_ratio")
    if pause is not None:
        if 0.08 <= pause <= 0.22:
            score += 6
        elif pause > 0.35:
            score -= 10
    energy = voice.get("energy_consistency")
    if energy is not None:
        score += (energy - 0.5) * 16
    return round(max(20.0, min(98.0, score)), 1)


def score_presence(body: dict[str, Any]) -> float:
    score = 70.0
    eye = body.get("eye_contact_pct")
    if eye is not None:
        score += (eye - 60) * 0.28
    posture = body.get("posture_score")
    if posture is not None:
        score += (posture - 60) * 0.22
    stability = body.get("head_stability")
    if stability is not None:
        score += (stability - 60) * 0.12
    tension = body.get("tension_score")
    if tension is not None:
        score -= max(0.0, tension - 40) * 0.18
    gesture = body.get("gesture_activity")
    if gesture is not None:
        if 15 <= gesture <= 55:
            score += 5
        elif gesture > 75:
            score -= 6
    return round(max(20.0, min(98.0, score)), 1)
