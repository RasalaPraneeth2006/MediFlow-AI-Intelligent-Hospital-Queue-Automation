import type { Metadata } from "next";
import { VisitsView } from "@/components/patient/VisitsView";

export const metadata: Metadata = { title: "My visits" };

export default function VisitsPage() {
  return <VisitsView />;
}
