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
 * visible rules (`GET /api/rules` — own rules + all admin rules for a
 * non-admin caller, but *every* rule in the system for an admin caller,
 * per `rule_service.list_rules`) and categories (`GET /api/categories`) in
 * parallel, splits rules into "Your rules" / "Admin rules" sections, and
 * renders a `RuleCard` grid for each.
 *
 * Bucketing (fix iteration 1 — mirrors `rule_service._assert_can_modify`'s
 * actual logic, not just `is_admin_rule`):
 *   - "Your rules"  = `!rule.is_admin_rule && rule.user_id === session.user.id`.
 *     `create_rule` sets `is_admin_rule = (creator.role === "ADMIN")` at
 *     creation time, so an admin's *own* rules already have
 *     `is_admin_rule = true` and fall into the "Admin rules" bucket below —
 *     this bucket only ever holds a caller's own non-admin-flagged rules.
 *   - "Admin rules" = `rule.is_admin_rule` (regardless of who created it —
 *     `_assert_can_modify` lets *any* admin modify *any* admin rule, not
 *     just its creator).
 *   - A non-admin caller's `GET /rules` response never contains another
 *     user's personal rule, so this split is a no-op for them. An admin
 *     caller's response contains every rule in the system; rules that are
 *     neither the admin's own nor admin-flagged (i.e. another user's
 *     private rule) are deliberately excluded from both sections — showing
 *     them mislabeled as "yours" was the bug this fix addresses.
 */
export function RulesList() {
  const { data: session, status: sessionStatus } = useSession();
  const [rules, setRules] = useState<RawRule[]>([]);
  const [categoryNamesById, setCategoryNamesById] = useState<Map<string, string>>(new Map());
  const [isFetching, setIsFetching] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setIsFetching(true);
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

        const fetchedRules = (await rulesResponse.json()) as RawRule[];
        const categories = categoriesResponse.ok
          ? ((await categoriesResponse.json()) as CategoryOption[])
          : [];

        if (cancelled) return;

        setCategoryNamesById(new Map(categories.map((category) => [category.id, category.name])));
        setRules(fetchedRules);
      } catch {
        if (!cancelled) {
          setError("Failed to load rules. Please try again.");
        }
      } finally {
        if (!cancelled) {
          setIsFetching(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  function handleDeleted(id: string) {
    setRules((current) => current.filter((rule) => rule.id !== id));
  }

  // Wait for the session's role/id to resolve, too — bucketing below reads
  // `session.user.id`, and deciding while it's still `undefined` (session
  // "loading") would incorrectly show an empty "Your rules" section on the
  // first render, even for the eventual owner.
  const isLoading = isFetching || sessionStatus === "loading";

  if (isLoading) {
    return <p className="text-sm text-foreground/70">Loading rules…</p>;
  }

  if (error) {
    return <p className="text-sm text-red-600">{error}</p>;
  }

  const isAdmin = session?.user?.role === "ADMIN";
  const currentUserId = session?.user?.id;
  const ownRules = rules.filter((rule) => !rule.is_admin_rule && rule.user_id === currentUserId);
  const adminRules = rules.filter((rule) => rule.is_admin_rule);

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
                // Safe to hardcode `true`: bucket membership above already
                // guarantees `rule.user_id === currentUserId && !is_admin_rule`,
                // which is exactly `_assert_can_modify`'s non-admin-rule
                // ownership check.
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
