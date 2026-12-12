import { Suspense, type ReactNode } from "react";
import { StaffShell } from "@/components/layout/StaffShell";
import { LoadingBlock } from "@/components/ui/Spinner";

export default function PlatformLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<LoadingBlock className="min-h-[50vh]" />}>
      <StaffShell roles={["platform_admin"]}>{children}</StaffShell>
    </Suspense>
  );
}
