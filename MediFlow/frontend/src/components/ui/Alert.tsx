import { AlertTriangle, CheckCircle2, Info, OctagonAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/format";

type AlertTone = "info" | "warning" | "danger" | "success";

const STYLES: Record<AlertTone, { box: string; icon: ReactNode }> = {
  info: { box: "bg-sky-tint border-sky-200 text-sky-950", icon: <Info className="size-5 text-sky-700" aria-hidden /> },
  warning: {
    box: "bg-amber-50 border-amber-200 text-amber-950",
    icon: <AlertTriangle className="size-5 text-amber-700" aria-hidden />,
  },
  danger: { box: "bg-red-50 border-red-200 text-red-950", icon: <OctagonAlert className="size-5 text-red-700" aria-hidden /> },
  success: {
    box: "bg-emerald-50 border-emerald-200 text-emerald-950",
    icon: <CheckCircle2 className="size-5 text-emerald-700" aria-hidden />,
  },
};

export function Alert({
  tone = "info",
  title,
  children,
  className,
  action,
}: {
  tone?: AlertTone;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  const s = STYLES[tone];
  return (
    <div
      role={tone === "danger" || tone === "warning" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-xl border px-4 py-3 text-sm", s.box, className)}
    >
      <div className="mt-px shrink-0">{s.icon}</div>
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title ? "mt-0.5" : null, "opacity-90")}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
