"use client";

import { HandHeart } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Spinner";
import { api, errorMessage, type EligibilityCheckInput, type EligibilityResult } from "@/lib/api";
import { useApiData } from "@/lib/hooks";
import { EligibilityForm } from "./EligibilityForm";
import { EligibilityResults } from "./EligibilityResults";
import { SchemeCard } from "./SchemeCard";

export function WelfareView() {
  const schemes = useApiData(() => api.public.schemes(), []);
  const [results, setResults] = useState<EligibilityResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);

  const runCheck = async (input: EligibilityCheckInput) => {
    setBusy(true);
    setCheckError(null);
    try {
      setResults(await api.public.checkSchemes(input));
    } catch (e) {
      setCheckError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Welfare information"
        title="Government health schemes"
        description="Understand what each scheme offers and run a quick pre-check. This is preliminary guidance, not an official approval or entitlement — the scheme authority makes the final decision."
      />
      <div className="grid gap-8 lg:grid-cols-[1fr_26rem]">
        <section aria-label="Schemes" className="space-y-4">
          {schemes.loading ? (
            <>
              <Skeleton className="h-64 rounded-2xl" />
              <Skeleton className="h-64 rounded-2xl" />
            </>
          ) : schemes.error ? (
            <ErrorState error={schemes.error} onRetry={schemes.reload} />
          ) : schemes.data && schemes.data.length > 0 ? (
            schemes.data.map((s) => <SchemeCard key={s.code} scheme={s} />)
          ) : (
            <EmptyState icon={<HandHeart className="size-5" aria-hidden />} title="No schemes published yet" />
          )}
        </section>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card>
            <CardHeader title="Eligibility pre-check" description="Answer what you know — “Not sure” is fine." />
            <CardBody>
              <EligibilityForm onSubmit={runCheck} busy={busy} />
            </CardBody>
          </Card>
          {checkError && <Alert tone="danger" title="Pre-check failed">{checkError}</Alert>}
          {results && (
            <div className="space-y-3">
              <Alert tone="warning" title="Preliminary guidance only">
                This is not an official approval or entitlement. Eligibility is confirmed only by the scheme authority
                after document verification.
              </Alert>
              {results.length === 0 ? (
                <p className="text-sm text-ink-500">No scheme results returned.</p>
              ) : (
                <EligibilityResults results={results} />
              )}
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
