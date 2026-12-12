# MediFlow AI

MediFlow AI is a multi-role platform for running a hospital outpatient department (OPD). It covers hospital discovery, simulated booking, front-desk check-in with consent, nurse triage with an advisory risk score, a priority queue, doctor consultation and prescriptions, a patient portal, welfare-scheme guidance, hospital administration and platform administration.

> **Demo environment.** Every hospital, clinician, patient, appointment, metric and scheme result is **synthetic**. No real bookings, payments, SMS/WhatsApp messages or hospital integrations exist. AI output is **advisory only**, and the doctor makes every diagnostic and prescribing decision. This project holds no HIPAA, DISHA, ABDM or other compliance certification.

The requirements baseline is `MEDI_FLOW_AI_FINALIZED_MASTER_DOCUMENTATION.pdf`. The API contract is in [`docs/API.md`](docs/API.md).

## Quick start

Prerequisites: [uv](https://docs.astral.sh/uv/) and Node 20+. Everything used is free and open source.

```bash
./dev.sh          # installs deps on first run, seeds the DB, starts API :8000 + web :3000
```

Or run each part separately:

```bash
# API
cd backend
uv sync
.venv/bin/python -m app.seed            # migrate + load synthetic data (use --reset to start over)
.venv/bin/uvicorn app.main:app --reload --port 8000
# Interactive API docs: http://localhost:8000/docs

# Web
cd frontend
cp .env.example .env.local
npm install && npm run dev               # http://localhost:3000
```

Run the tests with `cd backend && .venv/bin/pytest -q`.

## Demo accounts

Every staff password is `Demo@1234`.

| Username | Role | Hospital |
|---|---|---|
| `platform.admin` | Platform Super Admin | none (platform level) |
| `sunrise.admin` | Hospital Admin | Sunrise Multispeciality (Demo), Hyderabad |
| `sunrise.reception` | Receptionist | Sunrise |
| `sunrise.nurse` | Nurse | Sunrise |
| `dr.mehta` / `dr.rao` / `dr.iyer` / `dr.khan` | Doctors | Sunrise |
| `lakeview.admin`, `lakeview.reception`, `lakeview.nurse`, `dr.patil`, `dr.deshmukh` | Lakeview staff | Lakeview Community (Demo), Pune |
| `greenfield.admin`, `dr.sharma` | Greenfield staff | Greenfield Care (Demo), Delhi |

Patients sign in with any 10-digit Indian mobile number. No SMS is sent, so in demo mode the OTP appears on screen. `9876500001` (Asha) has a past signed prescription. The Sunrise queue is pre-loaded with five patients at different stages, one of them an emergency.

## Architecture

```
frontend/  Next.js (App Router) + TypeScript + Tailwind ── REST/JSON ──▶ backend/
backend/   FastAPI · SQLAlchemy 2 · Alembic · SQLite by default (PostgreSQL via MEDIFLOW_DATABASE_URL)
  app/routers/    public, auth, patient, reception, clinical (queue/nurse/doctor), admin, platform
  app/services/   triage.py (NEWS2-inspired advisory), queue.py (priority + OCC), eligibility.py
  app/deps.py     auth + role guards (server-side; the UI only mirrors them)
  alembic/        schema migrations (create_all is used only by tests)
```

### Rules enforced in code (and covered by tests)

- **Six separate roles.** Each role has its own guard on every route. The Platform Super Admin has no clinical or patient-record routes. Hospital Admins manage receptionists, nurses and doctors only within their own hospital. Only the platform creates or deactivates Hospital Admins.
- **Tenant isolation.** Every hospital-scoped query filters by the caller's hospital. A record from another hospital returns 404, not 403, so its existence isn't revealed. Patients are visible to a hospital only after registration or booking links them (an exact mobile-number match is the one exception).
- **Doctor is the final clinical authority.** Only the consulting doctor can write diagnoses and prescriptions or sign. Signing requires a diagnosis. It also requires the doctor to explicitly accept, modify or reject the advisory triage, with a note for modify or reject. A signed consultation is immutable. Patients never see drafts.
- **Triage is advisory and can abstain.** NEWS2-inspired scoring abstains when a vital sign is missing or implausible. Deterministic red-flag rules (stroke signs, cardiac chest pain, SpO2 below 90, aggregate score of 7 or more, and others) escalate even when the score abstains. Emergency status is sticky: a calmer reading later never clears it. The scoring is **not clinically validated**.
- **Queue.** Emergencies always go first. Everyone else is ordered by `severity + wait/5 min` so low-priority patients aren't starved. The reason for each position is shown. Updates use optimistic concurrency (version checks, 409 on conflict), and every change is written to an immutable `QueueEvent` history.
- **Security basics.** Passwords are hashed with bcrypt. Logins have a generic failure message and per-username lockout. OTPs are HMAC-hashed, single-use, expire after 5 minutes, lock after 5 wrong attempts and are limited to 3 requests per 10 minutes. JWTs expire after 60 minutes. Deactivation takes effect on the next request. Every error uses one envelope with a request ID. Access logs record only path and status, never patient data.
- **Audit trail.** Sign-ins, registrations, check-ins with consent, triage, AI review decisions, signing, staff and department changes and every platform action are recorded with actor, role, hospital and timestamp. No clinical text goes into the audit detail.
- **Idempotency.** Retried booking and check-in requests carrying the same `Idempotency-Key` header don't create duplicates.

## Status

| Area | Status |
|---|---|
| Backend API (56 endpoints), migrations, seed, 38 tests | **Built and passing** |
| Web app: homepage, discovery, welfare, patient portal, staff workspaces, admin and platform consoles | See `frontend/`. Built against the live API. |
| Welfare schemes (PM-JAY, Delhi Arogya Kosh, Jan Aushadhi) | Simplified demo summaries, **not checked against official sources**. Guidance only, never an entitlement decision. |
| Notifications | In-app demo inbox only. No SMS, WhatsApp or push. |
| Payments and plan billing | Plan prices are simulated. No billing. |
| Real-time queue (WebSocket/Valkey), Celery outbox relay, ML triage, hybrid search | Not started (Stage 4). The UI polls every 10 s. |
| ABDM/FHIR, IPD, telemedicine, pharmacy/LIS/RIS | Out of scope (deferred). |
| Production hardening (TLS, secrets management, RLS, monitoring, backups) | Not started (Stage 6). **Do not use with real patient data.** |

## Decisions that need owner approval

These are recorded as recommendations, not assumptions:

1. **Welfare scheme content.** The criteria must be reviewed against official sources and dated before anyone relies on them.
2. **Triage thresholds.** The red-flag list and score bands need review by a clinician.
3. **Where to deploy.** Hosting has costs. Free-tier options exist, for example Render or Fly for the API and Vercel for the web app.
4. **SMS provider for real OTP.** This is a paid service and needs a consent and DLT registration review.
