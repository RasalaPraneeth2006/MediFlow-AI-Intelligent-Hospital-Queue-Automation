import type { ReactNode } from "react";
import { cn } from "@/lib/format";
import { DemoBadge } from "./Badge";

export function StatTile({
  label,
  value,
  icon,
  hint,
  tone = "brand",
}: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  hint?: ReactNode;
  tone?: "brand" | "sky" | "amber" | "red" | "slate";
}) {
  const toneCls = {
    brand: "bg-brand-50 text-brand-700",
    sky: "bg-sky-50 text-sky-700",
    amber: "bg-amber-50 text-amber-700",
    red: "bg-red-50 text-red-700",
    slate: "bg-slate-100 text-slate-700",
  }[tone];
  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[var(--shadow-card)]">
      <div className="flex items-start justify-between gap-2">
        {icon && <div className={cn("grid size-9 place-items-center rounded-xl", toneCls)}>{icon}</div>}
        <DemoBadge />
      </div>
      <p className="mt-3 text-sm font-medium leading-snug text-ink-500">{label}</p>
      <p className="tabular mt-0.5 font-display text-[1.75rem] font-bold leading-tight tracking-[-0.02em] text-ink-900">{value}</p>
      {hint && <p className="mt-1 text-xs leading-normal text-ink-500">{hint}</p>}
    </div>
  );
}
