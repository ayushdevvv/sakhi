# SakhiSarthi demo guide

SakhiSarthi supports four primary workspace roles:

1. SHG Leader
2. SHG Member
3. Buyer
4. Federation / NGO

Use the role selector from the landing page. Production sign-up creates an authenticated account; it is not a public role switch or a pre-authenticated demo identity.

## Recommended demonstration journey

Use a dedicated test group and clearly marked illustrative records. Do not enter real personal, bank or financial information into a shared hackathon demo.

1. Create an SHG leader account and configure the group.
2. Add test members and record their skills and current availability.
3. Create a versioned textile, food-processing or handicraft production template.
4. Create an order. Use Bedrock order extraction to produce a draft, then have the leader confirm missing requirements.
5. Run deterministic costing and inspect the pricing breakdown.
6. Generate a FairWork proposal and review the explanation and capacity constraints.
7. Have the leader approve the proposal and members accept their tasks.
8. Record production events, a shortage and a QC issue. Keep human approval for defect acceptance/rejection and rework.
9. Calculate earnings only from approved quantities and agreed rates. Submit a settlement proposal for group approval.
10. Open Agent Studio to inspect six agent runs and their backend tool traces.
11. Demonstrate Hindi/Kannada/Indian-English transcription through Amazon Transcribe and Hindi/Indian-English audio through Amazon Polly. Kannada speech output remains text because Polly has no configured Kannada voice.

## AI and financial safety

Bedrock interprets, extracts, explains and recommends. Python business rules calculate prices, constrain allocation and reconcile money. An LLM cannot approve orders, reject production, edit ledger entries or execute payouts. A group-authorised human must approve consequential actions.

## Local development

Local development can use the explicit rules-only fallback when AWS is not configured. This is a developer mode, not a production AI provider. Demo seeding must be explicitly enabled and must use synthetic data only.

## Production environment

Use AWS Amplify for the frontend and the EC2 deployment described in [`AWS_DEPLOYMENT.md`](AWS_DEPLOYMENT.md). Keep `VITE_WORKSPACE_ENTRY_MODE=account`, `DEMO_MODE=false`, `SEED_DEMO=false` and `PUBLIC_WORKSPACE_MODE=false`.
