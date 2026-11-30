"""Seed the isolated SakhiSarthi demo tenant after database migrations.

Run from the backend directory so backend/.env is loaded:
    python ../scripts/seed-demo-accounts.py
For an explicitly approved production demo database:
    python ../scripts/seed-demo-accounts.py --confirm-production

The script creates synthetic records in the dedicated Udaan demo tenant. It
never creates tables or alters the schema; production migrations remain Alembic's job.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import inspect  # noqa: E402

from app.core.config import settings  # noqa: E402
from app.db.session import SessionLocal, engine  # noqa: E402
from app.main import seed_demo_data  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="Create the SakhiSarthi sample leader/member accounts.")
    parser.add_argument("--confirm-production", action="store_true", help="Confirm intentional synthetic tenant seeding in production.")
    args = parser.parse_args()

    if not settings.demo_accounts_enabled:
        print("Refusing to seed: set DEMO_ACCOUNTS_ENABLED=true in backend/.env first.", file=sys.stderr)
        return 2
    if settings.is_production and not args.confirm_production:
        print("Refusing to seed a production database without --confirm-production.", file=sys.stderr)
        return 2

    existing_tables = set(inspect(engine).get_table_names())
    required_tables = {"users", "organizations", "shg_groups", "member_profiles", "orders", "production_tasks"}
    missing = sorted(required_tables - existing_tables)
    if missing:
        print(f"Database schema is not ready. Run Alembic migrations first. Missing: {', '.join(missing)}", file=sys.stderr)
        return 2

    with SessionLocal() as db:
        seed_demo_data(db, public_preview=False)

    print("Sample workspaces are ready:")
    print("  Leader: leader@sakhisarthi.demo")
    print("  Member: member@sakhisarthi.demo")
    print("The sign-in cards use the dedicated synthetic Udaan tenant. No live group records are shared.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
