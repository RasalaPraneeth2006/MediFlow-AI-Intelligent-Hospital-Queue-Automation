import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "./Logo";

export function AuthLayout({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="hero-grid flex min-h-[calc(100dvh-2rem)] flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Logo />
        <Link href="/" className="text-sm font-medium text-ink-500 hover:text-ink-900">
          ← Back to home
        </Link>
      </header>
      <main className="mx-auto grid w-full max-w-6xl flex-1 items-start gap-8 px-4 pb-12 pt-4 sm:px-6 lg:grid-cols-[minmax(0,28rem)_1fr] lg:pt-10">
        <div>{children}</div>
        {aside && <div className="hidden lg:block">{aside}</div>}
      </main>
    </div>
  );
}
