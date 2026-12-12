"""Deterministic, NEWS2-inspired triage advisory.

Safety design:
- Advisory only. The output is a suggestion for a clinician; it never diagnoses or finalizes care.
- Red-flag rules are evaluated independently of the score, on whatever data is available,
  so an emergency is flagged even when the score abstains.
- The engine abstains when any scored vital is missing or physiologically implausible.
- Not clinically validated. Thresholds follow the published NEWS2 bands (RCP, 2017) but this
  implementation has not been evaluated in a clinical setting.
"""

from dataclasses import dataclass

ENGINE_VERSION = "news2-inspired-0.1"

LIMITATIONS = (
    "Advisory decision support only — the clinician makes all diagnostic and treatment decisions. "
    "NEWS2-inspired rules; not clinically validated. Uses SpO2 scale 1 only (not for patients with "
    "hypercapnic respiratory failure) and is not validated for children or pregnancy."
)


@dataclass(frozen=True)
class Symptom:
    code: str
    label: str
    red_flag: bool = False


SYMPTOMS: list[Symptom] = [
    Symptom("chest_pain", "Chest pain"),
    Symptom("chest_pain_radiating", "Chest pain spreading to arm, jaw or back", True),
    Symptom("sweating", "Cold sweat / clamminess"),
    Symptom("breathlessness", "Breathlessness"),
    Symptom("severe_breathlessness", "Severe breathlessness / cannot complete sentences", True),
    Symptom("face_droop", "Facial droop", True),
    Symptom("arm_weakness", "Sudden arm or leg weakness", True),
    Symptom("speech_difficulty", "Sudden speech difficulty", True),
    Symptom("seizure", "Seizure / convulsion", True),
    Symptom("unresponsive", "Unresponsive or hard to rouse", True),
    Symptom("severe_bleeding", "Severe or uncontrolled bleeding", True),
    Symptom("anaphylaxis", "Swelling of face/throat after exposure (suspected anaphylaxis)", True),
    Symptom("high_fever", "High fever"),
    Symptom("vomiting", "Vomiting"),
    Symptom("abdominal_pain", "Abdominal pain"),
    Symptom("headache", "Headache"),
    Symptom("severe_headache", "Sudden, worst-ever headache", True),
    Symptom("cough", "Cough"),
    Symptom("dizziness", "Dizziness"),
    Symptom("rash", "Rash"),
    Symptom("body_ache", "Body ache"),
    Symptom("other", "Other"),
]
SYMPTOM_BY_CODE = {s.code: s for s in SYMPTOMS}

VITAL_FIELDS = ("resp_rate", "spo2", "on_oxygen", "systolic_bp", "heart_rate", "temperature", "consciousness")
VITAL_LABELS = {
    "resp_rate": "Respiratory rate",
    "spo2": "SpO2",
    "on_oxygen": "Supplemental oxygen",
    "systolic_bp": "Systolic BP",
    "heart_rate": "Heart rate",
    "temperature": "Temperature",
    "consciousness": "Consciousness (ACVPU)",
}
# Values outside these ranges are treated as measurement/entry errors → abstain.
PLAUSIBLE = {
    "resp_rate": (2, 80),
    "spo2": (50, 100),
    "systolic_bp": (40, 300),
    "heart_rate": (20, 250),
    "temperature": (25.0, 45.0),
}


def _rr(v: float) -> int:
    if v <= 8:
        return 3
    if v <= 11:
        return 1
    if v <= 20:
        return 0
    if v <= 24:
        return 2
    return 3


def _spo2(v: float) -> int:
    if v <= 91:
        return 3
    if v <= 93:
        return 2
    if v <= 95:
        return 1
    return 0


def _sbp(v: float) -> int:
    if v <= 90:
        return 3
    if v <= 100:
        return 2
    if v <= 110:
        return 1
    if v <= 219:
        return 0
    return 3


def _hr(v: float) -> int:
    if v <= 40:
        return 3
    if v <= 50:
        return 1
    if v <= 90:
        return 0
    if v <= 110:
        return 1
    if v <= 130:
        return 2
    return 3


def _temp(v: float) -> int:
    if v <= 35.0:
        return 3
    if v <= 36.0:
        return 1
    if v <= 38.0:
        return 0
    if v <= 39.0:
        return 1
    return 2


def _symptom_red_flags(symptoms: set[str]) -> list[dict]:
    flags: list[dict] = []
    for code in sorted(symptoms):
        s = SYMPTOM_BY_CODE.get(code)
        if s and s.red_flag:
            flags.append({"code": f"symptom:{code}", "label": s.label})
    if "chest_pain" in symptoms and ({"sweating", "breathlessness"} & symptoms):
        flags.append({"code": "combo:possible_cardiac", "label": "Chest pain with sweating or breathlessness"})
    return flags


def _vital_red_flags(v: dict) -> list[dict]:
    flags: list[dict] = []
    if v.get("spo2") is not None and v["spo2"] < 90:
        flags.append({"code": "vital:spo2_critical", "label": f"SpO2 {v['spo2']}% (< 90%)"})
    if v.get("systolic_bp") is not None and v["systolic_bp"] <= 90:
        flags.append({"code": "vital:hypotension", "label": f"Systolic BP {v['systolic_bp']} mmHg (≤ 90)"})
    if v.get("resp_rate") is not None and (v["resp_rate"] >= 25 or v["resp_rate"] <= 8):
        flags.append({"code": "vital:resp_rate", "label": f"Respiratory rate {v['resp_rate']}/min"})
    if v.get("heart_rate") is not None and (v["heart_rate"] >= 131 or v["heart_rate"] <= 40):
        flags.append({"code": "vital:heart_rate", "label": f"Heart rate {v['heart_rate']}/min"})
    if v.get("consciousness") in ("C", "V", "P", "U"):
        flags.append({"code": "vital:consciousness", "label": f"Consciousness {v['consciousness']} (not Alert)"})
    return flags


def evaluate(vitals: dict, symptoms: list[str]) -> dict:
    """Return a TriageResult dict (see docs/API.md)."""
    vitals = {k: vitals.get(k) for k in VITAL_FIELDS}
    symptom_set = {s for s in symptoms if s in SYMPTOM_BY_CODE}
    explanation: list[str] = []

    missing = [VITAL_LABELS[k] for k in VITAL_FIELDS if vitals[k] is None]
    bad_keys = {k for k, (lo, hi) in PLAUSIBLE.items() if vitals[k] is not None and not (lo <= vitals[k] <= hi)}
    implausible = [f"{VITAL_LABELS[k]} = {vitals[k]}" for k in VITAL_FIELDS if k in bad_keys]
    # Implausible values must not drive red-flag rules either; re-measure first.
    usable = {k: (None if k in bad_keys else v) for k, v in vitals.items()}

    red_flags = _symptom_red_flags(symptom_set) + _vital_red_flags(usable)

    score: int | None = None
    risk_band: str | None = None
    components: list[dict] = []

    if missing or implausible:
        status = "abstained"
        if missing:
            explanation.append("Score not calculated: missing " + ", ".join(missing) + ".")
        if implausible:
            explanation.append(
                "Score not calculated: implausible value(s) " + "; ".join(implausible) + " — please re-measure."
            )
    else:
        status = "scored"
        parts = [
            ("resp_rate", vitals["resp_rate"], _rr(vitals["resp_rate"])),
            ("spo2", vitals["spo2"], _spo2(vitals["spo2"])),
            ("on_oxygen", bool(vitals["on_oxygen"]), 2 if vitals["on_oxygen"] else 0),
            ("systolic_bp", vitals["systolic_bp"], _sbp(vitals["systolic_bp"])),
            ("heart_rate", vitals["heart_rate"], _hr(vitals["heart_rate"])),
            ("consciousness", vitals["consciousness"], 0 if vitals["consciousness"] == "A" else 3),
            ("temperature", vitals["temperature"], _temp(vitals["temperature"])),
        ]
        components = [{"parameter": p, "value": v, "points": pts} for p, v, pts in parts]
        score = sum(c["points"] for c in components)
        any_three = any(c["points"] == 3 for c in components)
        if score >= 7:
            risk_band = "high"
            red_flags.append({"code": "score:news2_high", "label": f"Aggregate score {score} (≥ 7)"})
        elif score >= 5:
            risk_band = "medium"
        elif any_three:
            risk_band = "low_medium"
        else:
            risk_band = "low"
        explanation.append(f"Aggregate score {score} → {risk_band.replace('_', '-')} risk band.")
        for c in components:
            if c["points"]:
                explanation.append(f"{VITAL_LABELS[c['parameter']]} {c['value']} contributes {c['points']}.")
        if any_three and score < 7:
            explanation.append("A single parameter scored 3 — warrants prompt clinician review.")

    emergency = bool(red_flags)
    if emergency:
        explanation.insert(0, "Emergency red flag(s) present — deterministic escalation, independent of score.")
        suggested = "emergency"
    elif status == "abstained":
        suggested = "review"
        explanation.append("Human review required before prioritising.")
    else:
        suggested = {"medium": "high", "low_medium": "medium", "low": "low"}[risk_band]

    reported = [SYMPTOM_BY_CODE[s].label for s in sorted(symptom_set)]
    if reported:
        explanation.append("Reported symptoms: " + ", ".join(reported) + ".")

    return {
        "status": status,
        "score": score,
        "risk_band": risk_band,
        "components": components,
        "red_flags": red_flags,
        "emergency": emergency,
        "suggested_priority": suggested,
        "missing": missing,
        "explanation": explanation,
        "limitations": LIMITATIONS,
        "engine_version": ENGINE_VERSION,
    }
