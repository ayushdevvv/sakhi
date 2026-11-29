# Deployment Guide (No Docker)

## Supported topology

- Static React build served over HTTPS.
- FastAPI + Uvicorn API on a managed Python host or VM.
- PostgreSQL managed database.
- PostgreSQL LangGraph checkpoint database/schema with a restricted service role.
- Persistent private file storage.
- SMTP provider for invitations.

## 1. Provision services

Provision Python 3.11 or 3.12, Node 20+, PostgreSQL 15+, a TLS-enabled frontend domain, an API domain, persistent file storage and an SMTP sender. For production, the database user should have only the permissions required for application operation and migrations. Consider separate migration and runtime roles.

## 2. Configure backend environment

Copy `backend/.env.example` to `backend/.env` and set:

```dotenv
ENVIRONMENT=production
SECRET_KEY=<unique-random-secret-32-plus-characters>
ACCESS_TOKEN_EXPIRE_MINUTES=60
DATABASE_URL=postgresql+psycopg://APP_USER:APP_PASSWORD@DB_HOST:5432/sangath
CORS_ORIGINS=https://app.example.org
FRONTEND_URL=https://app.example.org
UPLOAD_DIR=/persistent/sangath/uploads
MAX_UPLOAD_MB=12
SEED_DEMO=false
DEMO_MODE=false
LANGGRAPH_CHECKPOINT_URL=postgresql://CHECKPOINT_USER:CHECKPOINT_PASSWORD@DB_HOST:5432/sangath_checkpoints?sslmode=require
SMTP_HOST=<smtp-host>
SMTP_PORT=587
SMTP_USER=<smtp-user>
SMTP_PASSWORD=<smtp-password>
SMTP_FROM=<verified-sender>
```

Optional integrations:

- `GROQ_API_KEY` and `GROQ_MODEL` for structured order extraction.
- `BHASHINI_INFERENCE_KEY` and provider-issued `BHASHINI_PIPELINE_CONFIG` for supported translation pipelines.
- `DATA_GOV_API_KEY` and verified `NRLM_RESOURCE_ID` for the OGD connector.

Never put backend secrets in `frontend/.env` or `VITE_` variables.

## 3. Install backend

From repository root (Windows PowerShell):

```powershell
py -3.12 -m venv .venv
# or: py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r backend\requirements.txt
```

macOS/Linux:

```bash
python3.12 -m venv .venv
# or: python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r backend/requirements.txt
```

## 4. Run database migrations

```powershell
cd backend
..\.venv\Scripts\python.exe -m alembic upgrade head
cd ..
```

If you use a separate LangGraph checkpoint database, grant the configured checkpoint user the privileges needed for LangGraph's checkpoint tables and verify connectivity at deployment time. The graph initialises its PostgresSaver schema when invoked.

## 5. Start Uvicorn

From the `backend` directory:

```powershell
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 2
```

Use the number of workers appropriate to the host. Configure a reverse proxy for TLS termination, body limits, request timeouts, rate limiting and trusted proxy headers. Avoid exposing the raw Uvicorn port publicly.

## 6. Build and publish frontend

From `frontend`:

```powershell
npm install
```

Create `frontend/.env.production` with the API base URL:

```dotenv
VITE_API_BASE=https://api.example.org/api/v1
VITE_WORKSPACE_ENTRY_MODE=account
VITE_SHOW_DEMO_ACCOUNTS=false
```

Then:

```powershell
npm run build
```

Publish `frontend/dist` to a static hosting service. Ensure SPA history fallback routes to `index.html`.

## 7. Persistence and backups

- Back up PostgreSQL with point-in-time recovery if available.
- Back up the private upload directory or use a durable object store adapter.
- Test restore into an isolated environment at least once before onboarding real groups.
- Keep LangGraph checkpoints under an explicit retention policy.

## 8. Release gates

- [ ] No demo users or seed data.
- [ ] Unique secret and restricted DB credentials.
- [ ] HTTPS and strict CORS.
- [ ] Alembic migration succeeds on a clean database.
- [ ] PostgreSQL concurrency tests pass.
- [ ] Checkpoint database persists workflow state after API restart.
- [ ] SMTP invitation test passes.
- [ ] Upload persistence and access-control tests pass.
- [ ] Backups and restore verified.
- [ ] Security review and privacy notice approved.
- [ ] Field usability test with actual SHG members.
- [ ] All demo and illustrative records replaced with clearly consented pilot data.
