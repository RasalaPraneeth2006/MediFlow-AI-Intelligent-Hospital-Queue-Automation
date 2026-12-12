"use client";

import { Megaphone, Play, Stethoscope } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { QueueBoard } from "@/components/clinical/QueueBoard";
import { DemoBadge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { ApiError, api, errorMessage, type QueueEntry } from "@/lib/api";
import { useApiData } from "@/lib/hooks";

export function DoctorQueue() {
  const router = useRouter();
  const toast = useToast();
  const q = useApiData(() => api.doctor.queue(), [], { pollMs: 10_000 });
  const [busyId, setBusyId] = useState<number | null>(null);

  // Emergency entries first regardless of server order (defensive), otherwise keep server rank order.
  const entries = [...(q.data ?? [])].sort((a, b) => Number(b.emergency) - Number(a.emergency));

  const fail = (err: unknown) => {
    if (err instanceof ApiError && err.status === 409) {
      toast.error("This patient's queue entry changed — reloaded", "Check the updated queue and try again.");
      q.reload();
    } else toast.error("Action failed", errorMessage(err));
  };

  const call = async (e: QueueEntry) => {
    setBusyId(e.id);
    try {
      const updated = await api.doctor.call(e.id, e.version);
      q.mutate((prev) => prev?.map((x) => (x.id === updated.id ? updated : x)));
      toast.success(`Called ${updated.token}`, "The patient received a demo inbox notification.");
    } catch (err) {
      fail(err);
    } finally {
      setBusyId(null);
    }
  };

  const start = async (e: QueueEntry) => {
    setBusyId(e.id);
    try {
      await api.doctor.start(e.encounter_id, e.version);
      router.push(`/staff/doctor/${e.encounter_id}`);
    } catch (err) {
      fail(err);
      setBusyId(null);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Doctor"
        title="My queue"
        description="Patients assigned to you or unassigned in your department. Emergencies are always on top. Refreshes every 10 seconds."
      />
      <Card>
        <CardHeader
          title={
            <span className="flex items-center gap-2">
              Waiting &amp; in progress ({entries.length}) <DemoBadge />
            </span>
          }
          icon={<Stethoscope className="size-5" aria-hidden />}
        />
        {q.loading ? (
          <LoadingBlock label="Loading queue…" />
        ) : q.error && !q.data ? (
          <ErrorState error={q.error} onRetry={q.reload} />
        ) : (
          <QueueBoard
            entries={entries}
            emptyTitle="No patients waiting"
            emptyDescription="Triaged patients for your department appear here."
            actions={(e) =>
              e.status === "in_consultation" ? (
                <ButtonLink href={`/staff/doctor/${e.encounter_id}`} size="sm">
                  Open consultation
                </ButtonLink>
              ) : (
                <>
                  {e.status !== "called" && (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<Megaphone className="size-4" aria-hidden />}
                      loading={busyId === e.id}
                      disabled={busyId !== null}
                      onClick={() => call(e)}
                    >
                      Call
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant={e.emergency ? "danger" : "primary"}
                    icon={<Play className="size-4" aria-hidden />}
                    disabled={busyId !== null}
                    onClick={() => start(e)}
                  >
                    Start
                  </Button>
                </>
              )
            }
          />
        )}
      </Card>
    </>
  );
}
