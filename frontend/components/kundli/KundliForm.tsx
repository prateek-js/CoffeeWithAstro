"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { FeatureEntry } from "@/components/feature-flags/FeatureGate";
import { LocationAutocomplete } from "@/components/kundli/LocationAutocomplete";
import {
  validateKundliInput,
  type KundliInput,
  type KundliValidationErrors,
} from "@/lib/kundli-validation";

export type KundliFormValues = KundliInput;

const EMPTY_VALUES: KundliFormValues = {
  name: "",
  dateOfBirth: "",
  timeOfBirth: "",
  placeOfBirth: "",
};

interface KundliFormProps {
  mode: "create" | "edit";
  kundliId?: string;
  initialValues?: KundliFormValues;
}

export function KundliForm({ mode, kundliId, initialValues }: KundliFormProps) {
  const router = useRouter();
  const [values, setValues] = useState<KundliFormValues>(
    initialValues ?? EMPTY_VALUES,
  );
  const [pickedCoordinates, setPickedCoordinates] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [errors, setErrors] = useState<KundliValidationErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  // Non-null = the free-tier limit message should show; `limit` is the
  // server-reported cap when included in the 403 body (it can be omitted).
  const [limitReached, setLimitReached] = useState<{ limit: number | null } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handleChange(field: keyof KundliFormValues) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      setValues((prev) => ({ ...prev, [field]: event.target.value }));
    };
  }

  /**
   * Picking a suggestion pins its exact coordinates for submit; typing
   * free-text afterwards clears them so the server re-geocodes the label.
   */
  function handlePlaceChange(value: string, coordinates?: { lat: number; lng: number }) {
    setValues((prev) => ({ ...prev, placeOfBirth: value }));
    setPickedCoordinates(coordinates ?? null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);
    setLimitReached(null);

    const { valid, errors: validationErrors } = validateKundliInput(values);
    setErrors(validationErrors);
    if (!valid) {
      return;
    }

    setIsSubmitting(true);

    try {
      const endpoint =
        mode === "create" ? "/api/kundli" : `/api/kundli/${kundliId}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          pickedCoordinates
            ? { ...values, latitude: pickedCoordinates.lat, longitude: pickedCoordinates.lng }
            : values,
        ),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);

        // Free-tier kundli cap (plan.md Task 20's `POST /api/kundli` 403
        // response, limit admin-configurable since Task E): show the limit
        // message in place with a link to the saved-charts list, where the
        // card delete affordance lets the user free a slot and retry —
        // instead of redirecting away to /dashboard/upgrade and losing the
        // entered form values.
        if (
          response.status === 403 &&
          data?.error === "kundli_limit_reached"
        ) {
          setLimitReached({
            limit:
              typeof data?.limit === "number" ? (data.limit as number) : null,
          });
          setIsSubmitting(false);
          return;
        }

        setSubmitError(
          data?.error === "validation_error"
            ? "Please fix the highlighted fields."
            : "Something went wrong. Please try again.",
        );
        setIsSubmitting(false);
        return;
      }

      const kundli = await response.json();
      router.push(`/dashboard/kundlis/${kundli.id}`);
    } catch {
      setSubmitError("Something went wrong. Please try again.");
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex max-w-md flex-col gap-4">
      <Input
        id="name"
        name="name"
        type="text"
        label="Name"
        value={values.name}
        onChange={handleChange("name")}
        error={errors.name}
      />

      <Input
        id="dateOfBirth"
        name="dateOfBirth"
        type="date"
        label="Date of birth"
        value={values.dateOfBirth}
        onChange={handleChange("dateOfBirth")}
        error={errors.dateOfBirth}
      />

      <Input
        id="timeOfBirth"
        name="timeOfBirth"
        type="time"
        label="Time of birth"
        value={values.timeOfBirth}
        onChange={handleChange("timeOfBirth")}
        error={errors.timeOfBirth}
      />

      <LocationAutocomplete
        id="placeOfBirth"
        value={values.placeOfBirth}
        onChange={handlePlaceChange}
        hasError={Boolean(errors.placeOfBirth)}
      />
      {errors.placeOfBirth && (
        <p className="text-sm text-danger">{errors.placeOfBirth}</p>
      )}

      {limitReached !== null && (
        <div
          data-testid="kundli-limit-message"
          className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-foreground flex flex-col gap-3"
        >
          <div>
            <p className="font-semibold text-foreground">
              Free-Tier Chart Limit Reached
            </p>
            <p className="mt-0.5 text-foreground/80">
              You&apos;ve reached your free plan&apos;s chart limit
              {limitReached.limit !== null ? ` of ${limitReached.limit} saved charts` : ""}.
              Upgrade to Premium for unlimited charts, or remove an existing chart to make room for this one.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <FeatureEntry feature="upgrade_premium">
              <Link
                href="/dashboard/upgrade?reason=kundli_limit"
                className="rounded-lg bg-gradient-to-r from-primary to-accent px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-all hover:brightness-110"
              >
                ⭐ Upgrade to Premium
              </Link>
            </FeatureEntry>
            <Link
              href="/dashboard/kundlis"
              className="text-xs font-semibold text-accent underline underline-offset-4 hover:text-primary transition-colors"
            >
              Manage saved charts →
            </Link>
          </div>
        </div>
      )}

      {submitError && <p className="text-sm text-danger">{submitError}</p>}

      <Button type="submit" isLoading={isSubmitting}>
        {isSubmitting
          ? "Saving..."
          : mode === "create"
            ? "Create kundli"
            : "Save changes"}
      </Button>
    </form>
  );
}
