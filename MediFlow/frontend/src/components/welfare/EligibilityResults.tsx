import { CheckCircle2, CircleHelp, XCircle } from "lucide-react";
import { Badge, type Tone } from "@/components/ui/Badge";
import type { EligibilityOutcome, EligibilityResult } from "@/lib/api";

const OUTCOME: Record<EligibilityOutcome, { tone: Tone; label: string }> = {
  likely_eligible: { tone: "green", label: "Likely eligible" },
  likely_ineligible: { tone: "neutral", label: "Likely not eligible" },
  needs_review: { tone: "amber", label: "Needs review" },
};

const RESULT_ICON = {
  pass: <CheckCircle2 className="size-4 text-emerald-600" aria-hidden />,
  fail: <XCircle className="size-4 text-slate-500" aria-hidden />,
  unknown: <CircleHelp className="size-4 text-amber-600" aria-hidden />,
};
const RESULT_LABEL = { pass: "Pass", fail: "Not met", unknown: "Unknown" };

export function EligibilityResults({ results }: { results: EligibilityResult[] }) {
  return (
    <div className="space-y-4" aria-live="polite">
      {results.map((r) => {
        const o = OUTCOME[r.outcome];
        return (
          <article key={r.scheme_code} className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-ink-900">{r.scheme_name}</h3>
              <Badge tone={o.tone}>{o.label} (preliminary)</Badge>
            </div>
            <ul className="mt-3 divide-y divide-slate-100 text-sm">
              {r.criteria.map((c) => (
                <li key={c.criterion} className="flex gap-3 py-2">
                  <span className="mt-0.5">{RESULT_ICON[c.result]}</span>
                  <div>
                    <p className="font-medium text-ink-900">
                      {c.criterion} <span className="font-normal text-ink-500">— {RESULT_LABEL[c.result]}</span>
                    </p>
                    <p className="text-ink-500">{c.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
            {r.next_steps.length > 0 && (
              <div className="mt-3">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-500">Next steps</h4>
                <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-sm text-ink-700">
                  {r.next_steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              </div>
            )}
            {r.documents.length > 0 && (
              <p className="mt-3 text-sm text-ink-700">
                <span className="font-medium">Keep ready: </span>
                {r.documents.join(", ")}
              </p>
            )}
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-950">{r.disclaimer}</p>
          </article>
        );
      })}
    </div>
  );
}
