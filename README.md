# SakhiSarthi

**Work together. Earn fairly.**

SakhiSarthi is an operating system for women's self-help group enterprises. It coordinates orders, costing, fair work allocation, production, quality, member earnings and group-approved settlements across food, textile, handicraft and configurable product categories.

## Product capabilities

- Leader, member, buyer, treasurer, inspector and production-coordinator workspaces with JWT authentication and group-scoped access.
- Empty-account onboarding: no seeded buyers, orders, member earnings or fabricated activity in production.
- Product & Production Template Engine with versioned bill of materials, materials, operations, skills and QC checkpoints.
- Order intake and review; Bedrock-assisted extraction creates drafts and flags missing information. A leader confirms order terms.
- Deterministic costing and supplier quotation comparison. Pricing proposals require leader review.
- FairWork allocation based on verified skills, recorded availability, capacity and existing commitments. Leaders approve and members accept or request changes.
- Event-based production progress, blockers, shortages and proposed recovery.
- Template-driven quality checklists, photo evidence and AI-suspected findings. A human inspector decides acceptance/rejection.
- Member-wise earnings based on accepted quantities and agreed rates, plus immutable ledger entries and group approval gates.
- Worker community, private-by-default profiles, posts, hiring applications and passbooks.
- Kannada, Hindi and English interface foundations; offline task capture and queued synchronisation.

## AWS-only hosted services

The supported hosted deployment path uses AWS for all application hosting and external runtime integrations:

| Layer | AWS service |
|---|---|
| Frontend | AWS Amplify Hosting (React + Vite PWA) |
| API and agent runtime | Amazon EC2 Graviton (`t4g.medium` default) |
| Relational data and durable LangGraph checkpoints | PostgreSQL on encrypted EC2 gp3 EBS |
| Language intelligence and image evidence | Amazon Bedrock, Nova Lite inference profile |
| Private files, audio and database backups | Amazon S3 |
| Speech recognition | Amazon Transcribe |
| Speech synthesis | Amazon Polly (Hindi and Indian English; Kannada remains text-only) |
| Invitation email | Amazon SES (optional; requires verified sender and sending access) |
| Runtime secrets | AWS Secrets Manager |
| Machine identity and permissions | AWS IAM EC2 instance profile |
| Remote administration | AWS Systems Manager Session Manager / Run Command |
| Logs | Amazon CloudWatch |

There is **no Groq, OpenAI, Lyzr, BHASHINI, Supabase, Render, Vercel, external database, external object store or third-party LLM fallback** in the supported AWS build. Local development can run without cloud inference in rules-only mode. In production, startup requires Bedrock, S3, Transcribe, Polly and PostgreSQL to be configured.

## Architecture choice: low-cost EC2 instead of Fargate + RDS

The included hackathon/pilot deployment uses one EC2 Graviton instance. FastAPI, LangGraph and PostgreSQL share the instance; the frontend is hosted separately by Amplify. The design avoids always-on RDS, ALB, Fargate, ECR and NAT Gateway charges. Daily PostgreSQL backups are copied to private S3.

This is a **single-node pilot**, not highly available production: an EC2 failure affects both API and database until restore. For a real multi-group commercial rollout, migrate PostgreSQL to RDS, separate API/worker capacity, add multi-AZ resilience, stronger edge controls and a tested recovery process.

See [AWS Deployment](docs/AWS_DEPLOYMENT.md) for the exact path. Do not follow the old Vercel/Render deployment guides; those files have been removed so there is one supported deployment direction.

## Local development

Requirements: Python 3.12+, Node.js 20+, PostgreSQL optional for local development (SQLite is the default), and Git.

Backend:

```bash
cd backend
python -m venv .venv
# Linux / macOS / WSL
source .venv/bin/activate
# Windows PowerShell: .venv\\Scripts\\Activate.ps1
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Frontend (second terminal):

```bash
cd frontend
npm install
npm run dev
```

Set `VITE_API_BASE=http://127.0.0.1:8000/api/v1` in `frontend/.env.local` if it differs from the example. Local accounts and workflows require the API to be running. Cloud-backed AI/voice functions are disabled until local AWS credentials and the relevant service configuration are supplied.

## Deployment quick start

1. Install AWS CLI v2, Node.js 20+ and Bash/WSL on the deployment computer.
2. Authenticate with AWS IAM Identity Center or an AWS CLI deployment profile; verify `aws sts get-caller-identity`.
3. Confirm Bedrock access to `apac.amazon.nova-lite-v1:0` in `ap-south-1` and inspect current promotional credit eligibility.
4. Build/validate the frontend and deploy Amplify from the repository using `amplify.yml`.
5. Create the low-cost EC2 stack and deploy the backend:

```bash
export AWS_REGION=ap-south-1
export STACK_NAME=sakhisarthi-ec2
export FRONTEND_ORIGIN=https://main.<app-id>.amplifyapp.com
./scripts/create-ec2-stack.sh
./scripts/deploy-ec2.sh
```

6. Set Amplify's `VITE_API_BASE` to the CloudFormation `ApiBaseUrl` output, then run `./scripts/set-frontend-origin.sh "$FRONTEND_ORIGIN"`.
7. Verify `/health/ready`, sign-up, all six agent runs, private S3 upload, voice transcription and a PostgreSQL backup.

See [START_HERE](START_HERE.md) and [AWS Deployment](docs/AWS_DEPLOYMENT.md) before creating resources. AWS deployment resources are **not created automatically by this source archive**.

## Security and financial boundaries

- Production never seeds demo operational data and never enables public read-only sample workspace mode by default.
- LLM output is an untrusted proposal. Agent prompts do not get direct database writes or payment tools.
- Costing, allocation constraints, earnings and settlement arithmetic are deterministic backend operations.
- Group leaders and designated approvers confirm quotes, allocations and settlements. Human inspectors make consequential quality decisions.
- Ledger rows are immutable; corrections use new adjustment/reversal records.
- An internal settlement record is not proof that a bank/UPI transfer occurred. This build records payment reconciliation; real payouts require a separately authorised regulated payment integration.
- Private S3 content is accessed through authenticated backend endpoints; no public bucket access is enabled.
- Do not onboard real member or financial records until HTTPS, account isolation, backup restore, field consent and security checks are complete.

## Current release status

SakhiSarthi is a hackathon/pilot source build, not a deployed or independently certified production service. Read [`docs/BUILD_VALIDATION.md`](docs/BUILD_VALIDATION.md) for checks completed in this environment and remaining account-side validation. In particular, a source-level parse is not a successful Amplify build, a CloudFormation deployment, or proof that a Bedrock request has succeeded in your AWS account.
