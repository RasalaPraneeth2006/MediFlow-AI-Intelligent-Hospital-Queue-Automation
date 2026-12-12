"""Tenant-scoped loaders: records from another hospital look like 404, never 403, to avoid leaking existence."""

from sqlalchemy.orm import Session

from app.errors import not_found
from app.models import Department, Encounter, QueueEntry, User


def encounter_in_hospital(db: Session, encounter_id: int, hospital_id: int) -> Encounter:
    e = db.get(Encounter, encounter_id)
    if e is None or e.hospital_id != hospital_id:
        raise not_found("Encounter")
    return e


def queue_entry_in_hospital(db: Session, entry_id: int, hospital_id: int) -> QueueEntry:
    q = db.get(QueueEntry, entry_id)
    if q is None or q.hospital_id != hospital_id:
        raise not_found("Queue entry")
    return q


def department_in_hospital(db: Session, department_id: int, hospital_id: int, *, active: bool = True) -> Department:
    d = db.get(Department, department_id)
    if d is None or d.hospital_id != hospital_id or (active and not d.is_active):
        raise not_found("Department")
    return d


def doctor_in_hospital(db: Session, doctor_id: int, hospital_id: int) -> User:
    u = db.get(User, doctor_id)
    if u is None or u.role != "doctor" or u.hospital_id != hospital_id or not u.is_active or u.removed_at:
        raise not_found("Doctor")
    return u
