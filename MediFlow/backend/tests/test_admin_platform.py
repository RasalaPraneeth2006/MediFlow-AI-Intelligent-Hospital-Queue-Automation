API = "/api/v1"


def test_hospital_admin_staff_lifecycle(client, login):
    admin = login("sunrise.admin")
    depts = client.get(f"{API}/hospital-admin/departments", headers=admin).json()
    derm = next(d for d in depts if d["name"] == "Dermatology")
    r = client.post(
        f"{API}/hospital-admin/staff",
        headers=admin,
        json={
            "username": "dr.new",
            "password": "Secret@123",
            "full_name": "Dr. New Doctor",
            "role": "doctor",
            "department_id": derm["id"],
            "specialty": "Dermatology",
            "features": {"ai_triage_assist": False},
        },
    )
    assert r.status_code == 201, r.text
    new = r.json()
    assert (
        client.post(f"{API}/auth/staff/login", json={"username": "dr.new", "password": "Secret@123"}).status_code == 200
    )
    # Admins cannot create other admins.
    r = client.post(
        f"{API}/hospital-admin/staff",
        headers=admin,
        json={"username": "sneaky", "password": "Secret@123", "full_name": "Sneaky", "role": "hospital_admin"},
    )
    assert r.status_code == 422
    # Soft removal keeps the record but blocks sign-in.
    assert client.delete(f"{API}/hospital-admin/staff/{new['id']}", headers=admin).status_code == 204
    assert (
        client.post(f"{API}/auth/staff/login", json={"username": "dr.new", "password": "Secret@123"}).status_code == 401
    )
    assert all(u["id"] != new["id"] for u in client.get(f"{API}/hospital-admin/staff", headers=admin).json())


def test_plan_limits_doctor_count(client, login):
    lake = login("lakeview.admin")  # STARTER: max 3 doctors, has 2
    body = {"password": "Secret@123", "full_name": "Dr. Extra", "role": "doctor"}
    assert (
        client.post(f"{API}/hospital-admin/staff", headers=lake, json={**body, "username": "dr.extra1"}).status_code
        == 201
    )
    r = client.post(f"{API}/hospital-admin/staff", headers=lake, json={**body, "username": "dr.extra2"})
    assert r.status_code == 400 and r.json()["error"]["code"] == "plan_limit"


def test_platform_onboarding_verification_and_suspension(client, login):
    pa = login("platform.admin")
    r = client.post(
        f"{API}/platform/hospitals",
        headers=pa,
        json={"name": "Hilltop Hospital (Demo)", "city": "Mysuru", "state": "Karnataka", "plan_code": "STARTER"},
    )
    assert r.status_code == 201 and r.json()["status"] == "pending"
    hid = r.json()["id"]
    assert all(h["id"] != hid for h in client.get(f"{API}/public/hospitals").json())

    r = client.post(
        f"{API}/platform/hospitals/{hid}/admins",
        headers=pa,
        json={"username": "hilltop.admin", "password": "Secret@123", "full_name": "Hill Admin"},
    )
    assert r.status_code == 201 and r.json()["role"] == "hospital_admin"

    assert (
        client.post(f"{API}/platform/hospitals/{hid}/status", headers=pa, json={"status": "verified"}).status_code
        == 200
    )
    assert any(h["id"] == hid for h in client.get(f"{API}/public/hospitals").json())

    tok = client.post(f"{API}/auth/staff/login", json={"username": "hilltop.admin", "password": "Secret@123"})
    hill = {"Authorization": f"Bearer {tok.json()['access_token']}"}
    assert (
        client.post(f"{API}/platform/hospitals/{hid}/status", headers=pa, json={"status": "suspended"}).json()["error"][
            "code"
        ]
        == "reason_required"
    )
    client.post(f"{API}/platform/hospitals/{hid}/status", headers=pa, json={"status": "suspended", "reason": "Test"})
    assert client.get(f"{API}/hospital-admin/overview", headers=hill).status_code == 403
    actions = [a["action"] for a in client.get(f"{API}/platform/audit", headers=pa).json()]
    assert "platform.hospital_status_changed" in actions and "platform.hospital_onboarded" in actions


def test_support_ticket_roundtrip(client, login):
    admin, pa = login("sunrise.admin"), login("platform.admin")
    t = client.post(f"{API}/support/tickets", headers=admin, json={"subject": "Help", "body": "Need help"}).json()
    r = client.patch(f"{API}/platform/tickets/{t['id']}", headers=pa, json={"status": "resolved", "response": "Done"})
    assert r.json()["status"] == "resolved"
    mine = client.get(f"{API}/support/tickets", headers=admin).json()
    assert next(x for x in mine if x["id"] == t["id"])["response"] == "Done"
    # Lakeview cannot see Sunrise tickets.
    assert all(
        x["hospital_id"] != t["hospital_id"]
        for x in client.get(f"{API}/support/tickets", headers=login("lakeview.admin")).json()
    )


def test_overview_and_metrics_shape(client, login):
    o = client.get(f"{API}/hospital-admin/overview", headers=login("sunrise.admin")).json()
    assert o["today"]["checked_in"] == 5 and o["today"]["emergencies"] == 1
    m = client.get(f"{API}/platform/metrics", headers=login("platform.admin")).json()
    assert m["hospitals"]["pending"] == 1 and m["hospitals"]["verified"] == 3


def test_public_endpoints_and_eligibility(client):
    r = client.get(f"{API}/public/hospitals", params={"city": "Hyderabad"})
    assert r.headers["X-Demo-Mode"] == "true"
    assert [h["city"] for h in r.json()] == ["Hyderabad"] and r.json()[0]["is_demo"] is True
    detail = client.get(f"{API}/public/hospitals/{r.json()[0]['id']}").json()
    assert len(detail["doctors"]) == 4
    results = client.post(f"{API}/public/schemes/check", json={"age": 72}).json()
    pmjay = next(x for x in results if x["scheme_code"] == "PMJAY")
    assert pmjay["outcome"] == "likely_eligible" and "not an official" in pmjay["disclaimer"]
    dak = next(
        x
        for x in client.post(
            f"{API}/public/schemes/check",
            json={"age": 40, "state": "Delhi", "residence_years": 5, "annual_income": 200000},
        ).json()
        if x["scheme_code"] == "DAK"
    )
    assert dak["outcome"] == "likely_eligible"
    dak = next(
        x
        for x in client.post(f"{API}/public/schemes/check", json={"age": 40, "state": "Kerala"}).json()
        if x["scheme_code"] == "DAK"
    )
    assert dak["outcome"] == "likely_ineligible"
