# Security and Trust Controls

## Implemented controls

- JWT access tokens with issuer and expiry checks.
- Password hashing using `pwdlib` recommended Argon2 parameters.
- Password setup through one-time invitation token hashes with expiry.
- Role-based dependencies for consequential routes.
- Group-scoped record checks on operational endpoints.
- Self-service member updates are limited to declared availability, work preference and language; skills and verified skills remain leader-controlled.
- Skill-specific FairWork allocations require leader-verified skills; unverified declarations are not treated as eligible capacity.
- Private file access is checked against group scope and the linked order, task, inspection or member record.
- Member endpoints restrict earnings to the authenticated member.
- Members cannot view group-wide settlement lines or approve a payout.
- Quotes lock after buyer acceptance.
- Allocation requires member acceptance and leader approval before progress is allowed.
- QC acceptance/rejection is human-reviewed.
- Accepted work creates task-linked ledger entries.
- Settlement approval quorum is recorded separately from payment reconciliation.
- File uploads are private, group-scoped, generated-name, size-limited and signature-checked.
- API error handler avoids sending internal exception details to clients.
- Authenticated API responses are not cached by the service worker.
- Production mode disables public Swagger, ReDoc and OpenAPI endpoints by default.
- Production startup refuses default secret, demo seed, SQLite or in-memory LangGraph checkpoint configuration.

## Security work required before a real pilot

1. Commission an application security review and penetration test.
2. Add login and invitation rate limits at the reverse proxy or API gateway; the sample app does not implement a distributed rate-limit store.
3. Review token storage. The SPA currently keeps the bearer token in browser local storage. A hardened production deployment should consider secure HttpOnly cookie sessions with CSRF protection or another reviewed token-storage pattern, plus a restrictive Content Security Policy.
4. Add a production secrets manager and rotate any secret that is ever exposed.
5. Enforce TLS, secure headers, strict CORS origins and trusted proxy configuration.
6. Configure PostgreSQL least-privilege roles, encryption at rest, point-in-time recovery and tested restore procedures.
7. Use durable private object storage for uploads in multi-instance deployments; scan files for malware before use.
8. Add export/delete workflows, data retention limits, consent records and privacy notices.
9. Obtain a qualified legal/privacy review for applicable Indian data protection and sectoral requirements.
10. Threat-model cross-group access before adding federation features.
11. Add independent transaction verification for any future payment provider.
12. Test all role combinations, tenant isolation, duplicate approvals, concurrent inspection and sync replay against PostgreSQL.

## Consequential actions

| Action | AI role | Required authority |
|---|---|---|
| Extract buyer order | Draft only | Leader confirms specification |
| Generate quote | Recommendation | Leader / authorised pricing role approves |
| Allocate tasks | Proposal | Member accepts and leader approves |
| Record task progress | Assist input | Authenticated assigned member or authorised coordinator |
| Quality acceptance | Evidence assistant | Authorised human inspector |
| Calculate earnings | Deterministic service | Uses accepted quantity × agreed rate |
| Draft settlement | Proposal | Finance/leader review |
| Execute payout | No AI authority | External authorised payment channel and group approval |

## Incident response

If credentials, member data or financial records may be exposed: disable the affected account/key, preserve logs, notify the project security lead, identify the group and records affected, follow the agreed incident plan and applicable legal notice duties, rotate credentials and document corrective actions. Do not silently edit or erase financial history; append corrective records.


## Local and production public preview modes

Local development may use `VITE_WORKSPACE_ENTRY_MODE=direct` with `ENVIRONMENT=development` and `DEMO_MODE=true` against synthetic records. This is not authentication.

For a production public preview, use `ENVIRONMENT=production`, `DEMO_MODE=false`, `SEED_DEMO=false` and `PUBLIC_WORKSPACE_MODE=true`. This creates a separate synthetic organisation and SHG group. Unauthenticated requests are mapped only to fixed public preview identities in that tenant and are limited to `GET`, `HEAD` and `OPTIONS`. State-changing operations require an authenticated JWT. Public visitors may inspect synthetic records but cannot update tasks, inventory, quality, member details or settlements. Account requests are collected separately.

Never add real SHG identities, private contact details, actual order contracts, member earnings or bank references to the public preview tenant. Real operations require authenticated accounts and the regular tenant and approval controls.
