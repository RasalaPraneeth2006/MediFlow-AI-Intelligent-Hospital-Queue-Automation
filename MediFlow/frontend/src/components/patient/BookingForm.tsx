"use client";

import { CalendarCheck, CheckCircle2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { DoctorCard } from "@/components/hospitals/DoctorCard";
import { Alert } from "@/components/ui/Alert";
import { Badge, DemoBadge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/EmptyState";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Spinner";
import { api, errorMessage, newIdempotencyKey, type Appointment } from "@/lib/api";
import { addDaysISO, formatDate, todayISO } from "@/lib/format";
import { useApiData } from "@/lib/hooks";

export function BookingForm() {
  const params = useSearchParams();
  const [hospitalId, setHospitalId] = useState(params.get("hospital_id") ?? "");
  const [departmentId, setDepartmentId] = useState(params.get("department_id") ?? "");
  const [doctorId, setDoctorId] = useState(params.get("doctor_id") ?? "");
  const [date, setDate] = useState(() => todayISO());
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [booked, setBooked] = useState<Appointment | null>(null);
  const idemKey = useRef<string | null>(null);

  const hospitals = useApiData(() => api.public.hospitals(), []);
  const detail = useApiData(() => api.public.hospital(Number(hospitalId)), [hospitalId], { enabled: !!hospitalId });

  const minDate = todayISO();
  const maxDate = addDaysISO(30);
  const departments = (detail.data?.departments ?? []).filter((d) => d.is_active);
  const doctors = (detail.data?.doctors ?? []).filter(
    (d) => d.is_active && (!departmentId || d.department_id === Number(departmentId)),
  );
  const selectedDoctor = doctors.find((d) => d.id === Number(doctorId));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!hospitalId) next.hospital = "Choose a hospital.";
    if (!departmentId) next.department = "Choose a department.";
    if (!date || date < minDate || date > maxDate) next.date = "Pick a date between today and 30 days from now.";
    if (reason.length > 500) next.reason = "Keep the reason under 500 characters.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    setServerError(null);
    idemKey.current ??= newIdempotencyKey();
    try {
      const appt = await api.patient.book(
        {
          hospital_id: Number(hospitalId),
          department_id: Number(departmentId),
          doctor_id: doctorId ? Number(doctorId) : null,
          slot_date: date,
          reason: reason.trim() || null,
        },
        idemKey.current,
      );
      idemKey.current = null;
      setBooked(appt);
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (booked) {
    return (
      <div className="mx-auto max-w-lg">
        <Card className="text-center">
          <CardBody className="py-8">
            <div className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="size-7" aria-hidden />
            </div>
            <div className="mt-4 flex justify-center">
              <Badge tone="violet">Simulated booking</Badge>
            </div>
            <h1 className="mt-3 font-display text-2xl font-bold text-ink-900">Visit request recorded (demo)</h1>
            <p className="mt-2 text-sm text-ink-500">
              {booked.hospital_name} · {booked.department_name}
              <br />
              {formatDate(booked.slot_date)} · {booked.doctor_name ?? "Any available doctor"}
            </p>
            <Alert tone="info" className="mt-5 text-left">
              Simulated booking — no real appointment was made and no hospital was contacted. On the day, the front desk
              checks you in and gives you a token.
            </Alert>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <ButtonLink href="/patient">Go to my dashboard</ButtonLink>
              <Button variant="secondary" onClick={() => setBooked(null)}>
                Book another
              </Button>
            </div>
          </CardBody>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Book a visit"
        description={
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <DemoBadge label="Simulated" /> Requests are recorded in the demo only — no real appointment, no payment.
          </span>
        }
      />
      <Card>
        <CardBody>
          <form onSubmit={submit} noValidate className="space-y-5">
            {hospitals.error && <ErrorState error={hospitals.error} onRetry={hospitals.reload} />}
            <Field label="Hospital" required error={errors.hospital}>
              {(p) => (
                <Select
                  {...p}
                  value={hospitalId}
                  disabled={hospitals.loading}
                  onChange={(e) => {
                    setHospitalId(e.target.value);
                    setDepartmentId("");
                    setDoctorId("");
                  }}
                >
                  <option value="">{hospitals.loading ? "Loading hospitals…" : "Choose a demo hospital"}</option>
                  {(hospitals.data ?? []).map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} — {h.city}
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            {hospitalId && detail.loading && <LoadingBlock label="Loading departments…" className="py-4" />}
            {hospitalId && detail.error && <ErrorState error={detail.error} onRetry={detail.reload} />}

            {detail.data && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Department" required error={errors.department}>
                  {(p) => (
                    <Select
                      {...p}
                      value={departmentId}
                      onChange={(e) => {
                        setDepartmentId(e.target.value);
                        setDoctorId("");
                      }}
                    >
                      <option value="">Choose department</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Doctor" hint="Optional — leave as any available">
                  {(p) => (
                    <Select {...p} value={doctorId} onChange={(e) => setDoctorId(e.target.value)} disabled={!departmentId}>
                      <option value="">Any available doctor</option>
                      {doctors.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.full_name}
                          {d.specialty ? ` — ${d.specialty}` : ""}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              </div>
            )}

            {selectedDoctor && <DoctorCard doctor={selectedDoctor} />}

            <Field label="Preferred date" required error={errors.date} hint="Today up to 30 days ahead">
              {(p) => <Input {...p} type="date" min={minDate} max={maxDate} value={date} onChange={(e) => setDate(e.target.value)} />}
            </Field>
            <Field label="Reason for visit" hint="Optional. Please don't include sensitive details you wouldn't want on a demo." error={errors.reason}>
              {(p) => (
                <Textarea {...p} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Fever and cough for 3 days" />
              )}
            </Field>

            <Alert tone="warning">
              If you have chest pain, severe breathlessness, stroke signs or heavy bleeding, do not book — call 112 or go
              to the nearest emergency department now.
            </Alert>

            {serverError && <Alert tone="danger" title="Booking failed">{serverError}</Alert>}

            <Button type="submit" size="lg" className="w-full sm:w-auto" loading={busy} icon={<CalendarCheck className="size-4" aria-hidden />}>
              Confirm simulated booking
            </Button>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
