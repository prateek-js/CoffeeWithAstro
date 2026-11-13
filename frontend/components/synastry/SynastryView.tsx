"use client";

import { DualBlend } from "@/components/synastry/DualBlend";
import { GunaBreakdown } from "@/components/synastry/GunaBreakdown";
import { PartnerSelector } from "@/components/synastry/PartnerSelector";
import { CosmicBrewLoader } from "@/components/ui/CosmicBrewLoader";
import { GlassCard } from "@/components/ui/GlassCard";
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

  const partnerNameOf = (id: string): string =>
    partnerOptions.find((option) => option.id === id)?.name ?? "Partner";

  return (
    <div data-spec-id="synastry" data-spec-label="Synastry (Ashta Koota)" className="flex flex-col gap-6">
      {partnersLoading && (
        <GlassCard className="p-4">
          <CosmicBrewLoader
            variant="bar"
            title="Loading your saved charts…"
            subtitle="Gathering birth profiles for Dual Blend compatibility"
          />
        </GlassCard>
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

      {computing && (
        <GlassCard glow className="p-2">
          <CosmicBrewLoader
            variant="compact"
            title="Brewing Dual Blend Compatibility..."
            subtitle="Aligning Ashta Koota points & synastry resonance"
          />
        </GlassCard>
      )}

      {computeError && <p className="text-sm text-danger">{computeError}</p>}

      {result && !computing && (
        <>
          <GunaBreakdown
            breakdown={result.breakdown}
            totalScore={result.total_score}
            maxScore={result.max_score}
            percentage={result.percentage}
            moonA={result.moon_a}
            moonB={result.moon_b}
          />
          {result.dual_blend && (
            <DualBlend
              blend={result.dual_blend}
              nameA={partnerNameOf(kundliId)}
              nameB={partnerNameOf(selectedPartnerId)}
            />
          )}
        </>
      )}
    </div>
  );
}
