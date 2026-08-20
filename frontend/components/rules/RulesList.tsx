"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";

import { RuleCard, type RuleCardData } from "@/components/rules/RuleCard";
import type { CategoryOption, RawRule } from "@/types/rule-builder";

/**
 * Maps a full `RawRule` (as returned by `GET /api/rules`) down to the
 * narrow `RuleCardData` shape — deliberately drops `condition_tree` here
 * so it never reaches `RuleCard` or any rendering path (see `RuleCard`'s
 * docstring; this is the Task 16 scope boundary around the separately
 * tracked Task 38 backend redaction gap).
 */
function toCardData(rule: RawRule, categoryNamesById: Map<string, string>): RuleCardData {
  return {
    id: rule.id,
    name: rule.name,
    categoryName: rule.category_id ? categoryNamesById.get(rule.category_id) ?? null : null,
    sentiment: rule.sentiment,
    strength: rule.strength,
    isAdminRule: rule.is_admin_rule,
  };
}

/**
 * Client-side orchestrator for the rules list page: fetches the caller's
 * visible rules (`GET /api/rules` — own rules + all admin rules, per
 * `rule_service.list_rules`) and categories (`GET /api/categories`) in
 * parallel, splits rules into "Your rules" / "Admin rules" sections, and
 * renders a `RuleCard` grid for each.
 */
export function RulesList() {
  const { data: session } = useSession();
  const [ownRules, setOwnRules] = useState<RawRule[]>([]);
  const [adminRules, setAdminRules] = useState<RawRule[]>([]);
  const [categoryNamesById, setCategoryNamesById] = useState<Map<string, string>>(new Map());
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setIsLoading(true);
      setError(null);

      try {
        const [rulesResponse, categoriesResponse] = await Promise.all([
          fetch("/api/rules"),
          fetch("/api/categories"),
        ]);

        if (!rulesResponse.ok) {
          if (!cancelled) {
            setError("Failed to load rules. Please try again.");
          }
          return;
        }

        const rules = (await rulesResponse.json()) as RawRule[];
        const categories = categoriesResponse.ok
          ? ((await categoriesResponse.json()) as CategoryOption[])
          : [];

        if (cancelled) return;

        setCategoryNamesById(new Map(categories.map((category) => [category.id, category.name])));
        setOwnRules(rules.filter((rule) => !rule.is_admin_rule));
        setAdminRules(rules.filter((rule) => rule.is_admin_rule));
      } catch {
        if (!cancelled) {
          setError("Failed to load rules. Please try again.");
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  function handleDeleted(id: string) {
    setOwnRules((rules) => rules.filter((rule) => rule.id !== id));
    setAdminRules((rules) => rules.filter((rule) => rule.id !== id));
  }

  if (isLoading) {
    return <p className="text-sm text-foreground/70">Loading rules…</p>;
  }

  if (error) {
    return <p className="text-sm text-red-600">{error}</p>;
  }

  const isAdmin = session?.user?.role === "ADMIN";

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Your rules</h2>
        {ownRules.length === 0 ? (
          <p className="text-sm text-foreground/70">
            You haven&apos;t created any rules yet.{" "}
            <Link href="/dashboard/rules/new" className="underline underline-offset-4">
              Create one
            </Link>
            .
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ownRules.map((rule) => (
              <RuleCard
                key={rule.id}
                rule={toCardData(rule, categoryNamesById)}
                canModify
                onDeleted={handleDeleted}
              />
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Admin rules</h2>
        {adminRules.length === 0 ? (
          <p className="text-sm text-foreground/70">No admin rules yet.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {adminRules.map((rule) => (
              <RuleCard
                key={rule.id}
                rule={toCardData(rule, categoryNamesById)}
                canModify={isAdmin}
                onDeleted={handleDeleted}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
