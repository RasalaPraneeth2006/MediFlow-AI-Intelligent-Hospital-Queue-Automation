import { CalendarDays, Stethoscope } from "lucide-react";
import type { ReactNode } from "react";
import { Badge, DemoBadge, type Tone } from "@/components/ui/Badge";
import type { Appointment, AppointmentStatus } from "@/lib/api";
import { APPOINTMENT_STATUS_LABEL, formatDate } from "@/lib/format";

const TONE: Record<AppointmentStatus, Tone> = {
  booked: "brand",
  checked_in: "sky",
  cancelled: "neutral",
  completed: "green",
};

export function AppointmentCard({ appointment: a, action }: { appointment: Appointment; action?: ReactNode }) {
  return (
    <article className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={TONE[a.status]}>{APPOINTMENT_STATUS_LABEL[a.status]}</Badge>
        <DemoBadge label="Simulated booking" />
      </div>
      <h3 className="mt-2 font-semibold text-ink-900">{a.hospital_name}</h3>
      <p className="text-sm text-ink-500">{a.department_name}</p>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-700">
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays className="size-4 text-ink-500" aria-hidden /> {formatDate(a.slot_date)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Stethoscope className="size-4 text-ink-500" aria-hidden /> {a.doctor_name ?? "Any available doctor"}
        </span>
      </div>
      {a.reason && <p className="mt-2 text-sm text-ink-500">Reason: {a.reason}</p>}
      {action && <div className="mt-3 flex justify-end">{action}</div>}
    </article>
  );
}
