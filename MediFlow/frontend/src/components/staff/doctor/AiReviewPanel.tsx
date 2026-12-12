"use client";

import { CheckCircle2, PencilLine, XCircle } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field, Textarea } from "@/components/ui/Field";
import { api, errorMessage, type AiReviewDecision, type Consultation, type Encounter } from "@/lib/api";
import { cn, formatDateTime } from "@/lib/format";

const OPTIONS: { value: AiReviewDecision; label: string; icon: typeof CheckCircle2; help: string }[] = [
  { value: "accepted", label: "Accept", icon: CheckCircle2, help: "I agree with the suggested priority after my own assessment." },
  { value: "modified", label: "Modify", icon: PencilLine, help: "I partly agree; my assessment differs — explain how." },
  { value: "rejected", label: "Reject", icon: XCircle, help: "I disagree with the suggestion — explain why." },
];

const DECISION_LABEL: Record<AiReviewDecision, string> = { accepted: "Accepted", modified: "Modified", rejected: "Rejected" };

/** Explicit, attributable clinician review of the AI advisory (required before signing). */
export function AiReviewPanel({
  encounter,
  review,
  disabled,
  onSaved,
}: {
  encounter: Encounter;
  review: Consultation["ai_review"];
  disabled?: boolean;
  onSaved: (e: Encounter) => void;
}) {
  const [decision, setDecision] = useState<AiReviewDecision | null>(review?.decision ?? null);
  const [note, setNote] = useState(review?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);
  const noteRequired = decision === "modified" || decision === "rejected";
  const unchanged = review !== null && review.decision === decision && (review.note ?? "") === note;

  const save = async () => {
    if (!decision) {
      setError("Choose Accept, Modify or Reject.");
      return;
    }
    if (noteRequired && note.trim().length < 3) {
      setNoteError("A note is required when you modify or reject the suggestion.");
      return;
    }
    setNoteError(null);
    setBusy(true);
    setError(null);
    try {
      onSaved(await api.doctor.aiReview(encounter.id, { decision, note: note.trim() || undefined }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 border-t border-slate-100 pt-4">
      <h4 className="text-sm font-semibold text-ink-900">Your review of this suggestion</h4>
      {review && (
        <p className="text-xs text-ink-500">
          Recorded: <strong className="text-ink-700">{DECISION_LABEL[review.decision]}</strong> at {formatDateTime(review.at)}
          {review.note ? ` — “${review.note}”` : ""}
        </p>
      )}
      <div role="radiogroup" aria-label="AI suggestion decision" className="grid grid-cols-3 gap-2">
        {OPTIONS.map((o) => {
          const Icon = o.icon;
          const on = decision === o.value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={disabled}
              onClick={() => {
                setDecision(o.value);
                setError(null);
              }}
              className={cn(
                "flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-sm font-semibold transition-colors disabled:opacity-60",
                on ? "border-brand-700 bg-brand-700 text-white" : "border-slate-300 bg-white text-ink-700 hover:border-slate-400",
              )}
            >
              <Icon className="size-5" aria-hidden />
              {o.label}
            </button>
          );
        })}
      </div>
      {decision && <p className="text-xs text-ink-500">{OPTIONS.find((o) => o.value === decision)?.help}</p>}
      <Field label={noteRequired ? "Review note" : "Review note (optional)"} required={noteRequired} error={noteError}>
        {(p) => <Textarea {...p} rows={2} value={note} disabled={disabled} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      {error && <Alert tone="danger">{error}</Alert>}
      <Button variant="secondary" onClick={save} loading={busy} disabled={disabled || !decision || unchanged}>
        {review ? "Update review" : "Record review"}
      </Button>
    </div>
  );
}
