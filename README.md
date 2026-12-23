# MEDI-FLOW(AI)

**An Intelligent Multi-Hospital Outpatient Department (OPD) Management & Patient Assistance Platform**

> **Demonstration Environment Notice:** MEDI-FLOW(AI) is a final-year B.Tech academic project. Public hospital directory listings are sourced from open public datasets (OpenStreetMap), medicine terminology from NLM RxNorm, and government scheme summaries from official portals. All patient records, doctor accounts, appointments, queues, vitals, lab orders, and prescriptions are **synthetic/simulated**. AI outputs are **advisory only**—clinicians retain full diagnostic and prescribing authority. MEDI-FLOW(AI) is not connected to any real hospital and holds no HIPAA, DISHA, or ABDM certification.

---

## Table of Contents

- [1. Project Overview](#1-project-overview)
- [2. Technology Stack](#2-technology-stack)
- [3. Complete Feature Documentation (All Six Roles)](#3-complete-feature-documentation-all-six-roles)
- [4. AI Capabilities & Safety Architecture](#4-ai-capabilities--safety-architecture)
- [5. System Architecture](#5-system-architecture)
- [6. Database, Data Provenance & Management](#6-database-data-provenance--management)
- [7. Installation & Setup Guide](#7-installation--setup-guide)
- [8. Project Structure](#8-project-structure)
- [9. End-to-End Application Workflows](#9-end-to-end-application-workflows)
- [10. Security & Privacy](#10-security--privacy)
- [11. Testing](#11-testing)
- [12. Future Enhancements](#12-future-enhancements)
- [13. Project Information](#13-project-information)

---

## 1. Project Overview

### Description
**MEDI-FLOW(AI)** is a full-stack, multi-tenant hospital outpatient (OPD) operations and patient assistance platform. It coordinates the complete patient journey—from hospital discovery and appointment booking to front-desk check-in, nurse triage, priority queue management, doctor consultation, digital prescriptions, and post-visit follow-up—across six isolated role-based interfaces.

### Problem Statement
Outpatient departments frequently suffer from fragmented communication between front desks, nurses, doctors, and patients, resulting in:
- Unclear queue positions and unpredictable waiting times.
- Manual triage prioritization without standardized red-flag escalation.
- Language barriers for regional patients navigating digital healthcare portals.
- Lack of structured, auditable handoffs between reception, nursing, and consultation.

### Objectives & Proposed Solution
- **Deterministic, Fair Queueing:** Combine severity-based prioritization with wait-time aging (`severity + wait/5 min`) and sticky emergency bypasses so critical cases are seen immediately without starving routine patients.
- **Advisory Clinical Decision Support:** Provide a NEWS2-inspired triage engine that abstains on missing/implausible vitals, plus an advisory clinical summary in the doctor workspace.
- **Multilingual Patient Experience & AI Assistant:** Deliver full Patient UI localization in **English, Telugu, Hindi, and Tamil**, paired with a floating, draggable/resizable **MEDI-FLOW AI Assistant**.
- **Transparent Data Strategy:** Separate **real public reference data** (hospitals, RxNorm medicines, government schemes) from **synthetic clinical data** and **simulated hospital operations** with row-level provenance tracking.

### Target Users & Scope
- **Patients:** Discovery, booking, live token tracking, prescriptions, welfare schemes, and AI assistance.
- **Hospital Staff:** Receptionists, Nurses, Doctors, and Hospital Administrators within tenant-isolated hospital workspaces.
- **Platform Operators:** Platform Super Administrators managing hospital onboarding, verification, plans, and support.

---

## 2. Technology Stack

| Layer | Technology / Library | Version / Details |
|---|---|---|
| **Frontend Framework** | Next.js (App Router, Turbopack) | `16.5.1` |
| **UI Library** | React & React DOM | `19.3.1` |
| **Language** | TypeScript | `^5` |
| **Styling & Icons** | Tailwind CSS (`@tailwindcss/turbopack`), `lucide-react` | `4.3.3`, `^1.91.0` |
| **Typography** | `Inter`, `JetBrains Mono`, `Instrument Serif`, `Noto Sans` (Telugu, Devanagari, Tamil) | `next/font/google` |
| **Backend Framework** | FastAPI (Python `>=3.12`) | `0.168.0` |
| **ASGI Server** | Uvicorn | `0.56.0` |
| **ORM & Migrations** | SQLAlchemy 2, Alembic | `2.0.59`, `1.20.1` |
| **Validation & Config** | Pydantic, `pydantic-settings` | `2.14.4`, `2.16.4` |
| **Database** | SQLite (`mediflow.db` default); PostgreSQL-ready via `psycopg[binary]` | `3.3.10` (`psycopg`) |
| **Authentication** | PyJWT (HS256, 60-min TTL), `bcrypt` | `2.15.1`, `5.1.0` |
| **HTTP Client** | `httpx` (external public APIs & Ollama integration) | `0.29.0` |
| **AI / NLU** | Built-in multilingual NLU (`mediflow-nlu-v1`), NEWS2-inspired rules (`news2-inspired-0.1`), optional local **Ollama** (`qwen2.5:7b`) | Configurable via `MEDIFLOW_AI_PROVIDER` |
| **Testing** | `pytest`, FastAPI `TestClient`, TypeScript (`tsc --noEmit`), ESLint | `pytest 9.2.0`, `eslint ^10` |

---

## 3. Complete Feature Documentation (All Six Roles)

### 1. Patient Interface (`/patient/*`, `/hospitals/*`, `/welfare`)
- **Authentication & Profile:** Passwordless mobile OTP sign-in (in demo mode, the 6-digit OTP is displayed on screen; no SMS is sent), profile management (name, DOB, sex, address, preferred language), and auto-generated MRN (`MF-XXXXXX`).
- **Hospital & Doctor Discovery:** Search verified demo and public-directory hospitals by name, city, or department; view hospital details, addresses, coordinates, departments, and doctor profiles (specialty, qualifications, experience, languages, consultation fee).
- **Appointment Booking & Tracking:** Book simulated appointments up to 30 days ahead with idempotency protection, cancel booked appointments, and view upcoming bookings on the dashboard.
- **Live Token & Queue Tracking:** `ActiveVisitCard` polls every 10 seconds to display current token, queue rank, status (`waiting_triage`, `waiting_doctor`, `called`, `in_consultation`), and waiting time.
- **Notifications & Visits:** In-app demo notification inbox (unread count, mark-as-read) and visit history with expandable, print-friendly doctor-signed prescriptions.
- **Welfare Schemes (`/welfare`):** Browse government healthcare schemes (AB PM-JAY, PMBJP Jan Aushadhi, Rajiv Aarogyasri Telangana, Delhi Arogya Kosh) and run a stateless eligibility pre-screener.
- **Multilingual Support:** Instant switching across **English**, **Telugu (తెలుగు)**, **Hindi (हिन्दी)**, and **Tamil (தமிழ்)** from the login screen, top navigation bar, and profile settings (persisted to `patients.preferred_language`). Original clinical records (medicine names, doctor names, hospital names) are preserved accurately.
- **AI Patient Assistant:** Floating, draggable circular teal sparkle button and movable/resizable chat window (`localStorage` persisted position and size).

### 2. Receptionist Interface (`/staff/reception`, `/staff/queue`)
- **Centralized Front Desk:** Search linked patients by name, mobile, or MRN (with exact 10-digit mobile lookup for portal-registered patients) and register new walk-in patients.
- **Check-In & Consent Capture:** Verify treatment and data-processing consent, link appointments or create walk-in encounters, and issue department-prefixed queue tokens (e.g., `CAR-001`, `GEN-002`).
- **Late-Arrival Queue Handling:** Supports `is_late_arrival` flag during check-in; late-arriving patients are inserted after already-waiting patients of equal priority and logged as `late_arrival_checked_in`.
- **Live Queue Visibility:** View doctor-wise and department-wise queues with waiting, called, in-consultation, and completed statuses, priority reasons, and dynamic `estimated_wait_minutes`.

### 3. Nurse Interface (`/staff/nurse`, `/staff/nurse/[encounterId]`)
- **Triage Worklist:** Prioritized queue of patients awaiting triage or re-triage.
- **Vitals & Symptom Intake:** Record respiratory rate, SpO₂, supplemental oxygen, systolic BP, heart rate, temperature, AVPU consciousness, structured symptom codes (including red-flag symptoms), and nursing notes.
- **Live Advisory Triage Preview:** Real-time calculation of NEWS2-inspired risk band and red-flag alerts before submission.
- **Emergency Escalation:** One-click manual escalation (`POST /nurse/encounters/{id}/escalate`) with mandatory reason and optimistic concurrency version check (`409` on conflict).

### 4. Doctor Interface (`/staff/doctor`, `/staff/doctor/[encounterId]`)
- **Doctor Queue:** Filtered live queue for the signed-in doctor (assigned patients + unassigned patients in the doctor's department, plus emergency bypasses).
- **Patient Call & Consultation Lifecycle:** Call next patient (`called`), start consultation (`in_consultation`), save draft notes, and sign final consultation (`completed`).
- **Patient History & Vitals:** View nurse-recorded vitals, triage breakdown, chief complaint, and past signed consultations at the hospital.
- **AI-Assisted Clinical Summary:** `GET /api/v1/doctor/encounters/{id}/ai-summary` surfaces synthetic conditions, allergies, vitals summary, and triage priority as an advisory aid.
- **Mandatory AI Triage Review:** Before signing, the doctor must explicitly record `accepted`, `modified`, or `rejected` (with a note required for `modified`/`rejected`).
- **Digital Prescriptions & Clinical Orders:** Add structured prescription rows (drug, dose, frequency, duration, instructions), advice, follow-up date, and simulated lab/imaging orders (`POST /doctor/encounters/{id}/orders`). Signed records are immutable.

### 5. Hospital Admin Interface (`/staff/admin/*`)
- **Overview & Metrics:** Today's check-ins, waiting count, in-consultation count, completed visits, emergencies, average wait time, and department breakdown.
- **Staff & Doctor Management:** Create, update, activate/deactivate, and soft-remove receptionists, nurses, and doctors (enforcing plan `max_doctors` limits); configure doctor specialty, qualifications, experience, languages, consultation fee, and feature flags.
- **Departments, Audit & Support:** Manage active departments, inspect hospital-scoped audit events, update hospital contact details, and submit support tickets to the platform.

### 6. Platform Super Admin Interface (`/platform/*`)
- **Platform Metrics:** Global counts of hospitals by status, staff, patients, encounters, open support tickets, and plan distribution.
- **Hospital Lifecycle:** Onboard hospitals, transition status (`pending` → `verified` / `suspended`), and assign subscription plans.
- **Hospital Admin Management:** Create and activate/deactivate `hospital_admin` accounts.
- **Plans, Support & Provenance:** Manage simulated subscription plans (`STARTER`, `STANDARD`, `PREMIUM`), resolve hospital support tickets, inspect platform-wide audit logs, and review `import_runs` dataset provenance. (No clinical or patient-record routes exist on the platform role.)

---

## 4. AI Capabilities & Safety Architecture

### Implemented AI Components
1. **MEDI-FLOW AI Patient Assistant (`backend/app/services/assistant.py`, `frontend/src/components/patient/AiAssistantWidget.tsx`)**
   - **10 Supported Query Categories:** Hospital discovery, doctor discovery, appointment booking/cancellation/status, live token & queue position, prescription explanations (including `OD`/`BD`/`TDS`/`HS`/`SOS` terminology), medical reports & visit history, general health education, government welfare schemes, MediFlow app help, and patient support.
   - **Conversational Context & Confirmation:** Retains `last_hospitals`, `last_doctors`, `last_appointments`, and `pending_action` across turns; booking or cancelling always requires explicit patient confirmation before executing backend mutations.
   - **Multilingual NLU:** Understands and responds in English, Telugu, Hindi, and Tamil, automatically following the patient's selected UI language.
   - **Server-Side Quota & Emergency Bypass:** Enforces 30 non-emergency messages per day (resetting at midnight IST). Emergency symptom detection runs **before** the quota check and immediately directs the user to call **112**.
   - **LLM Grounding:** Uses built-in deterministic tool-grounded NLU (`mediflow-nlu-v1`) by default and optionally enhances phrasing via a local **Ollama** instance (`qwen2.5:7b`) without ever giving the LLM direct database access.
2. **Advisory Nurse Triage (`backend/app/services/triage.py`, `news2-inspired-0.1`)**
   - Scores 7 physiological parameters using NEWS2-inspired bands, abstains when vitals are missing or implausible, and evaluates independent red-flag rules.
3. **Doctor Advisory Clinical Summary (`GET /api/v1/doctor/encounters/{id}/ai-summary`)**
   - Summarizes synthetic conditions, allergies, vitals, and triage priority for clinician review.

### Planned / Not Implemented AI Capabilities
- ML-based triage models, automated ICD-11 coding suggestions via LLM, and vector/RAG search over external medical literature (Stage 4) are not implemented.

---

## 5. System Architecture

```text
+-----------------------------------------------------------------------+
|                        Next.js 16 Frontend (:3000)                    |
|  Patient Portal (i18n + AI Widget) | Staff Workspaces | Admin/Platform|
+-----------------------------------+-----------------------------------+
                                    | REST / JSON (Bearer JWT)
                                    v
+-----------------------------------------------------------------------+
|                         FastAPI Backend (:8000)                       |
|  Routers: public | auth | patient | ai | reception | clinical |       |
|           hospital-admin | platform                                   |
|  Services: triage | queue (OCC) | eligibility | assistant | importers |
+--------+--------------------------+--------------------------+--------+
         |                          |                          |
         v                          v                          v
+------------------+   +-------------------------+   +------------------+
| SQLite /         |   | Public Reference APIs   |   | Optional Local   |
| PostgreSQL DB    |   | Overpass / Nominatim    |   | Ollama (:11434)  |
| (4 Data Layers)  |   | NLM RxNorm / WHO ICD-11 |   | (qwen2.5:7b)     |
+------------------+   +-------------------------+   +------------------+
```

- **Authentication:** Staff sign in with username/password (`bcrypt`); patients sign in with 10-digit mobile + 6-digit HMAC-hashed OTP. Both receive a 60-minute HS256 JWT verified on every protected route via `app/deps.py`.
- **Tenant Isolation:** Every hospital-scoped query filters by `Principal.hospital_id`; cross-tenant lookups return `404` rather than `403`.

---

## 6. Database, Data Provenance & Management

MediFlow uses a 4-layer data architecture managed via Alembic migrations:

1. **Layer 1 — Raw Imported Datasets:** `import_runs`, `raw_hospital_imports` (stores raw JSON payloads, source license, and deduplication counts).
2. **Layer 2 — Normalized Reference Datasets (`data_origin="public_reference"`):** `hospitals` (public directory entries marked `operational_integration_status="directory_only"`), `disease_references` (WHO ICD-11), `medicine_references` (NLM RxNorm, marked `india_market_verified=False`), `welfare_schemes`.
3. **Layer 3 — Synthetic Clinical Datasets (`data_origin="synthetic"`):** `patients`, `users` (demo doctors/staff), `patient_conditions`, `patient_allergies`.
4. **Layer 4 — Simulated Operational Datasets (`data_origin="simulated"`):** `appointments`, `encounters`, `triage_assessments`, `queue_entries`, `queue_events`, `consultations`, `prescription_items`, `clinical_orders`, `notifications`.

---

## 7. Installation & Setup Guide

### Prerequisites
- **Python 3.12+** and [`uv`](https://docs.astral.sh/uv/) (or `.venv` virtual environment)
- **Node.js 20+** and `npm`
- *(Optional)* **Ollama** running locally for LLM response phrasing

### 1. Environment Configuration
Copy the example files (all defaults work out of the box for local demo mode):

```bash
# Backend (from MediFlow/backend)
cp .env.example .env

# Frontend (from MediFlow/frontend)
cp .env.example .env.local
```

**Backend Environment Variables (`backend/.env`):**
- `MEDIFLOW_DATABASE_URL`: `sqlite:///./mediflow.db` (or PostgreSQL URI)
- `MEDIFLOW_DEMO_MODE`: `true`
- `MEDIFLOW_JWT_SECRET`: Secret key for JWT signing (change outside local dev)
- `MEDIFLOW_AI_DAILY_QUERY_LIMIT`: `30`
- `MEDIFLOW_AI_PROVIDER`: `auto` (`auto` | `ollama` | `local`)
- `MEDIFLOW_OLLAMA_BASE_URL`: `http://localhost:11434`
- `MEDIFLOW_OLLAMA_MODEL`: `qwen2.5:7b`
- `MEDIFLOW_ICD11_CLIENT_ID` / `MEDIFLOW_ICD11_CLIENT_SECRET`: *(Optional)* WHO ICD-11 OAuth2 credentials

**Frontend Environment Variables (`frontend/.env.local`):**
- `NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1`

### 2. Backend Setup & Run
```bash
cd MediFlow/backend
uv sync                                  # or use existing .venv
.venv/bin/python -m alembic upgrade head # apply database migrations
.venv/bin/python -m app.seed             # load base demo accounts & queues
.venv/bin/python -m app.ingest           # optional: import public hospitals/RxNorm & synthetic scale data
.venv/bin/uvicorn app.main:app --reload --port 8000
```
On Windows PowerShell:
```powershell
cd .\MediFlow\backend
.\.venv\Scripts\python -m alembic upgrade head
.\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```
API documentation is available at `http://localhost:8000/docs`.

### 3. Frontend Setup & Run
```bash
cd MediFlow/frontend
npm install
npm run dev
```
Open `http://localhost:3000` in your browser.

### Demo Accounts
All seeded staff accounts use password **`Demo@1234`**:
- **Platform Admin:** `platform.admin`
- **Sunrise Hospital (Hyderabad):** `sunrise.admin`, `sunrise.reception`, `sunrise.nurse`, `dr.mehta`, `dr.rao`, `dr.iyer`, `dr.khan`
- **Patient Portal:** Any valid 10-digit Indian mobile number (e.g., `9876500001` for Asha, who has a past signed prescription).

---

## 8. Project Structure

```text
MediFlow/
├── dev.sh                        # Combined local dev startup script (Linux/macOS)
├── docs/API.md                   # REST API contract documentation
├── backend/
│   ├── alembic/versions/         # Reversible database migrations
│   ├── app/
│   │   ├── main.py               # FastAPI app, CORS, request ID & access logging
│   │   ├── config.py             # Pydantic settings (MEDIFLOW_* env vars)
│   │   ├── models.py             # SQLAlchemy 2 ORM models & provenance tables
│   │   ├── schemas.py            # Strict Pydantic request validation schemas
│   │   ├── serializers.py        # ORM-to-JSON serializers
│   │   ├── deps.py               # JWT auth & role/hospital RBAC guards
│   │   ├── audit.py              # AuditEvent writer (zero clinical text in details)
│   │   ├── seed.py               # Demo seed script
│   │   ├── ingest.py             # Public reference & synthetic dataset CLI
│   │   ├── routers/              # public, auth, patient, ai, reception, clinical, admin, platform
│   │   └── services/             # triage, queue, eligibility, assistant, importers, synthetic_gen
│   └── tests/                    # pytest integration & unit test suites
└── frontend/
    └── src/
        ├── app/                  # Next.js App Router pages for all 6 roles & public views
        ├── components/           # Role workspaces, clinical boards, AI widget, UI primitives
        ├── lib/                  # Typed API client (api.ts), session.ts, hooks.ts, i18n.tsx
        └── locales/              # JSON translations: en, te, hi, ta
```

---

## 9. End-to-End Application Workflows

1. **Discovery & Simulated Booking:** Patient searches hospitals (`/hospitals`), selects a demo hospital/department/doctor, and submits a simulated booking (`/patient/book`) with idempotency protection.
2. **Front-Desk Check-In:** Receptionist searches the patient (`/staff/reception`), captures treatment/data consent, marks `is_late_arrival` if applicable, and issues a queue token.
3. **Nurse Triage:** Nurse opens the patient from `/staff/nurse`, enters vitals and symptoms, previews the NEWS2-inspired advisory score, and submits triage (or triggers emergency bypass).
4. **Doctor Consultation & Signing:** Doctor calls the patient (`/staff/doctor`), reviews vitals, history, and advisory AI summary, records diagnosis/prescription/lab orders, explicitly reviews the AI triage decision, and signs the immutable consultation.
5. **Patient Follow-Up:** Patient tracks live queue updates on `/patient`, views notifications, and prints signed prescriptions on `/patient/visits`.
6. **Hospital & Platform Admin:** Hospital Admin manages staff/departments/metrics (`/staff/admin`), while Platform Admin oversees hospital verification, plans, support, and import provenance (`/platform`).

---

## 10. Security & Privacy

- **RBAC & Tenant Isolation:** Every route enforces server-side role guards (`require_roles`, `require_staff_of_hospital`) and hospital scoping.
- **Credential & OTP Protection:** Passwords use `bcrypt`; OTPs are HMAC-hashed, single-use, expire in 5 minutes, lock after 5 failed attempts, and rate-limit to 3 requests per 10 minutes. Staff logins enforce per-username attempt limits.
- **Privacy-Safe Logging:** Access logs record HTTP method, path, status, latency, and `X-Request-ID` only—never query strings, bodies, or clinical text.
- **AI Privacy:** Patient AI endpoints strictly filter by the authenticated `patient_id` and reject prompt-injection or cross-patient queries.

---

## 11. Testing

### Backend Tests (`pytest`)
Run the full backend test suite from `MediFlow/backend`:
```bash
.venv/bin/pytest -q
```
Test suites in `backend/tests/`:
- `test_auth_rbac.py` — Authentication, OTP limits, and 6-role RBAC boundaries.
- `test_opd_flow.py` — End-to-end OPD flow (booking → check-in → triage → consultation → sign).
- `test_queue_priority.py` — Deterministic priority, aging, optimistic concurrency (`409`), and emergency stickiness.
- `test_triage.py` — NEWS2-inspired scoring, abstention, and red-flag rules.
- `test_ai_assistant.py` — AI Patient Assistant categories, multilingual support, confirmation flow, daily limit, emergency bypass, and patient isolation.
- `test_provenance_and_ops.py` — Reference APIs, provenance fields, late-arrival queue ordering, clinical orders, and doctor advisory summary.

### Frontend Checks
```bash
cd MediFlow/frontend
npx tsc --noEmit
npm run lint
npm run build
```

---

## 12. Future Enhancements

- Real-time queue and token push updates via WebSockets / Server-Sent Events (replacing 10s polling).
- Production SMS/WhatsApp OTP delivery and background notification workers.
- PostgreSQL Row-Level Security (RLS), TLS termination, secrets management, and automated backups.
- Clinical validation of triage thresholds and official review of welfare scheme criteria.
- Optional ABDM / FHIR R4 live hospital integration and pharmacy/LIS/RIS connectors.

---

## 13. Project Information

- **Project Name:** MEDI-FLOW(AI)
- **Context:** Final-Year B.Tech Project
- **Acknowledgements & Data Sources:** OpenStreetMap (ODbL 1.0), NLM RxNorm, WHO ICD-11 API, Synthea (Apache 2.0), National Health Authority (AB PM-JAY), and Department of Pharmaceuticals (PMBJP).
