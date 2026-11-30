#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[[ -x "$ROOT/.venv/bin/python" ]] || { echo "Run scripts/setup_unix.sh first." >&2; exit 1; }
[[ -d "$ROOT/frontend/node_modules" ]] || { echo "Run scripts/setup_unix.sh first." >&2; exit 1; }
cd "$ROOT"
(cd backend && ../.venv/bin/python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000) &
BACKEND_PID=$!
(cd frontend && npm run dev) &
FRONTEND_PID=$!
trap 'kill "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null || true' EXIT INT TERM
printf "SakhiSarthi web: http://localhost:5173\nAPI: http://127.0.0.1:8000\n"
wait
