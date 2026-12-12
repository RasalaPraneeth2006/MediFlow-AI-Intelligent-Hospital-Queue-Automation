"""Platform Super Administrator: hospital lifecycle, hospital admins, plans, support, global metrics.
No clinical or patient-record routes live here by design."""

from fastapi import APIRouter, Depends, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import audit
from app import serializers as ser
from app.db import get_db
from app.deps import Principal, require_roles
from app.errors import bad_request, conflict, not_found
from app.models import AuditEvent, Encounter, Hospital, Patient, Plan, SupportTicket, User
from app.schemas import (
    AdminCreate,
    AdminUpdate,
    HospitalCreate,
    HospitalStatus,
    PlanAssign,
    PlanCreate,
    PlanUpdate,
    TicketUpdate,
)
from app.security import hash_password
from app.timeutil import local_day_bounds_utc, local_today, utcnow

router = APIRouter(prefix="/platform", tags=["platform"])
padmin = require_roles("platform_admin")


def _hospital(db: Session, hospital_id: int) -> Hospital:
    h = db.get(Hospital, hospital_id)
    if h is None:
        raise not_found("Hospital")
    return h


def _plan(db: Session, code: str) -> Plan:
    plan = db.get(Plan, code)
    if plan is None or not plan.is_active:
        raise bad_request("Unknown or inactive plan.", "invalid_plan")
    return plan


@router.get("/metrics")
def metrics(p: Principal = Depends(padmin), db: Session = Depends(get_db)):
    by_status = dict(db.execute(select(Hospital.status, func.count(Hospital.id)).group_by(Hospital.status)).all())
    by_plan = db.execute(select(Hospital.plan_code, func.count(Hospital.id)).group_by(Hospital.plan_code)).all()
    start, end = local_day_bounds_utc(local_today())
    return {
        "hospitals": {
            "total": sum(by_status.values()),
            "pending": by_status.get("pending", 0),
            "verified": by_status.get("verified", 0),
            "suspended": by_status.get("suspended", 0),
        },
        "staff_total": db.scalar(
            select(func.count(User.id)).where(User.hospital_id.is_not(None), User.removed_at.is_(None))
        ),
        "patients_total": db.scalar(select(func.count(Patient.id))),
        "encounters_today": db.scalar(
            select(func.count(Encounter.id)).where(Encounter.created_at >= start, Encounter.created_at < end)
        ),
        "encounters_total": db.scalar(select(func.count(Encounter.id))),
        "open_tickets": db.scalar(select(func.count(SupportTicket.id)).where(SupportTicket.status != "resolved")),
        "by_plan": [{"plan_code": code, "count": n} for code, n in by_plan],
    }


@router.get("/hospitals")
def list_hospitals(status: str | None = None, p: Principal = Depends(padmin), db: Session = Depends(get_db)):
    stmt = select(Hospital).order_by(Hospital.created_at.desc())
    if status:
        stmt = stmt.where(Hospital.status == status)
    counts = dict(
        db.execute(
            select(User.hospital_id, func.count(User.id)).where(User.removed_at.is_(None)).group_by(User.hospital_id)
        ).all()
    )
    admins = dict(
        db.execute(
            select(User.hospital_id, func.count(User.id))
            .where(User.role == "hospital_admin", User.removed_at.is_(None))
            .group_by(User.hospital_id)
        ).all()
    )
    return [
        ser.hospital(h) | {"admin_count": admins.get(h.id, 0), "staff_count": counts.get(h.id, 0)}
        for h in db.scalars(stmt)
    ]


@router.post("/hospitals", status_code=201)
def onboard(body: HospitalCreate, request: Request, p: Principal = Depends(padmin), db: Session = Depends(get_db)):
    if body.plan_code:
        _plan(db, body.plan_code)
    h = Hospital(**body.model_dump(), status="pending", is_demo=True)
    db.add(h)
    db.flush()
    audit.record(db, p, "platform.hospital_onboarded", "hospital", h.id, hospital_id=None, request=request)
    db.commit()
    db.refresh(h)
    return ser.hospital(h)


@router.post("/hospitals/{hospital_id}/status")
def set_status(
    hospital_id: int,
    body: HospitalStatus,
    request: Request,
    p: Principal = Depends(padmin),
    db: Session = Depends(get_db),
):
    h = _hospital(db, hospital_id)
    if body.status == "suspended" and not body.reason:
        raise bad_request("A reason is required to suspend a hospital.", "reason_required")
    old = h.status
    h.status, h.status_changed_at = body.status, utcnow()
    audit.record(
        db,
        p,
        "platform.hospital_status_changed",
        "hospital",
        h.id,
        hospital_id=None,
        detail={"from": old, "to": body.status, "reason": body.reason},
        request=request,
    )
    db.commit()
    return ser.hospital(h)


@router.patch("/hospitals/{hospital_id}/plan")
def set_plan(
    hospital_id: int, body: PlanAssign, request: Request, p: Principal = Depends(padmin), db: Session = Depends(get_db)
):
    h = _hospital(db, hospital_id)
    _plan(db, body.plan_code)
    old = h.plan_code
    h.plan_code = body.plan_code
    audit.record(
        db,
        p,
        "platform.hospital_plan_changed",
        "hospital",
        h.id,
        hospital_id=None,
        detail={"from": old, "to": body.plan_code},
        request=request,
    )
    db.commit()
    return ser.hospital(h)


@router.get("/hospitals/{hospital_id}/admins")
def list_admins(hospital_id: int, p: Principal = Depends(padmin), db: Session = Depends(get_db)):
    _hospital(db, hospital_id)
    rows = db.scalars(
        select(User)
        .where(User.hospital_id == hospital_id, User.role == "hospital_admin", User.removed_at.is_(None))
        .order_by(User.full_name)
    )
    return [ser.staff_user(u) for u in rows]


@router.post("/hospitals/{hospital_id}/admins", status_code=201)
def create_admin(
    hospital_id: int, body: AdminCreate, request: Request, p: Principal = Depends(padmin), db: Session = Depends(get_db)
):
    h = _hospital(db, hospital_id)
    if db.scalar(select(User).where(User.username == body.username)):
        raise conflict("That username is taken.", "username_taken")
    u = User(
        username=body.username,
        full_name=body.full_name,
        password_hash=hash_password(body.password),
        role="hospital_admin",
        hospital_id=h.id,
        languages=[],
        features={},
    )
    db.add(u)
    db.flush()
    audit.record(
        db,
        p,
        "platform.hospital_admin_created",
        "user",
        u.id,
        hospital_id=None,
        detail={"hospital_id": h.id},
        request=request,
    )
    db.commit()
    return ser.staff_user(u)


@router.patch("/admins/{user_id}")
def update_admin(
    user_id: int, body: AdminUpdate, request: Request, p: Principal = Depends(padmin), db: Session = Depends(get_db)
):
    u = db.get(User, user_id)
    if u is None or u.role != "hospital_admin" or u.removed_at is not None:
        raise not_found("Hospital administrator")
    changes = body.model_dump(exclude_unset=True, exclude_none=True)
    for k, v in changes.items():
        setattr(u, k, v)
    audit.record(
        db,
        p,
        "platform.hospital_admin_updated",
        "user",
        u.id,
        hospital_id=None,
        detail={"fields": sorted(changes), "hospital_id": u.hospital_id},
        request=request,
    )
    db.commit()
    return ser.staff_user(u)


@router.get("/plans")
def plans(p: Principal = Depends(padmin), db: Session = Depends(get_db)):
    return [ser.plan(pl) for pl in db.scalars(select(Plan).order_by(Plan.monthly_price_inr))]


@router.post("/plans", status_code=201)
def create_plan(body: PlanCreate, request: Request, p: Principal = Depends(padmin), db: Session = Depends(get_db)):
    if db.get(Plan, body.code):
        raise conflict("Plan code already exists.")
    pl = Plan(**body.model_dump(), is_active=True)
    db.add(pl)
    audit.record(db, p, "platform.plan_created", "plan", pl.code, hospital_id=None, request=request)
    db.commit()
    return ser.plan(pl)


@router.patch("/plans/{code}")
def update_plan(
    code: str, body: PlanUpdate, request: Request, p: Principal = Depends(padmin), db: Session = Depends(get_db)
):
    pl = db.get(Plan, code)
    if pl is None:
        raise not_found("Plan")
    changes = body.model_dump(exclude_unset=True, exclude_none=True)
    for k, v in changes.items():
        setattr(pl, k, v)
    audit.record(
        db,
        p,
        "platform.plan_updated",
        "plan",
        pl.code,
        hospital_id=None,
        detail={"fields": sorted(changes)},
        request=request,
    )
    db.commit()
    return ser.plan(pl)


@router.get("/tickets")
def tickets(status: str | None = None, p: Principal = Depends(padmin), db: Session = Depends(get_db)):
    stmt = select(SupportTicket).order_by(SupportTicket.id.desc())
    if status:
        stmt = stmt.where(SupportTicket.status == status)
    return [ser.ticket(t) for t in db.scalars(stmt)]


@router.patch("/tickets/{ticket_id}")
def update_ticket(
    ticket_id: int, body: TicketUpdate, request: Request, p: Principal = Depends(padmin), db: Session = Depends(get_db)
):
    t = db.get(SupportTicket, ticket_id)
    if t is None:
        raise not_found("Ticket")
    t.status = body.status
    if body.response is not None:
        t.response = body.response
    t.updated_at = utcnow()
    audit.record(
        db,
        p,
        "platform.ticket_updated",
        "support_ticket",
        t.id,
        hospital_id=None,
        detail={"status": body.status},
        request=request,
    )
    db.commit()
    return ser.ticket(t)


@router.get("/audit")
def platform_audit(p: Principal = Depends(padmin), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(AuditEvent).where(AuditEvent.action.like("platform.%")).order_by(AuditEvent.id.desc()).limit(200)
    )
    return [ser.audit_event(a) for a in rows]
