import type { ReactNode } from "react";
import { RoleGate } from "@/components/layout/AuthGuard";

export default function Layout({ children }: { children: ReactNode }) {
  return <RoleGate roles={["nurse"]}>{children}</RoleGate>;
}
