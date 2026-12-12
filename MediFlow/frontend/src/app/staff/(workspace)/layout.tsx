import { Suspense, type ReactNode } from "react";
import { StaffShell } from "@/components/layout/StaffShell";
import { LoadingBlock } from "@/components/ui/Spinner";

const HOSPITAL_ROLES = ["receptionist", "nurse", "doctor", "hospital_admin"] as const;

export default function StaffWorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<LoadingBlock className="min-h-[50vh]" />}>
      <StaffShell roles={HOSPITAL_ROLES}>{children}</StaffShell>
    </Suspense>
  );
}
