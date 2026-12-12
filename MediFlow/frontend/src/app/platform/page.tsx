import type { Metadata } from "next";
import { PlatformOverview } from "@/components/platform/PlatformOverview";

export const metadata: Metadata = { title: "Platform overview" };

export default function Page() {
  return <PlatformOverview />;
}
