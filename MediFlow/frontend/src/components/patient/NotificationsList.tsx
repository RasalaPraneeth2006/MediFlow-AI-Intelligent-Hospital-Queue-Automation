"use client";

import { Bell, MessageSquareOff } from "lucide-react";
import { DemoBadge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import type { Notification } from "@/lib/api";
import { cn, formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

export function NotificationsList({
  items,
  onRead,
}: {
  items: Notification[];
  onRead: (n: Notification) => void;
}) {
  const { t } = useI18n();
  if (items.length === 0)
    return <EmptyState icon={<Bell className="size-5" aria-hidden />} title={t("notifications.emptyTitle")} description={t("notifications.emptyDesc")} />;
  return (
    <div>
      <p className="flex items-center gap-1.5 border-b border-slate-100 px-5 py-2 text-xs text-ink-500">
        <MessageSquareOff className="size-3.5" aria-hidden /> {t("notifications.demoInbox")}
      </p>
      <ul className="divide-y divide-slate-100">
        {items.map((n) => (
          <li key={n.id}>
            <button
              type="button"
              onClick={() => !n.read && onRead(n)}
              className={cn(
                "flex w-full gap-3 px-5 py-3 text-left hover:bg-slate-50",
                !n.read && "bg-brand-50/50",
              )}
              aria-label={`${n.read ? "" : "Unread: "}${n.title}`}
            >
              <span
                className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-brand-600")}
                aria-hidden
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className={cn("text-sm text-ink-900", !n.read && "font-semibold")}>{n.title}</span>
                  <DemoBadge />
                </span>
                <span className="mt-0.5 block text-sm text-ink-500">{n.body}</span>
                <span className="mt-0.5 block text-xs text-ink-300">{formatDateTime(n.created_at)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
