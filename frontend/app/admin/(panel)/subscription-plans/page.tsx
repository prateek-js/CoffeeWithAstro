"use client";

import { useEffect, useState, type FormEvent } from "react";

import { AdminPageHeader, FormField, Notice } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { slugify } from "@/lib/slugify";
import type { PlanCadence, SubscriptionPlan } from "@/types/subscription";

const CADENCE_OPTIONS: PlanCadence[] = ["MONTHLY", "QUARTERLY", "YEARLY"];

/**
 * Admin subscription-plan management page (Task D).
 *
 * Lists every plan (active or not) via `GET /api/admin/subscription-plans`,
 * plus an "Add New" form (name/cadence/price — slug derived from name via
 * `slugify()`, same convention as `AdminCategoriesPage`) and a per-row
 * `active` toggle that immediately PATCHes
 * `/api/admin/subscription-plans/[id]`, mirroring `AdminUsersPage`'s
 * optimistic-on-success tier `<select>` pattern.
 *
 * Styled from the shared admin kit (Task 7 of the admin portal UI
 * cleanup) — `AdminPageHeader`, `FormField` + `Input`, `Button` and
 * `Notice` — with no per-page style constants. The cadence `<select>` is
 * not a kit component, so it keeps a plain token-styled className (the
 * same classes `Input` renders). Deliberately kept as-is: the per-row
 * `active` `<input type="checkbox">` is a state-changing control (ruling
 * R7), so it keeps its element kind, handler and test id instead of
 * becoming a read-only `StatusBadge`; the smoke test pins `plans-list` to
 * a list of listitems, so the rows stay a token-styled `<ul>` rather than
 * an `AdminTable`; and the "Loading..." / "No plans yet." wordings are
 * pinned by that test, so they stay as plain token-styled text instead of
 * `PageLoading` / `EmptyState`.
 */
export default function AdminSubscriptionPlansPage() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [cadence, setCadence] = useState<PlanCadence>("MONTHLY");
  const [priceInRupees, setPriceInRupees] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savingPlanId, setSavingPlanId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/admin/subscription-plans");
        if (!response.ok) {
          if (!cancelled) setLoadError("Failed to load subscription plans.");
          return;
        }
        const data = (await response.json()) as SubscriptionPlan[];
        if (!cancelled) setPlans(data);
      } catch {
        if (!cancelled) setLoadError("Failed to load subscription plans.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const parsedPrice = Number(priceInRupees);
  const canSubmit =
    name.trim().length > 0 &&
    priceInRupees.trim().length > 0 &&
    Number.isFinite(parsedPrice) &&
    parsedPrice > 0 &&
    !isSubmitting;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;

    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/admin/subscription-plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: slugify(name),
          name: name.trim(),
          cadence,
          price_in_rupees: parsedPrice,
        }),
      });

      if (!response.ok) {
        setSubmitError("Failed to create plan. Please try again.");
        setIsSubmitting(false);
        return;
      }

      const created = (await response.json()) as SubscriptionPlan;
      setPlans((previous) => [...previous, created]);
      setName("");
      setPriceInRupees("");
      setCadence("MONTHLY");
      setShowForm(false);
      setIsSubmitting(false);
    } catch {
      setSubmitError("Failed to create plan. Please try again.");
      setIsSubmitting(false);
    }
  }

  async function handleActiveToggle(plan: SubscriptionPlan) {
    setSavingPlanId(plan.id);
    setRowError(null);

    try {
      const response = await fetch(`/api/admin/subscription-plans/${plan.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !plan.active }),
      });

      if (!response.ok) {
        setRowError("Failed to update plan.");
        return;
      }

      const updated = (await response.json()) as SubscriptionPlan;
      setPlans((current) => current.map((p) => (p.id === plan.id ? updated : p)));
    } catch {
      setRowError("Failed to update plan.");
    } finally {
      setSavingPlanId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Subscription Plans"
        description="Configure the monthly, quarterly, and yearly plans shown on /pricing."
        action={
          !showForm && (
            <Button
              type="button"
              onClick={() => setShowForm(true)}
              data-testid="add-plan-button"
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
          data-testid="plan-form"
        >
          <FormField label="Name" htmlFor="plan-name">
            <Input
              id="plan-name"
              data-testid="plan-name-input"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </FormField>

          {name.trim().length > 0 && (
            <p className="text-xs text-foreground/60" data-testid="plan-slug-input">
              Slug: {slugify(name)}
            </p>
          )}

          <FormField label="Cadence" htmlFor="plan-cadence">
            <select
              id="plan-cadence"
              data-testid="plan-cadence-select"
              value={cadence}
              onChange={(event) => setCadence(event.target.value as PlanCadence)}
              className="lofi-target rounded-md border border-border bg-surface px-3 py-2 text-foreground outline-none transition-colors focus:border-primary"
            >
              {CADENCE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Price (INR)" htmlFor="plan-price">
            <Input
              id="plan-price"
              data-testid="plan-price-input"
              type="number"
              min="1"
              value={priceInRupees}
              onChange={(event) => setPriceInRupees(event.target.value)}
            />
          </FormField>

          {submitError && <Notice tone="danger">{submitError}</Notice>}

          <div className="flex gap-3">
            <Button
              type="submit"
              disabled={!canSubmit}
              data-testid="plan-submit"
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

      {!isLoading && !loadError && plans.length === 0 && (
        <p className="text-sm text-foreground/60">No plans yet.</p>
      )}

      <ul className="flex flex-col gap-3" data-testid="plans-list">
        {plans.map((plan) => (
          <li
            key={plan.id}
            className="flex items-center justify-between gap-4 rounded-xl border border-border bg-surface p-4 shadow-sm"
          >
            <div className="flex flex-col">
              <span className="font-medium">{plan.name}</span>
              <span className="text-xs text-foreground/60">
                {plan.slug} &middot; {plan.cadence} &middot; ₹{plan.price_in_rupees}
              </span>
            </div>
            <label className="flex items-center gap-2 text-sm">
              Active
              <input
                type="checkbox"
                data-testid={`plan-active-toggle-${plan.slug}`}
                checked={plan.active}
                disabled={savingPlanId === plan.id}
                onChange={() => handleActiveToggle(plan)}
              />
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
