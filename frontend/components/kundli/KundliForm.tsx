"use client";

import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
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
        // response) gets its own redirect rather than an inline error —
        // Task 21's acceptance criterion is that hitting the limit sends
        // the user to `/dashboard/upgrade` with an explanation, not that
        // they see a dead-end error on this form.
        if (
          response.status === 403 &&
          data?.error === "kundli_limit_reached"
        ) {
          router.push("/dashboard/upgrade?reason=kundli_limit");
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
