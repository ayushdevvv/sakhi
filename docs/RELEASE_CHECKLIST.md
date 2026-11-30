# Release Checklist

## Before a field pilot

- [ ] Install all backend and frontend requirements on a clean machine.
- [ ] Run `compileall`, `pytest`, `ruff` and `npm run build`.
- [ ] Run the API with Uvicorn and validate all main workflows through the UI.
- [ ] Test PostgreSQL migration and concurrency, not only SQLite.
- [ ] Validate tenant and role isolation, especially member-only earnings.
- [ ] Test duplicate sync mutation IDs and concurrent task progress.
- [ ] Test multiple QC batches, rejection/rework and overlapping submissions.
- [ ] Test settlement quorum with distinct approvers and repeated requests.
- [ ] Confirm upload path, extension/signature, size limits, private access and persistent storage.
- [ ] Configure and test backups and restore.
- [ ] Review JWT storage, CSP, rate limiting and security headers.
- [ ] Obtain field consent and privacy notice approval.
- [ ] Verify Bedrock, Transcribe, Polly and S3 permissions from the EC2 instance role.
- [ ] Restore a PostgreSQL backup from private S3 to a separate database and check records.
- [ ] Verify all public source values and provenance notes.
- [ ] Run accessibility and local-language testing with SHG members.
- [ ] Confirm no invented/illustrative data is shown as actual group performance.

## Before production go-live

- [ ] `ENVIRONMENT=production`
- [ ] `SEED_DEMO=false`
- [ ] `DEMO_MODE=false`
- [ ] Unique secret and restricted credentials
- [ ] PostgreSQL on EC2 and durable LangGraph checkpoints
- [ ] API docs disabled or protected
- [ ] Strict CORS and HTTPS
- [ ] Private S3 object/file storage
- [ ] Optional SES invitations tested with verified sender and recipient access
- [ ] CloudWatch logs, alerting and incident ownership in place
- [ ] Security and legal review completed
- [ ] User support and dispute resolution process documented
