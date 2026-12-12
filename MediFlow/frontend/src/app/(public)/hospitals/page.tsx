import type { Metadata } from "next";
import { Suspense } from "react";
import { HospitalsBrowser } from "@/components/hospitals/HospitalsBrowser";
import { LoadingBlock } from "@/components/ui/Spinner";

export const metadata: Metadata = { title: "Find a hospital" };

export default function HospitalsPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingBlock label="Loading hospitals…" />}>
        <HospitalsBrowser />
      </Suspense>
    </div>
  );
}
