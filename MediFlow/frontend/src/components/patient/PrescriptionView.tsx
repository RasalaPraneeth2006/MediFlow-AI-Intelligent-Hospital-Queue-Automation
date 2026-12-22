"use client";

import { BadgeCheck, Printer } from "lucide-react";
import { LogoMark } from "@/components/layout/Logo";
import { DemoBadge } from "@/components/ui/Badge";
import type { Consultation } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

/** Print-friendly signed prescription. Original clinical values (drug/doctor/hospital) are preserved. */
export function PrescriptionView({
  consultation: c,
  patientName,
  mrn,
  hospitalName,
  departmentName,
  onPrint,
}: {
  consultation: Consultation;
  patientName?: string;
  mrn?: string;
  hospitalName?: string;
  departmentName?: string;
  onPrint?: () => void;
}) {
  const { t } = useI18n();
  return (
    <article className="print-area rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <LogoMark className="size-9" />
          <div>
            <p className="font-display font-bold text-ink-900">{hospitalName ?? "Prescription"}</p>
            {departmentName && <p className="text-sm text-ink-500">{departmentName}</p>}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1 text-right">
          <DemoBadge label={t("visits.demoRxBadge")} />
          {onPrint && (
            <button
              type="button"
              onClick={onPrint}
              className="no-print inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-semibold text-brand-700 hover:bg-brand-50"
            >
              <Printer className="size-4" aria-hidden /> {t("common.print")}
            </button>
          )}
        </div>
      </header>
      <dl className="grid grid-cols-2 gap-3 py-4 text-sm sm:grid-cols-4">
        {patientName && (
          <div>
            <dt className="text-xs text-ink-500">{t("visits.patient")}</dt>
            <dd className="font-medium text-ink-900">{patientName}</dd>
          </div>
        )}
        {mrn && (
          <div>
            <dt className="text-xs text-ink-500">{t("visits.mrn")}</dt>
            <dd className="font-mono font-medium text-ink-900">{mrn}</dd>
          </div>
        )}
        <div>
          <dt className="text-xs text-ink-500">{t("visits.doctor")}</dt>
          <dd className="font-medium text-ink-900">{c.doctor_name}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-500">{t("visits.signed")}</dt>
          <dd className="font-medium text-ink-900">{formatDateTime(c.signed_at)}</dd>
        </div>
      </dl>
      {c.diagnosis && (
        <section className="border-t border-slate-100 py-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500">{t("visits.diagnosis")}</h3>
          <p className="mt-1 text-ink-900">{c.diagnosis}</p>
        </section>
      )}
      <section className="border-t border-slate-100 py-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500">{t("visits.medicines")}</h3>
        {c.items.length === 0 ? (
          <p className="mt-1 text-sm text-ink-500">{t("visits.noMedicines")}</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="text-xs text-ink-500">
                <tr>
                  <th className="py-1 pr-3 font-medium">{t("visits.colMedicine")}</th>
                  <th className="py-1 pr-3 font-medium">{t("visits.colDose")}</th>
                  <th className="py-1 pr-3 font-medium">{t("visits.colFrequency")}</th>
                  <th className="py-1 pr-3 font-medium">{t("visits.colDuration")}</th>
                  <th className="py-1 font-medium">{t("visits.colInstructions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {c.items.map((it, i) => (
                  <tr key={i}>
                    <td className="py-1.5 pr-3 font-medium text-ink-900">{it.drug}</td>
                    <td className="py-1.5 pr-3">{it.dose}</td>
                    <td className="py-1.5 pr-3">{it.frequency}</td>
                    <td className="py-1.5 pr-3">{it.duration}</td>
                    <td className="py-1.5 text-ink-500">{it.instructions ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {c.advice && (
        <section className="border-t border-slate-100 py-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500">{t("visits.advice")}</h3>
          <p className="mt-1 whitespace-pre-line text-sm text-ink-700">{c.advice}</p>
        </section>
      )}
      {c.follow_up_date && (
        <p className="border-t border-slate-100 pt-3 text-sm text-ink-700">
          <span className="font-medium">{t("visits.followUp")}</span> {formatDate(c.follow_up_date)}
        </p>
      )}
      <footer className="mt-4 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-ink-500">
        <BadgeCheck className="mt-px size-4 shrink-0 text-brand-600" aria-hidden />
        {t("visits.rxFooter", { doctor: c.doctor_name })}
      </footer>
    </article>
  );
}
