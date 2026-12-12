"use client";

import { Siren } from "lucide-react";
import { useEffect, useState } from "react";

const fmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: true,
});

/** Live India-time band: emergencies don't keep OPD hours, so the red-flag rule never sleeps. */
export function IstClockBand() {
  // Rendered client-side only so server and client markup match.
  const [now, setNow] = useState<string | null>(null);
  useEffect(() => {
    const tick = () => setNow(fmt.format(new Date()));
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, []);

  return (
    <section className="bg-[#0b1a24] text-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-12 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/50">India time, right now</p>
          <p className="mt-1 font-mono text-5xl font-bold tracking-wider text-brand-300 tabular sm:text-6xl" aria-live="off">
            {now ?? "--:--:--"}
          </p>
        </div>
        <div className="max-w-xl">
          <h2 className="font-display text-2xl font-bold sm:text-3xl">
            Emergencies don&apos;t keep <span className="font-script text-[1.15em] font-normal text-brand-200">OPD hours.</span>
          </h2>
          <p className="mt-2 flex gap-2 text-white/70">
            <Siren className="mt-1 size-4 shrink-0 text-red-300" aria-hidden />
            Whatever the time, a red-flag patient goes straight to the front of the queue, and a doctor makes the call.
          </p>
        </div>
      </div>
    </section>
  );
}
