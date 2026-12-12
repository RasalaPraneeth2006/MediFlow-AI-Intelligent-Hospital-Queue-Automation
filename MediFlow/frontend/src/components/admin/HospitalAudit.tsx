"use client";

import { AuditTable } from "@/components/admin/AuditTable";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Spinner";
import { api } from "@/lib/api";
import { useApiData } from "@/lib/hooks";

export function HospitalAudit() {
  const audit = useApiData(() => api.hospitalAdmin.audit(), []);
  return (
    <>
      <PageHeader
        title="Audit log"
        description="Security-sensitive, clinical and administrative actions in your hospital. Entries are append-only."
      />
      <Card>
        {audit.loading ? (
          <LoadingBlock />
        ) : audit.error ? (
          <ErrorState error={audit.error} onRetry={audit.reload} />
        ) : (
          <AuditTable events={audit.data ?? []} />
        )}
      </Card>
    </>
  );
}
