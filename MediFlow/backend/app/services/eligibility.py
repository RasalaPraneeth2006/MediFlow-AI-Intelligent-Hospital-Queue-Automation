"""Deterministic, explainable scheme pre-screening.

Informational only: it never decides entitlement. Scheme content here is a simplified demo
summary that has NOT been reviewed against official sources; every response says so and links
to the official portal.
"""

from dataclasses import dataclass, field

CONTENT_STATUS = "Simplified demo summary — not verified against official sources"
DISCLAIMER = (
    "Preliminary guidance only. This is not an official eligibility decision, approval, or guarantee of "
    "cashless treatment or any benefit. Confirm with the official scheme portal or the hospital's scheme help desk."
)


@dataclass(frozen=True)
class Scheme:
    code: str
    name: str
    authority: str
    summary: str
    benefits: list[str]
    eligibility_summary: list[str]
    documents: list[str]
    official_url: str
    last_reviewed: str | None = None
    content_status: str = field(default=CONTENT_STATUS)


SCHEMES: list[Scheme] = [
    Scheme(
        code="PMJAY",
        name="Ayushman Bharat – Pradhan Mantri Jan Arogya Yojana (AB PM-JAY)",
        authority="National Health Authority, Government of India",
        summary=(
            "Health cover for secondary and tertiary hospitalisation at empanelled hospitals for eligible "
            "families. Routine OPD consultations are generally not covered."
        ),
        benefits=[
            "Health cover per eligible family per year for hospitalisation (see official portal for the current amount)",
            "Cashless treatment at empanelled public and private hospitals",
            "Covers many pre-existing conditions from day one",
        ],
        eligibility_summary=[
            "Families identified from SECC 2011 deprivation criteria or state-expanded beneficiary lists",
            "Senior citizens aged 70 and above (Ayushman Vay Vandana extension)",
        ],
        documents=[
            "Aadhaar or other government photo ID",
            "Ration card or PM-JAY letter (if available)",
            "Ayushman card (if issued)",
        ],
        official_url="https://pmjay.gov.in",
    ),
    Scheme(
        code="DAK",
        name="Delhi Arogya Kosh (DAK)",
        authority="Department of Health & Family Welfare, Government of NCT of Delhi",
        summary=(
            "Financial assistance for treatment, surgery and diagnostics for lower-income residents of Delhi, "
            "typically on referral from a Delhi Government hospital."
        ),
        benefits=[
            "Financial assistance for specified treatments and surgeries",
            "Free diagnostic tests at empanelled centres on referral",
        ],
        eligibility_summary=[
            "Resident of Delhi for at least 3 years",
            "Annual family income up to ₹3,00,000",
            "Referral from a Delhi Government hospital",
        ],
        documents=[
            "Income certificate",
            "Proof of Delhi residence for 3+ years",
            "Aadhaar",
            "Referral from treating Delhi Government hospital",
        ],
        official_url="https://health.delhi.gov.in",
    ),
    Scheme(
        code="PMBJP",
        name="Pradhan Mantri Bhartiya Janaushadhi Pariyojana (PMBJP)",
        authority="Department of Pharmaceuticals, Government of India",
        summary="Quality generic medicines at lower prices through Jan Aushadhi Kendras. Open to everyone — useful after an OPD prescription.",
        benefits=[
            "Generic medicines typically priced well below branded equivalents",
            "Available to all; no enrolment needed",
        ],
        eligibility_summary=["Open to everyone"],
        documents=["Doctor's prescription"],
        official_url="https://janaushadhi.gov.in",
    ),
]
SCHEME_BY_CODE = {s.code: s for s in SCHEMES}


def scheme_dict(s: Scheme) -> dict:
    return {
        "code": s.code,
        "name": s.name,
        "authority": s.authority,
        "summary": s.summary,
        "benefits": s.benefits,
        "eligibility_summary": s.eligibility_summary,
        "documents": s.documents,
        "official_url": s.official_url,
        "content_status": s.content_status,
        "last_reviewed": s.last_reviewed,
    }


def _c(criterion: str, result: str, detail: str) -> dict:
    return {"criterion": criterion, "result": result, "detail": detail}


def _pmjay(i: dict) -> tuple[list[dict], str]:
    age, secc, card = i.get("age"), i.get("in_secc_list"), i.get("has_bpl_or_ration_card")
    criteria = []
    if age is None:
        criteria.append(_c("Age 70 or above", "unknown", "Age not provided."))
    elif age >= 70:
        criteria.append(_c("Age 70 or above", "pass", f"Age {age} qualifies under the senior-citizen extension."))
    else:
        criteria.append(_c("Age 70 or above", "fail", f"Age {age} is below 70; other routes may still apply."))
    if secc is True:
        criteria.append(
            _c("Listed in SECC 2011 / state beneficiary list", "pass", "You indicated your family is listed.")
        )
    elif secc is False:
        criteria.append(
            _c("Listed in SECC 2011 / state beneficiary list", "fail", "You indicated your family is not listed.")
        )
    else:
        criteria.append(
            _c(
                "Listed in SECC 2011 / state beneficiary list",
                "unknown",
                "Not known — check your name on the official beneficiary portal.",
            )
        )
    if card is True:
        criteria.append(
            _c(
                "Ration / BPL card",
                "unknown",
                "Many states use ration-card databases for PM-JAY or state schemes; needs verification.",
            )
        )
    if any(c["result"] == "pass" for c in criteria):
        outcome = "likely_eligible"
    elif all(c["result"] == "fail" for c in criteria):
        outcome = "likely_ineligible"
    else:
        outcome = "needs_review"
    return criteria, outcome


def _dak(i: dict) -> tuple[list[dict], str]:
    state, years, income = i.get("state"), i.get("residence_years"), i.get("annual_income")
    criteria = []
    if state is None:
        criteria.append(_c("Resident of Delhi", "unknown", "State not provided."))
    elif state.strip().lower() in ("delhi", "nct of delhi", "new delhi"):
        criteria.append(_c("Resident of Delhi", "pass", "You indicated Delhi as your state."))
    else:
        criteria.append(_c("Resident of Delhi", "fail", f"{state} is outside Delhi; this scheme is Delhi-specific."))
    if years is None:
        criteria.append(_c("Resident for 3+ years", "unknown", "Years of residence not provided."))
    else:
        criteria.append(_c("Resident for 3+ years", "pass" if years >= 3 else "fail", f"{years} year(s) of residence."))
    if income is None:
        criteria.append(_c("Annual family income ≤ ₹3,00,000", "unknown", "Income not provided."))
    else:
        criteria.append(
            _c(
                "Annual family income ≤ ₹3,00,000",
                "pass" if income <= 300000 else "fail",
                f"Declared income ₹{income:,.0f}.",
            )
        )
    criteria.append(_c("Referral from a Delhi Government hospital", "unknown", "Confirmed by the treating hospital."))
    if any(c["result"] == "fail" for c in criteria):
        outcome = "likely_ineligible"
    elif all(c["result"] == "pass" for c in criteria[:3]):
        outcome = "likely_eligible"
    else:
        outcome = "needs_review"
    return criteria, outcome


def _pmbjp(_: dict) -> tuple[list[dict], str]:
    return [_c("Open to everyone", "pass", "No eligibility conditions.")], "likely_eligible"


_RULES = {"PMJAY": _pmjay, "DAK": _dak, "PMBJP": _pmbjp}
_NEXT_STEPS = {
    "likely_eligible": ["Carry the listed documents", "Ask the hospital scheme help desk to verify and guide you"],
    "needs_review": ["Check the official portal or visit the hospital scheme help desk to confirm"],
    "likely_ineligible": ["You may still ask the help desk about other state or hospital assistance programmes"],
}


def check(inputs: dict) -> list[dict]:
    results = []
    for s in SCHEMES:
        criteria, outcome = _RULES[s.code](inputs)
        results.append(
            {
                "scheme_code": s.code,
                "scheme_name": s.name,
                "outcome": outcome,
                "criteria": criteria,
                "documents": s.documents,
                "next_steps": _NEXT_STEPS[outcome] + [f"Official source: {s.official_url}"],
                "disclaimer": DISCLAIMER,
            }
        )
    return results
