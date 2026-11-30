# Operations Runbook — AWS EC2 Pilot

## Health and service status

Use Systems Manager Session Manager to connect. Avoid enabling public SSH unless required; if enabled, restrict it to a single administrator CIDR.

```bash
sudo systemctl status sakhisarthi postgresql caddy
curl -fsS http://127.0.0.1:8000/health
curl -fsS http://127.0.0.1:8000/health/ready
sudo journalctl -u sakhisarthi -n 100 --no-pager
sudo tail -n 100 /var/log/sakhisarthi/api.log
```

## Bedrock failures

Check the active model ID, region, account model access, APAC inference-profile availability, EC2 instance profile and CloudWatch/CloudTrail error details. Do not add a Groq or other external LLM fallback. Domain calculations should remain deterministic even when Bedrock is temporarily unavailable, but production readiness requires configured Bedrock.

## Voice failures

Transcribe needs permission to start/describe the job and the Transcribe data-access role to read input/write transcript objects in the private bucket. Check `AWS_TRANSCRIBE_ROLE_ARN`, object key/prefix, supported locale and job state. Polly supports Hindi and Indian English in this release; a Kannada speech request should return an explicit unsupported response while Kannada text remains available.

## Database and migrations

The PostgreSQL server runs locally on EC2 and listens on loopback. Do not open TCP 5432 in the security group. Migrations run from the production release using `/etc/sakhisarthi/sakhisarthi.env`; do not stamp Alembic heads or run migrations against a guessed SQLite default. Inspect the current schema and migration table before any repair.

## Backup and restore

A daily custom-format `pg_dump` is copied to the private S3 bucket. Run a backup manually with:

```bash
sudo /usr/local/sbin/sakhisarthi-db-backup
```

Before restore, take and verify a fresh backup, stop the API, create a separate restore database, restore and check record counts/constraints, then switch during a maintenance window. A backup that has not been restored in a test is not a verified recovery plan.

## Deployment and rollback

Run `./scripts/deploy-ec2.sh` from the deployment workstation. The remote helper installs dependencies, runs `alembic upgrade head`, switches the release symlink and restarts systemd. For rollback, select a previously retained release directory, switch `/opt/sakhisarthi/current` and restart the service. Roll back database schema only through a reviewed migration; do not blindly downgrade financial tables.

## Security incident

Disable affected credentials or role permissions, preserve CloudWatch/CloudTrail records, identify exposed groups and records, rotate JWT/database secrets, restore only from verified backups, and follow the project incident and applicable notice process. Never delete or edit immutable ledger history to conceal an incident.

## Cost shutdown

After a short demo, export and verify the final backup, then delete the CloudFormation stack and decide explicitly whether to retain the S3 bucket. Stopping the API process alone does not stop EC2/EBS/EIP/Secrets Manager charges. See the teardown section in [`AWS_DEPLOYMENT.md`](AWS_DEPLOYMENT.md).
