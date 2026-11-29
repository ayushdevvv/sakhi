# Render production public workspace entry

Sangath's public role entry is intentionally separate from `DEMO_MODE` and `SEED_DEMO`.
Do not set either of those flags to `true` in production.

## Render service settings

Set the Render service Root Directory to `backend`. Use these commands:

- Build Command: `pip install -r requirements.txt`
- Start Command: `bash start_render.sh`

The start script applies `alembic upgrade head` before starting Uvicorn. This matters because production startup intentionally does not create or alter the schema itself.

## Render environment

Keep the normal production settings:

```env
ENVIRONMENT=production
DEMO_MODE=false
SEED_DEMO=false
PUBLIC_WORKSPACE_MODE=true
DATABASE_URL=postgresql+psycopg://...
LANGGRAPH_CHECKPOINT_URL=postgresql://.../checkpoints?sslmode=require
SECRET_KEY=<unique-random-secret-at-least-32-characters>
CORS_ORIGINS=https://sakhixsetu.vercel.app
FRONTEND_URL=https://sakhixsetu.vercel.app
```

`PUBLIC_WORKSPACE_MODE=true` seeds a separate synthetic organisation and SHG group on startup after schema migrations. It does not reuse or expose real customer groups. Public role identities use reserved `.invalid` email addresses and random, undisclosed passwords.

## Public workspace security boundary

Unauthenticated requests carrying `X-Sangath-Workspace-Role` are resolved only to the synthetic public tenant. Only `GET`, `HEAD` and `OPTIONS` requests are permitted in this mode. All business mutations require an authenticated account. Login, invitation acceptance with a valid one-time token, and account requests remain public by design.

This mode is intended for a shared product preview. Do not put real member identities, private order records or payment details in the synthetic tenant. For real operations, users must create accounts and authenticate.

## Verify after deployment

1. `GET https://<render-service>/health` should return `public_workspace_mode: true` and `demo_mode: false`.
2. `GET https://<render-service>/api/v1/workspace/session?role=leader` should return a leader actor with `public_preview: true` and `read_only: true`.
3. `GET https://<render-service>/api/v1/dashboard` with header `X-Sangath-Workspace-Role: leader` should return the synthetic dashboard.
4. A `PATCH` or `POST` business mutation without a bearer token should return 401 with a read-only message.

If step 2 returns 503, confirm that the Render start command is `bash start_render.sh`, that migrations completed, and that the database is reachable. If it returns 404, the deployed code is older than the public-workspace implementation or `PUBLIC_WORKSPACE_MODE` is false.
