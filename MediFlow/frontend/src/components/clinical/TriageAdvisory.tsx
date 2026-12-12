import { Bot, CircleAlert, CircleHelp, Info, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import type { TriageResult } from "@/lib/api";
import { cn, paramLabel, RISK_LABEL } from "@/lib/format";
import { EmergencyBanner } from "./EmergencyBanner";
import { PriorityChip } from "./PriorityChip";

function formatValue(v: number | string | boolean): string {
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return String(v);
}

/**
 * Advisory triage output. Always shows the "clinician decides" label, reasons,
 * contributing components, missing inputs, red flags and limitations.
 */
export function TriageAdvisory({
  result,
  title = "Triage advisory",
  footer,
  className,
  live = false,
}: {
  result: TriageResult;
  title?: string;
  footer?: ReactNode;
  className?: string;
  live?: boolean;
}) {
  const abstained = result.status === "abstained";
  return (
    <section
      aria-label={title}
      aria-live={live ? "polite" : undefined}
      className={cn("space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5", className)}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold text-ink-900">
          <Bot className="size-5 text-brand-700" aria-hidden />
          {title}
        </h3>
        <Badge tone="amber" icon={<ShieldCheck className="size-3" aria-hidden />}>
          Advisory — clinician decides
        </Badge>
      </header>

      {result.emergency && (
        <EmergencyBanner title="Emergency indicators present">
          Deterministic red-flag rule triggered. Follow the emergency pathway now — this is not outranked by score or
          waiting time.
          {result.red_flags.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {result.red_flags.map((f) => (
                <li key={f.code}>{f.label}</li>
              ))}
            </ul>
          )}
        </EmergencyBanner>
      )}

      {abstained ? (
        <div className="flex gap-3 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-950" role="status">
          <CircleHelp className="mt-0.5 size-5 shrink-0 text-violet-700" aria-hidden />
          <div>
            <p className="font-semibold">Insufficient data — human review required</p>
            <p className="mt-0.5 opacity-90">The engine did not score this patient. A clinician must assess directly.</p>
          </div>
        </div>
      ) : (
        <dl className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-slate-50 px-3 py-2">
            <dt className="text-xs text-ink-500">Aggregate score</dt>
            <dd className="tabular font-display text-xl font-bold text-ink-900">{result.score ?? "—"}</dd>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2">
            <dt className="text-xs text-ink-500">Risk band</dt>
            <dd className="mt-1 text-sm font-semibold text-ink-900">
              {result.risk_band ? RISK_LABEL[result.risk_band] : "—"}
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2">
            <dt className="text-xs text-ink-500">Suggested priority</dt>
            <dd className="mt-1">
              <PriorityChip band={result.suggested_priority} />
            </dd>
          </div>
        </dl>
      )}
      {abstained && (
        <p className="text-sm text-ink-700">
          Suggested priority: <PriorityChip band={result.suggested_priority} />
        </p>
      )}

      {result.explanation.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-500">Why</h4>
          <ul className="mt-1.5 space-y-1 text-sm text-ink-700">
            {result.explanation.map((e, i) => (
              <li key={i} className="flex gap-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-500" aria-hidden />
                {e}
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.components.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-500">Contributing factors</h4>
          <table className="mt-1.5 w-full text-sm">
            <thead className="sr-only">
              <tr>
                <th>Parameter</th>
                <th>Value</th>
                <th>Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {result.components.map((c) => (
                <tr key={c.parameter}>
                  <td className="py-1.5 text-ink-700">{paramLabel(c.parameter)}</td>
                  <td className="tabular py-1.5 text-ink-900">{formatValue(c.value)}</td>
                  <td className="py-1.5 text-right">
                    <span
                      className={cn(
                        "tabular inline-block min-w-8 rounded-md px-1.5 text-center text-xs font-semibold",
                        c.points >= 3 ? "bg-amber-100 text-amber-900" : c.points > 0 ? "bg-sky-50 text-sky-800" : "bg-slate-100 text-ink-500",
                      )}
                    >
                      +{c.points}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {result.red_flags.length > 0 && !result.emergency && (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-500">Red flags</h4>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {result.red_flags.map((f) => (
              <li key={f.code}>
                <Badge tone="amber" icon={<CircleAlert className="size-3" aria-hidden />}>
                  {f.label}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.missing.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-500">Missing inputs</h4>
          <p className="mt-1 text-sm text-ink-700">{result.missing.map(paramLabel).join(", ")}</p>
        </div>
      )}

      <div className="flex gap-2 rounded-xl bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
        <Info className="mt-px size-4 shrink-0 text-amber-700" aria-hidden />
        <p>
          <span className="font-semibold">Limitations: </span>
          {result.limitations}
          <span className="mt-1 block text-amber-900/70">
            Decision support only — not a diagnosis. Engine {result.engine_version}; not clinically validated.
          </span>
        </p>
      </div>
      {footer}
    </section>
  );
}
