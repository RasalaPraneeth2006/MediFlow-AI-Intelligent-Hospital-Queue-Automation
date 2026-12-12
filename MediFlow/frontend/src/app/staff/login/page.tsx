import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { StaffLoginAside, StaffLoginForm } from "@/components/staff/StaffLoginForm";
import { LoadingBlock } from "@/components/ui/Spinner";

export const metadata: Metadata = { title: "Staff sign in" };

export default function StaffLoginPage() {
  return (
    <AuthLayout aside={<StaffLoginAside />}>
      <Suspense fallback={<LoadingBlock />}>
        <StaffLoginForm />
      </Suspense>
    </AuthLayout>
  );
}
