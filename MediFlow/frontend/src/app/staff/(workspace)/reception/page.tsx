import type { Metadata } from "next";
import { ReceptionView } from "@/components/staff/reception/ReceptionView";

export const metadata: Metadata = { title: "Front desk" };

export default function ReceptionPage() {
  return <ReceptionView />;
}
