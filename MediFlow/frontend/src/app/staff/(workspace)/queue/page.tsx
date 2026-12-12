import type { Metadata } from "next";
import { QueueView } from "@/components/staff/QueueView";

export const metadata: Metadata = { title: "Live queue" };

export default function QueuePage() {
  return <QueueView />;
}
