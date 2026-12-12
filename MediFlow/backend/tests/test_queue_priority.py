from datetime import timedelta

from app.models import QueueEntry
from app.services import queue as q
from app.timeutil import utcnow


def _entry(i, band, minutes, emergency=False):
    now = utcnow()
    return QueueEntry(
        id=i,
        encounter_id=i,
        hospital_id=1,
        department_id=1,
        token=f"T-{i}",
        status="waiting_doctor",
        priority_band=band,
        emergency=emergency,
        emergency_at=now - timedelta(minutes=1) if emergency else None,
        checked_in_at=now - timedelta(minutes=minutes),
        version=1,
    )


def test_emergency_outranks_long_waiting_high_priority():
    entries = [_entry(1, "high", 300), _entry(2, "low", 1, emergency=True)]
    ranks = q.compute_ranks(entries)
    assert ranks[2] == 1 and ranks[1] == 2


def test_waiting_time_prevents_starvation_of_low_priority():
    # low (+5) waiting 150 min (+30) = 35 beats a just-arrived high (+30)
    entries = [_entry(1, "high", 0), _entry(2, "low", 150)]
    assert q.compute_ranks(entries)[2] == 1


def test_higher_severity_wins_at_equal_wait():
    entries = [_entry(1, "low", 10), _entry(2, "medium", 10)]
    assert q.compute_ranks(entries)[2] == 1


def test_priority_reason_explains_points():
    reason = q.priority_reason(_entry(1, "medium", 25), utcnow())
    assert "+20" in reason and "+5" in reason
