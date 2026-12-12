import { Siren } from "lucide-react";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import type { QueueEntry } from "@/lib/api";
import { cn, formatWait } from "@/lib/format";
import { PriorityChip, QueueStatusChip } from "./PriorityChip";

/**
 * Shared queue board (reception, nurse, doctor, live queue page).
 * Shows token, patient, band chip, wait and the explicit priority reason.
 */
export function QueueBoard({
  entries,
  actions,
  emptyTitle = "Queue is empty",
  emptyDescription = "New check-ins will appear here.",
  showDoctor = true,
}: {
  entries: QueueEntry[];
  actions?: (entry: QueueEntry) => ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  showDoctor?: boolean;
}) {
  if (entries.length === 0) return <EmptyState title={emptyTitle} description={emptyDescription} />;
  return (
    <ol className="divide-y divide-slate-100" aria-label="Queue, highest priority first">
      {entries.map((e) => (
        <li
          key={e.id}
          className={cn(
            "grid gap-3 px-4 py-3 sm:grid-cols-[4.5rem_minmax(0,1fr)_auto] sm:items-center",
            e.emergency && "border-l-4 border-red-700 bg-red-50/60",
          )}
        >
          <div className="flex items-center gap-3 sm:block">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">
              {e.rank !== null ? `#${e.rank}` : "—"}
            </p>
            <p className="font-mono text-sm font-bold text-ink-900">{e.token}</p>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate font-semibold text-ink-900">{e.patient_name}</p>
              {e.emergency ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-700 px-2 py-0.5 text-xs font-bold uppercase text-white">
                  <Siren className="size-3" aria-hidden /> Emergency
                </span>
              ) : (
                <PriorityChip band={e.priority_band} />
              )}
              <QueueStatusChip status={e.status} />
            </div>
            <p className="mt-0.5 text-xs text-ink-500">
              {e.department_name}
              {showDoctor && ` · ${e.doctor_name ?? "Any doctor"}`} · waiting {formatWait(e.wait_minutes)}
            </p>
            <p className="mt-1 text-xs text-ink-700">
              <span className="font-medium text-ink-500">Priority reason: </span>
              {e.priority_reason}
            </p>
          </div>
          {actions && <div className="flex flex-wrap gap-2 sm:justify-end">{actions(e)}</div>}
        </li>
      ))}
    </ol>
  );
}
