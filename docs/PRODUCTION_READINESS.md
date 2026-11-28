# Production Readiness Statement

Sangath is a **production-oriented beta foundation**, not a certified production service. The repository includes business workflows, role boundaries, audit records, migrations, operational documentation and tests, but a real pilot must pass the gates below.

## Implemented in this repository

- FastAPI API served with Uvicorn; no Docker dependency.
- SQLAlchemy models and Alembic schema migration.
- SQLite for local demo; PostgreSQL required by the production startup guard.
- JWT authentication and Argon2 password hashing through `pwdlib`.
- Group-scoped role checks for leader, treasurer, production coordinator, inspector and member roles.
- Deterministic costing in integer paise.
- FairWork proposals with shared member-capacity budgets, skill signals and human approvals.
- Production task event history and idempotent offline progress mutations.
- Inventory movement ledger and stock validation.
- Human-reviewed QC and task-linked earnings records.
- Immutable earning and payout ledger entries, settlement quorum and external payment-reference reconciliation.
- LangGraph workflows with local in-memory checkpointing and optional PostgreSQL checkpointing.
- Private, group-scoped uploads with type, signature and size checks.
- Sourced national public programme indicators separated from private operating data.
- Run scripts for Windows and Unix, tests, architecture, security and field-pilot documentation.

## Not yet implemented or independently validated

- No production LokOS, SHE-LEAPS, eSaras, GeM, ONDC, bank or UPI integration credentials are bundled.
- The data.gov.in NRLM resource identifier must be confirmed from current catalogue/API metadata before enabling the connector.
- BHASHINI text translation requires an approved inference key and provider-issued pipeline configuration. Production ASR/TTS is not provisioned by this repository. Browser speech input/output depends on the user's browser and its speech service.
- Groq order extraction is optional, draft-only and requires a provider key and data-processing review.
- The application does not initiate bank or UPI transfers. The treasurer records an externally completed payment reference after group approval.
- The local demo has synthetic members, buyers, orders, capacities, task events and earnings. These records are never real SHG data.
- The deterministic FairWork optimiser is an explainable heuristic, not a mathematically proven global optimum. Capacity units and fairness policies must be calibrated with SHG members.
- The local file store is suitable for a single persistent host. Multi-instance deployment needs a private object-storage adapter, malware scanning and retention policy.
- The SPA stores its bearer token in local storage. Review the documented hardened session approach and CSP before exposing the app publicly.
- Distributed rate limiting, independent security testing, backups/restore, monitoring, privacy/legal review, and PostgreSQL concurrency testing remain deployment gates.

## Required release gates before a live SHG pilot

1. Install backend and frontend dependencies on a clean, network-enabled machine.
2. Run `pytest`, `ruff`, `compileall` and `npm run build`.
3. Run an end-to-end workflow with the actual PostgreSQL database and Alembic migrations.
4. Test cross-group isolation and every role/action combination.
5. Run concurrency tests for allocation, task progress, inspections, inventory movements, settlement approval and offline replay.
6. Verify all demo records are disabled and removed from the production database.
7. Configure HTTPS, strict CORS, reverse-proxy limits, distributed login/invitation rate limits and secrets management.
8. Configure persistent encrypted database and file storage, backup and tested restore.
9. Complete privacy notices, informed consent, retention/deletion rules, grievance route and legal review.
10. Conduct field testing with SHG members in their chosen language and with shared-device/non-smartphone alternatives.
11. Confirm all supplier/API access and data-sharing permissions in writing.
12. Only then onboard real orders, work records or earnings.

A green test result is not a substitute for these controls. Do not describe Sangath as deployed, government-connected, payment-enabled or proven to increase SHG income until those outcomes have been verified.


## Verified data and integration status

Public DAY-NRLM / PIB context is bundled with source dates and caveats in `data/public_programme_context.json`. It is display context only. All seeded group, member, buyer, order, inventory, task, QC and earning records are synthetic. The OGD village-level SHG dataset is listed in the catalogue, but the reviewed catalogue page did not provide a confirmed resource identifier; the API connector remains disabled until a verified `NRLM_RESOURCE_ID` and API key are supplied. No LokOS, SHE-LEAPS, eSaras, GeM, ONDC or payment-provider credentials are bundled.

FairWork eligibility for skill-specific stages uses leader-verified skills, not self-declared skills. A stage with no verified candidates remains unallocated and creates a capacity/verification warning for the leader.
