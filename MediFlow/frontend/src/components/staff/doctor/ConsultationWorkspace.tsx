"use client";

import { Bot, FileSignature, Lock, Play, Save } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { TriageAdvisory } from "@/components/clinical/TriageAdvisory";
import { PrescriptionView } from "@/components/patient/PrescriptionView";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/EmptyState";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { ConfirmDialog } from "@/components/ui/Modal";
import { LoadingBlock } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { ApiError, api, errorMessage, type Consultation, type DoctorEncounter, type Encounter, type PrescriptionItem } from "@/lib/api";
import { todayISO } from "@/lib/format";
import { useApiData } from "@/lib/hooks";
import { useSession } from "@/lib/session";
import { PatientHeader } from "../PatientHeader";
import { AiReviewPanel } from "./AiReviewPanel";
import { ClinicalSummary } from "./ClinicalSummary";
import { itemIncomplete, PrescriptionEditor } from "./PrescriptionEditor";

export function ConsultationWorkspace() {
  const { encounterId } = useParams<{ encounterId: string }>();
  const id = Number(encounterId);
  const { session } = useSession();
  const toast = useToast();
  const enc = useApiData(() => api.doctor.encounter(id), [id]);
  const symptoms = useApiData(() => api.symptoms(), []);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  if (enc.loading) return <LoadingBlock label="Loading consultation…" />;
  if (enc.error || !enc.data)
    return (
      <Card>
        <ErrorState error={enc.error ?? new Error("Encounter not found")} onRetry={enc.reload} />
      </Card>
    );

  const e = enc.data;
  const myId = session?.kind === "staff" ? session.user.id : null;
  // Merge a plain Encounter response (from mutations) into the DoctorEncounter, keeping history.
  const apply = (updated: Encounter) => enc.mutate((prev) => ({ ...updated, history: prev?.history ?? [] }));

  const start = async () => {
    if (!e.queue) return;
    setStarting(true);
    setStartError(null);
    try {
      apply(await api.doctor.start(e.id, e.queue.version));
      toast.success("Consultation started");
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setStartError("This patient's queue entry changed — reloaded. Try again.");
        enc.reload();
      } else setStartError(errorMessage(err));
    } finally {
      setStarting(false);
    }
  };

  const c = e.consultation;
  const signed = c?.status === "signed";
  const mine = c !== null && c.doctor_id === myId;

  return (
    <>
      <PatientHeader encounter={e} backHref="/staff/doctor" backLabel="My queue" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <div className="space-y-6">
          {e.triage ? (
            <TriageAdvisory
              result={e.triage}
              title="AI triage advisory"
              footer={
                c && !signed ? (
                  <AiReviewPanel key={c.ai_review?.at ?? "none"} encounter={e} review={c.ai_review} disabled={!mine} onSaved={apply} />
                ) : c?.ai_review ? (
                  <p className="border-t border-slate-100 pt-3 text-sm text-ink-700">
                    Clinician review: <strong>{c.ai_review.decision}</strong>
                    {c.ai_review.note ? ` — “${c.ai_review.note}”` : ""}
                  </p>
                ) : (
                  <p className="border-t border-slate-100 pt-3 text-xs text-ink-500">
                    Start the consultation to record your Accept / Modify / Reject decision.
                  </p>
                )
              }
            />
          ) : (
            <Card>
              <CardHeader title="AI triage advisory" icon={<Bot className="size-5" aria-hidden />} />
              <CardBody>
                <p className="text-sm text-ink-500">
                  No triage advisory was recorded for this encounter (e.g. an emergency seen before triage). AI review is
                  not required to sign.
                </p>
              </CardBody>
            </Card>
          )}
          <ClinicalSummary encounter={e} symptoms={symptoms.data ?? []} />
        </div>

        <div className="space-y-6">
          {!c ? (
            <Card>
              <CardBody className="space-y-3 py-8 text-center">
                <p className="font-semibold text-ink-900">Consultation not started</p>
                <p className="text-sm text-ink-500">Starting assigns this patient to you and opens a draft consultation.</p>
                {startError && <Alert tone="danger">{startError}</Alert>}
                <Button onClick={start} loading={starting} disabled={!e.queue} icon={<Play className="size-4" aria-hidden />}>
                  Start consultation
                </Button>
              </CardBody>
            </Card>
          ) : signed ? (
            <SignedView encounter={e} consultation={c} />
          ) : !mine ? (
            <Alert tone="info" title="Read-only">
              This consultation is being handled by {c.doctor_name}. Only the consulting doctor can edit or sign it.
            </Alert>
          ) : (
            <ConsultationForm key={c.id} encounter={e} consultation={c} onSaved={apply} />
          )}
        </div>
      </div>
    </>
  );
}

function SignedView({ encounter: e, consultation: c }: { encounter: DoctorEncounter; consultation: Consultation }) {
  return (
    <div className="space-y-4">
      <Alert tone="success" title="Consultation signed and completed">
        Signed by {c.doctor_name}. The record is now read-only and visible to the patient in their portal.
      </Alert>
      {c.notes && (
        <Card>
          <CardHeader title="Clinical notes" icon={<Lock className="size-4" aria-hidden />} />
          <CardBody>
            <p className="whitespace-pre-line text-sm text-ink-700">{c.notes}</p>
          </CardBody>
        </Card>
      )}
      <PrescriptionView
        consultation={c}
        patientName={e.patient.full_name}
        mrn={e.patient.mrn}
        departmentName={e.department_name}
        onPrint={() => window.print()}
      />
    </div>
  );
}

function ConsultationForm({
  encounter: e,
  consultation: c,
  onSaved,
}: {
  encounter: DoctorEncounter;
  consultation: Consultation;
  onSaved: (e: Encounter) => void;
}) {
  const toast = useToast();
  const [diagnosis, setDiagnosis] = useState(c.diagnosis ?? "");
  const [notes, setNotes] = useState(c.notes ?? "");
  const [advice, setAdvice] = useState(c.advice ?? "");
  const [followUp, setFollowUp] = useState(c.follow_up_date ?? "");
  const [items, setItems] = useState<PrescriptionItem[]>(c.items);
  const [saving, setSaving] = useState(false);
  const [signing, setSigning] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reviewNeeded = e.triage !== null && c.ai_review === null;
  const incomplete = items.some(itemIncomplete);
  const canSign = !reviewNeeded && diagnosis.trim().length > 0 && !incomplete;

  const payload = () => ({
    diagnosis: diagnosis.trim() || null,
    notes: notes.trim() || null,
    advice: advice.trim() || null,
    follow_up_date: followUp || null,
    items: items.map((it) => ({ ...it, instructions: it.instructions?.trim() || null })),
  });

  const saveDraft = async (silent = false): Promise<boolean> => {
    if (incomplete) {
      setError("Complete or remove the highlighted medicine rows (medicine, dose, frequency and duration are required).");
      return false;
    }
    setSaving(true);
    setError(null);
    try {
      onSaved(await api.doctor.saveConsultation(e.id, payload()));
      if (!silent) toast.success("Draft saved");
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const sign = async () => {
    setSigning(true);
    try {
      const ok = await saveDraft(true);
      if (!ok) {
        setConfirmOpen(false);
        return;
      }
      onSaved(await api.doctor.sign(e.id));
      setConfirmOpen(false);
      toast.success("Consultation signed", "The patient has been notified in their demo inbox.");
    } catch (err) {
      setConfirmOpen(false);
      setError(errorMessage(err));
    } finally {
      setSigning(false);
    }
  };

  return (
    <Card>
      <CardHeader title="Consultation" description="Draft — only you can sign it." icon={<FileSignature className="size-5" aria-hidden />} />
      <CardBody className="space-y-5">
        <Field label="Diagnosis" required hint="Your clinical diagnosis (required to sign).">
          {(p) => <Input {...p} value={diagnosis} onChange={(ev) => setDiagnosis(ev.target.value)} />}
        </Field>
        <Field label="Clinical notes">
          {(p) => <Textarea {...p} rows={4} value={notes} onChange={(ev) => setNotes(ev.target.value)} />}
        </Field>
        <Field label="Advice to patient" hint="Shown to the patient on the prescription.">
          {(p) => <Textarea {...p} rows={3} value={advice} onChange={(ev) => setAdvice(ev.target.value)} />}
        </Field>
        <Field label="Follow-up date" className="max-w-xs">
          {(p) => <Input {...p} type="date" min={todayISO()} value={followUp} onChange={(ev) => setFollowUp(ev.target.value)} />}
        </Field>
        <div>
          <h3 className="mb-2 text-sm font-semibold text-ink-900">Prescription</h3>
          <PrescriptionEditor items={items} onChange={setItems} />
        </div>

        {reviewNeeded && (
          <Alert tone="warning" title="Review the AI advisory first">
            Record Accept, Modify or Reject on the advisory panel before signing.
          </Alert>
        )}
        {error && <Alert tone="danger">{error}</Alert>}

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
          <Button variant="secondary" onClick={() => saveDraft()} loading={saving && !signing} icon={<Save className="size-4" aria-hidden />}>
            Save draft
          </Button>
          <Button onClick={() => setConfirmOpen(true)} disabled={!canSign || saving} icon={<FileSignature className="size-4" aria-hidden />}>
            Sign &amp; complete consultation
          </Button>
          {!canSign && !reviewNeeded && (
            <p className="text-xs text-ink-500">{incomplete ? "Complete all medicine rows to sign." : "Add a diagnosis to sign."}</p>
          )}
        </div>
      </CardBody>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={sign}
        busy={signing}
        title="Sign & complete consultation?"
        confirmLabel="Sign & complete"
      >
        <p>
          By signing, you confirm that <strong>you are the responsible clinician</strong> for this diagnosis and
          prescription, made on your own assessment. AI suggestions were advisory only.
        </p>
        <p>The consultation becomes read-only, the visit is completed and the patient is notified (demo inbox).</p>
      </ConfirmDialog>
    </Card>
  );
}
