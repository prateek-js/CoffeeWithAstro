"use client";

import { useEffect, useState } from "react";

import { AdminPageHeader, AdminTable, Notice, type AdminColumn } from "@/components/admin/ui";
import { SENTIMENT_LABEL } from "@/lib/sentiment";
import type { AdminRuleSummary } from "@/types/admin";
import type { CategoryOption } from "@/types/rule-builder";

/**
 * Admin all-rules view (Task 17).
 *
 * Fetches `GET /api/admin/rules` (attribution-enriched, `condition_tree`
 * already stripped server-side — see that route's docstring) and
 * `GET /api/admin/categories` in parallel, then renders a flat table of
 * every rule across every user: name, category, sentiment, strength, and
 * owner (email when known, else the raw user id).
 *
 * Deliberately read-only: no edit or delete controls. Per plan.md's
 * acceptance criteria, admins delete admin-authored rules from the
 * existing rules-list page (Task 16); this page exists purely for
 * cross-user attribution/oversight.
 *
 * Styled from the shared admin kit (Task 9 of the admin portal UI
 * cleanup) — `AdminPageHeader`, `AdminTable` and `Notice` — with no
 * per-page style constants. Per-page choices:
 *   - The table keeps its original Name / Category / Sentiment / Strength /
 *     Owner / Type columns verbatim (the brief's "tier" column has no data
 *     on `AdminRuleSummary`, and this task is markup-only).
 *   - The smoke test pins the "Loading..." / "No rules yet." wordings and
 *     the table's absence when the list is empty, so the loading/empty
 *     states stay plain token-styled text (not `PageLoading`/`EmptyState`)
 *     and the `AdminTable` stays conditionally mounted on
 *     `rules.length > 0` with its `data-testid="admin-rules-table"`.
 */
export default function AdminRulesPage() {
  const [rules, setRules] = useState<AdminRuleSummary[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [rulesResponse, categoriesResponse] = await Promise.all([
          fetch("/api/admin/rules"),
          fetch("/api/admin/categories"),
        ]);

        if (!rulesResponse.ok || !categoriesResponse.ok) {
          if (!cancelled) setError("Failed to load rules.");
          return;
        }

        const rulesData = (await rulesResponse.json()) as AdminRuleSummary[];
        const categoriesData = (await categoriesResponse.json()) as CategoryOption[];

        if (!cancelled) {
          setRules(rulesData);
          setCategories(categoriesData);
        }
      } catch {
        if (!cancelled) setError("Failed to load rules.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const categoryNamesById = new Map(categories.map((category) => [category.id, category.name]));

  // Defined inside the component: the Category cell closes over the
  // category-name map, exactly as the hand-rolled `<table>` did.
  const columns: AdminColumn<AdminRuleSummary>[] = [
    { key: "name", header: "Name", render: (rule) => rule.name },
    {
      key: "category",
      header: "Category",
      render: (rule) => (rule.category_id ? categoryNamesById.get(rule.category_id) ?? "—" : "—"),
    },
    { key: "sentiment", header: "Sentiment", render: (rule) => SENTIMENT_LABEL[rule.sentiment] },
    { key: "strength", header: "Strength", render: (rule) => rule.strength },
    { key: "owner", header: "Owner", render: (rule) => rule.user_email ?? rule.user_id },
    { key: "type", header: "Type", render: (rule) => (rule.is_admin_rule ? "Admin" : "User") },
  ];

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="All Rules"
        description="Every rule across every user, for attribution purposes only. Edit and delete are only available from the rules list for rules you own."
      />

      {isLoading && <p className="text-sm text-foreground/60">Loading...</p>}
      {error && <Notice tone="danger">{error}</Notice>}

      {!isLoading && !error && rules.length === 0 && (
        <p className="text-sm text-foreground/60">No rules yet.</p>
      )}

      {!isLoading && !error && rules.length > 0 && (
        <AdminTable
          columns={columns}
          rows={rules}
          rowKey={(rule) => rule.id}
          data-testid="admin-rules-table"
        />
      )}
    </div>
  );
}
