import { ArrowDown, ArrowUp, CircleHelp, Clock, Minus, Siren } from "lucide-react";
import type { ReactNode } from "react";
import { Badge, type Tone } from "@/components/ui/Badge";
import type { PriorityBand, QueueStatus, SuggestedPriority } from "@/lib/api";
import { BAND_LABEL, QUEUE_STATUS_LABEL } from "@/lib/format";

const BAND: Record<PriorityBand, { tone: Tone; icon: ReactNode }> = {
  emergency: { tone: "red", icon: <Siren className="size-3" aria-hidden /> },
  high: { tone: "amber", icon: <ArrowUp className="size-3" aria-hidden /> },
  medium: { tone: "sky", icon: <Minus className="size-3" aria-hidden /> },
  low: { tone: "green", icon: <ArrowDown className="size-3" aria-hidden /> },
  review: { tone: "violet", icon: <CircleHelp className="size-3" aria-hidden /> },
  untriaged: { tone: "neutral", icon: <Clock className="size-3" aria-hidden /> },
};

/** Priority band chip — always icon + text, never colour alone. */
export function PriorityChip({ band, className }: { band: PriorityBand | SuggestedPriority; className?: string }) {
  const b = BAND[band];
  return (
    <Badge tone={b.tone} icon={b.icon} className={className}>
      {BAND_LABEL[band]}
    </Badge>
  );
}

const STATUS_TONE: Record<QueueStatus, Tone> = {
  waiting_triage: "neutral",
  waiting_doctor: "sky",
  called: "brand",
  in_consultation: "brand",
  completed: "green",
  cancelled: "neutral",
};

export function QueueStatusChip({ status }: { status: QueueStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{QUEUE_STATUS_LABEL[status]}</Badge>;
}
