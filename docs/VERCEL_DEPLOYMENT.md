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

The checked-in `frontend/.env.production` enables direct role entry by default for the hackathon staging build. It contains no API URL and no secret. Use `frontend/.env.production.example` as the template for the required `VITE_API_BASE` value.

## If selecting a role stays on the landing page

The landing page is static and can load without FastAPI. Opening a role requires the backend endpoint `GET /api/v1/demo/session?role=leader` (or `member`, `buyer`, `federation`). If `VITE_API_BASE` is blank, points to localhost, or the backend is offline/CORS-blocked, the app cannot create the workspace identity. The updated frontend now keeps the requested workspace URL and shows a connection screen with the actual error instead of silently returning to the landing page.

Check the backend directly in a browser:

1. Open `https://YOUR-API-HOST/health`. It must return JSON with `status: ok`.
2. Open `https://YOUR-API-HOST/api/v1/demo/session?role=leader`. In the shared synthetic preview it must return a leader identity, not a 404/503.
3. In Vercel → Project → Settings → Environment Variables, set `VITE_API_BASE` to `https://YOUR-API-HOST/api/v1` and `VITE_WORKSPACE_ENTRY_MODE=direct` for Production.
4. Redeploy the frontend after changing Vite variables. They are embedded at build time.
5. In the backend environment, set `CORS_ORIGINS=https://sakhixsetu.vercel.app` and keep the preview database synthetic only.

The service worker was updated to v3. It no longer rejects a navigation when the network and shell cache are both unavailable. After deploying, hard refresh once. If Chrome still reports the previous worker, open DevTools → Application → Service Workers → Unregister, then reload; the new worker will register automatically.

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
