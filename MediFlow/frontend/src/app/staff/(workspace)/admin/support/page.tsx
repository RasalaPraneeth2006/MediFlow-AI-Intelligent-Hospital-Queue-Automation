import type { Metadata } from "next";
import { HospitalSupport } from "@/components/admin/HospitalSupport";

export const metadata: Metadata = { title: "Support" };

export default function Page() {
  return <HospitalSupport />;
}
