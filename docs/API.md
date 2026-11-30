# API Reference

The FastAPI OpenAPI document is available at `/openapi.json` and `/docs` in development. These endpoints are disabled in production by default. The route inventory below is the current v1 surface; verify the live OpenAPI schema after installing dependencies.

Base path: `/api/v1`

Authentication: registration and invitation acceptance create or activate real accounts. Every protected workspace route requires `Authorization: Bearer <access_token>`. Public workspace entry, role impersonation and demo login are not supported.

## Identity and group

| Method | Route | Role / purpose |
|---|---|---|
| POST | `/auth/register` | Create a leader or member account and receive an access token |
| POST | `/auth/login` | Sign in to an existing account and receive an access token |
| GET | `/auth/me` | Current user and role |
| POST | `/auth/accept-invite` | Set password with one-time invite token |
| GET | `/dashboard` | Group-level dashboard; leader/admin/treasurer/coordinator |
| GET | `/members` | Group member directory; authorised operational roles |
| POST | `/members` | Invite a member; leader/group admin |
| PATCH | `/members/{member_id}` | Own profile or authorised member profile update |

## Product, buyer and orders

| Method | Route | Purpose |
|---|---|---|
| GET | `/templates` | List active organisation templates |
| POST | `/templates` | Create a product/production template |
| GET | `/buyers` | List buyers; authorised operational roles |
| POST | `/buyers` | Create buyer |
| GET | `/orders` | List orders; authorised operational roles |
| POST | `/orders` | Create draft order |
| GET | `/orders/{order_id}` | Order details, costing and tasks |
| POST | `/orders/{order_id}/costing` | Save a new TrueCost quote version |
| POST | `/orders/{order_id}/accept-quote` | Accept quotation |
| POST | `/orders/{order_id}/allocations/generate` | Generate FairWork proposal |
| POST | `/orders/{order_id}/allocations/approve` | Activate tasks after all assigned members accept |

## Production, inventory and quality

| Method | Route | Purpose |
|---|---|---|
| GET | `/tasks/mine` | Own assignments |
| POST | `/tasks/{task_id}/accept` | Member accepts proposed assignment |
| POST | `/tasks/{task_id}/progress` | Record task progress |
| GET | `/inventory` | Group inventory; authorised operational roles |
| POST | `/inventory/movements` | Receive, issue, return, waste or adjust stock |
| GET | `/quality/inspections` | Quality review queue; authorised inspector roles |
| GET | `/quality/eligible-tasks` | Completed task quantities awaiting inspection in the current group |
| POST | `/tasks/{task_id}/inspections` | Submit completed work for review |
| POST | `/quality/inspections/{inspection_id}/review` | Human accept/rework/reject decision |
| POST | `/rescue/simulate` | Calculate delivery-risk and recovery suggestions |

## Earnings and settlements

| Method | Route | Purpose |
|---|---|---|
| GET | `/earnings` | Own earnings for members; authorised roles may specify `member_id` |
| POST | `/settlements/draft?order_id=...` | Create task-level settlement draft |
| GET | `/settlements` | List settlements; leader/treasurer/group admin |
| GET | `/settlements/{settlement_id}` | Settlement detail; leader/treasurer/group admin |
| POST | `/settlements/{settlement_id}/approve` | Record group approval or rejection |
| POST | `/settlements/{settlement_id}/mark-paid` | Record external payment reference after payout |

## Agents, voice and data

| Method | Route | Purpose |
|---|---|---|
| POST | `/agents/run` | Invoke a LangGraph workflow; authorised operational roles |
| GET | `/agents/runs` | Recent agent execution history |
| POST | `/voice/command` | Interpret text transcript and return a confirmation proposal; no DB mutation |
| POST | `/voice/transcriptions` | Store voice media in private S3 and start an Amazon Transcribe job |
| GET | `/voice/transcriptions/{job_name}` | Fetch a group-scoped transcription result |
| POST | `/voice/speech` | Synthesize supported Hindi/Indian-English speech with Amazon Polly |
| POST | `/sync/push` | Replay up to 100 offline task mutations |
| GET | `/public-data/status` | Bundled public-context provenance (not a live government API connector) |
| GET | `/reports/summary` | Group operating report; authorised operational roles |
| GET | `/audit` | Audit events; leader/treasurer/group admin |

## Private files

| Method | Route | Purpose |
|---|---|---|
| POST | `/files?entity_type=order&entity_id=...` | Upload private JPEG/PNG/WebP/PDF file |
| GET | `/files/{file_id}` | Download or display a private group-scoped file |

Uploads are multipart/form-data. The configured `MAX_UPLOAD_MB` limit applies. File URLs are not public; a bearer token is required to fetch them.

## Example requests

### Login

```http
POST /api/v1/auth/login
Content-Type: application/json

{"email":"leader@example.org","password":"your-account-password"}
```

### Create an order

```json
{
  "buyer_name": "Aarohan Retail",
  "product_name": "Reusable cotton bags",
  "category": "textile",
  "template_id": "<template-id>",
  "quantity": 500,
  "unit": "bags",
  "deadline": "2026-12-20T18:00:00+05:30",
  "specifications": {"fabric": "cotton", "dimensions": "buyer-approved"},
  "source": "manual"
}
```

### Costing

All cost fields are integer paise. To enter ₹12,000, send `1200000`.

```json
{
  "materials_paise": 1200000,
  "labour_paise": 750000,
  "packaging_paise": 150000,
  "transport_paise": 100000,
  "overheads_paise": 100000,
  "wastage_paise": 100000,
  "target_margin_bps": 2500
}
```

### Submit inspection

```json
{
  "submitted_quantity": 50,
  "checklist": {"seam_strength": "pass", "dimensions": "measured"},
  "remarks": "Ready for human inspection",
  "evidence_url": "/api/v1/files/<private-file-id>"
}
```

### Review inspection

Accepted plus rejected quantity must equal submitted quantity. Example: 46 accepted + 4 rejected = 50 submitted.

```json
{
  "accepted_quantity": 46,
  "rejected_quantity": 4,
  "result": "rework",
  "remarks": "Four bags need handle reinforcement"
}
```

### Record an externally completed payment

```json
{
  "payment_reference": "BANK_OR_UPI_REFERENCE",
  "payment_method": "upi"
}
```

This endpoint does not call a payment rail.
