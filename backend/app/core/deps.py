from collections.abc import Generator
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.security import decode_token
from app.models.entities import User

bearer = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
    demo_role: str | None = Header(default=None, alias="X-Sangath-Demo-Role"),
) -> User:
    if not credentials:
        # Local no-login workspace access is deliberately limited to development.
        # Production startup rejects this mode, so it cannot become a public auth bypass.
        from app.core.config import settings
        if settings.demo_mode and settings.environment.lower() == "development":
            role = (demo_role or "leader").strip().lower()
            demo_accounts = {
                "leader": "leader@sangath.demo",
                "treasurer": "treasurer@sangath.demo",
                "member": "member@sangath.demo",
                "inspector": "inspector@sangath.demo",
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
