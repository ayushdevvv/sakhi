# SakhiSarthi

**Work together. Earn fairly.**  
An AWS-native operating system for women's self-help group (SHG) enterprises.

SakhiSarthi coordinates the journey from a buyer's request to production and transparent member earnings. It supports configurable food, textile, handicraft and other product workflows; leader, member, buyer, treasurer and inspector roles; and a six-agent LangGraph workflow with human approval gates.

## Premium workspace experience

The leader workspace uses a structured SaaS navigation system for orders, member operations, work allocation, delivery recovery, quality, earnings, stock, templates, suppliers, community and reports. Members have dedicated Overview, My work, My passbook and Community destinations. Rescue Lab runs the existing `/rescue/simulate` service against recorded order and member-capacity data; it does not create demo orders or reassign work. The floating Sakhi Assist supports typed and spoken questions in Hindi, Kannada and Indian English, with spoken replies controlled by the available language voice. The interface includes coordinated light/dark themes, readable forms, in-page loading indicators and a responsive layout.

## What the application does

- **Order intake:** turns buyer text, voice and files into a reviewable order draft; leaders confirm specifications and terms.
- **Product templates:** versioned materials/BOM, production operations, required skills and quality checkpoints for different product categories.
- **Costing and supplier sourcing:** deterministic material, labour, packaging, overhead, wastage and transport calculations; supplier quotes are evidence for human review.
- **FairWork allocation:** proposes a skill-, capacity-, availability- and workload-aware distribution; the leader approves and members accept or request changes.
- **Production coordination:** records task events, blockers, shortages and deadline risk; recovery suggestions never silently reassign work.
- **Quality assurance:** tracks template-based inspections and photo evidence; AI can flag suspected issues, but an authorised human inspector accepts or rejects work.
- **Earnings and settlement:** calculates member earnings from accepted quantities and agreed rates, maintains an append-only ledger, and prepares group-approved settlement proposals.
- **Community:** worker profiles (private by default), work posts, hiring applications and member passbooks.
- **Access and inclusion:** Kannada, Hindi and English UI foundations, multilingual voice input, spoken replies where a matching voice is available, and offline task capture/synchronisation.

Production accounts start empty. Demo seeding and public sample-workspace access are disabled by default. No fake buyers, orders, members, tasks or earnings are inserted into a new account.

### Optional one-click demo workspaces

The landing and sign-in pages can show two premium sample-workspace cards: `leader@sakhisarthi.demo` and `member@sakhisarthi.demo`. These cards call a backend endpoint that only issues sessions for those two fixed synthetic identities; it does not accept arbitrary emails or user IDs. The synthetic Udaan group is separate from real customer groups.

To enable the cards for a local deployment, set `DEMO_ACCOUNTS_ENABLED=true` in `backend/.env`, then run the seed script after database tables exist:

```powershell
cd backend
python ..\scripts\seed-demo-accounts.py
```

For a production database, first complete the Alembic migrations, set `DEMO_ACCOUNTS_ENABLED=true` in the backend service environment, and deliberately run `python ../scripts/seed-demo-accounts.py --confirm-production` through your controlled server session. Keep `SEED_DEMO=false` and `DEMO_MODE=false`; the script seeds only the isolated synthetic Udaan tenant and never alters the schema. The sample login cards remain unavailable to authenticate until both the flag and the seeded identities are present. Disable `DEMO_ACCOUNTS_ENABLED` again when public demos are no longer required.

## AWS architecture

The supported low-cost deployment uses AWS for frontend hosting, compute, AI inference, database hosting, object storage, voice, secrets, access control and observability.

| AWS service | Where SakhiSarthi uses it | Why it is used |
|---|---|---|
| **AWS Amplify Hosting** | React + Vite PWA frontend | Git-connected builds, deployment history, HTTPS hosting and environment-specific frontend configuration. The monorepo app root is `frontend`. |
| **Amazon EC2 (Graviton)** | FastAPI, LangGraph, PostgreSQL and Caddy on one Ubuntu host | Low-cost, continuously running API and agent orchestration. Current pilot default is `t4g.small` (2 vCPU / 2 GiB); monitor memory because API and PostgreSQL share the instance. Account-level Free Plan eligibility is determined by AWS, not this repository. |
| **Amazon EBS gp3 (encrypted)** | EC2 root volume containing PostgreSQL data and application runtime | Encrypted persistent block storage attached to the EC2 instance. PostgreSQL is local and is not exposed on the public network. |
| **Amazon Bedrock – Amazon Nova Lite** | Order extraction, contextual agent reasoning and image-evidence review | Managed foundation-model inference. The configured model ID is `apac.amazon.nova-lite-v1:0`. It is invoked by the backend through the EC2 IAM role; no Groq/OpenAI key is used. The APAC inference profile may route across supported APAC Regions; do not describe it as India-only data residency. |
| **Amazon S3** | Private order files, photos, audio, transcripts, release archives and database backups | Durable object storage with public-access blocks, server-side encryption and lifecycle expiry for temporary voice and deployment objects. The browser never receives S3 credentials. |
| **Amazon Transcribe** | Speech-to-text for member voice updates | Converts supported regional-language recordings to text. Transcripts remain drafts until the member reviews/confirms the interpreted task update. |
| **Amazon Polly** | Spoken member statements and instructions | Text-to-speech for supported Hindi and Indian-English voices. Sakhi Assist can also use a Kannada voice installed on the visitor’s device/browser; availability depends on that device. |
| **AWS Secrets Manager** | JWT signing secret and PostgreSQL password | CloudFormation generates secrets; the EC2 instance role retrieves them at bootstrap. Values are written to a root-owned, group-readable service environment file. |
| **AWS IAM instance profile** | Runtime identity for EC2 | Gives the backend temporary AWS credentials for Bedrock, S3, Transcribe, Polly, Secrets Manager and Systems Manager. No permanent AWS access keys are stored in application code or Amplify. |
| **AWS Systems Manager (SSM)** | Session Manager and Run Command | Browser-based server administration and release deployment without public SSH being required. The instance must be an Online managed node. |
| **Amazon CloudWatch** | API, Caddy and PostgreSQL logs | Central log groups and operational troubleshooting. The CloudWatch Agent runs on EC2. |
| **Amazon SES (optional)** | Invitation emails | Enabled only after a sender identity is verified and SES sending access is available. Otherwise invite links can be handled through the configured non-email flow. |
| **AWS CloudFormation** | VPC, subnet, route, security group, Elastic IP, EC2, IAM, S3, secrets and log groups | Repeatable infrastructure as code. The supplied template is `infrastructure/aws/ec2/sakhisarthi-ec2.yaml`. |
| **Amazon VPC + Internet Gateway + Security Groups** | Network boundary for the EC2 host | HTTP/HTTPS ingress only by default; PostgreSQL remains bound to localhost. SSH ingress is omitted unless a specific CIDR is configured. |

### Why this low-cost topology

For the hackathon/pilot, one EC2 instance runs FastAPI, LangGraph and PostgreSQL; Amplify hosts the frontend; managed AWS services handle model inference, voice, storage, secrets and logs. It intentionally avoids separate always-on RDS, ECS/Fargate, an Application Load Balancer and a NAT Gateway.

This is a **single-node pilot, not a high-availability production architecture**. An EC2 failure affects both API and database until recovery. Daily PostgreSQL custom-format backups are sent to private S3. For a commercial multi-group rollout, move PostgreSQL to managed RDS with point-in-time recovery/Multi-AZ, separate API/worker capacity, and complete a security and disaster-recovery review.

## Six coordinated agents

| Agent | Role | Deterministic / human boundary |
|---|---|---|
| Order Intelligence | Extracts product, quantity, dates, buyer details and missing specifications | Creates a draft; leader confirms order terms. |
| Costing & Pricing | Explains cost drivers and pricing risks | Python calculates amounts; leader approves quote. |
| FairWork Allocation | Recommends assignments based on skills, availability and capacity | Optimiser produces a proposal; leader approval and member acceptance required. |
| Production Coordination | Interprets progress, blockers and deadline risk | Backend records confirmed events; proposed recovery does not silently reassign work. |
| Quality Assurance | Organises checklist/photo evidence and flags suspected defects | Human inspector decides product acceptance or rejection. |
| Earnings & Settlement | Explains task-linked earnings and settlement proposals | Integer-paise ledger calculations are deterministic; authorised group members approve settlement. No agent transfers money. |

Agents are LangGraph nodes using explicit backend tools and structured outputs. They do not receive direct database-write or payout authority.

## Repository layout

```text
SakhiSarthi/
├── amplify.yml                       # Amplify monorepo build definition
├── frontend/                         # React + Vite PWA
├── backend/                          # FastAPI, SQLAlchemy, LangGraph, AWS adapters
│   ├── app/
│   ├── migrations/                    # Alembic 0001–0007
│   ├── tests/
│   └── requirements-prod.txt
├── data/                              # Product examples and sourced public aggregate references
├── infrastructure/aws/ec2/            # CloudFormation stack template
├── scripts/                           # Minimal AWS create/deploy/origin/health helpers
└── docs/                              # API, security and data provenance references
```

## Deployment in the AWS Console

The defaults below match the current hackathon deployment environment (Sydney). Change them deliberately if your AWS account uses another Region.

### 1. Confirm AWS account and Bedrock access

- In the AWS Console, select **Asia Pacific (Sydney), `ap-southeast-2`**.
- In **Billing → Credits**, check the $100 credit balance, expiry and eligible services. Credits do not guarantee every service, tax or charge is covered.
- Open Amazon Bedrock and verify that the account can invoke `apac.amazon.nova-lite-v1:0` in the selected Region/account plan before relying on agent inference.
- Create a small AWS Budget and billing alerts.

### 2. Deploy the frontend with Amplify

1. Push this repository to GitHub and open **AWS Amplify → Create new app → Host web app**.
2. Connect the repository and `main` branch.
3. Enable **My app is a monorepo** and set the application root to `frontend`.
4. Use the repository-root `amplify.yml`; it runs `npm run verify:routes` and `npm run build`, then publishes `frontend/dist`.
5. Set these Amplify environment variables:

   | Key | Value |
   |---|---|
   | `AMPLIFY_MONOREPO_APP_ROOT` | `frontend` |
   | `VITE_WORKSPACE_ENTRY_MODE` | `account` |
   | `VITE_API_BASE` | `https://<API_HOST>/api/v1` |

6. Save and deploy. If an environment variable is changed after a build, trigger a new Amplify build; Vite embeds `VITE_*` values at build time.
7. Copy the exact Amplify HTTPS origin (for example, `https://main.<app-id>.amplifyapp.com`).

### 3. Create the backend infrastructure

The CloudFormation template can be uploaded directly in the AWS Console:

1. Open **CloudFormation → Create stack → With new resources (standard)**.
2. Choose **Upload a template file** and select `infrastructure/aws/ec2/sakhisarthi-ec2.yaml`.
3. Use a stack name such as `sakhiSarthi-ec2`.
4. Select `t4g.small` as the low-cost pilot default. Confirm the console marks the selected type eligible for your account plan before creating the stack; eligibility can vary by account age/plan and Region.
5. Keep `RootVolumeGiB=30`. Set `FrontendOrigin` to the exact Amplify origin, or temporarily use `https://localhost` and update it after Amplify is ready.
6. Leave `KeyPairName`, `SshAllowedCidr`, `ApiDomainName` and `SesFromEmail` blank unless you intentionally configure them.
7. Acknowledge IAM resource creation and create the stack.
8. Wait for `CREATE_COMPLETE`; then check EC2 is Running and Systems Manager lists it as **Online**.
9. Copy `ApiBaseUrl` and `S3BucketName` from CloudFormation Outputs. Wait until Caddy has obtained its HTTPS certificate before calling the API.

The template bootstraps Ubuntu 24.04 ARM64, AWS CLI v2, PostgreSQL, Caddy, SSM Agent and the CloudWatch Agent. It creates no demo operational data.

### 4. Deploy backend releases from AWS CloudShell

Open CloudShell in the **same Region** as the stack. For the current repository:

```bash
git clone https://github.com/ayushdevvv/sakhi.git
cd sakhi
export AWS_REGION=ap-southeast-2
export STACK_NAME=sakhiSarthi-ec2
bash scripts/deploy-ec2.sh
```

The deploy helper:

1. Reads the EC2 instance ID and private S3 bucket from CloudFormation outputs.
2. Packages backend, data and only the required remote deployment helpers.
3. Uploads a versioned release archive to private S3.
4. Calls SSM Run Command using JSON input (not fragile CLI shorthand parsing).
5. Installs production Python dependencies on EC2, runs PostgreSQL migrations with the same environment file used by systemd, initialises LangGraph PostgreSQL checkpoint tables, atomically switches the release and restarts the API.
6. Verifies `/health/ready` reports PostgreSQL and the expected Alembic revision.

If the deployment command fails, inspect **Systems Manager → Run Command → command history → instance output** before retrying. Do not stamp Alembic revisions or delete database files to bypass a migration failure.

### 5. Configure CORS and verify the connection

From CloudShell, or through Systems Manager Run Command, configure the exact Amplify origin. The bundled helper is:

```bash
export AWS_REGION=ap-southeast-2
export STACK_NAME=sakhiSarthi-ec2
bash scripts/set-frontend-origin.sh https://main.<app-id>.amplifyapp.com
```

Then verify:

```bash
curl -i https://<API_HOST>/health
curl -i https://<API_HOST>/health/ready
```

Production readiness should report:

```json
{
  "status": "ready",
  "database": "postgresql",
  "migration": "0007_daily_member_availability",
  "environment": "production"
}
```

A CORS preflight from the Amplify origin should return `Access-Control-Allow-Origin` with the exact Amplify HTTPS origin and `Access-Control-Allow-Credentials: true`.

### Current demo deployment reference

The currently configured demo environment (30 November 2026) has used:

- Amplify: `https://main.d2xtg6qpoho8mr.amplifyapp.com/`
- API base: `https://3.24.170.156.sslip.io/api/v1`
- Region: `ap-southeast-2`
- EC2 type: `t4g.small`
- Stack name: `sakhiSarthi-ec2`

These are environment-specific endpoints, not credentials. Replace them if the stack/IP/Amplify app changes.

## Configuration and security

- Production environment values are generated by CloudFormation and AWS Secrets Manager. EC2 obtains temporary AWS credentials from its instance profile; never put AWS access keys in source, Amplify variables or the browser.
- `DATABASE_URL` and `LANGGRAPH_CHECKPOINT_URL` are explicit PostgreSQL URLs in production. Production readiness rejects SQLite and an outdated migration revision.
- PostgreSQL listens locally; do not open port 5432 in the EC2 security group.
- S3 blocks public access, enforces TLS and uses server-side encryption. Private file access is mediated by the API and group/record checks.
- Production flags: `ENVIRONMENT=production`, `DEMO_MODE=false`, `SEED_DEMO=false`, `PUBLIC_WORKSPACE_MODE=false`, `DEMO_ACCOUNTS_ENABLED=false` by default.
- Never commit `.env`, passwords, JWT signing secrets, AWS access keys or real member financial/contact data.
- LLM output is untrusted proposal text. Costing, allocation constraints and earnings are deterministic; quotes, allocations, inspections and settlements retain human approval controls.
- A settlement ledger entry is not proof of bank/UPI transfer. Real payouts need a separately authorised payment provider and reconciliation process.
- The EC2+local-PostgreSQL topology is a hackathon/pilot setup, not high availability. Verify S3 backup restore, tenant isolation, security, consent, retention and incident response before onboarding real SHGs.

## Local development

Requirements: Python 3.12+, Node.js 20+ and Git.

Backend (terminal 1):

```bash
cd backend
python -m venv .venv
# Linux / macOS / WSL: source .venv/bin/activate
# Windows PowerShell: .venv\\Scripts\\Activate.ps1
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Frontend (terminal 2):

```bash
cd frontend
npm install
npm run dev
```

Local development defaults to SQLite for convenience. **Production uses PostgreSQL only.** To run AWS-backed features locally, authenticate through AWS IAM Identity Center/CLI and configure the AWS values in `backend/.env`; do not add static credentials to source files.

## References

- [API reference](docs/API.md)
- [Security controls and pilot checklist](docs/SECURITY.md)
- [Public-data provenance and responsible use](docs/DATA_PROVENANCE.md)

## Validation performed for this source archive

- Backend suite: **19 passed, 3 skipped** in the packaging environment. The skipped tests require optional LangGraph and `pwdlib` packages that are declared in the project requirements but were not installed in that environment.
- Python compilation: passed for application, migrations, tests and the production-check script.
- Frontend route verification: passed.
- Bash syntax validation: passed for all retained deployment and backup scripts.
- CloudFormation YAML structure: parsed successfully (22 resources, 8 parameters, 7 outputs). This is a syntax/structure check, not an AWS deployment or full CloudFormation semantic validation.
- A complete Vite production bundle and live AWS model/voice/backup tests must still be run in the target account.

## Release status

This repository describes the currently deployed hackathon/pilot architecture, but each AWS account must independently verify model access, IAM permissions, live Bedrock/voice calls, backup restoration and the complete browser signup/order workflow. A green infrastructure stack or `/health/ready` response alone is not proof that every external AWS integration has passed an end-to-end test.

## Product suite navigation refresh (30 Nov 2026)

The leader workspace now exposes the six core operating capabilities as first-class destinations:

- **Order Intelligence** — buyer request text, voice notes and supported order-document intake into a reviewable draft.
- **Costing & Pricing** — deterministic costing and margin/quote analysis against a recorded order.
- **FairWork** — skill- and capacity-aware allocation proposals with fairness constraints.
- **Production Coordinator** — production tracking and delivery-risk/recovery planning (the existing Rescue Lab flow).
- **Quality Copilot** — inspector checklist/evidence review and defect classification support.
- **Earnings & Settlement** — accepted-work reconciliation and settlement explanation.

Order Intelligence and Costing & Pricing are now direct navigation entries into their dedicated workflow presets. The other four capabilities retain their existing operational pages and underlying business APIs. Navigation routes are deep-linkable. The workspace content canvas is edge-aligned to the sidebar with consistent interior padding, and mobile layouts use the slide-in navigation drawer and single-column workflow forms/cards.

These workflows remain evidence-based and approval-gated: generated recommendations do not silently accept orders, assign work, approve quality, or move money.
