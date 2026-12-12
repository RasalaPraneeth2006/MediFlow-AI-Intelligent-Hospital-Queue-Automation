"use client";

import { Check, CircleAlert } from "lucide-react";
import type { Symptom } from "@/lib/api";
import { cn } from "@/lib/format";

export function SymptomPicker({
  symptoms,
  selected,
  onChange,
}: {
  symptoms: Symptom[];
  selected: string[];
  onChange: (codes: string[]) => void;
}) {
  const toggle = (code: string) =>
    onChange(selected.includes(code) ? selected.filter((c) => c !== code) : [...selected, code]);
  return (
    <div>
      <ul className="flex flex-wrap gap-2" aria-label="Symptoms">
        {symptoms.map((s) => {
          const on = selected.includes(s.code);
          return (
            <li key={s.code}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => toggle(s.code)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                  on
                    ? s.red_flag
                      ? "border-red-700 bg-red-700 text-white"
                      : "border-brand-700 bg-brand-700 text-white"
                    : s.red_flag
                      ? "border-red-300 bg-white text-red-800 hover:bg-red-50"
                      : "border-slate-300 bg-white text-ink-700 hover:border-slate-400",
                )}
              >
                {on ? <Check className="size-3.5" aria-hidden /> : s.red_flag ? <CircleAlert className="size-3.5" aria-hidden /> : null}
                {s.label}
                {s.red_flag && <span className="sr-only"> (red flag)</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-500">
        <CircleAlert className="size-3.5 text-red-700" aria-hidden /> Red-flag symptoms trigger the deterministic emergency rule.
      </p>
    </div>
  );
}
