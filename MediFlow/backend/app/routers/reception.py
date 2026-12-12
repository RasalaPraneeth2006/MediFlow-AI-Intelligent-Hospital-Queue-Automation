from datetime import date

from fastapi import APIRouter, Depends, Header, Request
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app import audit
from app import serializers as ser
from app.db import get_db
from app.deps import Principal, require_staff_of_hospital
from app.errors import bad_request, conflict, not_found
from app.models import (
    Appointment,
    Department,
    Encounter,
    Notification,
    Patient,
    PatientHospitalLink,
    User,
)
from app.routers.common import department_in_hospital, doctor_in_hospital
from app.routers.patient import link_patient
from app.schemas import EncounterCreate, PatientRegister
from app.services import queue as queue_svc
from app.timeutil import local_day_bounds_utc, local_today, utcnow

router = APIRouter(prefix="/reception", tags=["reception"])
front_desk = require_staff_of_hospital("receptionist", "hospital_admin")


@router.get("/patients")
def search_patients(q: str = "", p: Principal = Depends(front_desk), db: Session = Depends(get_db)):
    q = q.strip()
    linked = (
        select(Patient)
        .join(PatientHospitalLink, PatientHospitalLink.patient_id == Patient.id)
        .where(PatientHospitalLink.hospital_id == p.hospital_id)
    )
    if q:
        conds = [Patient.full_name.ilike(f"%{q}%"), Patient.phone.like(f"%{q}%")]
        if q.upper().startswith("MF-") and q[3:].isdigit():
            conds.append(Patient.id == int(q[3:]))
        linked = linked.where(or_(*conds))
    results = {pt.id: pt for pt in db.scalars(linked.order_by(Patient.full_name).limit(50))}
    # Exact mobile match lets the desk find a portal-registered patient before first visit.
    if q.isdigit() and len(q) == 10:
        exact = db.scalar(select(Patient).where(Patient.phone == q))
        if exact is not None:
            results.setdefault(exact.id, exact)
    return [ser.patient(pt) for pt in results.values()]


@router.post("/patients", status_code=201)
def register_patient(
    body: PatientRegister, request: Request, p: Principal = Depends(front_desk), db: Session = Depends(get_db)
):
    patient = db.scalar(select(Patient).where(Patient.phone == body.phone))
    if patient is None:
        patient = Patient(**body.model_dump())
        db.add(patient)
        db.flush()
        action = "patient.registered"
    else:
        # Existing identity (e.g. portal sign-up): link, fill blanks, never overwrite.
        for k in ("dob", "sex", "address"):
            if getattr(patient, k) is None and getattr(body, k) is not None:
                setattr(patient, k, getattr(body, k))
        action = "patient.linked"
    link_patient(db, patient.id, p.hospital_id)
    audit.record(db, p, action, "patient", patient.id, request=request)
    db.commit()
    return ser.patient(patient)


@router.get("/appointments")
def appointments(date: date | None = None, p: Principal = Depends(front_desk), db: Session = Depends(get_db)):
    day = date or local_today()
    rows = db.scalars(
        select(Appointment)
        .where(Appointment.hospital_id == p.hospital_id, Appointment.slot_date == day)
        .order_by(Appointment.created_at)
    )
    return [ser.appointment(a) for a in rows]


@router.get("/doctors")
def doctors(p: Principal = Depends(front_desk), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(User)
        .where(User.hospital_id == p.hospital_id, User.role == "doctor", User.is_active, User.removed_at.is_(None))
        .order_by(User.full_name)
    )
    return [ser.doctor(u) for u in rows]


@router.get("/departments")
def departments(p: Principal = Depends(front_desk), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Department)
        .where(Department.hospital_id == p.hospital_id, Department.is_active)
        .order_by(Department.name)
    )
    return [ser.department(d) for d in rows]


@router.post("/encounters", status_code=201)
def create_encounter(
    body: EncounterCreate,
    request: Request,
    p: Principal = Depends(front_desk),
    db: Session = Depends(get_db),
    idempotency_key: str | None = Header(default=None, max_length=80),
):
    if idempotency_key:
        existing = db.scalar(select(Encounter).where(Encounter.idempotency_key == idempotency_key))
        if existing is not None:
            if existing.hospital_id != p.hospital_id:
                raise conflict("Idempotency key already used.", "idempotency_conflict")
            return ser.encounter(existing)

    if not (body.consent.treatment and body.consent.data_processing):
        raise bad_request("Treatment and data-processing consent are both required to check in.", "consent_required")
    patient = db.get(Patient, body.patient_id)
    if patient is None or db.get(PatientHospitalLink, (patient.id, p.hospital_id)) is None:
        raise not_found("Patient")
    dept = department_in_hospital(db, body.department_id, p.hospital_id)
    if body.doctor_id is not None:
        doctor_in_hospital(db, body.doctor_id, p.hospital_id)

    appt = None
    if body.appointment_id is not None:
        appt = db.get(Appointment, body.appointment_id)
        if appt is None or appt.hospital_id != p.hospital_id or appt.patient_id != patient.id:
            raise not_found("Appointment")
        if appt.status != "booked":
            raise bad_request(f"Appointment is {appt.status}.", "invalid_transition")

    start, end = local_day_bounds_utc(local_today())
    active = db.scalar(
        select(Encounter).where(
            Encounter.patient_id == patient.id,
            Encounter.hospital_id == p.hospital_id,
            Encounter.status.in_(("checked_in", "triaged", "in_consultation")),
            Encounter.created_at >= start,
            Encounter.created_at < end,
        )
    )
    if active is not None:
        raise conflict("Patient already has an active visit today.", "already_checked_in")

    now = utcnow()
    enc = Encounter(
        patient_id=patient.id,
        hospital_id=p.hospital_id,
        department_id=dept.id,
        doctor_id=body.doctor_id or (appt.doctor_id if appt else None),
        appointment_id=appt.id if appt else None,
        chief_complaint=body.chief_complaint,
        consent_treatment=True,
        consent_data_processing=True,
        consent_by_id=p.user.id,
        consent_at=now,
        idempotency_key=idempotency_key,
    )
    db.add(enc)
    db.flush()
    if appt:
        appt.status = "checked_in"
    entry = queue_svc.create_entry(db, enc, dept, p.user.id)
    db.add(
        Notification(
            patient_id=patient.id,
            kind="checked_in",
            title=f"Checked in — token {entry.token}",
            body=f"You are checked in at {dept.name}. A nurse will record your vitals shortly.",
        )
    )
    audit.record(
        db,
        p,
        "encounter.created",
        "encounter",
        enc.id,
        detail={"consent": "treatment+data_processing"},
        request=request,
    )
    db.commit()
    db.refresh(enc)
    return ser.encounter(enc)


@router.get("/encounters")
def encounters(status: str | None = None, p: Principal = Depends(front_desk), db: Session = Depends(get_db)):
    start, end = local_day_bounds_utc(local_today())
    stmt = select(Encounter).where(
        Encounter.hospital_id == p.hospital_id, Encounter.created_at >= start, Encounter.created_at < end
    )
    if status:
        stmt = stmt.where(Encounter.status == status)
    return [ser.encounter(e) for e in db.scalars(stmt.order_by(Encounter.created_at.desc()))]
