import type { Metadata } from "next";
import { PlatformHospitals } from "@/components/platform/PlatformHospitals";

export const metadata: Metadata = { title: "Hospitals" };

export default function Page() {
  return <PlatformHospitals />;
}
