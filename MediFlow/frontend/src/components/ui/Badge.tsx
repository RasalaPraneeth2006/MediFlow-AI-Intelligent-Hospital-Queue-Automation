import { FlaskConical } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/format";

export type Tone = "neutral" | "brand" | "sky" | "amber" | "red" | "green" | "violet";

const TONES: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-700 ring-slate-200",
  brand: "bg-brand-50 text-brand-800 ring-brand-200",
  sky: "bg-sky-50 text-sky-800 ring-sky-200",
  amber: "bg-amber-50 text-amber-900 ring-amber-200",
  red: "bg-red-50 text-red-800 ring-red-200",
  green: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  violet: "bg-violet-50 text-violet-800 ring-violet-200",
};

export function Badge({
  tone = "neutral",
  icon,
  children,
  className,
}: {
  tone?: Tone;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold leading-tight tracking-[0.01em] ring-1 ring-inset whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

/** Marks a piece of synthetic data. Required on every hospital, doctor, appointment, metric and notification. */
export function DemoBadge({ className, label = "Demo" }: { className?: string; label?: string }) {
  return (
    <span
      title="Synthetic demo data — not a real record"
      className={cn(
        "inline-flex items-center gap-1 rounded-md border border-dashed border-violet-300 bg-violet-50 px-1.5 py-px text-[11px] font-semibold uppercase tracking-wide text-violet-800",
        className,
      )}
    >
      <FlaskConical className="size-3" aria-hidden />
      {label}
      <span className="sr-only"> — synthetic data</span>
    </span>
  );
}
