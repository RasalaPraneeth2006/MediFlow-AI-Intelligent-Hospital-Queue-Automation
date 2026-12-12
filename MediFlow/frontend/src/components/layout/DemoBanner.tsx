import { FlaskConical } from "lucide-react";

/** Persistent, non-dismissible demo disclosure shown on every page. */
export function DemoBanner() {
  return (
    <div className="no-print relative z-40 border-b border-violet-200 bg-violet-50 text-violet-950">
      <p className="mx-auto flex max-w-7xl items-start gap-2 px-4 py-1.5 text-xs leading-snug sm:items-center sm:justify-center sm:text-center">
        <FlaskConical className="mt-px size-3.5 shrink-0 text-violet-700 sm:mt-0" aria-hidden />
        <span>
          <strong className="font-semibold">Demo environment</strong> — all hospitals, doctors, patients, appointments
          and metrics are synthetic. No real bookings, payments or messages.
        </span>
      </p>
    </div>
  );
}
