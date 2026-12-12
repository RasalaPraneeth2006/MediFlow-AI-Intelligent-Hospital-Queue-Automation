"use client";

import { Building2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { DemoBadge } from "@/components/ui/Badge";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Spinner";
import { api } from "@/lib/api";
import { useApiData } from "@/lib/hooks";
import { HospitalCard } from "./HospitalCard";
import { HospitalSearchForm, searchToQuery, type HospitalSearch } from "./HospitalSearchForm";

export function HospitalsBrowser() {
  const params = useSearchParams();
  const router = useRouter();
  const search: HospitalSearch = {
    q: params.get("q") ?? "",
    city: params.get("city") ?? "",
    department: params.get("department") ?? "",
  };
  const result = useApiData(
    () => api.public.hospitals({ q: search.q, city: search.city, department: search.department }),
    [search.q, search.city, search.department],
  );

  const filters = [search.city, search.department, search.q].filter(Boolean);

  return (
    <>
      <PageHeader
        eyebrow="Discover"
        title="Find a hospital"
        description={
          <span className="inline-flex flex-wrap items-center gap-1.5">
            Verified partner hospitals in the demo network. <DemoBadge /> All listings are synthetic.
          </span>
        }
      />
      <div className="mb-8">
        <HospitalSearchForm
          key={params.toString()}
          variant="inline"
          initial={search}
          onSearch={(s) => router.replace(`/hospitals${searchToQuery(s)}`)}
        />
      </div>

      {result.loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-56 rounded-2xl" />
          ))}
        </div>
      ) : result.error ? (
        <ErrorState error={result.error} onRetry={result.reload} />
      ) : result.data && result.data.length > 0 ? (
        <>
          <p className="mb-4 text-sm text-ink-500" role="status">
            {result.data.length} demo hospital{result.data.length === 1 ? "" : "s"}
            {filters.length > 0 && ` matching “${filters.join(" · ")}”`}
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {result.data.map((h) => (
              <HospitalCard key={h.id} hospital={h} />
            ))}
          </div>
        </>
      ) : (
        <EmptyState
          icon={<Building2 className="size-5" aria-hidden />}
          title="No hospitals match"
          description="Try another city or department, or clear the filters."
        />
      )}
    </>
  );
}
