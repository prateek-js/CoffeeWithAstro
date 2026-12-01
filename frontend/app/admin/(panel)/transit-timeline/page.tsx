"use client";

import { useEffect, useState } from "react";

import { AdminPageHeader, FormField, Notice, PageLoading } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

/**
 * Admin transit timeline pricing config view (TASK-035).
 *
 * Two-field editor for the singleton `TransitTimelineConfig` row — a
 * deliberate clone of `app/admin/(panel)/three-d-chart/page.tsx`'s pattern.
 * Like the 3D chart config, this is proxied through FastAPI
 * (`/api/admin/transit-timeline-config`) rather than written directly via
 * Prisma, since the backend also reads it server-side (payment pricing +
 * the access-check endpoint).
 *
 * Styled from the shared admin kit (Task 7 of the admin portal UI
 * cleanup) — `AdminPageHeader`, `FormField` + `Input`, `Button`, `Notice`
 * and `PageLoading` — exactly like Task 6's settings-page conversion that
 * page's pattern follows. Deliberately kept as-is: the "Saved."
 * confirmation keeps its test id as a plain token-styled `<p>`
 * (`text-success` instead of the old hardcoded green). (The a11y review
 * follow-up fixed the one behaviour the old comment called "known
 * pre-existing": inputs now keep their raw text in state, so clearing a
 * field no longer nulls the value, flips the render gate and unmounts the
 * editor mid-edit.)
 */
export default function AdminTransitTimelineConfigPage() {
  const [priceInRupees, setPriceInRupees] = useState<number | null>(null);
  const [durationDays, setDurationDays] = useState<number | null>(null);
  // Raw input text; `null` = "still showing the loaded server value, not
  // yet edited". Kept as strings so clearing a field (`""`) leaves the
  // editor mounted — only Save is disabled.
  const [priceText, setPriceText] = useState<string | null>(null);
  const [durationText, setDurationText] = useState<string | null>(null);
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

  // Same validity predicates the old null-based gates used (price: any
  // finite number; duration: positive integer), evaluated at save time.
  const parsedPrice = priceText === null ? priceInRupees : Number(priceText);
  const priceDraft = Number.isFinite(parsedPrice) ? parsedPrice : null;
  const parsedDuration =
    durationText === null ? durationDays : Number(durationText);
  const durationDraft =
    Number.isInteger(parsedDuration) && (parsedDuration as number) > 0
      ? (parsedDuration as number)
      : null;

  async function handleSave() {
    if (priceDraft === null || durationDraft === null) return;
    if (priceInRupees === null || durationDays === null) return;

    setIsSaving(true);
    setSaveError(null);
    setSaveSuccess(false);

    try {
      const response = await fetch("/api/admin/transit-timeline-config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          price_in_rupees: priceDraft,
          duration_days: durationDraft,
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
      setPriceText(null);
      setDurationText(null);
      setSaveSuccess(true);
    } catch {
      setSaveError("Failed to save pricing config.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Transit Timeline Pricing"
        description="Pricing for the one-time transit timeline unlock. Premium subscribers always get access for free."
      />

      {isLoading && <PageLoading />}
      {error && <Notice tone="danger">{error}</Notice>}

      {!isLoading && !error && priceInRupees !== null && durationDays !== null && (
        <div className="flex max-w-md flex-col gap-4">
          <FormField label="Price (₹)" htmlFor="transit-timeline-price">
            <Input
              id="transit-timeline-price"
              data-testid="transit-timeline-price-input"
              type="number"
              min={0}
              value={priceText ?? priceInRupees}
              disabled={isSaving}
              onChange={(event) => {
                setSaveSuccess(false);
                // Raw text ("" included) keeps the editor mounted;
                // validity is applied at save time.
                setPriceText(event.target.value);
              }}
              className="w-32"
            />
          </FormField>

          <FormField label="Access duration (days)" htmlFor="transit-timeline-duration">
            <Input
              id="transit-timeline-duration"
              data-testid="transit-timeline-duration-input"
              type="number"
              min={1}
              value={durationText ?? durationDays}
              disabled={isSaving}
              onChange={(event) => {
                setSaveSuccess(false);
                // Raw text ("" included) keeps the editor mounted;
                // validity is applied at save time.
                setDurationText(event.target.value);
              }}
              className="w-32"
            />
          </FormField>

          <div>
            <Button
              type="button"
              variant="outline"
              data-testid="transit-timeline-save-button"
              onClick={handleSave}
              disabled={isSaving || priceDraft === null || durationDraft === null}
            >
              {isSaving ? "Saving..." : "Save"}
            </Button>
          </div>

          {saveError && <Notice tone="danger">{saveError}</Notice>}
          {saveSuccess && (
            <p
              className="text-sm text-success"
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
