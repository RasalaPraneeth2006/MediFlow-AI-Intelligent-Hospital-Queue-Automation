"use client";

import { Activity, Building2, CheckCircle2, Clock, LifeBuoy, PauseCircle, UserRound, Users } from "lucide-react";
import { DemoBadge } from "@/components/ui/Badge";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Spinner";
import { StatTile } from "@/components/ui/StatTile";
import { api } from "@/lib/api";
import { useApiData } from "@/lib/hooks";

export function PlatformOverview() {
  const m = useApiData(() => api.platform.metrics(), [], { pollMs: 60_000 });
  if (m.loading) return <LoadingBlock label="Loading platform metrics…" />;
  if (m.error || !m.data)
    return (
      <Card>
        <ErrorState error={m.error} onRetry={m.reload} />
      </Card>
    );
  const d = m.data;
  const maxPlan = Math.max(1, ...d.by_plan.map((p) => p.count));
  return (
    <>
      <PageHeader
        eyebrow="Platform administration"
        title="Platform overview"
        description="Governance metrics across all hospitals. Platform admins have no access to clinical records."
      />
      <section aria-label="Hospitals" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Hospitals" value={d.hospitals.total} icon={<Building2 className="size-5" aria-hidden />} />
        <StatTile label="Verified" value={d.hospitals.verified} icon={<CheckCircle2 className="size-5" aria-hidden />} tone="slate" />
        <StatTile label="Pending verification" value={d.hospitals.pending} icon={<Clock className="size-5" aria-hidden />} tone="amber" />
        <StatTile label="Suspended" value={d.hospitals.suspended} icon={<PauseCircle className="size-5" aria-hidden />} tone="slate" />
      </section>
      <section aria-label="Usage" className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Staff accounts" value={d.staff_total} icon={<Users className="size-5" aria-hidden />} tone="sky" />
        <StatTile label="Patients" value={d.patients_total} icon={<UserRound className="size-5" aria-hidden />} tone="sky" />
        <StatTile
          label="Encounters today"
          value={d.encounters_today}
          hint={`${d.encounters_total} all-time`}
          icon={<Activity className="size-5" aria-hidden />}
        />
        <StatTile label="Open support tickets" value={d.open_tickets} icon={<LifeBuoy className="size-5" aria-hidden />} tone="amber" />
      </section>
      <Card className="mt-6 max-w-2xl">
        <CardHeader title="Hospitals by plan" description="Subscription plans are simulated — no real billing." action={<DemoBadge />} />
        {d.by_plan.length === 0 ? (
          <EmptyState title="No plans assigned" />
        ) : (
          <ul className="space-y-3 px-5 py-4">
            {d.by_plan.map((p) => (
              <li key={p.plan_code} className="grid grid-cols-[7rem_1fr_2rem] items-center gap-3 text-sm">
                <span className="font-mono font-semibold text-ink-900">{p.plan_code}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                  <span className="block h-full rounded-full bg-brand-500" style={{ width: `${(p.count / maxPlan) * 100}%` }} />
                </span>
                <span className="tabular text-right font-semibold text-ink-900">{p.count}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
