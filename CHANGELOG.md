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
- Kept JWT login for secured deployments when `VITE_WORKSPACE_ENTRY_MODE=account`.
- Restricts the no-login actor resolver to `ENVIRONMENT=development` and `DEMO_MODE=true`; production startup rejects this mode.

## 1.2.0 — Classy landing and direct role entry

- Replaced the default leader-first entry with a polished public landing page.
- Added four direct workspace choices: SHG Leader, SHG Member, Buyer and Federation / NGO.
- Added buyer and federation aggregate workspaces with role-scoped API access.
- Added in-workspace Create account request flow with coordinator verification.
- Added a role-aware default in the account request form.
- Added shared workspace return controls and removed obsolete preview and banner UI.
- Added workshop photography, responsive layouts, rounded controls and refined display typography.


## 1.3.0 — Public landing and route correction

- Root route now always renders the Sangath landing page when no authenticated user is active.
- Login is reserved for `/signin` and invitation links; a missing token no longer sends `/` to the sign-in screen.
- Direct role entry uses `VITE_WORKSPACE_ENTRY_MODE=direct`; secured deployments use `account`.
- Added addressable workspace URLs for leader sections, member, buyer and federation roles.
- Added browser back/forward restoration and route parser checks.
- Added `frontend/vercel.json` with Vite build settings and SPA history fallback.
- Added Vercel deployment instructions and explicit synthetic-data-only staging boundaries.
- Bumped service-worker cache to invalidate the previous app shell.


## 1.3.1 — Workspace boot and service-worker recovery

- Workspace URLs are pushed before the API session request so the user receives a meaningful loading or connection state.
- A failed direct-entry request now preserves the selected workspace URL and shows a retryable backend-connection screen instead of silently returning to the landing page.
- Added a 12-second timeout to workspace-session bootstrap requests.
- Improved backend and CORS diagnostics for missing or unreachable `VITE_API_BASE`.
- Reworked service worker to v3 so navigation and asset fetch failures always return a valid response; no more rejected `FetchEvent` from an empty cache fallback.
- Added `updateViaCache: none` service-worker update and no-cache response headers in `vercel.json`.
- Added a Vercel troubleshooting guide with the exact FastAPI health and demo-session checks.


## 2026-11-29 — Production public workspace entry

- Added `PUBLIC_WORKSPACE_MODE` for a separate synthetic production tenant.
- Added `/api/v1/workspace/session` and `X-Sangath-Workspace-Role`.
- Unauthenticated public workspace access is limited to GET, HEAD and OPTIONS; all business writes require JWT authentication.
- Added idempotent public preview seed identities with undisclosed random passwords.
- Added Render start script to run Alembic migrations before Uvicorn.
- Preserved the previous local development no-login mode and the old session/header aliases for backward compatibility.

## 2026-11-29 — Public workspace render fix

- Fixed the React render guard so a public workspace session can render without a bearer token. Public preview sessions are intentionally resolved by the backend role header and remain read-only.
- Persisted the selected public workspace role when restoring a direct workspace URL, ensuring subsequent API reads use the correct `X-Sangath-Workspace-Role` header.
- This fixes the case where `/api/v1/workspace/session` returned HTTP 200 but the UI immediately rendered the public landing page again.
