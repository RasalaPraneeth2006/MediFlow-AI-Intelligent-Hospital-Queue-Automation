import type {
  AppointmentStatus,
  EncounterStatus,
  PriorityBand,
  QueueStatus,
  RiskBand,
  SuggestedPriority,
} from "./api";

export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Local date as YYYY-MM-DD. */
export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayISO(): string {
  return isoDate(new Date());
}

export function addDaysISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  // Date-only strings are interpreted as local dates (avoid UTC shift).
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatTime(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

export function formatWait(minutes: number): string {
  if (minutes < 1) return "<1 min";
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  return `${h} h ${minutes % 60} min`;
}

export function formatINR(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

export function humanize(code: string): string {
  const s = code.replace(/[_.-]+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const PHONE_RE = /^[6-9]\d{9}$/;

export const QUEUE_STATUS_LABEL: Record<QueueStatus, string> = {
  waiting_triage: "Waiting for triage",
  waiting_doctor: "Waiting for doctor",
  called: "Called",
  in_consultation: "In consultation",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const ENCOUNTER_STATUS_LABEL: Record<EncounterStatus, string> = {
  checked_in: "Checked in",
  triaged: "Triaged",
  in_consultation: "In consultation",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const APPOINTMENT_STATUS_LABEL: Record<AppointmentStatus, string> = {
  booked: "Booked",
  checked_in: "Checked in",
  cancelled: "Cancelled",
  completed: "Completed",
};

export const BAND_LABEL: Record<PriorityBand | SuggestedPriority, string> = {
  emergency: "Emergency",
  high: "High",
  medium: "Medium",
  low: "Low",
  review: "Needs review",
  untriaged: "Not triaged",
};

export const RISK_LABEL: Record<RiskBand, string> = {
  low: "Low",
  low_medium: "Low–medium",
  medium: "Medium",
  high: "High",
};

export const CONSCIOUSNESS_LABEL: Record<string, string> = {
  A: "A — Alert",
  C: "C — New confusion",
  V: "V — Responds to voice",
  P: "P — Responds to pain",
  U: "U — Unresponsive",
};

export function ageFrom(dob: string | null | undefined): number | null {
  if (!dob) return null;
  const d = new Date(`${dob}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age;
}

export function patientLine(p: { mrn: string; dob: string | null; sex: string | null }): string {
  const age = ageFrom(p.dob);
  return [p.mrn, age !== null ? `${age} y` : null, p.sex ? humanize(p.sex) : null].filter(Boolean).join(" · ");
}

const PARAM_LABEL: Record<string, string> = {
  resp_rate: "Respiratory rate",
  spo2: "SpO₂",
  on_oxygen: "On oxygen",
  systolic_bp: "Systolic BP",
  heart_rate: "Heart rate",
  temperature: "Temperature",
  consciousness: "Consciousness (ACVPU)",
  ai_triage_assist: "AI triage assist",
};

/** Human label for vitals parameters / feature keys, falling back to humanize(). */
export function paramLabel(code: string): string {
  return PARAM_LABEL[code] ?? humanize(code);
}
