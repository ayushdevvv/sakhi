# Build Validation Record · 30 November 2026

This record separates checks run against the source package from deployment tests that require an AWS account, installed cloud permissions and a network-enabled frontend build. Static parsing must not be described as a successful AWS deployment or a production Vite build.

## Source checks completed in this build environment

| Check | Result |
|---|---|
| Python compile (`backend/app`, migrations and tests) | Passed |
| Backend tests | **19 passed, 3 skipped** |
| Frontend route verification | Passed |
| JavaScript/JSX syntax parse | **14 files passed** |
| Deployment shell scripts (`bash -n`) | Passed |
| CloudFormation YAML syntax parse | **22 resources, 8 parameters, 7 outputs parsed** |
| Voice tenant isolation / private-prefix tests and order-contact redaction | Passed |

The three skipped backend tests require optional packages not installed in this environment: LangGraph for graph execution, and `pwdlib` for password hashing/authentication tests. These packages are listed in `backend/requirements.txt` and the LangGraph checkpoint package is included in the production dependency file.

## Not verified in this environment

- A complete Vite production bundle. Frontend dependencies were not installed here; `npm install` previously timed out. Amplify must perform the actual build from the repository.
- AWS CloudFormation semantic validation with `cfn-lint` or `aws cloudformation validate-template`; neither AWS CLI nor `cfn-lint` is available in this environment. The template was parsed as YAML and its resource/parameter/output structure inspected, but this is not equivalent to an AWS deployment.
- Live IAM role access, Bedrock Nova Lite invocation, S3 read/write, Transcribe job execution, Polly audio, SES delivery, CloudWatch ingestion and Systems Manager commands.
- EC2 bootstrap, PostgreSQL startup, migration execution on the target instance, checkpoint persistence after restart, and a tested S3 backup restore.
- Amplify deployment, `VITE_API_BASE`, HTTPS, CORS and SPA rewrite behaviour.

## Required before a real pilot

1. Install all dependencies and run the full tests, including the three currently skipped tests.
2. Run `npm install`, `npm run verify:routes` and `npm run build` in the `frontend` directory.
3. Run `cfn-lint infrastructure/aws/ec2/sakhisarthi-ec2.yaml`, review the change set, and deploy to a test AWS account first.
4. Confirm the account can invoke `apac.amazon.nova-lite-v1:0` from `ap-south-1`. The profile uses AWS-managed cross-region inference; eligibility and model access are account/plan dependent.
5. Test the complete order-to-settlement journey with synthetic records, tenant isolation, Transcribe group ownership, private S3 objects and backup restore.
6. Validate accessibility and voice accuracy with consented Kannada, Hindi and Indian-English speakers before field use.

## Release position

This archive is a deployable hackathon/pilot source and infrastructure package. **It is not deployed and has not passed live AWS integration testing.** The included topology is a cost-optimised single-node deployment: API and PostgreSQL share one EC2 instance. It has a single failure domain and is not a high-availability production architecture.
