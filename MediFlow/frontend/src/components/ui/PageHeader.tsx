import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-xs font-semibold uppercase tracking-[0.06em] text-brand-700">{eyebrow}</div>}
        <h1 className="font-display text-[1.625rem] font-bold leading-tight tracking-[-0.02em] text-ink-900 sm:text-[1.875rem]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-[0.9375rem] leading-relaxed text-ink-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
