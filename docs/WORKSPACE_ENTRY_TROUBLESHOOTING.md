# SakhiSarthi workspace entry troubleshooting

The React PWA is hosted by AWS Amplify. The authenticated leader, member, buyer and federation workspaces use the FastAPI backend on the EC2 instance.

## 1. Verify the backend

Use the `ApiBaseUrl` CloudFormation output and remove `/api/v1` for the health host:

- `https://YOUR-API-HOST/health` — checks API process/configuration.
- `https://YOUR-API-HOST/health/ready` — checks database readiness.

If `/health` fails, inspect `sudo systemctl status sakhisarthi` and `sudo journalctl -u sakhisarthi -n 100 --no-pager` on the instance through Systems Manager Session Manager. If readiness fails, inspect PostgreSQL and the migration log before retrying the deployment.

## 2. Configure AWS Amplify

In AWS Amplify → App settings → Environment variables, set for the deployed branch:

```dotenv
VITE_API_BASE=https://YOUR-API-HOST/api/v1
VITE_WORKSPACE_ENTRY_MODE=account
```

Vite embeds these values at build time. Redeploy the Amplify branch after changing them.

## 3. Configure backend CORS

The backend `CORS_ORIGINS` and `FRONTEND_URL` values must contain the exact Amplify HTTPS origin, for example:

```dotenv
CORS_ORIGINS=https://main.APP_ID.amplifyapp.com
FRONTEND_URL=https://main.APP_ID.amplifyapp.com
```

Use `./scripts/set-frontend-origin.sh https://YOUR-AMPLIFY-ORIGIN` from the repository root to update the EC2 environment through Systems Manager and restart the API.

## 4. Expected production behavior

- New accounts must complete authenticated signup and create or join the appropriate organisation/group.
- Workspaces use the authenticated user's memberships and permissions.
- A fresh account has no fabricated orders, member tasks, earnings or community activity.
- `SEED_DEMO=false`, `DEMO_MODE=false` and `PUBLIC_WORKSPACE_MODE=false` are the production defaults.
- A database or API failure shows a retryable connection state rather than inventing local data.

## 5. Refresh the browser worker

After a PWA release, hard-refresh once. If a stale service worker persists, open browser DevTools → Application → Service Workers → Unregister, then reload. The updated worker registers automatically.

## Security boundary

Do not enable public synthetic preview on the production tenant. Real operations require authenticated accounts, tenant isolation, role-based permissions and secured financial approvals.
