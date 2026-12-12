"use client";

import { AuditTable } from "@/components/admin/AuditTable";
import { Card } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Spinner";
import { api } from "@/lib/api";
import { useApiData } from "@/lib/hooks";

export function PlatformAudit() {
  const audit = useApiData(() => api.platform.audit(), []);
  return (
    <>
      <PageHeader
        title="Platform audit log"
        description="Privileged platform actions: onboarding, verification, suspension, plan and admin-account changes."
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
