import { History, NotebookPen, ShieldCheck } from "lucide-react";
import { VitalsSummary } from "@/components/clinical/VitalsSummary";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import type { DoctorEncounter, Symptom } from "@/lib/api";
import { formatDate, formatDateTime, humanize } from "@/lib/format";

export function ClinicalSummary({ encounter: e, symptoms }: { encounter: DoctorEncounter; symptoms: Symptom[] }) {
  const label = (code: string) => symptoms.find((s) => s.code === code);
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Nursing intake"
          description={e.triaged_by ? `Recorded by ${e.triaged_by} · ${formatDateTime(e.triaged_at)}` : "Not triaged yet"}
          icon={<NotebookPen className="size-5" aria-hidden />}
        />
        <CardBody className="space-y-4">
          <VitalsSummary vitals={e.vitals} />
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500">Symptoms</h3>
            {e.symptoms.length === 0 ? (
              <p className="mt-1 text-sm text-ink-500">None recorded.</p>
            ) : (
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {e.symptoms.map((c) => {
                  const s = label(c);
                  return (
                    <li key={c}>
                      <Badge tone={s?.red_flag ? "red" : "neutral"}>
                        {s?.label ?? humanize(c)}
                        {s?.red_flag ? " (red flag)" : ""}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500">Nurse notes</h3>
            <p className="mt-1 whitespace-pre-line text-sm text-ink-700">{e.nurse_notes || "—"}</p>
          </div>
          <p className="flex items-center gap-1.5 text-xs text-ink-500">
            <ShieldCheck className="size-3.5 text-brand-600" aria-hidden />
            Consent: treatment {e.consent.treatment ? "✓" : "✗"} · data processing {e.consent.data_processing ? "✓" : "✗"} — captured by{" "}
            {e.consent.captured_by}, {formatDateTime(e.consent.captured_at)}
          </p>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Previous visits at this hospital" icon={<History className="size-5" aria-hidden />} />
        <CardBody>
          {e.history.length === 0 ? (
            <p className="text-sm text-ink-500">No previous signed visits.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {e.history.map((h) => (
                <li key={h.id} className="py-2 text-sm">
                  <p className="font-medium text-ink-900">{h.diagnosis ?? "No diagnosis recorded"}</p>
                  <p className="text-xs text-ink-500">
                    {formatDate(h.created_at)} · {h.doctor_name ?? "—"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
