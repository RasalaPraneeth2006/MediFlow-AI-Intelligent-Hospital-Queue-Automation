# MediFlow AI — API Contract (v1)

Base URL: `http://localhost:8000/api/v1`. All bodies are JSON. Timestamps are ISO-8601 UTC strings.
Dates (`slot_date`, `dob`) are `YYYY-MM-DD`.

**Demo mode.** Every hospital, doctor, patient, appointment, queue, metric and scheme result is
synthetic. Entities carry `"is_demo": true`. Every response also carries the header `X-Demo-Mode: true`.
The UI must show demo labels on all such data.

## Conventions

- Auth: `Authorization: Bearer <access_token>`.
- Errors always use one envelope:
  ```json
  { "error": { "code": "conflict", "message": "Queue entry changed; reload.", "request_id": "c0ffee..." } }
  ```
  Codes: `bad_request` 400, `unauthorized` 401, `forbidden` 403, `not_found` 404, `conflict` 409,
  `validation_error` 422 (with `details` array), `rate_limited` 429.
- `X-Request-ID` is returned on every response.
- `POST /reception/encounters` and `POST /patient/appointments` accept an optional `Idempotency-Key` header.
  Repeating the same key returns the original result.

## Roles

`patient`, `receptionist`, `nurse`, `doctor`, `hospital_admin`, `platform_admin`.
Staff (all but patient) belong to one hospital, except `platform_admin` (`hospital_id: null`).
Hospital-scoped routes only ever see the caller's own hospital.

## Shared shapes

```ts
type Hospital = { id: number; name: string; city: string; state: string; address: string;
  phone: string; status: "pending" | "verified" | "suspended"; plan_code: string | null;
  departments: Department[]; is_demo: true; }
type Department = { id: number; hospital_id: number; name: string; is_active: boolean; }
type Doctor = { id: number;            // staff user id
  full_name: string; hospital_id: number; hospital_name: string;
  department_id: number | null; department_name: string | null;
  specialty: string | null; qualifications: string | null; experience_years: number | null;
  languages: string[]; consultation_fee: number | null; is_active: boolean; is_demo: true; }
type StaffUser = { id: number; username: string; full_name: string;
  role: "receptionist" | "nurse" | "doctor" | "hospital_admin" | "platform_admin";
  hospital_id: number | null; department_id: number | null; is_active: boolean;
  specialty: string | null; qualifications: string | null; experience_years: number | null;
  languages: string[]; consultation_fee: number | null;
  features: Record<string, boolean>; // e.g. {"ai_triage_assist": true}
  created_at: string; }
type Patient = { id: number; full_name: string; phone: string; dob: string | null;
  sex: "male" | "female" | "other" | null; address: string | null; mrn: string; // e.g. "MF-000012"
  is_demo: true; }
type Appointment = { id: number; patient_id: number; patient_name: string;
  hospital_id: number; hospital_name: string; department_id: number; department_name: string;
  doctor_id: number | null; doctor_name: string | null; slot_date: string; reason: string | null;
  status: "booked" | "checked_in" | "cancelled" | "completed"; simulated: true; created_at: string; }
type Vitals = { resp_rate: number | null; spo2: number | null; on_oxygen: boolean | null;
  systolic_bp: number | null; heart_rate: number | null; temperature: number | null; // °C
  consciousness: "A" | "C" | "V" | "P" | "U" | null; }  // ACVPU
type TriageResult = {
  status: "scored" | "abstained";
  score: number | null;                        // NEWS2-inspired aggregate
  risk_band: "low" | "low_medium" | "medium" | "high" | null;
  components: { parameter: string; value: number | string | boolean; points: number }[];
  red_flags: { code: string; label: string }[];
  emergency: boolean;                          // deterministic rule, independent of score
  suggested_priority: "emergency" | "high" | "medium" | "low" | "review";
  missing: string[];                           // vitals that were not provided
  explanation: string[];                       // human-readable reasons
  limitations: string;                         // always present; advisory-only disclaimer
  engine_version: string; }
type QueueEntry = { id: number; encounter_id: number; token: string;  // e.g. "GEN-014"
  patient_name: string; patient_id: number; department_id: number; department_name: string;
  doctor_id: number | null; doctor_name: string | null;
  status: "waiting_triage" | "waiting_doctor" | "called" | "in_consultation" | "completed" | "cancelled";
  priority_band: "emergency" | "high" | "medium" | "low" | "review" | "untriaged";
  emergency: boolean; wait_minutes: number; rank: number | null;      // 1 = next; null when not waiting
  priority_reason: string;                     // why it sits where it does
  version: number; checked_in_at: string; }
type Encounter = { id: number; patient: Patient; hospital_id: number; department_id: number;
  department_name: string; doctor_id: number | null; doctor_name: string | null;
  appointment_id: number | null; chief_complaint: string | null;
  status: "checked_in" | "triaged" | "in_consultation" | "completed" | "cancelled";
  consent: { treatment: boolean; data_processing: boolean; captured_by: string; captured_at: string };
  vitals: Vitals | null; symptoms: string[]; nurse_notes: string | null;
  triage: TriageResult | null; triaged_by: string | null; triaged_at: string | null;
  queue: QueueEntry | null; consultation: Consultation | null; created_at: string; }
type Consultation = { id: number; encounter_id: number; doctor_id: number; doctor_name: string;
  ai_review: { decision: "accepted" | "modified" | "rejected"; note: string | null; at: string } | null;
  diagnosis: string | null; notes: string | null; advice: string | null; follow_up_date: string | null;
  items: PrescriptionItem[]; status: "draft" | "signed"; signed_at: string | null; }
type PrescriptionItem = { drug: string; dose: string; frequency: string; duration: string;
  instructions: string | null; }
type Notification = { id: number; kind: string; title: string; body: string; created_at: string;
  read: boolean; channel: "demo_inbox"; }      // no real SMS/WhatsApp is sent
type Scheme = { code: string; name: string; authority: string; summary: string; benefits: string[];
  eligibility_summary: string[]; documents: string[]; official_url: string;
  content_status: string; last_reviewed: string | null; }
type CriterionResult = { criterion: string; result: "pass" | "fail" | "unknown"; detail: string; }
type EligibilityResult = { scheme_code: string; scheme_name: string;
  outcome: "likely_eligible" | "likely_ineligible" | "needs_review";
  criteria: CriterionResult[]; documents: string[]; next_steps: string[]; disclaimer: string; }
```

Symptom codes (used by nurse intake; `GET /meta/symptoms` returns `{code,label,red_flag}[]`):
`chest_pain, chest_pain_radiating, sweating, breathlessness, severe_breathlessness, face_droop,
arm_weakness, speech_difficulty, seizure, unresponsive, severe_bleeding, anaphylaxis, high_fever,
vomiting, abdominal_pain, headache, severe_headache, cough, dizziness, rash, body_ache, other`.

## Public (no auth)

| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/health` | | `{status:"ok", demo_mode:true, version}` |
| GET | `/meta/symptoms` | | `{code,label,red_flag}[]` |
| GET | `/public/hospitals` | `?q=&city=&department=` | `Hospital[]` (verified only) |
| GET | `/public/hospitals/{id}` | | `Hospital & {doctors: Doctor[]}` |
| GET | `/public/doctors` | `?hospital_id=&department_id=&q=` | `Doctor[]` |
| GET | `/public/cities` | | `string[]` |
| GET | `/public/schemes` | | `Scheme[]` |
| POST | `/public/schemes/check` | `{age:number, annual_income:number\|null, state:string\|null, residence_years:number\|null, has_bpl_or_ration_card:boolean\|null, in_secc_list:boolean\|null}` | `EligibilityResult[]` |

## Auth

| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/auth/staff/login` | `{username, password}` | `{access_token, token_type:"bearer", expires_in, user: StaffUser}` |
| POST | `/auth/patient/otp/request` | `{phone}` (10-digit Indian mobile, `^[6-9]\d{9}$`) | `{challenge_id, expires_in:300, demo_otp: string\|null}` — `demo_otp` is only filled in demo mode because no SMS is sent. 429 after 3 requests / 10 min per phone. |
| POST | `/auth/patient/otp/verify` | `{phone, otp, full_name?: string}` | `{access_token, token_type, expires_in, patient: Patient, is_new: boolean}`. If the phone is new and `full_name` missing → 400 `bad_request` with code `name_required`. 5 wrong attempts invalidates the challenge. |
| GET | `/auth/me` | | `{kind:"staff", user: StaffUser}` or `{kind:"patient", patient: Patient}` |

## Patient (role `patient`, own data only)

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/patient/me` | | `Patient` |
| PATCH | `/patient/me` | `{full_name?, dob?, sex?, address?}` | `Patient` |
| GET | `/patient/appointments` | | `Appointment[]` |
| POST | `/patient/appointments` | `{hospital_id, department_id, doctor_id?, slot_date, reason?}` | `Appointment` (simulated booking; slot_date must be today..+30 days) |
| POST | `/patient/appointments/{id}/cancel` | | `Appointment` |
| GET | `/patient/visits` | | `{id, hospital_name, department_name, doctor_name, status, created_at, queue: {token, status, rank, wait_minutes}\|null, prescription: Consultation\|null}[]` — prescription only when signed |
| GET | `/patient/notifications` | | `Notification[]` |
| POST | `/patient/notifications/{id}/read` | | `Notification` |

## Reception (role `receptionist`; `hospital_admin` also allowed)

| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/reception/patients` | `?q=` (name/phone/MRN; only patients linked to this hospital, plus exact 10-digit phone match on any patient) | `Patient[]` |
| POST | `/reception/patients` | `{full_name, phone, dob?, sex?, address?}` | `Patient` (links existing phone if present) |
| GET | `/reception/appointments` | `?date=YYYY-MM-DD` (default today) | `Appointment[]` |
| GET | `/reception/doctors` | | `Doctor[]` (own hospital, active) |
| GET | `/reception/departments` | | `Department[]` |
| POST | `/reception/encounters` | `{patient_id, department_id, doctor_id?, appointment_id?, chief_complaint?, consent:{treatment:boolean, data_processing:boolean}}` | `Encounter`. 400 `consent_required` if either consent is false. Creates queue entry `waiting_triage`. |
| GET | `/reception/encounters` | `?status=` (today) | `Encounter[]` |

## Queue (staff of the hospital: receptionist, nurse, doctor, hospital_admin)

| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/queue` | `?department_id=&status=` | `QueueEntry[]` ordered: emergency first, then by rank |
| GET | `/queue/{entry_id}/events` | | `{id, event_type, from_status, to_status, actor_name, reason, at}[]` |

Priority rule (deterministic, explained in `priority_reason`): emergency entries always first (by
escalation time). Others sorted by `severity_points + floor(wait_minutes / 5)`, where severity points
are high 30, medium 20, review 15, low 5, untriaged 0. Ties → earlier check-in.

## Nurse (role `nurse`)

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/nurse/worklist` | | `QueueEntry[]` with status `waiting_triage` (plus `waiting_doctor` for re-triage) |
| GET | `/nurse/encounters/{id}` | | `Encounter` |
| POST | `/triage/preview` | `{vitals: Vitals, symptoms: string[]}` | `TriageResult` (nothing stored; nurse/doctor) |
| POST | `/nurse/encounters/{id}/triage` | `{vitals: Vitals, symptoms: string[], notes?: string, version: number}` | `Encounter` — stores vitals + advisory result, moves queue to `waiting_doctor`. `version` is the queue entry version (409 on mismatch). |
| POST | `/nurse/encounters/{id}/escalate` | `{reason: string, version: number}` | `Encounter` — forces `emergency=true` |

## Doctor (role `doctor`; only clinical authority)

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/doctor/queue` | | `QueueEntry[]` — entries assigned to me or unassigned in my department, `waiting_doctor`/`called`/`in_consultation` |
| GET | `/doctor/encounters/{id}` | | `Encounter & {history: {id, created_at, diagnosis, doctor_name}[]}` (previous signed visits at this hospital) |
| POST | `/doctor/queue/{entry_id}/call` | `{version}` | `QueueEntry` (`called`; patient gets demo notification) |
| POST | `/doctor/encounters/{id}/start` | `{version}` | `Encounter` (`in_consultation`, assigns me, creates draft consultation) |
| POST | `/doctor/encounters/{id}/ai-review` | `{decision:"accepted"\|"modified"\|"rejected", note?}` | `Encounter` |
| PUT | `/doctor/encounters/{id}/consultation` | `{diagnosis?, notes?, advice?, follow_up_date?, items: PrescriptionItem[]}` | `Encounter` (draft save; 409 if signed) |
| POST | `/doctor/encounters/{id}/sign` | `{}` | `Encounter` — finalizes. 400 `diagnosis_required` if no diagnosis; 400 `ai_review_required` if a triage result exists and AI review not recorded. Only the consulting doctor. Completes queue + encounter, notifies patient. |

## Hospital admin (role `hospital_admin`, own hospital only)

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/hospital-admin/overview` | | `{hospital: Hospital, today: {checked_in, waiting, in_consultation, completed, emergencies, avg_wait_minutes}, staff_counts: Record<role, number>, by_department: {department_name, waiting, completed}[]}` |
| GET | `/hospital-admin/departments` | | `Department[]` |
| POST | `/hospital-admin/departments` | `{name}` | `Department` |
| PATCH | `/hospital-admin/departments/{id}` | `{name?, is_active?}` | `Department` |
| GET | `/hospital-admin/staff` | `?role=` | `StaffUser[]` |
| POST | `/hospital-admin/staff` | `{username, password (min 8), full_name, role: receptionist\|nurse\|doctor, department_id?, specialty?, qualifications?, experience_years?, languages?, consultation_fee?, features?}` | `StaffUser` |
| PATCH | `/hospital-admin/staff/{id}` | any of the create fields except username/role; plus `is_active` | `StaffUser` |
| DELETE | `/hospital-admin/staff/{id}` | | `204` — soft removal (deactivated + marked removed; audit history kept) |
| PATCH | `/hospital-admin/hospital` | `{phone?, address?}` | `Hospital` |
| GET | `/hospital-admin/audit` | | `AuditEvent[]` (own hospital) |
| GET | `/support/tickets` | | `Ticket[]` (own hospital) |
| POST | `/support/tickets` | `{subject, body}` | `Ticket` |

## Platform super admin (role `platform_admin`; no clinical routes)

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/platform/metrics` | | `{hospitals: {total, pending, verified, suspended}, staff_total, patients_total, encounters_today, encounters_total, open_tickets, by_plan: {plan_code, count}[]}` |
| GET | `/platform/hospitals` | `?status=` | `Hospital & {admin_count, staff_count}[]` |
| POST | `/platform/hospitals` | `{name, city, state, address, phone, plan_code?}` | `Hospital` (status `pending`) |
| POST | `/platform/hospitals/{id}/status` | `{status: "verified"\|"suspended"\|"pending", reason?}` | `Hospital` |
| PATCH | `/platform/hospitals/{id}/plan` | `{plan_code}` | `Hospital` |
| GET | `/platform/hospitals/{id}/admins` | | `StaffUser[]` |
| POST | `/platform/hospitals/{id}/admins` | `{username, password, full_name}` | `StaffUser` (role `hospital_admin`) |
| PATCH | `/platform/admins/{user_id}` | `{is_active?, full_name?}` | `StaffUser` |
| GET | `/platform/plans` | | `Plan[]` = `{code, name, monthly_price_inr, max_doctors, features: string[], is_active, simulated: true}` |
| POST | `/platform/plans` | `{code, name, monthly_price_inr, max_doctors, features}` | `Plan` |
| PATCH | `/platform/plans/{code}` | partial | `Plan` |
| GET | `/platform/tickets` | `?status=` | `Ticket[]` (all hospitals) |
| PATCH | `/platform/tickets/{id}` | `{status: "open"\|"in_progress"\|"resolved", response?}` | `Ticket` |
| GET | `/platform/audit` | | `AuditEvent[]` (platform-level events) |

```ts
type Ticket = { id: number; hospital_id: number; hospital_name: string; subject: string; body: string;
  status: "open" | "in_progress" | "resolved"; response: string | null; created_by_name: string;
  created_at: string; updated_at: string; }
type AuditEvent = { id: number; actor_name: string | null; actor_role: string | null;
  hospital_id: number | null; action: string; entity_type: string; entity_id: string | null;
  detail: Record<string, unknown>; at: string; }
```

## Demo credentials (seeded, synthetic)

Password for every staff account: `Demo@1234`.

| Username | Role | Hospital |
|---|---|---|
| `platform.admin` | platform_admin | — |
| `sunrise.admin` | hospital_admin | Sunrise Multispeciality (Demo) |
| `sunrise.reception` | receptionist | Sunrise |
| `sunrise.nurse` | nurse | Sunrise |
| `dr.mehta` | doctor (General Medicine) | Sunrise |
| `dr.rao` | doctor (Cardiology) | Sunrise |
| `lakeview.admin` | hospital_admin | Lakeview Community Hospital (Demo) |

Patients: any valid mobile number works via OTP; seeded demo patient phone `9876500001`.
