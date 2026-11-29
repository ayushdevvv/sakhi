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

The landing page is static and can load without FastAPI. Opening a role requires the backend endpoint `GET /api/v1/workspace/session?role=leader` (or `member`, `buyer`, `federation`). If `VITE_API_BASE` is blank, points to localhost, or the backend is offline/CORS-blocked, the app cannot create the workspace identity. The updated frontend now keeps the requested workspace URL and shows a connection screen with the actual error instead of silently returning to the landing page.

Check the backend directly in a browser:

1. Open `https://YOUR-API-HOST/health`. It must return JSON with `status: ok`.
2. Open `https://YOUR-API-HOST/api/v1/workspace/session?role=leader`. In the shared synthetic preview it must return a leader identity, not a 404/503.
3. In Vercel → Project → Settings → Environment Variables, set `VITE_API_BASE` to `https://YOUR-API-HOST/api/v1` and `VITE_WORKSPACE_ENTRY_MODE=direct` for Production.
4. Redeploy the frontend after changing Vite variables. They are embedded at build time.
5. In the backend environment, set `CORS_ORIGINS=https://sakhixsetu.vercel.app` and keep the preview database synthetic only.

The service worker was updated to v4. It no longer rejects a navigation when the network and shell cache are both unavailable. After deploying, hard refresh once. If Chrome still reports the previous worker, open DevTools → Application → Service Workers → Unregister, then reload; the new worker will register automatically.

## Backend settings for direct role entry

The public site remains unauthenticated, but role selection resolves into a **separate synthetic tenant** in the production backend. Do not set `ENVIRONMENT=development`, `DEMO_MODE=true` or `SEED_DEMO=true` on Render.

Configure Render with:

```dotenv
ENVIRONMENT=production
DEMO_MODE=false
SEED_DEMO=false
PUBLIC_WORKSPACE_MODE=true
DATABASE_URL=postgresql+psycopg://...
LANGGRAPH_CHECKPOINT_URL=postgresql://.../checkpoints?sslmode=require
CORS_ORIGINS=https://sakhixsetu.vercel.app
FRONTEND_URL=https://sakhixsetu.vercel.app
SECRET_KEY=<unique-random-secret-at-least-32-characters>
```

The backend seeds a distinct sample organisation and group after the production schema is migrated. Public visitors can read only that sample tenant through role-specific workspace identities. Unauthenticated `POST`, `PATCH`, `PUT` and `DELETE` business operations are rejected. The account-request flow remains available. Real users must authenticate before accessing or changing real SHG records.

Run `alembic upgrade head` before the web service starts. Verify `/health` reports `public_workspace_mode: true` and `demo_mode: false`, then test `/api/v1/workspace/session?role=leader`, `member`, `buyer` and `federation`. See `docs/RENDER_PUBLIC_WORKSPACE.md` for the full backend checklist.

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
