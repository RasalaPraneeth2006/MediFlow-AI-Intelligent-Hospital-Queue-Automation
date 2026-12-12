"use client";

import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { DemoBadge } from "@/components/ui/Badge";
import { Card, CardHeader } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Field";
import { LoadingBlock } from "@/components/ui/Spinner";
import { api, type Department, type QueueStatus } from "@/lib/api";
import { QUEUE_STATUS_LABEL } from "@/lib/format";
import { useApiData } from "@/lib/hooks";
import { QueueBoard } from "./QueueBoard";

const STATUSES: QueueStatus[] = ["waiting_triage", "waiting_doctor", "called", "in_consultation", "completed"];

/** Polls GET /queue every 10s with department/status filters. */
export function LiveQueuePanel({ departments, title = "Live queue" }: { departments?: Department[]; title?: string }) {
  const [departmentId, setDepartmentId] = useState("");
  const [status, setStatus] = useState<QueueStatus | "">("");
  const q = useApiData(
    () =>
      api.queue.list({
        department_id: departmentId ? Number(departmentId) : undefined,
        status: status || undefined,
      }),
    [departmentId, status],
    { pollMs: 10_000 },
  );

  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            {title} <DemoBadge />
          </span>
        }
        description="Emergency first, then severity + waiting time. Refreshes every 10 seconds."
        action={
          <button
            type="button"
            onClick={q.reload}
            className="rounded-lg p-1.5 text-ink-500 hover:bg-slate-100 hover:text-ink-900"
            aria-label="Refresh queue"
          >
            <RefreshCw className="size-4" aria-hidden />
          </button>
        }
      />
      <div className="flex flex-wrap gap-2 border-b border-slate-100 px-4 py-3">
        {departments && (
          <Select
            aria-label="Filter by department"
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="w-auto min-w-40"
          >
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        )}
        <Select
          aria-label="Filter by status"
          value={status}
          onChange={(e) => setStatus(e.target.value as QueueStatus | "")}
          className="w-auto min-w-40"
        >
          <option value="">Active statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {QUEUE_STATUS_LABEL[s]}
            </option>
          ))}
        </Select>
      </div>
      {q.loading && !q.data ? (
        <LoadingBlock label="Loading queue…" />
      ) : q.error && !q.data ? (
        <ErrorState error={q.error} onRetry={q.reload} />
      ) : (
        <QueueBoard entries={q.data ?? []} />
      )}
    </Card>
  );
}
