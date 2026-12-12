import Link from "next/link";
import { useId } from "react";
import { cn } from "@/lib/format";

/** MediFlow AI mark: a pulse line flowing through a soft clinical cross. */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  const gid = useId();
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn("size-8 shrink-0", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1f9283" />
          <stop offset="1" stopColor="#0b4c48" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#${gid})`} />
      <path
        d="M13 6.5h6a1 1 0 0 1 1 1V12h4.5a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H20v4.5a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1V20H7.5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1H12V7.5a1 1 0 0 1 1-1Z"
        fill="#fff"
        fillOpacity="0.16"
      />
      <path
        d="M4.5 16.5h6.2l2.2-4.6 3.4 9.2 2.6-6.4 1.5 1.8h7.1"
        fill="none"
        stroke="#fff"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Wordmark({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cn("font-display text-[1.05rem] font-extrabold tracking-tight", className)}>
      <span className={inverted ? "text-white" : "text-ink-900"}>MediFlow</span>{" "}
      <span className={inverted ? "text-brand-200" : "text-brand-600"}>AI</span>
    </span>
  );
}

export function Logo({ href = "/", className, inverted }: { href?: string; className?: string; inverted?: boolean }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5", className)} aria-label="MediFlow AI home">
      <LogoMark />
      <Wordmark inverted={inverted} />
    </Link>
  );
}
