## 2026-11-30 — AWS-native low-cost rebuild

- Replaced the previous ECS/Fargate + RDS + ALB backend baseline with one EC2 Graviton `t4g.medium` instance running FastAPI, LangGraph and PostgreSQL on encrypted gp3 EBS; Amplify remains the frontend host.
- Added private S3 for uploads, voice artifacts, release archives and daily PostgreSQL backups; added Secrets Manager and an EC2 IAM instance profile with temporary credentials.
- Made Amazon Bedrock Nova Lite the sole hosted LLM provider; removed Groq dependencies and all Groq runtime configuration.
- Replaced the previous voice adapter path with Amazon Transcribe input and Amazon Polly output; Kannada speech output is explicitly text-only.
- Removed BHASHINI, external mail/SMTP fallback, old Render/Vercel deployment paths, Fargate/RDS CloudFormation and the legacy ECS deployment script.
- Added CloudFormation, Systems Manager release scripts, private S3 backup/retention policy, CloudWatch logs and Amplify API-origin configuration helper.
- Explicitly documented the single-node pilot trade-off and the future migration path to managed/high-availability services.

# Changelog

## 1.5.0 — AWS-native agentic SHG operations (30 November 2026)

- Rebranded the application and PWA to SakhiSarthi.
- Added six specialised LangGraph agents with Amazon Bedrock structured reasoning, order extraction and image-evidence review; deterministic costing, allocation, QC acceptance and settlement rules remain authoritative.
- Added versioned multi-category production templates, BOM/operations/QC schemas, immutable order template snapshots and supplier quotation records/comparison.
- Added an AWS deployment baseline for Amplify, ECR, ECS Fargate, private RDS PostgreSQL, private S3, Bedrock IAM, Secrets Manager, ALB and CloudWatch without a NAT Gateway.
- Added optional Amazon SES invitation delivery with task-role permissions scoped to a verified sender identity; SMTP remains available as a fallback.
- Tightened FairWork availability: new member profiles start unavailable with zero capacity, members can declare today's availability after their capacity is configured, declarations expire at the next Asia/Kolkata business day, and leaders can update availability.
- Required an explicit planning window for FairWork allocation and production recovery; agent workflows no longer silently assume a seven-day horizon.
- Removed preset quantities and planning assumptions from new production/stock/QC forms; explicit values are required before actions are submitted.
- Scoped offline task mutations to the originating signed-in user and clear legacy unscoped mutations during IndexedDB migration.

## 1.4.0 — Authenticated accounts and community hiring (30 November 2026)

- Added self-service leader and independent-worker signup with Argon2 password hashing and signed JWT sessions.
- New leader signups receive a genuinely empty group workspace; independent workers start with a private profile and no invented jobs or earnings.
- Added member-submitted community feed, opt-in worker directory, editable profiles, work showcases and availability posts.
- Added persistent hiring applications with applicant withdrawal and employer review, accept and decline actions.
- Added a passbook sourced from actual ledger entries, with zero totals and an empty state for new accounts.
- Disabled demo seeding and public/direct workspace entry by default; buyer and federation accounts remain subject to organisation review.
- Refined dashboard empty states, loading indicators, premium toasts, typography, rounded controls and account-creation form feedback.
- Added community schema migrations and documented the remaining production release gates.

## 1.0.0-beta — 27 November 2026

- Initial production-oriented SakhiSarthi venture foundation.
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

- Root route now always renders the SakhiSarthi landing page when no authenticated user is active.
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
- Added `/api/v1/workspace/session` and `X-SakhiSarthi-Workspace-Role`.
- Unauthenticated public workspace access is limited to GET, HEAD and OPTIONS; all business writes require JWT authentication.
- Added idempotent public preview seed identities with undisclosed random passwords.
- Added Render start script to run Alembic migrations before Uvicorn.
- Preserved the previous local development no-login mode and the old session/header aliases for backward compatibility.

## 2026-11-29 — Public workspace render fix

- Fixed the React render guard so a public workspace session can render without a bearer token. Public preview sessions are intentionally resolved by the backend role header and remain read-only.
- Persisted the selected public workspace role when restoring a direct workspace URL, ensuring subsequent API reads use the correct `X-SakhiSarthi-Workspace-Role` header.
- This fixes the case where `/api/v1/workspace/session` returned HTTP 200 but the UI immediately rendered the public landing page again.
