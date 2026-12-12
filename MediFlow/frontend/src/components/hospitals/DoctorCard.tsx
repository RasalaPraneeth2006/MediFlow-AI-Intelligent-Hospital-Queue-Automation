import { CalendarPlus, GraduationCap, Languages } from "lucide-react";
import { DemoBadge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import type { Doctor } from "@/lib/api";
import { formatINR } from "@/lib/format";

export function DoctorCard({ doctor, bookHref }: { doctor: Doctor; bookHref?: string }) {
  const initials = doctor.full_name
    .replace(/^Dr\.?\s*/i, "")
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <article className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[var(--shadow-card)]">
      <div className="flex items-start gap-3">
        <div className="grid size-11 shrink-0 place-items-center rounded-full bg-sky-tint font-semibold text-sky-800" aria-hidden>
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold text-ink-900">{doctor.full_name}</h3>
            <DemoBadge />
          </div>
          <p className="text-sm text-ink-500">
            {[doctor.specialty, doctor.department_name].filter(Boolean).join(" · ") || "General"}
          </p>
        </div>
      </div>
      <dl className="mt-3 space-y-1 text-sm text-ink-700">
        {doctor.qualifications && (
          <div className="flex gap-2">
            <dt>
              <GraduationCap className="size-4 text-ink-500" aria-label="Qualifications" />
            </dt>
            <dd>
              {doctor.qualifications}
              {doctor.experience_years !== null && ` · ${doctor.experience_years} yrs experience`}
            </dd>
          </div>
        )}
        {doctor.languages.length > 0 && (
          <div className="flex gap-2">
            <dt>
              <Languages className="size-4 text-ink-500" aria-label="Languages" />
            </dt>
            <dd>{doctor.languages.join(", ")}</dd>
          </div>
        )}
      </dl>
      <div className="mt-4 flex items-center justify-between gap-2">
        <p className="text-xs text-ink-500">
          Fee <span className="font-semibold text-ink-900">{formatINR(doctor.consultation_fee)}</span>
          <span className="block">simulated — no payment taken</span>
        </p>
        {bookHref && (
          <ButtonLink href={bookHref} size="sm" variant="subtle" icon={<CalendarPlus className="size-4" aria-hidden />}>
            Book (simulated)
          </ButtonLink>
        )}
      </div>
    </article>
  );
}
