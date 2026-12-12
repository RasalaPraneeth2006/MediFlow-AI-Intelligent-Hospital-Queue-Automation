import { CalendarClock, ExternalLink, FileText, Landmark } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import type { Scheme } from "@/lib/api";
import { formatDate, humanize } from "@/lib/format";

export function SchemeCard({ scheme }: { scheme: Scheme }) {
  return (
    <article className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-lg font-bold text-ink-900">{scheme.name}</h3>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-500">
            <Landmark className="size-4" aria-hidden /> {scheme.authority}
          </p>
        </div>
        <Badge tone={scheme.content_status === "verified" ? "green" : "amber"}>{humanize(scheme.content_status)}</Badge>
      </div>
      <p className="mt-3 text-sm text-ink-700">{scheme.summary}</p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-500">Benefits</h4>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-sm text-ink-700">
            {scheme.benefits.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-500">Who may be eligible</h4>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-sm text-ink-700">
            {scheme.eligibility_summary.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      </div>

      {scheme.documents.length > 0 && (
        <div className="mt-4">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-500">
            <FileText className="size-3.5" aria-hidden /> Documents usually needed
          </h4>
          <p className="mt-1 text-sm text-ink-700">{scheme.documents.join(" · ")}</p>
        </div>
      )}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-ink-500">
        <span className="flex items-center gap-1.5">
          <CalendarClock className="size-3.5" aria-hidden />
          Last reviewed: {scheme.last_reviewed ? formatDate(scheme.last_reviewed) : "not yet reviewed"}
        </span>
        <a
          href={scheme.official_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:text-brand-900"
        >
          Official source <ExternalLink className="size-3.5" aria-hidden />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </div>
    </article>
  );
}
