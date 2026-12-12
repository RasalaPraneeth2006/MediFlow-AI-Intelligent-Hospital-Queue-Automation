"""Audit trail. Never put patient health information in `detail` — ids and field names only."""

from fastapi import Request
from sqlalchemy.orm import Session

from app.deps import Principal
from app.models import AuditEvent


def record(
    db: Session,
    principal: Principal | None,
    action: str,
    entity_type: str,
    entity_id: object = None,
    *,
    hospital_id: int | None = None,
    detail: dict | None = None,
    request: Request | None = None,
) -> AuditEvent:
    ev = AuditEvent(
        actor_kind=principal.kind if principal else "system",
        actor_id=principal.id if principal else None,
        actor_name=principal.name if principal else None,
        actor_role=principal.role if principal else None,
        hospital_id=hospital_id if hospital_id is not None else (principal.hospital_id if principal else None),
        action=action,
        entity_type=entity_type,
        entity_id=None if entity_id is None else str(entity_id),
        detail=detail or {},
        request_id=getattr(request.state, "request_id", None) if request else None,
    )
    db.add(ev)
    return ev
