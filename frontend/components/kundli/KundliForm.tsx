"use client";

import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";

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
  const [errors, setErrors] = useState<KundliValidationErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handleChange(field: keyof KundliFormValues) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      setValues((prev) => ({ ...prev, [field]: event.target.value }));
    };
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
        body: JSON.stringify(values),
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
      <div className="flex flex-col gap-1">
        <label htmlFor="name" className="text-sm font-medium">
          Name
        </label>
        <input
          id="name"
          name="name"
          type="text"
          value={values.name}
          onChange={handleChange("name")}
          className="rounded border border-black/15 px-3 py-2 dark:border-white/20"
        />
        {errors.name && <p className="text-sm text-red-600">{errors.name}</p>}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="dateOfBirth" className="text-sm font-medium">
          Date of birth
        </label>
        <input
          id="dateOfBirth"
          name="dateOfBirth"
          type="date"
          value={values.dateOfBirth}
          onChange={handleChange("dateOfBirth")}
          className="rounded border border-black/15 px-3 py-2 dark:border-white/20"
        />
        {errors.dateOfBirth && (
          <p className="text-sm text-red-600">{errors.dateOfBirth}</p>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="timeOfBirth" className="text-sm font-medium">
          Time of birth
        </label>
        <input
          id="timeOfBirth"
          name="timeOfBirth"
          type="time"
          value={values.timeOfBirth}
          onChange={handleChange("timeOfBirth")}
          className="rounded border border-black/15 px-3 py-2 dark:border-white/20"
        />
        {errors.timeOfBirth && (
          <p className="text-sm text-red-600">{errors.timeOfBirth}</p>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="placeOfBirth" className="text-sm font-medium">
          Place of birth
        </label>
        <input
          id="placeOfBirth"
          name="placeOfBirth"
          type="text"
          value={values.placeOfBirth}
          onChange={handleChange("placeOfBirth")}
          className="rounded border border-black/15 px-3 py-2 dark:border-white/20"
        />
        {errors.placeOfBirth && (
          <p className="text-sm text-red-600">{errors.placeOfBirth}</p>
        )}
      </div>

      {submitError && <p className="text-sm text-red-600">{submitError}</p>}

      <button
        type="submit"
        disabled={isSubmitting}
        className="rounded bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
      >
        {isSubmitting
          ? "Saving..."
          : mode === "create"
            ? "Create kundli"
            : "Save changes"}
      </button>
    </form>
  );
}
