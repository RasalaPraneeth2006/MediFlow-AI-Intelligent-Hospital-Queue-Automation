import { Suspense, type ReactNode } from "react";
import { PatientShell } from "@/components/layout/PatientShell";
import { LoadingBlock } from "@/components/ui/Spinner";

export default function PatientPortalLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<LoadingBlock className="min-h-[50vh]" />}>
      <PatientShell>{children}</PatientShell>
    </Suspense>
  );
}
