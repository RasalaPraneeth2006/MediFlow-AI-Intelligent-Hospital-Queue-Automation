import type { Metadata } from "next";
import { PlatformPlans } from "@/components/platform/PlatformPlans";

export const metadata: Metadata = { title: "Plans" };

export default function Page() {
  return <PlatformPlans />;
}
