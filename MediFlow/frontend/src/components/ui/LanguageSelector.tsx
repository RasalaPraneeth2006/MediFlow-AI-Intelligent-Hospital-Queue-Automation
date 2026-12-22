"use client";

import { ChevronDown, Globe } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/format";
import { SUPPORTED_LANGS, useI18n, type LangCode } from "@/lib/i18n";

export function LanguageSelector({
  className,
  compact = true,
  syncServer = true,
}: {
  className?: string;
  compact?: boolean;
  syncServer?: boolean;
}) {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const current = SUPPORTED_LANGS.find((l) => l.code === lang) ?? SUPPORTED_LANGS[0];

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const choose = (code: LangCode) => {
    setLang(code, { syncServer });
    setOpen(false);
  };

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t("lang.label")}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-ink-700 transition hover:border-brand-300 hover:bg-brand-50/40 hover:text-ink-900",
          compact ? "h-9" : "h-10",
        )}
      >
        <Globe className="size-4 shrink-0 text-brand-600" aria-hidden />
        <span className="max-w-20 truncate">{current.native}</span>
        <ChevronDown className={cn("size-3.5 shrink-0 text-ink-500 transition-transform", open && "rotate-180")} aria-hidden />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={t("lang.label")}
          className="absolute right-0 z-50 mt-1.5 w-40 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-[var(--shadow-lift)]"
        >
          {SUPPORTED_LANGS.map((l) => {
            const active = l.code === lang;
            return (
              <li key={l.code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => choose(l.code)}
                  className={cn(
                    "flex w-full items-center justify-between px-3 py-2 text-left text-sm transition",
                    active ? "bg-brand-50 font-semibold text-brand-800" : "text-ink-700 hover:bg-slate-50",
                  )}
                >
                  <span>{l.native}</span>
                  <span className="text-xs text-ink-500">{l.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
