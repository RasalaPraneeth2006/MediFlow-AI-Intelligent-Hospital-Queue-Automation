import { ArrowRight, MapPin, Phone } from "lucide-react";
import Link from "next/link";
import { Badge, DemoBadge } from "@/components/ui/Badge";
import type { Hospital } from "@/lib/api";

export function HospitalCard({ hospital }: { hospital: Hospital }) {
  const active = hospital.departments.filter((d) => d.is_active);
  const shown = active.slice(0, 5);
  return (
    <article className="group relative flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[var(--shadow-card)] transition-shadow hover:shadow-[var(--shadow-lift)]">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-display text-lg font-bold leading-snug text-ink-900">
          <Link href={`/hospitals/${hospital.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            <span className="relative">{hospital.name}</span>
          </Link>
        </h3>
        <DemoBadge />
      </div>
      <p className="mt-1 flex items-start gap-1.5 text-sm text-ink-500">
        <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
        {hospital.address ? `${hospital.address}, ` : ""}
        {hospital.city}, {hospital.state}
      </p>
      {hospital.phone && (
        <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-500">
          <Phone className="size-4 shrink-0" aria-hidden />
          {hospital.phone} <span className="text-xs">(fictional)</span>
        </p>
      )}
      <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Departments">
        {shown.map((d) => (
          <li key={d.id}>
            <Badge tone="brand">{d.name}</Badge>
          </li>
        ))}
        {active.length > shown.length && (
          <li>
            <Badge>+{active.length - shown.length} more</Badge>
          </li>
        )}
      </ul>
      <Link
        href={`/hospitals/${hospital.id}`}
        className="relative mt-5 inline-flex items-center gap-1 self-start text-sm font-semibold text-brand-700 hover:text-brand-900"
      >
        View doctors &amp; book (simulated)
        <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </Link>
    </article>
  );
}
