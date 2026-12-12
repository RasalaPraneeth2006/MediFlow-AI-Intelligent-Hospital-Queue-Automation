"use client";

import { useRef, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { api, errorMessage, newIdempotencyKey, type Appointment, type Department, type Doctor, type Encounter } from "@/lib/api";

export type CheckInTarget = {
  patientId: number;
  patientName: string;
  mrn?: string;
  appointment?: Appointment;
};

export function CheckInModal({
  target,
  departments,
  doctors,
  onClose,
  onDone,
}: {
  target: CheckInTarget | null;
  departments: Department[];
  doctors: Doctor[];
  onClose: () => void;
  onDone: (e: Encounter) => void;
}) {
  return (
    <Modal open={target !== null} onClose={onClose} title="Check in patient" description={target ? `${target.patientName}${target.mrn ? ` · ${target.mrn}` : ""}` : undefined}>
      {target && (
        <CheckInForm
          key={`${target.patientId}-${target.appointment?.id ?? "walkin"}`}
          target={target}
          departments={departments}
          doctors={doctors}
          onCancel={onClose}
          onDone={onDone}
        />
      )}
    </Modal>
  );
}

function CheckInForm({
  target,
  departments,
  doctors,
  onCancel,
  onDone,
}: {
  target: CheckInTarget;
  departments: Department[];
  doctors: Doctor[];
  onCancel: () => void;
  onDone: (e: Encounter) => void;
}) {
  const appt = target.appointment;
  const [departmentId, setDepartmentId] = useState(appt ? String(appt.department_id) : "");
  const [doctorId, setDoctorId] = useState(appt?.doctor_id ? String(appt.doctor_id) : "");
  const [complaint, setComplaint] = useState(appt?.reason ?? "");
  const [treatment, setTreatment] = useState(false);
  const [dataProcessing, setDataProcessing] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = useRef(newIdempotencyKey());

  const deptDoctors = doctors.filter((d) => !departmentId || d.department_id === Number(departmentId));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!departmentId) next.department = "Choose a department.";
    if (!treatment || !dataProcessing) next.consent = "Both consents are required before check-in.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    setServerError(null);
    try {
      const enc = await api.reception.createEncounter(
        {
          patient_id: target.patientId,
          department_id: Number(departmentId),
          doctor_id: doctorId ? Number(doctorId) : null,
          appointment_id: appt?.id ?? null,
          chief_complaint: complaint.trim() || null,
          consent: { treatment, data_processing: dataProcessing },
        },
        key.current,
      );
      onDone(enc);
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {appt && (
        <Alert tone="info">
          From simulated booking #{appt.id} for {appt.slot_date}. Details are pre-filled; adjust if needed.
        </Alert>
      )}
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
              {departments
                .filter((d) => d.is_active)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
            </Select>
          )}
        </Field>
        <Field label="Doctor" hint="Optional">
          {(p) => (
            <Select {...p} value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
              <option value="">Any doctor in department</option>
              {deptDoctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.full_name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Field label="Chief complaint" hint="In the patient's words; the nurse records clinical detail.">
        {(p) => <Textarea {...p} value={complaint} onChange={(e) => setComplaint(e.target.value)} maxLength={500} />}
      </Field>
      <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4">
        <legend className="px-1 text-sm font-semibold text-ink-900">Consent (both required)</legend>
        <Checkbox
          checked={treatment}
          onChange={(e) => setTreatment(e.target.checked)}
          label="Consent to OPD assessment and treatment"
          description="Patient agrees to be assessed by nursing and medical staff."
        />
        <Checkbox
          checked={dataProcessing}
          onChange={(e) => setDataProcessing(e.target.checked)}
          label="Consent to data processing"
          description="Patient agrees their visit data is recorded, including advisory triage support."
        />
        {errors.consent && <p className="text-xs font-medium text-red-700">{errors.consent}</p>}
      </fieldset>
      {serverError && <Alert tone="danger">{serverError}</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          Check in &amp; issue token
        </Button>
      </div>
    </form>
  );
}
