"""ORM → response dicts matching docs/API.md."""

from datetime import datetime

from sqlalchemy.orm import object_session

from app.models import (
    Appointment,
    AuditEvent,
    Consultation,
    Department,
    Encounter,
    Hospital,
    Notification,
    Patient,
    Plan,
    QueueEntry,
    SupportTicket,
    User,
)
from app.services import queue as queue_svc
from app.timeutil import iso, utcnow


def department(d: Department) -> dict:
    return {"id": d.id, "hospital_id": d.hospital_id, "name": d.name, "is_active": d.is_active}


def hospital(h: Hospital, *, active_departments_only: bool = False) -> dict:
    depts = [d for d in h.departments if d.is_active or not active_departments_only]
    return {
        "id": h.id,
        "name": h.name,
        "city": h.city,
        "state": h.state,
        "address": h.address,
        "phone": h.phone,
        "status": h.status,
        "plan_code": h.plan_code,
        "departments": [department(d) for d in depts],
        "is_demo": h.is_demo,
    }


def staff_user(u: User) -> dict:
    return {
        "id": u.id,
        "username": u.username,
        "full_name": u.full_name,
        "role": u.role,
        "hospital_id": u.hospital_id,
        "department_id": u.department_id,
        "is_active": u.is_active,
        "specialty": u.specialty,
        "qualifications": u.qualifications,
        "experience_years": u.experience_years,
        "languages": u.languages or [],
        "consultation_fee": u.consultation_fee,
        "features": u.features or {},
        "created_at": iso(u.created_at),
    }


def doctor(u: User) -> dict:
    return {
        "id": u.id,
        "full_name": u.full_name,
        "hospital_id": u.hospital_id,
        "hospital_name": u.hospital.name if u.hospital else None,
        "department_id": u.department_id,
        "department_name": u.department.name if u.department else None,
        "specialty": u.specialty,
        "qualifications": u.qualifications,
        "experience_years": u.experience_years,
        "languages": u.languages or [],
        "consultation_fee": u.consultation_fee,
        "is_active": u.is_active,
        "is_demo": True,
    }


def patient(p: Patient) -> dict:
    return {
        "id": p.id,
        "full_name": p.full_name,
        "phone": p.phone,
        "dob": p.dob.isoformat() if p.dob else None,
        "sex": p.sex,
        "address": p.address,
        "preferred_language": p.preferred_language or "en",
        "mrn": p.mrn,
        "is_demo": p.is_demo,
    }


def appointment(a: Appointment) -> dict:
    return {
        "id": a.id,
        "patient_id": a.patient_id,
        "patient_name": a.patient.full_name,
        "hospital_id": a.hospital_id,
        "hospital_name": a.hospital.name,
        "department_id": a.department_id,
        "department_name": a.department.name,
        "doctor_id": a.doctor_id,
        "doctor_name": a.doctor.full_name if a.doctor else None,
        "slot_date": a.slot_date.isoformat(),
        "reason": a.reason,
        "status": a.status,
        "simulated": True,
        "created_at": iso(a.created_at),
    }


def queue_entry(e: QueueEntry, rank: int | None = None, now: datetime | None = None) -> dict:
    now = now or utcnow()
    return {
        "id": e.id,
        "encounter_id": e.encounter_id,
        "token": e.token,
        "patient_name": e.encounter.patient.full_name,
        "patient_id": e.encounter.patient_id,
        "department_id": e.department_id,
        "department_name": e.department.name,
        "doctor_id": e.doctor_id,
        "doctor_name": e.doctor.full_name if e.doctor else None,
        "status": e.status,
        "priority_band": e.priority_band,
        "emergency": e.emergency,
        "wait_minutes": queue_svc.wait_minutes(e, now),
        "rank": rank if e.status in queue_svc.WAITING else None,
        "priority_reason": queue_svc.priority_reason(e, now),
        "version": e.version,
        "checked_in_at": iso(e.checked_in_at),
    }


def queue_list(entries: list[QueueEntry]) -> list[dict]:
    now = utcnow()
    ranks = queue_svc.compute_ranks(entries, now)
    return [queue_entry(e, ranks.get(e.id), now) for e in queue_svc.ordered(entries, now)]


def consultation(c: Consultation | None) -> dict | None:
    if c is None:
        return None
    return {
        "id": c.id,
        "encounter_id": c.encounter_id,
        "doctor_id": c.doctor_id,
        "doctor_name": c.doctor.full_name,
        "ai_review": (
            {"decision": c.ai_decision, "note": c.ai_note, "at": iso(c.ai_reviewed_at)} if c.ai_decision else None
        ),
        "diagnosis": c.diagnosis,
        "notes": c.notes,
        "advice": c.advice,
        "follow_up_date": c.follow_up_date.isoformat() if c.follow_up_date else None,
        "items": [
            {
                "drug": i.drug,
                "dose": i.dose,
                "frequency": i.frequency,
                "duration": i.duration,
                "instructions": i.instructions,
            }
            for i in c.items
        ],
        "status": c.status,
        "signed_at": iso(c.signed_at),
    }


def encounter(e: Encounter, *, queue_rank: int | None = None) -> dict:
    t = e.latest_triage
    q = e.queue_entry
    if q is not None and queue_rank is None and q.status in queue_svc.WAITING:
        db = object_session(e)
        if db is not None:
            queue_rank = queue_svc.compute_ranks(queue_svc.active_entries(db, q.hospital_id, q.department_id)).get(q.id)
    return {
        "id": e.id,
        "patient": patient(e.patient),
        "hospital_id": e.hospital_id,
        "department_id": e.department_id,
        "department_name": e.department.name,
        "doctor_id": e.doctor_id,
        "doctor_name": e.doctor.full_name if e.doctor else None,
        "appointment_id": e.appointment_id,
        "chief_complaint": e.chief_complaint,
        "status": e.status,
        "consent": {
            "treatment": e.consent_treatment,
            "data_processing": e.consent_data_processing,
            "captured_by": e.consent_by.full_name if e.consent_by else None,
            "captured_at": iso(e.consent_at),
        },
        "vitals": t.vitals if t else None,
        "symptoms": t.symptoms if t else [],
        "nurse_notes": t.notes if t else None,
        "triage": t.result if t else None,
        "triaged_by": t.recorded_by.full_name if t else None,
        "triaged_at": iso(t.recorded_at) if t else None,
        "queue": queue_entry(q, queue_rank) if q else None,
        "consultation": consultation(e.consultation),
        "created_at": iso(e.created_at),
    }


def notification(n: Notification) -> dict:
    return {
        "id": n.id,
        "kind": n.kind,
        "title": n.title,
        "body": n.body,
        "created_at": iso(n.created_at),
        "read": n.read_at is not None,
        "channel": "demo_inbox",
    }


def audit_event(a: AuditEvent) -> dict:
    return {
        "id": a.id,
        "actor_name": a.actor_name,
        "actor_role": a.actor_role,
        "hospital_id": a.hospital_id,
        "action": a.action,
        "entity_type": a.entity_type,
        "entity_id": a.entity_id,
        "detail": a.detail or {},
        "at": iso(a.at),
    }


def plan(p: Plan) -> dict:
    return {
        "code": p.code,
        "name": p.name,
        "monthly_price_inr": p.monthly_price_inr,
        "max_doctors": p.max_doctors,
        "features": p.features or [],
        "is_active": p.is_active,
        "simulated": True,
    }


def ticket(t: SupportTicket) -> dict:
    return {
        "id": t.id,
        "hospital_id": t.hospital_id,
        "hospital_name": t.hospital.name,
        "subject": t.subject,
        "body": t.body,
        "status": t.status,
        "response": t.response,
        "created_by_name": t.created_by.full_name,
        "created_at": iso(t.created_at),
        "updated_at": iso(t.updated_at),
    }
