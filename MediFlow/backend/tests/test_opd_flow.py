"""End-to-end OPD journey through the API, as each role would drive it."""

from app.timeutil import local_today

API = "/api/v1"


def test_full_opd_journey(client, login, patient_login):
    # Patient signs up via OTP and books (simulated).
    pt = patient_login("9123456780", "Test Patient")
    hospitals = client.get(f"{API}/public/hospitals").json()
    sunrise = next(h for h in hospitals if h["name"].startswith("Sunrise"))
    gm = next(d for d in sunrise["departments"] if d["name"] == "General Medicine")
    r = client.post(
        f"{API}/patient/appointments",
        headers=pt,
        json={
            "hospital_id": sunrise["id"],
            "department_id": gm["id"],
            "slot_date": local_today().isoformat(),
            "reason": "Fever",
        },
    )
    assert r.status_code == 201 and r.json()["simulated"] is True
    appt = r.json()

    # Reception finds the patient (linked by booking), checks in with consent.
    rec = login("sunrise.reception")
    found = client.get(f"{API}/reception/patients", params={"q": "Test Patient"}, headers=rec).json()
    assert [p["phone"] for p in found] == ["9123456780"]
    r = client.post(
        f"{API}/reception/encounters",
        headers=rec,
        json={
            "patient_id": found[0]["id"],
            "department_id": gm["id"],
            "appointment_id": appt["id"],
            "consent": {"treatment": True, "data_processing": False},
        },
    )
    assert r.status_code == 400 and r.json()["error"]["code"] == "consent_required"
    r = client.post(
        f"{API}/reception/encounters",
        headers={**rec, "Idempotency-Key": "chk-1"},
        json={
            "patient_id": found[0]["id"],
            "department_id": gm["id"],
            "appointment_id": appt["id"],
            "consent": {"treatment": True, "data_processing": True},
        },
    )
    assert r.status_code == 201, r.text
    enc = r.json()
    assert enc["queue"]["status"] == "waiting_triage" and enc["queue"]["token"].startswith("GEN-")
    # Retrying with the same key returns the same encounter (no duplicate).
    again = client.post(
        f"{API}/reception/encounters",
        headers={**rec, "Idempotency-Key": "chk-1"},
        json={
            "patient_id": found[0]["id"],
            "department_id": gm["id"],
            "appointment_id": appt["id"],
            "consent": {"treatment": True, "data_processing": True},
        },
    )
    assert again.json()["id"] == enc["id"]

    # Nurse records intake; stale version is rejected.
    nurse = login("sunrise.nurse")
    vitals = {
        "resp_rate": 18,
        "spo2": 97,
        "on_oxygen": False,
        "systolic_bp": 122,
        "heart_rate": 95,
        "temperature": 38.3,
        "consciousness": "A",
    }
    r = client.post(
        f"{API}/nurse/encounters/{enc['id']}/triage",
        headers=nurse,
        json={"vitals": vitals, "symptoms": ["high_fever"], "version": 999},
    )
    assert r.status_code == 409
    r = client.post(
        f"{API}/nurse/encounters/{enc['id']}/triage",
        headers=nurse,
        json={"vitals": vitals, "symptoms": ["high_fever"], "version": enc["queue"]["version"]},
    )
    assert r.status_code == 200, r.text
    enc = r.json()
    assert enc["triage"]["status"] == "scored" and enc["queue"]["status"] == "waiting_doctor"

    # Doctor calls, starts, and cannot sign without diagnosis or AI review.
    doc = login("dr.mehta")
    queue = client.get(f"{API}/doctor/queue", headers=doc).json()
    entry = next(e for e in queue if e["encounter_id"] == enc["id"])
    r = client.post(f"{API}/doctor/queue/{entry['id']}/call", headers=doc, json={"version": entry["version"]})
    assert r.status_code == 200 and r.json()["status"] == "called"
    r = client.post(f"{API}/doctor/encounters/{enc['id']}/start", headers=doc, json={"version": r.json()["version"]})
    assert r.status_code == 200 and r.json()["status"] == "in_consultation"

    r = client.post(f"{API}/doctor/encounters/{enc['id']}/sign", headers=doc, json={})
    assert r.json()["error"]["code"] == "diagnosis_required"
    r = client.put(
        f"{API}/doctor/encounters/{enc['id']}/consultation",
        headers=doc,
        json={
            "diagnosis": "Viral fever",
            "notes": "Demo",
            "items": [{"drug": "Paracetamol 500 mg", "dose": "1 tab", "frequency": "TDS", "duration": "3 days"}],
        },
    )
    assert r.status_code == 200
    r = client.post(f"{API}/doctor/encounters/{enc['id']}/sign", headers=doc, json={})
    assert r.json()["error"]["code"] == "ai_review_required"
    r = client.post(f"{API}/doctor/encounters/{enc['id']}/ai-review", headers=doc, json={"decision": "modified"})
    assert r.json()["error"]["code"] == "note_required"
    r = client.post(
        f"{API}/doctor/encounters/{enc['id']}/ai-review",
        headers=doc,
        json={"decision": "modified", "note": "Clinically low risk"},
    )
    assert r.status_code == 200
    r = client.post(f"{API}/doctor/encounters/{enc['id']}/sign", headers=doc, json={})
    assert r.status_code == 200, r.text
    signed = r.json()
    assert signed["status"] == "completed" and signed["consultation"]["status"] == "signed"

    # Signed record is immutable.
    r = client.put(
        f"{API}/doctor/encounters/{enc['id']}/consultation", headers=doc, json={"diagnosis": "x", "items": []}
    )
    assert r.status_code == 409

    # Patient sees the signed prescription and notifications; appointment completed.
    visits = client.get(f"{API}/patient/visits", headers=pt).json()
    assert visits[0]["prescription"]["items"][0]["drug"] == "Paracetamol 500 mg"
    kinds = {n["kind"] for n in client.get(f"{API}/patient/notifications", headers=pt).json()}
    assert {"appointment_booked", "checked_in", "called", "prescription_ready"} <= kinds
    assert client.get(f"{API}/patient/appointments", headers=pt).json()[0]["status"] == "completed"

    # Queue history is complete and audited.
    admin = login("sunrise.admin")
    events = client.get(f"{API}/queue/{entry['id']}/events", headers=admin).json()
    assert [e["event_type"] for e in events] == ["checked_in", "triaged", "called", "consultation_started", "completed"]
    actions = {a["action"] for a in client.get(f"{API}/hospital-admin/audit", headers=admin).json()}
    assert {"encounter.created", "triage.recorded", "ai_suggestion.reviewed", "consultation.signed"} <= actions


def test_red_flag_triage_puts_patient_first(client, login):
    nurse = login("sunrise.nurse")
    worklist = client.get(f"{API}/nurse/worklist", headers=nurse).json()
    waiting = next(
        e for e in worklist if e["status"] == "waiting_triage" and e["department_name"] == "General Medicine"
    )
    vitals = {
        "resp_rate": 18,
        "spo2": 97,
        "on_oxygen": False,
        "systolic_bp": 130,
        "heart_rate": 88,
        "temperature": 36.9,
        "consciousness": "A",
    }
    r = client.post(
        f"{API}/nurse/encounters/{waiting['encounter_id']}/triage",
        headers=nurse,
        json={"vitals": vitals, "symptoms": ["arm_weakness"], "version": waiting["version"]},
    )
    assert r.status_code == 200
    assert r.json()["triage"]["emergency"] and r.json()["queue"]["emergency"]
    gm_doctor_queue = client.get(f"{API}/queue", headers=nurse, params={"status": "waiting_doctor"}).json()
    gm = [e for e in gm_doctor_queue if e["department_name"] == "General Medicine"]
    assert gm[0]["encounter_id"] == waiting["encounter_id"] and gm[0]["rank"] == 1
    assert "Emergency" in gm[0]["priority_reason"]

    # A later normal reading does not silently de-escalate.
    r = client.post(
        f"{API}/nurse/encounters/{waiting['encounter_id']}/triage",
        headers=nurse,
        json={"vitals": vitals, "symptoms": [], "version": r.json()["queue"]["version"]},
    )
    assert r.json()["queue"]["emergency"] is True


def test_doctor_cannot_start_untriaged_routine_patient(client, login):
    doc = login("dr.mehta")
    rec = login("sunrise.reception")
    enc = next(
        e
        for e in client.get(f"{API}/reception/encounters", headers=rec).json()
        if e["queue"]["status"] == "waiting_triage" and e["department_name"] == "General Medicine"
    )
    r = client.post(
        f"{API}/doctor/encounters/{enc['id']}/start", headers=doc, json={"version": enc["queue"]["version"]}
    )
    assert r.status_code == 400 and r.json()["error"]["code"] == "triage_required"


def test_duplicate_active_checkin_rejected(client, login):
    rec = login("sunrise.reception")
    enc = client.get(f"{API}/reception/encounters", headers=rec).json()[0]
    r = client.post(
        f"{API}/reception/encounters",
        headers=rec,
        json={
            "patient_id": enc["patient"]["id"],
            "department_id": enc["department_id"],
            "consent": {"treatment": True, "data_processing": True},
        },
    )
    assert r.status_code == 409 and r.json()["error"]["code"] == "already_checked_in"
