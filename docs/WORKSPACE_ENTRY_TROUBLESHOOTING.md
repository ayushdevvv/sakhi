# Sangath workspace entry troubleshooting

The public landing page is served by Vercel. The leader, member, buyer and federation workspaces require the separate FastAPI backend.

## 1. Verify the backend first

Open these URLs using the actual deployed FastAPI host (not the Vercel frontend host):

- `https://YOUR-API-HOST/health` — must return `{"status":"ok", ...}`.
- `https://YOUR-API-HOST/api/v1/workspace/session?role=leader` — for the public synthetic preview, must return the seeded leader identity.
- Repeat the second URL with `role=member`, `role=buyer` and `role=federation`.

If `/health` fails, deploy or restart the backend. If `/health` works but the workspace-session endpoint returns 404, confirm `PUBLIC_WORKSPACE_MODE=true` and deploy the backend code containing the production public-workspace implementation. If it returns 503, confirm `alembic upgrade head` ran before startup and the public synthetic tenant seeded successfully.

## 2. Configure Vercel

In Vercel → Project → Settings → Environment Variables, set these for Production:

```dotenv
VITE_API_BASE=https://YOUR-API-HOST/api/v1
VITE_WORKSPACE_ENTRY_MODE=direct
```

`VITE_API_BASE` must be the FastAPI URL. It must not point to `sakhixsetu.vercel.app`, localhost, or a URL that only serves the frontend. Vite embeds environment variables at build time, so redeploy after changing them.

## 3. Configure backend CORS

For the public site, include this exact origin in the backend:

```dotenv
CORS_ORIGINS=https://sakhixsetu.vercel.app
FRONTEND_URL=https://sakhixsetu.vercel.app
```

Add the Vercel preview origin separately only if preview deployments need access. Restart the backend after changing these values.

## 4. Refresh the browser worker

Service worker v4 no longer rejects navigation requests when both the network and shell cache are unavailable. After deploying the updated frontend, hard refresh once. If Chrome still shows the old `sw.js` worker, open DevTools → Application → Service Workers → Unregister, then reload the page. The updated worker registers automatically.

## 5. Expected result

- `/` always shows the public Sangath landing page.
- Clicking a role immediately navigates to `/workspace/<role>` and shows a short connection state.
- A successful FastAPI session opens the selected workspace.
- A failed API request displays a retryable connection screen with the backend error. It no longer leaves the user on the landing page or loops indefinitely.

## Security boundary

The public preview is backed only by a separate synthetic tenant. Unauthenticated access is read-only. Do not seed real SHG identities, personal phone numbers, member earnings, bank details or buyer contracts into that tenant. Real operations require authenticated accounts, tenant isolation and secured financial approvals.

## Session returns 200 but the UI returns to the landing page

The public preview workspace intentionally has no bearer token. The frontend must not use a missing token as the only condition for rendering the landing page. Current `App.jsx` uses `(!DIRECT_ROLE_ENTRY && !token) || !user` so a resolved public role session renders its workspace. It also stores `sangath_workspace_role` when restoring a direct workspace URL so subsequent protected read requests receive the role header.
