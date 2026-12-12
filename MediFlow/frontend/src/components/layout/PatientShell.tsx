"use client";

import { CalendarPlus, FileText, Home, LogOut, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/lib/format";
import { clearSession } from "@/lib/session";
import { AuthGuard } from "./AuthGuard";
import { Logo } from "./Logo";

const TABS: { href: string; label: string; icon: LucideIcon; exact?: boolean }[] = [
  { href: "/patient", label: "Home", icon: Home, exact: true },
  { href: "/patient/book", label: "Book", icon: CalendarPlus },
  { href: "/patient/visits", label: "Visits", icon: FileText },
  { href: "/patient/profile", label: "Profile", icon: UserRound },
];

export function PatientShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isActive = (t: (typeof TABS)[number]) =>
    t.exact ? pathname === t.href : pathname === t.href || pathname.startsWith(`${t.href}/`);

  return (
    <AuthGuard kind="patient">
      {(session) => (
        <div className="flex min-h-[calc(100dvh-2rem)] flex-col">
          <header className="no-print sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur">
            <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4">
              <Logo href="/" />
              <nav aria-label="Patient portal" className="hidden items-center gap-1 sm:flex">
                {TABS.map((t) => (
                  <Link
                    key={t.href}
                    href={t.href}
                    aria-current={isActive(t) ? "page" : undefined}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-sm font-medium",
                      isActive(t) ? "bg-brand-50 text-brand-800" : "text-ink-700 hover:bg-slate-100",
                    )}
                  >
                    {t.label}
                  </Link>
                ))}
              </nav>
              <div className="flex items-center gap-2">
                <span className="hidden max-w-40 truncate text-sm font-medium text-ink-700 md:inline">{session.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    clearSession();
                    router.replace("/patient/login");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-ink-500 hover:bg-slate-100 hover:text-ink-900"
                >
                  <LogOut className="size-4" aria-hidden />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          </header>
          <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-5 sm:pb-12 sm:pt-8">
            {children}
          </main>
          <nav
            aria-label="Patient portal tabs"
            className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
          >
            <ul className="grid grid-cols-4">
              {TABS.map((t) => {
                const Icon = t.icon;
                const active = isActive(t);
                return (
                  <li key={t.href}>
                    <Link
                      href={t.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold",
                        active ? "text-brand-700" : "text-ink-500",
                      )}
                    >
                      <Icon className={cn("size-5", active && "stroke-[2.4]")} aria-hidden />
                      {t.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      )}
    </AuthGuard>
  );
}
