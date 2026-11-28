from __future__ import annotations
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ENV_FILE = ROOT / "backend" / ".env"


def read_env(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists():
        return values
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


values = read_env(ENV_FILE)
values.update({key: value for key, value in os.environ.items() if key in {
    "ENVIRONMENT", "SECRET_KEY", "DATABASE_URL", "CORS_ORIGINS", "FRONTEND_URL",
    "SEED_DEMO", "DEMO_MODE", "LANGGRAPH_CHECKPOINT_URL", "SMTP_HOST", "SMTP_USER",
    "SMTP_PASSWORD", "SMTP_FROM", "UPLOAD_DIR"
}})
problems: list[str] = []
checks = {
    "ENVIRONMENT": values.get("ENVIRONMENT", "development").lower() == "production",
    "unique SECRET_KEY": bool(values.get("SECRET_KEY")) and len(values.get("SECRET_KEY", "")) >= 32 and not values.get("SECRET_KEY", "").startswith("CHANGE_ME"),
    "PostgreSQL DATABASE_URL": values.get("DATABASE_URL", "").startswith("postgresql+psycopg://"),
    "SEED_DEMO=false": values.get("SEED_DEMO", "true").lower() == "false",
    "DEMO_MODE=false": values.get("DEMO_MODE", "true").lower() == "false",
    "durable LangGraph checkpoint": values.get("LANGGRAPH_CHECKPOINT_URL", "").startswith("postgresql://"),
    "strict CORS origin": bool(values.get("CORS_ORIGINS")) and "*" not in values.get("CORS_ORIGINS", ""),
    "persistent upload directory configured": bool(values.get("UPLOAD_DIR")),
}
for name, passed in checks.items():
    print(f"{'PASS' if passed else 'FAIL'}  {name}")
    if not passed:
        problems.append(name)
if problems:
    print("\nProduction configuration is incomplete. No secret values were printed.")
    sys.exit(1)
print("\nProduction environment configuration checks passed. This does not replace security review, integration tests or infrastructure validation.")
