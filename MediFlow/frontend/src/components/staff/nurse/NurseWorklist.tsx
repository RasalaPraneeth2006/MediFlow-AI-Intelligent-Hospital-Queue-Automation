"use client";

import { HeartPulse } from "lucide-react";
import { QueueBoard } from "@/components/clinical/QueueBoard";
import { DemoBadge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Spinner";
import { api } from "@/lib/api";
import { useApiData } from "@/lib/hooks";

export function NurseWorklist() {
  const list = useApiData(() => api.nurse.worklist(), [], { pollMs: 10_000 });
  const entries = list.data ?? [];
  const waiting = entries.filter((e) => e.status === "waiting_triage");
  const retriage = entries.filter((e) => e.status !== "waiting_triage");

  return (
    <>
      <PageHeader
        eyebrow="Nursing"
        title="Triage worklist"
        description="Record vitals and symptoms. The advisory score supports — never replaces — your clinical judgement. Refreshes every 10 seconds."
      />
      {list.loading ? (
        <LoadingBlock label="Loading worklist…" />
      ) : list.error && !list.data ? (
        <Card>
          <ErrorState error={list.error} onRetry={list.reload} />
        </Card>
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader
              title={
                <span className="flex items-center gap-2">
                  Waiting for triage ({waiting.length}) <DemoBadge />
                </span>
              }
              icon={<HeartPulse className="size-5" aria-hidden />}
            />
            <QueueBoard
              entries={waiting}
              emptyTitle="Nobody is waiting for triage"
              emptyDescription="New check-ins from the front desk appear here automatically."
              actions={(e) => (
                <ButtonLink href={`/staff/nurse/${e.encounter_id}`} size="sm" variant={e.emergency ? "danger" : "primary"}>
                  Triage
                </ButtonLink>
              )}
            />
          </Card>
          {retriage.length > 0 && (
            <Card>
              <CardHeader title={`Waiting for doctor — re-triage if condition changes (${retriage.length})`} />
              <QueueBoard
                entries={retriage}
                actions={(e) => (
                  <ButtonLink href={`/staff/nurse/${e.encounter_id}`} size="sm" variant="secondary">
                    Re-triage
                  </ButtonLink>
                )}
              />
            </Card>
          )}
        </div>
      )}
    </>
  );
}
