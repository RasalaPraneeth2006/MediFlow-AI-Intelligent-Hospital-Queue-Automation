"use client";

import { Menu, Stethoscope, UserRound, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { Logo } from "./Logo";

const NAV = [
  { href: "/hospitals", label: "Find hospitals" },
  { href: "/welfare", label: "Welfare schemes" },
  { href: "/#how-it-works", label: "How it works" },
];

export function PublicHeader() {
  const [open, setOpen] = useState(false);
  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-ink-700 hover:bg-slate-100 hover:text-ink-900"
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          <ButtonLink href="/staff/login" variant="secondary" icon={<Stethoscope className="size-4" aria-hidden />}>
            Staff Portal
          </ButtonLink>
          <ButtonLink href="/patient" icon={<UserRound className="size-4" aria-hidden />}>
            Patient Portal
          </ButtonLink>
        </div>
        <button
          type="button"
          className="rounded-lg p-2 text-ink-700 hover:bg-slate-100 md:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
        </button>
      </div>
      {open && (
        <div id="mobile-nav" className="border-t border-slate-200 bg-white px-4 pb-4 md:hidden">
          <nav aria-label="Mobile" className="flex flex-col py-2">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-2 py-2.5 text-sm font-medium text-ink-700 hover:bg-slate-100"
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="grid grid-cols-2 gap-2">
            <ButtonLink href="/staff/login" variant="secondary" onClick={() => setOpen(false)}>
              Staff Portal
            </ButtonLink>
            <ButtonLink href="/patient" onClick={() => setOpen(false)}>
              Patient Portal
            </ButtonLink>
          </div>
        </div>
      )}
    </header>
  );
}
