import type { Metadata } from "next";
import { NurseWorklist } from "@/components/staff/nurse/NurseWorklist";

export const metadata: Metadata = { title: "Triage worklist" };

export default function NursePage() {
  return <NurseWorklist />;
}
