# Demo Guide

## Demo scenario

The synthetic sample environment seeds one demo SHG with 12 members, sample buyers, textile/handicraft templates, a 500-bag order and demonstration tasks. All seed values are artificial and must be labelled as illustrative.

## Suggested 8–10 minute walkthrough

1. Open the app directly. It starts in the leader overview without login; explain that this is a synthetic sample workspace.
2. Open the order register. Show the existing order and create a fresh draft if needed.
3. Open TrueCost. Enter supplier-verified material and labour costs (for demo use, label values illustrative). Show the formula and quote version.
4. Accept the quote as group leader.
5. Generate a FairWork proposal. Point out skill match, shared capacity budget and estimated task earnings.
6. Choose **Preview member experience** in the sidebar. Accept a proposed task; use **Leader view** to return and approve the allocation after all assigned members have accepted.
7. As member, report a production quantity. Demonstrate the offline queue only in a safe local environment by briefly disabling connectivity before saving.
8. Return online and show mutation sync status.
9. Submit a QC inspection. For inspector-only API testing, send `X-Sangath-Demo-Role: inspector` from a local development client; the visible UI keeps the leader and member experiences one click apart.
10. Show the member's own earnings statement and explain that only accepted work is credited.
11. As leader/treasurer, draft a settlement, record the configured approval quorum, and explain that the payment reference is recorded only after an external payment occurs.
12. Finish with reports and the public data provenance note. Explain that national aggregates are not the demo group's records.

## No-login local preview

The frontend opens directly as the seeded leader. **Preview member experience** switches to the seeded member role, and **Leader view** returns to the group role. The backend accepts the `X-Sangath-Demo-Role` header only when `ENVIRONMENT=development` and `DEMO_MODE=true`. This is not authentication and must never be exposed on a public or shared deployment.

## What not to claim

- Do not call synthetic members or buyers real SHGs or buyers.
- Do not claim a bank/UPI payout was initiated by Sangath.
- Do not claim an official platform API is connected without credentials and partner validation.
- Do not claim the OGD village dataset is imported until resource access is configured.
- Do not claim the system has reduced costs, increased income or improved delivery without a measured pilot.
