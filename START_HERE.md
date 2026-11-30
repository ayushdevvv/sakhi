# Start Here — SakhiSarthi

SakhiSarthi helps a women's self-help group manage the journey from buyer order to production and fair member earnings.

## 1. What is included

- React + Vite PWA frontend.
- FastAPI backend with JWT authentication, scoped roles and PostgreSQL/SQLite development support.
- Six coordinated LangGraph agents: Order Intelligence, Costing & Pricing, FairWork Allocation, Production Coordination, Quality Assurance, and Earnings & Settlement.
- Configurable, versioned production templates for food, textiles, handicrafts and other group products.
- Deterministic costing, capacity-aware allocation, event-based production, QC review and member earnings ledger.
- Community profiles/posts, hiring applications and passbooks.
- AWS-only provider adapters for Bedrock, S3, Transcribe, Polly and optional SES.
- CloudFormation for the low-cost EC2 backend, plus Amplify deployment configuration and scripts.

## 2. Run locally

Install Python 3.12+ and Node.js 20+.

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

The default local API is `http://127.0.0.1:8000/api/v1`. Create an account in the UI. New accounts start with no fabricated orders, earnings or members. To use Bedrock locally, configure AWS CLI/Identity Center credentials for the developer and set the AWS variables in `backend/.env`; do not add static keys to source files.

## 3. AWS architecture

The supported deployment is:

- **AWS Amplify**: React/Vite frontend.
- **One EC2 Graviton `t4g.medium`**: FastAPI + LangGraph + PostgreSQL + Caddy HTTPS.
- **Amazon Bedrock**: Nova Lite inference profile for all six agents and image evidence analysis.
- **Amazon S3**: private uploads, voice media, transcripts and daily database backups.
- **Amazon Transcribe**: speech input in supported Hindi, Kannada and Indian-English locales.
- **Amazon Polly**: Hindi and Indian-English audio; Kannada response remains text because Polly does not expose a Kannada voice in this implementation.
- **Secrets Manager + EC2 IAM instance profile**: generated JWT/database secrets and temporary AWS credentials; no permanent AWS access keys on the instance.
- **Systems Manager and CloudWatch**: administration and logs.

This one-node layout avoids RDS, Fargate, ALB, ECR and NAT Gateway charges. It is suitable for a short hackathon or controlled pilot, not high availability. PostgreSQL shares the EC2 failure domain; daily backups are sent to S3.

## 4. Deploy to AWS

Read [`docs/AWS_DEPLOYMENT.md`](docs/AWS_DEPLOYMENT.md) in full before running deployment scripts. The short sequence is:

1. Verify AWS account, region, remaining credits and Bedrock inference-profile access.
2. Build and deploy frontend to Amplify using `amplify.yml`.
3. Create the EC2 stack with `./scripts/create-ec2-stack.sh`.
4. Deploy backend with `./scripts/deploy-ec2.sh`.
5. Set `VITE_API_BASE` in Amplify to CloudFormation output `ApiBaseUrl` and update the exact Amplify CORS origin with `./scripts/set-frontend-origin.sh`.
6. Verify API health, user signup, database migrations, Bedrock, S3, Transcribe, Polly and database backup.

Before provisioning, create a small AWS Budget and confirm the $100 promotional credit's expiry and eligible services in Billing → Credits. Credits do not mean every service, tax or charge is necessarily covered.

## 5. Important safety constraints

- `SEED_DEMO=false`, `DEMO_MODE=false` and `PUBLIC_WORKSPACE_MODE=false` in production.
- Agents propose; they do not autonomously approve quotes, allocations, product acceptance, ledger entries or payments.
- Human group approval is required for settlement. A local ledger record does not execute a bank/UPI payment.
- Member profiles are private until users opt in. Group records must stay group-scoped.
- Do not load real SHG data until the deployment passes account-isolation, security, backup-restore and field-consent checks.

## 6. What has not been done for you

This archive does not create resources in your AWS account. It does not know the account's Bedrock access state, promotional-credit rules, Amplify app/domain, SES sender verification or live service quotas. A successful source package is not a successful AWS deployment. The exact validation gaps are listed in [`docs/BUILD_VALIDATION.md`](docs/BUILD_VALIDATION.md).
