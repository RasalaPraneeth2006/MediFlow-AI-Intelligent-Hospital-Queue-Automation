import type { Metadata } from "next";
import { DoctorQueue } from "@/components/staff/doctor/DoctorQueue";

export const metadata: Metadata = { title: "My queue" };

export default function DoctorPage() {
  return <DoctorQueue />;
}
