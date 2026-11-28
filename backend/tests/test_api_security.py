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
from app.db.session import SessionLocal  # noqa: E402
from app.models.entities import ProductionTask, User  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client
    if TEST_DB.exists():
        TEST_DB.unlink()


def bearer(client: TestClient, email: str, password: str) -> dict[str, str]:
    response = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_member_cannot_view_another_members_earnings(client: TestClient):
    headers = bearer(client, "member@sangath.demo", "Member@Sangath2026!")
    with SessionLocal() as db:
        other = db.scalar(select(User).where(User.email == "member2@sangath.demo"))
        assert other is not None
    response = client.get(f"/api/v1/earnings?member_id={other.id}", headers=headers)
    assert response.status_code == 403


def test_member_cannot_self_verify_skills_or_change_capacity(client: TestClient):
    headers = bearer(client, "member@sangath.demo", "Member@Sangath2026!")
    me = client.get("/api/v1/auth/me", headers=headers).json()
    response = client.patch(f"/api/v1/members/{me['id']}", headers=headers, json={"verified_skills": ["stitching"], "capacity_per_day": 500})
    assert response.status_code == 403


def test_member_cannot_inspect_another_members_task(client: TestClient):
    headers = bearer(client, "member@sangath.demo", "Member@Sangath2026!")
    with SessionLocal() as db:
        other_task = db.scalar(select(ProductionTask).join(User, ProductionTask.assigned_user_id == User.id).where(User.email == "member2@sangath.demo"))
        assert other_task is not None
    response = client.post(f"/api/v1/tasks/{other_task.id}/inspections", headers=headers, json={"submitted_quantity": 1})
    assert response.status_code == 403


def test_leader_dashboard_handles_sqlite_datetime_roundtrip(client: TestClient):
    headers = bearer(client, "leader@sangath.demo", "Leader@Sangath2026!")
    response = client.get("/api/v1/dashboard", headers=headers)
    assert response.status_code == 200, response.text
    assert "active_orders" in response.json().get("metrics", {})


def test_demo_workspace_opens_without_login(client: TestClient):
    session = client.get("/api/v1/demo/session?role=leader")
    assert session.status_code == 200, session.text
    assert session.json()["role"] == "leader"
    dashboard = client.get("/api/v1/dashboard")
    assert dashboard.status_code == 200, dashboard.text


def test_demo_role_header_switches_to_member_scope(client: TestClient):
    session = client.get("/api/v1/demo/session?role=member")
    assert session.status_code == 200, session.text
    assert session.json()["role"] == "member"
    tasks = client.get("/api/v1/tasks/mine", headers={"X-Sangath-Demo-Role": "member"})
    assert tasks.status_code == 200, tasks.text
    dashboard = client.get("/api/v1/dashboard", headers={"X-Sangath-Demo-Role": "member"})
    assert dashboard.status_code == 403
