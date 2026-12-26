from app.services.metrics import aggregate_metrics, count_fillers, score_presence, score_voice
from app.services.rag import chunk_text, retrieve
from app.services.report import star_coverage
from app.services.tts import estimate_word_timings, synthesize


def test_filler_detection():
    n, words = count_fillers("Um, I like, you know, basically shipped it.")
    assert n >= 3
    assert "um" in words


def test_star_coverage_detects_result():
    text = "When the suite was slow, I was responsible for CI. I built a Playwright shard. As a result runtime dropped 80%."
    cov = star_coverage(text)
    assert cov["situation"]
    assert cov["result"]


def test_rag_retrieves_relevant_chunk():
    corpus = (
        "Playwright flake triage reduced CI time. " * 20
        + "The chef baked sourdough bread on Sunday. " * 20
        + "LLM evals measure groundedness and tool-call accuracy. " * 20
    )
    chunks = chunk_text(corpus, size=180, overlap=20)
    assert len(chunks) > 1
    hits = retrieve("How do you evaluate LLM groundedness?", corpus, top_k=2)
    assert hits
    assert any("groundedness" in h.lower() or "llm" in h.lower() for h in hits)


def test_metric_scores_and_aggregation():
    samples = [
        {
            "t_ms": 0,
            "voice": {"wpm": 140, "pause_ratio": 0.12, "filler_count": 0, "energy_consistency": 0.8, "word_count": 40},
            "body": {"eye_contact_pct": 82, "posture_score": 78, "head_stability": 74, "gesture_activity": 28, "tension_score": 20},
        },
        {
            "t_ms": 1200,
            "voice": {"wpm": 150, "pause_ratio": 0.18, "filler_count": 1, "energy_consistency": 0.7, "word_count": 20},
            "body": {"eye_contact_pct": 40, "posture_score": 70, "head_stability": 68, "gesture_activity": 33, "tension_score": 25},
        },
    ]
    agg = aggregate_metrics(samples, ["I shipped the harness and cut runtime."])
    assert agg["body"]["eye_contact_pct"] == 61.0
    assert agg["gaze_drops"]
    assert score_voice(agg["voice"]) > 50
    assert score_presence(agg["body"]) > 50


def test_tts_fallback_without_weights():
    result = synthesize("Hello, I am Emma.")
    assert result["words"]
    assert result["engine"] in {"browser", "kokoro"}
    timings = estimate_word_timings("Hello there friend", 1.5)
    assert timings[0]["start"] == 0
    assert timings[-1]["end"] <= 1.51
