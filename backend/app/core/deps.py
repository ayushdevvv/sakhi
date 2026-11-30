from collections.abc import Generator
from fastapi import Depends, Header, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.security import decode_token
from app.models.entities import User

bearer = HTTPBearer(auto_error=False)


def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
    workspace_role: str | None = Header(default=None, alias="X-SakhiSarthi-Workspace-Role"),
    legacy_demo_role: str | None = Header(default=None, alias="X-SakhiSarthi-Demo-Role"),
) -> User:
    if not credentials:
        from app.core.config import settings
        role = (workspace_role or legacy_demo_role or "leader").strip().lower()

        # Production public entry is restricted to a separate synthetic tenant
        # and safe read methods. All writes require a real authenticated account.
        if settings.public_workspace_mode:
            if request.method.upper() not in {"GET", "HEAD", "OPTIONS"}:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="This shared workspace is read-only. Create an account to save changes.",
                )
            public_accounts = {
                "leader": "leader@preview.sakhisarthi.invalid",
                "treasurer": "treasurer@preview.sakhisarthi.invalid",
                "member": "member@preview.sakhisarthi.invalid",
                "inspector": "inspector@preview.sakhisarthi.invalid",
                "buyer": "buyer@preview.sakhisarthi.invalid",
                "federation": "federation@preview.sakhisarthi.invalid",
            }
            email = public_accounts.get(role)
            if not email:
                raise HTTPException(status_code=400, detail="Unsupported workspace role")
            user = db.scalar(select(User).where(User.email == email, User.is_active.is_(True)))
            if not user:
                raise HTTPException(status_code=503, detail="Public workspace data is not initialised. Check PUBLIC_WORKSPACE_MODE and the database migration state.")
            request.state.public_workspace = True
            return user

        # Local no-login workspace access remains available only in development.
        if settings.demo_mode and settings.environment.lower() == "development":
            demo_accounts = {
                "leader": "leader@sakhisarthi.demo",
                "treasurer": "treasurer@sakhisarthi.demo",
                "member": "member@sakhisarthi.demo",
                "inspector": "inspector@sakhisarthi.demo",
                "buyer": "buyer@aarohanretail.invalid",
                "federation": "federation@udaan.invalid",
            }
            email = demo_accounts.get(role)
            if not email:
                raise HTTPException(status_code=400, detail="Unsupported workspace role")
            user = db.scalar(select(User).where(User.email == email, User.is_active.is_(True)))
            if not user:
                raise HTTPException(status_code=503, detail="Workspace data is not initialised. Restart the API with SEED_DEMO=true.")
            return user
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    try:
        payload = decode_token(credentials.credentials)
        user = db.get(User, payload.get("sub"))
        if not user or not user.is_active:
            raise ValueError("Inactive user")
        return user
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")


def require_roles(*roles: str):
    def dependency(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status_code=403, detail="You do not have permission for this action")
        return user
    return dependency
