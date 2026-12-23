# MEDI-FLOW(AI)

**An Intelligent Multi-Hospital Outpatient Department (OPD) Management & Multilingual Patient Assistance Platform**

> **Academic & Demonstration Notice:** MEDI-FLOW(AI) is a final-year B.Tech software engineering project. Public hospital directory listings are imported from OpenStreetMap (`ODbL 1.0`), medicine terminology from NLM RxNorm (`Public Domain`), and government welfare scheme summaries from official Indian government portals. All patient records, clinician accounts, appointments, queues, vitals, lab orders, and prescriptions are **synthetic/simulated**. AI outputs (triage scoring, clinical summaries, and patient chat) are **advisory only**—licensed clinicians retain full diagnostic and prescribing authority. This platform is not connected to any live hospital and holds no HIPAA, DISHA, or ABDM certification.

---

## Table of Contents

- [1. Project Overview](#1-project-overview)
- [2. Technology Stack](#2-technology-stack)
- [3. Complete Feature Documentation (All Six Roles)](#3-complete-feature-documentation-all-six-roles)
- [4. Clinical, Queue & AI Intelligence](#4-clinical-queue--ai-intelligence)
- [5. System Architecture & API Surface](#5-system-architecture--api-surface)
- [6. Database, 4-Layer Data Provenance & Dataset Register](#6-database-4-layer-data-provenance--dataset-register)
- [7. Installation & Setup Guide](#7-installation--setup-guide)
- [8. Project Structure](#8-project-structure)
- [9. End-to-End Application Workflows](#9-end-to-end-application-workflows)
- [10. Security, RBAC & Privacy Controls](#10-security-rbac--privacy-controls)
- [11. Testing & Verification](#11-testing--verification)
- [12. Known Limitations & Future Enhancements](#12-known-limitations--future-enhancements)
- [13. Project Information](#13-project-information)

---

## 1. Project Overview

### Problem Statement
Hospital outpatient departments (OPDs) often operate with disconnected workflows across front desks, nursing stations, consultation rooms, and patient waiting areas. Common operational bottlenecks include:
- Unpredictable wait times and opaque queue ordering that frustrate patients.
- Manual triage prioritization without standardized physiological scoring or automatic red-flag escalation.
- Language barriers for regional patients navigating English-only hospital portals.
- Lack of immutable audit trails and optimistic concurrency when multiple staff members update the same patient queue simultaneously.

### Objectives & Proposed Solution
**MEDI-FLOW(AI)** unifies OPD operations into a single multi-tenant platform with six strictly isolated role-based interfaces:
1. **Deterministic, Explainable Priority Queueing:** Orders patients using severity points plus wait-time aging (`severity + wait/5 min`) with a sticky emergency bypass, late-arrival placement rules, and optimistic concurrency (`version` checks).
2. **Safety-First Advisory Triage:** Implements a NEWS2-inspired scoring engine (`news2-inspired-0.1`) that explicitly abstains on missing/implausible vitals while running independent deterministic red-flag rules.
3. **Multilingual Patient Portal & AI Assistant:** Supports **English**, **Telugu (తెలుగు)**, **Hindi (हिन्दी)**, and **Tamil (தமிழ்)** across the Patient UI, paired with a floating, draggable, and resizable **MEDI-FLOW AI Assistant**.
4. **Transparent 4-Layer Data Architecture:** Clearly separates real public reference datasets from synthetic clinical records and simulated hospital operations using row-level provenance metadata.

### Target Users & Scope
- **Patients:** Hospital/doctor discovery, simulated booking, live token & queue tracking, printable signed prescriptions, welfare scheme pre-screening, and multilingual AI assistance.
- **Hospital Staff:** Receptionists, Nurses, Doctors, and Hospital Administrators scoped strictly to their assigned hospital.
- **Platform Operators:** Platform Super Administrators managing hospital onboarding, verification, subscription plans, support tickets, and dataset import logs.

---

## 2. Technology Stack

| Layer | Technology / Library | Verified Version / Details |
|---|---|---|
| **Frontend Framework** | Next.js (App Router, Turbopack) | `16.5.1` |
| **UI Library** | React & React DOM | `19.3.1` |
| **Language** | TypeScript | `^5` |
| **Styling & Icons** | Tailwind CSS (`@tailwindcss/turbopack`), `lucide-react` | `4.3.3`, `^1.91.0` |
| **Typography** | `Inter`, `JetBrains Mono`, `Instrument Serif`, `Noto Sans` (Telugu, Devanagari, Tamil) | Loaded via `next/font/google` |
| **Backend Framework** | FastAPI (Python `>=3.12`) | `0.168.0` |
| **ASGI Server** | Uvicorn | `0.56.0` |
| **ORM & Migrations** | SQLAlchemy 2, Alembic | `2.0.59`, `1.20.1` |
| **Validation & Config** | Pydantic, `pydantic-settings` | `2.14.4`, `2.16.4` |
| **Database** | SQLite (`mediflow.db` default); PostgreSQL-ready via `psycopg[binary]` | `3.3.10` (`psycopg`) |
| **Authentication** | PyJWT (HS256, 60-min TTL), `bcrypt` | `2.15.1`, `5.1.0` |
| **HTTP Client** | `httpx` (public APIs & optional Ollama integration) | `0.29.0` |
| **AI / NLU** | Built-in multilingual NLU (`mediflow-nlu-v1`), NEWS2-inspired rules (`news2-inspired-0.1`), optional local **Ollama** (`qwen2.5:7b`) | Configured via `MEDIFLOW_AI_PROVIDER` |
| **Testing & Linting** | `pytest`, FastAPI `TestClient`, `tsc --noEmit`, ESLint | `pytest 9.2.0`, `eslint ^10` |

---

## 3. Complete Feature Documentation (All Six Roles)

| Role | Primary Routes | Core Capabilities |
|---|---|---|
| **1. Patient** | `/patient`, `/patient/login`, `/patient/book`, `/patient/visits`, `/patient/profile`, `/hospitals`, `/welfare` | OTP login, profile & language preference, public & demo hospital discovery, doctor discovery, simulated booking (with `Idempotency-Key`), live token & queue card (10s polling), demo notifications, printable signed prescriptions, welfare scheme pre-screener, and draggable/resizable multilingual AI Assistant. |
| **2. Receptionist** | `/staff/reception`, `/staff/queue` | Patient search (name, phone, MRN, exact 10-digit mobile match), walk-in registration, consent capture (treatment + data processing), appointment & walk-in check-in, department-prefixed token generation, `is_late_arrival` queue placement, and live queue monitoring with dynamic `estimated_wait_minutes`. |
| **3. Nurse** | `/staff/nurse`, `/staff/nurse/[encounterId]`, `/staff/queue` | Prioritized triage worklist, 7-parameter vitals form (RR, SpO₂, O₂, systolic BP, HR, temp, AVPU), structured symptom picker with red-flag indicators, real-time advisory triage preview, nursing notes, and one-click emergency escalation with OCC version checks. |
| **4. Doctor** | `/staff/doctor`, `/staff/doctor/[encounterId]`, `/staff/queue` | Doctor-scoped live queue (assigned + unassigned department patients + emergencies), call/start consultation workflow, patient history & vitals review, advisory AI clinical summary (`conditions`, `allergies`, `vitals`), mandatory AI triage review (`accepted`/`modified`/`rejected`), digital prescription editor, simulated lab/imaging orders, and immutable consultation signing. |
| **5. Hospital Admin** | `/staff/admin`, `/staff/admin/staff`, `/staff/admin/departments`, `/staff/admin/audit`, `/staff/admin/support` | Hospital-scoped daily metrics (check-ins, waiting, in-consultation, completed, emergencies, avg wait, department breakdown), staff & doctor lifecycle management (respecting plan `max_doctors`), department management, hospital-scoped audit log viewer, and support ticket submission. |
| **6. Platform Super Admin** | `/platform`, `/platform/hospitals`, `/platform/plans`, `/platform/support`, `/platform/audit` | Platform-wide metrics, hospital onboarding & status transitions (`pending` / `verified` / `suspended`), hospital admin account provisioning, simulated subscription plan management (`STARTER`, `STANDARD`, `PREMIUM`), support ticket resolution, global audit logs, and dataset `import_runs` monitoring. *(No clinical/patient routes by design.)* |

---

## 4. Clinical, Queue & AI Intelligence

### A. Deterministic Priority Queue (`app/services/queue.py`)
- **Ordering Rule:** Emergencies always sort first (ordered by `emergency_at` escalation timestamp). Non-emergency waiting patients are ordered by:
  $$\text{Priority Score} = \text{Severity Points} + \left\lfloor \frac{\text{Wait Minutes}}{5} \right\rfloor$$
  where severity points are `high: 30`, `medium: 20`, `review: 15`, `low: 5`, `untriaged: 0`.
- **Late-Arrival Handling:** Check-ins flagged with `is_late_arrival=true` include a tie-breaker flag so they never jump ahead of already-waiting patients of equal priority, and are recorded as `late_arrival_checked_in` in `queue_events`.
- **Optimistic Concurrency (OCC):** `QueueEntry.version` prevents race conditions between nurses, doctors, and receptionists, returning `409 Conflict` (`stale_version`) on stale updates.
- **Dynamic Wait Estimation:** `estimated_wait_minutes` computes remaining wait based on queue rank and stage (`waiting_triage` vs. `waiting_doctor`).

### B. NEWS2-Inspired Advisory Triage (`app/services/triage.py`)
- Scores respiratory rate, SpO₂ (scale 1), supplemental oxygen, systolic BP, heart rate, temperature, and AVPU consciousness.
- **Safe Abstention:** If any vital sign is missing or physiologically implausible, the engine abstains from computing a numeric score (`status: "abstained"`) instead of guessing.
- **Independent Red-Flag Rules:** Evaluates critical symptoms (e.g., radiating chest pain, severe breathlessness, facial droop, stroke signs, seizure, unresponsive, anaphylaxis, SpO₂ < 90%) regardless of whether the numeric score abstained.
- **Sticky Emergency Status:** Once marked `emergency=true`, a calmer vital reading later never automatically de-escalates the patient.

### C. MEDI-FLOW AI Patient Assistant (`app/services/assistant.py`, `AiAssistantWidget.tsx`)
- **10 Supported Query Categories:** Hospital discovery, doctor discovery, appointment booking/cancellation/status, live token & queue position, prescription & abbreviation explanations (`OD`, `BD`, `TDS`, `HS`, `SOS`, `AC`, `PC`), medical reports & visit history, general health education, government welfare schemes, MediFlow navigation help, and patient support.
- **Conversational Context & Confirmation:** Remembers `last_hospitals`, `last_doctors`, `last_appointments`, and `pending_action` across turns. Appointment bookings and cancellations **always** require explicit confirmation before executing database mutations.
- **Multilingual Support (`en`, `te`, `hi`, `ta`):** Understands and replies in the patient's selected language; preserves exact clinical terms (medicine names, doctor names, hospital names).
- **Server-Side Daily Quota & Emergency Bypass:** Enforces `30` non-emergency messages per day (resetting at midnight IST). Emergency symptom detection runs **before** the quota check and immediately returns `112` emergency guidance even at `0` remaining queries.
- **Optional Local LLM Phrasing:** Uses built-in tool-grounded NLU (`mediflow-nlu-v1`) by default and automatically enhances phrasing with local **Ollama** (`qwen2.5:7b`) when available—never granting the LLM direct database access.

### D. Planned AI Features (Not Yet Implemented)
- ML-based triage models, automated LLM ICD-11 coding suggestions, and vector/RAG search over external medical literature (Stage 4).

---

## 5. System Architecture & API Surface

```mermaid
flowchart LR
  UI["Next.js 16 Frontend (:3000)\n6 Role Interfaces + Multilingual i18n + AI Widget"]
  API["FastAPI Backend (:8000)\nREST/JSON + JWT/RBAC + OCC + Audit"]
  DB[("SQLite / PostgreSQL\n4-Layer Schema")]
  PUB["Public Reference APIs\nOverpass / Nominatim / RxNorm / ICD-11"]
  LLM["Optional Local Ollama\n(:11434 · qwen2.5:7b)"]

  UI <-->|"Bearer JWT · /api/v1/*"| API
  API <--> DB
  API -->|"CLI Ingest"| PUB
  API -.->|"Optional Phrasing"| LLM
```

### Key API Route Groups (`/api/v1`, see `docs/API.md`)
- **Public & Reference:** `GET /health`, `GET /meta/symptoms`, `GET /public/hospitals`, `GET /public/hospitals/{id}`, `GET /public/doctors`, `GET /public/cities`, `GET /public/schemes`, `POST /public/schemes/check`, `GET /public/diseases`, `GET /public/medicines`, `GET /public/provenance`.
- **Auth:** `POST /auth/staff/login`, `POST /auth/patient/otp/request`, `POST /auth/patient/otp/verify`, `GET /auth/me`.
- **Patient & AI:** `GET/PATCH /patient/me`, `GET/POST /patient/appointments`, `POST /patient/appointments/{id}/cancel`, `GET /patient/visits`, `GET /patient/notifications`, `POST /patient/notifications/{id}/read`, `GET /patient/ai/status`, `GET /patient/ai/conversation`, `POST /patient/ai/conversations/new`, `POST /patient/ai/chat`, `POST /patient/ai/confirm`.
- **Reception & Queue:** `GET/POST /reception/patients`, `GET /reception/appointments`, `GET /reception/doctors`, `GET /reception/departments`, `GET/POST /reception/encounters`, `GET /queue`, `GET /queue/{entry_id}/events`.
- **Nurse & Doctor:** `GET /nurse/worklist`, `GET /nurse/encounters/{id}`, `POST /triage/preview`, `POST /nurse/encounters/{id}/triage`, `POST /nurse/encounters/{id}/escalate`, `GET /doctor/queue`, `GET /doctor/encounters/{id}`, `GET /doctor/encounters/{id}/ai-summary`, `GET/POST /doctor/encounters/{id}/orders`, `POST /doctor/queue/{entry_id}/call`, `POST /doctor/encounters/{id}/start`, `POST /doctor/encounters/{id}/ai-review`, `PUT /doctor/encounters/{id}/consultation`, `POST /doctor/encounters/{id}/sign`.
- **Hospital Admin & Platform:** `/hospital-admin/*`, `/support/*`, `/platform/*` (including `GET /platform/import-runs`).

---

## 6. Database, 4-Layer Data Provenance & Dataset Register

All schema changes are managed via reversible Alembic migrations (`backend/alembic/versions/`):
1. **Layer 1 — Raw Imported Datasets:** `import_runs`, `raw_hospital_imports` (raw JSON payloads, source license, fetch/insert/dedup counts).
2. **Layer 2 — Normalized Public Reference Datasets (`data_origin="public_reference"`):** `hospitals` (marked `operational_integration_status="directory_only"`), `disease_references`, `medicine_references` (`india_market_verified=False`), `welfare_schemes`.
3. **Layer 3 — Synthetic Clinical Datasets (`data_origin="synthetic"`):** `patients`, `users` (demo clinicians/staff), `patient_conditions`, `patient_allergies` (including Synthea FHIR R4 & CSV parsers).
4. **Layer 4 — Simulated Operational Datasets (`data_origin="simulated"`):** `appointments`, `encounters`, `triage_assessments`, `queue_entries`, `queue_events`, `consultations`, `prescription_items`, `clinical_orders`, `notifications`.

### Verified Dataset Register (Current `mediflow.db`)
| Dataset | Origin | Source & License | Verified Count |
|---|---|---|---|
| **Public Hospitals (Hyderabad / Telangana)** | `public_reference` | OpenStreetMap (Overpass / Nominatim), `ODbL 1.0` | **49** (`1` deduplicated) |
| **Medicine References** | `public_reference` | NLM RxNorm REST API, `NLM Public Domain` *(US-centric)* | **900** (`922` fetched, `22` deduped) |
| **Government Welfare Schemes** | `public_reference` | `pmjay.gov.in`, `janaushadhi.gov.in`, `aarogyasri.telangana.gov.in`, `health.delhi.gov.in` | **4** (`PMJAY`, `PMBJP`, `AAROGYASRI_TG`, `DAK`) |
| **WHO ICD-11 Diseases** | `public_reference` | WHO ICD-11 API (`id.who.int`) | **0** *(requires `MEDIFLOW_ICD11_CLIENT_ID` & `SECRET`; no fake codes fabricated)* |
| **Demo / Simulated Hospitals** | `simulated` | MediFlow Demo Environments | **20** |
| **Departments** | `public_reference` / `simulated` | Public & demo hospital departments | **168** |
| **Synthetic Doctors** | `synthetic` | MediFlow India Synthetic Generator | **100** |
| **Synthetic Patients** | `synthetic` | MediFlow India Synthetic Generator | **5,000** |
| **Simulated Appointments** | `simulated` | MediFlow Ops Simulator | **10,000** |
| **Simulated Queue Events** | `simulated` | MediFlow Ops Simulator | **20,001** |

---

## 7. Installation & Setup Guide

### Prerequisites
- **Python 3.12+** and [`uv`](https://docs.astral.sh/uv/) (or existing `.venv`)
- **Node.js 20+** and `npm`
- *(Optional)* **Ollama** for local LLM response phrasing (`ollama pull qwen2.5:7b`)

### 1. Environment Variables
Copy the example files (local demo defaults work without modification):

```bash
# Backend
cp MediFlow/backend/.env.example MediFlow/backend/.env

# Frontend
cp MediFlow/frontend/.env.example MediFlow/frontend/.env.local
```

| File | Variable | Default | Purpose |
|---|---|---|---|
| `backend/.env` | `MEDIFLOW_DATABASE_URL` | `sqlite:///./mediflow.db` | SQLite or PostgreSQL connection string |
| `backend/.env` | `MEDIFLOW_DEMO_MODE` | `true` | Enables demo OTP display and `X-Demo-Mode` header |
| `backend/.env` | `MEDIFLOW_JWT_SECRET` | `dev-only-change-me...` | HS256 signing key (change in production) |
| `backend/.env` | `MEDIFLOW_AI_DAILY_QUERY_LIMIT` | `30` | Non-emergency patient AI messages/day |
| `backend/.env` | `MEDIFLOW_AI_PROVIDER` | `auto` | `auto`, `ollama`, or `local` |
| `backend/.env` | `MEDIFLOW_ICD11_CLIENT_ID` / `SECRET` | `""` | Optional WHO ICD-11 OAuth2 credentials |
| `frontend/.env.local` | `NEXT_PUBLIC_API_URL` | `http://localhost:8000/api/v1` | Backend API base URL |

### 2. Backend Startup
**Windows PowerShell:**
```powershell
cd .\MediFlow\backend
.\.venv\Scripts\python -m alembic upgrade head
.\.venv\Scripts\python -m app.seed
.\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```
**Linux / macOS:**
```bash
cd MediFlow/backend
uv sync
.venv/bin/python -m alembic upgrade head
.venv/bin/python -m app.seed
.venv/bin/uvicorn app.main:app --reload --port 8000
```
*(Optional)* To re-run public imports and synthetic dataset generation: `python -m app.ingest` (or `--public-only`).  
Interactive API docs: `http://localhost:8000/docs`.

### 3. Frontend Startup
```bash
cd MediFlow/frontend
npm install
npm run dev
```
Open `http://localhost:3000`.

### 4. Demo Accounts
All seeded staff accounts use password **`Demo@1234`**:
- **Platform Super Admin:** `platform.admin`
- **Sunrise Multispeciality (Hyderabad):** `sunrise.admin`, `sunrise.reception`, `sunrise.nurse`, `dr.mehta`, `dr.rao`, `dr.iyer`, `dr.khan`
- **Lakeview Community (Pune):** `lakeview.admin`, `lakeview.reception`, `lakeview.nurse`, `dr.patil`, `dr.deshmukh`
- **Greenfield Care (Delhi):** `greenfield.admin`, `dr.sharma`
- **Patient Portal:** Any valid 10-digit Indian mobile number (e.g., `9876500001` for Asha, who has a past signed prescription).

---

## 8. Project Structure

```text
MediFlow/
├── dev.sh                        # Combined Linux/macOS dev launcher
├── docs/API.md                   # v1 REST API contract
├── backend/
│   ├── alembic/versions/         # Schema migrations (initial, AI/i18n, provenance)
│   ├── app/
│   │   ├── main.py               # FastAPI app, CORS, X-Request-ID, access logging
│   │   ├── config.py             # Pydantic settings (MEDIFLOW_*)
│   │   ├── models.py             # SQLAlchemy 2 ORM models & 4-layer provenance tables
│   │   ├── schemas.py            # Request validation schemas
│   │   ├── serializers.py        # Response serializers
│   │   ├── deps.py               # JWT & RBAC dependencies
│   │   ├── audit.py              # AuditEvent logger
│   │   ├── seed.py               # Base demo seed script
│   │   ├── ingest.py             # Public data importer & synthetic generator CLI
│   │   ├── routers/              # public, auth, patient, ai, reception, clinical, admin, platform
│   │   └── services/             # triage, queue, eligibility, assistant, importers, synthetic_gen
│   └── tests/                    # 6 pytest suites (47 tests)
└── frontend/
    └── src/
        ├── app/                  # Next.js App Router pages for all 6 roles & public views
        ├── components/           # Role workspaces, clinical boards, AI widget, UI primitives
        ├── lib/                  # api.ts, session.ts, hooks.ts, i18n.tsx, format.ts
        └── locales/              # JSON translations: en, te, hi, ta
```

---

## 9. End-to-End Application Workflows

1. **Discovery & Simulated Booking:** Patient browses `/hospitals` (public directory entries clearly badged as `Public directory` and non-connected), selects a verified demo hospital, and submits a simulated booking on `/patient/book`.
2. **Front-Desk Check-In:** Receptionist searches the patient on `/staff/reception`, captures treatment/data consent, sets `is_late_arrival` if late, and issues a queue token.
3. **Nurse Triage:** Nurse opens the patient from `/staff/nurse`, records vitals & symptoms, previews the NEWS2-inspired advisory score, and submits triage (or triggers emergency bypass).
4. **Doctor Consultation & Signing:** Doctor calls the patient on `/staff/doctor`, inspects vitals, history, and advisory AI summary, enters diagnosis/prescription/lab orders, explicitly reviews the AI triage decision, and signs the immutable consultation.
5. **Patient Portal Follow-Up:** Patient views live token updates on `/patient`, reads notifications, and prints signed prescriptions on `/patient/visits`.
6. **Hospital & Platform Administration:** Hospital Admin manages staff, departments, and hospital metrics (`/staff/admin`), while Platform Super Admin manages hospital verification, plans, support tickets, and `import_runs` (`/platform`).

---

## 10. Security, RBAC & Privacy Controls

- **Server-Side Role & Tenant Guards:** Every protected endpoint enforces `require_roles` or `require_staff_of_hospital`. Cross-hospital lookups return `404` to avoid leaking record existence.
- **Credential & OTP Hardening:** Staff passwords are hashed with `bcrypt`; patient OTPs are HMAC-hashed, single-use, expire in 5 minutes, lock after 5 wrong attempts, and rate-limit to 3 requests per 10 minutes.
- **Privacy-Safe Access Logs:** Middleware logs HTTP method, path, status, latency, and `X-Request-ID` only—never query strings, request bodies, or clinical text.
- **AI Privacy & Safety:** Patient AI endpoints strictly filter by the authenticated `patient_id` and block prompt-injection or cross-patient queries.

---

## 11. Testing & Verification

### Backend (`pytest`)
Run from `MediFlow/backend`:
```bash
.venv/bin/pytest -q
```
Verified **47 passed, 0 failed** across 6 test suites:
- `test_auth_rbac.py` — Staff/patient auth, OTP limits, and 6-role RBAC isolation.
- `test_opd_flow.py` — Complete OPD workflow (booking → check-in → triage → consultation → sign).
- `test_queue_priority.py` — Priority scoring, aging, OCC (`409`), and sticky emergency bypass.
- `test_triage.py` — NEWS2-inspired scoring, missing/implausible vital abstention, and red-flag rules.
- `test_ai_assistant.py` — 10 query categories, `en`/`te`/`hi`/`ta`, booking confirmation, 30/day limit, emergency bypass, and patient isolation.
- `test_provenance_and_ops.py` — Reference APIs, provenance fields, late-arrival ordering, doctor lab orders, and advisory summary.

### Frontend (`tsc` + `next build`)
```bash
cd MediFlow/frontend
npx tsc --noEmit
npm run lint
npm run build
```
Verified `tsc --noEmit` and `next build` pass with **0 errors** across all 29 routes.

---

## 12. Known Limitations & Future Enhancements

- **Real-Time Push:** UI currently polls every 10s–30s; WebSockets / Server-Sent Events (Stage 4) are planned.
- **Notifications & OTP:** In-app demo inbox and on-screen demo OTP only; production SMS/WhatsApp integration requires a DLT-registered provider.
- **WHO ICD-11 Live Sync:** Requires `MEDIFLOW_ICD11_CLIENT_ID` and `MEDIFLOW_ICD11_CLIENT_SECRET` in `backend/.env`.
- **Production Hardening:** TLS termination, PostgreSQL Row-Level Security (RLS), secrets management, and automated backups (Stage 6) are not yet configured.

---

## 13. Project Information

- **Project Name:** MEDI-FLOW(AI)
- **Academic Context:** Final-Year B.Tech Project
- **Open Data & Standards Acknowledgements:** OpenStreetMap (`ODbL 1.0`), NLM RxNorm (`Public Domain`), WHO ICD-11 API, Synthea (`Apache 2.0`), National Health Authority (AB PM-JAY), and Department of Pharmaceuticals (PMBJP).
