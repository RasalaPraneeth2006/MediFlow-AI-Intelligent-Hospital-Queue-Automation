"""Authentication, role boundaries and tenant isolation."""

API = "/api/v1"


def test_staff_login_rejects_bad_password_with_generic_message(client):
    r = client.post(f"{API}/auth/staff/login", json={"username": "dr.mehta", "password": "nope"})
    assert r.status_code == 401 and r.json()["error"]["message"] == "Invalid username or password."
    r = client.post(f"{API}/auth/staff/login", json={"username": "ghost", "password": "nope"})
    assert r.status_code == 401 and r.json()["error"]["message"] == "Invalid username or password."


def test_staff_login_rate_limited(client):
    for _ in range(10):
        client.post(f"{API}/auth/staff/login", json={"username": "dr.mehta", "password": "wrong"})
    r = client.post(f"{API}/auth/staff/login", json={"username": "dr.mehta", "password": "Demo@1234"})
    assert r.status_code == 429


def test_otp_new_patient_needs_name_then_succeeds(client):
    otp = client.post(f"{API}/auth/patient/otp/request", json={"phone": "9000000001"}).json()["demo_otp"]
    r = client.post(f"{API}/auth/patient/otp/verify", json={"phone": "9000000001", "otp": otp})
    assert r.status_code == 400 and r.json()["error"]["code"] == "name_required"
    r = client.post(f"{API}/auth/patient/otp/verify", json={"phone": "9000000001", "otp": otp, "full_name": "Nisha"})
    assert r.status_code == 200 and r.json()["is_new"] is True
    # OTP is single-use.
    r = client.post(f"{API}/auth/patient/otp/verify", json={"phone": "9000000001", "otp": otp})
    assert r.status_code == 400


def test_otp_locks_after_five_wrong_attempts(client):
    otp = client.post(f"{API}/auth/patient/otp/request", json={"phone": "9876500001"}).json()["demo_otp"]
    wrong = "000000" if otp != "000000" else "111111"
    for _ in range(5):
        client.post(f"{API}/auth/patient/otp/verify", json={"phone": "9876500001", "otp": wrong})
    r = client.post(f"{API}/auth/patient/otp/verify", json={"phone": "9876500001", "otp": otp})
    assert r.status_code == 400 and r.json()["error"]["code"] == "otp_expired"


def test_otp_request_rate_limited(client):
    for _ in range(3):
        assert client.post(f"{API}/auth/patient/otp/request", json={"phone": "9000000002"}).status_code == 200
    assert client.post(f"{API}/auth/patient/otp/request", json={"phone": "9000000002"}).status_code == 429


def test_invalid_phone_rejected(client):
    r = client.post(f"{API}/auth/patient/otp/request", json={"phone": "12345"})
    assert r.status_code == 422 and r.json()["error"]["code"] == "validation_error"


def test_unauthenticated_requests_rejected(client):
    r = client.get(f"{API}/queue")
    assert r.status_code == 401 and "request_id" in r.json()["error"]


def test_role_boundaries(client, login):
    rec, nurse, doc = login("sunrise.reception"), login("sunrise.nurse"), login("dr.mehta")
    platform = login("platform.admin")
    enc_id = client.get(f"{API}/reception/encounters", headers=rec).json()[0]["id"]
    # Receptionist cannot triage; nurse cannot sign or prescribe; platform admin has no clinical access.
    assert (
        client.post(
            f"{API}/nurse/encounters/{enc_id}/triage", headers=rec, json={"vitals": {}, "symptoms": [], "version": 1}
        ).status_code
        == 403
    )
    assert client.post(f"{API}/doctor/encounters/{enc_id}/sign", headers=nurse, json={}).status_code == 403
    assert (
        client.put(f"{API}/doctor/encounters/{enc_id}/consultation", headers=nurse, json={"items": []}).status_code
        == 403
    )
    assert client.get(f"{API}/queue", headers=platform).status_code == 403
    assert client.get(f"{API}/doctor/encounters/{enc_id}", headers=platform).status_code == 403
    # Doctor cannot administer staff; hospital admin cannot reach platform routes.
    assert client.get(f"{API}/hospital-admin/staff", headers=doc).status_code == 403
    assert client.get(f"{API}/platform/hospitals", headers=login("sunrise.admin")).status_code == 403


def test_tenant_isolation(client, login):
    sunrise_rec = login("sunrise.reception")
    enc = client.get(f"{API}/reception/encounters", headers=sunrise_rec).json()[0]
    lake_admin, lake_nurse = login("lakeview.admin"), login("lakeview.nurse")
    # Another hospital's encounter / queue entry look like 404, and its queue is invisible.
    assert client.get(f"{API}/nurse/encounters/{enc['id']}", headers=lake_nurse).status_code == 404
    assert client.get(f"{API}/queue/{enc['queue']['id']}/events", headers=lake_admin).status_code == 404
    assert client.get(f"{API}/queue", headers=lake_admin).json() == []
    # Patients are only searchable once linked to the hospital (exact phone match excepted).
    assert client.get(f"{API}/reception/patients", params={"q": "Asha"}, headers=lake_admin).json() == []
    assert len(client.get(f"{API}/reception/patients", params={"q": "9876500001"}, headers=lake_admin).json()) == 1
    # Cannot check in an unlinked patient.
    lake_dept = client.get(f"{API}/reception/departments", headers=lake_admin).json()[0]
    r = client.post(
        f"{API}/reception/encounters",
        headers=lake_admin,
        json={
            "patient_id": enc["patient"]["id"],
            "department_id": lake_dept["id"],
            "consent": {"treatment": True, "data_processing": True},
        },
    )
    assert r.status_code == 404
    # Cannot manage another hospital's staff.
    sunrise_staff = client.get(f"{API}/hospital-admin/staff", headers=login("sunrise.admin")).json()
    nurse_id = next(u["id"] for u in sunrise_staff if u["role"] == "nurse")
    assert (
        client.patch(
            f"{API}/hospital-admin/staff/{nurse_id}", headers=lake_admin, json={"is_active": False}
        ).status_code
        == 404
    )


def test_patient_sees_only_own_data(client, patient_login):
    asha = patient_login("9876500001")
    other = patient_login("9876500002")
    asha_visits = client.get(f"{API}/patient/visits", headers=asha).json()
    other_visits = client.get(f"{API}/patient/visits", headers=other).json()
    assert {v["id"] for v in asha_visits}.isdisjoint({v["id"] for v in other_visits})
    note = client.get(f"{API}/patient/notifications", headers=asha).json()[0]
    assert client.post(f"{API}/patient/notifications/{note['id']}/read", headers=other).status_code == 404
    # Patients cannot use staff routes.
    assert client.get(f"{API}/queue", headers=asha).status_code == 403


def test_draft_consultation_hidden_from_patient(client, login, patient_login):
    doc = login("dr.mehta")
    entry = next(e for e in client.get(f"{API}/doctor/queue", headers=doc).json() if e["status"] == "waiting_doctor")
    client.post(
        f"{API}/doctor/encounters/{entry['encounter_id']}/start", headers=doc, json={"version": entry["version"]}
    )
    client.put(
        f"{API}/doctor/encounters/{entry['encounter_id']}/consultation",
        headers=doc,
        json={"diagnosis": "draft dx", "items": []},
    )
    pt_phone = client.get(f"{API}/doctor/encounters/{entry['encounter_id']}", headers=doc).json()["patient"]["phone"]
    visits = client.get(f"{API}/patient/visits", headers=patient_login(pt_phone)).json()
    assert all(v["prescription"] is None for v in visits if v["id"] == entry["encounter_id"])


def test_other_doctor_cannot_edit_consultation(client, login):
    mehta = login("dr.mehta")
    entry = next(e for e in client.get(f"{API}/doctor/queue", headers=mehta).json() if e["status"] == "waiting_doctor")
    client.post(
        f"{API}/doctor/encounters/{entry['encounter_id']}/start", headers=mehta, json={"version": entry["version"]}
    )
    rao = login("dr.rao")
    r = client.put(
        f"{API}/doctor/encounters/{entry['encounter_id']}/consultation",
        headers=rao,
        json={"diagnosis": "x", "items": []},
    )
    assert r.status_code == 403


def test_deactivated_staff_token_stops_working(client, login):
    nurse = login("sunrise.nurse")
    admin = login("sunrise.admin")
    nurse_id = next(
        u["id"] for u in client.get(f"{API}/hospital-admin/staff", headers=admin).json() if u["role"] == "nurse"
    )
    client.patch(f"{API}/hospital-admin/staff/{nurse_id}", headers=admin, json={"is_active": False})
    assert client.get(f"{API}/nurse/worklist", headers=nurse).status_code == 401
