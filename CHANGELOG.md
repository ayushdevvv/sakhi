# Changelog

## 1.0.0-beta — 27 November 2026

- Initial production-oriented Sangath venture foundation.
- React JSX PWA, FastAPI, SQLAlchemy, Alembic and LangGraph workflows.
- Order, quotation, costing, allocation, production, inventory, QC, earnings and settlement flows.
- Group and role isolation, audit events, member invitations and private file uploads.
- Offline task progress queue with idempotent sync and local conflict retention.
- Public programme context and configurable OGD / BHASHINI / Groq adapters.
- Windows-first and Unix setup/run scripts without Docker.


## 1.1.0 — Local direct entry

- Added development-only direct entry without login or OTP.
- Added role-based local identity selection for workspace navigation.
- Kept JWT login for secured deployments when `VITE_DEMO_MODE=false`.
- Restricts the no-login actor resolver to `ENVIRONMENT=development` and `DEMO_MODE=true`; production startup rejects this mode.

## 1.2.0 — Classy landing and direct role entry

- Replaced the default leader-first entry with a polished public landing page.
- Added four direct workspace choices: SHG Leader, SHG Member, Buyer and Federation / NGO.
- Added buyer and federation aggregate workspaces with role-scoped API access.
- Added in-workspace Create account request flow with coordinator verification.
- Added a role-aware default in the account request form.
- Added shared workspace return controls and removed obsolete preview and banner UI.
- Added workshop photography, responsive layouts, rounded controls and refined display typography.
