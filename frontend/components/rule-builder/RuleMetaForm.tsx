"use client";

import type { ChangeEvent } from "react";

import type { CategoryOption, RuleMetaValues, Sentiment } from "@/types/rule-builder";

export interface RuleMetaFormProps {
  value: RuleMetaValues;
  onChange: (value: RuleMetaValues) => void;
  /**
   * Category options for the dropdown. Defaults to just "Uncategorized" —
   * see task-15-summary.md's Deviations: fetching live categories is
   * `GET /api/categories`, a Task 16 file (plan.md line 421), out of scope
   * here. Callers (Task 16+) can pass real fetched categories once that
   * route exists without any change to this component.
   */
  categories?: CategoryOption[];
}

const SENTIMENTS: Sentiment[] = ["positive", "negative", "neutral"];

const inputClass = "rounded border border-black/15 px-3 py-2 dark:border-white/20";
const labelClass = "flex flex-col gap-1 text-sm font-medium";

/** Captures a rule's non-tree metadata: name, category, sentiment, strength (1-10), summary. */
export function RuleMetaForm({ value, onChange, categories = [] }: RuleMetaFormProps) {
  function set<K extends keyof RuleMetaValues>(key: K, next: RuleMetaValues[K]) {
    onChange({ ...value, [key]: next });
  }

  return (
    <div className="flex max-w-md flex-col gap-4" data-testid="rule-meta-form">
      <label className={labelClass} htmlFor="rule-name">
        Name
        <input
          id="rule-name"
          data-testid="rule-name-input"
          type="text"
          value={value.name}
          onChange={(event: ChangeEvent<HTMLInputElement>) => set("name", event.target.value)}
          className={inputClass}
        />
      </label>

      <label className={labelClass} htmlFor="rule-category">
        Category
        <select
          id="rule-category"
          data-testid="rule-category-select"
          value={value.categoryId ?? ""}
          onChange={(event) => set("categoryId", event.target.value || null)}
          className={inputClass}
        >
          <option value="">Uncategorized</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </label>

      <label className={labelClass} htmlFor="rule-sentiment">
        Sentiment
        <select
          id="rule-sentiment"
          data-testid="rule-sentiment-select"
          value={value.sentiment}
          onChange={(event) => set("sentiment", event.target.value as Sentiment)}
          className={inputClass}
        >
          {SENTIMENTS.map((sentiment) => (
            <option key={sentiment} value={sentiment}>
              {sentiment}
            </option>
          ))}
        </select>
      </label>

      <label className={labelClass} htmlFor="rule-strength">
        Strength ({value.strength})
        <input
          id="rule-strength"
          data-testid="rule-strength-slider"
          type="range"
          min={1}
          max={10}
          step={1}
          value={value.strength}
          onChange={(event) => set("strength", Number(event.target.value))}
        />
      </label>

      <label className={labelClass} htmlFor="rule-summary">
        Summary
        <textarea
          id="rule-summary"
          data-testid="rule-summary-input"
          value={value.summary}
          onChange={(event) => set("summary", event.target.value)}
          className={`${inputClass} h-24`}
        />
      </label>
    </div>
  );
}

export const EMPTY_RULE_META: RuleMetaValues = {
  name: "",
  categoryId: null,
  sentiment: "positive",
  strength: 5,
  summary: "",
};
