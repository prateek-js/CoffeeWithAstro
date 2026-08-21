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

const inputClass =
  "rounded border border-black/15 px-3 py-2 font-mono text-sm dark:border-white/20";
const labelClass = "flex flex-col gap-1 text-sm font-medium";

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
    <label className={labelClass} htmlFor="condition-type-param-schema">
      Parameter schema (JSON)
      <textarea
        id="condition-type-param-schema"
        data-testid="schema-editor-textarea"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={8}
        className={`${inputClass} h-40`}
        placeholder='{"planet": "string", "house": "number"}'
      />
      {error && (
        <span className="text-xs text-red-600" data-testid="schema-editor-error">
          {error}
        </span>
      )}
    </label>
  );
}
