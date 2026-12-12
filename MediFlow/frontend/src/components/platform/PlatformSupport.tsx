"use client";

import { LifeBuoy } from "lucide-react";
import { useState } from "react";
import { TicketStatusBadge } from "@/components/admin/TicketStatusBadge";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { Field, Select, Textarea } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { api, errorMessage, type Ticket, type TicketStatus } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useApiData } from "@/lib/hooks";

const STATUS_LABEL: Record<TicketStatus, string> = { open: "Open", in_progress: "In progress", resolved: "Resolved" };

export function PlatformSupport() {
  const [status, setStatus] = useState<TicketStatus | "">("");
  const tickets = useApiData(() => api.platform.tickets(status || undefined), [status]);

  return (
    <>
      <PageHeader title="Support tickets" description="Requests from hospital administrators across the platform." />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3">
          <label htmlFor="ticket-status" className="text-sm font-medium text-ink-700">
            Status
          </label>
          <Select id="ticket-status" value={status} onChange={(e) => setStatus(e.target.value as TicketStatus | "")} className="w-auto min-w-40">
            <option value="">All</option>
            {(Object.keys(STATUS_LABEL) as TicketStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
        </div>
        {tickets.loading ? (
          <LoadingBlock />
        ) : tickets.error ? (
          <ErrorState error={tickets.error} onRetry={tickets.reload} />
        ) : !tickets.data || tickets.data.length === 0 ? (
          <EmptyState icon={<LifeBuoy className="size-5" aria-hidden />} title="No tickets" />
        ) : (
          <ul className="divide-y divide-slate-100">
            {tickets.data.map((t) => (
              <TicketRow key={`${t.id}-${t.updated_at}`} ticket={t} onUpdated={(u) => tickets.mutate((prev) => prev?.map((x) => (x.id === u.id ? u : x)))} />
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

function TicketRow({ ticket: t, onUpdated }: { ticket: Ticket; onUpdated: (t: Ticket) => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<TicketStatus>(t.status);
  const [response, setResponse] = useState(t.response ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      onUpdated(await api.platform.updateTicket(t.id, { status, response: response.trim() || undefined }));
      toast.success("Ticket updated");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-ink-900">{t.subject}</p>
          <p className="text-xs text-ink-500">
            {t.hospital_name} · {t.created_by_name} · {formatDateTime(t.created_at)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <TicketStatusBadge status={t.status} />
          <Button size="sm" variant="secondary" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            {open ? "Close" : "Respond"}
          </Button>
        </div>
      </div>
      <p className="mt-2 whitespace-pre-line text-sm text-ink-700">{t.body}</p>
      {t.response && !open && (
        <p className="mt-2 rounded-xl bg-sky-tint px-3 py-2 text-sm text-sky-950">
          <span className="font-semibold">Response: </span>
          {t.response}
        </p>
      )}
      {open && (
        <div className="mt-3 grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-[12rem_1fr]">
          <Field label="Status">
            {(p) => (
              <Select {...p} value={status} onChange={(e) => setStatus(e.target.value as TicketStatus)}>
                {(Object.keys(STATUS_LABEL) as TicketStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Response to hospital">
            {(p) => <Textarea {...p} rows={3} value={response} onChange={(e) => setResponse(e.target.value)} />}
          </Field>
          {error && (
            <Alert tone="danger" className="sm:col-span-2">
              {error}
            </Alert>
          )}
          <div className="sm:col-span-2">
            <Button onClick={save} loading={busy}>
              Save
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
