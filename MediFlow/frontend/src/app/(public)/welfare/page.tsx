import type { Metadata } from "next";
import { WelfareView } from "@/components/welfare/WelfareView";

export const metadata: Metadata = { title: "Welfare schemes" };

export default function WelfarePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <WelfareView />
    </div>
  );
}
