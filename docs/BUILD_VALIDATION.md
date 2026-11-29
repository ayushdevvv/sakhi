# Build Validation Record

This record separates checks completed in the isolated build environment from checks that still require package registry access, a fully installed dependency set or a real field pilot.

## Completed in this build

- Python `compileall` across the backend application and migrations.
- Backend tests: **12 passed, 2 skipped**. The skipped tests require `langgraph` and `pwdlib`, which are not installed in this environment.
- SQLite metadata smoke test: **22 tables** created, including `onboarding_requests`.
- TypeScript compiler JSX/parser validation for `App.jsx`, the landing page, account modal, role portals, navigation components, API client and offline queue.
- PostCSS parse of the complete stylesheet.
- Static visual review of the landing layout at desktop dimensions.
- Frontend route parser checks for landing, sign-in, leader sections, member, buyer and federation paths.
- `frontend/vercel.json` JSON, SPA rewrite and no-cache service-worker header validation.
- Service-worker v3 syntax validation; navigation failures return a safe offline response rather than rejecting the FetchEvent.
- Workspace-entry failure path now preserves the requested URL and renders a retryable connection screen when `VITE_API_BASE` is missing or FastAPI is unreachable.
- Workspace bootstrap requests have a 12-second timeout so a stalled backend cannot leave the visitor on an indefinite loading screen.
- TypeScript parser validation of all frontend JS/JSX source after the route correction.
- Windows setup script and run commands reviewed for the no-Docker local workflow.

## Not completed in this build

- `npm install` and `vite build`. The package registry could not be reached from this environment and the install timed out; package dependencies could not be fetched. The JSX parser check is not a substitute for a Vite production bundle.
- Live Vercel behaviour could not be verified from this environment. The site owner must add the deployed FastAPI URL as `VITE_API_BASE` in Vercel and redeploy.
- Full FastAPI application import and TestClient route smoke tests. The isolated environment lacks `pwdlib`; install `backend/requirements.txt` before exercising the application routes and password/security tests.
- LangGraph provider integration tests and durable checkpoint validation. The `langgraph` package and production checkpoint service are not available here.
- Production deployment against PostgreSQL, durable LangGraph Postgres checkpoints, object storage, TLS, reverse proxy, SMTP and backup/restore.
- BHASHINI speech pipeline validation. Provider keys and pipeline identifiers are not bundled.
- data.gov.in village-level API validation. The connector stays disabled until the team verifies the resource ID and schema.
- Official LokOS, SHE-LEAPS, eSaras, GeM, ONDC and banking/payment integrations. Credentials and partner authorisations were not provided.
- Field validation with SHG leaders and members. Local group, member, order, inventory, task and earnings records are synthetic and must not be represented as field results.

## Release position

The repository is a production-oriented beta foundation, not a production-certified service. Before using real member, buyer or financial information, install and test all dependencies, complete the frontend build, configure PostgreSQL and durable agent checkpoints, perform a security/privacy review, verify partner integrations and run a consent-based SHG field pilot. Do not use direct role entry with real SHG, buyer or financial data. Public hackathon previews must use only an isolated synthetic-data backend; secured production deployments must use authenticated accounts.
