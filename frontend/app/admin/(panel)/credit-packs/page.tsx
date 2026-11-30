"use client";

import { useEffect, useState, type FormEvent } from "react";

import { AdminPageHeader, FormField, Notice } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import type { CreditPack } from "@/types/subscription";

/**
 * Admin credit-pack management page (Task G).
 *
 * Lists every pack (active or not) via `GET /api/admin/credit-packs`, plus
 * an "Add New" form (id/label/credits/bonus/price — the id is entered
 * manually because it doubles as the payment `reference_id` at checkout)
 * and a per-row `active` toggle that immediately PATCHes
 * `/api/admin/credit-packs/[id]`, mirroring the subscription-plans page's
 * optimistic-on-success pattern.
 *
 * Styled from the shared admin kit (Task 7 of the admin portal UI
 * cleanup) — `AdminPageHeader`, `FormField` + `Input`, `Button` and
 * `Notice` — with no per-page style constants. Deliberately kept as-is:
 * the per-row `active` `<input type="checkbox">` is a state-changing
 * control (ruling R7), so it keeps its element kind, handler and test id
 * instead of becoming a read-only `StatusBadge`; and the "Loading..." /
 * "No packs yet." wordings are pinned by the page's test, so they stay as
 * plain token-styled text instead of `PageLoading` / `EmptyState`.
 */
export default function AdminCreditPacksPage() {
  const [packs, setPacks] = useState<CreditPack[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [packId, setPackId] = useState("");
  const [label, setLabel] = useState("");
  const [credits, setCredits] = useState("");
  const [bonus, setBonus] = useState("");
  const [priceInRupees, setPriceInRupees] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savingPackId, setSavingPackId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/admin/credit-packs");
        if (!response.ok) {
          if (!cancelled) setLoadError("Failed to load credit packs.");
          return;
        }
        const data = (await response.json()) as CreditPack[];
        if (!cancelled) setPacks(data);
      } catch {
        if (!cancelled) setLoadError("Failed to load credit packs.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const parsedCredits = Number(credits);
  const parsedBonus = bonus.trim().length > 0 ? Number(bonus) : 0;
  const parsedPrice = Number(priceInRupees);
  const canSubmit =
    packId.trim().length > 0 &&
    label.trim().length > 0 &&
    credits.trim().length > 0 &&
    Number.isFinite(parsedCredits) &&
    parsedCredits > 0 &&
    (bonus.trim().length === 0 ||
      (Number.isFinite(parsedBonus) && parsedBonus >= 0)) &&
    priceInRupees.trim().length > 0 &&
    Number.isFinite(parsedPrice) &&
    parsedPrice >= 0 &&
    !isSubmitting;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;

    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/admin/credit-packs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: packId.trim(),
          label: label.trim(),
          credits: parsedCredits,
          bonus: parsedBonus,
          price_in_rupees: parsedPrice,
        }),
      });

      if (!response.ok) {
        setSubmitError(
          response.status === 409
            ? "That pack id is already taken."
            : "Failed to create pack. Please try again.",
        );
        setIsSubmitting(false);
        return;
      }

      const created = (await response.json()) as CreditPack;
      setPacks((previous) => [...previous, created]);
      setPackId("");
      setLabel("");
      setCredits("");
      setBonus("");
      setPriceInRupees("");
      setShowForm(false);
      setIsSubmitting(false);
    } catch {
      setSubmitError("Failed to create pack. Please try again.");
      setIsSubmitting(false);
    }
  }

  async function handleActiveToggle(pack: CreditPack) {
    setSavingPackId(pack.id);
    setRowError(null);

    try {
      const response = await fetch(`/api/admin/credit-packs/${pack.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !pack.active }),
      });

      if (!response.ok) {
        setRowError("Failed to update pack.");
        return;
      }

      const updated = (await response.json()) as CreditPack;
      setPacks((current) => current.map((p) => (p.id === pack.id ? updated : p)));
    } catch {
      setRowError("Failed to update pack.");
    } finally {
      setSavingPackId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Credit Packs"
        description="Configure the token packs shown in the Buy tokens modal. A pack's id doubles as its checkout reference."
        action={
          !showForm && (
            <Button
              type="button"
              onClick={() => setShowForm(true)}
              data-testid="add-pack-button"
            >
              Add New
            </Button>
          )
        }
      />

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="flex max-w-md flex-col gap-4"
          data-testid="pack-form"
        >
          <FormField label="Pack id (checkout reference)" htmlFor="pack-id">
            <Input
              id="pack-id"
              data-testid="pack-id-input"
              type="text"
              value={packId}
              onChange={(event) => setPackId(event.target.value)}
            />
          </FormField>

          <FormField label="Label" htmlFor="pack-label">
            <Input
              id="pack-label"
              data-testid="pack-label-input"
              type="text"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
            />
          </FormField>

          <FormField label="Credits" htmlFor="pack-credits">
            <Input
              id="pack-credits"
              data-testid="pack-credits-input"
              type="number"
              min="1"
              value={credits}
              onChange={(event) => setCredits(event.target.value)}
            />
          </FormField>

          <FormField label="Bonus credits" htmlFor="pack-bonus">
            <Input
              id="pack-bonus"
              data-testid="pack-bonus-input"
              type="number"
              min="0"
              value={bonus}
              onChange={(event) => setBonus(event.target.value)}
            />
          </FormField>

          <FormField label="Price (INR)" htmlFor="pack-price">
            <Input
              id="pack-price"
              data-testid="pack-price-input"
              type="number"
              min="0"
              value={priceInRupees}
              onChange={(event) => setPriceInRupees(event.target.value)}
            />
          </FormField>

          {submitError && <Notice tone="danger">{submitError}</Notice>}

          <div className="flex gap-3">
            <Button
              type="submit"
              disabled={!canSubmit}
              data-testid="pack-submit"
            >
              {isSubmitting ? "Creating..." : "Create"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setShowForm(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {isLoading && <p className="text-sm text-foreground/60">Loading...</p>}
      {loadError && <Notice tone="danger">{loadError}</Notice>}
      {rowError && <Notice tone="danger">{rowError}</Notice>}

      {!isLoading && !loadError && packs.length === 0 && (
        <p className="text-sm text-foreground/60">No packs yet.</p>
      )}

      <ul className="flex flex-col gap-3" data-testid="packs-list">
        {packs.map((pack) => (
          <li
            key={pack.id}
            className="flex items-center justify-between gap-4 rounded-xl border border-border bg-surface p-4 shadow-sm"
          >
            <div className="flex flex-col">
              <span className="font-medium">{pack.label}</span>
              <span className="text-xs text-foreground/60">
                {pack.id} &middot; {pack.credits} credits
                {pack.bonus > 0 ? ` + ${pack.bonus} bonus` : ""} &middot; ₹
                {pack.price_in_rupees}
              </span>
            </div>
            <label className="flex items-center gap-2 text-sm">
              Active
              <input
                type="checkbox"
                data-testid={`pack-active-toggle-${pack.id}`}
                checked={pack.active}
                disabled={savingPackId === pack.id}
                onChange={() => handleActiveToggle(pack)}
              />
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
