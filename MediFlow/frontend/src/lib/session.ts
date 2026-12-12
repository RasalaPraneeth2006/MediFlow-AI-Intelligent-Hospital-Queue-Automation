/**
 * Client-side session storage (localStorage). Tokens are demo-environment tokens.
 * All storage access is wrapped in try/catch: private windows or blocked storage
 * simply behave as "signed out".
 */
import { useSyncExternalStore } from "react";
import type { Patient, Role, StaffRole, StaffUser } from "./api";

const KEY = "mediflow.session.v1";

export type StaffSession = {
  kind: "staff";
  token: string;
  role: StaffRole;
  name: string;
  hospitalId: number | null;
  expiresAt: number;
  user: StaffUser;
};

export type PatientSession = {
  kind: "patient";
  token: string;
  role: "patient";
  name: string;
  hospitalId: null;
  expiresAt: number;
  patient: Patient;
};

export type Session = StaffSession | PatientSession;

let cache: Session | null | undefined;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

function isSession(v: unknown): v is Session {
  if (typeof v !== "object" || v === null) return false;
  const s = v as Record<string, unknown>;
  return (
    (s.kind === "staff" || s.kind === "patient") &&
    typeof s.token === "string" &&
    typeof s.role === "string" &&
    typeof s.expiresAt === "number"
  );
}

function load(): Session | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isSession(parsed)) return null;
    if (parsed.expiresAt < Date.now()) {
      window.localStorage.removeItem(KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/** Current session (or null). Safe to call outside React. */
export function readSession(): Session | null {
  if (typeof window === "undefined") return null;
  if (cache === undefined) cache = load();
  if (cache && cache.expiresAt < Date.now()) {
    clearSession();
    return null;
  }
  return cache;
}

export function saveSession(session: Session): void {
  cache = session;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(session));
  } catch {
    /* storage unavailable: session lives in memory for this tab */
  }
  emit();
}

export function clearSession(): void {
  cache = null;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  emit();
}

export function updatePatientInSession(patient: Patient): void {
  const s = readSession();
  if (s && s.kind === "patient") saveSession({ ...s, patient, name: patient.full_name });
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = load();
      emit();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

const NOT_READY = "not-ready" as const;

/**
 * React hook for the current session. `ready` is false during server render and
 * hydration (storage is not readable yet); guards should wait for it.
 */
export function useSession(): { ready: boolean; session: Session | null } {
  const snap = useSyncExternalStore<Session | null | typeof NOT_READY>(
    subscribe,
    () => readSession(),
    () => NOT_READY,
  );
  if (snap === NOT_READY) return { ready: false, session: null };
  return { ready: true, session: snap };
}

export const STAFF_HOME: Record<StaffRole, string> = {
  receptionist: "/staff/reception",
  nurse: "/staff/nurse",
  doctor: "/staff/doctor",
  hospital_admin: "/staff/admin",
  platform_admin: "/platform",
};

export function homeFor(role: Role): string {
  return role === "patient" ? "/patient" : STAFF_HOME[role];
}

export const ROLE_LABEL: Record<Role, string> = {
  patient: "Patient",
  receptionist: "Receptionist",
  nurse: "Nurse / Triage",
  doctor: "Doctor",
  hospital_admin: "Hospital Admin",
  platform_admin: "Platform Admin",
};
