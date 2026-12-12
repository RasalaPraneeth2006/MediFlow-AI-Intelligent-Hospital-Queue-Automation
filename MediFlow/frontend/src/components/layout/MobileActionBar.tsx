import { Stethoscope, UserRound } from "lucide-react";
import Link from "next/link";

/** Phone-only bottom bar: the two portals are always one tap away, so the hero doesn't repeat them. */
export function MobileActionBar() {
  return (
    <nav
      aria-label="Quick actions"
      className="no-print fixed inset-x-0 bottom-0 z-40 grid grid-cols-2 gap-2 border-t border-slate-200 bg-white/95 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden"
    >
      <Link
        href="/staff/login"
        className="flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-ink-900"
      >
        <Stethoscope className="size-4" aria-hidden /> Staff login
      </Link>
      <Link
        href="/patient"
        className="flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-700 text-sm font-semibold text-white"
      >
        <UserRound className="size-4" aria-hidden /> Patient Portal
      </Link>
    </nav>
  );
}
