import type { Metadata } from "next";
import { Suspense } from "react";
import { TriageWorkspace } from "@/components/staff/nurse/TriageWorkspace";
import { LoadingBlock } from "@/components/ui/Spinner";

export const metadata: Metadata = { title: "Triage" };

export default function TriagePage() {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <TriageWorkspace />
    </Suspense>
  );
}
