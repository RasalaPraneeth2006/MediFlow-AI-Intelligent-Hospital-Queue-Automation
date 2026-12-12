import { Siren } from "lucide-react";
import type { ReactNode } from "react";

/**
 * Emergency indicator. Deliberately has no dismiss control: it stays visible as
 * long as the encounter is flagged emergency.
 */
export function EmergencyBanner({ children, title = "Emergency — immediate clinical attention" }: { children?: ReactNode; title?: string }) {
  return (
    <div role="alert" className="flex gap-3 rounded-xl border-2 border-red-700 bg-red-700 px-4 py-3 text-white shadow-sm">
      <Siren className="mt-0.5 size-5 shrink-0 animate-pulse motion-reduce:animate-none" aria-hidden />
      <div className="min-w-0 text-sm">
        <p className="font-bold uppercase tracking-wide">{title}</p>
        {children && <div className="mt-1 text-red-50">{children}</div>}
      </div>
    </div>
  );
}
