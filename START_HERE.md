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

Open:

- Frontend: http://localhost:5173
- Backend health: http://127.0.0.1:8000/health
- Development API docs: http://127.0.0.1:8000/docs

## 4. Demo accounts

| Role | Email | Password |
|---|---|---|
| Group leader | `leader@sangath.demo` | `Leader@Sangath2026!` |
| Treasurer | `treasurer@sangath.demo` | `Treasurer@2026!` |
| Member | `member@sangath.demo` | `Member@Sangath2026!` |
| Inspector | `inspector@sangath.demo` | `Inspector@2026!` |

All names, orders, task quantities, prices, skills, capacities and earnings in the seeded local demo are synthetic. They are only for testing workflows.

## 5. First walkthrough

1. Sign in as the leader and open the seeded cloth-bag order.
2. Review TrueCost and Promise-to-Deliver.
3. Generate a FairWork proposal. Skill-specific allocation uses leader-verified skills and respects one shared capacity budget per member.
4. Sign in as the member to accept an assignment and report progress.
5. Review submitted work as an inspector and make the human QC decision.
6. Open MyEarning Passbook as the member.
7. Draft and approve a settlement as authorised group roles. Record an external payment reference only after payment is made outside Sangath.
8. Open Reports to inspect public SHG programme context and the State/UT SHE-LEAPS enterprise table.

## Before using real SHG data

Read `docs/PRODUCTION_READINESS.md`, `docs/SECURITY.md`, `docs/DATA_PROVENANCE.md`, `docs/FIELD_PILOT.md` and `docs/DEPLOYMENT.md`. The project is not a certified banking or payroll service. No live LokOS, SHE-LEAPS, eSaras, GeM, ONDC, bank, UPI or data.gov.in village-resource credentials are bundled. Partner access, security review, PostgreSQL deployment, durable LangGraph checkpoints, privacy/consent procedures and field validation are required before a real pilot.
