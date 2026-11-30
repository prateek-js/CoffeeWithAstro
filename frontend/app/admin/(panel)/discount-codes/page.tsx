"use client";

import { useEffect, useState, type FormEvent } from "react";

import { AdminPageHeader, FormField, Notice } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import type { AdminDiscountCode } from "@/types/admin";

type DiscountType = "PERCENT" | "FIXED_AMOUNT";

/**
 * Admin discount-code management page (Task D).
 *
 * Lists every code via `GET /api/admin/discount-codes`, plus an "Add New"
 * form (code/type/value/optional max redemptions) and a per-row `active`
 * toggle that immediately PATCHes `/api/admin/discount-codes/[id]` —
 * same structure as `AdminSubscriptionPlansPage`.
 *
 * Styled from the shared admin kit (Task 7 of the admin portal UI
 * cleanup) — `AdminPageHeader`, `FormField` + `Input`, `Button` and
 * `Notice` — with no per-page style constants. The type `<select>` is
 * not a kit component, so it keeps a plain token-styled className (the
 * same classes `Input` renders). Deliberately kept as-is: the per-row
 * `active` `<input type="checkbox">` is a state-changing control (ruling
 * R7), so it keeps its element kind, handler and test id instead of
 * becoming a read-only `StatusBadge`; the smoke test pins
 * `discount-codes-list` to a list of listitems, so the rows stay a
 * token-styled `<ul>` rather than an `AdminTable`; and the "Loading..." /
 * "No discount codes yet." wordings are pinned by that test, so they stay
 * as plain token-styled text instead of `PageLoading` / `EmptyState`.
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
      <AdminPageHeader
        title="Discount Codes"
        description="Universal codes applicable to any credit pack or subscription plan at checkout."
        action={
          !showForm && (
            <Button
              type="button"
              onClick={() => setShowForm(true)}
              data-testid="add-discount-code-button"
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
          data-testid="discount-code-form"
        >
          <FormField label="Code" htmlFor="discount-code">
            <Input
              id="discount-code"
              data-testid="discount-code-input"
              type="text"
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          </FormField>

          <FormField label="Type" htmlFor="discount-code-type">
            <select
              id="discount-code-type"
              data-testid="discount-code-type-select"
              value={discountType}
              onChange={(event) => setDiscountType(event.target.value as DiscountType)}
              className="lofi-target rounded-md border border-border bg-surface px-3 py-2 text-foreground outline-none transition-colors focus:border-primary"
            >
              <option value="PERCENT">PERCENT</option>
              <option value="FIXED_AMOUNT">FIXED_AMOUNT</option>
            </select>
          </FormField>

          <FormField
            label={discountType === "PERCENT" ? "Percent off (1-100)" : "Amount off (INR)"}
            htmlFor="discount-code-value"
          >
            <Input
              id="discount-code-value"
              data-testid="discount-code-value-input"
              type="number"
              min="1"
              max={discountType === "PERCENT" ? 100 : undefined}
              value={discountValue}
              onChange={(event) => setDiscountValue(event.target.value)}
            />
          </FormField>

          <FormField label="Max redemptions (optional)" htmlFor="discount-code-max-redemptions">
            <Input
              id="discount-code-max-redemptions"
              data-testid="discount-code-max-redemptions-input"
              type="number"
              min="1"
              value={maxRedemptions}
              onChange={(event) => setMaxRedemptions(event.target.value)}
            />
          </FormField>

          {submitError && <Notice tone="danger">{submitError}</Notice>}

          <div className="flex gap-3">
            <Button
              type="submit"
              disabled={!canSubmit}
              data-testid="discount-code-submit"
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

      {!isLoading && !loadError && codes.length === 0 && (
        <p className="text-sm text-foreground/60">No discount codes yet.</p>
      )}

      <ul className="flex flex-col gap-3" data-testid="discount-codes-list">
        {codes.map((discount) => (
          <li
            key={discount.id}
            className="flex items-center justify-between gap-4 rounded-xl border border-border bg-surface p-4 shadow-sm"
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
