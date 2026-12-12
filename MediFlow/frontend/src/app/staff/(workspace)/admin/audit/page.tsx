import type { Metadata } from "next";
import { HospitalAudit } from "@/components/admin/HospitalAudit";

export const metadata: Metadata = { title: "Audit log" };

export default function Page() {
  return <HospitalAudit />;
}
