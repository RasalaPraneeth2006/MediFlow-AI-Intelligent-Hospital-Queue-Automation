from app.services.triage import evaluate

NORMAL = {
    "resp_rate": 16,
    "spo2": 98,
    "on_oxygen": False,
    "systolic_bp": 120,
    "heart_rate": 72,
    "temperature": 36.8,
    "consciousness": "A",
}


def test_normal_vitals_score_zero_low_priority():
    r = evaluate(NORMAL, [])
    assert r["status"] == "scored" and r["score"] == 0 and r["risk_band"] == "low"
    assert r["suggested_priority"] == "low" and not r["emergency"]
    assert "Advisory" in r["limitations"]


def test_missing_vital_abstains_and_requests_review():
    r = evaluate({**NORMAL, "spo2": None}, [])
    assert r["status"] == "abstained" and r["score"] is None
    assert r["suggested_priority"] == "review"
    assert r["missing"] == ["SpO2"]


def test_red_flag_symptom_escalates_even_when_abstaining():
    r = evaluate({"heart_rate": 80}, ["face_droop"])
    assert r["status"] == "abstained"
    assert r["emergency"] and r["suggested_priority"] == "emergency"


def test_chest_pain_with_sweating_is_red_flag_combo():
    r = evaluate(NORMAL, ["chest_pain", "sweating"])
    assert r["emergency"]
    assert any(f["code"] == "combo:possible_cardiac" for f in r["red_flags"])


def test_chest_pain_alone_is_not_automatic_emergency():
    assert not evaluate(NORMAL, ["chest_pain"])["emergency"]


def test_aggregate_seven_is_emergency():
    v = {**NORMAL, "resp_rate": 22, "spo2": 93, "heart_rate": 115, "temperature": 39.2}  # 2+2+2+2 = 8
    r = evaluate(v, [])
    assert r["score"] == 8 and r["risk_band"] == "high" and r["emergency"]


def test_score_five_to_six_is_high_priority_not_emergency():
    v = {**NORMAL, "resp_rate": 22, "heart_rate": 115, "temperature": 38.5}  # 2+2+1 = 5
    r = evaluate(v, [])
    assert r["score"] == 5 and r["risk_band"] == "medium"
    assert r["suggested_priority"] == "high" and not r["emergency"]


def test_single_parameter_three_is_low_medium():
    r = evaluate({**NORMAL, "temperature": 34.9}, [])
    assert r["score"] == 3 and r["risk_band"] == "low_medium" and r["suggested_priority"] == "medium"


def test_critical_spo2_is_emergency():
    assert evaluate({**NORMAL, "spo2": 88}, [])["emergency"]


def test_implausible_value_abstains_and_does_not_fire_vital_rules():
    r = evaluate({**NORMAL, "heart_rate": 999}, [])
    assert r["status"] == "abstained" and not r["emergency"]
    assert any("re-measure" in e for e in r["explanation"])


def test_oxygen_adds_two_points():
    assert evaluate({**NORMAL, "on_oxygen": True}, [])["score"] == 2
