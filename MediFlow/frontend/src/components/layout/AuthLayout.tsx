import Link from "next/link";
import type { ReactNode } from "react";
import { LanguageSelector } from "@/components/ui/LanguageSelector";
import { Logo } from "./Logo";

export function AuthLayout({ children, aside, showLanguageSelector = false }: { children: ReactNode; aside?: ReactNode; showLanguageSelector?: boolean }) {
  return (
    <div className="hero-grid flex min-h-[calc(100dvh-2rem)] flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-5 sm:px-6">
        <Logo />
        <div className="flex items-center gap-3">
          {showLanguageSelector && <LanguageSelector syncServer={false} />}
          <Link href="/" className="text-sm font-medium text-ink-500 hover:text-ink-900">
            ← Back to home
          </Link>
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-6xl flex-1 items-start gap-8 px-4 pb-12 pt-4 sm:px-6 lg:grid-cols-[minmax(0,28rem)_1fr] lg:pt-10">
        <div>{children}</div>
        {aside && <div className="hidden lg:block">{aside}</div>}
      </main>
    </div>
  );
}
