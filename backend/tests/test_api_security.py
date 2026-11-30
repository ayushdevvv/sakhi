"""API security smoke tests. Run after installing backend requirements."""
import os
from pathlib import Path

import pytest

pytest.importorskip("pwdlib")
pytest.importorskip("langgraph")

# These must be set before importing app.main, because Settings and the engine
# are constructed at module import time.
TEST_DB = Path(os.environ["DATABASE_URL"].removeprefix("sqlite:///"))

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import select  # noqa: E402

from app.main import app  # noqa: E402
from tests_support import seed_test_workspace  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.session import SessionLocal, engine  # noqa: E402
from app.models.entities import ProductionTask, User  # noqa: E402


@pytest.fixture(scope="module")
def client():
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_test_workspace(db)
    with TestClient(app) as test_client:
        yield test_client
    if TEST_DB.exists():
        TEST_DB.unlink()


def bearer(client: TestClient, email: str, password: str) -> dict[str, str]:
    response = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_member_cannot_view_another_members_earnings(client: TestClient):
    headers = bearer(client, "member@test.sakhisarthi.invalid", "Member@SakhiSarthi2026!")
    with SessionLocal() as db:
        other = db.scalar(select(User).where(User.email == "member2@test.sakhisarthi.invalid"))
        assert other is not None
    response = client.get(f"/api/v1/earnings?member_id={other.id}", headers=headers)
    assert response.status_code == 403


def test_member_cannot_self_verify_skills_or_change_capacity(client: TestClient):
    headers = bearer(client, "member@test.sakhisarthi.invalid", "Member@SakhiSarthi2026!")
    me = client.get("/api/v1/auth/me", headers=headers).json()
    response = client.patch(f"/api/v1/members/{me['id']}", headers=headers, json={"verified_skills": ["stitching"], "capacity_per_day": 500})
    assert response.status_code == 403


def test_member_cannot_inspect_another_members_task(client: TestClient):
    headers = bearer(client, "member@test.sakhisarthi.invalid", "Member@SakhiSarthi2026!")
    with SessionLocal() as db:
        other_task = db.scalar(select(ProductionTask).join(User, ProductionTask.assigned_user_id == User.id).where(User.email == "member2@test.sakhisarthi.invalid"))
        assert other_task is not None
    response = client.post(f"/api/v1/tasks/{other_task.id}/inspections", headers=headers, json={"submitted_quantity": 1})
    assert response.status_code == 403


def test_leader_dashboard_handles_sqlite_datetime_roundtrip(client: TestClient):
    headers = bearer(client, "leader@test.sakhisarthi.invalid", "Leader@SakhiSarthi2026!")
    response = client.get("/api/v1/dashboard", headers=headers)
    assert response.status_code == 200, response.text
    assert "active_orders" in response.json().get("metrics", {})


def test_private_workspace_requires_authentication(client: TestClient):
    for path in ("/api/v1/dashboard", "/api/v1/tasks/mine", "/api/v1/earnings"):
        response = client.get(path)
        assert response.status_code == 401, (path, response.text)


def test_removed_public_entry_routes_are_not_available(client: TestClient):
    for path in ("/api/v1/demo/session?role=leader", "/api/v1/workspace/session?role=leader"):
        response = client.get(path)
        assert response.status_code == 404, (path, response.text)

def test_quality_eligible_tasks_returns_only_unaccepted_completed_work(client: TestClient):
    leader_headers = bearer(client, "leader@test.sakhisarthi.invalid", "Leader@SakhiSarthi2026!")
    response = client.get("/api/v1/quality/eligible-tasks", headers=leader_headers)
    assert response.status_code == 200, response.text
    rows = response.json()
    assert rows
    assert all(row["completed_quantity"] > row["accepted_quantity"] for row in rows)
    assert all(row["order_id"] and row["order_code"] and row["product_name"] for row in rows)

    member_headers = bearer(client, "member@test.sakhisarthi.invalid", "Member@SakhiSarthi2026!")
    forbidden = client.get("/api/v1/quality/eligible-tasks", headers=member_headers)
    assert forbidden.status_code == 403



def test_order_register_uses_bounded_database_queries(client: TestClient):
    """The order register query count must not grow once per order."""
    headers = bearer(client, "leader@test.sakhisarthi.invalid", "Leader@SakhiSarthi2026!")
    statements: list[str] = []

    def record_select(_conn, _cursor, statement, _parameters, _context, _executemany):
        if statement.lstrip().lower().startswith("select"):
            statements.append(statement)

    from sqlalchemy import event

    event.listen(engine, "before_cursor_execute", record_select)
    try:
        response = client.get("/api/v1/orders", headers=headers)
    finally:
        event.remove(engine, "before_cursor_execute", record_select)

    assert response.status_code == 200, response.text
    rows = response.json()
    assert len(rows) >= 2
    assert all({"id", "order_code", "buyer_name", "completion_pct"} <= row.keys() for row in rows)
    assert len(statements) <= 12, f"Order register executed {len(statements)} SELECT statements for {len(rows)} orders"


def test_dashboard_uses_bounded_database_queries(client: TestClient):
    """Dashboard reads related orders, tasks and people in batches."""
    headers = bearer(client, "leader@test.sakhisarthi.invalid", "Leader@SakhiSarthi2026!")
    statements: list[str] = []

    def record_select(_conn, _cursor, statement, _parameters, _context, _executemany):
        if statement.lstrip().lower().startswith("select"):
            statements.append(statement)

    from sqlalchemy import event

    event.listen(engine, "before_cursor_execute", record_select)
    try:
        response = client.get("/api/v1/dashboard", headers=headers)
    finally:
        event.remove(engine, "before_cursor_execute", record_select)

    assert response.status_code == 200, response.text
    body = response.json()
    assert "metrics" in body and "orders" in body and "tasks_at_risk" in body
    assert len(statements) <= 14, f"Dashboard executed {len(statements)} SELECT statements for the seeded group"
