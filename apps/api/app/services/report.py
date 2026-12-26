from __future__ import annotations

import re
from typing import Any

from .metrics import aggregate_metrics, score_presence, score_voice, words

STAR_HINTS = {
    "situation": re.compile(r"\b(when|while|at the time|the situation|we were|our team)\b", re.I),
    "task": re.compile(r"\b(my role|i was responsible|the goal|i needed to|tasked|i owned|i led)\b", re.I),
    "action": re.compile(
        r"\b(i |we )(built|led|designed|implemented|debugged|wrote|created|ran|shipped|fixed|measured|owned|quarantined|added|cut|reduced|triaged)\b",
        re.I,
    ),
    "result": re.compile(r"\b(as a result|reduced|increased|improved|cut|saved|from .+ to|percent|%|users|latency)\b", re.I),
}


def star_coverage(text: str) -> dict[str, bool]:
    return {k: bool(p.search(text or "")) for k, p in STAR_HINTS.items()}


def score_content(mode: str, messages: list[dict[str, Any]], context: dict[str, Any]) -> tuple[float, list[str], dict[str, Any]]:
    user_turns = [m["content"] for m in messages if m.get("role") == "user"]
    joined = "\n".join(user_turns)
    notes: list[str] = []
    extras: dict[str, Any] = {}
    score = 62.0
    if not user_turns:
        return 35.0, ["No spoken answers were captured. Run a short session and answer out loud."], extras

    avg_len = sum(len(words(t)) for t in user_turns) / len(user_turns)
    if avg_len >= 45:
        score += 10
        notes.append("Answers had enough length to show reasoning.")
    elif avg_len < 18:
        score -= 12
        notes.append("Several answers were too short. Add a concrete example and a result.")
    else:
        score += 3

    if mode == "interview":
        coverage = star_coverage(joined)
        extras["star"] = coverage
        hits = sum(1 for v in coverage.values() if v)
        score += hits * 5
        missing = [k for k, v in coverage.items() if not v]
        if missing:
            notes.append("STAR gaps: " + ", ".join(missing) + ". Name the situation, your task, the action you took, and a measurable result.")
        else:
            notes.append("STAR structure showed up across the conversation.")
        vague = len(re.findall(r"\b(stuff|things|various|etc|somehow|a lot)\b", joined, re.I))
        if vague:
            score -= min(10, vague * 2)
            notes.append("Replace vague words with names, numbers, and constraints.")
        cv = (context.get("cv_text") or "").lower()
        if cv and any(tok in joined.lower() for tok in ("i led", "i built", "i owned", "playwright", "python")):
            score += 4
    else:
        concept_hits = 0
        material = ((context.get("study_text") or "") + " " + (context.get("topic") or "")).lower()
        keys = [w for w in set(re.findall(r"[a-z]{5,}", material)) if w not in {"about", "their", "there", "which"}]
        for key in keys[:40]:
            if key in joined.lower():
                concept_hits += 1
        extras["concept_hits"] = concept_hits
        score += min(16, concept_hits)
        if concept_hits < 3:
            notes.append("Use the vocabulary from the material. Define the idea, then give an example and a counterexample.")
            score -= 6
        else:
            notes.append("You reused core terms from the study material, which is a good mastery signal.")
        if "?" in joined:
            score += 3
            notes.append("You asked clarifying questions — keep doing that.")

    return round(max(20.0, min(98.0, score)), 1), notes, extras


def build_report(
    session: dict[str, Any],
    samples: list[dict[str, Any]],
) -> dict[str, Any]:
    messages = session.get("messages") or []
    context = session.get("context") or {}
    mode = session.get("mode") or "interview"
    transcripts = [m["content"] for m in messages if m.get("role") == "user"]
    agg = aggregate_metrics(samples, transcripts)
    content_score, content_notes, extras = score_content(mode, messages, context)
    voice_score = score_voice(agg["voice"])
    presence_score = score_presence(agg["body"])
    overall = round(content_score * 0.46 + voice_score * 0.27 + presence_score * 0.27, 1)

    voice_notes = []
    wpm = agg["voice"].get("wpm")
    if wpm:
        if wpm > 175:
            voice_notes.append(f"Pace averaged {wpm} WPM — slow down on the result sentence.")
        elif wpm < 105:
            voice_notes.append(f"Pace averaged {wpm} WPM — tighten pauses and land the point sooner.")
        else:
            voice_notes.append(f"Pace averaged {wpm} WPM, inside a conversational interview range.")
    if (agg["voice"].get("filler_count") or 0) >= 3:
        voice_notes.append(
            f"{agg['voice']['filler_count']} filler words detected ({', '.join(agg['filler_highlights'][:6])}). Pause silently instead."
        )
    else:
        voice_notes.append("Filler-word rate stayed low.")

    presence_notes = []
    eye = agg["body"].get("eye_contact_pct")
    if eye is not None:
        presence_notes.append(f"Eye contact averaged {eye:.0f}%. Look at the camera lens when you state the result.")
    posture = agg["body"].get("posture_score")
    if posture is not None:
        presence_notes.append(f"Posture score averaged {posture:.0f}. Keep shoulders level and sit back from the keyboard.")
    if agg["gaze_drops"]:
        presence_notes.append(f"{len(agg['gaze_drops'])} gaze-drop moments were flagged on the timeline.")

    drills = []
    if mode == "interview":
        drills = [
            "Retell your strongest project in 75 seconds using STAR, with one metric in the Result.",
            "Answer a follow-up that starts with 'What would you do differently?' without restarting the whole story.",
            "Record one answer at 140 WPM with zero 'um' / 'like' fillers.",
        ]
    else:
        drills = [
            "Explain the core idea in two sentences, then teach it as if the listener has never seen the notes.",
            "Give one worked example and one common misconception.",
            "Close your notes and reconstruct the concept map from memory.",
        ]

    timeline = []
    for sample in samples[:: max(1, len(samples) // 24 or 1)]:
        timeline.append(
            {
                "t_ms": sample.get("t_ms"),
                "eye_contact_pct": (sample.get("body") or {}).get("eye_contact_pct"),
                "wpm": (sample.get("voice") or {}).get("wpm"),
                "posture_score": (sample.get("body") or {}).get("posture_score"),
            }
        )

    return {
        "overall_score": overall,
        "mode": mode,
        "title": session.get("title"),
        "content": {"score": content_score, "notes": content_notes, **extras},
        "voice": {"score": voice_score, "notes": voice_notes, "metrics": agg["voice"]},
        "presence": {"score": presence_score, "notes": presence_notes, "metrics": agg["body"]},
        "gaze_drops": agg["gaze_drops"],
        "filler_highlights": agg["filler_highlights"],
        "drills": drills,
        "timeline": timeline,
        "turn_count": len([m for m in messages if m.get("role") == "user"]),
        "summary": _summary(mode, overall, content_score, voice_score, presence_score),
    }


def _summary(mode: str, overall: float, content: float, voice: float, presence: float) -> str:
    role = "interview" if mode == "interview" else "study session"
    strongest = max(("content", content), ("delivery", voice), ("presence", presence), key=lambda x: x[1])[0]
    weakest = min(("content", content), ("delivery", voice), ("presence", presence), key=lambda x: x[1])[0]
    return (
        f"Overall {overall:.0f}/100 for this {role}. "
        f"Strongest area: {strongest}. Next focus: {weakest}."
    )
