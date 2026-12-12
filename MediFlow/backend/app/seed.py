"""Synthetic demo data. Every hospital, clinician and patient here is fictional.

Usage:  python -m app.seed           # seed an empty, migrated database
        python -m app.seed --reset   # drop everything, migrate, seed
"""

import sys
from datetime import date, timedelta
from pathlib import Path

from alembic.config import Config
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from alembic import command
from app.db import Base, SessionLocal, engine
from app.models import (
    Appointment,
    Consultation,
    Department,
    Encounter,
    Hospital,
    Notification,
    Patient,
    PatientHospitalLink,
    Plan,
    PrescriptionItem,
    SupportTicket,
    TriageAssessment,
    User,
)
from app.security import hash_password
from app.services import queue as queue_svc
from app.services import triage
from app.timeutil import local_today, utcnow

DEMO_PASSWORD = "Demo@1234"


def _plans() -> list[Plan]:
    return [
        Plan(
            code="STARTER",
            name="Starter",
            monthly_price_inr=0,
            max_doctors=3,
            features=["OPD queue", "Nurse triage advisory", "Patient portal"],
        ),
        Plan(
            code="STANDARD",
            name="Standard",
            monthly_price_inr=4999,
            max_doctors=10,
            features=["Everything in Starter", "Department analytics", "Welfare desk"],
        ),
        Plan(
            code="PREMIUM",
            name="Premium",
            monthly_price_inr=14999,
            max_doctors=50,
            features=["Everything in Standard", "Multi-department scale", "Priority support"],
        ),
    ]


HOSPITALS = [
    {
        "key": "sunrise",
        "name": "Sunrise Multispeciality Hospital (Demo)",
        "city": "Hyderabad",
        "state": "Telangana",
        "address": "Plot 12, Demo Road, Madhapur",
        "phone": "040-0000-0101",
        "status": "verified",
        "plan": "STANDARD",
        "departments": ["General Medicine", "Cardiology", "Paediatrics", "Orthopaedics", "Dermatology"],
    },
    {
        "key": "lakeview",
        "name": "Lakeview Community Hospital (Demo)",
        "city": "Pune",
        "state": "Maharashtra",
        "address": "44 Sample Lane, Kothrud",
        "phone": "020-0000-0202",
        "status": "verified",
        "plan": "STARTER",
        "departments": ["General Medicine", "ENT", "Gynaecology"],
    },
    {
        "key": "greenfield",
        "name": "Greenfield Care Clinic (Demo)",
        "city": "Delhi",
        "state": "Delhi",
        "address": "7 Placeholder Marg, Dwarka",
        "phone": "011-0000-0303",
        "status": "verified",
        "plan": "STARTER",
        "departments": ["General Medicine", "Ophthalmology"],
    },
    {
        "key": "riverside",
        "name": "Riverside Health Centre (Demo)",
        "city": "Bengaluru",
        "state": "Karnataka",
        "address": "9 Example Street, Indiranagar",
        "phone": "080-0000-0404",
        "status": "pending",
        "plan": None,
        "departments": ["General Medicine"],
    },
]

# (username, full name, role, hospital key, department, doctor profile)
STAFF = [
    ("sunrise.admin", "Kavya Reddy", "hospital_admin", "sunrise", None, None),
    ("sunrise.reception", "Imran Shaikh", "receptionist", "sunrise", None, None),
    ("sunrise.nurse", "Sister Lakshmi Nair", "nurse", "sunrise", None, None),
    (
        "dr.mehta",
        "Dr. Arjun Mehta",
        "doctor",
        "sunrise",
        "General Medicine",
        ("Internal Medicine", "MBBS, MD (Medicine)", 12, ["English", "Hindi", "Telugu"], 500),
    ),
    (
        "dr.rao",
        "Dr. Priya Rao",
        "doctor",
        "sunrise",
        "Cardiology",
        ("Cardiology", "MBBS, MD, DM (Cardiology)", 15, ["English", "Telugu"], 900),
    ),
    (
        "dr.iyer",
        "Dr. Meera Iyer",
        "doctor",
        "sunrise",
        "Paediatrics",
        ("Paediatrics", "MBBS, DCH", 8, ["English", "Tamil", "Hindi"], 600),
    ),
    (
        "dr.khan",
        "Dr. Faisal Khan",
        "doctor",
        "sunrise",
        "Orthopaedics",
        ("Orthopaedics", "MBBS, MS (Ortho)", 10, ["English", "Hindi", "Urdu"], 700),
    ),
    ("lakeview.admin", "Rohan Kulkarni", "hospital_admin", "lakeview", None, None),
    ("lakeview.reception", "Sneha Joshi", "receptionist", "lakeview", None, None),
    ("lakeview.nurse", "Sister Anita Pawar", "nurse", "lakeview", None, None),
    (
        "dr.patil",
        "Dr. Vikram Patil",
        "doctor",
        "lakeview",
        "General Medicine",
        ("Family Medicine", "MBBS, DNB (Family Medicine)", 9, ["English", "Marathi", "Hindi"], 400),
    ),
    (
        "dr.deshmukh",
        "Dr. Neha Deshmukh",
        "doctor",
        "lakeview",
        "ENT",
        ("ENT", "MBBS, MS (ENT)", 7, ["English", "Marathi"], 600),
    ),
    ("greenfield.admin", "Aman Gupta", "hospital_admin", "greenfield", None, None),
    (
        "dr.sharma",
        "Dr. Ritu Sharma",
        "doctor",
        "greenfield",
        "General Medicine",
        ("General Practice", "MBBS", 6, ["English", "Hindi", "Punjabi"], 300),
    ),
]

PATIENTS = [
    ("9876500001", "Asha Verma", "1988-04-12", "female", "Kondapur, Hyderabad"),
    ("9876500002", "Ravi Kumar", "1956-09-30", "male", "Kukatpally, Hyderabad"),
    ("9876500003", "Fatima Begum", "1972-01-05", "female", "Tolichowki, Hyderabad"),
    ("9876500004", "Suresh Naidu", "1949-11-21", "male", "Ameerpet, Hyderabad"),
    ("9876500005", "Ananya Das", "2016-06-18", "female", "Gachibowli, Hyderabad"),
    ("9876500006", "Mohammed Irfan", "1995-03-02", "male", "Mehdipatnam, Hyderabad"),
]


def _migrate() -> None:
    cfg = Config(str(Path(__file__).resolve().parent.parent / "alembic.ini"))
    command.upgrade(cfg, "head")


def reset() -> None:
    Base.metadata.drop_all(engine)
    with engine.begin() as conn:
        conn.execute(text("DROP TABLE IF EXISTS alembic_version"))
    _migrate()


def _vitals(rr, spo2, o2, sbp, hr, temp, avpu="A") -> dict:
    return {
        "resp_rate": rr,
        "spo2": spo2,
        "on_oxygen": o2,
        "systolic_bp": sbp,
        "heart_rate": hr,
        "temperature": temp,
        "consciousness": avpu,
    }


def seed(db: Session) -> None:
    if db.scalar(select(Hospital.id).limit(1)) is not None:
        print("Database already has data; use --reset to start over.")
        return

    db.add_all(_plans())
    db.flush()
    hospitals: dict[str, Hospital] = {}
    depts: dict[tuple[str, str], Department] = {}
    for h in HOSPITALS:
        hosp = Hospital(
            name=h["name"],
            city=h["city"],
            state=h["state"],
            address=h["address"],
            phone=h["phone"],
            status=h["status"],
            plan_code=h["plan"],
            is_demo=True,
            status_changed_at=utcnow() if h["status"] == "verified" else None,
        )
        db.add(hosp)
        db.flush()
        hospitals[h["key"]] = hosp
        for name in h["departments"]:
            d = Department(hospital_id=hosp.id, name=name)
            db.add(d)
            db.flush()
            depts[(h["key"], name)] = d

    pw = hash_password(DEMO_PASSWORD)
    users: dict[str, User] = {
        "platform.admin": User(
            username="platform.admin",
            full_name="Platform Operations (Demo)",
            role="platform_admin",
            password_hash=pw,
            languages=[],
            features={},
        )
    }
    for username, name, role, hkey, dept, prof in STAFF:
        u = User(
            username=username,
            full_name=name,
            role=role,
            password_hash=pw,
            hospital_id=hospitals[hkey].id,
            department_id=depts[(hkey, dept)].id if dept else None,
            languages=[],
            features={},
        )
        if prof:
            u.specialty, u.qualifications, u.experience_years, u.languages, u.consultation_fee = prof
            u.features = {"ai_triage_assist": True}
        users[username] = u
    db.add_all(users.values())
    db.flush()

    sunrise = hospitals["sunrise"]
    patients = []
    for phone, name, dob, sex, addr in PATIENTS:
        pt = Patient(phone=phone, full_name=name, dob=date.fromisoformat(dob), sex=sex, address=addr, is_demo=True)
        db.add(pt)
        db.flush()
        db.add(PatientHospitalLink(patient_id=pt.id, hospital_id=sunrise.id))
        patients.append(pt)

    now = utcnow()
    today = local_today()
    gm = depts[("sunrise", "General Medicine")]
    cardio = depts[("sunrise", "Cardiology")]
    reception, nurse = users["sunrise.reception"], users["sunrise.nurse"]
    mehta, rao = users["dr.mehta"], users["dr.rao"]

    # --- A completed visit from last month for Asha (history + portal prescription) ---
    past = Encounter(
        patient_id=patients[0].id,
        hospital_id=sunrise.id,
        department_id=gm.id,
        doctor_id=mehta.id,
        chief_complaint="Fever and body ache",
        status="completed",
        consent_treatment=True,
        consent_data_processing=True,
        consent_by_id=reception.id,
        consent_at=now - timedelta(days=30),
        created_at=now - timedelta(days=30),
        completed_at=now - timedelta(days=30, minutes=-40),
    )
    db.add(past)
    db.flush()
    v = _vitals(18, 97, False, 118, 96, 38.4)
    db.add(
        TriageAssessment(
            encounter_id=past.id,
            vitals=v,
            symptoms=["high_fever", "body_ache"],
            result=triage.evaluate(v, ["high_fever", "body_ache"]),
            recorded_by_id=nurse.id,
            recorded_at=now - timedelta(days=30),
        )
    )
    pe = queue_svc.create_entry(db, past, gm, reception.id)
    pe.checked_in_at, pe.status, pe.priority_band, pe.doctor_id = now - timedelta(days=30), "completed", "low", mehta.id
    c = Consultation(
        encounter_id=past.id,
        doctor_id=mehta.id,
        ai_decision="accepted",
        ai_reviewed_at=now - timedelta(days=30),
        diagnosis="Acute viral fever (demo record)",
        notes="Synthetic demo note. No focal signs.",
        advice="Oral fluids, rest. Return if fever > 3 days.",
        status="signed",
        signed_at=now - timedelta(days=30),
        created_at=now - timedelta(days=30),
    )
    c.items = [
        PrescriptionItem(
            position=0,
            drug="Paracetamol 500 mg",
            dose="1 tablet",
            frequency="Every 6 hours if fever",
            duration="3 days",
            instructions="After food. Max 4 tablets/day.",
        ),
        PrescriptionItem(
            position=1,
            drug="ORS sachet",
            dose="1 sachet in 1 L water",
            frequency="Sip through the day",
            duration="3 days",
            instructions=None,
        ),
    ]
    db.add(c)

    # --- Today's live queue at Sunrise ---
    def check_in(pt: Patient, dept: Department, minutes_ago: int, complaint: str, doctor: User | None = None):
        enc = Encounter(
            patient_id=pt.id,
            hospital_id=sunrise.id,
            department_id=dept.id,
            doctor_id=doctor.id if doctor else None,
            chief_complaint=complaint,
            consent_treatment=True,
            consent_data_processing=True,
            consent_by_id=reception.id,
            consent_at=now - timedelta(minutes=minutes_ago),
            created_at=now - timedelta(minutes=minutes_ago),
        )
        db.add(enc)
        db.flush()
        entry = queue_svc.create_entry(db, enc, dept, reception.id)
        entry.checked_in_at = now - timedelta(minutes=minutes_ago)
        return enc, entry

    def do_triage(enc: Encounter, entry, vitals: dict, symptoms: list[str]):
        result = triage.evaluate(vitals, symptoms)
        db.add(
            TriageAssessment(
                encounter_id=enc.id, vitals=vitals, symptoms=symptoms, result=result, recorded_by_id=nurse.id
            )
        )
        entry.priority_band = result["suggested_priority"]
        queue_svc.transition(
            db, entry, "waiting_doctor", actor_id=nurse.id, event_type="triaged", expected_version=None
        )
        if result["emergency"]:
            queue_svc.mark_emergency(
                db,
                entry,
                actor_id=None,
                expected_version=None,
                reason="Red flag rule: " + "; ".join(f["label"] for f in result["red_flags"]),
            )
        enc.status = "triaged"

    e1, q1 = check_in(patients[1], gm, 48, "Cough and mild breathlessness for 4 days")
    do_triage(e1, q1, _vitals(22, 94, False, 132, 102, 38.2), ["cough", "breathlessness"])
    e2, q2 = check_in(patients[2], gm, 35, "Headache and dizziness")
    do_triage(e2, q2, _vitals(16, 98, False, 124, 78, 36.8), ["headache", "dizziness"])
    e3, q3 = check_in(patients[3], cardio, 20, "Chest discomfort since morning", rao)
    do_triage(e3, q3, _vitals(20, 95, False, 146, 104, 36.9), ["chest_pain", "sweating"])
    check_in(patients[5], gm, 12, "Skin rash and itching")
    check_in(patients[4], depts[("sunrise", "Paediatrics")], 6, "Fever since last night")

    # Upcoming simulated appointments.
    db.add_all(
        [
            Appointment(
                patient_id=patients[0].id,
                hospital_id=sunrise.id,
                department_id=gm.id,
                doctor_id=mehta.id,
                slot_date=today,
                reason="Follow-up after fever",
            ),
            Appointment(
                patient_id=patients[5].id,
                hospital_id=sunrise.id,
                department_id=cardio.id,
                doctor_id=rao.id,
                slot_date=today + timedelta(days=2),
                reason="BP review",
            ),
        ]
    )
    db.add(
        Notification(
            patient_id=patients[0].id,
            kind="prescription_ready",
            title="Your visit summary is ready",
            body="Dr. Arjun Mehta signed your consultation. View it under Visits.",
            created_at=now - timedelta(days=30),
        )
    )
    db.add(
        SupportTicket(
            hospital_id=sunrise.id,
            subject="Add Neurology department to our plan?",
            body="We plan to start a Neurology OPD next month. Does the Standard plan cover it?",
            created_by_id=users["sunrise.admin"].id,
        )
    )
    db.commit()
    print(f"Seeded demo data. Staff password for every account: {DEMO_PASSWORD}")


def main() -> None:
    if "--reset" in sys.argv:
        reset()
    else:
        _migrate()
    with SessionLocal() as db:
        seed(db)


if __name__ == "__main__":
    main()
