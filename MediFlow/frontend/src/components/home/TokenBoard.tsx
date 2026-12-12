"use client";

import { Siren } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/format";

/**
 * Homepage signature element: an OPD token display board that plays the product's core promise —
 * a red-flag patient is lifted to the front of the queue, then the doctor takes over.
 * Illustration only: tokens are synthetic and nothing here reads live data.
 */

type Tone = "high" | "medium" | "low" | "untriaged" | "flag" | "emergency";
type RowState = { status: string; tone: Tone };
type Frame = { serving: string; order: string[]; rows: Record<string, RowState>; caption: string };

const BASE: Record<string, RowState> = {
  "GEN-013": { status: "High priority · waited 18 min", tone: "high" },
  "GEN-014": { status: "Medium priority · waited 11 min", tone: "medium" },
  "GEN-015": { status: "Low priority · waited 6 min", tone: "low" },
  "GEN-016": { status: "Awaiting nurse triage", tone: "untriaged" },
};

const FRAMES: Frame[] = [
  {
    serving: "GEN-012",
    order: ["GEN-013", "GEN-014", "GEN-015", "GEN-016"],
    rows: BASE,
    caption: "Fair order: severity plus waiting time, so nobody is forgotten.",
  },
  {
    serving: "GEN-012",
    order: ["GEN-013", "GEN-014", "GEN-015", "GEN-016", "GEN-017"],
    rows: { ...BASE, "GEN-017": { status: "Checked in · consent captured", tone: "untriaged" } },
    caption: "A new patient checks in at the front desk.",
  },
  {
    serving: "GEN-012",
    order: ["GEN-013", "GEN-014", "GEN-015", "GEN-016", "GEN-017"],
    rows: { ...BASE, "GEN-017": { status: "Red flag: chest pain + sweating", tone: "flag" } },
    caption: "Nurse records symptoms. A deterministic red-flag rule fires.",
  },
  {
    serving: "GEN-012",
    order: ["GEN-017", "GEN-013", "GEN-014", "GEN-015", "GEN-016"],
    rows: { ...BASE, "GEN-017": { status: "Emergency bypass · ahead of everyone", tone: "emergency" } },
    caption: "Emergency goes first. No score or wait time can outrank it.",
  },
  {
    serving: "GEN-017",
    order: ["GEN-013", "GEN-014", "GEN-015", "GEN-016"],
    rows: BASE,
    caption: "The doctor takes over. The AI flagged it; the clinician decides.",
  },
];

const ALL_TOKENS = ["GEN-013", "GEN-014", "GEN-015", "GEN-016", "GEN-017"];
const ROW_H = 52;
const STATIC_FRAME = 3; // shown without motion for reduced-motion users

const CHIP: Record<Tone, string> = {
  emergency: "bg-red-600 text-white",
  flag: "bg-red-500/20 text-red-200 ring-1 ring-red-400/50",
  high: "bg-amber-400/15 text-amber-200",
  medium: "bg-sky-400/15 text-sky-200",
  low: "bg-white/10 text-white/70",
  untriaged: "bg-white/5 text-white/50",
};
const CHIP_LABEL: Record<Tone, string> = {
  emergency: "EMERGENCY",
  flag: "RED FLAG",
  high: "HIGH",
  medium: "MEDIUM",
  low: "LOW",
  untriaged: "TRIAGE",
};

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia(REDUCED_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

export function TokenBoard() {
  const [frame, setFrame] = useState(0);
  const still = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false,
  );

  useEffect(() => {
    if (still) return;
    const t = window.setInterval(() => setFrame((n) => (n + 1) % FRAMES.length), 2600);
    return () => window.clearInterval(t);
  }, [still]);

  const i = still ? STATIC_FRAME : frame;
  const f = FRAMES[i];

  return (
    <figure className="relative" aria-label="Illustration: an emergency patient moving to the front of an OPD queue">
      <div className="absolute -inset-6 rounded-[2.5rem] bg-gradient-to-br from-brand-200/50 to-sky-200/50 blur-2xl" aria-hidden />
      <div className="relative overflow-hidden rounded-3xl bg-[#0b1a24] p-5 text-white shadow-[var(--shadow-lift)] ring-1 ring-white/10 sm:p-6">
        {/* Board header */}
        <div className="flex items-center justify-between gap-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/55">
          <span className="flex min-w-0 items-center gap-2">
            <span className="board-blink size-2 shrink-0 rounded-full bg-emerald-400" aria-hidden />
            <span className="truncate">OPD token board · General Medicine</span>
          </span>
          <span className="shrink-0 rounded-full bg-violet-400/15 px-2 py-0.5 text-[10px] tracking-wider text-violet-200">
            Illustration
          </span>
        </div>

        {/* Now serving */}
        <div className="mt-4 flex items-end justify-between rounded-2xl bg-white/[0.04] px-4 py-3 ring-1 ring-white/10">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">Now serving</p>
            <p
              key={f.serving}
              className={cn(
                "rise-in font-mono text-4xl font-bold tracking-wider sm:text-5xl",
                f.serving === "GEN-017" ? "text-red-300" : "text-brand-300",
              )}
              aria-live={still ? undefined : "polite"}
            >
              {f.serving}
            </p>
          </div>
          <p className="hidden pb-1 text-right text-xs text-white/50 sm:block">
            Consult room 2
            <br />
            <span className="text-white/35">Doctor confirms every decision</span>
          </p>
        </div>

        {/* Waiting list: rows are absolutely placed by rank so they glide when the order changes. */}
        <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">Waiting · in order</p>
        <ol className="relative mt-2" style={{ height: ROW_H * 5 }} aria-hidden>
          {ALL_TOKENS.map((token) => {
            const rank = f.order.indexOf(token);
            const visible = rank !== -1;
            // Hidden rows park above the list when they've been called in, below it before they arrive.
            const slot = visible ? rank : token === f.serving ? -1 : 5;
            const row = f.rows[token] ?? { status: "", tone: "untriaged" as Tone };
            const urgent = row.tone === "emergency" || row.tone === "flag";
            return (
              <li
                key={token}
                className={cn(
                  "board-row absolute inset-x-0 flex items-center gap-3 rounded-xl px-3",
                  urgent ? "bg-red-500/15 ring-1 ring-red-400/40" : "bg-transparent",
                  visible ? "opacity-100" : "opacity-0",
                )}
                style={{ height: ROW_H - 6, transform: `translateY(${slot * ROW_H}px)` }}
              >
                <span className="w-5 text-center font-mono text-sm text-white/40">{visible ? rank + 1 : ""}</span>
                <span className={cn("font-mono text-lg font-bold tracking-wider", urgent ? "text-red-200" : "text-white")}>
                  {token}
                </span>
                <span className="min-w-0 flex-1 truncate text-xs text-white/60">{row.status}</span>
                <span className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold", CHIP[row.tone])}>
                  {row.tone === "emergency" && <Siren className="size-3" />}
                  {CHIP_LABEL[row.tone]}
                </span>
              </li>
            );
          })}
        </ol>

        {/* Narration */}
        <div className="mt-3 flex items-center justify-between gap-4 border-t border-white/10 pt-3">
          <p key={i} className="rise-in text-sm text-white/80">
            {f.caption}
          </p>
          <div className="flex shrink-0 gap-1" aria-hidden>
            {FRAMES.map((_, n) => (
              <span key={n} className={cn("h-1.5 rounded-full transition-all", n === i ? "w-5 bg-brand-300" : "w-1.5 bg-white/20")} />
            ))}
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-ink-500">
        Illustration · synthetic tokens · triage flags are advisory, the doctor decides
      </figcaption>
    </figure>
  );
}
