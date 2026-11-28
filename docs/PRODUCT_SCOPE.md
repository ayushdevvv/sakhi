# Product Scope

## North-star workflow

Sangath connects one buyer order to the work, evidence and earnings that fulfil it:

**Receive → Plan → Allocate → Produce → Verify → Earn → Settle**

The application is multi-category by template, not by hard-coded product screens. A template stores the product category, unit, operation sequence, material recipe, skills, quality checkpoints and language instructions.

## User roles

| Role | Intended access |
|---|---|
| `leader` | Group orders, member directory, costing, allocation approval, operations, reports and settlement governance |
| `group_admin` | Group administration and operational approvals |
| `treasurer` | Costing, earnings review, settlement drafting and payment-reference reconciliation |
| `production_coordinator` | Work planning, assignments, progress and recovery operations |
| `inspector` | Quality inspections and human acceptance/rework decisions |
| `member` | Own assignments, task acceptance, own progress and own earnings only |
| `federation_admin` | Reserved role name. Cross-group data access is intentionally **not** enabled until an explicit federation-to-group membership model is implemented |

## Functional scope in this beta

### Orders and quotations

- Create buyer and order records.
- Attach category and optional production template.
- Capture quantity, unit, deadline, specifications and source.
- Calculate a versioned quote from integer-paise cost inputs.
- Accept the quote before allocation can be generated.
- Preserve status changes in the audit log.

### FairWork allocation

- Use member skill tags, verified skill tags, preference and daily capacity.
- Apply one shared member capacity budget across all production operations in an order.
- Generate per-operation assignments with agreed piece rates and estimated earnings.
- Use only leader-verified skills for skill-specific work. If no verified candidate exists, leave that operation unallocated and show a verification/capacity warning for the leader; do not silently assign unverified work.
- Require each assigned member to accept their task.
- Require an authorised leader to approve the full proposal before progress can be recorded.

The current optimiser is a deterministic greedy heuristic, not a claim of globally optimal integer programming. It is transparent and testable. Field-calibrated operation times, fairness rules and multi-objective optimisation remain future work.

### Production, inventory and quality

- Record task progress, notes and evidence reference.
- Queue task progress offline and replay with mutation IDs.
- Record material receipts, issues, returns, waste and positive adjustments.
- Submit one pending inspection batch per task at a time.
- Human inspector records accepted and rejected quantity.
- Accepted quantities post a corresponding earnings ledger entry.
- Rejected quantities require rework and remain in inspection/task history.

### Earnings and settlements

- Earned value is accepted quantity × agreed task rate.
- Ledger entries are append-only by application logic; corrections should use adjustments/reversals.
- Settlement lines remain task/operation-specific so different rates are not mixed.
- Settlement approvals are separate records and must reach group quorum.
- Treasurer can record payment method and external bank/UPI reference after payment has occurred outside Sangath.
- Sangath does not hold funds or initiate transfers in this release.

### Agentic workflows

LangGraph runs one of six workflow paths or a full review chain. The nodes use deterministic business services for costing, capacity allocation, recovery estimates and settlement arithmetic. Optional Groq structured extraction can interpret unstructured order text. Provider errors fall back to conservative extraction. All agent outputs remain proposals.

## Explicitly not included / not yet production-integrated

- Real bank/UPI payout initiation or escrow.
- Live eSaras, ONDC, GeM, Amazon, LokOS or SHE-LEAPS APIs.
- Verified OGD village resource ID and a loaded village-level dataset.
- Production-grade BHASHINI ASR/TTS voice pipeline; the included adapter covers configured translation, while browser speech playback is a device feature.
- A hosted object store or image CDN. File uploads currently use private local disk and require persistent storage.
- Multi-federation authorization and consolidated cross-SHG orders.
- Independent statutory food quality, BIS or buyer certification.
- Automatic AI-based quality acceptance or wage deductions.
- Fully automated LLM agents acting without role-checked backend tools.

## Product guardrails

1. A member can see and hear their own record; they cannot inspect another member's earnings through member endpoints.
2. The group approves every payout.
3. AI recommendations never override a human approval boundary.
4. Public programme statistics never populate private SHG records.
5. A demo metric must be labelled synthetic or illustrative.
