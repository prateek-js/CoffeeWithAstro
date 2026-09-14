"use client";

import { useEffect, useState, type FormEvent } from "react";

import { SectionHeading } from "@/components/ui/SectionHeading";
import type { AdminDiscountCode } from "@/types/admin";

const inputClass = "rounded border border-black/15 px-3 py-2 dark:border-white/20";

type DiscountType = "PERCENT" | "FIXED_AMOUNT";

/**
 * Admin discount-code management page (Task D).
 *
 * Lists every code via `GET /api/admin/discount-codes`, plus an "Add New"
 * form (code/type/value/optional max redemptions) and a per-row `active`
 * toggle that immediately PATCHes `/api/admin/discount-codes/[id]` —
 * same structure as `AdminSubscriptionPlansPage`.
 */
export default function AdminDiscountCodesPage() {
  const [codes, setCodes] = useState<AdminDiscountCode[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState<DiscountType>("PERCENT");
  const [discountValue, setDiscountValue] = useState("");
  const [maxRedemptions, setMaxRedemptions] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savingCodeId, setSavingCodeId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/admin/discount-codes");
        if (!response.ok) {
          if (!cancelled) setLoadError("Failed to load discount codes.");
          return;
        }
        const data = (await response.json()) as AdminDiscountCode[];
        if (!cancelled) setCodes(data);
      } catch {
        if (!cancelled) setLoadError("Failed to load discount codes.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const parsedValue = Number(discountValue);
  const canSubmit =
    code.trim().length > 0 &&
    discountValue.trim().length > 0 &&
    Number.isFinite(parsedValue) &&
    parsedValue > 0 &&
    !isSubmitting;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;

    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const trimmedMaxRedemptions = maxRedemptions.trim();
      const response = await fetch("/api/admin/discount-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          discount_type: discountType,
          discount_value: parsedValue,
          max_redemptions:
            trimmedMaxRedemptions.length > 0 ? Number(trimmedMaxRedemptions) : null,
        }),
      });

      if (!response.ok) {
        setSubmitError("Failed to create discount code. Please try again.");
        setIsSubmitting(false);
        return;
      }

      const created = (await response.json()) as AdminDiscountCode;
      setCodes((previous) => [...previous, created]);
      setCode("");
      setDiscountValue("");
      setMaxRedemptions("");
      setDiscountType("PERCENT");
      setShowForm(false);
      setIsSubmitting(false);
    } catch {
      setSubmitError("Failed to create discount code. Please try again.");
      setIsSubmitting(false);
    }
  }

  async function handleActiveToggle(discount: AdminDiscountCode) {
    setSavingCodeId(discount.id);
    setRowError(null);

    try {
      const response = await fetch(`/api/admin/discount-codes/${discount.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !discount.active }),
      });

      if (!response.ok) {
        setRowError("Failed to update discount code.");
        return;
      }

      const updated = (await response.json()) as AdminDiscountCode;
      setCodes((current) => current.map((c) => (c.id === discount.id ? updated : c)));
    } catch {
      setRowError("Failed to update discount code.");
    } finally {
      setSavingCodeId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        title="Discount Codes"
        subtitle="Universal codes applicable to any credit pack or subscription plan at checkout."
        action={
          !showForm && (
            <button
              type="button"
              onClick={() => setShowForm(true)}
              data-testid="add-discount-code-button"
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
          data-testid="discount-code-form"
        >
          <label className="flex flex-col gap-1 text-sm font-medium" htmlFor="discount-code">
            Code
            <input
              id="discount-code"
              data-testid="discount-code-input"
              type="text"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              className={inputClass}
            />
          </label>

          <label
            className="flex flex-col gap-1 text-sm font-medium"
            htmlFor="discount-code-type"
          >
            Type
            <select
              id="discount-code-type"
              data-testid="discount-code-type-select"
              value={discountType}
              onChange={(event) => setDiscountType(event.target.value as DiscountType)}
              className={inputClass}
            >
              <option value="PERCENT">PERCENT</option>
              <option value="FIXED_AMOUNT">FIXED_AMOUNT</option>
            </select>
          </label>

          <label
            className="flex flex-col gap-1 text-sm font-medium"
            htmlFor="discount-code-value"
          >
            {discountType === "PERCENT" ? "Percent off (1-100)" : "Amount off (INR)"}
            <input
              id="discount-code-value"
              data-testid="discount-code-value-input"
              type="number"
              min="1"
              max={discountType === "PERCENT" ? 100 : undefined}
              value={discountValue}
              onChange={(event) => setDiscountValue(event.target.value)}
              className={inputClass}
            />
          </label>

          <label
            className="flex flex-col gap-1 text-sm font-medium"
            htmlFor="discount-code-max-redemptions"
          >
            Max redemptions (optional)
            <input
              id="discount-code-max-redemptions"
              data-testid="discount-code-max-redemptions-input"
              type="number"
              min="1"
              value={maxRedemptions}
              onChange={(event) => setMaxRedemptions(event.target.value)}
              className={inputClass}
            />
          </label>

          {submitError && <p className="text-sm text-red-600">{submitError}</p>}

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={!canSubmit}
              data-testid="discount-code-submit"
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

      {!isLoading && !loadError && codes.length === 0 && (
        <p className="text-sm text-foreground/60">No discount codes yet.</p>
      )}

      <ul className="flex flex-col gap-3" data-testid="discount-codes-list">
        {codes.map((discount) => (
          <li
            key={discount.id}
            className="flex items-center justify-between gap-4 rounded border border-black/10 p-4 dark:border-white/15"
          >
            <div className="flex flex-col">
              <span className="font-medium">{discount.code}</span>
              <span className="text-xs text-foreground/60">
                {discount.discount_type === "PERCENT"
                  ? `${discount.discount_value}% off`
                  : `₹${discount.discount_value} off`}
                {" · "}
                {discount.redeemed_count}
                {discount.max_redemptions !== null ? `/${discount.max_redemptions}` : ""} used
              </span>
            </div>
            <label className="flex items-center gap-2 text-sm">
              Active
              <input
                type="checkbox"
                data-testid={`discount-code-active-toggle-${discount.code}`}
                checked={discount.active}
                disabled={savingCodeId === discount.id}
                onChange={() => handleActiveToggle(discount)}
              />
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
