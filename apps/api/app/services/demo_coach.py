from __future__ import annotations

import hashlib
import re
from typing import Any

from .metrics import analyze_transcript_voice, count_fillers
from .report import star_coverage

INTERVIEW_BANK = [
    "Walk me through a recent project from your CV that maps to this role. What was the situation, and what did you personally own?",
    "That helps. What was the hardest technical constraint, and how did you decide the approach?",
    "Give me a measurable result. What changed because of your work — time, quality, cost, or risk?",
    "Tell me about a time a release or test suite failed in production. What did you do in the first hour?",
    "How do you evaluate whether an AI feature is actually good enough to ship?",
    "Describe a disagreement with a teammate or stakeholder. How did you handle it, and what was the outcome?",
    "If you joined next month, what would you inspect first in our quality pipeline?",
    "What would you do differently if you ran that project again?",
]

STUDY_BANK = [
    "In your own words, what is the core idea here, and why does it matter?",
    "Give a concrete example. Then give a counterexample where the idea would fail.",
    "Which part of this topic still feels fuzzy? Teach me that part as if I have never seen the notes.",
    "How would you explain this to a teammate in two sentences, without jargon?",
    "What is a common misconception about this concept?",
    "Connect this idea to something you already know. What is similar, and what is different?",
    "If I changed one assumption, what would break?",
    "Close the notes for a moment: reconstruct the key steps from memory.",
]


def _pick(bank: list[str], seed: str, turn: int) -> str:
    idx = (int(hashlib.md5(f"{seed}:{turn}".encode()).hexdigest(), 16) + turn) % len(bank)
    return bank[idx]


def _metric_aside(metrics: dict[str, Any] | None) -> str:
    if not metrics:
        return ""
    body = metrics.get("body") or {}
    voice = metrics.get("voice") or {}
    bits = []
    eye = body.get("eye_contact_pct")
    if eye is not None and eye < 50:
        bits.append("I noticed your eyes drifting off camera — look at the lens when you land the result.")
    posture = body.get("posture_score")
    if posture is not None and posture < 55:
        bits.append("Your shoulders look a little collapsed; sit tall before the next answer.")
    wpm = voice.get("wpm")
    if wpm and wpm > 180:
        bits.append("You were speaking quickly; slow the last sentence so the metric is easy to hear.")
    fillers = voice.get("filler_count") or 0
    if fillers >= 2:
        bits.append("A couple of filler words crept in — a silent pause sounds more confident.")
    expr = body.get("expression")
    if expr == "tense":
        bits.append("Your expression looked tense; a small smile on the greeting goes a long way.")
    return (" " + bits[0]) if bits else ""


def opening_line(mode: str, context: dict[str, Any]) -> str:
    if mode == "interview":
        role = context.get("preset_title") or "this role"
        jd = (context.get("job_description") or "").splitlines()
        role_line = next((ln.strip() for ln in jd if ln.strip()), role)
        return (
            f"Hi, I'm Emma. Thanks for joining. I'll interview you for {role_line}. "
            "We'll cover your background, a technical deep-dive, and a behavioral story. "
            "Start by introducing yourself in about a minute, and tie it to this role."
        )
    topic = context.get("topic") or context.get("preset_title") or "today's material"
    return (
        f"Hi, I'm Emma. We'll study {topic} together. I won't lecture — I'll ask questions, "
        "and I'll push when an answer is thin. To start: what do you already understand about this topic, "
        "and what feels least clear?"
    )


def demo_reply(
    mode: str,
    context: dict[str, Any],
    history: list[dict[str, Any]],
    user_text: str,
    metrics: dict[str, Any] | None = None,
) -> str:
    user_turns = [m for m in history if m.get("role") == "user"]
    turn = len(user_turns)
    aside = _metric_aside(metrics)
    fillers, _ = count_fillers(user_text)
    voice = analyze_transcript_voice(user_text)
    short = (voice.get("word_count") or 0) < 16

    if mode == "interview":
        star = star_coverage(user_text)
        missing = [k for k, ok in star.items() if not ok]
        if turn == 0:
            follow = "Thanks. Pick the project from your background that best matches this job, and walk me through it."
        elif short:
            follow = "That's a start, but I need more detail. What was the situation, what did you do, and what changed?"
        elif missing and turn < 6:
            probe = {
                "situation": "Set the scene for me — when and where did this happen, and what was at stake?",
                "task": "What exactly were you responsible for, versus the rest of the team?",
                "action": "Walk me through the specific actions you took, in order.",
                "result": "What was the measurable result? Give me a before and after if you can.",
            }[missing[0]]
            follow = probe
        elif re.search(r"\b(stuff|things|various|somehow|a lot)\b", user_text, re.I):
            follow = "You used a vague phrase there. Replace it with a concrete tool, number, or constraint."
        else:
            seed = (context.get("job_description") or "") + (context.get("cv_text") or "")
            follow = _pick(INTERVIEW_BANK, seed, turn)
        if fillers >= 3:
            aside = aside or " Try that again with fewer fillers — pause instead of saying um."
        return (follow + aside).strip()

    # study mode
    material = ((context.get("study_text") or "") + " " + (context.get("topic") or "")).lower()
    keys = [w for w in re.findall(r"[a-z]{6,}", material)]
    used = sum(1 for k in set(keys[:30]) if k in user_text.lower())
    if turn == 0:
        follow = "Good. Define the central concept in one sentence, then tell me why a naive approach would fail."
    elif short:
        follow = "I need a fuller explanation. Define the term, give an example, and say what would go wrong without it."
    elif used < 2 and material:
        follow = "Use the language from the notes. Which key term belongs in that answer, and what does it actually mean?"
    else:
        seed = context.get("topic") or context.get("study_text") or "study"
        follow = _pick(STUDY_BANK, seed, turn)
        if used >= 4:
            follow = "That's stronger. Let's go one level deeper: " + follow[0].lower() + follow[1:]
    return (follow + aside).strip()
