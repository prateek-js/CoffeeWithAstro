"use client";

import { useEffect, useState } from "react";

export interface SchemaEditorProps {
  value: string;
  onChange: (raw: string) => void;
  /**
   * Called whenever validity changes (including on mount, and whenever
   * `value` changes for any reason — not just direct textarea edits, so a
   * parent that resets `value` after a successful submit gets a fresh
   * validity check too). `parsed` is the parsed object when valid,
   * otherwise `null`.
   */
  onValidChange: (isValid: boolean, parsed: Record<string, unknown> | null) => void;
}

/**
 * JSON textarea for a condition type's `param_schema` (Task 17's admin
 * control panel — plan.md: "a simple JSON textarea with validation").
 *
 * Validates that `value` parses as JSON *and* is a plain object (not an
 * array/string/number/null) on every change, since `param_schema` is
 * stored as `Dict[str, Any]` on the backend
 * (`backend/app/schemas/condition_type.py::ConditionTypeCreate`) — a
 * top-level array or primitive would round-trip through FastAPI's Pydantic
 * validation as a 422, so this component rejects it client-side instead,
 * satisfying the acceptance criterion that submission is blocked until the
 * JSON is parseable.
 *
 * Restyled with theme tokens (Task 6 of the admin portal UI cleanup) in
 * place of the old one-off `inputClass`/`labelClass` constants — the
 * surface classes match the kit's `Input` primitive, and the error text
 * uses `text-danger`. Kept a hand-rolled label rather than `FormField`:
 * the error `<span>` carries the `schema-editor-error` test id (an
 * integration hook for future tests, not asserted by any current test)
 * alongside the validation message, which `FormField`'s error slot has no
 * equivalent for.
 */
export function SchemaEditor({ value, onChange, onValidChange }: SchemaEditorProps) {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (value.trim() === "") {
      setError("Parameter schema is required.");
      onValidChange(false, null);
      return;
    }

    try {
      const parsed = JSON.parse(value);
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        setError("Parameter schema must be a JSON object.");
        onValidChange(false, null);
        return;
      }
      setError(null);
      onValidChange(true, parsed as Record<string, unknown>);
    } catch {
      setError("Invalid JSON.");
      onValidChange(false, null);
    }
    // Only re-validate when `value` itself changes — `onValidChange` is
    // typically a fresh closure on every parent render, and depending on
    // it here would re-run validation (and call it again) every render
    // rather than only when the schema text actually changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="condition-type-param-schema" className="text-sm font-medium">
        Parameter schema (JSON)
      </label>
      <textarea
        id="condition-type-param-schema"
        data-testid="schema-editor-textarea"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={8}
        className={`lofi-target h-40 rounded-md border bg-surface px-3 py-2 font-mono text-sm text-foreground outline-none transition-colors focus:border-primary ${
          error ? "border-danger" : "border-border"
        }`}
        placeholder='{"planet": "string", "house": "number"}'
      />
      {error && (
        <span className="text-xs text-danger" data-testid="schema-editor-error">
          {error}
        </span>
      )}
    </div>
  );
}
