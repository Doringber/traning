from app.services.brain import Brain
from app.services.demo_coach import demo_reply, opening_line
from app.services.ollama import OllamaClient


def test_demo_opening_and_followup():
    ctx = {"preset_title": "Senior Automation / AI Quality Engineer", "job_description": "Senior Automation / AI Quality Engineer"}
    opening = opening_line("interview", ctx)
    assert "Emma" in opening
    reply = demo_reply(
        "interview",
        ctx,
        [{"role": "user", "content": "I did some stuff."}],
        "I did some stuff.",
        {"body": {"eye_contact_pct": 30, "posture_score": 40}, "voice": {"wpm": 190, "filler_count": 3}},
    )
    assert len(reply) > 20


def test_brain_uses_demo_when_forced(monkeypatch):
    monkeypatch.setenv("COACH_MODE", "demo")
    from app.config import get_settings

    get_settings.cache_clear()
    brain = Brain()
    brain.settings.coach_mode = "demo"
    assert brain.resolve_mode() == "demo"
    text, engine = brain.reply("study", {"topic": "attention"}, [], "Attention mixes values.", None, None)
    assert engine == "demo"
    assert text
    get_settings.cache_clear()


def test_ollama_unavailable_on_closed_port(monkeypatch):
    client = OllamaClient()
    client.settings.ollama_base_url = "http://127.0.0.1:9"
    assert client.available() is False
