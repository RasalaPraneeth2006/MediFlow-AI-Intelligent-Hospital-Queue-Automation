"use client";

import { ArrowLeft, CalendarPlus, MapPin, Phone, Stethoscope } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Badge, DemoBadge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { LoadingBlock } from "@/components/ui/Spinner";
import { api } from "@/lib/api";
import { cn } from "@/lib/format";
import { useApiData } from "@/lib/hooks";
import { useSession } from "@/lib/session";
import { DoctorCard } from "./DoctorCard";

export function HospitalDetailView() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const { session } = useSession();
  const [deptFilter, setDeptFilter] = useState<number | null>(null);
  const hospital = useApiData(() => api.public.hospital(id), [id], { enabled: Number.isFinite(id) });

  const bookHref = (q: Record<string, number>) => {
    const sp = new URLSearchParams({ hospital_id: String(id) });
    Object.entries(q).forEach(([k, v]) => sp.set(k, String(v)));
    const target = `/patient/book?${sp.toString()}`;
    return session?.kind === "patient" ? target : `/patient/login?next=${encodeURIComponent(target)}`;
  };

  if (!Number.isFinite(id)) return <EmptyState title="Hospital not found" />;
  if (hospital.loading) return <LoadingBlock label="Loading hospital…" />;
  if (hospital.error || !hospital.data)
    return <ErrorState error={hospital.error ?? new Error("Not found")} onRetry={hospital.reload} />;

  const h = hospital.data;
  const departments = h.departments.filter((d) => d.is_active);
  const doctors = h.doctors.filter((d) => d.is_active && (deptFilter === null || d.department_id === deptFilter));

  return (
    <div>
      <Link href="/hospitals" className="inline-flex items-center gap-1 text-sm font-medium text-ink-500 hover:text-ink-900">
        <ArrowLeft className="size-4" aria-hidden /> All hospitals
      </Link>
      <section className="mt-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[var(--shadow-card)] sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <DemoBadge label="Demo hospital" />
              {h.status === "verified" && <Badge tone="green">Verified in demo network</Badge>}
            </div>
            <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-ink-900">{h.name}</h1>
            <p className="mt-2 flex items-start gap-1.5 text-ink-500">
              <MapPin className="mt-1 size-4 shrink-0" aria-hidden />
              {h.address}, {h.city}, {h.state}
            </p>
            {h.phone && (
              <p className="mt-1 flex items-center gap-1.5 text-ink-500">
                <Phone className="size-4" aria-hidden /> {h.phone} <span className="text-xs">(fictional number)</span>
              </p>
            )}
          </div>
          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            <ButtonLink href={bookHref({})} size="lg" icon={<CalendarPlus className="size-4" aria-hidden />}>
              Book (simulated)
            </ButtonLink>
            <p className="text-xs text-ink-500">
              {session?.kind === "patient" ? "No real appointment is created." : "You'll sign in with your mobile first."}
            </p>
          </div>
        </div>
      </section>

      <section className="mt-8" aria-labelledby="dept-h">
        <h2 id="dept-h" className="font-display text-xl font-bold text-ink-900">
          Departments
        </h2>
        {departments.length === 0 ? (
          <p className="mt-2 text-sm text-ink-500">No departments listed.</p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filter doctors by department">
            <button
              type="button"
              onClick={() => setDeptFilter(null)}
              aria-pressed={deptFilter === null}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm font-medium",
                deptFilter === null ? "border-brand-700 bg-brand-700 text-white" : "border-slate-300 bg-white text-ink-700 hover:border-slate-400",
              )}
            >
              All
            </button>
            {departments.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDeptFilter(d.id)}
                aria-pressed={deptFilter === d.id}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-sm font-medium",
                  deptFilter === d.id ? "border-brand-700 bg-brand-700 text-white" : "border-slate-300 bg-white text-ink-700 hover:border-slate-400",
                )}
              >
                {d.name}
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="mt-8" aria-labelledby="doc-h">
        <h2 id="doc-h" className="font-display text-xl font-bold text-ink-900">
          Doctors
        </h2>
        {doctors.length === 0 ? (
          <EmptyState icon={<Stethoscope className="size-5" aria-hidden />} title="No doctors listed for this filter" />
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {doctors.map((d) => (
              <DoctorCard
                key={d.id}
                doctor={d}
                bookHref={bookHref(
                  d.department_id ? { department_id: d.department_id, doctor_id: d.id } : { doctor_id: d.id },
                )}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
