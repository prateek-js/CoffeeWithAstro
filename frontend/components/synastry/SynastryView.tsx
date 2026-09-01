"use client";

import { GunaBreakdown } from "@/components/synastry/GunaBreakdown";
import { PartnerSelector } from "@/components/synastry/PartnerSelector";
import { useSynastry } from "@/hooks/useSynastry";

/**
 * Client-side orchestrator for the Synastry page (plan.md Task 29): owns
 * the `useSynastry` data fetch (partner list + compute), renders the
 * partner selector and, once computed, the Ashta Koota breakdown. Loading
 * and error states are handled separately for the partner list fetch and
 * the compatibility computation, mirroring the two distinct network calls.
 */
export interface SynastryViewProps {
  kundliId: string;
}

export function SynastryView({ kundliId }: SynastryViewProps) {
  const {
    partnerOptions,
    partnersLoading,
    partnersError,
    selectedPartnerId,
    setSelectedPartnerId,
    result,
    computing,
    computeError,
    computeSynastry,
  } = useSynastry(kundliId);

  return (
    <div data-spec-id="synastry" data-spec-label="Synastry (Ashta Koota)" className="flex flex-col gap-6">
      {partnersLoading && (
        <p className="text-sm text-foreground/70">Loading your kundlis…</p>
      )}
      {partnersError && <p className="text-sm text-danger">{partnersError}</p>}

      {!partnersLoading && !partnersError && (
        <PartnerSelector
          subjectKundliId={kundliId}
          options={partnerOptions}
          selectedPartnerId={selectedPartnerId}
          onSelectedPartnerIdChange={setSelectedPartnerId}
          onSubmit={computeSynastry}
          loading={computing}
        />
      )}

      {computeError && <p className="text-sm text-danger">{computeError}</p>}

      {result && !computing && (
        <GunaBreakdown
          breakdown={result.breakdown}
          totalScore={result.total_score}
          maxScore={result.max_score}
          percentage={result.percentage}
          moonA={result.moon_a}
          moonB={result.moon_b}
        />
      )}
    </div>
  );
}
