"use client";

import { useState, type FormEvent } from "react";

import { SchemaEditor } from "@/components/admin/SchemaEditor";
import { slugify } from "@/lib/slugify";
import type { ConditionType } from "@/types/rule-builder";

export interface ConditionTypeFormProps {
  onCreated: (conditionType: ConditionType) => void;
  onCancel: () => void;
}

const inputClass = "rounded border border-black/15 px-3 py-2 dark:border-white/20";
const labelClass = "flex flex-col gap-1 text-sm font-medium";

const DEFAULT_SCHEMA = "{}";

/**
 * Form for `POST /api/admin/condition-types`: a name input plus a JSON
 * textarea (`SchemaEditor`) for `param_schema` — matching plan.md's
 * description of this form exactly ("name input and a JSON textarea for
 * `paramSchema`"). There is no separate slug input: the slug is derived
 * from the name via `slugify()` at submit time (see that helper's
 * docstring for why).
 *
 * Submission is disabled while the name is empty, while `SchemaEditor`
 * reports invalid JSON, or while a request is already in flight —
 * satisfying the acceptance criterion that `SchemaEditor` validates JSON
 * before the form can be submitted.
 */
export function ConditionTypeForm({ onCreated, onCancel }: ConditionTypeFormProps) {
  const [name, setName] = useState("");
  const [schemaRaw, setSchemaRaw] = useState(DEFAULT_SCHEMA);
  const [isSchemaValid, setIsSchemaValid] = useState(false);
  const [parsedSchema, setParsedSchema] = useState<Record<string, unknown> | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = name.trim().length > 0 && isSchemaValid && !isSubmitting;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit || parsedSchema === null) return;

    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/admin/condition-types", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          slug: slugify(name),
          param_schema: parsedSchema,
        }),
      });

      if (!response.ok) {
        setError("Failed to create condition type. Please try again.");
        setIsSubmitting(false);
        return;
      }

      const created = (await response.json()) as ConditionType;
      onCreated(created);
    } catch {
      setError("Failed to create condition type. Please try again.");
      setIsSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex max-w-md flex-col gap-4"
      data-testid="condition-type-form"
    >
      <label className={labelClass} htmlFor="condition-type-name">
        Name
        <input
          id="condition-type-name"
          data-testid="condition-type-name-input"
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={inputClass}
        />
      </label>

      <SchemaEditor
        value={schemaRaw}
        onChange={setSchemaRaw}
        onValidChange={(valid, parsed) => {
          setIsSchemaValid(valid);
          setParsedSchema(parsed);
        }}
      />

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={!canSubmit}
          data-testid="condition-type-submit"
          className="rounded bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
        >
          {isSubmitting ? "Creating..." : "Create"}
        </button>
        <button type="button" onClick={onCancel} className="text-sm underline underline-offset-4">
          Cancel
        </button>
      </div>
    </form>
  );
}
