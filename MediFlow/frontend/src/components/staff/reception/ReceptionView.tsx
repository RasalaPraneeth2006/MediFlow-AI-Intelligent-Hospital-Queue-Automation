"use client";

import { CalendarDays, ClipboardList, LogIn, Search, Ticket, UserPlus } from "lucide-react";
import { useState } from "react";
import { LiveQueuePanel } from "@/components/clinical/LiveQueuePanel";
import { PriorityChip, QueueStatusChip } from "@/components/clinical/PriorityChip";
import { Badge, DemoBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { api, type Encounter } from "@/lib/api";
import { APPOINTMENT_STATUS_LABEL, ENCOUNTER_STATUS_LABEL, formatDate, formatTime, todayISO } from "@/lib/format";
import { useApiData, useDebounced } from "@/lib/hooks";
import { CheckInModal, type CheckInTarget } from "./CheckInModal";
import { RegisterPatientModal } from "./RegisterPatientModal";

export function ReceptionView() {
  const toast = useToast();
  const [query, setQuery] = useState("");
  const debounced = useDebounced(query.trim(), 300);
  const [target, setTarget] = useState<CheckInTarget | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [lastToken, setLastToken] = useState<Encounter | null>(null);

  const departments = useApiData(() => api.reception.departments(), []);
  const doctors = useApiData(() => api.reception.doctors(), []);
  const patients = useApiData(() => api.reception.patients(debounced), [debounced], { enabled: debounced.length >= 2 });
  const appointments = useApiData(() => api.reception.appointments(), [], { pollMs: 30_000 });
  const encounters = useApiData(() => api.reception.encounters(), [], { pollMs: 15_000 });

  const onCheckedIn = (enc: Encounter) => {
    setTarget(null);
    setLastToken(enc);
    toast.success(`Checked in — token ${enc.queue?.token ?? "issued"}`, `${enc.patient.full_name} is waiting for triage.`);
    appointments.reload();
    encounters.reload();
  };

  return (
    <>
      <PageHeader
        eyebrow="Reception"
        title="Front desk"
        description={`Register, capture consent and check patients in. Today · ${formatDate(todayISO())}`}
        actions={
          <Button icon={<UserPlus className="size-4" aria-hidden />} onClick={() => setRegisterOpen(true)}>
            Register patient
          </Button>
        }
      />

      {lastToken?.queue && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-mint px-5 py-4" role="status">
          <div className="flex items-center gap-3">
            <Ticket className="size-6 text-brand-700" aria-hidden />
            <div>
              <p className="text-sm text-ink-700">
                Token issued for <strong>{lastToken.patient.full_name}</strong> · {lastToken.department_name}
              </p>
              <p className="font-mono text-2xl font-bold text-ink-900">{lastToken.queue.token}</p>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setLastToken(null)}>
            Dismiss
          </Button>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Find patient" description="Search by name, phone or MRN. Exact 10-digit phone matches any registered patient." icon={<Search className="size-5" aria-hidden />} />
            <div className="px-5 py-4">
              <label htmlFor="patient-search" className="sr-only">
                Search patients
              </label>
              <Input
                id="patient-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. Asha, 9876500001 or MF-000001"
                className="h-11"
              />
            </div>
            {debounced.length >= 2 && (
              <div className="border-t border-slate-100">
                {patients.loading ? (
                  <LoadingBlock label="Searching…" className="py-6" />
                ) : patients.error ? (
                  <ErrorState error={patients.error} onRetry={patients.reload} />
                ) : patients.data && patients.data.length > 0 ? (
                  <ul className="divide-y divide-slate-100">
                    {patients.data.map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                        <div>
                          <p className="flex items-center gap-2 font-semibold text-ink-900">
                            {p.full_name} <DemoBadge />
                          </p>
                          <p className="text-xs text-ink-500">
                            <span className="font-mono">{p.mrn}</span> · +91 {p.phone}
                            {p.dob ? ` · DOB ${formatDate(p.dob)}` : ""}
                            {p.sex ? ` · ${p.sex}` : ""}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="subtle"
                          icon={<LogIn className="size-4" aria-hidden />}
                          onClick={() => setTarget({ patientId: p.id, patientName: p.full_name, mrn: p.mrn })}
                        >
                          Check in
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    title="No matching patient"
                    description="Register them to continue."
                    action={
                      <Button size="sm" onClick={() => setRegisterOpen(true)} icon={<UserPlus className="size-4" aria-hidden />}>
                        Register “{debounced}”
                      </Button>
                    }
                  />
                )}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader
              title={
                <span className="flex items-center gap-2">
                  Today&apos;s appointments <DemoBadge label="Simulated" />
                </span>
              }
              icon={<CalendarDays className="size-5" aria-hidden />}
            />
            {appointments.loading ? (
              <LoadingBlock />
            ) : appointments.error && !appointments.data ? (
              <ErrorState error={appointments.error} onRetry={appointments.reload} />
            ) : appointments.data && appointments.data.length > 0 ? (
              <ul className="divide-y divide-slate-100">
                {appointments.data.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink-900">{a.patient_name}</p>
                      <p className="text-xs text-ink-500">
                        {a.department_name} · {a.doctor_name ?? "Any doctor"}
                        {a.reason ? ` · “${a.reason}”` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={a.status === "booked" ? "brand" : a.status === "checked_in" ? "sky" : "neutral"}>
                        {APPOINTMENT_STATUS_LABEL[a.status]}
                      </Badge>
                      {a.status === "booked" && (
                        <Button
                          size="sm"
                          variant="subtle"
                          icon={<LogIn className="size-4" aria-hidden />}
                          onClick={() => setTarget({ patientId: a.patient_id, patientName: a.patient_name, appointment: a })}
                        >
                          Check in
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No appointments today" description="Walk-in patients can be checked in from search." />
            )}
          </Card>

          <Card>
            <CardHeader title="Today's check-ins" description="Encounters created today, with queue tokens." icon={<ClipboardList className="size-5" aria-hidden />} />
            {encounters.loading ? (
              <LoadingBlock />
            ) : encounters.error && !encounters.data ? (
              <ErrorState error={encounters.error} onRetry={encounters.reload} />
            ) : encounters.data && encounters.data.length > 0 ? (
              <ul className="divide-y divide-slate-100">
                {encounters.data.map((e) => (
                  <li key={e.id} className="grid gap-2 px-5 py-3 sm:grid-cols-[5rem_1fr_auto] sm:items-center">
                    <p className="font-mono text-sm font-bold text-ink-900">{e.queue?.token ?? "—"}</p>
                    <div className="min-w-0">
                      <p className="font-semibold text-ink-900">{e.patient.full_name}</p>
                      <p className="text-xs text-ink-500">
                        {e.department_name} · checked in {formatTime(e.created_at)} · {ENCOUNTER_STATUS_LABEL[e.status]}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {e.queue && <PriorityChip band={e.queue.emergency ? "emergency" : e.queue.priority_band} />}
                      {e.queue && <QueueStatusChip status={e.queue.status} />}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No check-ins yet today" />
            )}
          </Card>
        </div>

        <div className="xl:sticky xl:top-6 xl:self-start">
          <LiveQueuePanel departments={departments.data ?? undefined} />
        </div>
      </div>

      <CheckInModal
        target={target}
        departments={departments.data ?? []}
        doctors={doctors.data ?? []}
        onClose={() => setTarget(null)}
        onDone={onCheckedIn}
      />
      <RegisterPatientModal
        open={registerOpen}
        initialQuery={query.trim()}
        onClose={() => setRegisterOpen(false)}
        onCreated={(p) => {
          setRegisterOpen(false);
          toast.success("Patient registered", `${p.full_name} · ${p.mrn}`);
          setQuery(p.phone);
          setTarget({ patientId: p.id, patientName: p.full_name, mrn: p.mrn });
        }}
      />
    </>
  );
}
