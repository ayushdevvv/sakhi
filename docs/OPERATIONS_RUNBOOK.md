# Operations Runbook

## Health checks

- `GET /health` confirms the API process is responding.
- `GET /health/ready` performs a database readiness query.
- Monitor HTTP 5xx, 401/403/404/409/422/413/415 rates, request duration and database connections.

## Daily operational checks

1. Review draft and quoted orders that have not been accepted.
2. Review pending member assignment acceptance.
3. Review tasks at risk and unresolved production blockers.
4. Resolve pending QC inspections before allowing further submissions on the same task.
5. Review inventory levels and negative/adjustment movements.
6. Review earnings entries and settlement drafts.
7. Ensure group quorum is reached before external payout.
8. Reconcile external payment references with bank/UPI statements.
9. Review agent traces for provider failures and unexpected output.
10. Confirm offline sync conflict queues are resolved on member devices.

## Backups

- PostgreSQL: automated daily backup and point-in-time recovery.
- File store: backup private uploads and metadata together.
- LangGraph checkpoints: include checkpoint DB in backup policy.
- Test restore to a separate environment; don't only monitor backup job success.

## Common incidents

### API returns 503 for invitation

Check SMTP host, port, TLS, credentials, verified sender and outbound network policy. Invitation tokens are single-use. If delivery fails, inspect whether transaction rolled back before retrying.

### API returns 503 for BHASHINI

Check inference key and provider-issued pipeline configuration. Confirm that the configured model supports the selected source/target languages and task. Don't place provider keys in frontend environment variables.

### OGD connector returns not configured

Confirm the live OGD resource identifier and API schema first. Do not guess or hard-code a resource ID from a dataset title.

### LangGraph run fails

Check the API logs for provider error category, PostgresSaver connectivity, checkpoint DB permissions and Groq configuration. Without Groq, order extraction should fall back to local rules; full graph still needs LangGraph dependencies installed.

### Offline mutation conflict

Do not silently replay a conflicting task update. Ask the member/leader to compare the task's current accepted state and decide whether a corrected quantity should be submitted online. Mutation IDs prevent duplicate accepted events.

### File unavailable

Check the `UPLOAD_DIR` mount, file metadata row, storage filename and persistent volume. A deployment with ephemeral local disk will lose uploads when instances are replaced.

## Financial reconciliation

At close of each order:

- Sum accepted task quantities × agreed task rate.
- Compare earnings ledger total to settlement lines.
- Confirm adjustments have approval and explanatory evidence.
- Confirm each member can view their own statement.
- Confirm settlement approval quorum and distinct approver identities.
- Only after the external payment has been completed, record the reference.
- Reconcile group liabilities and payout ledger entries.

Do not use the `mark-paid` route as an instruction to initiate funds transfer.
