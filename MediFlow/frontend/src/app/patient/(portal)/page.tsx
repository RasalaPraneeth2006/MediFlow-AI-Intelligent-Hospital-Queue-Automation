import type { Metadata } from "next";
import { PatientDashboard } from "@/components/patient/PatientDashboard";

export const metadata: Metadata = { title: "My health" };

export default function PatientHomePage() {
  return <PatientDashboard />;
}
