# Emma — Local AI Avatar Interview & Study Coach

A private, **100% free**, **100% local** English coach for Apple Silicon Macs. Emma sits across from you as a warm video-call portrait, runs a job interview or a Socratic study session, and scores content, voice, and presence — with no API keys and no cloud inference.

Designed for an **M4 Mac**, including **16 GB RAM**. Demo mode works immediately, even before you download Ollama or Kokoro weights.

![Live interview coach](docs/screenshots/01-live-interview-coach.png)

## What you can practice

1. **Job interview mode** — paste or upload a CV and a job description, or pick a preset such as *Senior Automation / AI Quality Engineer*. Emma asks behavioral and technical follow-ups, probes missing STAR pieces, and challenges vague answers.
2. **Study & deep-learn mode** — paste notes, upload markdown/text/PDF, or name a topic. Emma tests understanding, asks for examples and counterexamples, and tracks whether you are using the material.

After **End & review**, you get a coaching report covering **Content & Depth**, **Voice & Delivery**, and **Body Language & Presence**, plus drills and a local session history.

![Setup and context](docs/screenshots/02-setup-and-context.png)

![Coaching report](docs/screenshots/03-coaching-report.png)

## Mac M4 quickstart

```bash
git clone https://github.com/Doringber/traning.git
cd traning
chmod +x scripts/*.sh
./scripts/setup-mac.sh
./scripts/run.sh
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173).

### Model picks by RAM

| Mac memory | Ollama model | Notes |
| --- | --- | --- |
| 16 GB | `gemma3:4b` | Comfortable with the UI, MediaPipe, and TTS running together |
| 24 GB+ | `qwen2.5vl:7b` (default) | Vision-language model; Emma can glance at a webcam frame |

```bash
# 16 GB
OLLAMA_MODEL=gemma3:4b ./scripts/run.sh

# Force the rich offline demo coach (no model download)
COACH_MODE=demo ./scripts/run.sh
```

`scripts/setup-mac.sh` will:

- create a Python venv and install the FastAPI backend
- install Node dependencies for the studio UI
- detect Ollama and offer to pull `qwen2.5vl:7b` or `gemma3:4b`
- optionally download Kokoro-82M ONNX voice files
- install `mlx-whisper` on Apple Silicon (`darwin` / `arm64`)

## Architecture

```
apps/web   React + TypeScript + Vite + Tailwind
           Photorealistic Emma portrait (optional custom GLB via Three.js)
           MediaPipe Face / Pose / Hand landmarker in the browser
           Hands-free VAD, barge-in, push-to-talk, delivery metrics

apps/api   FastAPI + SQLite (data/coach.db)
           Ollama brain  →  demo coach fallback
           Kokoro-82M TTS →  browser Web Speech fallback
           mlx-whisper    →  faster-whisper → browser STT fallback
```

**Brain.** Conversation history, retrieved CV/JD or study chunks, live MediaPipe + voice metrics, and an optional webcam JPEG go to local Ollama (`http://localhost:11434`). If Ollama is offline, or `COACH_MODE=demo`, a local demo coach keeps the full UI and tests working.

**Avatar.** The default coach is a photorealistic video-call portrait of Emma, with speaking cross-fades, natural blinks, breathing, and listening nods. A custom `.glb` remains available as an optional 3D toggle.

**Vision.** `@mediapipe/tasks-vision` computes eye contact, posture, head stability/nods, expression, and hand activity at interactive rates on M4. If the camera is unavailable, a simulated presence overlay keeps the studio usable.

**Voice.** Hands-free VAD with barge-in (speaking over Emma stops playback) and push-to-talk. Live metrics: WPM, pause ratio, filler words (`um`, `uh`, `like`, `you know`, `basically`), and vocal energy consistency.

**Persistence.** Sessions, transcripts, metric timelines, and reports live in `data/coach.db`.

## Feature guide

- Top bar: mode switcher, session history, **End & review**
- Studio stage: live avatar + webcam picture-in-picture with landmark overlay
- Right panel: transcript, live metrics, CV/JD or study context
- Typed answers are supported if you prefer not to use the microphone
- First run: browser speech synthesis/recognition until Kokoro and Whisper are installed

## Development

```bash
# backend tests
cd apps/api && ../../.venv/bin/pytest -q

# frontend typecheck + production build
cd apps/web && npm run build
```

Health check: [http://127.0.0.1:8000/api/health](http://127.0.0.1:8000/api/health)

## Privacy

Everything stays on your machine: models, transcripts, webcam frames, and reports. No paid APIs. No account.

## License

Application code in this repository is provided for local personal use. Third-party models and runtimes (Ollama, Kokoro, Whisper, MediaPipe, Three.js) keep their own licenses.
