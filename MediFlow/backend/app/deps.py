"""Authentication + role/tenant guards. Enforced server-side on every protected route."""

from collections.abc import Callable
from dataclasses import dataclass

import jwt
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.db import get_db
from app.errors import ApiError, forbidden
from app.models import Hospital, Patient, User
from app.security import decode_access_token

_bearer = HTTPBearer(auto_error=False)


@dataclass
class Principal:
    kind: str  # "staff" | "patient"
    role: str
    user: User | None = None
    patient: Patient | None = None

    @property
    def hospital_id(self) -> int | None:
        return self.user.hospital_id if self.user else None

    @property
    def name(self) -> str:
        return self.user.full_name if self.user else self.patient.full_name

    @property
    def id(self) -> int:
        return self.user.id if self.user else self.patient.id


def get_principal(
    request: Request,
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> Principal:
    if creds is None or creds.scheme.lower() != "bearer":
        raise ApiError(401, "Authentication required.")
    try:
        claims = decode_access_token(creds.credentials)
    except jwt.ExpiredSignatureError:
        raise ApiError(401, "Session expired. Please sign in again.", "token_expired") from None
    except jwt.PyJWTError:
        raise ApiError(401, "Invalid token.") from None

    kind, sub = claims.get("kind"), claims.get("sub")
    if kind == "patient":
        patient = db.get(Patient, int(sub))
        if patient is None:
            raise ApiError(401, "Invalid token.")
        principal = Principal(kind="patient", role="patient", patient=patient)
    elif kind == "staff":
        user = db.get(User, int(sub))
        # Re-checked on every request so deactivation takes effect immediately.
        if user is None or not user.is_active or user.removed_at is not None:
            raise ApiError(401, "Account is inactive.")
        if user.hospital_id is not None:
            hospital = db.get(Hospital, user.hospital_id)
            if hospital is None or hospital.status == "suspended":
                raise ApiError(403, "This hospital is suspended on the platform.", "hospital_suspended")
        principal = Principal(kind="staff", role=user.role, user=user)
    else:
        raise ApiError(401, "Invalid token.")
    request.state.principal = principal
    return principal


def require_roles(*roles: str) -> Callable[..., Principal]:
    def _guard(principal: Principal = Depends(get_principal)) -> Principal:
        if principal.role not in roles:
            raise forbidden()
        if principal.kind == "staff" and principal.role != "platform_admin" and principal.hospital_id is None:
            raise forbidden("Account is not attached to a hospital.")
        return principal

    return _guard


def require_staff_of_hospital(*roles: str) -> Callable[..., Principal]:
    """Hospital-scoped staff. platform_admin is deliberately excluded: platform
    governance does not grant clinical/operational access."""
    assert "platform_admin" not in roles
    return require_roles(*roles)
