def _start(client, mode="interview"):
    r = client.post(
        "/api/sessions",
        json={
            "mode": mode,
            "context": {
                "preset_id": "senior-automation-ai-qe" if mode == "interview" else "transformers-study",
            },
        },
    )
    assert r.status_code == 200
    return r.json()


def test_interview_turn_and_history(client):
    started = _start(client)
    sid = started["session"]["id"]
    turn = client.post(
        f"/api/sessions/{sid}/turn",
        json={
            "text": "I led a Playwright rewrite. The suite took nine hours. I owned the flake budget and cut runtime to 42 minutes.",
            "metrics": {
                "voice": {"wpm": 142, "filler_count": 1, "filler_words": ["um"], "pause_ratio": 0.12, "duration_s": 18},
                "body": {"eye_contact_pct": 72, "posture_score": 80, "expression": "neutral", "head_stability": 77},
            },
            "speak": False,
        },
    )
    assert turn.status_code == 200
    body = turn.json()
    assert body["engine"] == "demo"
    assert body["reply"]
    assert any(m["role"] == "user" for m in body["session"]["messages"])

    listed = client.get("/api/sessions")
    assert listed.status_code == 200
    assert any(s["id"] == sid for s in listed.json()["sessions"])


def test_metrics_aggregation_and_report(client):
    started = _start(client)
    sid = started["session"]["id"]
    for i, eye in enumerate((80, 40, 76)):
        client.post(
            f"/api/sessions/{sid}/metrics",
            json={
                "t_ms": i * 1000,
                "metrics": {
                    "voice": {"wpm": 138, "filler_count": 1, "pause_ratio": 0.15, "energy_consistency": 0.7},
                    "body": {"eye_contact_pct": eye, "posture_score": 74, "head_stability": 70, "gesture_activity": 30},
                },
            },
        )
    client.post(
        f"/api/sessions/{sid}/turn",
        json={
            "text": "When our regression suite blocked releases, I was responsible for flake triage. I quarantined unstable tests and added contract checks. As a result we reduced runtime from 9 hours to 42 minutes.",
            "speak": False,
        },
    )
    ended = client.post(f"/api/sessions/{sid}/end")
    assert ended.status_code == 200
    report = ended.json()["report"]
    assert 0 <= report["overall_score"] <= 100
    assert report["content"]["score"] > 40
    assert report["voice"]["metrics"]["filler_count"] >= 0
    assert report["presence"]["metrics"]["eye_contact_pct"] is not None
    assert report["gaze_drops"]
    assert report["drills"]
    fetched = client.get(f"/api/sessions/{sid}/report")
    assert fetched.status_code == 200
    assert fetched.json()["report"]["overall_score"] == report["overall_score"]


def test_study_mode_socratic_reply(client):
    started = _start(client, mode="study")
    sid = started["session"]["id"]
    turn = client.post(
        f"/api/sessions/{sid}/turn",
        json={"text": "Attention lets tokens look at other tokens.", "speak": False},
    )
    assert turn.status_code == 200
    reply = turn.json()["reply"].lower()
    assert "?" in turn.json()["reply"] or "example" in reply or "define" in reply or "explain" in reply
