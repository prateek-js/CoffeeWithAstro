"use client";

import { useEffect, useState } from "react";

import { SENTIMENT_LABEL } from "@/lib/sentiment";
import { SectionHeading } from "@/components/ui/SectionHeading";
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

  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        title="All Rules"
        subtitle="Every rule across every user, for attribution purposes only. Edit and delete are only available from the rules list for rules you own."
      />

      {isLoading && <p className="text-sm text-foreground/60">Loading...</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {!isLoading && !error && rules.length === 0 && (
        <p className="text-sm text-foreground/60">No rules yet.</p>
      )}

      {!isLoading && !error && rules.length > 0 && (
        <table className="w-full text-left text-sm" data-testid="admin-rules-table">
          <thead>
            <tr className="border-b border-black/10 dark:border-white/15">
              <th className="py-2 pr-4">Name</th>
              <th className="py-2 pr-4">Category</th>
              <th className="py-2 pr-4">Sentiment</th>
              <th className="py-2 pr-4">Strength</th>
              <th className="py-2 pr-4">Owner</th>
              <th className="py-2 pr-4">Type</th>
            </tr>
          </thead>
          <tbody>
            {rules.map((rule) => (
              <tr key={rule.id} className="border-b border-black/5 dark:border-white/10">
                <td className="py-2 pr-4">{rule.name}</td>
                <td className="py-2 pr-4">
                  {rule.category_id ? categoryNamesById.get(rule.category_id) ?? "—" : "—"}
                </td>
                <td className="py-2 pr-4">{SENTIMENT_LABEL[rule.sentiment]}</td>
                <td className="py-2 pr-4">{rule.strength}</td>
                <td className="py-2 pr-4">{rule.user_email ?? rule.user_id}</td>
                <td className="py-2 pr-4">{rule.is_admin_rule ? "Admin" : "User"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
