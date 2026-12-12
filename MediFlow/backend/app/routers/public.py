from fastapi import APIRouter, Depends
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app import serializers as ser
from app.config import get_settings
from app.db import get_db
from app.errors import not_found
from app.models import Department, Hospital, User
from app.schemas import EligibilityInput
from app.services import eligibility, triage

router = APIRouter(tags=["public"])


@router.get("/health")
def health():
    s = get_settings()
    return {"status": "ok", "demo_mode": s.demo_mode, "version": s.version}


@router.get("/meta/symptoms")
def symptoms():
    return [{"code": s.code, "label": s.label, "red_flag": s.red_flag} for s in triage.SYMPTOMS]


def _verified_hospitals(db: Session):
    return select(Hospital).where(Hospital.status == "verified").options(selectinload(Hospital.departments))


@router.get("/public/hospitals")
def list_hospitals(
    q: str | None = None, city: str | None = None, department: str | None = None, db: Session = Depends(get_db)
):
    stmt = _verified_hospitals(db)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Hospital.name.ilike(like), Hospital.address.ilike(like), Hospital.city.ilike(like)))
    if city:
        stmt = stmt.where(Hospital.city.ilike(city.strip()))
    if department:
        stmt = stmt.where(
            Hospital.departments.any((Department.name.ilike(f"%{department.strip()}%")) & Department.is_active)
        )
    return [ser.hospital(h, active_departments_only=True) for h in db.scalars(stmt.order_by(Hospital.name))]


def _public_doctors(
    db: Session, hospital_id: int | None = None, department_id: int | None = None, q: str | None = None
) -> list[User]:
    stmt = (
        select(User)
        .join(Hospital, User.hospital_id == Hospital.id)
        .where(User.role == "doctor", User.is_active, User.removed_at.is_(None), Hospital.status == "verified")
        .options(selectinload(User.hospital), selectinload(User.department))
        .order_by(User.full_name)
    )
    if hospital_id is not None:
        stmt = stmt.where(User.hospital_id == hospital_id)
    if department_id is not None:
        stmt = stmt.where(User.department_id == department_id)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(User.full_name.ilike(like), User.specialty.ilike(like)))
    return list(db.scalars(stmt))


@router.get("/public/hospitals/{hospital_id}")
def get_hospital(hospital_id: int, db: Session = Depends(get_db)):
    h = db.scalar(_verified_hospitals(db).where(Hospital.id == hospital_id))
    if h is None:
        raise not_found("Hospital")
    return ser.hospital(h, active_departments_only=True) | {
        "doctors": [ser.doctor(d) for d in _public_doctors(db, hospital_id=h.id)]
    }


@router.get("/public/doctors")
def list_doctors(
    hospital_id: int | None = None,
    department_id: int | None = None,
    q: str | None = None,
    db: Session = Depends(get_db),
):
    return [ser.doctor(d) for d in _public_doctors(db, hospital_id, department_id, q)]


@router.get("/public/cities")
def cities(db: Session = Depends(get_db)):
    return sorted(set(db.scalars(select(Hospital.city).where(Hospital.status == "verified"))))


@router.get("/public/schemes")
def schemes():
    return [eligibility.scheme_dict(s) for s in eligibility.SCHEMES]


@router.post("/public/schemes/check")
def check_schemes(body: EligibilityInput):
    # Stateless: inputs are not stored or logged.
    return eligibility.check(body.model_dump())
