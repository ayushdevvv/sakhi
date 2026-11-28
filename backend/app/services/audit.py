from sqlalchemy.orm import Session
from app.models.entities import AuditEvent


def audit(db: Session, user, action: str, entity_type: str, entity_id: str, details: dict | None = None):
    db.add(AuditEvent(
        organization_id=user.organization_id,
        group_id=user.group_id,
        actor_id=user.id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        details=details or {},
    ))
