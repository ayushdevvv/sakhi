# Sangath local workspace guide

The local application starts on the public Sangath landing page. Four role choices open the corresponding workspace directly:

1. SHG Leader
2. SHG Member
3. Buyer
4. Federation / NGO

Use **Switch workspace** inside a workspace to return to the landing page. The selected workspace is remembered on refresh in the local browser.

## Create account

Every workspace includes a **Create account** action. It submits an onboarding request with the selected role prefilled. A request remains pending until an authorised coordinator verifies the applicant and their group or organisation. The form does not create access automatically.

## Local data

Local workspaces are populated with synthetic operational records so the order, task, quality and earnings workflows can be explored without importing personal data. These records are not real SHG members, live buyers, or actual financial transactions.

## Access boundary

The direct-entry role resolver is enabled only when `ENVIRONMENT=development` and `DEMO_MODE=true`. It selects fixed local identities and is **not authentication**. For a public hackathon walkthrough, use only a dedicated synthetic-data backend and follow docs/VERCEL_DEPLOYMENT.md. Do not enter real personal or financial information.

A production deployment must use the authenticated invitation and sign-in flow with `VITE_WORKSPACE_ENTRY_MODE=account`, `DEMO_MODE=false`, `SEED_DEMO=false`, PostgreSQL, durable workflow checkpoints and the security controls in `docs/SECURITY.md` and `docs/DEPLOYMENT.md`.
