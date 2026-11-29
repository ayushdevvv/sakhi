#!/usr/bin/env bash
set -euo pipefail

# Render start command. Apply schema migrations before the FastAPI startup hook
# seeds the isolated synthetic public workspace.
alembic upgrade head
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}"
