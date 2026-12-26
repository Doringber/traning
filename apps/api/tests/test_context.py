from io import BytesIO

from pypdf import PdfWriter


def test_parse_text_upload(client):
    files = {"file": ("notes.md", b"# Attention\nSelf-attention mixes tokens.", "text/markdown")}
    r = client.post("/api/context/parse", files=files)
    assert r.status_code == 200
    assert "Self-attention" in r.json()["text"]


def test_parse_pdf_upload(client):
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    buf = BytesIO()
    writer.write(buf)
    files = {"file": ("cv.pdf", buf.getvalue(), "application/pdf")}
    r = client.post("/api/context/parse", files=files)
    assert r.status_code == 200
    assert "text" in r.json()


def test_session_ingests_cv_and_jd(client):
    payload = {
        "mode": "interview",
        "context": {
            "cv_text": "Built Playwright harness and cut flake rate.",
            "job_description": "Senior Automation Engineer owning CI quality gates.",
        },
    }
    r = client.post("/api/sessions", json=payload)
    assert r.status_code == 200
    session = r.json()["session"]
    assert "Playwright" in session["context"]["cv_text"]
    assert "quality gates" in session["context"]["job_description"]
    assert session["messages"][0]["role"] == "assistant"


def test_study_session_ingests_topic(client):
    r = client.post(
        "/api/sessions",
        json={"mode": "study", "context": {"topic": "Self-attention", "study_text": "Queries keys and values."}},
    )
    assert r.status_code == 200
    ctx = r.json()["session"]["context"]
    assert ctx["topic"] == "Self-attention"
    assert "Queries" in ctx["study_text"]
