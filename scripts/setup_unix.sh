#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

PYTHON=""
for candidate in python3.12 python3.11; do
  if command -v "$candidate" >/dev/null 2>&1; then PYTHON="$candidate"; break; fi
done
[[ -n "$PYTHON" ]] || { echo "Python 3.11 or 3.12 is required." >&2; exit 1; }
command -v node >/dev/null 2>&1 || { echo "Node.js 20+ is required." >&2; exit 1; }
"$PYTHON" -m venv .venv
.venv/bin/python -m pip install --upgrade pip
.venv/bin/python -m pip install -r backend/requirements.txt
if [[ ! -f backend/.env ]]; then
  SECRET="$(.venv/bin/python -c 'import secrets; print(secrets.token_urlsafe(48))')"
  sed "s/replace-with-a-unique-random-secret-at-least-32-characters/${SECRET}/" backend/.env.example > backend/.env
fi
if [[ ! -f frontend/.env ]]; then
  cp frontend/.env.example frontend/.env
elif ! grep -q '^VITE_WORKSPACE_ENTRY_MODE=' frontend/.env; then
  printf '\nVITE_WORKSPACE_ENTRY_MODE=direct\n' >> frontend/.env
fi
(cd frontend && npm install --no-audit --no-fund)
echo "Setup complete. Run scripts/run_all.sh."
