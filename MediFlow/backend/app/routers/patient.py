"""Patient portal. Every query is filtered by the signed-in patient's id."""

from datetime import timedelta

from fastapi import APIRouter, Depends, Header, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import audit
from app import serializers as ser
from app.db import get_db
from app.deps import Principal, require_roles
from app.errors import bad_request, conflict, not_found
from app.models import (
    Appointment,
    Department,
    Encounter,
    Hospital,
    Notification,
    PatientHospitalLink,
    User,
)
from app.schemas import AppointmentCreate, PatientUpdate
from app.services import queue as queue_svc
from app.timeutil import iso, local_today, utcnow

router = APIRouter(prefix="/patient", tags=["patient"])
patient_only = require_roles("patient")


def link_patient(db: Session, patient_id: int, hospital_id: int) -> None:
    if db.get(PatientHospitalLink, (patient_id, hospital_id)) is None:
        db.add(PatientHospitalLink(patient_id=patient_id, hospital_id=hospital_id))


@router.get("/me")
def me(p: Principal = Depends(patient_only)):
    return ser.patient(p.patient)


@router.patch("/me")
def update_me(
    body: PatientUpdate, request: Request, p: Principal = Depends(patient_only), db: Session = Depends(get_db)
):
    changes = body.model_dump(exclude_unset=True)
    if "full_name" in changes and changes["full_name"] is None:
        raise bad_request("Name cannot be empty.")
    for k, v in changes.items():
        setattr(p.patient, k, v)
    audit.record(
        db, p, "patient.profile_updated", "patient", p.patient.id, detail={"fields": sorted(changes)}, request=request
    )
    db.commit()
    return ser.patient(p.patient)


@router.get("/appointments")
def my_appointments(p: Principal = Depends(patient_only), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Appointment)
        .where(Appointment.patient_id == p.patient.id)
        .order_by(Appointment.slot_date.desc(), Appointment.id.desc())
    )
    return [ser.appointment(a) for a in rows]


@router.post("/appointments", status_code=201)
def book(
    body: AppointmentCreate,
    request: Request,
    p: Principal = Depends(patient_only),
    db: Session = Depends(get_db),
    idempotency_key: str | None = Header(default=None, max_length=80),
):
    if idempotency_key:
        existing = db.scalar(select(Appointment).where(Appointment.idempotency_key == idempotency_key))
        if existing is not None:
            if existing.patient_id != p.patient.id:
                raise conflict("Idempotency key already used.", "idempotency_conflict")
            return ser.appointment(existing)

    hospital = db.get(Hospital, body.hospital_id)
    if hospital is None or hospital.status != "verified":
        raise not_found("Hospital")
    dept = db.get(Department, body.department_id)
    if dept is None or dept.hospital_id != hospital.id or not dept.is_active:
        raise not_found("Department")
    if body.doctor_id is not None:
        doc = db.get(User, body.doctor_id)
        if (
            doc is None
            or doc.role != "doctor"
            or doc.hospital_id != hospital.id
            or not doc.is_active
            or doc.removed_at is not None
        ):
            raise not_found("Doctor")
    today = local_today()
    if not (today <= body.slot_date <= today + timedelta(days=30)):
        raise bad_request("Choose a date between today and 30 days from now.", "invalid_date")

    appt = Appointment(
        patient_id=p.patient.id,
        hospital_id=hospital.id,
        department_id=dept.id,
        doctor_id=body.doctor_id,
        slot_date=body.slot_date,
        reason=body.reason,
        idempotency_key=idempotency_key,
    )
    db.add(appt)
    link_patient(db, p.patient.id, hospital.id)
    db.flush()
    db.add(
        Notification(
            patient_id=p.patient.id,
            kind="appointment_booked",
            title="Appointment request recorded (simulated)",
            body=f"{dept.name} at {hospital.name} on {body.slot_date.isoformat()}. Demo booking — no real appointment was made.",
        )
    )
    audit.record(db, p, "appointment.booked", "appointment", appt.id, hospital_id=hospital.id, request=request)
    db.commit()
    db.refresh(appt)
    return ser.appointment(appt)


@router.post("/appointments/{appointment_id}/cancel")
def cancel(appointment_id: int, request: Request, p: Principal = Depends(patient_only), db: Session = Depends(get_db)):
    appt = db.get(Appointment, appointment_id)
    if appt is None or appt.patient_id != p.patient.id:
        raise not_found("Appointment")
    if appt.status != "booked":
        raise bad_request(f"Appointment is {appt.status} and cannot be cancelled.", "invalid_transition")
    appt.status = "cancelled"
    audit.record(db, p, "appointment.cancelled", "appointment", appt.id, hospital_id=appt.hospital_id, request=request)
    db.commit()
    return ser.appointment(appt)


@router.get("/visits")
def my_visits(p: Principal = Depends(patient_only), db: Session = Depends(get_db)):
    rows = list(
        db.scalars(select(Encounter).where(Encounter.patient_id == p.patient.id).order_by(Encounter.created_at.desc()))
    )
    out = []
    for e in rows:
        q = e.queue_entry
        queue = None
        if q is not None:
            rank = None
            if q.status in queue_svc.WAITING:
                rank = queue_svc.compute_ranks(queue_svc.active_entries(db, q.hospital_id, q.department_id)).get(q.id)
            queue = {"token": q.token, "status": q.status, "rank": rank, "wait_minutes": queue_svc.wait_minutes(q)}
        c = e.consultation
        out.append(
            {
                "id": e.id,
                "hospital_name": e.hospital.name,
                "department_name": e.department.name,
                "doctor_name": e.doctor.full_name if e.doctor else None,
                "status": e.status,
                "created_at": iso(e.created_at),
                "queue": queue,
                # Draft clinical notes are never exposed; only the doctor-signed record.
                "prescription": ser.consultation(c) if c is not None and c.status == "signed" else None,
            }
        )
    return out


@router.get("/notifications")
def notifications(p: Principal = Depends(patient_only), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Notification).where(Notification.patient_id == p.patient.id).order_by(Notification.id.desc()).limit(50)
    )
    return [ser.notification(n) for n in rows]


@router.post("/notifications/{notification_id}/read")
def mark_read(notification_id: int, p: Principal = Depends(patient_only), db: Session = Depends(get_db)):
    n = db.get(Notification, notification_id)
    if n is None or n.patient_id != p.patient.id:
        raise not_found("Notification")
    if n.read_at is None:
        n.read_at = utcnow()
        db.commit()
    return ser.notification(n)
