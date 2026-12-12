"""Queue, nurse intake and doctor consultation.

Clinical governance enforced here:
- Only nurses record intake; the triage result is stored as advisory output.
- Only the consulting doctor can record diagnosis/prescriptions and sign; the AI suggestion must be
  explicitly accepted, modified or rejected by that doctor before signing.
"""

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import audit
from app import serializers as ser
from app.db import get_db
from app.deps import Principal, require_staff_of_hospital
from app.errors import bad_request, conflict, forbidden
from app.models import (
    Appointment,
    Consultation,
    Encounter,
    Notification,
    PrescriptionItem,
    QueueEvent,
    TriageAssessment,
)
from app.routers.common import encounter_in_hospital, queue_entry_in_hospital
from app.schemas import AiReview, ConsultationSave, EmptyBody, Escalate, TriagePreview, TriageSubmit, VersionBody
from app.services import queue as queue_svc
from app.services import triage
from app.timeutil import iso, utcnow

router = APIRouter(tags=["clinical"])
hospital_staff = require_staff_of_hospital("receptionist", "nurse", "doctor", "hospital_admin")
nurse_only = require_staff_of_hospital("nurse")
clinician = require_staff_of_hospital("nurse", "doctor")
doctor_only = require_staff_of_hospital("doctor")


# ---------- Queue ----------


@router.get("/queue")
def queue(
    department_id: int | None = None,
    status: str | None = None,
    p: Principal = Depends(hospital_staff),
    db: Session = Depends(get_db),
):
    entries = queue_svc.active_entries(db, p.hospital_id, department_id)
    data = ser.queue_list(entries)
    return [d for d in data if d["status"] == status] if status else data


@router.get("/queue/{entry_id}/events")
def queue_events(entry_id: int, p: Principal = Depends(hospital_staff), db: Session = Depends(get_db)):
    entry = queue_entry_in_hospital(db, entry_id, p.hospital_id)
    rows = db.scalars(select(QueueEvent).where(QueueEvent.queue_entry_id == entry.id).order_by(QueueEvent.id))
    return [
        {
            "id": ev.id,
            "event_type": ev.event_type,
            "from_status": ev.from_status,
            "to_status": ev.to_status,
            "actor_name": ev.actor.full_name if ev.actor else "System",
            "reason": ev.reason,
            "at": iso(ev.at),
        }
        for ev in rows
    ]


# ---------- Triage / nurse ----------


@router.post("/triage/preview")
def triage_preview(body: TriagePreview, _: Principal = Depends(clinician)):
    return triage.evaluate(body.vitals.model_dump(), body.symptoms)


@router.get("/nurse/worklist")
def nurse_worklist(p: Principal = Depends(nurse_only), db: Session = Depends(get_db)):
    entries = [e for e in queue_svc.active_entries(db, p.hospital_id) if e.status in queue_svc.WAITING]
    return ser.queue_list(entries)


@router.get("/nurse/encounters/{encounter_id}")
def nurse_encounter(encounter_id: int, p: Principal = Depends(nurse_only), db: Session = Depends(get_db)):
    return ser.encounter(encounter_in_hospital(db, encounter_id, p.hospital_id))


@router.post("/nurse/encounters/{encounter_id}/triage")
def submit_triage(
    encounter_id: int,
    body: TriageSubmit,
    request: Request,
    p: Principal = Depends(nurse_only),
    db: Session = Depends(get_db),
):
    enc = encounter_in_hospital(db, encounter_id, p.hospital_id)
    entry = enc.queue_entry
    if entry is None or entry.status not in queue_svc.WAITING:
        raise bad_request("Intake can only be recorded while the patient is waiting.", "invalid_transition")
    queue_svc.check_version(entry, body.version)

    vitals = body.vitals.model_dump()
    result = triage.evaluate(vitals, body.symptoms)
    db.add(
        TriageAssessment(
            encounter_id=enc.id,
            vitals=vitals,
            symptoms=[s for s in body.symptoms if s in triage.SYMPTOM_BY_CODE],
            notes=body.notes,
            result=result,
            recorded_by_id=p.user.id,
        )
    )
    was_triaged = entry.status == "waiting_doctor"
    # Emergency status is sticky: a later, calmer reading never silently de-escalates.
    if not entry.emergency:
        entry.priority_band = result["suggested_priority"]
    queue_svc.transition(
        db,
        entry,
        "waiting_doctor",
        actor_id=p.user.id,
        event_type="retriaged" if was_triaged else "triaged",
        expected_version=None,
        reason=f"Advisory priority: {result['suggested_priority']}",
    )
    if result["emergency"]:
        labels = "; ".join(f["label"] for f in result["red_flags"])
        queue_svc.mark_emergency(db, entry, actor_id=None, reason=f"Red flag rule: {labels}", expected_version=None)
    enc.status = "triaged"
    audit.record(
        db,
        p,
        "triage.recorded",
        "encounter",
        enc.id,
        detail={
            "suggested_priority": result["suggested_priority"],
            "emergency": result["emergency"],
            "status": result["status"],
            "engine": result["engine_version"],
        },
        request=request,
    )
    db.commit()
    db.refresh(enc)
    return ser.encounter(enc)


@router.post("/nurse/encounters/{encounter_id}/escalate")
def escalate(
    encounter_id: int,
    body: Escalate,
    request: Request,
    p: Principal = Depends(clinician),
    db: Session = Depends(get_db),
):
    enc = encounter_in_hospital(db, encounter_id, p.hospital_id)
    if enc.queue_entry is None:
        raise bad_request("No queue entry for this encounter.")
    queue_svc.mark_emergency(db, enc.queue_entry, actor_id=p.user.id, reason=body.reason, expected_version=body.version)
    audit.record(db, p, "queue.escalated", "encounter", enc.id, request=request)
    db.commit()
    db.refresh(enc)
    return ser.encounter(enc)


# ---------- Doctor ----------


@router.get("/doctor/queue")
def doctor_queue(p: Principal = Depends(doctor_only), db: Session = Depends(get_db)):
    me = p.user
    entries = [
        e
        for e in queue_svc.active_entries(db, p.hospital_id)
        if (
            e.status in ("waiting_doctor", "called", "in_consultation")
            or (e.emergency and e.status == "waiting_triage")
        )
        and (
            e.doctor_id == me.id
            or (e.doctor_id is None and (me.department_id is None or e.department_id == me.department_id))
        )
    ]
    return ser.queue_list(entries)


@router.get("/doctor/encounters/{encounter_id}")
def doctor_encounter(encounter_id: int, p: Principal = Depends(doctor_only), db: Session = Depends(get_db)):
    enc = encounter_in_hospital(db, encounter_id, p.hospital_id)
    previous = db.scalars(
        select(Encounter)
        .where(
            Encounter.patient_id == enc.patient_id,
            Encounter.hospital_id == p.hospital_id,
            Encounter.id != enc.id,
            Encounter.status == "completed",
        )
        .order_by(Encounter.created_at.desc())
        .limit(20)
    )
    history = [
        {
            "id": e.id,
            "created_at": iso(e.created_at),
            "diagnosis": e.consultation.diagnosis,
            "doctor_name": e.consultation.doctor.full_name,
        }
        for e in previous
        if e.consultation is not None and e.consultation.status == "signed"
    ]
    return ser.encounter(enc) | {"history": history}


def _claim(entry, me_id: int) -> None:
    if entry.doctor_id not in (None, me_id):
        raise forbidden(f"This patient is assigned to {entry.doctor.full_name}.")
    entry.doctor_id = me_id


@router.post("/doctor/queue/{entry_id}/call")
def call_patient(
    entry_id: int,
    body: VersionBody,
    request: Request,
    p: Principal = Depends(doctor_only),
    db: Session = Depends(get_db),
):
    entry = queue_entry_in_hospital(db, entry_id, p.hospital_id)
    queue_svc.check_version(entry, body.version)
    _claim(entry, p.user.id)
    queue_svc.transition(db, entry, "called", actor_id=p.user.id, event_type="called", expected_version=None)
    db.add(
        Notification(
            patient_id=entry.encounter.patient_id,
            kind="called",
            title=f"Token {entry.token}: please proceed",
            body=f"{p.user.full_name} is ready to see you in {entry.department.name}.",
        )
    )
    audit.record(db, p, "queue.called", "queue_entry", entry.id, request=request)
    db.commit()
    return ser.queue_list([entry])[0]


@router.post("/doctor/encounters/{encounter_id}/start")
def start_consultation(
    encounter_id: int,
    body: VersionBody,
    request: Request,
    p: Principal = Depends(doctor_only),
    db: Session = Depends(get_db),
):
    enc = encounter_in_hospital(db, encounter_id, p.hospital_id)
    entry = enc.queue_entry
    if entry is None:
        raise bad_request("No queue entry for this encounter.")
    queue_svc.check_version(entry, body.version)
    if entry.status == "waiting_triage" and not entry.emergency:
        raise bad_request("Nurse intake is required before consultation (emergencies excepted).", "triage_required")
    _claim(entry, p.user.id)
    queue_svc.transition(
        db, entry, "in_consultation", actor_id=p.user.id, event_type="consultation_started", expected_version=None
    )
    enc.doctor_id = p.user.id
    enc.status = "in_consultation"
    if enc.consultation is None:
        db.add(Consultation(encounter_id=enc.id, doctor_id=p.user.id))
    audit.record(db, p, "consultation.started", "encounter", enc.id, request=request)
    db.commit()
    db.refresh(enc)
    return ser.encounter(enc)


def _my_draft(enc: Encounter, p: Principal) -> Consultation:
    c = enc.consultation
    if c is None:
        raise bad_request("Start the consultation first.", "not_started")
    if c.doctor_id != p.user.id:
        raise forbidden("Only the consulting doctor can change this consultation.")
    if c.status == "signed":
        raise conflict("Consultation is already signed and can no longer be edited.", "already_signed")
    return c


@router.post("/doctor/encounters/{encounter_id}/ai-review")
def ai_review(
    encounter_id: int,
    body: AiReview,
    request: Request,
    p: Principal = Depends(doctor_only),
    db: Session = Depends(get_db),
):
    enc = encounter_in_hospital(db, encounter_id, p.hospital_id)
    c = _my_draft(enc, p)
    if enc.latest_triage is None:
        raise bad_request("There is no advisory triage suggestion to review.", "no_ai_suggestion")
    if body.decision in ("modified", "rejected") and not body.note:
        raise bad_request("Add a short note explaining the modification or rejection.", "note_required")
    c.ai_decision, c.ai_note, c.ai_reviewed_at = body.decision, body.note, utcnow()
    audit.record(
        db,
        p,
        "ai_suggestion.reviewed",
        "encounter",
        enc.id,
        detail={"decision": body.decision, "triage_assessment_id": enc.latest_triage.id},
        request=request,
    )
    db.commit()
    db.refresh(enc)
    return ser.encounter(enc)


@router.put("/doctor/encounters/{encounter_id}/consultation")
def save_consultation(
    encounter_id: int,
    body: ConsultationSave,
    request: Request,
    p: Principal = Depends(doctor_only),
    db: Session = Depends(get_db),
):
    enc = encounter_in_hospital(db, encounter_id, p.hospital_id)
    c = _my_draft(enc, p)
    c.diagnosis, c.notes, c.advice, c.follow_up_date = body.diagnosis, body.notes, body.advice, body.follow_up_date
    c.items = [PrescriptionItem(position=i, **item.model_dump()) for i, item in enumerate(body.items)]
    audit.record(db, p, "consultation.saved", "encounter", enc.id, detail={"items": len(body.items)}, request=request)
    db.commit()
    db.refresh(enc)
    return ser.encounter(enc)


@router.post("/doctor/encounters/{encounter_id}/sign")
def sign(
    encounter_id: int,
    request: Request,
    _: EmptyBody | None = None,
    p: Principal = Depends(doctor_only),
    db: Session = Depends(get_db),
):
    enc = encounter_in_hospital(db, encounter_id, p.hospital_id)
    c = _my_draft(enc, p)
    if not (c.diagnosis or "").strip():
        raise bad_request("A diagnosis is required before signing.", "diagnosis_required")
    if enc.latest_triage is not None and c.ai_decision is None:
        raise bad_request(
            "Record whether you accept, modify or reject the advisory triage before signing.", "ai_review_required"
        )
    now = utcnow()
    c.status, c.signed_at = "signed", now
    enc.status, enc.completed_at = "completed", now
    queue_svc.transition(
        db, enc.queue_entry, "completed", actor_id=p.user.id, event_type="completed", expected_version=None
    )
    if enc.appointment_id is not None:
        appt = db.get(Appointment, enc.appointment_id)
        appt.status = "completed"
    db.add(
        Notification(
            patient_id=enc.patient_id,
            kind="prescription_ready",
            title="Your visit summary is ready",
            body=f"{p.user.full_name} has signed your consultation. View it under Visits.",
        )
    )
    audit.record(
        db,
        p,
        "consultation.signed",
        "encounter",
        enc.id,
        detail={"items": len(c.items), "ai_decision": c.ai_decision},
        request=request,
    )
    db.commit()
    db.refresh(enc)
    return ser.encounter(enc)
