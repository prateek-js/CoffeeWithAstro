"use client";

import { useEffect, useState, type FormEvent } from "react";

import { slugify } from "@/lib/slugify";
import { SectionHeading } from "@/components/ui/SectionHeading";
import type { CategoryWithSlug } from "@/types/rule-builder";

/**
 * A category as returned by `GET /api/admin/categories` (includes `slug`,
 * unlike the narrower `CategoryOption` used by the rule builder's dropdown).
 * Reuses the shared `CategoryWithSlug` shape (review iteration 1
 * Suggestion) instead of locally redeclaring `slug: string`.
 */
type CategoryItem = CategoryWithSlug;

const inputClass = "rounded border border-black/15 px-3 py-2 dark:border-white/20";

/**
 * Admin categories management page (Task 17).
 *
 * Lists every category via `GET /api/admin/categories` (a proxy to
 * FastAPI's existing `GET /categories`), plus an "Add New" toggle with a
 * single name input — matching plan.md's description exactly. As with
 * `ConditionTypeForm` (see that component's docstring), there is no
 * separate slug input: the slug is derived from the name via `slugify()`
 * at submit time.
 */
export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/admin/categories");
        if (!response.ok) {
          if (!cancelled) setLoadError("Failed to load categories.");
          return;
        }
        const data = (await response.json()) as CategoryItem[];
        if (!cancelled) setCategories(data);
      } catch {
        if (!cancelled) setLoadError("Failed to load categories.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const canSubmit = name.trim().length > 0 && !isSubmitting;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;

    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), slug: slugify(name) }),
      });

      if (!response.ok) {
        setSubmitError("Failed to create category. Please try again.");
        setIsSubmitting(false);
        return;
      }

      const created = (await response.json()) as CategoryItem;
      setCategories((previous) =>
        [...previous, created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setName("");
      setShowForm(false);
      setIsSubmitting(false);
    } catch {
      setSubmitError("Failed to create category. Please try again.");
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        title="Categories"
        action={
          !showForm && (
            <button
              type="button"
              onClick={() => setShowForm(true)}
              data-testid="add-category-button"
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
          data-testid="category-form"
        >
          <label className="flex flex-col gap-1 text-sm font-medium" htmlFor="category-name">
            Name
            <input
              id="category-name"
              data-testid="category-name-input"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={inputClass}
            />
          </label>

          {submitError && <p className="text-sm text-red-600">{submitError}</p>}

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={!canSubmit}
              data-testid="category-submit"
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

      {!isLoading && !loadError && categories.length === 0 && (
        <p className="text-sm text-foreground/60">No categories yet.</p>
      )}

      <ul className="flex flex-col gap-3" data-testid="categories-list">
        {categories.map((category) => (
          <li
            key={category.id}
            className="flex items-baseline justify-between gap-4 rounded border border-black/10 p-4 dark:border-white/15"
          >
            <span className="font-medium">{category.name}</span>
            <span className="text-xs text-foreground/60">{category.slug}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
