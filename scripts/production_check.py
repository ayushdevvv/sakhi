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


AWS_KEYS = {
    "ENVIRONMENT", "SECRET_KEY", "DATABASE_URL", "CORS_ORIGINS", "FRONTEND_URL",
    "SEED_DEMO", "DEMO_MODE", "PUBLIC_WORKSPACE_MODE", "LANGGRAPH_CHECKPOINT_URL",
    "LANGGRAPH_CHECKPOINT_ENABLED", "DATABASE_HOST", "DATABASE_PORT", "DATABASE_NAME",
    "DATABASE_USER", "DATABASE_PASSWORD", "AWS_REGION", "AWS_BEDROCK_ENABLED",
    "BEDROCK_MODEL_ID", "AWS_S3_BUCKET", "AWS_S3_PREFIX", "AWS_TRANSCRIBE_ENABLED",
    "AWS_TRANSCRIBE_ROLE_ARN", "AWS_POLLY_ENABLED", "AWS_SES_FROM_EMAIL",
}
values = read_env(ENV_FILE)
values.update({key: value for key, value in os.environ.items() if key in AWS_KEYS})

problems: list[str] = []
postgres_url = values.get("DATABASE_URL", "").startswith(("postgresql+psycopg://", "postgresql://"))
postgres_parts = all(values.get(key) for key in ("DATABASE_HOST", "DATABASE_NAME", "DATABASE_USER", "DATABASE_PASSWORD"))
postgres_configured = postgres_url or postgres_parts
checkpoint_url = values.get("LANGGRAPH_CHECKPOINT_URL", "").startswith("postgresql://")
checkpoint_derived = values.get("LANGGRAPH_CHECKPOINT_ENABLED", "true").lower() == "true" and postgres_configured

checks = {
    "ENVIRONMENT=production": values.get("ENVIRONMENT", "development").lower() == "production",
    "unique SECRET_KEY (32+ chars)": bool(values.get("SECRET_KEY")) and len(values.get("SECRET_KEY", "")) >= 32 and not values.get("SECRET_KEY", "").startswith("CHANGE_ME"),
    "PostgreSQL configured": postgres_configured,
    "SEED_DEMO=false": values.get("SEED_DEMO", "true").lower() == "false",
    "DEMO_MODE=false": values.get("DEMO_MODE", "true").lower() == "false",
    "PUBLIC_WORKSPACE_MODE=false": values.get("PUBLIC_WORKSPACE_MODE", "true").lower() == "false",
    "durable LangGraph checkpoint": checkpoint_url or checkpoint_derived,
    "strict CORS origin": bool(values.get("CORS_ORIGINS")) and "*" not in values.get("CORS_ORIGINS", ""),
    "Amazon Bedrock enabled": values.get("AWS_BEDROCK_ENABLED", "false").lower() == "true" and bool(values.get("BEDROCK_MODEL_ID")),
    "private S3 bucket configured": bool(values.get("AWS_S3_BUCKET")),
    "Amazon Transcribe enabled": values.get("AWS_TRANSCRIBE_ENABLED", "false").lower() == "true" and bool(values.get("AWS_TRANSCRIBE_ROLE_ARN")),
    "Amazon Polly enabled": values.get("AWS_POLLY_ENABLED", "false").lower() == "true",
}
for name, passed in checks.items():
    print(f"{'PASS' if passed else 'FAIL'}  {name}")
    if not passed:
        problems.append(name)

if problems:
    print("\nProduction configuration is incomplete. No secret values were printed.")
    sys.exit(1)
print("\nStatic production environment checks passed. AWS IAM permissions, service access, network, TLS and live inference still require deployment tests.")
