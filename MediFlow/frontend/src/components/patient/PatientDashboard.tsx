"use client";

import { CalendarPlus, FileText, HandHeart, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { ConfirmDialog } from "@/components/ui/Modal";
import { LoadingBlock } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { api, errorMessage, type Appointment, type Notification } from "@/lib/api";
import { todayISO } from "@/lib/format";
import { useApiData } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import { ActiveVisitCard } from "./ActiveVisitCard";
import { AppointmentCard } from "./AppointmentCard";
import { NotificationsList } from "./NotificationsList";

const QUICK = [
  { href: "/patient/book", labelKey: "dashboard.quickBook", icon: CalendarPlus },
  { href: "/hospitals", labelKey: "dashboard.quickHospitals", icon: Search },
  { href: "/patient/visits", labelKey: "dashboard.quickPrescriptions", icon: FileText },
  { href: "/welfare", labelKey: "dashboard.quickWelfare", icon: HandHeart },
];

export function PatientDashboard() {
  const { session } = useSession();
  const { t } = useI18n();
  const toast = useToast();
  const visits = useApiData(() => api.patient.visits(), [], { pollMs: 10_000 });
  const appts = useApiData(() => api.patient.appointments(), []);
  const notes = useApiData(() => api.patient.notifications(), [], { pollMs: 30_000 });
  const [cancelling, setCancelling] = useState<Appointment | null>(null);
  const [busy, setBusy] = useState(false);

  const active = (visits.data ?? []).filter(
    (v) => v.status !== "completed" && v.status !== "cancelled" && v.queue && v.queue.status !== "completed",
  );
  const today = todayISO();
  const upcoming = (appts.data ?? [])
    .filter((a) => a.status === "booked" && a.slot_date >= today)
    .sort((a, b) => a.slot_date.localeCompare(b.slot_date));
  const unread = (notes.data ?? []).filter((n) => !n.read).length;

  const markRead = async (n: Notification) => {
    try {
      const updated = await api.patient.markRead(n.id);
      notes.mutate((prev) => prev?.map((x) => (x.id === n.id ? updated : x)));
    } catch (e) {
      toast.error(t("dashboard.messageError"), errorMessage(e));
    }
  };

  const confirmCancel = async () => {
    if (!cancelling) return;
    setBusy(true);
    try {
      const updated = await api.patient.cancel(cancelling.id);
      appts.mutate((prev) => prev?.map((a) => (a.id === updated.id ? updated : a)));
      toast.success(t("dashboard.cancelSuccess"));
      setCancelling(null);
    } catch (e) {
      toast.error(t("dashboard.cancelError"), errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-ink-500">{t("dashboard.welcomeBack")}</p>
        <h1 className="font-display text-2xl font-bold text-ink-900 sm:text-3xl">{session?.name ?? t("dashboard.patient")}</h1>
      </div>

      {visits.loading ? (
        <LoadingBlock label={t("dashboard.checkingVisit")} />
      ) : visits.error && !visits.data ? (
        <Card>
          <ErrorState error={visits.error} onRetry={visits.reload} title={t("dashboard.visitLoadError")} />
        </Card>
      ) : active.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {active.map((v) => (
            <ActiveVisitCard key={v.id} visit={v} />
          ))}
        </div>
      ) : null}

      <nav aria-label="Quick links" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {QUICK.map(({ href, labelKey, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-3 text-center text-xs font-semibold text-ink-700 shadow-[var(--shadow-card)] hover:border-brand-300 hover:text-brand-800"
          >
            <span className="grid size-10 place-items-center rounded-xl bg-mint text-brand-700">
              <Icon className="size-5" aria-hidden />
            </span>
            {t(labelKey)}
          </Link>
        ))}
      </nav>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="upcoming-h">
          <h2 id="upcoming-h" className="mb-3 font-semibold text-ink-900">
            {t("dashboard.upcomingTitle")}
          </h2>
          {appts.loading ? (
            <LoadingBlock />
          ) : appts.error ? (
            <Card>
              <ErrorState error={appts.error} onRetry={appts.reload} />
            </Card>
          ) : upcoming.length === 0 ? (
            <Card>
              <EmptyState
                icon={<CalendarPlus className="size-5" aria-hidden />}
                title={t("dashboard.noUpcomingTitle")}
                description={t("dashboard.noUpcomingDesc")}
                action={
                  <Link href="/patient/book" className="text-sm font-semibold text-brand-700 hover:text-brand-900">
                    {t("dashboard.bookCta")}
                  </Link>
                }
              />
            </Card>
          ) : (
            <div className="space-y-3">
              {upcoming.map((a) => (
                <AppointmentCard
                  key={a.id}
                  appointment={a}
                  action={
                    <Button variant="ghost" size="sm" onClick={() => setCancelling(a)}>
                      {t("common.cancel")}
                    </Button>
                  }
                />
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="inbox-h">
          <Card>
            <CardHeader
              title={
                <span id="inbox-h">
                  {t("dashboard.messagesTitle")}{" "}
                  {unread > 0 && (
                    <span className="ml-1 rounded-full bg-brand-700 px-2 py-0.5 text-xs font-bold text-white">
                      {t("dashboard.newBadge", { count: unread })}
                    </span>
                  )}
                </span>
              }
            />
            {notes.loading ? (
              <LoadingBlock />
            ) : notes.error && !notes.data ? (
              <ErrorState error={notes.error} onRetry={notes.reload} />
            ) : (
              <NotificationsList items={notes.data ?? []} onRead={markRead} />
            )}
          </Card>
        </section>
      </div>

      <ConfirmDialog
        open={cancelling !== null}
        onClose={() => setCancelling(null)}
        onConfirm={confirmCancel}
        busy={busy}
        tone="danger"
        title={t("dashboard.cancelDialogTitle")}
        confirmLabel={t("dashboard.cancelDialogConfirm")}
      >
        <p>
          {cancelling
            ? t("dashboard.cancelDialogBody", {
                hospital: cancelling.hospital_name,
                department: cancelling.department_name,
                date: cancelling.slot_date,
              })
            : ""}
        </p>
      </ConfirmDialog>
    </div>
  );
}
