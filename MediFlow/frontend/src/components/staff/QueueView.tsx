"use client";

import { LiveQueuePanel } from "@/components/clinical/LiveQueuePanel";
import { PageHeader } from "@/components/ui/PageHeader";
import { api } from "@/lib/api";
import { useApiData } from "@/lib/hooks";

export function QueueView() {
  const departments = useApiData(() => api.reception.departments().catch(() => []), []);
  return (
    <>
      <PageHeader
        title="Live queue"
        description="Ordering is deterministic and explained: emergencies first (by escalation time), then severity points plus 1 point per 5 minutes waited; ties go to earlier check-in."
      />
      <LiveQueuePanel departments={departments.data ?? undefined} />
    </>
  );
}
