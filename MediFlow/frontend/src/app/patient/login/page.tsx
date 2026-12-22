import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { PatientLoginAside, PatientLoginForm } from "@/components/patient/PatientLoginForm";
import { LoadingBlock } from "@/components/ui/Spinner";

export const metadata: Metadata = { title: "Patient sign in" };

export default function PatientLoginPage() {
  return (
    <AuthLayout aside={<PatientLoginAside />} showLanguageSelector>
      <Suspense fallback={<LoadingBlock />}>
        <PatientLoginForm />
      </Suspense>
    </AuthLayout>
  );
}
