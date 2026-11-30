"""Self-registration and community flows must start with genuine empty data."""
import uuid
import os
import tempfile
from pathlib import Path
import pytest

# These integration tests exercise the full FastAPI app and Argon2 password
# hashing. Keep the module skipped until the declared backend requirements are
# installed, matching the existing API security test policy.
pytest.importorskip("pwdlib")
pytest.importorskip("langgraph")

# Keep this integration module isolated from the legacy seeded API-security
# fixture, which uses its own temporary database path.
TEST_DB = Path(tempfile.gettempdir()) / f"sakhisarthi_community_pytest_{os.getpid()}.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client
    if TEST_DB.exists():
        TEST_DB.unlink()


def test_worker_registration_creates_jwt_and_empty_private_workspace(client):
    email = f"worker-{uuid.uuid4().hex[:10]}@example.test"
    response = client.post("/api/v1/auth/register", json={
        "full_name": "New Worker",
        "email": email,
        "password": "worker-pass-8",
        "role": "member",
    })
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["access_token"]
    assert body["user"]["role"] == "member"
    headers = {"Authorization": f"Bearer {body['access_token']}"}

    assert client.get("/api/v1/auth/me", headers=headers).status_code == 200
    feed = client.get("/api/v1/community/feed", headers=headers)
    assert feed.status_code == 200
    assert feed.json() == []
    directory = client.get("/api/v1/community/workers", headers=headers)
    assert directory.status_code == 200
    assert all(person["id"] != body["user"]["id"] for person in directory.json())
    passbook = client.get("/api/v1/community/passbook", headers=headers)
    assert passbook.status_code == 200
    assert passbook.json()["total_earned_paise"] == 0
    assert passbook.json()["total_paid_paise"] == 0
    assert passbook.json()["entries"] == []


def test_worker_can_publish_first_community_post(client):
    email = f"poster-{uuid.uuid4().hex[:10]}@example.test"
    registration = client.post("/api/v1/auth/register", json={
        "full_name": "Community Worker",
        "email": email,
        "password": "community-pass-8",
        "role": "member",
    })
    assert registration.status_code == 201, registration.text
    headers = {"Authorization": f"Bearer {registration.json()['access_token']}"}
    created = client.post("/api/v1/community/posts", headers=headers, json={
        "post_type": "work_showcase",
        "title": "Handmade cotton tote bags",
        "body": "I make reusable cotton bags and can take small batch orders.",
        "skills": ["stitching", "finishing"],
    })
    assert created.status_code == 201, created.text
    feed = client.get("/api/v1/community/feed", headers=headers)
    assert feed.status_code == 200
    assert len(feed.json()) == 1
    assert feed.json()[0]["title"] == "Handmade cotton tote bags"


def test_leader_registration_creates_an_empty_group(client):
    email = f"leader-{uuid.uuid4().hex[:10]}@example.test"
    response = client.post("/api/v1/auth/register", json={
        "full_name": "New Group Leader",
        "email": email,
        "password": "leader-pass-8",
        "role": "leader",
        "organization_name": "Nayi Disha Collective",
    })
    assert response.status_code == 201, response.text
    headers = {"Authorization": f"Bearer {response.json()['access_token']}"}
    dashboard = client.get("/api/v1/dashboard", headers=headers)
    assert dashboard.status_code == 200, dashboard.text
    metrics = dashboard.json()["metrics"]
    assert metrics["active_orders"] == 0
    assert metrics["total_members"] == 0
    assert metrics["accepted_units"] == 0
    assert dashboard.json()["orders"] == []


def test_registration_blocks_duplicate_email_and_privileged_self_signup(client):
    email = f"guard-{uuid.uuid4().hex[:10]}@example.test"
    payload = {"full_name": "Guard User", "email": email, "password": "guard-pass-8", "role": "member"}
    assert client.post("/api/v1/auth/register", json=payload).status_code == 201
    assert client.post("/api/v1/auth/register", json=payload).status_code == 409
    privileged = {**payload, "email": f"buyer-{uuid.uuid4().hex[:10]}@example.test", "role": "buyer"}
    assert client.post("/api/v1/auth/register", json=privileged).status_code == 422


def test_hiring_application_lifecycle_is_persisted_and_private(client):
    leader_email = f"hiring-{uuid.uuid4().hex[:10]}@example.test"
    worker_email = f"applicant-{uuid.uuid4().hex[:10]}@example.test"
    leader = client.post("/api/v1/auth/register", json={
        "full_name": "Hiring Lead", "email": leader_email,
        "password": "hiring-lead-pass", "role": "leader",
        "organization_name": "Hiring Collective",
    })
    worker = client.post("/api/v1/auth/register", json={
        "full_name": "Applicant Worker", "email": worker_email,
        "password": "applicant-pass-8", "role": "member",
    })
    assert leader.status_code == 201, leader.text
    assert worker.status_code == 201, worker.text
    leader_headers = {"Authorization": f"Bearer {leader.json()['access_token']}"}
    worker_headers = {"Authorization": f"Bearer {worker.json()['access_token']}"}

    created_post = client.post("/api/v1/community/posts", headers=leader_headers, json={
        "post_type": "hiring", "title": "Need stitching partners",
        "body": "Looking for skilled stitching workers for a small production batch.",
        "skills": ["stitching"],
    })
    assert created_post.status_code == 201, created_post.text
    post_id = created_post.json()["id"]
    submitted = client.post(f"/api/v1/community/posts/{post_id}/apply", headers=worker_headers, json={
        "message": "I have experience with stitching and finishing.",
    })
    assert submitted.status_code == 201, submitted.text

    incoming = client.get("/api/v1/community/applications", headers=leader_headers).json()["incoming"]
    outgoing = client.get("/api/v1/community/applications", headers=worker_headers).json()["outgoing"]
    assert len(incoming) == 1 and incoming[0]["applicant"]["full_name"] == "Applicant Worker"
    assert "email" not in incoming[0]["applicant"]
    assert len(outgoing) == 1 and outgoing[0]["status"] == "submitted"

    application_id = submitted.json()["id"]
    accepted = client.patch(f"/api/v1/community/applications/{application_id}", headers=leader_headers, json={"status": "accepted"})
    assert accepted.status_code == 200, accepted.text
    assert client.get("/api/v1/community/applications", headers=worker_headers).json()["outgoing"][0]["status"] == "accepted"
    forbidden = client.patch(f"/api/v1/community/applications/{application_id}", headers=worker_headers, json={"status": "declined"})
    assert forbidden.status_code == 403
