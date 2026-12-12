"use client";

import { Save } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { DemoBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/EmptyState";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { api, errorMessage, type Patient, type Sex } from "@/lib/api";
import { todayISO } from "@/lib/format";
import { useApiData } from "@/lib/hooks";
import { updatePatientInSession } from "@/lib/session";

export function ProfileForm() {
  const me = useApiData(() => api.patient.me(), []);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="My profile" description="Keep your details up to date for the front desk." />
      {me.loading ? (
        <LoadingBlock />
      ) : me.error || !me.data ? (
        <Card>
          <ErrorState error={me.error} onRetry={me.reload} />
        </Card>
      ) : (
        <ProfileEditor key={me.data.id} patient={me.data} onSaved={(p) => me.mutate(() => p)} />
      )}
    </div>
  );
}

function ProfileEditor({ patient, onSaved }: { patient: Patient; onSaved: (p: Patient) => void }) {
  const toast = useToast();
  const [name, setName] = useState(patient.full_name);
  const [dob, setDob] = useState(patient.dob ?? "");
  const [sex, setSex] = useState<Sex | "">(patient.sex ?? "");
  const [address, setAddress] = useState(patient.address ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setNameError("Please enter your full name.");
      return;
    }
    setNameError(null);
    setBusy(true);
    setError(null);
    try {
      const updated = await api.patient.updateMe({
        full_name: name.trim(),
        dob: dob || null,
        sex: sex || null,
        address: address.trim() || null,
      });
      updatePatientInSession(updated);
      onSaved(updated);
      toast.success("Profile saved");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardBody>
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 px-4 py-3 text-sm">
          <span className="text-ink-500">MRN</span>
          <span className="font-mono font-semibold text-ink-900">{patient.mrn}</span>
          <span className="text-ink-500">Mobile</span>
          <span className="font-semibold text-ink-900">+91 {patient.phone}</span>
          <DemoBadge />
        </div>
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label="Full name" required error={nameError}>
            {(p) => <Input {...p} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Date of birth">
              {(p) => <Input {...p} type="date" max={todayISO()} value={dob} onChange={(e) => setDob(e.target.value)} />}
            </Field>
            <Field label="Sex">
              {(p) => (
                <Select {...p} value={sex} onChange={(e) => setSex(e.target.value as Sex | "")}>
                  <option value="">Prefer not to say</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                </Select>
              )}
            </Field>
          </div>
          <Field label="Address">
            {(p) => <Textarea {...p} autoComplete="street-address" value={address} onChange={(e) => setAddress(e.target.value)} />}
          </Field>
          {error && <Alert tone="danger">{error}</Alert>}
          <Button type="submit" loading={busy} icon={<Save className="size-4" aria-hidden />}>
            Save profile
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
