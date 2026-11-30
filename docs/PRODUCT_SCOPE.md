# SakhiSarthi Product Scope

## North star

Coordinate one SHG's complete order-to-earnings lifecycle while keeping members informed, member records explainable and consequential decisions under group control.

## Primary journeys

1. **Order intake:** buyer request arrives as text, image/PDF or member-entered form. Bedrock can extract a structured draft and missing fields. A leader confirms the real order terms.
2. **Template selection:** leader selects a category template whose version captures BOM, production operations, skills, QC rules and labour assumptions.
3. **Costing:** deterministic domain code calculates known material, labour, packaging, quality/overhead, transport and wastage inputs. Supplier quotations can be compared. Missing values are visible; the agent does not invent them.
4. **FairWork:** deterministic allocation uses verified skills, recorded availability, capacity and accepted commitments. An agent explains the proposal. Leader approval and member acceptance are separate actions.
5. **Production:** members review tasks, receive instructions in their preferred language, report progress, shortages and blockers. Offline events sync with idempotency and conflict handling.
6. **Quality:** template-defined checks collect inspections, measurements and photos. Bedrock can organise visual evidence into suspected findings. The inspector decides acceptance, rejection or rework.
7. **Earnings:** deterministic calculations use approved quantities and agreed rates. Members receive statements and explanations. Posted ledger entries are immutable.
8. **Settlement:** group approvers review and approve a settlement proposal. A ledger status does not represent an actual bank/UPI transfer.

## Six agent roles

Each agent has a versioned role, structured input/output, scoped evidence, explicit tool allowlist, failure handling and approval boundaries. LangGraph coordinates workflows; Amazon Bedrock provides language intelligence; FastAPI domain services enforce permissions and execute business transactions. Agents have no direct database-write or payment authority.

## AWS provider boundary

Hosted inference/storage/voice/email use Amazon Bedrock, S3, Transcribe, Polly and optional SES. AWS IAM roles are used for service authentication. The application does not call Groq, OpenAI, Lyzr, BHASHINI, Supabase, a third-party object store or a non-AWS hosted database in its supported AWS mode.

## First pilot

A controlled pilot should begin with one SHG and a small, consented group. Configure one real production template, record actual availability and labour rates with the group, enter a buyer order and complete the full path through QC and settlement approval. A demonstration with illustrative records must be labelled synthetic; it is not evidence of field impact.

## Out of scope until separately integrated and tested

- Automated bank/UPI disbursement or payment gateway execution.
- Government platform write access or official scheme eligibility decisions.
- Automated product rejection based solely on AI image analysis.
- Unreviewed member assignment or changes to labour rates.
- Cross-federation record access without an explicit federation membership and policy model.
- Kannada speech synthesis using Amazon Polly (the supported response is text in this release).
