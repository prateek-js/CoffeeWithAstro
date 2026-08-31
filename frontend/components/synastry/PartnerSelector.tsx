"use client";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

/**
 * Partner-kundli selector for the Synastry page (plan.md Task 29).
 *
 * The partner list is passed in pre-filtered by the page (only kundlis
 * owned by the current user, fetched via `GET /api/kundli`, with the
 * subject kundli itself excluded — a chart can't be compared with itself).
 * Selecting a partner and submitting calls the `onSubmit` callback with
 * both IDs; the parent page owns the actual `POST /api/synastry` call.
 */

export interface PartnerSelectorOption {
  id: string;
  name: string;
}

export interface PartnerSelectorProps {
  subjectKundliId: string;
  options: PartnerSelectorOption[];
  selectedPartnerId: string;
  onSelectedPartnerIdChange: (id: string) => void;
  onSubmit: () => void;
  loading: boolean;
}

export function PartnerSelector({
  subjectKundliId,
  options,
  selectedPartnerId,
  onSelectedPartnerIdChange,
  onSubmit,
  loading,
}: PartnerSelectorProps) {
  return (
    <Card>
      <form
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
        data-testid="partner-selector-form"
      >
        <label className="flex flex-1 flex-col gap-1 text-sm">
          Compare with
          <select
            value={selectedPartnerId}
            onChange={(event) => onSelectedPartnerIdChange(event.target.value)}
            className="rounded-md border border-border bg-surface px-2 py-1"
            data-testid="partner-select"
          >
            <option value="">Select a kundli…</option>
            {options
              .filter((option) => option.id !== subjectKundliId)
              .map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
          </select>
        </label>

        <Button
          type="submit"
          disabled={!selectedPartnerId || loading}
          data-testid="synastry-submit"
        >
          {loading ? "Computing…" : "Compute compatibility"}
        </Button>
      </form>
    </Card>
  );
}
