/**
 * Typed client for the MediFlow AI API (contract: docs/API.md, v1).
 * Types mirror the contract exactly. All data returned is synthetic demo data.
 */
import { clearSession, readSession } from "./session";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1"
).replace(/\/+$/, "");

/* ───────────────────────────── Shared shapes ───────────────────────────── */

export type StaffRole =
  | "receptionist"
  | "nurse"
  | "doctor"
  | "hospital_admin"
  | "platform_admin";
export type Role = "patient" | StaffRole;

export type Department = {
  id: number;
  hospital_id: number;
  name: string;
  is_active: boolean;
};

export type HospitalStatus = "pending" | "verified" | "suspended";

export type Hospital = {
  id: number;
  name: string;
  city: string;
  state: string;
  address: string;
  phone: string;
  status: HospitalStatus;
  plan_code: string | null;
  departments: Department[];
  is_demo: true;
};

export type Doctor = {
  id: number;
  full_name: string;
  hospital_id: number;
  hospital_name: string;
  department_id: number | null;
  department_name: string | null;
  specialty: string | null;
  qualifications: string | null;
  experience_years: number | null;
  languages: string[];
  consultation_fee: number | null;
  is_active: boolean;
  is_demo: true;
};

export type HospitalDetail = Hospital & { doctors: Doctor[] };

export type StaffUser = {
  id: number;
  username: string;
  full_name: string;
  role: StaffRole;
  hospital_id: number | null;
  department_id: number | null;
  is_active: boolean;
  specialty: string | null;
  qualifications: string | null;
  experience_years: number | null;
  languages: string[];
  consultation_fee: number | null;
  features: Record<string, boolean>;
  created_at: string;
};

export type Sex = "male" | "female" | "other";
export type LangCode = "en" | "te" | "hi" | "ta";

export type Patient = {
  id: number;
  full_name: string;
  phone: string;
  dob: string | null;
  sex: Sex | null;
  address: string | null;
  preferred_language?: LangCode;
  mrn: string;
  is_demo: true;
};

export type AppointmentStatus = "booked" | "checked_in" | "cancelled" | "completed";

export type Appointment = {
  id: number;
  patient_id: number;
  patient_name: string;
  hospital_id: number;
  hospital_name: string;
  department_id: number;
  department_name: string;
  doctor_id: number | null;
  doctor_name: string | null;
  slot_date: string;
  reason: string | null;
  status: AppointmentStatus;
  simulated: true;
  created_at: string;
};

export type Consciousness = "A" | "C" | "V" | "P" | "U";

export type Vitals = {
  resp_rate: number | null;
  spo2: number | null;
  on_oxygen: boolean | null;
  systolic_bp: number | null;
  heart_rate: number | null;
  temperature: number | null;
  consciousness: Consciousness | null;
};

export type RiskBand = "low" | "low_medium" | "medium" | "high";
export type SuggestedPriority = "emergency" | "high" | "medium" | "low" | "review";

export type TriageResult = {
  status: "scored" | "abstained";
  score: number | null;
  risk_band: RiskBand | null;
  components: { parameter: string; value: number | string | boolean; points: number }[];
  red_flags: { code: string; label: string }[];
  emergency: boolean;
  suggested_priority: SuggestedPriority;
  missing: string[];
  explanation: string[];
  limitations: string;
  engine_version: string;
};

export type QueueStatus =
  | "waiting_triage"
  | "waiting_doctor"
  | "called"
  | "in_consultation"
  | "completed"
  | "cancelled";

export type PriorityBand = "emergency" | "high" | "medium" | "low" | "review" | "untriaged";

export type QueueEntry = {
  id: number;
  encounter_id: number;
  token: string;
  patient_name: string;
  patient_id: number;
  department_id: number;
  department_name: string;
  doctor_id: number | null;
  doctor_name: string | null;
  status: QueueStatus;
  priority_band: PriorityBand;
  emergency: boolean;
  wait_minutes: number;
  rank: number | null;
  priority_reason: string;
  version: number;
  checked_in_at: string;
};

export type PrescriptionItem = {
  drug: string;
  dose: string;
  frequency: string;
  duration: string;
  instructions: string | null;
};

export type AiReviewDecision = "accepted" | "modified" | "rejected";

export type Consultation = {
  id: number;
  encounter_id: number;
  doctor_id: number;
  doctor_name: string;
  ai_review: { decision: AiReviewDecision; note: string | null; at: string } | null;
  diagnosis: string | null;
  notes: string | null;
  advice: string | null;
  follow_up_date: string | null;
  items: PrescriptionItem[];
  status: "draft" | "signed";
  signed_at: string | null;
};

export type EncounterStatus =
  | "checked_in"
  | "triaged"
  | "in_consultation"
  | "completed"
  | "cancelled";

export type Encounter = {
  id: number;
  patient: Patient;
  hospital_id: number;
  department_id: number;
  department_name: string;
  doctor_id: number | null;
  doctor_name: string | null;
  appointment_id: number | null;
  chief_complaint: string | null;
  status: EncounterStatus;
  consent: {
    treatment: boolean;
    data_processing: boolean;
    captured_by: string;
    captured_at: string;
  };
  vitals: Vitals | null;
  symptoms: string[];
  nurse_notes: string | null;
  triage: TriageResult | null;
  triaged_by: string | null;
  triaged_at: string | null;
  queue: QueueEntry | null;
  consultation: Consultation | null;
  created_at: string;
};

export type EncounterHistoryItem = {
  id: number;
  created_at: string;
  diagnosis: string | null;
  doctor_name: string | null;
};

export type DoctorEncounter = Encounter & { history: EncounterHistoryItem[] };

export type Notification = {
  id: number;
  kind: string;
  title: string;
  body: string;
  created_at: string;
  read: boolean;
  channel: "demo_inbox";
};

export type Scheme = {
  code: string;
  name: string;
  authority: string;
  summary: string;
  benefits: string[];
  eligibility_summary: string[];
  documents: string[];
  official_url: string;
  content_status: string;
  last_reviewed: string | null;
};

export type CriterionResult = {
  criterion: string;
  result: "pass" | "fail" | "unknown";
  detail: string;
};

export type EligibilityOutcome = "likely_eligible" | "likely_ineligible" | "needs_review";

export type EligibilityResult = {
  scheme_code: string;
  scheme_name: string;
  outcome: EligibilityOutcome;
  criteria: CriterionResult[];
  documents: string[];
  next_steps: string[];
  disclaimer: string;
};

export type EligibilityCheckInput = {
  age: number;
  annual_income: number | null;
  state: string | null;
  residence_years: number | null;
  has_bpl_or_ration_card: boolean | null;
  in_secc_list: boolean | null;
};

export type Symptom = { code: string; label: string; red_flag: boolean };

export type TicketStatus = "open" | "in_progress" | "resolved";

export type Ticket = {
  id: number;
  hospital_id: number;
  hospital_name: string;
  subject: string;
  body: string;
  status: TicketStatus;
  response: string | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
};

export type AuditEvent = {
  id: number;
  actor_name: string | null;
  actor_role: string | null;
  hospital_id: number | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  detail: Record<string, unknown>;
  at: string;
};

export type Plan = {
  code: string;
  name: string;
  monthly_price_inr: number;
  max_doctors: number;
  features: string[];
  is_active: boolean;
  simulated: true;
};

export type QueueEvent = {
  id: number;
  event_type: string;
  from_status: string | null;
  to_status: string | null;
  actor_name: string | null;
  reason: string | null;
  at: string;
};

export type PatientVisit = {
  id: number;
  hospital_name: string;
  department_name: string;
  doctor_name: string | null;
  status: EncounterStatus;
  created_at: string;
  queue: { token: string; status: QueueStatus; rank: number | null; wait_minutes: number } | null;
  prescription: Consultation | null;
};

export type HealthResponse = { status: "ok"; demo_mode: true; version: string };

export type StaffLoginResponse = {
  access_token: string;
  token_type: "bearer";
  expires_in: number;
  user: StaffUser;
};

export type OtpRequestResponse = {
  challenge_id: string;
  expires_in: number;
  demo_otp: string | null;
};

export type OtpVerifyResponse = {
  access_token: string;
  token_type: string;
  expires_in: number;
  patient: Patient;
  is_new: boolean;
};

export type MeResponse =
  | { kind: "staff"; user: StaffUser }
  | { kind: "patient"; patient: Patient };

export type HospitalOverview = {
  hospital: Hospital;
  today: {
    checked_in: number;
    waiting: number;
    in_consultation: number;
    completed: number;
    emergencies: number;
    avg_wait_minutes: number;
  };
  staff_counts: Partial<Record<StaffRole, number>>;
  by_department: { department_name: string; waiting: number; completed: number }[];
};

export type PlatformMetrics = {
  hospitals: { total: number; pending: number; verified: number; suspended: number };
  staff_total: number;
  patients_total: number;
  encounters_today: number;
  encounters_total: number;
  open_tickets: number;
  by_plan: { plan_code: string; count: number }[];
};

export type PlatformHospital = Hospital & { admin_count: number; staff_count: number };

/* ─────────────────────────── Request payloads ─────────────────────────── */

export type ProfileUpdate = {
  full_name?: string;
  dob?: string | null;
  sex?: Sex | null;
  address?: string | null;
  preferred_language?: LangCode;
};

export type AiQuota = {
  limit: number;
  used_today: number;
  remaining: number;
  resets_at: string;
  timezone: string;
};

export type AiPendingAction = {
  type: "book_appointment" | "cancel_appointment";
  hospital_id?: number;
  hospital_name?: string;
  department_id?: number;
  department_name?: string;
  doctor_id?: number | null;
  doctor_name?: string | null;
  slot_date?: string;
  appointment_id?: number;
};

export type AiMessage = {
  id: number;
  role: "user" | "assistant";
  content: string;
  intent: string | null;
  is_emergency: boolean;
  meta: {
    suggestions?: string[];
    links?: { label: string; href: string }[];
    pending_action?: AiPendingAction;
    emergency?: boolean;
    rate_limited?: boolean;
    llm_enhanced?: boolean;
    [k: string]: unknown;
  };
  created_at: string;
};

export type AiConversation = {
  id: number;
  language: LangCode;
  has_pending_action: boolean;
  messages: AiMessage[];
};

export type AiStatusResponse = AiQuota & {
  language: LangCode;
  supported_languages: LangCode[];
  provider: string;
  ollama_available: boolean;
  model: string;
};

export type AiConversationResponse = {
  conversation: AiConversation;
  quota: AiQuota;
};

export type AiChatResponse = {
  conversation_id: number;
  reply: AiMessage;
  quota: AiQuota;
};

export type AppointmentCreate = {
  hospital_id: number;
  department_id: number;
  doctor_id?: number | null;
  slot_date: string;
  reason?: string | null;
};

export type PatientCreate = {
  full_name: string;
  phone: string;
  dob?: string | null;
  sex?: Sex | null;
  address?: string | null;
};

export type EncounterCreate = {
  patient_id: number;
  department_id: number;
  doctor_id?: number | null;
  appointment_id?: number | null;
  chief_complaint?: string | null;
  consent: { treatment: boolean; data_processing: boolean };
};

export type TriageSubmit = {
  vitals: Vitals;
  symptoms: string[];
  notes?: string;
  version: number;
};

export type ConsultationUpdate = {
  diagnosis?: string | null;
  notes?: string | null;
  advice?: string | null;
  follow_up_date?: string | null;
  items: PrescriptionItem[];
};

export type StaffCreate = {
  username: string;
  password: string;
  full_name: string;
  role: "receptionist" | "nurse" | "doctor";
  department_id?: number | null;
  specialty?: string | null;
  qualifications?: string | null;
  experience_years?: number | null;
  languages?: string[];
  consultation_fee?: number | null;
  features?: Record<string, boolean>;
};

export type StaffUpdate = Partial<Omit<StaffCreate, "username" | "role">> & {
  is_active?: boolean;
};

export type HospitalCreate = {
  name: string;
  city: string;
  state: string;
  address: string;
  phone: string;
  plan_code?: string | null;
};

export type PlanCreate = {
  code: string;
  name: string;
  monthly_price_inr: number;
  max_doctors: number;
  features: string[];
};

/* ─────────────────────────────── Errors ─────────────────────────────── */

export type ApiErrorCode =
  | "bad_request"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "validation_error"
  | "rate_limited"
  | "network_error"
  | "server_error"
  | (string & {});

export type ValidationDetail = { loc?: (string | number)[]; msg?: string; type?: string; field?: string; message?: string };

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly requestId: string | null;
  readonly details: ValidationDetail[];

  constructor(
    status: number,
    code: ApiErrorCode,
    message: string,
    requestId: string | null = null,
    details: ValidationDetail[] = [],
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }

  /** True when the error (code or message) names the given specific reason, e.g. "name_required". */
  is(reason: string): boolean {
    return this.code === reason || this.message.includes(reason);
  }

  /** Human-friendly message including validation details. */
  get friendly(): string {
    if (this.details.length > 0) {
      const parts = this.details
        .map((d) => {
          const field = d.field ?? (d.loc ? d.loc.filter((p) => p !== "body").join(".") : "");
          const msg = d.message ?? d.msg ?? "";
          return field ? `${field}: ${msg}` : msg;
        })
        .filter(Boolean);
      if (parts.length) return `${this.message} (${parts.join("; ")})`;
    }
    return this.message;
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function toDetails(v: unknown): ValidationDetail[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isRecord).map((d) => ({
    loc: Array.isArray(d.loc) ? (d.loc.filter((x) => typeof x === "string" || typeof x === "number") as (string | number)[]) : undefined,
    msg: typeof d.msg === "string" ? d.msg : undefined,
    type: typeof d.type === "string" ? d.type : undefined,
    field: typeof d.field === "string" ? d.field : undefined,
    message: typeof d.message === "string" ? d.message : undefined,
  }));
}

const STATUS_CODES: Record<number, ApiErrorCode> = {
  400: "bad_request",
  401: "unauthorized",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
  422: "validation_error",
  429: "rate_limited",
};

function parseError(status: number, body: unknown, headerRequestId: string | null): ApiError {
  const fallbackCode = STATUS_CODES[status] ?? (status >= 500 ? "server_error" : "bad_request");
  if (isRecord(body) && isRecord(body.error)) {
    const e = body.error;
    return new ApiError(
      status,
      typeof e.code === "string" ? e.code : fallbackCode,
      typeof e.message === "string" ? e.message : `Request failed (${status})`,
      typeof e.request_id === "string" ? e.request_id : headerRequestId,
      toDetails(e.details),
    );
  }
  // Fallback for FastAPI's default {detail: ...} shape.
  if (isRecord(body) && "detail" in body) {
    const detail = body.detail;
    if (typeof detail === "string") return new ApiError(status, fallbackCode, detail, headerRequestId);
    return new ApiError(status, fallbackCode, "Some fields are invalid.", headerRequestId, toDetails(detail));
  }
  const generic =
    status >= 500
      ? "The server had a problem handling this request. Please try again."
      : `Request failed (${status}).`;
  return new ApiError(status, fallbackCode, generic, headerRequestId);
}

/* ─────────────────────────────── Core fetch ─────────────────────────────── */

type Query = Record<string, string | number | boolean | null | undefined>;

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Query;
  auth?: boolean;
  idempotencyKey?: string;
  signal?: AbortSignal;
};

function buildUrl(path: string, query?: Query): string {
  const url = `${API_BASE_URL}${path}`;
  if (!query) return url;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === "") continue;
    sp.set(k, String(v));
  }
  const qs = sp.toString();
  return qs ? `${url}?${qs}` : url;
}

/** Listeners notified when an authenticated request is rejected with 401. */
const unauthorizedListeners = new Set<() => void>();
export function onUnauthorized(fn: () => void): () => void {
  unauthorizedListeners.add(fn);
  return () => {
    unauthorizedListeners.delete(fn);
  };
}

/** Listeners notified when the caller's hospital is suspended (403 hospital_suspended). */
const suspendedListeners = new Set<() => void>();
export function onHospitalSuspended(fn: () => void): () => void {
  suspendedListeners.add(fn);
  return () => {
    suspendedListeners.delete(fn);
  };
}

/** Friendlier wording for specific server reason codes; server message is kept otherwise. */
const REASON_MESSAGES: Record<string, string> = {
  hospital_suspended:
    "This hospital is currently suspended on the MediFlow platform, so its workspace is read-only/unavailable. Contact your platform administrator.",
  already_checked_in: "This patient already has an active visit today.",
  plan_limit: "The hospital's plan has no free doctor slots. Ask the platform administrator to change the plan.",
  triage_required: "This patient must be triaged by a nurse before the consultation can start.",
};

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, query, auth = true, idempotencyKey, signal } = opts;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const session = auth ? readSession() : null;
  if (session) headers.Authorization = `Bearer ${session.token}`;

  let res: Response;
  try {
    res = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
      cache: "no-store",
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(
      0,
      "network_error",
      `Cannot reach the MediFlow API (${API_BASE_URL}). Check that the backend is running.`,
    );
  }

  const requestId = res.headers.get("X-Request-ID");
  if (res.status === 204) return undefined as T;

  let data: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    let error = parseError(res.status, data, requestId);
    const friendly = REASON_MESSAGES[error.code];
    if (friendly) error = new ApiError(error.status, error.code, friendly, error.requestId, error.details);
    if (error.code === "hospital_suspended") suspendedListeners.forEach((fn) => fn());
    if (res.status === 401 && session) {
      clearSession();
      unauthorizedListeners.forEach((fn) => fn());
    }
    throw error;
  }
  return data as T;
}

export function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/* ─────────────────────────────── Endpoints ─────────────────────────────── */

export const api = {
  health: () => request<HealthResponse>("/health", { auth: false }),
  symptoms: () => request<Symptom[]>("/meta/symptoms", { auth: false }),

  public: {
    hospitals: (q: { q?: string; city?: string; department?: string } = {}) =>
      request<Hospital[]>("/public/hospitals", { auth: false, query: q }),
    hospital: (id: number) => request<HospitalDetail>(`/public/hospitals/${id}`, { auth: false }),
    doctors: (q: { hospital_id?: number; department_id?: number; q?: string } = {}) =>
      request<Doctor[]>("/public/doctors", { auth: false, query: q }),
    cities: () => request<string[]>("/public/cities", { auth: false }),
    schemes: () => request<Scheme[]>("/public/schemes", { auth: false }),
    checkSchemes: (body: EligibilityCheckInput) =>
      request<EligibilityResult[]>("/public/schemes/check", { method: "POST", auth: false, body }),
  },

  auth: {
    staffLogin: (username: string, password: string) =>
      request<StaffLoginResponse>("/auth/staff/login", {
        method: "POST",
        auth: false,
        body: { username, password },
      }),
    requestOtp: (phone: string) =>
      request<OtpRequestResponse>("/auth/patient/otp/request", {
        method: "POST",
        auth: false,
        body: { phone },
      }),
    verifyOtp: (body: { phone: string; otp: string; full_name?: string }) =>
      request<OtpVerifyResponse>("/auth/patient/otp/verify", { method: "POST", auth: false, body }),
    me: () => request<MeResponse>("/auth/me"),
  },

  patient: {
    me: () => request<Patient>("/patient/me"),
    updateMe: (body: ProfileUpdate) => request<Patient>("/patient/me", { method: "PATCH", body }),
    appointments: () => request<Appointment[]>("/patient/appointments"),
    book: (body: AppointmentCreate, idempotencyKey?: string) =>
      request<Appointment>("/patient/appointments", { method: "POST", body, idempotencyKey }),
    cancel: (id: number) =>
      request<Appointment>(`/patient/appointments/${id}/cancel`, { method: "POST" }),
    visits: () => request<PatientVisit[]>("/patient/visits"),
    notifications: () => request<Notification[]>("/patient/notifications"),
    markRead: (id: number) =>
      request<Notification>(`/patient/notifications/${id}/read`, { method: "POST" }),
  },

  ai: {
    status: () => request<AiStatusResponse>("/patient/ai/status"),
    conversation: (language?: LangCode) =>
      request<AiConversationResponse>("/patient/ai/conversation", { query: { language } }),
    newConversation: (language?: LangCode) =>
      request<AiConversationResponse>("/patient/ai/conversations/new", { method: "POST", query: { language } }),
    chat: (body: { message: string; conversation_id?: number | null; language?: LangCode }) =>
      request<AiChatResponse>("/patient/ai/chat", { method: "POST", body }),
    confirm: (body: { conversation_id: number; confirm: boolean; language?: LangCode }) =>
      request<AiChatResponse>("/patient/ai/confirm", { method: "POST", body }),
  },

  reception: {
    patients: (q: string) => request<Patient[]>("/reception/patients", { query: { q } }),
    createPatient: (body: PatientCreate) =>
      request<Patient>("/reception/patients", { method: "POST", body }),
    appointments: (date?: string) =>
      request<Appointment[]>("/reception/appointments", { query: { date } }),
    doctors: () => request<Doctor[]>("/reception/doctors"),
    departments: () => request<Department[]>("/reception/departments"),
    createEncounter: (body: EncounterCreate, idempotencyKey?: string) =>
      request<Encounter>("/reception/encounters", { method: "POST", body, idempotencyKey }),
    encounters: (status?: EncounterStatus) =>
      request<Encounter[]>("/reception/encounters", { query: { status } }),
  },

  queue: {
    list: (q: { department_id?: number; status?: QueueStatus } = {}) =>
      request<QueueEntry[]>("/queue", { query: q }),
    events: (entryId: number) => request<QueueEvent[]>(`/queue/${entryId}/events`),
  },

  nurse: {
    worklist: () => request<QueueEntry[]>("/nurse/worklist"),
    encounter: (id: number) => request<Encounter>(`/nurse/encounters/${id}`),
    preview: (body: { vitals: Vitals; symptoms: string[] }, signal?: AbortSignal) =>
      request<TriageResult>("/triage/preview", { method: "POST", body, signal }),
    triage: (id: number, body: TriageSubmit) =>
      request<Encounter>(`/nurse/encounters/${id}/triage`, { method: "POST", body }),
    escalate: (id: number, body: { reason: string; version: number }) =>
      request<Encounter>(`/nurse/encounters/${id}/escalate`, { method: "POST", body }),
  },

  doctor: {
    queue: () => request<QueueEntry[]>("/doctor/queue"),
    encounter: (id: number) => request<DoctorEncounter>(`/doctor/encounters/${id}`),
    call: (entryId: number, version: number) =>
      request<QueueEntry>(`/doctor/queue/${entryId}/call`, { method: "POST", body: { version } }),
    start: (encounterId: number, version: number) =>
      request<Encounter>(`/doctor/encounters/${encounterId}/start`, {
        method: "POST",
        body: { version },
      }),
    aiReview: (encounterId: number, body: { decision: AiReviewDecision; note?: string }) =>
      request<Encounter>(`/doctor/encounters/${encounterId}/ai-review`, { method: "POST", body }),
    saveConsultation: (encounterId: number, body: ConsultationUpdate) =>
      request<Encounter>(`/doctor/encounters/${encounterId}/consultation`, { method: "PUT", body }),
    sign: (encounterId: number) =>
      request<Encounter>(`/doctor/encounters/${encounterId}/sign`, { method: "POST", body: {} }),
  },

  hospitalAdmin: {
    overview: () => request<HospitalOverview>("/hospital-admin/overview"),
    departments: () => request<Department[]>("/hospital-admin/departments"),
    createDepartment: (name: string) =>
      request<Department>("/hospital-admin/departments", { method: "POST", body: { name } }),
    updateDepartment: (id: number, body: { name?: string; is_active?: boolean }) =>
      request<Department>(`/hospital-admin/departments/${id}`, { method: "PATCH", body }),
    staff: (role?: StaffRole) => request<StaffUser[]>("/hospital-admin/staff", { query: { role } }),
    createStaff: (body: StaffCreate) =>
      request<StaffUser>("/hospital-admin/staff", { method: "POST", body }),
    updateStaff: (id: number, body: StaffUpdate) =>
      request<StaffUser>(`/hospital-admin/staff/${id}`, { method: "PATCH", body }),
    removeStaff: (id: number) => request<void>(`/hospital-admin/staff/${id}`, { method: "DELETE" }),
    updateHospital: (body: { phone?: string; address?: string }) =>
      request<Hospital>("/hospital-admin/hospital", { method: "PATCH", body }),
    audit: () => request<AuditEvent[]>("/hospital-admin/audit"),
  },

  support: {
    tickets: () => request<Ticket[]>("/support/tickets"),
    create: (body: { subject: string; body: string }) =>
      request<Ticket>("/support/tickets", { method: "POST", body }),
  },

  platform: {
    metrics: () => request<PlatformMetrics>("/platform/metrics"),
    hospitals: (status?: HospitalStatus) =>
      request<PlatformHospital[]>("/platform/hospitals", { query: { status } }),
    createHospital: (body: HospitalCreate) =>
      request<Hospital>("/platform/hospitals", { method: "POST", body }),
    setHospitalStatus: (id: number, body: { status: HospitalStatus; reason?: string }) =>
      request<Hospital>(`/platform/hospitals/${id}/status`, { method: "POST", body }),
    setHospitalPlan: (id: number, plan_code: string) =>
      request<Hospital>(`/platform/hospitals/${id}/plan`, { method: "PATCH", body: { plan_code } }),
    admins: (hospitalId: number) => request<StaffUser[]>(`/platform/hospitals/${hospitalId}/admins`),
    createAdmin: (hospitalId: number, body: { username: string; password: string; full_name: string }) =>
      request<StaffUser>(`/platform/hospitals/${hospitalId}/admins`, { method: "POST", body }),
    updateAdmin: (userId: number, body: { is_active?: boolean; full_name?: string }) =>
      request<StaffUser>(`/platform/admins/${userId}`, { method: "PATCH", body }),
    plans: () => request<Plan[]>("/platform/plans"),
    createPlan: (body: PlanCreate) => request<Plan>("/platform/plans", { method: "POST", body }),
    updatePlan: (code: string, body: Partial<PlanCreate> & { is_active?: boolean }) =>
      request<Plan>(`/platform/plans/${encodeURIComponent(code)}`, { method: "PATCH", body }),
    tickets: (status?: TicketStatus) =>
      request<Ticket[]>("/platform/tickets", { query: { status } }),
    updateTicket: (id: number, body: { status: TicketStatus; response?: string }) =>
      request<Ticket>(`/platform/tickets/${id}`, { method: "PATCH", body }),
    audit: () => request<AuditEvent[]>("/platform/audit"),
  },
};

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.friendly;
  if (err instanceof Error) return err.message;
  return "Something went wrong.";
}
