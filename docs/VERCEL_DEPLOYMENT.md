# Vercel deployment and route verification

## Vercel project settings

Set the Vercel project's **Root Directory** to `frontend`. This is important because the SPA configuration lives at `frontend/vercel.json`.

- Framework preset: Vite
- Install command: `npm install`
- Build command: `npm run build`
- Output directory: `dist`

`vercel.json` rewrites browser routes to `/index.html`, so refreshing `/workspace/leader/orders` or opening a workspace URL directly does not return a Vercel 404. The React app then parses the URL and restores the requested section.

## Frontend environment variables

For the direct role-entry experience used by the current public hackathon site, configure these variables in Vercel **Production** and **Preview** environments:

```dotenv
VITE_API_BASE=https://YOUR-API-HOST/api/v1
VITE_WORKSPACE_ENTRY_MODE=direct
```

Replace `YOUR-API-HOST` with the actual deployed FastAPI host. Do not use `127.0.0.1` or `localhost` in Vercel. Vite variables are embedded at build time; after changing them, trigger a new deployment. An existing Vercel variable overrides `.env.production`, so set `VITE_WORKSPACE_ENTRY_MODE=direct` in the Vercel project settings. An old `VITE_DEMO_MODE` variable is no longer used by the frontend.

The checked-in `frontend/.env.production` enables direct role entry by default for the hackathon staging build. It contains no API URL and no secret.

## Backend settings for direct role entry

The existing `/api/v1/demo/session` endpoint deliberately allows no-login role entry only when the API is running with the seeded development workspace enabled. For a public hackathon preview, use a **dedicated database containing synthetic records only** and configure:

```dotenv
ENVIRONMENT=development
DEMO_MODE=true
SEED_DEMO=true
CORS_ORIGINS=https://sakhixsetu.vercel.app
FRONTEND_URL=https://sakhixsetu.vercel.app
```

Add any Vercel preview domains that need access to `CORS_ORIGINS`. Restart the API after changing environment variables. Confirm `GET /health` reports the expected environment and demo/seed flags, then test `GET /api/v1/demo/session?role=leader` and each other role.

**Security boundary:** this no-login staging mode is for synthetic hackathon records only. Visitors share the seeded preview database and may change its sample workflow state. Never connect it to real SHG identities, phone numbers, member earnings, bank data, buyer contracts or production records. Do not describe this setup as a secured production deployment.

For an actual production deployment, use `ENVIRONMENT=production`, `DEMO_MODE=false`, `SEED_DEMO=false`, PostgreSQL, secure invitations and authenticated accounts. The landing page remains public; selecting a role opens the account-request form instead of issuing an anonymous workspace identity.

## Routes checked

- `/` — public landing page
- `/signin` — authenticated sign-in / invitation acceptance route
- `/workspace/leader` — leader overview
- `/workspace/leader/orders` — leader orders
- `/workspace/leader/allocation` — FairWork
- `/workspace/leader/rescue` — AI Rescue Center
- `/workspace/leader/quality` — quality checks
- `/workspace/leader/earnings` — earnings and payments
- `/workspace/member` — member workspace
- `/workspace/buyer` — buyer workspace
- `/workspace/federation` — federation workspace

Run `npm run verify:routes` from `frontend` to validate the client route parser.
