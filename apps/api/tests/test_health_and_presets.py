def test_health_demo_mode(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    data = r.json()
    assert data["ok"] is True
    assert data["coach_mode"] == "demo"
    assert "tts" in data and "stt" in data


def test_presets_include_senior_automation(client):
    r = client.get("/api/presets")
    assert r.status_code == 200
    ids = [p["id"] for p in r.json()["presets"]]
    assert "senior-automation-ai-qe" in ids
    assert "transformers-study" in ids
