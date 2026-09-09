"use client";

import { useCallback, useEffect, useState } from "react";

import type { DualBlendData } from "@/components/synastry/DualBlend";
import type { SynastryFactor } from "@/components/synastry/GunaBreakdown";
import type { PartnerSelectorOption } from "@/components/synastry/PartnerSelector";

export interface SynastryData {
  kundli_id_a: string;
  kundli_id_b: string;
  moon_a: { sign_name?: string | null; nakshatra_name?: string | null; pada?: number | null };
  moon_b: { sign_name?: string | null; nakshatra_name?: string | null; pada?: number | null };
  breakdown: Record<string, SynastryFactor>;
  total_score: number;
  max_score: number;
  percentage: number;
  dual_blend?: DualBlendData | null;
}

interface UseSynastryResult {
  partnerOptions: PartnerSelectorOption[];
  partnersLoading: boolean;
  partnersError: string | null;

  selectedPartnerId: string;
  setSelectedPartnerId: (id: string) => void;

  result: SynastryData | null;
  computing: boolean;
  computeError: string | null;
  computeSynastry: () => Promise<void>;
}

interface RawKundli {
  id: string;
  name: string;
}

/**
 * Owns the two data concerns of the Synastry page (plan.md Task 29):
 *  1. Fetching the current user's own kundlis (via `GET /api/kundli`) to
 *     populate the partner selector.
 *  2. Submitting the selected pair to `POST /api/synastry` and holding the
 *     resulting breakdown.
 *
 * These are separate loading/error states because a failure to load the
 * partner list is a different UI state (nothing to select) than a failure
 * to compute compatibility for an already-made selection.
 */
export function useSynastry(subjectKundliId: string): UseSynastryResult {
  const [partnerOptions, setPartnerOptions] = useState<PartnerSelectorOption[]>([]);
  const [partnersLoading, setPartnersLoading] = useState(true);
  const [partnersError, setPartnersError] = useState<string | null>(null);

  const [selectedPartnerId, setSelectedPartnerId] = useState("");
  const [result, setResult] = useState<SynastryData | null>(null);
  const [computing, setComputing] = useState(false);
  const [computeError, setComputeError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchPartners() {
      setPartnersLoading(true);
      setPartnersError(null);

      try {
        const response = await fetch("/api/kundli");
        if (!response.ok) {
          if (!cancelled) {
            setPartnersError(
              response.status === 401
                ? "Please sign in to view your kundlis."
                : "Failed to load your kundlis. Please try again.",
            );
            setPartnerOptions([]);
          }
          return;
        }

        const data = (await response.json()) as RawKundli[];
        if (!cancelled) {
          setPartnerOptions(data.map((k) => ({ id: k.id, name: k.name })));
        }
      } catch {
        if (!cancelled) {
          setPartnersError("Failed to load your kundlis. Please try again.");
          setPartnerOptions([]);
        }
      } finally {
        if (!cancelled) {
          setPartnersLoading(false);
        }
      }
    }

    fetchPartners();
    return () => {
      cancelled = true;
    };
  }, []);

  const computeSynastry = useCallback(async () => {
    if (!selectedPartnerId) {
      return;
    }

    setComputing(true);
    setComputeError(null);

    try {
      const response = await fetch("/api/synastry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kundli_id_a: subjectKundliId,
          kundli_id_b: selectedPartnerId,
        }),
      });

      if (!response.ok) {
        setComputeError(
          response.status === 401
            ? "Please sign in to compute compatibility."
            : response.status === 403
              ? "You do not have access to one of these kundlis."
              : response.status === 404
                ? "One of these kundlis could not be found."
                : "Failed to compute compatibility. Please try again.",
        );
        setResult(null);
        return;
      }

      const data = (await response.json()) as SynastryData;
      setResult(data);
    } catch {
      setComputeError("Failed to compute compatibility. Please try again.");
      setResult(null);
    } finally {
      setComputing(false);
    }
  }, [subjectKundliId, selectedPartnerId]);

  return {
    partnerOptions,
    partnersLoading,
    partnersError,
    selectedPartnerId,
    setSelectedPartnerId,
    result,
    computing,
    computeError,
    computeSynastry,
  };
}
