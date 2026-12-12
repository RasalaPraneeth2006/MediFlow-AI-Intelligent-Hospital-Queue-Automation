"use client";

import { Activity, CheckCircle2, Clock, Hourglass, Siren, Stethoscope, UserCheck } from "lucide-react";
import { Badge, DemoBadge } from "@/components/ui/Badge";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Spinner";
import { StatTile } from "@/components/ui/StatTile";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/Table";
import { api, type StaffRole } from "@/lib/api";
import { useApiData } from "@/lib/hooks";
import { ROLE_LABEL } from "@/lib/session";

export function AdminOverview() {
  const o = useApiData(() => api.hospitalAdmin.overview(), [], { pollMs: 30_000 });
  if (o.loading) return <LoadingBlock label="Loading overview…" />;
  if (o.error || !o.data)
    return (
      <Card>
        <ErrorState error={o.error} onRetry={o.reload} />
      </Card>
    );
  const { hospital, today, staff_counts, by_department } = o.data;
  return (
    <>
      <PageHeader
        eyebrow="Hospital admin"
        title={hospital.name}
        description={`${hospital.city}, ${hospital.state} · Plan: ${hospital.plan_code ?? "none"} (simulated)`}
        actions={
          <>
            <Badge tone={hospital.status === "verified" ? "green" : hospital.status === "suspended" ? "red" : "amber"}>
              {hospital.status}
            </Badge>
            <DemoBadge />
          </>
        }
      />
      <section aria-label="Today" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Checked in today" value={today.checked_in} icon={<UserCheck className="size-5" aria-hidden />} />
        <StatTile label="Waiting" value={today.waiting} icon={<Hourglass className="size-5" aria-hidden />} tone="sky" />
        <StatTile
          label="In consultation"
          value={today.in_consultation}
          icon={<Stethoscope className="size-5" aria-hidden />}
        />
        <StatTile label="Completed" value={today.completed} icon={<CheckCircle2 className="size-5" aria-hidden />} tone="slate" />
        <StatTile label="Emergencies" value={today.emergencies} icon={<Siren className="size-5" aria-hidden />} tone="red" />
        <StatTile
          label="Avg. wait"
          value={`${Math.round(today.avg_wait_minutes)} min`}
          icon={<Clock className="size-5" aria-hidden />}
          tone="amber"
        />
      </section>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card>
          <CardHeader title="By department (today)" icon={<Activity className="size-5" aria-hidden />} action={<DemoBadge />} />
          {by_department.length === 0 ? (
            <EmptyState title="No activity yet today" />
          ) : (
            <Table className="min-w-0">
              <THead>
                <tr>
                  <TH>Department</TH>
                  <TH className="text-right">Waiting</TH>
                  <TH className="text-right">Completed</TH>
                </tr>
              </THead>
              <TBody>
                {by_department.map((d) => (
                  <TR key={d.department_name}>
                    <TD className="font-medium text-ink-900">{d.department_name}</TD>
                    <TD className="tabular text-right">{d.waiting}</TD>
                    <TD className="tabular text-right">{d.completed}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
        <Card className="self-start">
          <CardHeader title="Staff" action={<DemoBadge />} />
          <ul className="divide-y divide-slate-100">
            {(Object.entries(staff_counts) as [StaffRole, number][]).map(([role, n]) => (
              <li key={role} className="flex items-center justify-between px-5 py-2.5 text-sm">
                <span className="text-ink-700">{ROLE_LABEL[role] ?? role}</span>
                <span className="tabular font-semibold text-ink-900">{n}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
