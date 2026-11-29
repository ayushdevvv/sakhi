# Start Sangath (Windows, no Docker)

Sangath is a React JSX + FastAPI application for women's SHG order fulfilment, production coordination and transparent earnings. The local application opens on a public landing page with four direct workspace choices.

## 1. Install prerequisites

- Python 3.11 or 3.12
- Node.js 20 or newer and npm
- Windows 10/11 with PowerShell

## 2. Setup once

Extract the ZIP, open PowerShell in the `Sangath_Production_Venture_Kit` folder, then run:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\setup_windows.ps1
```

This creates `.venv`, installs backend and frontend dependencies, and creates local environment files. It does not use Docker.

## 3. Run both applications

```powershell
.\scripts\run_all.ps1
```

Open:

- Web app: http://localhost:5173
- API health: http://127.0.0.1:8000/health
- API docs: http://127.0.0.1:8000/docs

## 4. Choose a workspace

The first page is the Sangath landing page. Choose one of the four roles and the application opens that workspace directly:

- **SHG Leader:** orders, members, allocation, production, quality, earnings and group operations.
- **SHG Member:** assigned work, progress updates and personal earnings.
- **Buyer:** submitted orders, production progress and delivery status.
- **Federation / NGO:** aggregate group and enterprise activity.

Inside each workspace, **Create account** opens the account request form. Submitting the form records a pending onboarding request. It does not create an active account automatically; an authorised coordinator must verify the person and group before issuing access.

Use **Switch workspace** to return to the landing page and select another role.

## 5. Local access mode and security

For a quick local walkthrough, the frontend uses `VITE_WORKSPACE_ENTRY_MODE=direct`. This provides direct role entry against seeded records. It is not authentication. A public hackathon preview may use a dedicated synthetic-data backend as described in `docs/VERCEL_DEPLOYMENT.md`; never connect it to real member, buyer or financial data.

For a real deployment, set `VITE_WORKSPACE_ENTRY_MODE=account`, `ENVIRONMENT=production`, `DEMO_MODE=false`, `SEED_DEMO=false`, use PostgreSQL, set a unique secret, enable durable LangGraph checkpoints and use the authenticated invitation and sign-in flow. Production startup refuses the local no-login mode. See `docs/DEPLOYMENT.md` and `docs/SECURITY.md`.

## 6. Data and integration boundaries

Sangath separates public programme context, synthetic local records and real participating-group records:

- Public programme statistics are sourced and dated in `docs/DATA_PROVENANCE.md`.
- The preloaded group, member, buyer, order, inventory, task and earnings records are synthetic local workspace records.
- Real member identities, skills, availability, work and earnings must only be entered after field consent, privacy notices, access controls and an approved deployment are in place.

No live LokOS, SHE-LEAPS, eSaras, GeM, ONDC, bank, UPI or BHASHINI partner credentials are bundled. Integrations require approved access and partner agreements. The OGD village dataset connector remains disabled until its resource identifier and schema are verified.

## 7. Tests and build

Backend tests:

```powershell
cd backend
..\.venv\Scripts\python.exe -m pytest -q
```

Frontend production bundle:

```powershell
cd ..\frontend
npm run build
```

The package includes test and build notes in `docs/BUILD_VALIDATION.md`. Install dependencies from a network-enabled machine before running the frontend build.

## Team

Mandeep Singh · Ayush Dixit · Jitenshi Gautam · Palak Singh


## Direct workspace entry troubleshooting

The public landing page does not need the backend. The four Join buttons require a reachable FastAPI backend. In Vercel Production, set `VITE_API_BASE=https://YOUR-API-HOST/api/v1` and `VITE_WORKSPACE_ENTRY_MODE=direct`, then redeploy. Check `https://YOUR-API-HOST/health` and `https://YOUR-API-HOST/api/v1/workspace/session?role=leader` first. The backend CORS allowlist must include `https://sakhixsetu.vercel.app`. See `docs/VERCEL_DEPLOYMENT.md` for the exact checklist.


## Production shared workspace preview

For the public role buttons on Render, keep `ENVIRONMENT=production`, `DEMO_MODE=false` and `SEED_DEMO=false`, then set `PUBLIC_WORKSPACE_MODE=true`. Ensure `LANGGRAPH_CHECKPOINT_URL` is configured and `alembic upgrade head` runs before Uvicorn starts. This mode seeds a separate synthetic tenant and allows unauthenticated reads only. See `docs/RENDER_PUBLIC_WORKSPACE.md`.


### Render production preview deployment

For the separate read-only public workspace, set Render Root Directory to `backend`, Build Command to `pip install -r requirements.txt`, and Start Command to `bash start_render.sh`. Configure `PUBLIC_WORKSPACE_MODE=true` while keeping `ENVIRONMENT=production`, `DEMO_MODE=false` and `SEED_DEMO=false`. See `docs/RENDER_PUBLIC_WORKSPACE.md` for all required variables and verification URLs.
