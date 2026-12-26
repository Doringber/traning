#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [ ! -d "$ROOT/.venv" ]; then
  echo "Virtualenv missing. Run ./scripts/setup-mac.sh first."
  exit 1
fi

# shellcheck disable=SC1091
source "$ROOT/.venv/bin/activate"

export COACH_MODE="${COACH_MODE:-auto}"
export OLLAMA_MODEL="${OLLAMA_MODEL:-qwen2.5vl:7b}"
export PYTHONPATH="$ROOT/apps/api"

mkdir -p "$ROOT/data"

if [ ! -d "$ROOT/apps/web/node_modules" ]; then
  (cd "$ROOT/apps/web" && npm install)
fi

cleanup() {
  if [ -n "${API_PID:-}" ]; then kill "$API_PID" >/dev/null 2>&1 || true; fi
  if [ -n "${WEB_PID:-}" ]; then kill "$WEB_PID" >/dev/null 2>&1 || true; fi
}
trap cleanup EXIT INT TERM

echo "==> Starting FastAPI on http://127.0.0.1:8000  (COACH_MODE=$COACH_MODE)"
(cd "$ROOT/apps/api" && uvicorn app.main:app --host 127.0.0.1 --port 8000) &
API_PID=$!

echo "==> Starting studio UI on http://127.0.0.1:5173"
(cd "$ROOT/apps/web" && npm run dev -- --host 127.0.0.1 --port 5173) &
WEB_PID=$!

for i in $(seq 1 40); do
  if curl -sf http://127.0.0.1:8000/api/health >/dev/null && curl -sf http://127.0.0.1:5173 >/dev/null; then
    break
  fi
  sleep 0.4
done

URL="http://127.0.0.1:5173"
echo
echo "Emma is ready: $URL"
echo "Demo mode is automatic when Ollama is offline. Force it with COACH_MODE=demo ./scripts/run.sh"
if command -v open >/dev/null 2>&1; then
  open "$URL" || true
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$URL" >/dev/null 2>&1 || true
fi

wait
