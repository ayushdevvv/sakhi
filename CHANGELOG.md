# Changelog

## 1.0.0-beta — 27 November 2026

- Initial production-oriented Sangath venture foundation.
- React JSX PWA, FastAPI, SQLAlchemy, Alembic and LangGraph workflows.
- Order, quotation, costing, allocation, production, inventory, QC, earnings and settlement flows.
- Group and role isolation, audit events, member invitations and private file uploads.
- Offline task progress queue with idempotent sync and local conflict retention.
- Public programme context and configurable OGD / BHASHINI / Groq adapters.
- Windows-first and Unix setup/run scripts without Docker.


## 1.1.0 — No-login local preview

- Default local frontend opens directly to the group overview; no login or OTP screen.
- Added a development-only seeded demo session endpoint and fixed demo-role header for API calls.
- Added direct leader/member experience switching from the workspace navigation.
- Removed sign-out controls from the local demo UI.
- Kept JWT login for secured deployments when `VITE_DEMO_MODE=false`.
- Explicitly restricts the no-login actor resolver to `ENVIRONMENT=development` and `DEMO_MODE=true`; production startup continues to reject demo mode.
