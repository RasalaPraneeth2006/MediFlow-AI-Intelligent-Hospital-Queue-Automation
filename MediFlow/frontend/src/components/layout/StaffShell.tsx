"use client";

import {
  Activity,
  Building2,
  ClipboardList,
  CreditCard,
  HeartPulse,
  LayoutDashboard,
  LifeBuoy,
  ListOrdered,
  LogOut,
  Menu,
  ScrollText,
  Stethoscope,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/Alert";
import { DemoBadge } from "@/components/ui/Badge";
import { api, onHospitalSuspended, type Role, type StaffRole } from "@/lib/api";
import { cn } from "@/lib/format";
import { useApiData } from "@/lib/hooks";
import { clearSession, ROLE_LABEL, type StaffSession } from "@/lib/session";
import { AuthGuard } from "./AuthGuard";
import { Logo } from "./Logo";

type NavItem = { href: string; label: string; icon: LucideIcon; exact?: boolean };

const QUEUE: NavItem = { href: "/staff/queue", label: "Live queue", icon: ListOrdered };

const NAV: Record<StaffRole, NavItem[]> = {
  receptionist: [{ href: "/staff/reception", label: "Front desk", icon: ClipboardList }, QUEUE],
  nurse: [{ href: "/staff/nurse", label: "Triage worklist", icon: HeartPulse }, QUEUE],
  doctor: [{ href: "/staff/doctor", label: "My queue", icon: Stethoscope }, QUEUE],
  hospital_admin: [
    { href: "/staff/admin", label: "Overview", icon: LayoutDashboard, exact: true },
    { href: "/staff/admin/staff", label: "Staff", icon: Users },
    { href: "/staff/admin/departments", label: "Departments", icon: Building2 },
    { href: "/staff/admin/audit", label: "Audit log", icon: ScrollText },
    { href: "/staff/admin/support", label: "Support", icon: LifeBuoy },
    { href: "/staff/reception", label: "Front desk", icon: ClipboardList },
    QUEUE,
  ],
  platform_admin: [
    { href: "/platform", label: "Overview", icon: LayoutDashboard, exact: true },
    { href: "/platform/hospitals", label: "Hospitals", icon: Building2 },
    { href: "/platform/plans", label: "Plans", icon: CreditCard },
    { href: "/platform/support", label: "Support", icon: LifeBuoy },
    { href: "/platform/audit", label: "Audit log", icon: ScrollText },
  ],
};

export function StaffShell({ roles, children }: { roles: readonly Role[]; children: ReactNode }) {
  return (
    <AuthGuard kind="staff" roles={roles}>
      {(session) => <Shell session={session as StaffSession}>{children}</Shell>}
    </AuthGuard>
  );
}

function Shell({ session, children }: { session: StaffSession; children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [suspended, setSuspended] = useState(false);
  useEffect(() => onHospitalSuspended(() => setSuspended(true)), []);
  const pathname = usePathname();
  const router = useRouter();
  const hospital = useApiData(
    () => (session.hospitalId ? api.public.hospital(session.hospitalId) : Promise.resolve(null)),
    [session.hospitalId],
  );
  const hospitalName =
    session.role === "platform_admin"
      ? "Platform administration"
      : (hospital.data?.name ?? (session.hospitalId ? `Hospital #${session.hospitalId}` : "—"));

  const signOut = () => {
    clearSession();
    router.replace("/staff/login");
  };

  const nav = (
    <nav aria-label="Workspace" className="flex flex-col gap-0.5">
      {NAV[session.role].map((item) => {
        const active = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
              active ? "bg-white/12 text-white" : "text-brand-100/80 hover:bg-white/6 hover:text-white",
            )}
          >
            <Icon className="size-4.5" aria-hidden />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  const sidebar = (
    <div className="flex min-h-full flex-col bg-brand-950 px-3 py-4 text-white">
      <div className="px-2 pb-5">
        <Logo href={session.role === "platform_admin" ? "/platform" : "/"} inverted />
      </div>
      <div className="mb-4 rounded-xl bg-white/6 px-3 py-3">
        <p className="truncate text-sm font-semibold">{session.name}</p>
        <p className="text-xs text-brand-200">{ROLE_LABEL[session.role]}</p>
        <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-brand-100/70">
          <Building2 className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">{hospitalName}</span>
        </p>
      </div>
      {nav}
      <div className="mt-auto space-y-3 pt-6">
        <p className="flex items-start gap-2 px-2 text-[11px] leading-snug text-brand-100/60">
          <Activity className="mt-px size-3.5 shrink-0" aria-hidden />
          AI suggestions are advisory. Clinicians decide.
        </p>
        <button
          type="button"
          onClick={signOut}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-brand-100/80 hover:bg-white/6 hover:text-white"
        >
          <LogOut className="size-4.5" aria-hidden />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-[calc(100dvh-2rem)]">
      <aside className="no-print sticky top-0 hidden h-dvh w-64 shrink-0 overflow-y-auto lg:block">{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-ink-900/40" onClick={() => setMobileOpen(false)} aria-hidden />
          <div className="relative h-full w-72 max-w-[85vw]">
            {sidebar}
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-white/80 hover:bg-white/10"
              aria-label="Close navigation"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 text-ink-700 hover:bg-slate-100"
            aria-label="Open navigation"
          >
            <Menu className="size-5" aria-hidden />
          </button>
          <Logo href={session.role === "platform_admin" ? "/platform" : "/"} />
          <DemoBadge />
        </header>
        <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {suspended && (
            <Alert tone="danger" title="Hospital suspended" className="mb-6">
              This hospital is currently suspended on the MediFlow platform, so its workspace actions are blocked. Contact
              your platform administrator to restore access.
            </Alert>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
