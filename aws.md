# SakhiSarthi on AWS

## Architecture, deployment, memory, security and operations

This guide describes the AWS infrastructure represented by the current repository. It separates what the CloudFormation template and application already deploy from what should be added before a larger production rollout.

The current design is intentionally compact for a hackathon and controlled pilot. It uses AWS Amplify for the web client and one Graviton EC2 host for the API, PostgreSQL and workflow orchestration. Model inference and speech processing are managed AWS services. Private files and database backups are stored in S3.

## 1. Architecture at a glance

### User request path

1. A member, group leader, buyer or federation user opens the frontend hosted by AWS Amplify.
2. The browser calls the FastAPI service through the HTTPS API hostname.
3. DNS resolves the API hostname to the EC2 Elastic IP.
4. Caddy terminates TLS and forwards the request to Uvicorn on the loopback interface at port 8000.
5. FastAPI authenticates the account and checks role and group scope.
6. SQLAlchemy reads or updates PostgreSQL on the same EC2 host.
7. A guided workflow is coordinated by LangGraph. Deterministic business functions calculate costs, allocation constraints, recovery suggestions and earnings.
8. When advisory reasoning is needed, the backend calls Amazon Bedrock through the AWS SDK.
9. File and voice workflows use private S3, Amazon Transcribe or Amazon Polly as configured.
10. Application, proxy and database logs are sent to CloudWatch. EC2 resource metrics are also published to a dedicated CloudWatch namespace.

### Deployment components

**Frontend:** AWS Amplify builds the React application from the `frontend` directory and publishes the Vite output directory named `dist`.

**Compute:** One Amazon EC2 T4g instance uses an AWS Graviton2 processor and Ubuntu 24.04 LTS for ARM64.

**Application process:** Uvicorn runs one worker under systemd. The API listens only on `127.0.0.1:8000`. Systemd restarts the service when it exits.

**Database:** PostgreSQL runs on the same EC2 host and listens on loopback. It is not exposed through the security group.

**Workflow state:** Production LangGraph checkpoints use PostgreSQL through `PostgresSaver`. The development fallback uses `MemorySaver` and is not durable across process restarts.

**Reverse proxy:** Caddy serves the public API hostname, obtains its HTTPS certificate and proxies requests to Uvicorn.

**Private objects:** S3 stores uploads, quality evidence, voice recordings, voice transcripts, deployment packages and daily PostgreSQL dumps.

**AI inference:** Amazon Bedrock runs the Amazon Nova Lite model outside the EC2 host.

**Speech input:** Amazon Transcribe reads private audio from S3 and writes transcription results back to private S3.

**Speech output:** Amazon Polly synthesizes supported spoken statements.

**Secrets:** AWS Secrets Manager stores the generated application signing secret and database password.

**Operations:** AWS Systems Manager manages the instance and deployment commands. CloudWatch receives logs and machine metrics.

**Optional email:** Amazon SES sends group invitations only when a verified sender and sending access have been configured.

## 2. AWS Region and Bedrock inference profile

The current CloudFormation default Region is `ap-southeast-2`, which is Asia Pacific Sydney. The application sets `AWS_REGION` to the stack Region and the model identifier to:

```text
apac.amazon.nova-lite-v1:0
```

This identifier is a geographic APAC inference profile, not a locally installed model. The backend calls the Bedrock Runtime `Converse` operation through `boto3`.

The profile can route an inference request to supported destinations within the APAC geography. AWS currently lists Tokyo, Seoul, Osaka, Mumbai, Singapore and Sydney as destinations for a request sourced from Sydney. The actual eligible destinations are governed by the inference profile and AWS service availability. Do not claim that a request is processed only in Sydney or only in India.

For a data residency requirement, inspect the profile with the Bedrock control plane operation named `GetInferenceProfile` from the source Region and review every model ARN returned in its `models` field. Review the current AWS account policy and organisation service control policies as well. A geographic profile limits routing to its geography, but it is still cross Region processing.

The model supports text and image inputs through the Bedrock Runtime Converse API. The current adapter uses it for structured JSON reasoning and suspected findings from a submitted quality image. It does not use Bedrock to calculate the official cost, allocate work, accept a quality batch or initiate settlement.

### What runs on Bedrock

• Order extraction can identify buyer, product, quantity, unit, deadline, category and specifications from supplied text. Missing details remain explicitly missing.

• Agent advisory can summarise evidence, identify risks, suggest next steps and prepare questions for the responsible person.

• Image review can report visible observations and suspected defects for an inspector to examine.

• The response is parsed as structured JSON and validated against application schemas.

• If Bedrock is unavailable, the application can continue with its deterministic tools and rules only response path where supported.

### What does not run on Bedrock

• The model does not own the customer database.

• The model does not receive direct database write tools.

• The model cannot change a costing value, agreed labour rate or margin.

• The model cannot activate a FairWork allocation or change a task quantity.

• The model cannot accept or reject a quality batch.

• The model cannot edit a ledger, approve a settlement or mark a real bank payment as sent.

### Model request limits in the current code

The Bedrock adapter limits text prompts before sending them. The order extraction prompt uses a shorter request budget than general advisory evidence. The agent advisory asks for concise structured output. The adapter sets a low temperature and requests JSON shaped responses, then validates the result in Python.

The Bedrock client now uses a five second connection timeout and a seventy second read timeout with one total attempt. The browser gives a longer bounded deadline to a complete agent workflow so a slow request eventually returns a recoverable error instead of leaving a spinner active indefinitely. Standard API calls also have a finite deadline, and independent page resources load separately so one unavailable service does not hide unrelated records. Authentication does not perform a redundant session lookup after a successful login or account creation response. Page level recovery handling prevents an unexpected render exception from leaving a blank workspace.

### Privacy before model inference

The language adapter removes direct account, member, buyer, task and file identifiers from structured advisory evidence. It replaces member and buyer display names with a redacted value where those fields are identified. The order extraction path removes email addresses, Indian mobile numbers and a recognised bank code pattern before inference.

This is data minimisation, not a substitute for a formal privacy assessment. Avoid sending unnecessary personal information in free text. The application team should review all new prompts and input fields before enabling them for real member data.

## 3. Bedrock and EC2 memory are separate

This distinction is essential when planning performance.

**Bedrock model memory is managed by AWS.** The model weights, accelerator memory and model serving infrastructure do not run inside the EC2 operating system. They do not occupy the EC2 instance RAM.

**EC2 memory is application memory.** It is shared by Ubuntu, Python, FastAPI, Uvicorn, LangGraph, PostgreSQL, Caddy, AWS Systems Manager Agent, CloudWatch Agent, file parsing and request payloads.

**Workflow memory is application state.** In local development, LangGraph uses an in memory saver when a durable checkpoint URL is not configured. Production sets a PostgreSQL checkpoint URL and uses `PostgresSaver`. This workflow memory is stored in PostgreSQL, not in Bedrock model RAM.

**Offline browser memory is separate again.** Dexie stores a member task snapshot and queued progress mutations in browser IndexedDB. This is not an AWS service and does not replace the server database.

## 4. EC2 instance sizes and RAM

The CloudFormation template permits three instance types. All three have two virtual CPUs. Their memory capacity and baseline CPU credit performance differ.

### Current default: t4g.small

• 2 vCPU.

• 2 GiB RAM.

• Baseline CPU performance of 20 percent per vCPU.

• Earns 24 CPU credits per hour.

This is the low cost default in the current template. It is useful for a small pilot or basic API smoke test, but it is tight for a process that runs PostgreSQL and the Python application together. Image handling, PDF parsing, spreadsheets and concurrent API requests can create short lived memory peaks.

### Mid sized option: t4g.medium

• 2 vCPU.

• 4 GiB RAM.

• Baseline CPU performance of 20 percent per vCPU.

• Earns 24 CPU credits per hour.

This is a better starting point for a supervised hackathon demonstration with real browser requests, a small database and occasional Bedrock calls. It provides twice the RAM of the current default but does not provide more vCPUs or a higher baseline CPU percentage.

### Larger option: t4g.large

• 2 vCPU.

• 8 GiB RAM.

• Baseline CPU performance of 30 percent per vCPU.

• Earns 36 CPU credits per hour.

This is the safer option among the three template choices for a heavier pilot, particularly when order documents, image evidence, reports and more concurrent users are involved. It remains a single instance and is not an autoscaling design.

AWS can change available instance families, account quotas and commercial terms. Confirm the exact specification and launch availability in the target Region before deployment.

## 5. Practical memory budget

The figures below are planning estimates, not measurements from a live production host. They vary with database size, Python dependencies, active requests, uploaded files and operating system cache behaviour.

### Ubuntu and system services

Allow roughly 300 to 600 MiB for the operating system, system services and basic daemon activity during planning. The actual baseline changes after packages and agents are installed.

### PostgreSQL

Allow roughly 300 to 700 MiB for a small database and low connection count. Shared buffers, query memory, sort operations, maintenance and connection growth can raise this amount. The current deployment does not use an external managed database. Dashboard and order register endpoints batch related buyer, task and template records to avoid query growth proportional to order count. The Quality queue uses one group scoped query and a composite index rather than making a detail request for every order.

### FastAPI, Uvicorn and LangGraph

Allow roughly 500 to 1000 MiB for one Python API worker and its imported libraries during a light workload. More may be used during concurrent operations, large JSON payloads, workflow execution or data processing.

### Caddy, Systems Manager and CloudWatch agents

Allow roughly 150 to 350 MiB for the reverse proxy and AWS management agents. This is an estimate and should be verified from the running processes.

### Request bursts and file processing

PDF parsing, spreadsheet processing, image upload and image preparation can create an additional temporary memory requirement. The exact peak depends on file size and parsing behaviour. A Bedrock call itself does not transfer model weights to EC2, but the application still holds request data, prompt strings and response objects while a call is in progress.

### Why the small default can become unstable

A 2 GiB instance has little headroom once the API, PostgreSQL and operating system are all active. Linux may reclaim file cache, but it cannot reclaim all live Python or database memory. If available memory falls too far, the operating system can invoke the out of memory killer, causing PostgreSQL or Uvicorn to exit and the service to restart.

For a judged demonstration, the recommended configuration is `t4g.medium` at minimum. Choose `t4g.large` when the demonstration includes document intake, photo review or several simultaneous users. Do not present the default `t4g.small` as a high concurrency production size.

## 6. Memory and health monitoring

The CloudFormation user data installs the CloudWatch Agent and configures a dedicated namespace named `SakhiSarthi/EC2`.

The agent collects the following measurements every 60 seconds:

• Memory used percentage and available memory.

• Swap used percentage.

• Root filesystem used percentage.

• Total CPU idle, user, system and I O wait measurements.

The agent also sends application, Caddy and PostgreSQL log files to CloudWatch log groups. The log groups are configured with a seven day retention period.

This release publishes the metrics but does not create CloudWatch alarms. In the AWS Console, create alarms for sustained memory usage above 85 percent, root disk usage above 80 percent, high CPU utilisation, low CPU credit balance and EC2 status check failure. Tune the thresholds after observing a normal workload. A short spike during an image upload is not necessarily a sustained capacity problem.

The application exposes `/health` for a service summary and `/health/ready` for the database and expected migration readiness check. A successful liveness response alone does not prove Bedrock, voice, email or file upload permissions are correct.

## 7. EC2 host and operating system

The template uses the current Canonical Ubuntu 24.04 LTS ARM64 image from the public AWS Systems Manager parameter store. This allows the stack to resolve an updated Ubuntu image during creation instead of pinning a manually copied AMI identifier.

The first boot script installs:

• PostgreSQL and PostgreSQL support packages.

• Python 3.12, its virtual environment support and native build dependencies.

• AWS CLI version 2 for ARM64.

• Caddy as the HTTPS reverse proxy.

• AWS Systems Manager Agent.

• Amazon CloudWatch Agent.

• UFW and unattended security updates.

The application directory is `/opt/sakhisarthi`. The service account is `sakhisarthi`. The protected environment file is `/etc/sakhisarthi/sakhisarthi.env`. Logs are written under `/var/log/sakhisarthi` and the application runs from a Python virtual environment managed by the deployment helper.

Systemd starts PostgreSQL before the API. The API service is configured for one Uvicorn worker and listens on loopback port 8000. The one worker setting is deliberate for the low memory instance size. It also means a long running synchronous operation can occupy the only worker. Moving to several workers without raising memory and testing database pool limits is not a safe scale strategy.

## 8. Networking and HTTPS

The current template creates a VPC with CIDR `10.42.0.0/16` and a public subnet with CIDR `10.42.1.0/24` in one availability zone. It attaches an Internet Gateway and a route for outbound internet access.

The instance network interface does not receive a normal auto assigned public address. A VPC Elastic IP is associated with the instance.

The security group allows inbound TCP port 80 and port 443 from the public internet. SSH is not enabled by default. A key pair and a fixed source CIDR can be supplied only when explicitly required. Never open port 22 to every IPv4 address.

Caddy receives the API hostname and obtains its TLS certificate. If a custom API domain is not supplied, the template derives a hostname from the Elastic IP using the sslip.io service. A custom domain should point to the Elastic IP before the certificate is requested.

PostgreSQL remains bound to loopback and must not be added to the public security group. The API is the only supported route to business data.

The template enables the EC2 metadata endpoint but requires IMDSv2 session tokens. This reduces the risk of direct unauthenticated metadata access from a process.

## 9. EBS storage and database placement

The EC2 root disk is an encrypted gp3 EBS volume. Its default size is 30 GiB. The template allows a value from 20 to 100 GiB.

PostgreSQL data, application releases and local service files reside on the EC2 host. The root EBS volume is marked for deletion when the EC2 instance is terminated. The current architecture therefore depends on the S3 database backup process before any instance replacement or termination.

The application database and LangGraph checkpoint tables share the PostgreSQL database. This is operationally simple and avoids a separate managed database charge, but it also means API traffic, checkpoint writes and database maintenance compete for the same CPU, memory and disk.

The current design does not deploy Amazon RDS, Multi AZ PostgreSQL, EBS snapshots or automatic point in time recovery. Those are production hardening steps, not existing features.

## 10. Private S3 design

CloudFormation creates one private S3 bucket. The bucket has all public access block settings enabled, bucket owner enforced object ownership and default server side encryption with AES256.

The bucket policy denies requests that do not use secure transport. The EC2 application role can list the private prefix and read, write or delete objects within that prefix. The bucket is retained when the stack is deleted so deleting the application stack does not automatically delete the bucket and its contents.

The application uses the prefix `private` and separates its objects by purpose.

### Documents and quality evidence

Private uploads can be linked to a group, order, task or inspection. Access is mediated by authenticated API endpoints with group and record scope checks. The object key is not a public download URL.

### Voice input

Voice recordings are written under the private voice input path. The Transcribe service role can read that input path. The lifecycle rule expires voice input after three days.

### Voice transcripts

Transcribe writes output under the private voice transcript path. The application reads the transcript through its private storage adapter. The lifecycle rule expires transcripts after seven days.

### Database backups

The daily PostgreSQL backup process writes a custom format dump under the private database backup path. The lifecycle rule expires these backup objects after 30 days.

### Deployment packages

Backend release packages are uploaded under the private deployment path. They expire after seven days. Incomplete multipart uploads are cleaned after two days.

The current lifecycle rules do not automatically expire ordinary document or quality evidence objects. Set a documented retention policy for these objects before a live SHG pilot. Do not assume that every S3 object is deleted by the voice or backup lifecycle rules.

## 11. IAM roles and AWS credentials

The instance uses an EC2 instance profile. The application does not require permanent access keys in source files or the server environment.

The attached managed policies provide Systems Manager access and CloudWatch Agent permissions. The additional application policy is scoped to the S3 private prefix and the configured Bedrock model resources where possible.

The EC2 role can:

• Read, write and delete private S3 objects inside the configured private prefix.

• List that private S3 prefix and read the bucket location.

• Invoke the configured Amazon Nova Lite inference profile and its foundation model resource through Bedrock Runtime.

• Start and inspect Transcribe jobs.

• Call Polly speech synthesis.

• Pass only the configured Transcribe data access role to the Transcribe service.

• Read the application JWT secret and database password from Secrets Manager.

• Use Systems Manager and CloudWatch Agent permissions through the attached managed policies.

When SES is configured, an additional policy permits sending from the specified verified identity. The SES permission is not added when the sender parameter is blank.

The separate Transcribe role can read the private voice input objects and write private transcript objects. It trusts the Transcribe service and is scoped to the current AWS account and Region.

## 12. Secrets Manager and environment configuration

CloudFormation creates two secrets: an application signing secret and the PostgreSQL password. The values are generated by AWS rather than committed to the repository.

During first boot, EC2 retrieves the secrets using its instance role and writes the generated values into `/etc/sakhisarthi/sakhisarthi.env`. The file is owned by root and the application service group with restricted read permissions.

Important production values include:

```text
ENVIRONMENT=production
AWS_REGION=ap-southeast-2
AWS_BEDROCK_ENABLED=true
BEDROCK_MODEL_ID=apac.amazon.nova-lite-v1:0
AWS_S3_PREFIX=private
AWS_TRANSCRIBE_ENABLED=true
AWS_POLLY_ENABLED=true
LANGGRAPH_CHECKPOINT_ENABLED=true
DATABASE_HOST=127.0.0.1
DATABASE_PORT=5432
```

CloudFormation also sets the actual database password, database URL, checkpoint URL, bucket name, Transcribe role and frontend origin. Do not copy generated secrets into Amplify environment variables. The browser only needs the public API base URL.

## 13. Amazon Transcribe

The voice input path stores the uploaded audio in private S3 before starting a Transcribe job. The API submits a job name that contains a hash derived from the group identifier rather than exposing the group identifier directly in the S3 key or job name.

The current application supports `hi-IN`, `kn-IN` and `en-IN` transcription. It uses the explicit Transcribe data access role so the service can read the input object and write its transcript result.

The frontend polls the job status through the authenticated API. A completed transcript is returned to the user for review. The transcript is not silently written into an order, task or payment record. The user must review and submit the content through the normal workflow.

## 14. Amazon Polly

The configured speech output uses the Polly neural voice named `Kajal` for Hindi and Indian English. Text is capped before synthesis. Kannada speech output is not available through the current voice mapping, so a Kannada statement remains readable as text.

Polly returns audio to the API and the browser plays the response. Polly does not have access to the group database and does not approve or submit any record.

## 15. Amazon SES

SES is optional in the CloudFormation template. The sender parameter is blank by default. To enable email invitations:

1. Verify the intended sender identity in SES in the deployment Region.
2. Confirm the AWS account has the required sending access and is not restricted to the SES sandbox for the target recipients.
3. Set the sender value in the CloudFormation stack.
4. Confirm the conditional IAM policy was created for the verified identity.
5. Test invitation delivery and one time token expiry with an authorised test account.

When SES is not configured, the application cannot send invitation messages. Do not describe invitation email as live until the sender and account permissions have been verified.

## 16. CloudWatch logging and metrics

The current deployment creates three log groups:

• `/sakhisarthi/api` for FastAPI application logs.

• `/sakhisarthi/caddy` for reverse proxy access logs.

• `/sakhisarthi/postgresql` for PostgreSQL logs.

Each group has seven day retention configured by CloudFormation. The CloudWatch Agent also publishes metrics into `SakhiSarthi/EC2` at 60 second intervals. These include memory, available RAM, swap use, root disk use and CPU breakdown.

The metrics allow an operator to distinguish several failure patterns. Rising memory with stable CPU can indicate insufficient RAM or a file processing peak. High CPU and falling CPU credits can indicate sustained work on a burstable instance. Rising disk use can indicate database growth or accumulating uploads. PostgreSQL errors with a healthy API process can point to database connection or storage issues.

No custom alarm resources are provisioned by the current template. Create alarms and notifications in the AWS account before the pilot. CloudWatch log and metric ingestion may incur charges. The frontend also enforces bounded request deadlines and exposes a recoverable error when the API or database does not respond. This protects the user experience from an indefinite spinner, but it does not make an unhealthy EC2 instance healthy. Investigate the matching API, PostgreSQL, memory, swap and CPU signals.

## 17. Deployment procedure

### Step 1. Prepare the AWS account

1. Choose the Region `ap-southeast-2` or intentionally update the application and stack configuration together.
2. Confirm the account can create the required EC2, VPC, EBS, Elastic IP, IAM, S3, Secrets Manager, CloudWatch and Systems Manager resources.
3. Confirm Bedrock model access and inference profile availability.
4. Create an AWS Budget and review the account credit and service eligibility.
5. Decide the EC2 size before the stack is created. For a supervised demonstration, prefer `t4g.medium` or `t4g.large` over the default `t4g.small`.

### Step 2. Build the frontend with Amplify

1. Push the repository to a Git provider supported by Amplify.
2. Create an Amplify web application and select this repository and branch.
3. Set the monorepo application root to `frontend`.
4. Use the repository `amplify.yml` build definition.
5. Set `AMPLIFY_MONOREPO_APP_ROOT` to `frontend`.
6. Set `VITE_API_BASE` to the HTTPS API base followed by `/api/v1` after the backend stack provides the output.
7. Deploy the frontend and record its exact HTTPS origin.

Vite embeds public environment variables at build time. When `VITE_API_BASE` changes, start a new Amplify build.

### Step 3. Create the backend stack

The CloudFormation template is stored under `infrastructure/aws/ec2`. Upload that template through the CloudFormation console and create a new stack.

Set the instance type, frontend origin, optional API domain, root volume size and optional verified SES sender. Keep the SSH key and SSH source CIDR blank when using Systems Manager only. Acknowledge the IAM resource creation prompt.

Wait for the stack to complete. Confirm the EC2 instance is running and appears online in Systems Manager. Copy the outputs named `ApiBaseUrl`, `ApiHost`, `InstanceId`, `S3BucketName` and `Ec2RoleArn` for the deployment and verification steps.

### Step 4. Deploy the backend release

The repository contains a backend release helper under `scripts`. Run it from CloudShell or another trusted terminal after selecting the same AWS Region and account as the stack.

The helper reads the instance identifier and bucket from CloudFormation outputs, packages the backend and required data files, uploads the archive to private S3, then asks Systems Manager to install and activate the release.

The remote installer creates the Python environment, installs production packages, applies Alembic migrations, initialises PostgreSQL LangGraph checkpoint storage, writes the systemd service and restarts the API. It checks the readiness endpoint and expected migration revision before reporting success.

### Step 5. Connect the frontend origin

Set the exact Amplify HTTPS origin in the protected backend environment and CORS configuration. Use the repository origin configuration helper through CloudShell or Systems Manager. Trigger a new frontend build if the public API base was changed.

### Step 6. Verify the live application

Open the API host and confirm HTTPS is valid. Check `/health` and `/health/ready`. The ready response should identify PostgreSQL and the expected Alembic revision.

Complete a browser workflow using real test accounts created through the account process. Verify signup, sign in, invitation acceptance, group access, buyer order creation, costing, member invitation, member work acceptance, progress, quality review and member earnings. Do not use public demo logins because this application release has no demo mode.

Test Bedrock, Transcribe, Polly, private file upload, S3 reads, database backup and restore as separate service checks. A healthy API response alone does not verify every integration.

## 18. Release deployment and service recovery

The deployment helper transfers a versioned archive through S3 and uses Systems Manager Run Command to invoke the remote installer. This avoids the need for a permanently open SSH port.

The remote installer activates the release, applies migrations, prepares checkpoint storage and restarts systemd. The systemd unit is named `sakhisarthi.service` and writes standard output and error to the application log.

For a service restart, inspect the systemd service status and the API log group. For a database issue, inspect PostgreSQL logs and verify local port 5432 is accepting connections. For a proxy issue, inspect the Caddy access and service logs and confirm the API host resolves to the current Elastic IP.

Do not delete the PostgreSQL data directory, force an Alembic revision or replace the root EBS volume as a way to bypass an error. Preserve the current database and backup objects before recovery work.

## 19. PostgreSQL backups and recovery

The deployment helper installs a daily database backup at 01:17 UTC. It invokes `pg_dump` against local PostgreSQL in custom format, then copies the dump to the private S3 database backup path using server side AES256 encryption.

The S3 lifecycle rule expires database backup objects after 30 days. The backup process removes its temporary local dump after the upload command finishes.

The current repository does not automate a complete restore, continuous WAL archiving, point in time recovery or EBS snapshot creation. A backup that has not been restored and tested is not a proven recovery plan.

Before real group onboarding, perform a restore drill into a separate PostgreSQL instance. Verify account login, group records, orders, tasks, ledger entries and LangGraph checkpoint tables. Record who can perform the restore and how long it takes. Preserve a recovery copy before any instance replacement.

## 20. Costs and budget controls

The exact bill depends on Region, instance size, hours running, network transfer, inference tokens, voice duration, object storage, CloudWatch ingestion and SES volume. Do not publish a single fixed monthly cost without calculating it from the target account and current Region prices.

Cost categories include:

• EC2 compute for the selected T4g instance.

• Encrypted gp3 EBS capacity and I O.

• Elastic IP and public data transfer treatment according to current AWS billing rules.

• Amplify build minutes, hosting and data transfer.

• Bedrock input and output tokens for each model invocation.

• Transcribe audio processing duration.

• Polly characters synthesized.

• S3 object storage, requests and data transfer.

• CloudWatch custom metrics, log ingestion, retention and alarm evaluation.

• SES messages if invitation email is enabled.

Create a monthly AWS Budget and an alert well before the budget is exhausted. Review Bedrock invocation count, prompt length, generated token count and retry rate. Keep the file size limit appropriate. Use S3 lifecycle policies for temporary media and backups. Avoid leaving multiple EC2 instances running after tests.

## 21. What is deployed and what is not

### Present in the current template or application

• Amplify frontend hosting configuration.

• One EC2 host with an Elastic IP.

• Ubuntu 24.04 ARM64 and AWS Graviton2 T4g sizing options.

• PostgreSQL on the EC2 host.

• Uvicorn and FastAPI behind Caddy.

• Private encrypted S3 bucket with public access blocked.

• Amazon Bedrock Nova Lite APAC inference profile.

• Amazon Transcribe and Amazon Polly integrations.

• Optional Amazon SES sender permission.

• Secrets Manager secrets and EC2 instance profile.

• Systems Manager instance management and remote deployment.

• CloudWatch application, Caddy and PostgreSQL logs.

• CloudWatch EC2 memory, swap, root disk and CPU metrics.

• Daily PostgreSQL dump to S3 with 30 day lifecycle expiry.

### Not currently deployed

• Amazon RDS or Multi AZ PostgreSQL.

• Application Load Balancer.

• Auto Scaling group or multiple API instances.

• NAT Gateway or private application subnet.

• Amazon ElastiCache or Redis.

• Amazon SQS or EventBridge job queue.

• AWS WAF.

• Continuous database replication or point in time recovery.

• Automated backup restore validation.

• Custom CloudWatch alarms and notification topics.

• A live payment gateway.

Do not put these absent services on an architecture diagram as if they are running. They are potential next steps.

## 22. Recommended scale path

### Hackathon and supervised demonstration

Use `t4g.medium` as the balanced starting point. Use `t4g.large` if the demo includes heavier file parsing, visual inspection or multiple simultaneous users. Keep the single Uvicorn worker and monitor memory and CPU credits. Use small, consented test records and verify the complete role journey before presentation.

### Controlled pilot

Move PostgreSQL to a managed database with automated backups and point in time recovery. Keep S3 as private object storage. Add CloudWatch alarms and alert routing. Add a formal restore drill, file scanning, stricter session handling, distributed rate limiting and clear privacy notices. Review the cross Region Bedrock routing policy with the organisation's data residency requirements.

### Growing multi group service

Separate API compute from database compute. Place API instances behind an Application Load Balancer and deploy them across multiple availability zones. Use an Auto Scaling group after measuring CPU, memory and request latency. Add a durable queue for long running document, voice and image tasks. Move background work away from the single request worker. Add a tenant isolation review, WAF rules, central audit monitoring, incident response procedures and a formal security assessment.

### Financial scale

Integrate a payment provider only after a documented authorisation model, reconciliation process, duplicate protection and dispute procedure are in place. Keep the member ledger separate from payment provider settlement status. The external payment response should be recorded as evidence, never inferred from an AI response.

## 23. Operational checklist

Before each release:

1. Confirm the frontend API base points to the intended backend.
2. Confirm the CloudFormation stack and EC2 instance are healthy.
3. Confirm Systems Manager reports the instance online.
4. Confirm `/health/ready` reports PostgreSQL and the expected migration.
5. Review CloudWatch memory, disk, CPU and log signals.
6. Verify the latest database backup exists in private S3.
7. Verify Bedrock model access and inspect the current inference profile routes.
8. Test private upload and download with an authenticated group account.
9. Test voice transcription in Hindi, Kannada and Indian English.
10. Test Polly in Hindi and Indian English and confirm Kannada remains text.
11. Test signup, sign in, invitation acceptance and role based access.
12. Run a complete order, costing, allocation, progress, inspection and earnings scenario.
13. Confirm no demo accounts, sample production records or public workspace bypass is enabled.
14. Review outstanding security and privacy issues before allowing real member data.

## 24. AWS references

Use the official AWS console and documentation for the current account Region, quotas, pricing and service behaviour.

• [Amazon EC2](https://aws.amazon.com/ec2/)

• [Amazon Bedrock](https://aws.amazon.com/bedrock/)

• [Amazon S3](https://aws.amazon.com/s3/)

• [Amazon Transcribe](https://aws.amazon.com/transcribe/)

• [Amazon Polly](https://aws.amazon.com/polly/)

• [Amazon CloudWatch](https://aws.amazon.com/cloudwatch/)

• AWS Secrets Manager service information is available through the AWS console and official service documentation.

• [AWS Amplify](https://aws.amazon.com/amplify/)

• [Amazon Nova Lite model information](https://docs.aws.amazon.com/bedrock/latest/userguide/home.html)

• [Bedrock regional inference information](https://docs.aws.amazon.com/bedrock/latest/userguide/home.html)

The current model routing and EC2 size information was checked against AWS documentation on 30 November 2026. Recheck it before the next deployment because model availability, Region support, account quotas and prices can change.
