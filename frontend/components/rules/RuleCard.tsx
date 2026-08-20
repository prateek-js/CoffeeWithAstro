"use client";

import Link from "next/link";
import { useState } from "react";

import { SENTIMENT_LABEL, sentimentBadgeClass } from "@/lib/sentiment";
import type { Sentiment } from "@/types/rule-builder";

/**
 * Narrow, display-only shape for a rule in the list — deliberately does
 * NOT include `condition_tree`. `GET /rules` and `GET /rules/{id}`
 * currently return the raw `condition_tree` for admin rules regardless of
 * caller role (a known, separately-tracked backend gap; see
 * memory/security_followups.md, scheduled as plan.md Task 38). This card
 * only ever receives the fields it actually renders, so there is no path
 * in this component that could decode or display that tree.
 */
export interface RuleCardData {
  id: string;
  name: string;
  categoryName: string | null;
  sentiment: Sentiment;
  strength: number;
  isAdminRule: boolean;
}

export interface RuleCardProps {
  rule: RuleCardData;
  /** Non-admin callers can view but not edit/delete admin rules (rule_service._assert_can_modify). */
  canModify: boolean;
  onDeleted: (id: string) => void;
}

export function RuleCard({ rule, canModify, onDeleted }: RuleCardProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    if (!window.confirm(`Delete rule "${rule.name}"? This cannot be undone.`)) {
      return;
    }

    setError(null);
    setIsDeleting(true);

    try {
      const response = await fetch(`/api/rules/${rule.id}`, { method: "DELETE" });
      if (!response.ok) {
        setError(
          response.status === 403
            ? "You do not have permission to delete this rule."
            : "Failed to delete rule. Please try again.",
        );
        setIsDeleting(false);
        return;
      }

      onDeleted(rule.id);
    } catch {
      setError("Failed to delete rule. Please try again.");
      setIsDeleting(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-black/10 p-4 dark:border-white/15">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-lg font-medium">{rule.name}</h3>
        {rule.isAdminRule && (
          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900/40 dark:text-blue-300">
            Admin
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-black/5 px-2 py-0.5 text-xs font-medium text-foreground/80 dark:bg-white/10">
          {rule.categoryName ?? "Uncategorized"}
        </span>
        <span className={sentimentBadgeClass(rule.sentiment)}>
          {SENTIMENT_LABEL[rule.sentiment]}
        </span>
        <span className="text-xs text-foreground/70">Strength: {rule.strength}</span>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {canModify && (
        <div className="mt-1 flex gap-3">
          <Link
            href={`/dashboard/rules/${rule.id}/edit`}
            className="text-sm underline underline-offset-4"
          >
            Edit
          </Link>
          <button
            type="button"
            onClick={handleDelete}
            disabled={isDeleting}
            className="text-sm text-red-600 underline underline-offset-4 disabled:opacity-50"
          >
            {isDeleting ? "Deleting..." : "Delete"}
          </button>
        </div>
      )}
    </div>
  );
}
