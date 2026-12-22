"use client";

import { Clock, Hospital } from "lucide-react";
import { QueueStatusChip } from "@/components/clinical/PriorityChip";
import { DemoBadge } from "@/components/ui/Badge";
import type { PatientVisit } from "@/lib/api";
import { formatWait } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

export function ActiveVisitCard({ visit }: { visit: PatientVisit }) {
  const { lang, t } = useI18n();
  const q = visit.queue;
  return (
    <article className="overflow-hidden rounded-3xl bg-brand-900 text-white shadow-[var(--shadow-lift)]" aria-live="polite">
      <div className="flex items-center justify-between px-5 pt-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-200">{t("visit.today")}</p>
        <DemoBadge className="border-white/40 bg-white/10 text-white" />
      </div>
      <div className="grid grid-cols-2 gap-4 px-5 py-4">
        <div>
          <p className="text-xs text-brand-200">{t("visit.token")}</p>
          <p className="font-mono text-3xl font-bold sm:text-4xl">{q?.token ?? "—"}</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-brand-200">{t("visit.position")}</p>
          <p className="font-display text-3xl font-bold sm:text-4xl">
            {q?.rank ? (lang === "en" ? ordinal(q.rank) : `#${q.rank}`) : q?.status === "called" ? t("visit.now") : "—"}
          </p>
        </div>
      </div>
      <div className="space-y-2 bg-white/6 px-5 py-4 text-sm">
        {q && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-white px-0.5 py-px">
              <QueueStatusChip status={q.status} />
            </span>
            <span className="inline-flex items-center gap-1 text-brand-100">
              <Clock className="size-4" aria-hidden /> {t("visit.waiting", { time: formatWait(q.wait_minutes) })}
            </span>
          </div>
        )}
        {q?.status === "called" && <p className="font-semibold text-white">{t("visit.calledAlert")}</p>}
        <p className="flex items-start gap-1.5 text-brand-100">
          <Hospital className="mt-0.5 size-4 shrink-0" aria-hidden />
          {visit.hospital_name} · {visit.department_name}
          {visit.doctor_name ? ` · ${visit.doctor_name}` : ""}
        </p>
        <p className="text-xs text-brand-200/80">{t("visit.orderNote")}</p>
      </div>
    </article>
  );
}
