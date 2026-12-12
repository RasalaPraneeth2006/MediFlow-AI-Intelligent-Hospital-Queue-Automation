"use client";

import { LifeBuoy, Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useApiData } from "@/lib/hooks";
import { TicketStatusBadge } from "./TicketStatusBadge";

export function HospitalSupport() {
  const toast = useToast();
  const tickets = useApiData(() => api.support.tickets(), []);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (subject.trim().length < 3) next.subject = "Add a short subject.";
    if (body.trim().length < 10) next.body = "Describe the issue (at least 10 characters).";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    setServerError(null);
    try {
      const t = await api.support.create({ subject: subject.trim(), body: body.trim() });
      tickets.mutate((prev) => [t, ...(prev ?? [])]);
      setSubject("");
      setBody("");
      toast.success("Ticket created", "The platform team will respond here.");
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Support"
        description="Raise issues with the MediFlow platform team. Do not include patient-identifiable clinical details."
      />
      <div className="grid gap-6 lg:grid-cols-[24rem_1fr]">
        <Card className="lg:self-start">
          <CardHeader title="New ticket" icon={<LifeBuoy className="size-5" aria-hidden />} />
          <CardBody>
            <form onSubmit={submit} noValidate className="space-y-4">
              <Field label="Subject" required error={errors.subject}>
                {(p) => <Input {...p} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} />}
              </Field>
              <Field label="Details" required error={errors.body}>
                {(p) => <Textarea {...p} rows={5} value={body} onChange={(e) => setBody(e.target.value)} />}
              </Field>
              {serverError && <Alert tone="danger">{serverError}</Alert>}
              <Button type="submit" loading={busy} icon={<Send className="size-4" aria-hidden />}>
                Submit ticket
              </Button>
            </form>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Your hospital's tickets" />
          {tickets.loading ? (
            <LoadingBlock />
          ) : tickets.error ? (
            <ErrorState error={tickets.error} onRetry={tickets.reload} />
          ) : !tickets.data || tickets.data.length === 0 ? (
            <EmptyState title="No tickets yet" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {tickets.data.map((t) => (
                <li key={t.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-ink-900">{t.subject}</p>
                    <TicketStatusBadge status={t.status} />
                  </div>
                  <p className="mt-1 whitespace-pre-line text-sm text-ink-700">{t.body}</p>
                  <p className="mt-1 text-xs text-ink-500">
                    {t.created_by_name} · {formatDateTime(t.created_at)}
                  </p>
                  {t.response && (
                    <div className="mt-3 rounded-xl bg-sky-tint px-3 py-2 text-sm text-sky-950">
                      <p className="text-xs font-semibold text-sky-800">Platform response · {formatDateTime(t.updated_at)}</p>
                      <p className="mt-0.5 whitespace-pre-line">{t.response}</p>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
