"""OPD queue: deterministic priority with an emergency bypass, OCC-protected transitions,
and an immutable event log."""

import re
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.errors import bad_request, conflict
from app.models import Department, Encounter, QueueEntry, QueueEvent
from app.timeutil import local_day_bounds_utc, local_today, utcnow

WAITING = ("waiting_triage", "waiting_doctor")
ACTIVE = ("waiting_triage", "waiting_doctor", "called", "in_consultation")
SEVERITY_POINTS = {"high": 30, "medium": 20, "review": 15, "low": 5, "untriaged": 0}
AGING_MINUTES_PER_POINT = 5

TRANSITIONS = {
    "waiting_triage": {"waiting_doctor", "in_consultation", "cancelled"},  # direct start: emergencies only
    "waiting_doctor": {"waiting_doctor", "called", "in_consultation", "cancelled"},
    "called": {"in_consultation", "waiting_doctor", "cancelled"},
    "in_consultation": {"completed"},
    "completed": set(),
    "cancelled": set(),
}


def wait_minutes(entry: QueueEntry, now: datetime | None = None) -> int:
    now = now or utcnow()
    return max(0, int((now - entry.checked_in_at).total_seconds() // 60))


def priority_points(entry: QueueEntry, now: datetime | None = None) -> int:
    return SEVERITY_POINTS.get(entry.priority_band, 0) + wait_minutes(entry, now) // AGING_MINUTES_PER_POINT


def sort_key(entry: QueueEntry, now: datetime):
    if entry.emergency:
        # Emergencies always sort first, oldest escalation first; score is irrelevant.
        return (0, entry.emergency_at or entry.checked_in_at, 0, entry.checked_in_at)
    return (1, datetime.min, -priority_points(entry, now), entry.checked_in_at)


def priority_reason(entry: QueueEntry, now: datetime) -> str:
    if entry.status not in WAITING:
        return {
            "called": "Called by doctor",
            "in_consultation": "In consultation",
            "completed": "Visit completed",
            "cancelled": "Cancelled",
        }[entry.status]
    if entry.emergency:
        return "Emergency bypass — always ahead of routine patients"
    w = wait_minutes(entry, now)
    sev = SEVERITY_POINTS.get(entry.priority_band, 0)
    band = "Awaiting triage" if entry.priority_band == "untriaged" else f"{entry.priority_band.capitalize()} priority"
    return f"{band} (+{sev}) and waited {w} min (+{w // AGING_MINUTES_PER_POINT}) = {sev + w // AGING_MINUTES_PER_POINT} pts"


def compute_ranks(entries: list[QueueEntry], now: datetime | None = None) -> dict[int, int]:
    """Rank waiting entries per (department, stage). 1 = next."""
    now = now or utcnow()
    ranks: dict[int, int] = {}
    groups: dict[tuple[int, str], list[QueueEntry]] = {}
    for e in entries:
        if e.status in WAITING:
            groups.setdefault((e.department_id, e.status), []).append(e)
    for group in groups.values():
        for i, e in enumerate(sorted(group, key=lambda x: sort_key(x, now)), start=1):
            ranks[e.id] = i
    return ranks


def ordered(entries: list[QueueEntry], now: datetime | None = None) -> list[QueueEntry]:
    now = now or utcnow()
    stage = {"called": 0, "in_consultation": 1, "waiting_doctor": 2, "waiting_triage": 3}
    return sorted(
        entries,
        key=lambda e: (not e.emergency, stage.get(e.status, 9), sort_key(e, now)),
    )


def active_entries(db: Session, hospital_id: int, department_id: int | None = None) -> list[QueueEntry]:
    q = select(QueueEntry).where(QueueEntry.hospital_id == hospital_id, QueueEntry.status.in_(ACTIVE))
    if department_id is not None:
        q = q.where(QueueEntry.department_id == department_id)
    return list(db.scalars(q))


def _token_prefix(name: str) -> str:
    letters = re.sub(r"[^A-Za-z]", "", name).upper()
    return (letters[:3] or "OPD").ljust(3, "X")


def create_entry(db: Session, encounter: Encounter, department: Department, actor_id: int) -> QueueEntry:
    start, end = local_day_bounds_utc(local_today())
    seq = db.scalar(
        select(func.count(QueueEntry.id)).where(
            QueueEntry.hospital_id == encounter.hospital_id,
            QueueEntry.department_id == department.id,
            QueueEntry.checked_in_at >= start,
            QueueEntry.checked_in_at < end,
        )
    )
    entry = QueueEntry(
        encounter=encounter,
        hospital_id=encounter.hospital_id,
        department_id=department.id,
        doctor_id=encounter.doctor_id,
        token=f"{_token_prefix(department.name)}-{(seq or 0) + 1:03d}",
        status="waiting_triage",
        priority_band="untriaged",
        checked_in_at=utcnow(),
    )
    db.add(entry)
    db.flush()
    db.add(
        QueueEvent(
            queue_entry_id=entry.id,
            hospital_id=entry.hospital_id,
            event_type="checked_in",
            to_status="waiting_triage",
            actor_id=actor_id,
        )
    )
    return entry


def check_version(entry: QueueEntry, expected_version: int | None) -> None:
    if expected_version is not None and entry.version != expected_version:
        raise conflict(
            f"Queue entry {entry.token} was updated by someone else (now version {entry.version}). Reload and retry.",
            "stale_version",
        )


def transition(
    db: Session,
    entry: QueueEntry,
    to_status: str,
    *,
    actor_id: int | None,
    event_type: str,
    expected_version: int | None,
    reason: str | None = None,
) -> QueueEntry:
    check_version(entry, expected_version)
    if to_status not in TRANSITIONS[entry.status]:
        raise bad_request(f"Cannot move queue entry from {entry.status} to {to_status}.", "invalid_transition")
    db.add(
        QueueEvent(
            queue_entry_id=entry.id,
            hospital_id=entry.hospital_id,
            event_type=event_type,
            from_status=entry.status,
            to_status=to_status,
            actor_id=actor_id,
            reason=reason,
        )
    )
    entry.status = to_status
    db.flush()  # version_id_col bumps here; concurrent writers get StaleDataError → 409
    return entry


def mark_emergency(
    db: Session, entry: QueueEntry, *, actor_id: int | None, reason: str, expected_version: int | None
) -> None:
    check_version(entry, expected_version)
    if entry.status in ("completed", "cancelled"):
        raise bad_request("Cannot escalate a closed queue entry.", "invalid_transition")
    if not entry.emergency:
        entry.emergency = True
        entry.emergency_at = utcnow()
    entry.priority_band = "emergency"
    db.add(
        QueueEvent(
            queue_entry_id=entry.id,
            hospital_id=entry.hospital_id,
            event_type="escalated",
            from_status=entry.status,
            to_status=entry.status,
            actor_id=actor_id,
            reason=reason[:300],
        )
    )
    db.flush()
