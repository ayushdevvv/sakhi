# SakhiSarthi

## The operating system for women led self help group enterprises

**From the first buyer commitment to every member's accepted work and earnings, SakhiSarthi gives a self help group one dependable place to plan, produce, verify and account for collective work.**

SakhiSarthi is a business operations platform for women led Self Help Groups and their enterprise networks. It connects buyer demand, transparent costing, fair work allocation, production coordination, quality evidence, member earnings and group approved settlement in one traceable workflow.

The product is designed around a simple principle: technology should make the work visible, while the people doing the work retain authority over decisions that affect their livelihoods.

## 1. The problem

Many group enterprises coordinate orders through a mixture of phone calls, paper registers, spreadsheets and messaging groups. This creates operational gaps that become more costly as order volume grows.

• A buyer request can reach the group without a complete product specification, confirmed quantity or reliable delivery date.

• Material, labour, packaging, transport and overhead costs can be recorded separately, making the real cost and margin difficult to explain.

• Work may be distributed informally without a consistent view of member skills, available capacity or existing commitments.

• Production progress, material shortages and delivery risks are difficult to connect to the original buyer promise.

• Quality checks can happen outside the work record, leaving uncertainty about which completed units are eligible for earnings.

• Members may not have a clear personal view of assigned work, agreed rates, accepted quantities, approved earnings and payments.

SakhiSarthi connects these stages so that the group can explain what was promised, what was produced, what passed inspection and what each member is owed.

## 2. The solution

SakhiSarthi turns an order into a governed operating record.

1. **Capture demand.** A leader records a buyer order or turns a buyer message, voice note or supported document into an editable draft.
2. **Understand the economics.** The costing service calculates production cost and a recommended quote from explicit inputs. The group can inspect every component and margin assumption.
3. **Plan fair work.** The allocation engine considers verified skills, member capacity and the production window. It returns a proposal for review.
4. **Coordinate production.** Members accept their work, record progress and raise blockers. Leaders can inspect delays and recovery options.
5. **Verify quality.** Checklist and image evidence can help an inspector identify concerns. An authorised human makes the acceptance or rework decision.
6. **Account for earnings.** Accepted quantities and agreed rates feed the member ledger. A settlement is prepared for group approval and later payment reconciliation.
7. **Share the right view.** Members see their own work and earnings. Buyers see their own orders. Federation users see permitted network level information.

## 3. Who uses SakhiSarthi

### Group leader and authorised operations team

The group workspace supports order intake, buyer records, production templates, true cost calculation, supplier quotations, member directory, capacity planning, allocation, inventory, production coordination, quality review, earnings, settlements, audit history, reports and community access.

Access to each action is controlled by role and group membership. Leaders and authorised operational roles can manage the records needed to deliver group orders.

### Member

The member workspace is focused on personal daily work. It includes an overview, assigned work, progress updates, personal passbook, daily availability and the community. A member sees their own earnings rather than the group ledger.

A member who has not yet joined a group can create an account, then ask the leader to invite the same email address. Group assignments and agreed rates become visible after the invitation and group relationship are established.

### Buyer

The buyer workspace displays orders associated with the authenticated buyer account. It gives a view of product, quantity, delivery commitment, production progress and recorded status.

Buyer access is activated through the reviewed account process. A buyer does not receive access to unrelated group or member records.

### Federation administrator

The federation workspace presents permitted aggregate network information. Member level earnings remain private. Cross group access is not inferred from a role label alone.

## 4. Product capabilities

### Order Intelligence

• Accepts typed buyer requirements, supported voice input and supported order documents.

• Extracts only information supported by the request and identifies missing fields.

• Keeps the result as a draft until a leader checks product, buyer, quantity, unit, specifications and deadline.

• Does not accept an order, commit a price or send a quote.

### TrueCost and Pricing

• Records materials, labour, packaging, transport, overheads and wastage.

• Calculates totals using integer paise to avoid floating point rounding errors in money values.

• Calculates a target quote from a clearly recorded margin assumption.

• Preserves costing versions and makes missing assumptions visible.

• Shows supplier quotations as evidence. A supplier quote is not silently inserted into a costing calculation.

### FairWork allocation

• Uses member declared capacity, available time and verified skills.

• Produces an explainable proposal rather than silently assigning tasks.

• Requires the relevant member acceptance and authorised leader approval before the allocation becomes active.

• Keeps unverified skill declarations separate from verified skills.

### Production coordination

• Records task quantities and progress against the accepted production plan.

• Highlights remaining work and delivery risk.

• Uses a deterministic recovery calculation to show possible next steps.

• Does not reassign work or mark production complete without the required human action.

### Inventory and supplier records

• Tracks group inventory and stock movements.

• Maintains supplier records and quotations entered by the group.

• Allows material and quantity comparison without assuming that a quotation is current or approved.

### Quality assurance

• Uses product template checklists and submitted inspection records.

• Supports private image evidence and a guided visual review for suspected findings.

• Makes it clear that model observations are not a quality pass.

• Requires an authorised inspector to accept, reject or request rework.

### Member earnings and settlement

• Calculates member earnings from accepted task quantities and agreed rates.

• Keeps an auditable ledger and uses adjustment entries for corrections rather than rewriting prior financial history.

• Prepares a settlement draft for group approval.

• Records an external payment reference after a real payout is completed.

• Does not initiate a bank transfer, UPI transfer or other payment rail.

### Community and opportunity network

• Provides a community feed for work showcases, availability and hiring needs.

• Offers member profiles, skill discovery and applications.

• Keeps profile and passbook data subject to account and privacy permissions.

• Starts with member submitted content rather than fabricated community activity.

### Multilingual and low connectivity support

• Supports English, Hindi and Kannada interface preferences.

• Supports Hindi, Kannada and Indian English transcription through the configured speech service.

• Supports spoken Hindi and Indian English statements. Kannada statements remain available as text because the configured Polly voice path does not provide a Kannada voice.

• Stores eligible member progress updates locally when offline and synchronises them when the connection returns.

• Keeps conflicted offline updates visible for review rather than silently adding them to the official record.

## 5. Responsible intelligence architecture

SakhiSarthi uses a six stage LangGraph workflow. Each stage has a clear purpose and limited authority.

1. **Order Intelligence.** Extracts a buyer request into an editable draft and highlights missing terms.
2. **Costing and Pricing.** Explains deterministic production cost and quote calculations.
3. **Fair Allocation.** Explains the skill and capacity constrained allocation proposal.
4. **Production Coordination.** Interprets progress, bottlenecks and delivery risk.
5. **Quality Assurance.** Organises checklist and image evidence into possible findings for inspection.
6. **Earnings and Settlement.** Explains earnings derived from accepted work and agreed rates.

Amazon Bedrock provides hosted reasoning when configured. The current deployment uses the Amazon Nova Lite inference profile through the Bedrock Converse API. Model output is treated as untrusted advisory content. It does not receive write tools for operational records, financial entries or approvals.

The business engine remains deterministic for cost calculations, capacity constraints, accepted quantity and earnings. A model can explain evidence, ask questions and highlight risks, but it cannot change the underlying numbers or execute a consequential action.

Direct identifiers are reduced or redacted before advisory inference where the application has the relevant evidence. A missing model response or unavailable model service must not corrupt the underlying business calculation.

## 6. What makes the approach different

### A complete work and earnings chain

The product connects buyer commitments to the actual accepted quantities that create member earnings. It does not stop at a chat assistant, a generic task board or an isolated marketplace listing.

### Transparent economics

Every quote can be traced to cost inputs and a margin assumption. The group can distinguish a calculated figure from a recommendation and from an approved quote.

### Fairness that is operational

Work allocation uses capacity and skills, while member acceptance and leader approval remain explicit. This protects the group from treating an automated recommendation as consent.

### Quality linked to earnings

The earnings ledger uses accepted work, not only submitted progress. Quality evidence and inspection decisions are connected to the same task record.

### Human authority over money

The system prepares and explains settlement records. Group approval and external payment confirmation remain separate steps.

### Designed for actual participation

The member experience is built around simple tasks, progress, a personal passbook, language choice and recoverable offline updates.

## 7. Architecture

### Frontend

• React 19 and Vite 6 provide the web application.

• The interface is light theme only in the current release.

• Dexie stores the local offline task queue and cached member task snapshot in the browser.

• The application separates the leader, member, buyer and federation experiences.

### Backend

• FastAPI exposes the version one API under `/api/v1`.

• SQLAlchemy manages application persistence and Alembic manages schema migrations.

• PostgreSQL is the production database. SQLite is supported for local development and isolated tests only.

• LangGraph coordinates the six guided workflow stages.

• The business service performs costing, allocation and recovery calculations.

### AWS services in the current deployment

• AWS Amplify hosts the frontend build.

• Amazon EC2 on AWS Graviton hosts FastAPI, PostgreSQL, LangGraph orchestration and the reverse proxy.

• Amazon Bedrock hosts model inference. Model weights are not installed on EC2.

• Amazon S3 stores private documents, quality evidence, audio, transcription output, deployment packages and database backups.

• Amazon Transcribe handles supported speech input.

• Amazon Polly generates supported spoken statements.

• AWS Secrets Manager stores generated application and database secrets.

• AWS Systems Manager manages the instance and deployment commands without requiring public SSH access.

• Amazon CloudWatch receives application, proxy and database logs, plus EC2 memory, swap, disk and CPU measurements.

• Amazon SES can send invitations when a verified sender and account sending access are configured.

The deployment topology and its current limits are explained in [aws.md](aws.md).

## 8. Data and trust boundaries

### Operational source of truth

The group database contains real account, group, buyer, order, task, inventory, inspection, earnings, settlement and audit records. The Quality workspace retrieves eligible inspection tasks with one group scoped query, backed by a composite index, instead of requesting every order detail separately. Public national statistics are stored separately as reference data and are never imported as customer accounts, member capacity or production activity.

### Access controls

• Accounts use password hashing and signed expiring access tokens.

• Protected APIs require an authenticated account.

• Operational endpoints check roles and group scope.

• Members are restricted to personal tasks and earnings.

• Private files are retrieved through authenticated, group scoped API checks.

• Partner access requests are reviewed before buyer or federation workspaces become available.

### Financial controls

• Monetary values are represented as integer paise.

• Accepted task quantities and agreed rates create earnings entries.

• Corrections are recorded as adjustments or reversals.

• Settlement approval is separate from payment confirmation.

• The application does not claim that a ledger entry proves a bank or UPI transfer.

### Reliability and performance

• Standard browser API calls have a finite request deadline. Slow or unreachable services return a recoverable message instead of leaving a loading state active forever.

• Login and account creation retain a bounded authentication request and do not repeat a session lookup after a successful response.

• Independent page resources are loaded separately. A missing passbook response does not have to hide the community feed, and a missing supplier quotation does not have to hide the supplier register.

• Member workspace state is explicit and page rendering is protected by a recovery boundary. An unexpected component failure offers a reload path instead of leaving a blank screen.

• Dashboard and order register data are loaded in batches rather than querying every buyer, task or template individually for each order.

• Quality eligibility is retrieved through one group scoped endpoint backed by a composite database index. The page does not issue one detail request per order.

• Offline member updates are queued locally, then synchronised when a connection returns. A local queued update is not represented as a server approved ledger entry.

### AI controls

• Buyer extraction remains a draft.

• Costing and allocation values come from deterministic services.

• Model output cannot edit records or approve actions.

• Inspection decisions require an authorised human.

• Settlement approval and payout are not delegated to an AI model.

Read [docs/SECURITY.md](docs/SECURITY.md) and [docs/DATA_PROVENANCE.md](docs/DATA_PROVENANCE.md) before using real group data.

## 9. Repository structure

```text
SakhiSarthi/
  backend/
    app/
      agents/
      core/
      db/
      integrations/
      models/
      schemas/
      services/
    migrations/
    tests/
  frontend/
    public/
    scripts/
    src/
      components/
      lib/
  data/
  docs/
  infrastructure/
    aws/
      ec2/
  scripts/
    aws/
  README.md
  aws.md
  amplify.yml
```

## 10. Run locally

Requirements are Python 3.12 or newer, Node.js 20 or newer, npm and Git.

### Backend

1. Open a terminal in `backend`.
2. Create and activate a Python virtual environment using the instructions for your operating system.
3. Install the packages listed in `requirements.txt`.
4. Copy `.env.example` to `.env` and set a unique local secret.
5. Keep `ENVIRONMENT=development` and use the local SQLite database unless you intentionally configure PostgreSQL.
6. Start the API with `uvicorn app.main:app`.

The development API is available at `http://127.0.0.1:8000`. Interactive API documentation is available locally at `/docs`.

### Frontend

1. Open a second terminal in `frontend`.
2. Install the packages in `package.json` with npm.
3. Set `VITE_API_BASE` to `http://127.0.0.1:8000/api/v1` when the frontend and backend are not using the development defaults.
4. Start Vite with `npm run dev`.

The local frontend is normally available at `http://localhost:5173`.

### Local AWS features

Local development can use rules only mode when Bedrock is not configured. For AWS backed tests, use an IAM Identity Center or another approved AWS credential process. Do not add long lived access keys to source code, browser storage or committed environment files.

## 11. Build and verification

Run frontend route and resilience verification from the `frontend` directory with `npm run verify`. The resilience check protects the member navigation state, page recovery boundary, bounded API requests, batch order loading and group scoped quality queue. Run the production bundle check with `npm run build` after dependencies are installed.

Run backend tests from the `backend` directory with `PYTHONPATH=. pytest`. Run Python compilation checks before packaging. Validate the CloudFormation template and deployment scripts before changing AWS infrastructure.

The current packaged source has passed JavaScript and JSX parsing, frontend route verification, frontend resilience verification, backend API checks and the available backend test suite. The dashboard and order register batch related records, the Quality workspace uses a single group scoped eligible task query backed by a composite index to avoid a request per order, and page refresh handlers always close their loading state even when a service or response fails. In the packaging environment, the backend suite reported 19 passed and 3 skipped because optional LangGraph and password hashing packages were not installed. A complete Vite build and live AWS integration test must be performed in the target environment before a public production release.

## 12. Hackathon presentation plan

A credible presentation should demonstrate a complete, user generated order journey rather than a collection of disconnected screens.

1. A leader creates a real workspace and records a buyer requirement.
2. Order Intelligence extracts a reviewable draft and shows missing terms.
3. TrueCost displays the material, labour, packaging, transport and overhead calculation with the margin assumption.
4. FairWork proposes a skill and capacity aware distribution. Show that a member acceptance and leader approval are required.
5. A member records progress from the member workspace. Show how a low connectivity update is queued and synchronised when online.
6. A quality inspector reviews submitted work and records accepted and rejected quantities.
7. The member passbook reflects accepted work at the agreed rate. A settlement draft is prepared for group approval.
8. The buyer sees the progress of the buyer's own order.

### Outcomes to measure during a pilot

Do not present hypothetical values as observed impact. Capture a baseline, run a supervised workflow and report measured results.

• Time from first buyer request to a verified quote.

• Difference between estimated and recorded production cost.

• Percentage of proposed tasks accepted by members.

• On time completion rate by order.

• Inspection pass and rework quantities.

• Time between accepted work and settlement approval.

• Member earnings visibility and the number of ledger questions resolved.

• Offline update synchronisation success and conflict rate.

### Five minute judging narrative

Start with the fragmented workflow faced by a group enterprise. Show the complete order lifecycle. Pause on the costing inputs and the member acceptance screen because they make the business rules visible. Show the inspector decision before earnings appear. Finish with the member passbook and buyer view. Explain that AI adds interpretation while the deterministic business engine and human approval controls protect the economic record.

## 13. Known scope and responsible claims

• The current AWS setup is a single EC2 application and database host. It is suitable for a controlled hackathon or early pilot, not high availability at scale.

• No live payment gateway is integrated. External payments are recorded after they happen.

• The public government figures are bundled reference data, not a live government system integration.

• Supplier quotations are entered by users. The system does not claim a live market price feed.

• The current community begins with real user submitted profiles and posts. It does not fabricate activity to make the network appear populated.

• A model observation is not a verified fact, inspection result or approval.

• Live Bedrock model access, speech service permissions, backup restoration and full browser flows must be checked in the target AWS account.

## 14. Documentation

• [AWS architecture and operations](aws.md)

• [API reference](docs/API.md)

• [Security and trust controls](docs/SECURITY.md)

• [Data provenance and responsible use](docs/DATA_PROVENANCE.md)

## 15. Project principle

**A group should be able to answer four questions at any point: what did we promise, who is doing the work, what has been accepted, and what does each member earn?**

SakhiSarthi makes those answers visible while keeping the authority with the people and groups whose work and livelihoods are represented.
