"use client";

import { useEffect, useState, type FormEvent } from "react";

import { slugify } from "@/lib/slugify";
import { SectionHeading } from "@/components/ui/SectionHeading";
import type { PlanCadence, SubscriptionPlan } from "@/types/subscription";

const inputClass = "rounded border border-black/15 px-3 py-2 dark:border-white/20";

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
      <SectionHeading
        title="Subscription Plans"
        subtitle="Configure the monthly, quarterly, and yearly plans shown on /pricing."
        action={
          !showForm && (
            <button
              type="button"
              onClick={() => setShowForm(true)}
              data-testid="add-plan-button"
              className="rounded bg-foreground px-4 py-2 text-sm font-medium text-background"
            >
              Add New
            </button>
          )
        }
      />

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="flex max-w-md flex-col gap-4"
          data-testid="plan-form"
        >
          <label className="flex flex-col gap-1 text-sm font-medium" htmlFor="plan-name">
            Name
            <input
              id="plan-name"
              data-testid="plan-name-input"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={inputClass}
            />
          </label>

          {name.trim().length > 0 && (
            <p className="text-xs text-foreground/60" data-testid="plan-slug-input">
              Slug: {slugify(name)}
            </p>
          )}

          <label className="flex flex-col gap-1 text-sm font-medium" htmlFor="plan-cadence">
            Cadence
            <select
              id="plan-cadence"
              data-testid="plan-cadence-select"
              value={cadence}
              onChange={(event) => setCadence(event.target.value as PlanCadence)}
              className={inputClass}
            >
              {CADENCE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-sm font-medium" htmlFor="plan-price">
            Price (INR)
            <input
              id="plan-price"
              data-testid="plan-price-input"
              type="number"
              min="1"
              value={priceInRupees}
              onChange={(event) => setPriceInRupees(event.target.value)}
              className={inputClass}
            />
          </label>

          {submitError && <p className="text-sm text-red-600">{submitError}</p>}

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={!canSubmit}
              data-testid="plan-submit"
              className="rounded bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
            >
              {isSubmitting ? "Creating..." : "Create"}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-sm underline underline-offset-4"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {isLoading && <p className="text-sm text-foreground/60">Loading...</p>}
      {loadError && <p className="text-sm text-red-600">{loadError}</p>}
      {rowError && <p className="text-sm text-red-600">{rowError}</p>}

      {!isLoading && !loadError && plans.length === 0 && (
        <p className="text-sm text-foreground/60">No plans yet.</p>
      )}

      <ul className="flex flex-col gap-3" data-testid="plans-list">
        {plans.map((plan) => (
          <li
            key={plan.id}
            className="flex items-center justify-between gap-4 rounded border border-black/10 p-4 dark:border-white/15"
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
