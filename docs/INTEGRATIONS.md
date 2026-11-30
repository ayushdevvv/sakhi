# AWS Integration Reference

The supported hosted integration boundary is AWS-only. The API uses the AWS SDK (`boto3`) with temporary credentials from the EC2 instance profile. No cloud provider API key belongs in the frontend or in the source repository.

| Capability | AWS integration | Notes |
|---|---|---|
| Text and image intelligence | Amazon Bedrock Converse API | Nova Lite APAC inference profile; recommendations only |
| Private file storage | Amazon S3 | Server-side encryption, public access blocked, authenticated backend access |
| Speech recognition | Amazon Transcribe | Hindi, Kannada and Indian English locale support; verify live model availability in the chosen region |
| Speech synthesis | Amazon Polly | Hindi and Indian English; Kannada is text-only in this build |
| Invitation email | Amazon SES | Optional; sender identity verification and SES sending access required |
| Runtime configuration | AWS Secrets Manager | JWT signing secret and PostgreSQL password |
| Runtime identity | AWS IAM EC2 instance profile | No long-lived AWS keys on EC2 |
| Remote commands | AWS Systems Manager | Session Manager and Run Command |
| Logs | Amazon CloudWatch | API, reverse proxy and PostgreSQL logs |

## Bedrock

The only hosted LLM provider is Amazon Bedrock. The default model identifier is `apac.amazon.nova-lite-v1:0`, configured using `BEDROCK_MODEL_ID`. The EC2 role is authorised to invoke the inference profile and its foundation model. Production startup intentionally fails if Bedrock is disabled or the model ID is absent. Local development can run deterministic/rules-only flows without AWS inference.

The APAC inference profile may route inference to supported AWS regions. Before deployment, verify the account plan, model access, profile availability and applicable regional processing requirements in the Bedrock console. Do not substitute an external provider if access is not available; fix the AWS account/model configuration first.

## Transcribe and Polly

Audio input is captured in the browser, posted to FastAPI, stored in private S3 and submitted to Transcribe using a narrowly scoped Transcribe data-access role. Transcription jobs and results are group-scoped; extracted task updates remain drafts pending member confirmation. Polly returns audio for supported Hindi and Indian-English text. For Kannada, the UI keeps the response in Kannada text rather than claiming unsupported TTS.

## SES

SES is optional. `AWS_SES_FROM_EMAIL` must identify a verified SES sender. An account in the SES sandbox can send only to verified recipient addresses; production sending access is a separate AWS approval. Invitations are not silently logged as sent if SES is unavailable.

## S3 retention

The stack uses a private bucket with block-public-access controls and server-side encryption. The lifecycle policy expires raw voice input after 3 days, transcripts after 7 days, release archives after 7 days and database backups after 30 days. Review these periods against consent, audit, legal and pilot-retention requirements before use with real members.

## Local development

For local Bedrock/S3/voice testing, authenticate with AWS IAM Identity Center or an appropriately restricted developer profile. The AWS SDK default credential chain is used. Never commit AWS access keys. Production uses the EC2 role and does not read static keys from `.env`.


## Cross-Region processing and sensitive data

The default Nova Lite model identifier is the APAC inference profile. AWS may route model inference to one of its supported APAC destination Regions; Mumbai is included, but this is not a Mumbai-only or India-only data-residency guarantee. Order intake removes email, Indian mobile and IFSC-like bank identifiers before sending text to Bedrock. Agent-advisory evidence removes direct user/member identifiers. Never send Aadhaar, bank account details, identity documents or other sensitive personal records to model prompts or image analysis. If strict in-India processing is required, switch only after validating an in-Region Bedrock model in Mumbai and re-testing output quality.
