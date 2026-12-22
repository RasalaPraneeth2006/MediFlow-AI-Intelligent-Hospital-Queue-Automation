"use client";

import { ChevronDown, FileText } from "lucide-react";
import { useState } from "react";
import { Badge, DemoBadge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Spinner";
import { api } from "@/lib/api";
import { cn, ENCOUNTER_STATUS_LABEL, formatDate } from "@/lib/format";
import { useApiData } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import { PrescriptionView } from "./PrescriptionView";

export function VisitsView() {
  const { session } = useSession();
  const { t } = useI18n();
  const visits = useApiData(() => api.patient.visits(), []);
  const [open, setOpen] = useState<number | null>(null);
  const patient = session?.kind === "patient" ? session.patient : null;

  const print = (id: number) => {
    setOpen(id);
    setTimeout(() => window.print(), 50);
  };

  return (
    <div>
      <PageHeader title={t("visits.title")} description={t("visits.desc")} />
      {visits.loading ? (
        <LoadingBlock />
      ) : visits.error ? (
        <Card>
          <ErrorState error={visits.error} onRetry={visits.reload} />
        </Card>
      ) : !visits.data || visits.data.length === 0 ? (
        <Card>
          <EmptyState icon={<FileText className="size-5" aria-hidden />} title={t("visits.emptyTitle")} description={t("visits.emptyDesc")} />
        </Card>
      ) : (
        <ul className="space-y-3">
          {visits.data.map((v) => {
            const isOpen = open === v.id;
            return (
              <li key={v.id} className={cn(open !== null && !isOpen && "print:hidden")}>
                <Card className="overflow-hidden">
                  <div className="no-print flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-ink-900">{v.hospital_name}</p>
                        <DemoBadge />
                      </div>
                      <p className="text-sm text-ink-500">
                        {formatDate(v.created_at)} · {v.department_name}
                        {v.doctor_name ? ` · ${v.doctor_name}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={v.status === "completed" ? "green" : "sky"}>{ENCOUNTER_STATUS_LABEL[v.status]}</Badge>
                      {v.prescription ? (
                        <button
                          type="button"
                          onClick={() => setOpen(isOpen ? null : v.id)}
                          aria-expanded={isOpen}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-brand-700 hover:bg-brand-50"
                        >
                          {t("visits.prescription")}
                          <ChevronDown className={cn("size-4 transition-transform", isOpen && "rotate-180")} aria-hidden />
                        </button>
                      ) : (
                        <span className="text-xs text-ink-500">{t("visits.noSignedRx")}</span>
                      )}
                    </div>
                  </div>
                  {isOpen && v.prescription && (
                    <div className="border-t border-slate-100 bg-slate-50/50 p-3 sm:p-4 print:border-0 print:bg-white print:p-0">
                      <PrescriptionView
                        consultation={v.prescription}
                        patientName={patient?.full_name}
                        mrn={patient?.mrn}
                        hospitalName={v.hospital_name}
                        departmentName={v.department_name}
                        onPrint={() => print(v.id)}
                      />
                    </div>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
