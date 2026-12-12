"use client";

import { ScrollText } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Field";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/Table";
import type { AuditEvent } from "@/lib/api";
import { formatDateTime, humanize } from "@/lib/format";

function detailText(d: Record<string, unknown>): string {
  const entries = Object.entries(d);
  if (entries.length === 0) return "—";
  return entries
    .map(([k, v]) => `${humanize(k)}: ${typeof v === "object" && v !== null ? JSON.stringify(v) : String(v)}`)
    .join(" · ");
}

export function AuditTable({ events }: { events: AuditEvent[] }) {
  const [filter, setFilter] = useState("");
  const f = filter.trim().toLowerCase();
  const rows = f
    ? events.filter((e) =>
        [e.action, e.entity_type, e.actor_name ?? "", e.actor_role ?? "", JSON.stringify(e.detail)].some((s) =>
          s.toLowerCase().includes(f),
        ),
      )
    : events;
  return (
    <div>
      <div className="border-b border-slate-100 px-4 py-3">
        <label htmlFor="audit-filter" className="sr-only">
          Filter audit events
        </label>
        <Input
          id="audit-filter"
          type="search"
          placeholder="Filter by action, actor or entity…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="max-w-sm"
        />
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={<ScrollText className="size-5" aria-hidden />} title="No audit events" />
      ) : (
        <Table>
          <THead>
            <tr>
              <TH>When</TH>
              <TH>Actor</TH>
              <TH>Action</TH>
              <TH>Entity</TH>
              <TH>Detail</TH>
            </tr>
          </THead>
          <TBody>
            {rows.map((e) => (
              <TR key={e.id}>
                <TD className="whitespace-nowrap">{formatDateTime(e.at)}</TD>
                <TD>
                  <span className="font-medium text-ink-900">{e.actor_name ?? "System"}</span>
                  {e.actor_role && <span className="block text-xs text-ink-500">{humanize(e.actor_role)}</span>}
                </TD>
                <TD>
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{e.action}</code>
                </TD>
                <TD className="whitespace-nowrap">
                  {humanize(e.entity_type)}
                  {e.entity_id ? ` #${e.entity_id}` : ""}
                </TD>
                <TD className="max-w-md text-xs text-ink-500">{detailText(e.detail)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </div>
  );
}
