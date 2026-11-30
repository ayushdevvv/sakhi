# SakhiSarthi Architecture

## Application shape

SakhiSarthi is a modular monolith for identity, tenant boundaries and consequential business state, with a separate logical agent layer orchestrated through LangGraph. This avoids splitting a hackathon product into operationally expensive microservices while preserving provider boundaries.

```text
Members / SHG leaders / buyers / treasurer / inspector
                         |
                AWS Amplify · React PWA
                         |
             HTTPS · Caddy reverse proxy
                         |
         EC2 Graviton · FastAPI modular monolith
             |            |              |
        PostgreSQL    LangGraph       AWS SDK
        + durable     workflows          |
        checkpoints   / six agents       +-- Amazon Bedrock Nova Lite
             |                           +-- Amazon S3
             +-- business engines        +-- Amazon Transcribe
                 costing                 +-- Amazon Polly
                 allocation              +-- Amazon SES (optional)
                 production/QC/ledger
```

## AWS deployment boundary

The current cost-optimised hackathon path is Amplify plus one EC2 Graviton instance. PostgreSQL runs locally on encrypted gp3 EBS and stores both application data and durable LangGraph checkpoints. Daily PostgreSQL custom-format dumps are copied to a private S3 bucket. EC2 receives temporary AWS credentials through an instance profile. Secrets Manager provides a generated JWT secret and PostgreSQL password. Systems Manager is the default administrative path; SSH is disabled unless a fixed source CIDR and key pair are explicitly supplied.

This is a single failure domain. Do not describe it as high availability. A longer-lived production deployment should move PostgreSQL to RDS Multi-AZ, use separate API/worker compute, apply stronger edge protection and verify point-in-time restore procedures.

## Six governed agents

| Agent | Inputs | Permitted output | Not permitted |
|---|---|---|---|
| Order Intelligence | Text, image/PDF text, buyer requirements | Draft order fields and missing questions | Accept order or commit price |
| Costing & Pricing | Versioned BOM, labour rates, supplier quotes | Cost/price explanation and scenarios | Invent rates or approve quote |
| FairWork | Verified skills, dated availability, capacity, existing workload | Capacity-constrained allocation proposal | Silently assign/remove work |
| Production Coordination | Task events, deadlines, inventory and blockers | Delay/shortage/recovery recommendation | Confirm progress or reallocate directly |
| Quality Assurance | Template QC checks, measurements and image evidence | Checklist and suspected findings | Accept/reject batch without inspector |
| Earnings & Settlement | Accepted quantities, agreed rates, ledger history | Reconciliation and statement explanation | Edit ledger, approve or pay settlement |

Agent responses are untrusted, structured recommendations. Tools expose authorised domain operations only. Consequential writes stay in FastAPI services and use role checks, transactions, audit events and explicit approvals.

## Domain-engine rules

- Costing uses deterministic arithmetic, including material, labour, packaging, overhead/quality, transport and wastage inputs. Unknown costs remain unknown rather than being invented.
- Allocation sums to the requested stage quantity, respects verified skill and declared capacity, and exposes the explanation. Members confirm assignments.
- Production progress is an append-only event history. Offline commands carry idempotency identifiers and account scope.
- QC uses a versioned checklist. AI may flag suspected defects; a human inspector determines acceptance and rework.
- Money is stored in integer paise. A posted ledger row is immutable; corrections use an explicit adjustment/reversal. Settlement requires configured group approval.
- A ledger entry does not prove an external payment. Payout attempts require an authorised payment partner integration.

## Product template engine

A versioned template defines product category, specifications, materials/BOM, ordered production operations, required skills, labour rules, quality checkpoints, packaging and delivery instructions. An order stores the version snapshot that was used at quote/acceptance time. Later template edits do not change accepted order terms.

## Tenant and access isolation

Every operational record is associated with an organisation and SHG group. Routes verify group membership before reading or mutating records. Members are restricted to their own tasks and earnings; finance, inspection and leadership capabilities are role-gated. Federation-wide cross-group access is not implied; it must be modelled and tested explicitly before use.

## Offline-first boundary

The PWA caches authorised tasks/instructions and queues member progress events with a mutation UUID, originating account, device ID and base version. Server-side deduplication and conflict checks apply when online again. Order acceptance, quote approval, settlement approval and payout remain online-only.

## Language and voice

Amazon Transcribe handles speech-to-text for enabled locales. Extracted task updates are drafts until the member confirms the interpreted quantity/blocker. Amazon Polly speaks supported Hindi/Indian-English statements. The application does not claim Kannada Polly synthesis; Kannada content remains readable text. Voice recordings and transcript artifacts are placed in private S3 with lifecycle retention.

## Observability and recovery

CloudWatch collects API, Caddy and PostgreSQL logs. A daily `pg_dump` is stored in private S3. The deployment must test a restore to a new database before real financial records are entered. Logs must not include JWTs, credentials, full personal profiles or sensitive audio contents.
