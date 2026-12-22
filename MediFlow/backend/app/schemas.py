"""Request bodies. Responses are shaped in app.serializers."""

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

PHONE_PATTERN = r"^[6-9]\d{9}$"


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class StaffLogin(Body):
    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=200)


class OtpRequest(Body):
    phone: str = Field(pattern=PHONE_PATTERN)


class OtpVerify(Body):
    phone: str = Field(pattern=PHONE_PATTERN)
    otp: str = Field(pattern=r"^\d{6}$")
    full_name: str | None = Field(default=None, min_length=2, max_length=160)


Sex = Literal["male", "female", "other"]
LanguageCode = Literal["en", "te", "hi", "ta"]


class PatientUpdate(Body):
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    dob: date | None = None
    sex: Sex | None = None
    address: str | None = Field(default=None, max_length=300)
    preferred_language: LanguageCode | None = None


class AppointmentCreate(Body):
    hospital_id: int
    department_id: int
    doctor_id: int | None = None
    slot_date: date
    reason: str | None = Field(default=None, max_length=300)


class PatientRegister(Body):
    full_name: str = Field(min_length=2, max_length=160)
    phone: str = Field(pattern=PHONE_PATTERN)
    dob: date | None = None
    sex: Sex | None = None
    address: str | None = Field(default=None, max_length=300)


class Consent(Body):
    treatment: bool
    data_processing: bool


class EncounterCreate(Body):
    patient_id: int
    department_id: int
    doctor_id: int | None = None
    appointment_id: int | None = None
    chief_complaint: str | None = Field(default=None, max_length=300)
    consent: Consent


class Vitals(Body):
    resp_rate: float | None = None
    spo2: float | None = None
    on_oxygen: bool | None = None
    systolic_bp: float | None = None
    heart_rate: float | None = None
    temperature: float | None = None
    consciousness: Literal["A", "C", "V", "P", "U"] | None = None


class TriagePreview(Body):
    vitals: Vitals
    symptoms: list[str] = Field(default_factory=list, max_length=30)


class TriageSubmit(TriagePreview):
    notes: str | None = Field(default=None, max_length=2000)
    version: int


class Escalate(Body):
    reason: str = Field(min_length=3, max_length=300)
    version: int


class VersionBody(Body):
    version: int


class AiReview(Body):
    decision: Literal["accepted", "modified", "rejected"]
    note: str | None = Field(default=None, max_length=1000)


class RxItem(Body):
    drug: str = Field(min_length=1, max_length=160)
    dose: str = Field(min_length=1, max_length=80)
    frequency: str = Field(min_length=1, max_length=80)
    duration: str = Field(min_length=1, max_length=80)
    instructions: str | None = Field(default=None, max_length=300)


class ConsultationSave(Body):
    diagnosis: str | None = Field(default=None, max_length=2000)
    notes: str | None = Field(default=None, max_length=5000)
    advice: str | None = Field(default=None, max_length=2000)
    follow_up_date: date | None = None
    items: list[RxItem] = Field(default_factory=list, max_length=30)


class EmptyBody(Body):
    pass


class DepartmentCreate(Body):
    name: str = Field(min_length=2, max_length=120)


class DepartmentUpdate(Body):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    is_active: bool | None = None


class DoctorProfileFields(Body):
    department_id: int | None = None
    specialty: str | None = Field(default=None, max_length=120)
    qualifications: str | None = Field(default=None, max_length=200)
    experience_years: int | None = Field(default=None, ge=0, le=70)
    languages: list[str] | None = None
    consultation_fee: int | None = Field(default=None, ge=0, le=100000)
    features: dict[str, bool] | None = None


USERNAME = Field(pattern=r"^[a-z0-9._-]{3,80}$")


class StaffCreate(DoctorProfileFields):
    username: str = USERNAME
    password: str = Field(min_length=8, max_length=200)
    full_name: str = Field(min_length=2, max_length=160)
    role: Literal["receptionist", "nurse", "doctor"]

    @field_validator("username", mode="before")
    @classmethod
    def _lower(cls, v):
        return v.lower() if isinstance(v, str) else v


class StaffUpdate(DoctorProfileFields):
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    password: str | None = Field(default=None, min_length=8, max_length=200)
    is_active: bool | None = None


class HospitalSelfUpdate(Body):
    phone: str | None = Field(default=None, max_length=20)
    address: str | None = Field(default=None, max_length=300)


class TicketCreate(Body):
    subject: str = Field(min_length=3, max_length=200)
    body: str = Field(min_length=3, max_length=5000)


class HospitalCreate(Body):
    name: str = Field(min_length=3, max_length=200)
    city: str = Field(min_length=2, max_length=100)
    state: str = Field(min_length=2, max_length=100)
    address: str = Field(default="", max_length=300)
    phone: str = Field(default="", max_length=20)
    plan_code: str | None = None


class HospitalStatus(Body):
    status: Literal["verified", "suspended", "pending"]
    reason: str | None = Field(default=None, max_length=300)


class PlanAssign(Body):
    plan_code: str


class AdminCreate(Body):
    username: str = USERNAME
    password: str = Field(min_length=8, max_length=200)
    full_name: str = Field(min_length=2, max_length=160)

    @field_validator("username", mode="before")
    @classmethod
    def _lower(cls, v):
        return v.lower() if isinstance(v, str) else v


class AdminUpdate(Body):
    is_active: bool | None = None
    full_name: str | None = Field(default=None, min_length=2, max_length=160)


class PlanCreate(Body):
    code: str = Field(pattern=r"^[A-Z0-9_]{2,40}$")
    name: str = Field(min_length=2, max_length=120)
    monthly_price_inr: int = Field(ge=0)
    max_doctors: int = Field(ge=1)
    features: list[str] = Field(default_factory=list)


class PlanUpdate(Body):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    monthly_price_inr: int | None = Field(default=None, ge=0)
    max_doctors: int | None = Field(default=None, ge=1)
    features: list[str] | None = None
    is_active: bool | None = None


class TicketUpdate(Body):
    status: Literal["open", "in_progress", "resolved"]
    response: str | None = Field(default=None, max_length=5000)


class EligibilityInput(Body):
    age: int = Field(ge=0, le=120)
    annual_income: float | None = Field(default=None, ge=0)
    state: str | None = Field(default=None, max_length=100)
    residence_years: int | None = Field(default=None, ge=0, le=120)
    has_bpl_or_ration_card: bool | None = None
    in_secc_list: bool | None = None


class AiChatRequest(Body):
    message: str = Field(min_length=1, max_length=1500)
    conversation_id: int | None = None
    language: LanguageCode | None = None


class AiConfirmActionRequest(Body):
    conversation_id: int
    confirm: bool
    language: LanguageCode | None = None
