# SakhiSarthi · Low-cost AWS deployment

This repository now ships one AWS deployment path: **AWS Amplify for the React PWA + one Graviton EC2 instance for FastAPI, LangGraph and PostgreSQL**, with Amazon Bedrock, S3, Transcribe, Polly, SES (optional), Secrets Manager, Systems Manager and CloudWatch. It deliberately avoids always-on RDS, an Application Load Balancer, ECS/Fargate, ECR and NAT Gateway charges for a short hackathon deployment.

This is a cost-optimised single-node pilot architecture, not a highly available production design. EC2 and its local PostgreSQL process are a single failure domain. Daily backups go to S3, but a real production rollout should move PostgreSQL to RDS Multi-AZ, separate worker capacity and add a load balancer only after the pilot proves demand.

## 1. Architecture

| Layer | AWS service | What it does |
|---|---|---|
| Frontend | AWS Amplify Hosting | React/Vite PWA, Git-connected CI/CD and HTTPS hosting |
| API + orchestration | Amazon EC2 Graviton `t4g.medium` | FastAPI modular monolith, six LangGraph agents, Caddy reverse proxy |
| Relational data | PostgreSQL on encrypted EC2 gp3 EBS | Application records and durable LangGraph checkpoints |
| AI | Amazon Bedrock · Nova Lite | Structured order extraction, agent reasoning and image evidence review |
| Media + backup storage | Private Amazon S3 | Work samples, order files, voice recordings, transcripts and daily database dumps |
| Speech input | Amazon Transcribe | Hindi (`hi-IN`), Kannada (`kn-IN`) and Indian English (`en-IN`) transcription |
| Speech output | Amazon Polly | Hindi and Indian-English spoken statements; no Kannada Polly voice is advertised |
| Email | Amazon SES (optional) | Invitations after sender verification and SES sending access |
| Secrets | AWS Secrets Manager | Generated JWT signing secret and PostgreSQL password |
| Instance identity | AWS IAM instance profile | Temporary credentials for Bedrock, S3, Transcribe, Polly, SES and Secrets Manager |
| Remote operations | AWS Systems Manager Session Manager / Run Command | No public SSH ingress required by default |
| Logs | Amazon CloudWatch | API, Caddy and PostgreSQL logs with 7-day retention |

**Network:** one VPC and public subnet, one Elastic IP, a security group allowing only TCP 80/443, and outbound internet access through the Internet Gateway. PostgreSQL listens locally and port 5432 is not opened. No NAT Gateway is created. SSH is disabled by default; use Systems Manager. A restricted SSH CIDR is optional.

**TLS hostname:** with no custom domain, the stack outputs an `IP.sslip.io` hostname and Caddy obtains a public certificate automatically. `sslip.io` is only a free DNS convenience; it is not an application API or data provider. For a custom domain, point its A record to the CloudFormation Elastic IP output before enabling the custom hostname parameter.

## 2. Why EC2 instead of Lightsail or Fargate?

- **EC2 is the selected option:** the application uses an EC2 instance profile to obtain temporary IAM credentials. It can call Bedrock and AWS SDK services without static access keys, while PostgreSQL shares the same small compute footprint.
- **Lightsail is a valid alternative** when fixed monthly bundles and simplicity are the priority. The current Lightsail Linux bundles include small 1 GB and 2 GB configurations, but the selected EC2 path is easier to govern with an instance profile for this multi-service AWS-native integration.
- **Fargate + RDS + ALB is more scalable**, but the hourly database and load-balancer costs are disproportionate for a three-day, low-traffic demonstration.

The default `t4g.medium` has 2 vCPU and 4 GiB RAM. `t4g.small` is selectable, but its 2 GiB RAM is not recommended for FastAPI + LangGraph + PostgreSQL running together. Graviton is ARM64; the deployment installs Python dependencies on the instance so it receives compatible ARM64 wheels.

## 3. Before deployment

On the deployment computer install:

- AWS CLI v2 and an authenticated IAM Identity Center or deployment profile.
- Git and Bash (WSL is suitable on Windows).
- Node.js 20+ if you want to run the frontend build locally.

Set the AWS region and verify the account:

```bash
export AWS_REGION=ap-south-1
export STACK_NAME=sakhisarthi-ec2
aws sts get-caller-identity --region "$AWS_REGION"
```

Create a small AWS Budget and billing alerts first. Check **Billing → Credits** to verify that your $100 promotional credits are still available, when they expire, and which services/charges qualify. Credits do not guarantee that every tax or usage line is offset.

Before creating compute, open Amazon Bedrock in Mumbai and verify that your account can invoke the APAC Nova Lite inference profile. The configured model ID is:

```text
apac.amazon.nova-lite-v1:0
```

The profile uses AWS-managed cross-region inference within its supported APAC destinations. If the profile is unavailable to your account or account plan, do not silently switch to a Groq or other external provider. Confirm supported Bedrock access/plan with AWS, or pause AI deployment until an AWS-native profile is enabled. Production startup intentionally fails if Bedrock is not configured.

The CloudFormation template uses Canonical's public SSM parameter for the latest Ubuntu 24.04 ARM64 AMI; this is the supported Canonical AMI discovery pattern. See [Canonical Ubuntu AMI parameters](https://ubuntu.com/aws/docs/aws-how-to/instances/find-ubuntu-images/).

## 4. Create the EC2 stack

The first deployment can use the free SSL hostname and a temporary localhost CORS origin. After Amplify is created, update CORS with the helper in step 6.

```bash
export AWS_REGION=ap-south-1
export STACK_NAME=sakhisarthi-ec2
export INSTANCE_TYPE=t4g.medium
export ROOT_VOLUME_GIB=30
export FRONTEND_ORIGIN=https://localhost
# Optional: your fixed public IP/CIDR for SSH. Leave unset to use SSM only.
# export SSH_ALLOWED_CIDR=203.0.113.10/32
# Optional: an existing custom hostname already pointed to the Elastic IP.
# export API_DOMAIN_NAME=api.example.in
# Optional: verified Amazon SES sender. Leave blank to disable email invites.
# export SES_FROM_EMAIL=team@example.in

./scripts/create-ec2-stack.sh
```

CloudFormation creates the VPC, public subnet, route, security group, EC2 instance, Elastic IP, private S3 bucket, two generated Secrets Manager secrets, EC2 instance profile, Transcribe data role and CloudWatch log groups. The instance bootstrap installs PostgreSQL, Python 3.12, Caddy, the SSM agent and CloudWatch Agent. It does not seed demo data.

Wait until the instance is online in **Systems Manager → Fleet Manager / Managed nodes**. On the first boot, the SSM agent and Caddy certificate setup may take a few minutes. The stack output `ApiBaseUrl` is the URL to use for the frontend, including `/api/v1`.

## 5. Deploy the backend release

From the repository root, run:

```bash
./scripts/deploy-ec2.sh
```

The script packages only `backend/`, `data/` and the AWS deployment helpers, uploads the immutable release archive to the private S3 bucket, then invokes Systems Manager Run Command. The instance:

1. Downloads the release from S3 using its instance profile.
2. Creates/reuses a Python 3.12 virtual environment and installs the production dependency set.
3. Runs `alembic upgrade head` against the configured local PostgreSQL database.
4. Atomically switches `/opt/sakhisarthi/current` to the release.
5. Starts one Uvicorn worker under systemd on `127.0.0.1:8000`.
6. Enables a daily PostgreSQL custom-format backup to `s3://<bucket>/private/db-backups/`.

Migrations are executed with the same environment file as the running API. Do not manually stamp Alembic versions, delete tables or run an unconfigured migration from a local terminal.

Verify the API after deployment:

```bash
curl -fsS "https://API_HOST/health"
curl -fsS "https://API_HOST/health/ready"
```

`/health/ready` must return `database: connected`. The `/health` payload should identify `amazon_bedrock` and `amazon_s3` as configured providers. This confirms configuration, not that a real model call has succeeded; run a small Bedrock workflow from Agent Studio to verify inference.

## 6. Connect the React app to AWS Amplify

1. Push the repository to a Git provider supported by Amplify and create **AWS Amplify → New app → Host web app**.
2. Select the repository and deployment branch. The repository-root `amplify.yml` uses `appRoot: frontend` and `npm run build`.
3. Set the Amplify environment variable:

   ```text
   VITE_API_BASE=https://<API_HOST>/api/v1
   VITE_WORKSPACE_ENTRY_MODE=account
   ```

4. Deploy the frontend and copy its HTTPS origin, e.g. `https://main.<app-id>.amplifyapp.com`.
5. Update backend CORS using Systems Manager:

   ```bash
   ./scripts/set-frontend-origin.sh https://main.<app-id>.amplifyapp.com
   ```

6. Trigger a new Amplify deployment after setting `VITE_API_BASE` if it was added after the first build.

The app must use HTTPS for both origins. Amplify deep links should be configured to rewrite `/<*>` to `/index.html` with status `200` if the default SPA routing does not already resolve them.

## 7. AWS-native AI, voice and files

- **Bedrock:** `AWS_BEDROCK_ENABLED=true`, `BEDROCK_MODEL_ID=apac.amazon.nova-lite-v1:0`. The EC2 role grants model invocation for the Nova Lite profile. There is no Groq SDK, Groq key or external LLM fallback.
- **S3:** uploads are private, server-side encrypted, and accessed only through the backend. The frontend never receives AWS credentials. Voice input and transcripts have short lifecycle retention; database backups are retained for 30 days and deployment archives for 7 days.
- **Transcribe:** voice is recorded in the browser, uploaded to FastAPI, stored in private S3 and submitted to Amazon Transcribe. The API only returns a transcript for the authenticated user's group. A transcript is a draft; a member must review it before task progress is saved.
- **Polly:** Hindi and Indian-English audio statements use the Kajal neural voice. Polly has no Kannada voice in the configured language set; Kannada content stays as visible text and the API returns an explicit unsupported-language response rather than a browser/TTS fallback.
- **SES:** invitations are disabled until a verified sender identity is configured. If SES remains in sandbox, recipients must be verified or SES production sending access must be requested. Set `SES_FROM_EMAIL` during stack creation or update the runtime environment after verifying the identity.

## 8. Verification checklist

- [ ] Create a fresh leader account; verify an empty workspace.
- [ ] Create an independent worker; verify profile privacy and zero earnings.
- [ ] Create an SHG, add members and record their skills/capacity.
- [ ] Create a versioned textile/food/handicraft template.
- [ ] Create an order, extract a draft with Bedrock and review missing fields.
- [ ] Run deterministic costing and compare recorded supplier quotations.
- [ ] Generate FairWork proposals; verify capacity and human approval.
- [ ] Record production events, blockers and QC evidence; human inspector decides acceptance.
- [ ] Generate earnings from accepted work and confirm the group settlement approval.
- [ ] Run all six agent workflows and confirm the provider/run trace identifies Bedrock when inference actually succeeded.
- [ ] Record a Hindi, Kannada and English voice sample and verify Transcribe output; verify Polly speech in Hindi/Indian English and text-only Kannada.
- [ ] Upload and retrieve private S3 evidence through authenticated endpoints.
- [ ] Confirm `/health/ready`, CloudWatch logs and daily S3 database backup.
- [ ] Verify Amplify origin is the only production CORS origin.

## 9. Operations and recovery

Connect with **Systems Manager → Session Manager** or `aws ssm start-session --target <instance-id> --region ap-south-1`. Avoid opening SSH to the world.

Useful commands on the instance:

```bash
sudo systemctl status sakhisarthi
sudo journalctl -u sakhisarthi -n 100 --no-pager
sudo tail -n 100 /var/log/sakhisarthi/api.log
sudo systemctl status postgresql caddy
sudo /usr/local/sbin/sakhisarthi-db-backup
```

A database backup is a PostgreSQL custom-format dump in the private S3 prefix `private/db-backups/`. A restore must be planned and performed during maintenance; never restore over a live database without exporting the current state first. EBS snapshots are an additional recovery option, not a substitute for verified PostgreSQL backups.

To deploy a change, push the frontend through Amplify and run `./scripts/deploy-ec2.sh` for the backend. Database migrations run before the service switches to the new release.

## 10. Cost guide for a 72-hour demo

Indicative Mumbai on-demand baseline using `t4g.medium`, 30 GiB gp3, one in-use IPv4 address and two Secrets Manager secrets:

| Component | Approx. 72-hour baseline |
|---|---:|
| EC2 `t4g.medium` (2 vCPU / 4 GiB) | $1.61 |
| 30 GiB gp3 EBS volume | $0.27 |
| Elastic IPv4 | $0.36 |
| Two Secrets Manager secrets | $0.08 |
| S3 + small CloudWatch logs | usage-based, usually low for a demo |
| Amplify | often within the standard 1,000 build-minute / 5 GB storage / 15 GB transfer allowances |
| Bedrock, Transcribe, Polly, SES | usage-based; depends on actual prompts, recording minutes, speech characters and emails |

The fixed infrastructure baseline is about **$2.3–$2.5 before tax and AI/voice usage**. For a light three-day demo, keep **₹300–₹500** as a practical estimate before any AWS credits, but model and transcription usage can push it higher. Exact bills depend on usage, exchange rate, credit eligibility, taxes and regional price changes. The `t4g.medium` Mumbai list price is approximately $0.0224/hour; the public IPv4 price is $0.005/hour; gp3 storage is approximately $0.0912/GB-month. Check current AWS pricing and your Cost Explorer rather than treating this estimate as a cap.

AWS references: [EC2 pricing](https://aws.amazon.com/ec2/pricing/on-demand/), [VPC public IPv4 pricing](https://aws.amazon.com/vpc/pricing/), [Amplify pricing](https://aws.amazon.com/amplify/pricing/), [Bedrock pricing](https://aws.amazon.com/bedrock/pricing/), [Transcribe pricing](https://aws.amazon.com/transcribe/pricing/), [Polly pricing](https://aws.amazon.com/polly/pricing/).

## 11. Teardown after the hackathon

Deleting only the application process does not stop EC2, EBS, Elastic IP or Secrets Manager billing. Keep data only if it is needed.

1. Export/verify the final PostgreSQL backup in S3.
2. Decide whether to retain the private S3 bucket and database backups.
3. Delete the CloudFormation stack to release the EC2 instance, EIP, VPC, roles, secrets and CloudWatch log groups.
4. The S3 bucket has `DeletionPolicy: Retain` intentionally to protect user files. Empty and delete it separately only after explicit data-retention approval.
5. Delete Amplify app hosting if it is no longer needed.

Never delete the bucket or backups until the group has confirmed the data is no longer required.
