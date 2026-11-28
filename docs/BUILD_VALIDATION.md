# Build Validation Record

This record distinguishes checks actually completed in the build environment from checks that still require a network-enabled team environment or a real pilot.

## Completed in the build environment

- Python `compileall` across backend application modules, backend tests and scripts.
- Backend test suite: 12 passed, 2 skipped in the isolated build container. Deterministic business-service tests cover costing in integer paise, shared capacity constraints, leader-verified skill eligibility and other business invariants. Public-data tests reconcile the State/UT dataset.
- Public data integrity tests for the 34 State/UT SHE-LEAPS records and their 1,122,871 aggregate total.
- CSV and JSON public dataset reconciliation. The CSV includes 34 State/UT rows plus a total row; the JSON API payload contains 34 State/UT rows and a separately calculated total.
- Alembic migration smoke test against a fresh SQLite database.
- FastAPI smoke checks passed using test-only stubs for `pwdlib` and LangGraph because those packages are unavailable in the isolated build container. In local demo mode, `/demo/session?role=leader` and the leader dashboard work without a bearer token; `X-Sangath-Demo-Role: member` resolves the member task view, while a member is correctly denied the leader dashboard. With `DEMO_MODE=false`, the demo session endpoint returns 404 and protected dashboard routes return 401. The API has 52 registered routes after adding the demo-session endpoint.
- Frontend App, API client, offline queue and Sidebar `.js` / `.jsx` files passed TypeScript parser syntax checks after the no-login change. This is a syntax check only, not a Vite production bundle.
- SQLite date normalization was corrected after the route smoke test exposed a naive/aware datetime subtraction issue.

## Not completed here

- Full install of `backend/requirements.txt` and a full LangGraph integration test. The build container did not have `pwdlib` or `langgraph` installed and package registry access was unavailable; two tests remain skipped until these dependencies are installed.
- `npm install` and `vite build`. The npm install attempt timed out in the build container. Run the provided setup script on a network-enabled machine and then execute `npm run build`; the TypeScript JSX parser check does not replace this.
- Production deployment validation against PostgreSQL, durable LangGraph Postgres checkpoints, object storage, TLS, reverse proxy, email provider and backups.
- BHASHINI server-side voice pipeline validation. Provider keys and pipeline IDs are not bundled.
- data.gov.in village-level API validation. The OGD catalogue reviewed did not expose a verified resource ID/download URL. The connector remains disabled until the team confirms it.
- Official LokOS, SHE-LEAPS, eSaras, GeM, ONDC and payment integrations. No credentials or authorised integration contracts were provided.
- Field validation with SHG leaders and members. The seeded group and all operating records are synthetic demo data.

## Release position

The ZIP is a production-oriented beta foundation with security and operational guardrails. It is **not a production-certified deployment** and must not be used for real payroll, banking or sensitive member data until the release checklist, security review, integration approvals and field pilot are completed.
