#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "==> Emma Local Coach — Mac setup"
echo "    Target: Apple Silicon, 100% local, \$0 API keys"

need() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Missing prerequisite: $1"
    return 1
  fi
}

need python3
need node
need npm

ARCH="$(uname -m)"
OS="$(uname -s)"
echo "    Detected $OS $ARCH"

if [ ! -d "$ROOT/.venv" ]; then
  python3 -m venv "$ROOT/.venv"
fi
# shellcheck disable=SC1091
source "$ROOT/.venv/bin/activate"
python -m pip install -U pip
pip install -r "$ROOT/apps/api/requirements.txt"

if [ "$OS" = "Darwin" ] && [ "$ARCH" = "arm64" ]; then
  echo "==> Installing mlx-whisper for Apple Silicon STT"
  pip install mlx-whisper || echo "mlx-whisper install failed; browser/faster-whisper fallback will be used"
else
  echo "==> Non-Apple-Silicon host: installing faster-whisper fallback"
  pip install faster-whisper || echo "faster-whisper install failed; browser STT fallback will be used"
fi

echo "==> Optional Kokoro neural TTS"
pip install kokoro-onnx || echo "kokoro-onnx install failed; browser speech fallback will be used"

mkdir -p "$ROOT/data/models"
KOKORO_ONNX="$ROOT/data/models/kokoro-v1.0.onnx"
KOKORO_VOICES="$ROOT/data/models/voices-v1.0.bin"
if [ ! -f "$KOKORO_ONNX" ] || [ ! -f "$KOKORO_VOICES" ]; then
  read -r -p "Download Kokoro-82M ONNX voice files (~80-300MB)? [Y/n] " ans || true
  ans="${ans:-Y}"
  if [[ "$ans" =~ ^[Yy]$ ]]; then
    curl -L --fail -o "$KOKORO_ONNX" "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx" || true
    curl -L --fail -o "$KOKORO_VOICES" "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin" || true
  fi
fi

echo "==> Frontend dependencies"
(cd "$ROOT/apps/web" && npm install)

if command -v ollama >/dev/null 2>&1; then
  echo "==> Ollama found"
  RAM_GB=16
  if [ "$OS" = "Darwin" ]; then
    RAM_GB=$(( $(sysctl -n hw.memsize) / 1024 / 1024 / 1024 ))
  fi
  echo "    RAM ≈ ${RAM_GB} GB"
  if [ "$RAM_GB" -ge 24 ]; then
    MODEL="qwen2.5vl:7b"
  else
    MODEL="gemma3:4b"
  fi
  read -r -p "Pull local model $MODEL now? [Y/n] " ans || true
  ans="${ans:-Y}"
  if [[ "$ans" =~ ^[Yy]$ ]]; then
    ollama pull "$MODEL" || true
    echo "Set OLLAMA_MODEL=$MODEL when running if you picked the smaller model."
  fi
else
  echo "==> Ollama not found. The app will start in demo coach mode."
  echo "    Install from https://ollama.com then: ollama pull qwen2.5vl:7b"
fi

echo
echo "Setup complete. Start with:  ./scripts/run.sh"
