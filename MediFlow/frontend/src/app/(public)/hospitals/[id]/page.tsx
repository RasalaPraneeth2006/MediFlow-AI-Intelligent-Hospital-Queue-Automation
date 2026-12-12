import { Suspense } from "react";
import { HospitalDetailView } from "@/components/hospitals/HospitalDetailView";
import { LoadingBlock } from "@/components/ui/Spinner";

export default function HospitalDetailPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingBlock label="Loading hospital…" />}>
        <HospitalDetailView />
      </Suspense>
    </div>
  );
}
