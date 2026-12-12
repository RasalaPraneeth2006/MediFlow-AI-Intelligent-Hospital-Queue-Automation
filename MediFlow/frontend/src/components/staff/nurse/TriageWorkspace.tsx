"use client";

import { Eye, RotateCw, Save, Siren } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { TriageAdvisory } from "@/components/clinical/TriageAdvisory";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/EmptyState";
import { Field, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { LoadingBlock, Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { ApiError, api, errorMessage, type Encounter, type Symptom, type TriageResult, type Vitals } from "@/lib/api";
import { useApiData, useDebounced } from "@/lib/hooks";
import { PatientHeader } from "../PatientHeader";
import { SymptomPicker } from "./SymptomPicker";
import { draftFromVitals, toVitals, vitalsErrors, VitalsForm, type VitalsDraft } from "./VitalsForm";

export function TriageWorkspace() {
  const { encounterId } = useParams<{ encounterId: string }>();
  const id = Number(encounterId);
  const enc = useApiData(() => api.nurse.encounter(id), [id]);
  const symptoms = useApiData(() => api.symptoms(), []);

  if (enc.loading) return <LoadingBlock label="Loading patient…" />;
  if (enc.error || !enc.data)
    return (
      <Card>
        <ErrorState error={enc.error ?? new Error("Encounter not found")} onRetry={enc.reload} />
      </Card>
    );

  return (
    <TriageForm
      key={enc.data.id}
      encounter={enc.data}
      symptoms={symptoms.data ?? []}
      symptomsError={symptoms.error}
      onEncounter={(e) => enc.mutate(() => e)}
      reload={enc.reload}
    />
  );
}

type PreviewState = { key: string; result: TriageResult | null; error: string | null };

function TriageForm({
  encounter,
  symptoms,
  symptomsError,
  onEncounter,
  reload,
}: {
  encounter: Encounter;
  symptoms: Symptom[];
  symptomsError: Error | null;
  onEncounter: (e: Encounter) => void;
  reload: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [vitals, setVitals] = useState<VitalsDraft>(() => draftFromVitals(encounter.vitals));
  const [selected, setSelected] = useState<string[]>(encounter.symptoms);
  const [notes, setNotes] = useState(encounter.nurse_notes ?? "");
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [escalateOpen, setEscalateOpen] = useState(false);

  // Debounced live advisory preview (nothing stored server-side).
  const payloadKey = JSON.stringify({ vitals: toVitals(vitals), symptoms: [...selected].sort() });
  const debouncedKey = useDebounced(payloadKey, 500);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    const body = JSON.parse(debouncedKey) as { vitals: Vitals; symptoms: string[] };
    api.nurse.preview(body, ctrl.signal).then(
      (result) => setPreview({ key: debouncedKey, result, error: null }),
      (e: unknown) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        setPreview({ key: debouncedKey, result: null, error: errorMessage(e) });
      },
    );
    return () => ctrl.abort();
  }, [debouncedKey]);
  const previewPending = !preview || preview.key !== payloadKey;

  const version = encounter.queue?.version;
  const hasErrors = Object.keys(vitalsErrors(vitals)).length > 0;

  const handleError = (err: unknown) => {
    if (err instanceof ApiError && err.status === 409) setConflict(true);
    else setError(errorMessage(err));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (version === undefined) {
      setError("This encounter has no queue entry.");
      return;
    }
    if (hasErrors) {
      setError("Fix the highlighted vitals (or clear them) before saving.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const updated = await api.nurse.triage(encounter.id, {
        vitals: toVitals(vitals),
        symptoms: selected,
        notes: notes.trim() || undefined,
        version,
      });
      toast.success("Triage saved", `${updated.patient.full_name} is now waiting for the doctor.`);
      router.push("/staff/nurse");
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PatientHeader
        encounter={encounter}
        backHref="/staff/nurse"
        backLabel="Worklist"
        actions={
          !encounter.queue?.emergency && (
            <Button variant="danger" icon={<Siren className="size-4" aria-hidden />} onClick={() => setEscalateOpen(true)}>
              Escalate to emergency
            </Button>
          )
        }
      />

      {conflict && (
        <Alert
          tone="warning"
          title="This patient's queue entry changed — reload"
          className="mb-4"
          action={
            <Button
              size="sm"
              variant="secondary"
              icon={<RotateCw className="size-4" aria-hidden />}
              onClick={() => {
                setConflict(false);
                reload();
              }}
            >
              Reload
            </Button>
          }
        >
          Someone else updated this patient (e.g. escalation or doctor call). Reload to get the latest version; your entries
          will be kept on screen.
        </Alert>
      )}

      <form onSubmit={submit} noValidate className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_28rem]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Vitals" description="Leave a field blank if not measured — the advisory will list it as missing." />
            <CardBody>
              <VitalsForm value={vitals} onChange={setVitals} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Symptoms" description="Select all that apply." />
            <CardBody>
              {symptomsError ? (
                <ErrorState error={symptomsError} />
              ) : symptoms.length === 0 ? (
                <Spinner label="Loading symptoms" />
              ) : (
                <SymptomPicker symptoms={symptoms} selected={selected} onChange={setSelected} />
              )}
            </CardBody>
          </Card>
          <Card>
            <CardBody>
              <Field label="Nursing notes" hint="Observations for the doctor. Avoid diagnostic conclusions.">
                {(p) => <Textarea {...p} rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />}
              </Field>
            </CardBody>
          </Card>
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="lg" loading={busy} icon={<Save className="size-4" aria-hidden />}>
              Save triage &amp; send to doctor queue
            </Button>
            <p className="text-xs text-ink-500">Saves vitals and the advisory result; the doctor makes the clinical decision.</p>
          </div>
        </div>

        <aside className="space-y-3 xl:sticky xl:top-6 xl:self-start" aria-label="Live advisory preview">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink-700">
            <Eye className="size-4" aria-hidden /> Live preview — not saved
            {previewPending && <Spinner className="size-4" label="Updating preview" />}
          </p>
          {preview?.error ? (
            <Alert tone="warning" title="Preview unavailable">
              {preview.error}
            </Alert>
          ) : preview?.result ? (
            <TriageAdvisory result={preview.result} title="Advisory preview" live className={previewPending ? "opacity-70" : undefined} />
          ) : (
            <LoadingBlock label="Calculating advisory…" />
          )}
        </aside>
      </form>

      <EscalateModal
        open={escalateOpen}
        encounter={encounter}
        onClose={() => setEscalateOpen(false)}
        onDone={(e) => {
          setEscalateOpen(false);
          onEncounter(e);
          toast.success("Escalated to emergency", "Patient moved to the front of the queue.");
        }}
        onConflict={() => {
          setEscalateOpen(false);
          setConflict(true);
        }}
      />
    </>
  );
}

function EscalateModal({
  open,
  encounter,
  onClose,
  onDone,
  onConflict,
}: {
  open: boolean;
  encounter: Encounter;
  onClose: () => void;
  onDone: (e: Encounter) => void;
  onConflict: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (reason.trim().length < 3) {
      setError("Describe why this is an emergency.");
      return;
    }
    if (!encounter.queue) return;
    setBusy(true);
    setError(null);
    try {
      onDone(await api.nurse.escalate(encounter.id, { reason: reason.trim(), version: encounter.queue.version }));
      setReason("");
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) onConflict();
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Escalate to emergency"
      description="Moves the patient ahead of all routine entries and alerts the doctor queue. This is recorded in the audit trail."
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="danger" onClick={submit} loading={busy} icon={<Siren className="size-4" aria-hidden />}>
            Escalate now
          </Button>
        </>
      }
    >
      <Field label="Reason" required error={error}>
        {(p) => (
          <Textarea {...p} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Chest pain radiating to left arm with sweating" />
        )}
      </Field>
    </Modal>
  );
}
