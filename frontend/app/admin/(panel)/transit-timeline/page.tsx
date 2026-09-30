"use client";

import { useEffect, useState } from "react";

import { SectionHeading } from "@/components/ui/SectionHeading";

/**
 * Admin transit timeline pricing config view (TASK-035).
 *
 * Two-field editor for the singleton `TransitTimelineConfig` row — a
 * deliberate clone of `app/admin/(panel)/three-d-chart/page.tsx`'s pattern.
 * Like the 3D chart config, this is proxied through FastAPI
 * (`/api/admin/transit-timeline-config`) rather than written directly via
 * Prisma, since the backend also reads it server-side (payment pricing +
 * the access-check endpoint).
 */
export default function AdminTransitTimelineConfigPage() {
  const [priceInRupees, setPriceInRupees] = useState<number | null>(null);
  const [durationDays, setDurationDays] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/admin/transit-timeline-config");

        if (!response.ok) {
          if (!cancelled) setError("Failed to load pricing config.");
          return;
        }

        const data = (await response.json()) as {
          price_in_rupees: number;
          duration_days: number;
        };
        if (!cancelled) {
          setPriceInRupees(data.price_in_rupees);
          setDurationDays(data.duration_days);
        }
      } catch {
        if (!cancelled) setError("Failed to load pricing config.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSave() {
    if (priceInRupees === null || durationDays === null) return;

    setIsSaving(true);
    setSaveError(null);
    setSaveSuccess(false);

    try {
      const response = await fetch("/api/admin/transit-timeline-config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          price_in_rupees: priceInRupees,
          duration_days: durationDays,
        }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as
          | { detail?: Array<{ msg?: string }> }
          | null;
        setSaveError(body?.detail?.[0]?.msg ?? "Failed to save pricing config.");
        return;
      }

      const data = (await response.json()) as {
        price_in_rupees: number;
        duration_days: number;
      };
      setPriceInRupees(data.price_in_rupees);
      setDurationDays(data.duration_days);
      setSaveSuccess(true);
    } catch {
      setSaveError("Failed to save pricing config.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        title="Transit Timeline Pricing"
        subtitle="Pricing for the one-time transit timeline unlock. Premium subscribers always get access for free."
      />

      {isLoading && <p className="text-sm text-foreground/60">Loading...</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {!isLoading && !error && priceInRupees !== null && durationDays !== null && (
        <div className="flex max-w-md flex-col gap-4">
          <div className="flex flex-col gap-2">
            <label
              htmlFor="transit-timeline-price"
              className="text-sm font-semibold text-foreground"
            >
              Price (₹)
            </label>
            <input
              id="transit-timeline-price"
              data-testid="transit-timeline-price-input"
              type="number"
              min={0}
              value={priceInRupees}
              disabled={isSaving}
              onChange={(event) => {
                setSaveSuccess(false);
                const next = Number(event.target.value);
                setPriceInRupees(Number.isFinite(next) ? next : null);
              }}
              className="w-32 rounded border border-black/10 bg-background px-2 py-1 dark:border-white/15"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label
              htmlFor="transit-timeline-duration"
              className="text-sm font-semibold text-foreground"
            >
              Access duration (days)
            </label>
            <input
              id="transit-timeline-duration"
              data-testid="transit-timeline-duration-input"
              type="number"
              min={1}
              value={durationDays}
              disabled={isSaving}
              onChange={(event) => {
                setSaveSuccess(false);
                const next = Number(event.target.value);
                setDurationDays(
                  Number.isInteger(next) && next > 0 ? next : null,
                );
              }}
              className="w-32 rounded border border-black/10 bg-background px-2 py-1 dark:border-white/15"
            />
          </div>

          <div>
            <button
              type="button"
              data-testid="transit-timeline-save-button"
              onClick={handleSave}
              disabled={isSaving || priceInRupees === null || durationDays === null}
              className="rounded border border-black/10 bg-background px-3 py-1 text-sm font-semibold disabled:opacity-50 dark:border-white/15"
            >
              {isSaving ? "Saving..." : "Save"}
            </button>
          </div>

          {saveError && <p className="text-sm text-red-600">{saveError}</p>}
          {saveSuccess && (
            <p
              className="text-sm text-green-700"
              data-testid="transit-timeline-save-success"
            >
              Saved.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
