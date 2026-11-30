"use client";

import { useState, type FormEvent } from "react";

import { SchemaEditor } from "@/components/admin/SchemaEditor";
import { FormField, Notice } from "@/components/admin/ui";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { slugify } from "@/lib/slugify";
import type { ConditionType } from "@/types/rule-builder";

export interface ConditionTypeFormProps {
  onCreated: (conditionType: ConditionType) => void;
  onCancel: () => void;
}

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
 *
 * Styled from the shared admin kit (Task 6 of the admin portal UI
 * cleanup) — `FormField` + `Input`, `Button` and `Notice` — with no
 * per-component style constants; props and behaviour are unchanged.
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
      <FormField label="Name" htmlFor="condition-type-name">
        <Input
          id="condition-type-name"
          data-testid="condition-type-name-input"
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </FormField>

      <SchemaEditor
        value={schemaRaw}
        onChange={setSchemaRaw}
        onValidChange={(valid, parsed) => {
          setIsSchemaValid(valid);
          setParsedSchema(parsed);
        }}
      />

      {error && <Notice tone="danger">{error}</Notice>}

      <div className="flex gap-3">
        <Button type="submit" disabled={!canSubmit} data-testid="condition-type-submit">
          {isSubmitting ? "Creating..." : "Create"}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
