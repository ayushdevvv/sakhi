# Sangath

**Collective Work. Fair Earnings.**

Sangath is an order-to-earnings operating system for women-led Self-Help Group (SHG) enterprises. It helps a group receive bulk orders, cost them, check delivery capacity, allocate work, coordinate production, inspect quality, reconcile member earnings and prepare group-approved settlements.

This repository is a **production-oriented beta / venture foundation** built for the Tech4Bharat 2026 Problem Statement 8.1. It includes a runnable local demo and production deployment guardrails. It is not yet a certified banking, accounting, government or marketplace integration, and it must be field-validated before real SHG transactions are entrusted to it.

## Product modules

- **Order management:** buyer records, structured orders, quotation versions and order lifecycle.
- **TrueCost:** deterministic INR costing in integer paise, target gross margin and quote calculations.
- **Promise-to-Deliver:** capacity-aware order feasibility and delivery-risk simulation.
- **FairWork:** skill-aware, capacity-constrained task proposals. A member accepts their task and an authorised leader approves the allocation.
- **Production coordination:** task progress, blockers, notes and offline mutation replay.
- **Inventory:** receipt, issue, return, waste and adjustment movements with stock checks.
- **Quality-at-Source:** inspection submissions, human review, accepted/rejected quantity and rework state.
- **MyEarning Passbook:** private member earnings derived from accepted task quantities and agreed rates.
- **Settlement governance:** task-level settlement lines, approval quorum, payment reference reconciliation and audit trail.
- **Rescue Centre:** simulated delivery-risk review and consent-aware recovery suggestions.
- **Agentic workflows:** LangGraph workflow for Order Intelligence, Costing, FairWork, Production Recovery, Quality Copilot and Earnings & Settlement.
- **Rural-first member experience:** large controls, per-member language preference, browser speech playback and local task-progress queue.
- **Public programme context:** sourced national SHG indicators and a State/UT-wise SHE-LEAPS enterprise aggregate displayed separately from local operating records.

## Technology

| Layer | Technology |
|---|---|
| Web client | React 19, JSX, Vite, Lucide |
| API | Python 3.11+, FastAPI, Uvicorn |
| Data layer | SQLAlchemy 2, Alembic |
| Local database | SQLite |
| Production database | PostgreSQL + psycopg |
| Agent workflow | LangGraph, optional Groq structured extraction |
| Allocation and finance | Deterministic Python business services; integer paise |
| Offline client store | Dexie / IndexedDB, idempotent sync mutations |
| Language integration | Optional BHASHINI pipeline adapter |
| Public data | Configurable data.gov.in resource connector |

**No Docker is required or used.** Run the API with Uvicorn.

## Quick start on Windows 10/11

Prerequisites: Python 3.11 or 3.12, Node.js 20 or newer, npm and PowerShell.

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\setup_windows.ps1
.\scripts\run_all.ps1
```

The local app opens on the Sangath landing page. Choose **Join as SHG Leader**, **Join as SHG Member**, **Join as Buyer**, or **Join as Federation / NGO** to enter that workspace directly. Use **Switch workspace** to return to the landing page. Each workspace contains a **Create account** action; account requests are saved as pending and require coordinator verification before an account is activated.

Open: Web app <http://localhost:5173>, API <http://127.0.0.1:8000>, API docs <http://127.0.0.1:8000/docs>.

The public root always opens the Sangath landing page. The four role buttons enter the corresponding seeded workspace when direct entry is enabled; otherwise they open the verified account-request form. Workspace URLs support refresh and direct linking. For Vercel, set the project Root Directory to `frontend` and follow [Vercel deployment and route verification](docs/VERCEL_DEPLOYMENT.md).

### Local direct-entry mode

The default frontend configuration uses `VITE_WORKSPACE_ENTRY_MODE=direct` to provide direct role entry against seeded records. This is a development convenience, **not authentication**. A public hackathon preview must use a separate synthetic-data backend as described in `docs/VERCEL_DEPLOYMENT.md`. Never expose real member, buyer or financial data through direct role entry.

For a public hackathon staging deployment with direct role entry, use a separate synthetic-data backend and follow [Vercel deployment and route verification](docs/VERCEL_DEPLOYMENT.md). This is not a secured production mode. For a real production deployment, set `VITE_WORKSPACE_ENTRY_MODE=account`, `ENVIRONMENT=production`, `DEMO_MODE=false` and `SEED_DEMO=false`; use PostgreSQL, durable LangGraph checkpoints and the authenticated invitation/sign-in flow. Production startup rejects no-login mode. See [Deployment](docs/DEPLOYMENT.md) and [Security](docs/SECURITY.md).

### Create account flow

The in-workspace **Create account** button submits an onboarding request. It does not instantly provision access. A coordinator must verify the applicant and their SHG, federation or buyer organisation before an authorised invitation is issued.

## Production deployment (no Docker)

Production uses PostgreSQL and durable LangGraph checkpoints. Follow [Deployment](docs/DEPLOYMENT.md) exactly.

Minimum environment:

```dotenv
ENVIRONMENT=production
SECRET_KEY=<unique-random-secret-at-least-32-characters>
DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:5432/sangath
CORS_ORIGINS=https://your-frontend.example
FRONTEND_URL=https://your-frontend.example
SEED_DEMO=false
DEMO_MODE=false
LANGGRAPH_CHECKPOINT_URL=postgresql://USER:PASSWORD@HOST:5432/sangath_checkpoints?sslmode=require
UPLOAD_DIR=/persistent/sangath-uploads
```

Then run migrations from the `backend` directory:

```powershell
..\.venv\Scripts\python.exe -m alembic upgrade head
```

Start the API:

```powershell
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 2
```

Build the frontend:

```powershell
cd ..\frontend
npm run build
```

Serve `frontend/dist` using a static web host or reverse proxy. Terminate TLS at a trusted reverse proxy. Configure persistent storage and backups. See [Deployment](docs/DEPLOYMENT.md) and [Operations Runbook](docs/OPERATIONS_RUNBOOK.md).

## Real data: what is and is not included

Sangath deliberately separates three data classes:

1. **Public programme statistics:** sourced DAY-NRLM / PIB values and the public OGD catalogue metadata are included with source dates and caveats.
2. **Demo operating records:** SHG, member, buyer, order, inventory, task, earnings and settlement records are synthetic. They are labelled as demonstration data.
3. **Participating SHG records:** real member identities, skills, availability, work, earnings and buyer orders must be collected from a participating group with informed consent, a documented lawful purpose, appropriate notices and access controls. No personal SHG data is fabricated or silently imported.

The data.gov.in connector is configuration-based because the reviewed OGD catalogue does not expose a directly usable resource identifier on the public catalogue page. Set `DATA_GOV_API_KEY` and a **verified** `NRLM_RESOURCE_ID` only after confirming the resource identifier and schema with the OGD API metadata. It is not enabled by default. A separate 34-record State/UT table of enterprises registered on SHE-LEAPS is bundled as a public aggregate from the Ministry annexure (4 Aug 2026, Release ID 2294306), total 11,22,871. It is exposed at `GET /api/v1/public-data/state-enterprises` and displayed in Reports. It is not a member count, current activity measure, order-readiness measure or Sangath customer list.

No live LokOS, SHE-LEAPS, eSaras, GeM, ONDC or bank/UPI API credentials are bundled. The app can accept manually captured or structured data; official integrations require approved access and partner agreements.

See [Data Provenance](docs/DATA_PROVENANCE.md) and [Integrations](docs/INTEGRATIONS.md).

## Test and validation

Backend tests:

```powershell
cd backend
..\.venv\Scripts\python.exe -m pytest -q
```

Static checks:

```powershell
..\.venv\Scripts\python.exe -m compileall -q app tests
..\.venv\Scripts\python.exe -m ruff check app tests
```

Frontend build:

```powershell
cd ..\frontend
npm run build
```

Validation in the build environment: Python syntax compilation passed; `pytest` completed with 12 passed and 2 skipped; a fresh Alembic migration and an API smoke test passed; all frontend JS/JSX files passed a parser syntax check. The two skipped tests require `pwdlib` and LangGraph, and the isolated build environment could not reach npm/PyPI registries. A full backend dependency install, real LangGraph integration run and Vite production bundle therefore remain to be run on a network-enabled development machine. See [Build Validation](docs/BUILD_VALIDATION.md). Do not treat syntax validation as a deployable frontend build.

## Important operational boundaries

- AI-generated extraction is draft-only; a leader confirms order terms.
- Costing is deterministic. LLMs do not calculate money.
- FairWork proposals are bounded by the shared per-member capacity budget and require member acceptance and leader approval.
- Quality decisions are made by an authorised human inspector.
- Earnings are posted only for accepted quantities at agreed task rates.
- Corrections should be represented by explicit adjustment/reversal records, not edits to historical ledger entries.
- Settlements require configured group approval quorum.
- `mark-paid` records a reference for an externally executed payment. It **does not** transfer money.
- Offline mode queues task-progress changes only. Quote acceptance, allocation approval, QC review and payment actions require a live authorised API request.
- A single-group authorization model is implemented. Federation-wide access must not be enabled by assigning a role string; add explicit federation-to-group membership and test it first.

## Repository map

```text
backend/       FastAPI, SQLAlchemy models, Alembic, LangGraph agents and tests
frontend/      React JSX application, offline store, PWA shell and styles
data/          Public context metadata and clearly labelled sample templates
docs/          Product, architecture, data, security, deployment and field guides
scripts/       Windows and Unix setup / run scripts
```

## Team

Mandeep Singh · Ayush Dixit · Jitenshi Gautam · Palak Singh

## License

MIT for this starter repository unless a separate team or event policy requires a different project licence. Third-party packages and any partner datasets remain subject to their own licences and terms. Before publishing real SHG data or product photographs, secure the required permissions.


## If a role workspace does not open

The Vercel frontend cannot create a role workspace without a deployed FastAPI URL. Set `VITE_API_BASE=https://YOUR-API-HOST/api/v1` and `VITE_WORKSPACE_ENTRY_MODE=direct` in Vercel Production, then redeploy. The backend CORS allowlist must include `https://sakhixsetu.vercel.app`, and the synthetic preview backend must return a user from `/api/v1/workspace/session?role=leader`. The app now shows a connection screen with a retry action instead of remaining on the landing page. See `docs/VERCEL_DEPLOYMENT.md`.


## Production public workspace preview

For a read-only shared preview backed by synthetic data, see [`docs/RENDER_PUBLIC_WORKSPACE.md`](docs/RENDER_PUBLIC_WORKSPACE.md). Keep `DEMO_MODE=false` and `SEED_DEMO=false`; enable only `PUBLIC_WORKSPACE_MODE=true`.


For Render deployment, set the service root directory to `backend`, use `pip install -r requirements.txt` as the build command and `bash start_render.sh` as the start command. The start script runs Alembic migrations before Uvicorn. See `docs/RENDER_PUBLIC_WORKSPACE.md`.
