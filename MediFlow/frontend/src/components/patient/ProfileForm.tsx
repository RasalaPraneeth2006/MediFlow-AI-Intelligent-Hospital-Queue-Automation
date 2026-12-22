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
import { api, errorMessage, type LangCode, type Patient, type Sex } from "@/lib/api";
import { todayISO } from "@/lib/format";
import { useApiData } from "@/lib/hooks";
import { SUPPORTED_LANGS, useI18n } from "@/lib/i18n";
import { updatePatientInSession } from "@/lib/session";

export function ProfileForm() {
  const { t } = useI18n();
  const me = useApiData(() => api.patient.me(), []);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("profile.title")} description={t("profile.desc")} />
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
  const { lang, setLang, t } = useI18n();
  const [name, setName] = useState(patient.full_name);
  const [dob, setDob] = useState(patient.dob ?? "");
  const [sex, setSex] = useState<Sex | "">(patient.sex ?? "");
  const [address, setAddress] = useState(patient.address ?? "");
  const [preferredLang, setPreferredLang] = useState<LangCode>(patient.preferred_language ?? lang);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setNameError(t("profile.errName"));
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
        preferred_language: preferredLang,
      });
      updatePatientInSession(updated);
      setLang(preferredLang, { syncServer: false });
      onSaved(updated);
      toast.success(t("profile.savedToast"));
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
          <span className="text-ink-500">{t("profile.mrn")}</span>
          <span className="font-mono font-semibold text-ink-900">{patient.mrn}</span>
          <span className="text-ink-500">{t("profile.mobile")}</span>
          <span className="font-semibold text-ink-900">+91 {patient.phone}</span>
          <DemoBadge />
        </div>
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label={t("profile.fullName")} required error={nameError}>
            {(p) => <Input {...p} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("profile.dob")}>
              {(p) => <Input {...p} type="date" max={todayISO()} value={dob} onChange={(e) => setDob(e.target.value)} />}
            </Field>
            <Field label={t("profile.sex")}>
              {(p) => (
                <Select {...p} value={sex} onChange={(e) => setSex(e.target.value as Sex | "")}>
                  <option value="">{t("profile.sexPlaceholder")}</option>
                  <option value="female">{t("profile.sexFemale")}</option>
                  <option value="male">{t("profile.sexMale")}</option>
                  <option value="other">{t("profile.sexOther")}</option>
                </Select>
              )}
            </Field>
          </div>
          <Field label={t("profile.language")} hint={t("profile.languageHint")}>
            {(p) => (
              <Select
                {...p}
                value={preferredLang}
                onChange={(e) => {
                  const next = e.target.value as LangCode;
                  setPreferredLang(next);
                  setLang(next, { syncServer: true });
                }}
              >
                {SUPPORTED_LANGS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.native} ({l.label})
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t("profile.address")}>
            {(p) => <Textarea {...p} autoComplete="street-address" value={address} onChange={(e) => setAddress(e.target.value)} />}
          </Field>
          {error && <Alert tone="danger">{error}</Alert>}
          <Button type="submit" loading={busy} icon={<Save className="size-4" aria-hidden />}>
            {t("profile.saveBtn")}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
