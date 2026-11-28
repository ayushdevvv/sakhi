# Architecture

## System overview

```text
React JSX PWA
  ├─ Leader workspace
  ├─ Member portal
  ├─ Buyer / order workflows
  ├─ IndexedDB offline queue (task progress only)
  └─ API client (JWT in secured deployments; fixed demo-role header in local preview only)
          │ HTTPS in production
          ▼
FastAPI + Uvicorn
  ├─ Authentication and role checks (JWT in secured deployments; dev-only seeded demo actor in local preview)
  ├─ Group/tenant boundary checks
  ├─ Order and quotation services
  ├─ Production and inventory services
  ├─ Quality and financial ledger
  ├─ Settlement approval workflow
  ├─ Private file service
  ├─ LangGraph orchestration
  └─ External provider adapters
          │
          ├── SQLAlchemy 2 + Alembic ── PostgreSQL (production)
          │                         └── SQLite (local demo)
          ├── LangGraph PostgresSaver (production)
          ├── Local private file directory (persistent disk required)
          ├── Optional Groq structured extraction
          ├── Optional BHASHINI translation pipeline
          └── Optional data.gov.in resource connector
```

## Architectural choices

### Modular monolith

The core is a modular FastAPI application rather than early microservices. The first product needs strong transactional boundaries and simple deployment. Domain services are kept separate from agent orchestration so a model provider can be replaced without rewriting the business rules.

### Deterministic core, probabilistic assistant

- Costing uses integer paise and a fixed gross-margin equation.
- Allocation uses a deterministic, capacity-constrained proposal algorithm.
- QC acceptance is a human decision.
- Earnings are calculated from accepted task quantities and agreed task rates.
- Settlement quorum is checked in application logic and stored as approval rows.
- LLM extraction creates a draft only. Missing values are not invented intentionally and must be confirmed.

### Data isolation

Every operational row belongs to a group and organisation. Request handlers check the authenticated user's group before reading or mutating a record. Members are limited to their own tasks and earnings; group-level settlement totals are role-restricted. The `federation_admin` label does not grant cross-group access. Implement an explicit mapping table and security tests before enabling federation access.

### Offline behaviour

The PWA caches the app shell, not authenticated API responses. Dexie stores only queued task progress/blocker mutations. The backend applies idempotency keys, checks ownership, group and task approval state, and returns conflict statuses. Quotes, allocations, QC approvals and settlements require online API calls.

### Durable workflow state

Local development uses LangGraph `MemorySaver`. Production startup refuses to run without a PostgreSQL checkpointer URL. The graph records node traces and workflow outputs in the Sangath database. Configure and test checkpoint retention and database privileges before production.

## Order state model

```text
draft → quoted → accepted → in_production → quality_review
      → ready_for_dispatch → delivered → settled
```

The API restricts costing after quote acceptance and allocation generation until a quote is accepted. A complete dispatch and delivery lifecycle is represented in the product model and UI, but external courier integration and a buyer-side confirmation portal remain future integration work.

## Financial integrity

- Currency is stored in integer paise.
- Settlement lines are task-specific to avoid blending multiple piece rates.
- Payout rows are separate negative ledger entries.
- The `mark-paid` route records an external payment reference only.
- Never expose service-role credentials or database admin access to the browser.

## File handling

Private uploads are group-scoped, use generated storage names and validate declared MIME type, extension, size and basic file signatures. Images may be served inline; documents download as attachments. Local disk must be mounted persistently. For multi-instance deployment, replace this storage service with an authenticated private object store adapter and short-lived signed URLs.

## Observability

The current API includes health/readiness endpoints and audit events. Before production, wire structured application logs, request IDs, metrics, tracing, error reporting and alerts to the hosting provider or an OpenTelemetry-compatible stack.
