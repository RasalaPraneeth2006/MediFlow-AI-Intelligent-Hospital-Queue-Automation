import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { EmergencyBanner } from "@/components/clinical/EmergencyBanner";
import { PriorityChip, QueueStatusChip } from "@/components/clinical/PriorityChip";
import { DemoBadge } from "@/components/ui/Badge";
import type { Encounter } from "@/lib/api";
import { formatDateTime, patientLine } from "@/lib/format";

/** Patient identity strip shared by nurse and doctor workspaces. */
export function PatientHeader({ encounter: e, backHref, backLabel, actions }: { encounter: Encounter; backHref: string; backLabel: string; actions?: ReactNode }) {
  const emergency = e.queue?.emergency || e.triage?.emergency;
  return (
    <div className="mb-6 space-y-4">
      <Link href={backHref} className="inline-flex items-center gap-1 text-sm font-medium text-ink-500 hover:text-ink-900">
        <ArrowLeft className="size-4" aria-hidden /> {backLabel}
      </Link>
      {emergency && (
        <EmergencyBanner>
          This patient is flagged as an emergency and stays at the front of the queue. Emergency flags are not cleared by
          re-triage.
        </EmergencyBanner>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[var(--shadow-card)]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {e.queue && <span className="rounded-lg bg-ink-900 px-2 py-0.5 font-mono text-sm font-bold text-white">{e.queue.token}</span>}
            <h1 className="font-display text-2xl font-bold text-ink-900">{e.patient.full_name}</h1>
            <DemoBadge label="Synthetic patient" />
          </div>
          <p className="mt-1 text-sm text-ink-500">
            {patientLine(e.patient)} · {e.department_name}
            {e.doctor_name ? ` · ${e.doctor_name}` : ""} · checked in {formatDateTime(e.created_at)}
          </p>
          {e.chief_complaint && (
            <p className="mt-2 text-sm text-ink-700">
              <span className="font-medium text-ink-500">Chief complaint: </span>“{e.chief_complaint}”
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {e.queue && <PriorityChip band={e.queue.emergency ? "emergency" : e.queue.priority_band} />}
            {e.queue && <QueueStatusChip status={e.queue.status} />}
          </div>
          {e.queue && <p className="mt-1.5 text-xs text-ink-500">Priority reason: {e.queue.priority_reason}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}
