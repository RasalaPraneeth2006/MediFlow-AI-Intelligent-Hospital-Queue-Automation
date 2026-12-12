"""Hospital Administrator: own hospital only. Every mutation is audited."""

from collections import Counter

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import audit
from app import serializers as ser
from app.db import get_db
from app.deps import Principal, require_staff_of_hospital
from app.errors import bad_request, conflict, not_found
from app.models import (
    HOSPITAL_STAFF_ROLES,
    AuditEvent,
    Department,
    Plan,
    QueueEntry,
    SupportTicket,
    User,
)
from app.routers.common import department_in_hospital
from app.schemas import (
    DepartmentCreate,
    DepartmentUpdate,
    HospitalSelfUpdate,
    StaffCreate,
    StaffUpdate,
    TicketCreate,
)
from app.security import hash_password
from app.services import queue as queue_svc
from app.timeutil import local_day_bounds_utc, local_today, utcnow

router = APIRouter(prefix="/hospital-admin", tags=["hospital-admin"])
support_router = APIRouter(prefix="/support", tags=["support"])
hadmin = require_staff_of_hospital("hospital_admin")


@router.get("/overview")
def overview(p: Principal = Depends(hadmin), db: Session = Depends(get_db)):
    start, end = local_day_bounds_utc(local_today())
    today = list(
        db.scalars(
            select(QueueEntry).where(
                QueueEntry.hospital_id == p.hospital_id,
                QueueEntry.checked_in_at >= start,
                QueueEntry.checked_in_at < end,
            )
        )
    )
    status = Counter(e.status for e in today)
    waiting = [e for e in today if e.status in queue_svc.WAITING]
    now = utcnow()
    avg_wait = round(sum(queue_svc.wait_minutes(e, now) for e in waiting) / len(waiting)) if waiting else 0
    staff = db.execute(
        select(User.role, func.count(User.id))
        .where(User.hospital_id == p.hospital_id, User.is_active, User.removed_at.is_(None))
        .group_by(User.role)
    ).all()
    by_dept: dict[str, dict] = {}
    for e in today:
        d = by_dept.setdefault(e.department.name, {"department_name": e.department.name, "waiting": 0, "completed": 0})
        if e.status in queue_svc.WAITING:
            d["waiting"] += 1
        elif e.status == "completed":
            d["completed"] += 1
    return {
        "hospital": ser.hospital(p.user.hospital),
        "today": {
            "checked_in": len(today),
            "waiting": len(waiting),
            "in_consultation": status["in_consultation"] + status["called"],
            "completed": status["completed"],
            "emergencies": sum(1 for e in today if e.emergency),
            "avg_wait_minutes": avg_wait,
        },
        "staff_counts": {role: n for role, n in staff},
        "by_department": sorted(by_dept.values(), key=lambda d: d["department_name"]),
    }


# ---------- Departments ----------


@router.get("/departments")
def list_departments(p: Principal = Depends(hadmin), db: Session = Depends(get_db)):
    rows = db.scalars(select(Department).where(Department.hospital_id == p.hospital_id).order_by(Department.name))
    return [ser.department(d) for d in rows]


@router.post("/departments", status_code=201)
def create_department(
    body: DepartmentCreate, request: Request, p: Principal = Depends(hadmin), db: Session = Depends(get_db)
):
    exists = db.scalar(
        select(Department).where(
            Department.hospital_id == p.hospital_id, func.lower(Department.name) == body.name.lower()
        )
    )
    if exists:
        raise conflict("A department with that name already exists.")
    d = Department(hospital_id=p.hospital_id, name=body.name)
    db.add(d)
    db.flush()
    audit.record(db, p, "department.created", "department", d.id, detail={"name": d.name}, request=request)
    db.commit()
    return ser.department(d)


@router.patch("/departments/{department_id}")
def update_department(
    department_id: int,
    body: DepartmentUpdate,
    request: Request,
    p: Principal = Depends(hadmin),
    db: Session = Depends(get_db),
):
    d = department_in_hospital(db, department_id, p.hospital_id, active=False)
    changes = body.model_dump(exclude_unset=True)
    for k, v in changes.items():
        if v is not None:
            setattr(d, k, v)
    try:
        audit.record(
            db, p, "department.updated", "department", d.id, detail={"fields": sorted(changes)}, request=request
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise conflict("A department with that name already exists.") from None
    return ser.department(d)


# ---------- Staff lifecycle ----------


def _staff_in_hospital(db: Session, user_id: int, hospital_id: int) -> User:
    u = db.get(User, user_id)
    # Admins manage clinical/front-desk staff only — not other admins (platform does that).
    if u is None or u.hospital_id != hospital_id or u.role not in HOSPITAL_STAFF_ROLES or u.removed_at is not None:
        raise not_found("Staff member")
    return u


def _check_plan_capacity(db: Session, p: Principal) -> None:
    hospital = p.user.hospital
    if hospital.plan_code is None:
        return
    plan = db.get(Plan, hospital.plan_code)
    active_doctors = db.scalar(
        select(func.count(User.id)).where(
            User.hospital_id == p.hospital_id, User.role == "doctor", User.is_active, User.removed_at.is_(None)
        )
    )
    if plan is not None and active_doctors >= plan.max_doctors:
        raise bad_request(f"Your {plan.name} plan allows {plan.max_doctors} active doctors.", "plan_limit")


@router.get("/staff")
def list_staff(role: str | None = None, p: Principal = Depends(hadmin), db: Session = Depends(get_db)):
    stmt = select(User).where(User.hospital_id == p.hospital_id, User.removed_at.is_(None))
    if role:
        stmt = stmt.where(User.role == role)
    return [ser.staff_user(u) for u in db.scalars(stmt.order_by(User.role, User.full_name))]


@router.post("/staff", status_code=201)
def create_staff(body: StaffCreate, request: Request, p: Principal = Depends(hadmin), db: Session = Depends(get_db)):
    if db.scalar(select(User).where(User.username == body.username)):
        raise conflict("That username is taken.", "username_taken")
    if body.department_id is not None:
        department_in_hospital(db, body.department_id, p.hospital_id)
    if body.role == "doctor":
        _check_plan_capacity(db, p)
    data = body.model_dump(exclude={"password"})
    data["languages"] = data.get("languages") or []
    data["features"] = data.get("features") or {}
    u = User(**data, password_hash=hash_password(body.password), hospital_id=p.hospital_id)
    db.add(u)
    db.flush()
    audit.record(db, p, "staff.created", "user", u.id, detail={"role": u.role}, request=request)
    db.commit()
    return ser.staff_user(u)


@router.patch("/staff/{user_id}")
def update_staff(
    user_id: int, body: StaffUpdate, request: Request, p: Principal = Depends(hadmin), db: Session = Depends(get_db)
):
    u = _staff_in_hospital(db, user_id, p.hospital_id)
    changes = body.model_dump(exclude_unset=True)
    if changes.get("department_id") is not None:
        department_in_hospital(db, changes["department_id"], p.hospital_id)
    if changes.get("is_active") is True and not u.is_active and u.role == "doctor":
        _check_plan_capacity(db, p)
    if "password" in changes:
        pw = changes.pop("password")
        if pw:
            u.password_hash = hash_password(pw)
    for k, v in changes.items():
        if k in ("full_name", "is_active") and v is None:
            continue
        setattr(u, k, v)
    fields = sorted(set(changes) | ({"password"} if body.password else set()))
    audit.record(db, p, "staff.updated", "user", u.id, detail={"fields": fields}, request=request)
    db.commit()
    return ser.staff_user(u)


@router.delete("/staff/{user_id}", status_code=204)
def remove_staff(user_id: int, request: Request, p: Principal = Depends(hadmin), db: Session = Depends(get_db)):
    u = _staff_in_hospital(db, user_id, p.hospital_id)
    # Soft removal: clinical records keep their author; the account can no longer sign in.
    u.is_active = False
    u.removed_at = utcnow()
    audit.record(db, p, "staff.removed", "user", u.id, detail={"role": u.role}, request=request)
    db.commit()
    return Response(status_code=204)


# ---------- Hospital profile + audit ----------


@router.patch("/hospital")
def update_hospital(
    body: HospitalSelfUpdate, request: Request, p: Principal = Depends(hadmin), db: Session = Depends(get_db)
):
    h = p.user.hospital
    changes = body.model_dump(exclude_unset=True)
    for k, v in changes.items():
        if v is not None:
            setattr(h, k, v)
    audit.record(db, p, "hospital.updated", "hospital", h.id, detail={"fields": sorted(changes)}, request=request)
    db.commit()
    return ser.hospital(h)


@router.get("/audit")
def hospital_audit(p: Principal = Depends(hadmin), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(AuditEvent).where(AuditEvent.hospital_id == p.hospital_id).order_by(AuditEvent.id.desc()).limit(200)
    )
    return [ser.audit_event(a) for a in rows]


# ---------- Support tickets (hospital side) ----------


@support_router.get("/tickets")
def my_tickets(p: Principal = Depends(hadmin), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(SupportTicket).where(SupportTicket.hospital_id == p.hospital_id).order_by(SupportTicket.id.desc())
    )
    return [ser.ticket(t) for t in rows]


@support_router.post("/tickets", status_code=201)
def open_ticket(body: TicketCreate, request: Request, p: Principal = Depends(hadmin), db: Session = Depends(get_db)):
    t = SupportTicket(hospital_id=p.hospital_id, subject=body.subject, body=body.body, created_by_id=p.user.id)
    db.add(t)
    db.flush()
    audit.record(db, p, "support.ticket_opened", "support_ticket", t.id, request=request)
    db.commit()
    db.refresh(t)
    return ser.ticket(t)
