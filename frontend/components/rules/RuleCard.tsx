"use client";

import Link from "next/link";
import { useState } from "react";

import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SENTIMENT_LABEL, sentimentBadgeVariant } from "@/lib/sentiment";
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
    <Card className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-lg font-medium">{rule.name}</h3>
        {rule.isAdminRule && <Badge variant="primary">Admin</Badge>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="neutral">{rule.categoryName ?? "Uncategorized"}</Badge>
        <Badge variant={sentimentBadgeVariant(rule.sentiment)}>
          {SENTIMENT_LABEL[rule.sentiment]}
        </Badge>
        <span className="text-xs text-foreground/70">Strength: {rule.strength}</span>
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      {canModify && (
        <div className="mt-1 flex gap-3">
          <Link href={`/dashboard/rules/${rule.id}/edit`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
            Edit
          </Link>
          <Button type="button" variant="dangerGhost" size="sm" isLoading={isDeleting} onClick={handleDelete}>
            {isDeleting ? "Deleting..." : "Delete"}
          </Button>
        </div>
      )}
    </Card>
  );
}
