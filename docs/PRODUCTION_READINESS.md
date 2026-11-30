# Production Readiness — SakhiSarthi

## Current posture

The codebase is a hackathon/pilot implementation. The included EC2 deployment is a low-cost single-node architecture. It is not highly available, independently security-certified or approved for unrestricted production financial/identity data.

## Required before a real SHG pilot

- Build the frontend with the exact Amplify environment variables and verify production SPA routing.
- Deploy CloudFormation in the intended AWS account and region; verify the EC2 instance profile, SSM connectivity, HTTPS certificate and CloudWatch streams.
- Confirm Amazon Bedrock model/inference-profile access and verify actual invocation from the EC2 role.
- Verify S3 private access, Transcribe job lifecycle, supported voice locales and Polly supported output languages.
- Verify PostgreSQL schema migration, group isolation, role permissions and durable LangGraph checkpoint persistence across restart.
- Perform a full S3 database backup and restore to a separate database.
- Run abuse, rate-limit, upload validation, authentication, password reset, CORS, TLS and audit-log reviews.
- Verify account deletion/export, consent, privacy notice, voice recording retention and incident response with the pilot organisation.
- Test field usability with actual SHG members in their preferred language; do not infer usability from developer testing.
- Validate each production template, member skill/capacity inputs, cost assumptions, allocation fairness and settlement quorum with the group.

## Explicit non-claims

- The source package is not a live AWS deployment.
- A configured Bedrock adapter is not proof of a successful Bedrock request.
- A local PostgreSQL dump is not a verified backup until restored.
- A settlement ledger is not a bank/UPI transfer.
- An AI quality finding is not a product rejection.
- Public programme context is not a live government API integration.
- Synthetic demo records are not real SHG outcomes or testimonials.

## Scaling path

When a pilot demonstrates a sustained need for higher availability, migrate the database to Amazon RDS (Multi-AZ where required), separate API and background workers, adopt an ALB and WAF if the threat model justifies their cost, add tested point-in-time recovery, and implement automated deployment/rollback. Retain the domain/provider boundaries so this does not require redesigning the business engines or agents.
