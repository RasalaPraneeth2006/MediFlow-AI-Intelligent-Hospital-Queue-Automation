import { Badge } from "@/components/ui/Badge";
import type { TicketStatus } from "@/lib/api";

const MAP: Record<TicketStatus, { tone: "amber" | "sky" | "green"; label: string }> = {
  open: { tone: "amber", label: "Open" },
  in_progress: { tone: "sky", label: "In progress" },
  resolved: { tone: "green", label: "Resolved" },
};

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  return <Badge tone={MAP[status].tone}>{MAP[status].label}</Badge>;
}
