#!/usr/bin/env bash
# Start MediFlow locally: API on :8000, web on :3000. Ctrl+C stops both.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"

cd "$ROOT/backend"
[ -d .venv ] || uv sync
[ -f mediflow.db ] || .venv/bin/python -m app.seed
.venv/bin/uvicorn app.main:app --reload --port 8000 &
API_PID=$!
trap 'kill $API_PID 2>/dev/null' EXIT

cd "$ROOT/frontend"
[ -d node_modules ] || npm install
npm run dev
