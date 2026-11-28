# Start Sangath (Windows, no Docker)

Sangath is a production-oriented beta foundation for Tech4Bharat 2026, Problem Statement 8.1. Start with the synthetic demo workspace; do not enter real member or earnings data until the production release gates and field consent process are complete.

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

This creates `.venv`, installs backend and frontend dependencies, and creates local development environment files. It does not use Docker.

## 3. Run both apps

```powershell
.\scripts\run_all.ps1
```

The default local build has **no login or OTP screen**. It opens directly to the group overview using a clearly labelled synthetic demo workspace.

Open:

- Frontend: http://localhost:5173
- Backend health: http://127.0.0.1:8000/health
- Development API docs: http://127.0.0.1:8000/docs

## 4. Switch between the leader and member experiences

- The app opens as the seeded group leader on the Overview page.
- In the left sidebar, choose **Preview member experience** to open the member app directly.
- Choose **Leader view** in the member header to return to the group workspace.
- The same synthetic group and member records are used across both views.

This no-login mode is only for local development (`ENVIRONMENT=development`, `DEMO_MODE=true`, `VITE_DEMO_MODE=true`). It uses a fixed demo role header, not real authentication. Never expose it publicly or enter real personal or financial data.

## Before using real SHG data

Read `docs/PRODUCTION_READINESS.md`, `docs/SECURITY.md`, `docs/DATA_PROVENANCE.md`, `docs/FIELD_PILOT.md` and `docs/DEPLOYMENT.md`. The project is not a certified banking or payroll service. No live LokOS, SHE-LEAPS, eSaras, GeM, ONDC, bank, UPI or data.gov.in village-resource credentials are bundled. Partner access, security review, PostgreSQL deployment, durable LangGraph checkpoints, privacy/consent procedures and field validation are required before a real pilot.
