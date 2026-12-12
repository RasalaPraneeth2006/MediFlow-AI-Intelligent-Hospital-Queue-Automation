import type { Metadata } from "next";
import { Suspense } from "react";
import { ConsultationWorkspace } from "@/components/staff/doctor/ConsultationWorkspace";
import { LoadingBlock } from "@/components/ui/Spinner";

export const metadata: Metadata = { title: "Consultation" };

export default function ConsultationPage() {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <ConsultationWorkspace />
    </Suspense>
  );
}
