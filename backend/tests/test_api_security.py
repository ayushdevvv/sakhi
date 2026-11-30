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
    headers = bearer(client, "member@sakhisarthi.demo", "Member@SakhiSarthi2026!")
    with SessionLocal() as db:
        other = db.scalar(select(User).where(User.email == "member2@sakhisarthi.demo"))
        assert other is not None
    response = client.get(f"/api/v1/earnings?member_id={other.id}", headers=headers)
    assert response.status_code == 403


def test_member_cannot_self_verify_skills_or_change_capacity(client: TestClient):
    headers = bearer(client, "member@sakhisarthi.demo", "Member@SakhiSarthi2026!")
    me = client.get("/api/v1/auth/me", headers=headers).json()
    response = client.patch(f"/api/v1/members/{me['id']}", headers=headers, json={"verified_skills": ["stitching"], "capacity_per_day": 500})
    assert response.status_code == 403


def test_member_cannot_inspect_another_members_task(client: TestClient):
    headers = bearer(client, "member@sakhisarthi.demo", "Member@SakhiSarthi2026!")
    with SessionLocal() as db:
        other_task = db.scalar(select(ProductionTask).join(User, ProductionTask.assigned_user_id == User.id).where(User.email == "member2@sakhisarthi.demo"))
        assert other_task is not None
    response = client.post(f"/api/v1/tasks/{other_task.id}/inspections", headers=headers, json={"submitted_quantity": 1})
    assert response.status_code == 403


def test_leader_dashboard_handles_sqlite_datetime_roundtrip(client: TestClient):
    headers = bearer(client, "leader@sakhisarthi.demo", "Leader@SakhiSarthi2026!")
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
    tasks = client.get("/api/v1/tasks/mine", headers={"X-SakhiSarthi-Demo-Role": "member"})
    assert tasks.status_code == 200, tasks.text
    dashboard = client.get("/api/v1/dashboard", headers={"X-SakhiSarthi-Demo-Role": "member"})
    assert dashboard.status_code == 403


def test_public_workspace_mode_is_read_only_and_uses_isolated_sample_tenant(client):
    from app.core.config import settings
    from app.main import seed_demo_data

    previous = settings.public_workspace_mode
    settings.public_workspace_mode = True
    try:
        with SessionLocal() as db:
            seed_demo_data(db, public_preview=True)

        session = client.get("/api/v1/workspace/session?role=leader")
        assert session.status_code == 200, session.text
        actor = session.json()
        assert actor["role"] == "leader"
        assert actor["public_preview"] is True
        assert actor["read_only"] is True

        headers = {"X-SakhiSarthi-Workspace-Role": "leader"}
        dashboard = client.get("/api/v1/dashboard", headers=headers)
        assert dashboard.status_code == 200, dashboard.text

        member_session = client.get("/api/v1/workspace/session?role=member")
        assert member_session.status_code == 200
        member_headers = {"X-SakhiSarthi-Workspace-Role": "member"}
        tasks = client.get("/api/v1/tasks/mine", headers=member_headers)
        assert tasks.status_code == 200, tasks.text

        # Shared public workspaces may read synthetic records but cannot mutate them.
        members = client.get("/api/v1/members", headers=headers)
        assert members.status_code == 200, members.text
        member_id = members.json()[0]["id"]
        blocked = client.patch(f"/api/v1/members/{member_id}", headers=headers, json={})
        assert blocked.status_code == 401
        assert "read-only" in blocked.json()["detail"].lower()
    finally:
        settings.public_workspace_mode = previous
