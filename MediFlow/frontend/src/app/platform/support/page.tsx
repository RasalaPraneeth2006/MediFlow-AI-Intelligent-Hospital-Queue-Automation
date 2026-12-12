import type { Metadata } from "next";
import { PlatformSupport } from "@/components/platform/PlatformSupport";

export const metadata: Metadata = { title: "Support" };

export default function Page() {
  return <PlatformSupport />;
}
