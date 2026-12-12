"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { api, errorMessage, type Patient, type Sex } from "@/lib/api";
import { PHONE_RE, todayISO } from "@/lib/format";

export function RegisterPatientModal({
  open,
  initialQuery,
  onClose,
  onCreated,
}: {
  open: boolean;
  initialQuery: string;
  onClose: () => void;
  onCreated: (p: Patient) => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Register patient" description="Synthetic demo record. An existing phone number is linked rather than duplicated.">
      {open && <RegisterForm initialQuery={initialQuery} onCancel={onClose} onCreated={onCreated} />}
    </Modal>
  );
}

function RegisterForm({ initialQuery, onCancel, onCreated }: { initialQuery: string; onCancel: () => void; onCreated: (p: Patient) => void }) {
  const isPhone = /^\d+$/.test(initialQuery);
  const [name, setName] = useState(isPhone ? "" : initialQuery);
  const [phone, setPhone] = useState(isPhone ? initialQuery.slice(0, 10) : "");
  const [dob, setDob] = useState("");
  const [sex, setSex] = useState<Sex | "">("");
  const [address, setAddress] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (name.trim().length < 2) next.name = "Enter the patient's full name.";
    if (!PHONE_RE.test(phone)) next.phone = "10-digit Indian mobile starting with 6–9.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    setServerError(null);
    try {
      const p = await api.reception.createPatient({
        full_name: name.trim(),
        phone,
        dob: dob || null,
        sex: sex || null,
        address: address.trim() || null,
      });
      onCreated(p);
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" required error={errors.name}>
          {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Mobile number" required error={errors.phone}>
          {(p) => (
            <Input {...p} type="tel" inputMode="numeric" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))} />
          )}
        </Field>
        <Field label="Date of birth">
          {(p) => <Input {...p} type="date" max={todayISO()} value={dob} onChange={(e) => setDob(e.target.value)} />}
        </Field>
        <Field label="Sex">
          {(p) => (
            <Select {...p} value={sex} onChange={(e) => setSex(e.target.value as Sex | "")}>
              <option value="">Not recorded</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
            </Select>
          )}
        </Field>
      </div>
      <Field label="Address">{(p) => <Textarea {...p} value={address} onChange={(e) => setAddress(e.target.value)} />}</Field>
      {serverError && <Alert tone="danger">{serverError}</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          Register patient
        </Button>
      </div>
    </form>
  );
}
